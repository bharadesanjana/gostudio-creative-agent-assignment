import test from 'node:test'
import assert from 'node:assert/strict'
import {execute,snapshot} from './server.js'

const done={id:'r',status:'completed',fal:{conversation_id:'c',phase:'finished'}}
test('run takes input and conversation, with replay key in options',async()=>{
  const agent={run:async(body,opts)=>{
    assert.deepEqual(body,{input:'goal',conversation:'c'})
    assert.equal(opts.idempotencyKey,'k')
    return done
  }}
  assert.equal((await execute(agent,{input:'goal',key:'k',conversation:'c'})).conversation,'c')
})
test('pause and resume the original response',async()=>{
  const pending={id:'request',kind:'clarification',status:'pending',prompt:'Choose',questions:[{id:'q',text:'Color?',multiple:false,options:[],allow_text:true}]}
  const paused={...done,status:'in_progress',fal:{phase:'waiting_for_input'},pending_inputs:[pending]}
  assert.deepEqual(snapshot(paused).pending,pending)
  const calls=[]
  const agent={responses:{
    answer:async(id,a,o)=>{calls.push([id,a,o.idempotencyKey]);return done},
    wait:async id=>{calls.push(id);return done}
  }}
  const answer={input_request_id:'request',answer:{kind:'answers',answers:[{question_id:'q',text:'blue',selected_option_ids:[]}]}}
  assert.equal((await execute(agent,{answer,id:'r',key:'k'})).status,'completed')
  assert.deepEqual(calls,[['r',answer,'k'],'r'])
  paused.fal.pending_submission={}
  assert.match(snapshot(paused).issue,/saved/)
})
test('preserve partial media, mark finals, exclude unsafe and absent files',()=>{
  const result=snapshot({...done,status:'failed',final_artifacts:[{id:'v'}],artifacts:[
    {id:'a',files:[{mime_type:'image/png',url:'https://example.org/a'},{mime_type:'image/png',url:'javascript:void(0)'}]},
    {id:'v',files:[{mime_type:'video/mp4',url:'https://example.org/v'}]}, {id:'empty'}]})
  assert.match(result.issue,/failed/)
  assert.deepEqual(result.media.map(f=>[f.type,f.final]),[['image',false],['video',true]])
  assert.equal(result.missing,1)
})
test('handled operation failures and terminal stops remain visible',()=>{
  assert.ok(snapshot({...done,output:[{type:'fal.operation',status:'failed'}]}).issue)
  for(const status of ['cancelled','incomplete'])assert.ok(snapshot({...done,status}).issue)
})
test('transport failures propagate without an automatic second run',async()=>{
  let attempts=0
  await assert.rejects(execute({run:async()=>{attempts++;throw Error('offline')}},{input:'goal'}),/offline/)
  assert.equal(attempts,1)
})
