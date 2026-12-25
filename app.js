const $=s=>document.querySelector(s)
const box=$('textarea'), send=$('#compose button'), state=$('#state'), actions=$('#actions')
let conversation, busy=false
function add(parent,tag,text=''){
  const node=document.createElement(tag)
  node.textContent=text
  parent.append(node)
  return node
}
function button(parent,text,action){
  const node=add(parent,'button',text)
  node.type='button'
  node.onclick=action
}
function message(text,user=false){
  const item=add($('#thread'),'article')
  if(user)item.className='user'
  add(item,'b',user?'You':'GoStudio')
  item.append(text)
  return item
}
function update(){
  send.disabled=busy||!box.value.trim()
}
box.oninput=update
box.onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!matchMedia('(pointer: coarse)').matches){
    e.preventDefault()
    if(!send.disabled) $('#compose').requestSubmit()
  }
}
$('#reset').onclick=()=>location.reload()
for(const card of document.querySelectorAll('.cards button')){
  card.onclick=()=>{box.value=card.dataset.prompt;update();box.focus()}
}
$('#compose').onsubmit=e=>{
  e.preventDefault()
  if(send.disabled)return
  const input=box.value.trim()
  box.value=''
  submit({input,conversation},input)
}
function submit(body,label){
  $('#intro').hidden=true
  message(label,true)
  run({...body,key:crypto.randomUUID()})
}
function questions(p,id){
  const prompt=p.prompt??p
  const form=add(actions,'form')
  form.setAttribute('aria-label','Agent request')
  const title=typeof prompt==='string'?prompt:prompt.message||prompt.title||prompt.text
  add(form,'b',title||'More information needed')
  const answer=(answer,label)=>{
    const summary=[title,...(p.questions??[]).map(q=>q.text)].join('\n')
    message(p.target?summary+' (revision '+p.target.revision+')':summary)
    submit({id,answer:{input_request_id:p.id,answer}},label)
  }
  const decisions=p.accepted_answers
  if(p.kind==='approval'&&Array.isArray(decisions)&&title){
    add(form,'p','Target '+p.target.item_id+' · revision '+p.target.revision+'. Approval may incur charges.')
    for(const decision of decisions){
      if(['approve','reject'].includes(decision))
        button(form,decision==='approve'?'Approve action':'Reject action',()=>answer({kind:'approval',decision},decision))
    }
    if(form.querySelector('button'))return
  }
  const qs=p.questions
  if(!qs?.length){
    add(form,'p','This request format is unsupported. Start a new chat to try a different goal.')
    return
  }
  const fields=qs.map((q,i)=>{
    const group=add(form,'fieldset')
    add(group,'legend',q.text||'Question '+(i+1))
    for(const option of q.options??[]){
      const label=add(group,'label')
      const input=add(label,'input')
      input.type=q.multiple?'checkbox':'radio'
      input.name='q'+i
      input.value=option.id
      label.append(' '+option.label)
      if(option.description)add(label,'span',' — '+option.description)
    }
    if(q.multiple)add(group,'p','Choose one or more options.')
    if(q.allow_text){
      const input=add(add(group,'label','Your answer'),'input')
      input.type='text'
      input.maxLength=2000
    }
    return group
  })
  add(form,'button','Continue')
  form.onsubmit=e=>{
    e.preventDefault()
    const labels=[]
    const answers=fields.map((group,i)=>{
      const checked=[...group.querySelectorAll(':checked')]
      const text=group.querySelector('[type=text]')?.value.trim()
      labels.push(...checked.map(c=>c.parentNode.textContent.trim()))
      if(text)labels.push(text)
      return {question_id:qs[i].id,selected_option_ids:checked.map(c=>c.value),...(text?{text}:{})}
    })
    if(answers.some(a=>!a.text&&!a.selected_option_ids.length||a.selected_option_ids.length>20)){
      state.textContent='Answer every question and choose at most 20 options per question.'
      state.scrollIntoView({block:'center'})
      return
    }
    answer({kind:'answers',answers},labels.join(' · '))
  }
}
async function run(body){
  if(busy)return
  busy=box.disabled=$('#reset').disabled=true
  update()
  actions.replaceChildren()
  const start=Date.now()
  state.textContent='Waiting for fal Agent… '
  const elapsed=add(state,'span')
  elapsed.setAttribute('aria-hidden','true')
  const tick=()=>elapsed.textContent=Math.floor((Date.now()-start)/1000)+'s'
  tick()
  const timer=setInterval(tick,1000)
  state.scrollIntoView({block:'center'})
  let locked=!!body.answer
  try{
    const response=await fetch('/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    const r=await response.json()
    if(!response.ok){
      state.textContent=r.message
      if([400,409,413].includes(response.status)){
        if(body.input)box.value=body.input
        else state.textContent+=' Start a new chat to continue.'
        return
      }
      button(actions,'Retry request',()=>run(body))
      return
    }
    conversation=r.conversation||conversation
    locked=r.active||r.retrySaved
    state.textContent=''
    const item=message(r.text||(r.pending?'Please respond below.':r.media.length?'Available results':'No media returned.'))
    if(r.issue)add(item,'div',r.issue).className='warning'
    for(const [i,file] of r.media.entries()){
      const name=(file.final?'Final ':'')+file.type+' '+(i+1)
      const media=add(item,file.type==='image'?'img':'video')
      media.controls=true
      if(file.type==='video'){media.preload='metadata';media.playsInline=true}
      media.alt=name
      media.setAttribute('aria-label',name)
      media.onerror=()=>media.replaceWith('Preview unavailable. The link may have expired.')
      media.src=file.url
      const link=add(item,'a','Open '+name+' ↗')
      link.href=file.url
      link.target='_blank'
      link.rel='noreferrer'
    }
    if(r.missing)add(item,'p',r.missing+' artifact(s) without a supported preview.')
    if(r.pending)questions(r.pending,r.id)
    else if(locked)button(actions,'Retry request',()=>run(body))
    else if(r.issue&&body.input)button(actions,'Run again (may cost more)',()=>submit({input:body.input,conversation},body.input))
    ;(r.pending?actions:item).scrollIntoView({block:'start'})
  }catch(e){
    state.textContent='Connection interrupted. The task may still be running.'
    button(actions,'Retry request',()=>run(body))
  }finally{
    clearInterval(timer)
    busy=$('#reset').disabled=false
    box.disabled=locked
    update()
    const control=actions.querySelector('input,button')
    if(control)control.focus()
    else if(locked)$('#reset').focus()
    else box.focus({preventScroll:true})
  }
}
