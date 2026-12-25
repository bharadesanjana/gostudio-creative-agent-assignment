import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'

export function snapshot(r){
  const media=[]
  let missing=0
  for(const a of r.artifacts ?? []){
    const before=media.length
    for(const f of a.files ?? []){
      const type=f.mime_type?.split('/')[0]
      if(typeof f.url!=='string'||!URL.canParse(f.url))continue
      const url=new URL(f.url)
      if(url.username||url.password||url.protocol!=='https:')continue
      if(['image','video'].includes(type))
        media.push({type,url:url.href,role:f.role,final:r.final_artifacts?.some(x=>x.id===a.id)})
    }
    if(media.length===before) missing++
  }
  const phase=r.fal.phase
  const active=['queued','in_progress'].includes(r.status)
  const pending=active && phase==='waiting_for_input' ? r.pending_inputs?.find(p=>p.status==='pending') : null
  const issue=r.fal.pending_submission ? 'Answer saved but execution paused. Retry the same answer.'
    : pending ? ''
    : active && phase==='waiting_for_input' ? 'No question available. Check again.'
    : active ? 'Task still active. Check again to resume observation.'
    : r.status!=='completed' || r.error ? (r.error && r.status==='completed'?'Agent reported an error.':'Task '+r.status+'.')+(media.length?' Some files are available.':'')
    : r.output?.some(o=>o.type==='fal.operation' && (o.error || ['failed','cancelled'].includes(o.status))) ? 'Some operations failed or were cancelled.'
    : ''
  return {id:r.id,conversation:r.fal.conversation_id,status:r.status,phase,
    active,text:r.output_text,media,missing,issue,retrySaved:!!r.fal.pending_submission,
    pending:r.fal.pending_submission?null:pending}
}

export async function execute(agent,b){
  const opts={idempotencyKey:b.key,timeoutMs:300000}
  if(b.answer){
    try{
      const ack=await agent.responses.answer(b.id,b.answer,opts)
      if(ack?.fal.pending_submission)return snapshot(ack)
    }catch(error){
      if(![409,422].includes(error.status))throw error
      const current=snapshot(await agent.responses.retrieve(b.id,{timeoutMs:30000}))
      if(current.pending)current.issue='Answer not applied. Review the current request.'
      return current
    }
    return snapshot(await agent.responses.wait(b.id,{timeoutMs:300000}))
  }
  return snapshot(await agent.run({input:b.input,...(b.conversation?{conversation:b.conversation}:{})},opts))
}

const files={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']}
const port=3210
let agent
async function configuredAgent(){
  if(!process.env.FAL_KEY)return null
  return agent??=(await import('@fal-ai/client')).createFalClient().agent
}

const validId=v=>typeof v==='string' && /^[a-zA-Z0-9_:.~-]{1,256}$/.test(v) && !['.','..'].includes(v)
const only=(obj,names)=>Object.keys(obj).every(k=>names.includes(k))
function validCommand(b,p){
  if(typeof b?.key!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(b.key))return false
  if(!b.answer)return only(b,['key','input','conversation']) && typeof b.input==='string' &&
    b.input.trim().length>0 && b.input.length<=4000 && (b.conversation===undefined||validId(b.conversation))
  if(!only(b,['key','answer','id'])||!validId(b.id)||!p||p.id!==b.answer.input_request_id||
    !only(b.answer,['input_request_id','answer']))return false
  const a=b.answer.answer
  if(p.kind==='approval')return a?.kind==='approval' && only(a,['kind','decision']) &&
    ['approve','reject'].includes(a.decision) && p.accepted_answers.includes(a.decision)
  if(p.kind!=='clarification'||a?.kind!=='answers'||!only(a,['kind','answers'])||
    !Array.isArray(a.answers)||a.answers.length<1||a.answers.length>20||a.answers.length!==p.questions.length)return false
  return p.questions.every(q=>{
    const row=a.answers.find(v=>v?.question_id===q.id)
    if(!row||!only(row,['question_id','selected_option_ids','text']))return false
    const ids=row.selected_option_ids
    return Array.isArray(ids)&&ids.length<=(q.multiple?20:1)&&new Set(ids).size===ids.length&&
      ids.every(id=>q.options.some(o=>o.id===id))&&
      (row.text===undefined?ids.length>0:q.allow_text&&typeof row.text==='string'&&row.text.trim().length>0&&row.text.length<=2000)
  })
}

export function makeServer(getAgent=configuredAgent){
 const pending=new Map()
 return createServer(async(req,res)=>{
  const send=(code,message)=>res.writeHead(code,{'Content-Type':'application/json'}).end(JSON.stringify({message}))
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src https:; media-src https:; frame-ancestors 'none'; base-uri 'none'")
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  if(req.headers.host!=='127.0.0.1:'+req.socket.localPort) return send(403,'Use the local address in README.')
  try{
    if(req.method==='GET' && Object.hasOwn(files,req.url)){
      const [file,type]=files[req.url]
      const data=await readFile(new URL(file,import.meta.url))
      return res.writeHead(200,{'Content-Type':type+'; charset=utf-8'}).end(data)
    }
    if(req.method!=='POST'||req.url!=='/chat') return send(404,'Unknown route')
    if(req.headers['content-type']!=='application/json'||req.headers.origin!=='http://'+req.headers.host) return send(403,'Invalid origin or format.')
    let raw=''
    req.setEncoding('utf8')
    for await(const chunk of req){
      raw+=chunk
      if(raw.length>64000) return send(413,'Please shorten your message.')
    }
    let b
    try{b=JSON.parse(raw)}catch{return send(400,'Malformed JSON.')}
    const requestId=b?.answer?.input_request_id
    const entry=pending.get(requestId)
    if((b?.answer && (entry?.responseId!==b.id || (entry?.sent && entry.sent!==raw))) ||
       !validCommand(b,entry?.request))return send(400,'Invalid message or outdated answer. Check your input or start a new chat.')
    const client=await getAgent()
    if(!client)return send(503,'Studio is offline. Configure the server key and restart.')
    // Keep the exact submitted command replayable if its acknowledgement is lost.
    if(entry)entry.sent=raw
    const result=await execute(client,b)
    if(result.pending){
      pending.set(result.pending.id,{responseId:result.id,request:result.pending})
      if(pending.size>100)pending.delete(pending.keys().next().value)
    }
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result))
  }catch(e){
    if([400,422].includes(e.status))return send(400,'Agent rejected the input. Revise the request.')
    if(e.status===409)return send(409,'Request conflict. Check the conversation before trying again.')
    send(502,e.code==='ERR_MODULE_NOT_FOUND'?'Install the SDK on the server first.':
      [401,403].includes(e.status)?'Check the server key and Agent permissions.':
      e.status===429?'Too many requests. Wait a moment and retry.':
      'Could not confirm the result. The task may still be running. Retry with the same request.')
  }
})
}
if(import.meta.main) makeServer().listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:3210'))
