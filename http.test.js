import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {makeServer,execute,snapshot} from './server.js'

const done={id:'r',status:'completed',fal:{conversation_id:'c',phase:'finished'}}
const paused=request=>({...done,status:'in_progress',fal:{...done.fal,phase:'waiting_for_input'},
  pending_inputs:[{type:'fal.input_request',id:'p',status:'pending',prompt:'Choose',...request}]})
const question={kind:'clarification',questions:[{id:'q',text:'Color?',options:[{id:'red',label:'Red'},{id:'blue',label:'Blue'}],multiple:false,allow_text:false}]}
const command=()=>({key:crypto.randomUUID(),input:'make a poster'})
const reply=answer=>({id:'r',key:crypto.randomUUID(),answer:{input_request_id:'p',answer}})

async function local(t,agent){
  const server=makeServer(()=>agent)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  const origin='http://127.0.0.1:'+server.address().port
  const post=(body,site=origin)=>fetch(origin+'/chat',{method:'POST',
    headers:{origin:site,'content-type':'application/json'},
    body:typeof body==='string'?body:JSON.stringify(body)})
  return {post,origin}
}
test('HTTP static allowlist, CSP and missing configuration',async t=>{
  const {post,origin}=await local(t,null)
  for(const path of ['/','/style.css','/app.js']){
    const res=await fetch(origin+path)
    assert.equal(res.status,200)
    assert.match(res.headers.get('content-security-policy'),/frame-ancestors 'none'/)
    assert.doesNotMatch(await res.text(),/FAL_KEY|@fal-ai/)
  }
  for(const path of ['/server.js','/package.json','/.env'])
    assert.equal((await fetch(origin+path)).status,404)
  assert.equal((await post(command())).status,503)
})
test('HTTP rejects cross-origin, malformed, oversize and invalid input before SDK access',async t=>{
  let runs=0
  const {post}=await local(t,{run(){runs++;return done}})
  assert.equal((await post(command(),'https://example.org')).status,403)
  for(const bad of ['{','null',{...command(),input:' '},{...command(),input:'x'.repeat(4001)},
    {...command(),conversation:{}},{...command(),key:['x']},reply({kind:'approval',decision:'approve'})])
    assert.equal((await post(bad)).status,400)
  assert.equal((await post('x'.repeat(64001))).status,413)
  assert.equal(runs,0)
})
test('HTTP approval checks allowed decisions, response identity and exact replay',async t=>{
  const calls=[]
  const {post}=await local(t,{run:()=>paused({kind:'approval',target:{item_id:'op',revision:1},accepted_answers:['reject']}),
    responses:{answer(id,body,opts){calls.push([id,body,opts.idempotencyKey]);return done},wait:()=>done}})
  assert.equal((await (await post(command())).json()).pending.target.revision,1)
  const valid=reply({kind:'approval',decision:'reject'})
  for(const bad of [reply({kind:'approval',decision:'approve'}),{...valid,id:'other'}])
    assert.equal((await post(bad)).status,400)
  for(let i=0;i<2;i++)assert.equal((await post(valid)).status,200)
  assert.equal((await post({...valid,key:crypto.randomUUID()})).status,400)
  assert.deepEqual(calls,Array(2).fill(['r',valid.answer,valid.key]))
})
test('HTTP clarification enforces question constraints',async t=>{
  const {post}=await local(t,{run:()=>paused(question),responses:{answer:()=>done,wait:()=>done}})
  await post(command())
  const row={question_id:'q',selected_option_ids:['red']}
  const send=answers=>post(reply({kind:'answers',answers}))
  for(const rows of [[],[row,row],[{...row,text:'unexpected'}],[{...row,question_id:'wrong'}],
    ...[[],['red','blue'],['red','red'],['green']].map(selected_option_ids=>[{...row,selected_option_ids}])])
    assert.equal((await send(rows)).status,400)
  assert.equal((await send([row])).status,200)
})
test('HTTP sanitizes transport errors',async t=>{
  const {post}=await local(t,{run(){throw Object.assign(Error('private details'),{status:429})}})
  const res=await post(command())
  assert.equal(res.status,502)
  const text=await res.text()
  assert.match(text,/Wait/)
  assert.doesNotMatch(text,/private details/)
})
test('conflict retrieves current input; saved submission does not wait',async()=>{
  const body=reply({kind:'approval',decision:'reject'})
  const responses={answer(){throw {status:409}},retrieve(id){assert.equal(id,'r');return paused(question)}}
  assert.equal((await execute({responses},body)).pending.kind,'clarification')
  responses.answer=()=>({...done,status:'in_progress',fal:{phase:'running',pending_submission:{action:'retry_input'}}})
  assert.equal((await execute({responses},body)).retrySaved,true)
})
test('active states and unsafe media cannot masquerade as completed results',()=>{
  for(const status of ['queued','in_progress'])assert.ok(snapshot({...done,status}).active)
  const files=['https://','http://example.org','https://user@example.org'].map(url=>({url,mime_type:'image/png'}))
  assert.deepEqual(snapshot({...done,artifacts:[{files}]}).media,[])
})
test('installed alpha derived views survive explicit projection',async t=>{
  let sdk
  try{sdk=await import('./node_modules/@fal-ai/client/src/agent/response.js')}
  catch(e){if(e.code==='ERR_MODULE_NOT_FOUND')return t.skip('SDK absent');throw e}
  const artifact={id:'img',type:'fal.artifact',revision:1,kind:'media',media_type:'image',
    files:[{role:'output',mime_type:'image/png',url:'https://example.org/img'}]}
  const view=sdk.agentResponseView({...done,output:[artifact],fal:{...done.fal,
    sequence_number:1,final_artifact_ids:['img'],pending_input_ids:[]}})
  assert.equal(JSON.parse(JSON.stringify(view)).artifacts,undefined)
  assert.equal(snapshot(view).media[0].final,true)
})
