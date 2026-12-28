import {creators,plan,recordLook} from './makeup.js'
import {id} from './inventory.js'
const el=k=>document.getElementById(k)
export function renderStudio(items,looks,save,esc,msg){
 const options=a=>a.map(x=>'<option>'+esc(x)+'</option>').join('')
 const productList=items.filter(p=>!p.wish&&!p.empty).map(p=>'<option value="'+p.id+'">'+esc(p.brand+' · '+p.name)+'</option>').join('')
 el('body').insertAdjacentHTML('beforeend',`<section class=panel>
 <h2>Use what I own</h2><div class=two><label>Creator reference<select id=artist><option>Independent</option>${options(creators)}</select></label>
 <label>Color story<input id=mood placeholder="Soft brown"></label><label>Occasion<input id=occasion></label><label>Minutes<input id=minutes type=number min=2 max=90 value=15></label>
 <label>Anchor palette<select id=anchor><option value="">Any verified palette</option>${productList}</select></label>
 <label>Finish<input id=finish></label><label>Exclude ingredients or colors, comma separated<input id=avoid></label>
 <label>Reference or tutorial URL<input id=tutorial type=url></label><label>Timestamp<input id=stamp placeholder="mm:ss"></label>
 <label>Technique from source<input id=method></label><label>Usage rights<input id=rightsLook></label></div>
 <label><input type=checkbox checked id=priority> Prioritize active goals</label>
 <button id=quick class=primary>Build routine</button><div id=steps aria-live=polite></div>
 <div class=row><button id=keep>Save routine</button><button id=worn>Log checked products</button></div></section>
 <h2>Saved routines</h2><div id=journal></div>`)
 let steps=[],request,token
 const view=s=>[s.brand,s.name,s.shade,s.position,...s.attributes].filter(Boolean).join(' · ')
 function paint(){
  el('steps').innerHTML='<p>Rule-based inspiration · '+esc(request.artist)+' · '+esc(request.occasion)+'</p>'+(steps.length?steps.map((s,n)=>`<article class=panel><label><input type=checkbox data-wear="${n}">${n+1}. ${esc(s.area)} · ${esc(view(s))}</label>
  ${s.color?'<span class=chip style="background:'+s.color+'"></span>':''}<p>${esc(s.tool)} · ${esc(s.technique)}</p><small>${esc(s.why)} · ${esc(s.proof)} ${esc(s.warning)}</small>
  ${s.alternates.length?'<label>Swap verified shade<select data-swap="'+n+'">'+[s,...s.alternates].map((v,i)=>'<option value="'+i+'">'+esc(view(v))+'</option>').join('')+'</select></label><button data-next="'+n+'">Regenerate step</button>':''}</article>`).join(''):'No eligible label-verified shade. Review shade sources and allowed placements in Product details.')
  el('worn').disabled=el('keep').disabled=!steps.length
  const swap=(i,j)=>{
   const s=steps[i],choices=[s,...s.alternates],q=choices.splice(j,1)[0]
   if(steps.some((x,t)=>t!==i&&x.product===q.product&&x.pan===q.pan))return msg('Shade is already used.')
   steps[i]={...q,alternates:choices.map(({alternates,...v})=>v),number:+i+1}
   paint()
  }
  for(const s of document.querySelectorAll('[data-swap]'))s.onchange=()=>swap(+s.dataset.swap,+s.value)
  for(const b of document.querySelectorAll('[data-next]'))b.onclick=()=>swap(+b.dataset.next,1)
 }
 function build(){
  const val=k=>el(k).value.trim()
  request={artist:val('artist'),mood:val('mood'),occasion:val('occasion'),minutes:+val('minutes'),finish:val('finish'),anchor:val('anchor'),priority:el('priority').checked,exclusions:val('avoid').toLowerCase().split(',').map(t=>t.trim()).filter(Boolean),tutorial:val('tutorial'),timestamp:val('stamp'),technique:val('method'),rights:val('rightsLook')||null}
  steps=plan(items,request);token=id();paint()
 }
 for(const x of el('quick').parentElement.querySelectorAll('input,select'))x.oninput=build
 el('quick').onclick=build
 el('keep').onclick=()=>{
  if(!steps.length||request.tutorial&&!/^https:\/\//.test(request.tutorial))return msg('Check tutorial URL or leave it blank.')
  save(items,[{mood:request.mood||'Routine',text:steps.map((s,i)=>(i+1)+'. '+view(s)+' · '+s.area+' · '+s.technique).join('\n'),request,steps:steps.map(({product,pan,area})=>({product,pan,area}))},...looks])
 }
 el('worn').onclick=()=>{
  try{
   const selected=[...document.querySelectorAll('[data-wear]:checked')].map(x=>steps[+x.dataset.wear])
   save(recordLook(items,selected,new Date().toISOString(),token,request))
  }catch(e){msg(e.message)}
 }
 for(const [i,r]of looks.entries()){
  const row=document.createElement('article')
  row.className='panel'
  row.innerHTML='<b>'+esc(r.mood)+'</b><pre>'+esc(r.text)+'</pre>'+(r.request?.tutorial&&/^https:\/\//.test(r.request.tutorial)?'<a target=_blank rel=noreferrer href="'+esc(r.request.tutorial)+'">Original reference · '+esc(r.request.timestamp)+'</a>':'')+'<button>Remove saved routine</button>'
  row.querySelector('button').onclick=()=>save(items,looks.filter((_,j)=>j!==i))
  el('journal').append(row)
 }
 const ids=new Set(items.flatMap(p=>p.events?.filter(x=>x.kind==='wear'&&x.pans&&!p.events.some(v=>v.undo===x.id)).map(x=>x.id)||[]))
 for(const receipt of ids){
  const b=document.createElement('button')
  b.textContent='Undo logged routine · '+items.find(p=>p.events?.some(x=>x.id===receipt)).events.find(x=>x.id===receipt).at.slice(0,10)
  b.onclick=()=>save(recordLook(items,items.flatMap(p=>(p.events?.find(e=>e.id===receipt)?.pans||[]).map(pan=>({product:p.id,pan}))),new Date().toISOString(),receipt,{},true))
  el('journal').append(b)
 }
 build()
}
