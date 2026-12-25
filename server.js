import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'

export function snapshot(r){
  const media=[]
  let missing=0
  for(const a of r.artifacts ?? []){
    const before=media.length
    for(const f of a.files ?? []){
      const type=(f.mime_type || f.content_type || '').split('/')[0]
      if(['image','video'].includes(type) && /^https:\/\//i.test(f.url))
        media.push({type,url:f.url,role:f.role,final:r.final_artifacts?.some(x=>x.id===a.id)})
    }
    if(media.length===before) missing++
  }
  const phase=r.fal.phase
  const pending=phase==='waiting_for_input' ? r.pending_inputs?.[0] : null
  const issue=r.fal.pending_submission ? 'Answer saved but execution paused. Retry the same answer.'
    : pending ? ''
    : phase==='waiting_for_input' ? 'No question available. Check again.'
    : r.status!=='completed' || r.error ? 'Task '+r.status+'. Available files are shown below.'
    : r.output?.some(o=>o.type==='fal.operation' && (o.error || o.status==='failed')) ? 'Some operations failed.'
    : ''
  return {id:r.id,conversation:r.fal.conversation_id,status:r.status,phase,
    text:r.output_text,media,missing,issue,retrySaved:!!r.fal.pending_submission,
    pending:r.fal.pending_submission?null:pending}
}

export async function execute(agent,b){
  const opts={idempotencyKey:b.key,timeoutMs:300000}
  if(b.answer){
    await agent.responses.answer(b.id,b.answer,opts)
    return snapshot(await agent.responses.wait(b.id,{timeoutMs:300000}))
  }
  return snapshot(await agent.run({input:b.input,...(b.conversation?{conversation:b.conversation}:{})},opts))
}

const files={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']}
const port=3210
let agent
const server=createServer(async(req,res)=>{
  const send=(code,message)=>res.writeHead(code,{'Content-Type':'application/json'}).end(JSON.stringify({message}))
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src https:; media-src https:; frame-ancestors 'none'; base-uri 'none'")
  if(req.headers.host!=='127.0.0.1:'+port) return send(403,'Use the local address in README.')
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
    const b=JSON.parse(raw)
    if(!/^[a-f0-9-]{36}$/.test(b?.key) || !(b.answer ? typeof b.id==='string' && b.answer.input_request_id : typeof b.input==='string' && b.input.trim() && b.input.length<=4000))
      return send(400,'Check your message.')
    if(!process.env.FAL_KEY) return send(503,'Studio is offline. Configure the server key and restart.')
    agent??=(await import('@fal-ai/client')).createFalClient().agent
    const result=await execute(agent,b)
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result))
  }catch(e){
    send(502,e.code==='ERR_MODULE_NOT_FOUND'?'Install the SDK on the server first.':
      [401,403].includes(e.status)?'Check the server key and Agent permissions.':
      e.status===429?'Too many requests. Wait a moment and retry.':
      'Could not confirm the result. The task may still be running. Retry with the same request.')
  }
})
if(import.meta.main) server.listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:3210'))
