import {day,uncertainty,dateOK,useStep,id} from './inventory.js'
import {goal,barcode} from './model.js'
export const creators=['Lisa Eldridge','Pat McGrath','Danessa Myricks','Robert Welsh','NikkieTutorials','Alexandra Anele']
export const stepsByType={Eyeshadow:'lid','Face palette':'cheek',Foundation:'base',Concealer:'base',Powder:'base',Brows:'brow',Blush:'cheek',Bronzer:'cheek',Highlighter:'highlight',Lipstick:'lip','Lip gloss':'lip',Mascara:'lash',Eyeliner:'liner'}
const tools={'lid':'Flat shadow brush','crease':'Soft crease brush','outer corner':'Small blending brush',cheek:'Cheek brush',base:'Complexion brush',brow:'Brow brush',lip:'Lip brush',lash:'Wand',liner:'Fine liner brush',highlight:'Small tapered brush'}
export const placements=Object.keys(tools)
const tips={base:'Blend outward in a thin layer.',lid:'Press on the lid, then soften the edge.',crease:'Blend the transition in short arcs.','outer corner':'Deepen the outer corner last, blending inward.',cheek:'Build up gradually and blend the perimeter.',lip:'Apply within the lip line.',brow:'Fill only visible gaps.',lash:'Comb through the lashes.',liner:'Keep close to the lash line.',highlight:'Tap on the high points.'}
function eligible(p,request){
 const date=day()
 if(uncertainty(p)||p.wish||p.empty||p.unowned||p.deleted||p.recalled||p.recallHold||p.excluded||p.expired||p.status==='finished'||p.status==='unowned')return false
 if([p.opened,p.expiry].some(x=>x&&!dateOK(x))||p.expiry&&p.expiry<date||p.opened&&p.opened>date)return false
 if(request.blocked?.map(String).includes(String(p.id)))return false
 return !(request.exclusions||[]).some(t=>!p.ingredients||[p.brand,p.name,p.ingredients,p.shade].join(' ').toLowerCase().includes(t.toLowerCase()))
}
export function candidates(items,request={}){
 const out=[]
 for(const p of items.filter(p=>eligible(p,request))){
  const list=p.pans?.length?p.pans:[{id:'whole',name:p.name,usesAllowed:[],...p.label}]
  for(const pan of list){
   if(pan.verified!==true||!pan.name||pan.empty||pan.excluded||pan.recalled||pan.expired||pan.check||pan.expiry&&(!dateOK(pan.expiry)||pan.expiry<day()))continue
   if(pan.id==='whole'&&['Eyeshadow','Face palette'].includes(p.cat))continue
   if((request.exclusions||[]).some(x=>!pan.ingredients||pan.ingredients.toLowerCase().includes(x.toLowerCase())||pan.name.toLowerCase().includes(x.toLowerCase())))continue
   const target=goal(p)
   for(const area of pan.usesAllowed||[]){
    if(!Object.hasOwn(tools,area)||pan.prohibited?.includes(area)||p.prohibited?.includes(area))continue
    if(p.warning&&!pan.warningReviewed)continue
    const verified=['family','depth','undertone','finish'].every(k=>typeof pan[k]==='string'&&pan[k].trim())
    if(!verified||!pan.evidence?.trim()||!pan.placementProof?.trim())continue
    if(request.finish&&pan.finish.toLowerCase()!==request.finish.toLowerCase())continue
    if(request.family&&pan.family.toLowerCase()!==request.family.toLowerCase())continue
    const code=JSON.stringify([p.id,pan.id,area])
    const matching=[pan.family,pan.finish,pan.depth,pan.undertone].filter(x=>String(request.mood||'').toLowerCase().includes(x.toLowerCase()))
    const anchor=String(p.id)===String(request.anchor)
    const priority=!!(request.priority&&target&&!target.done)
    const rank=(anchor?200:0)+(priority?60:0)+matching.length*6-Math.min(4,(+pan.uses||0)/10)
    out.push({code,product:p.id,pan:pan.id,area,name:p.name,brand:p.brand,shade:pan.name,position:pan.position||null,color:/^#[0-9a-f]{6}$/i.test(pan.swatch)?pan.swatch:null,warning:p.warning||'',proof:pan.placementProof,attributes:[pan.family,pan.finish,pan.depth,pan.undertone],rank,why:[anchor?'Anchor palette':'',priority?'Active Project Pan goal':'',...matching].filter(Boolean).join(' · ')||'Verified placement and availability',tool:tools[area],technique:tips[area]})
   }
  }
 }
 return out.sort((a,b)=>b.rank-a.rank||a.code.localeCompare(b.code))
}
export function plan(products,request={}){
 const options=candidates(products,request)
 if(request.anchor&&!options.some(x=>String(x.product)===String(request.anchor)))return []
 const seen=new Set(),steps=[],budget=Math.min(90,Math.max(0,Number(request.minutes??15)))
 for(const area of Object.keys(tips)){
  const all=options.filter(x=>x.area===area&&!seen.has(x.product+'|'+x.pan))
  if(all.length){
   const top=all[0]
   seen.add(top.product+'|'+top.pan)
   steps.push({...top,alternates:all.slice(1),number:steps.length+1})
  }
 }
 const max=Math.floor(budget/2)
 if(!max)return []
 if(request.anchor&&steps.length>max&&!steps.slice(0,max).some(x=>String(x.product)===String(request.anchor))){
   const index=steps.findIndex(x=>String(x.product)===String(request.anchor))
   if(index<0)return []
   steps.splice(max-1,1,steps[index])
 }
 return steps.slice(0,max).map((x,i)=>({...x,number:i+1}))
}
export function validatePlan(raw,options,limit=12){
 if(!raw||Object.keys(raw).join()!=='steps'||!Array.isArray(raw.steps)||!raw.steps.length||raw.steps.length>limit)throw Error('Invalid steps')
 const allowed=new Map(options.map(x=>[x.code,x]))
 const seen=new Set()
 return raw.steps.map((x,n)=>{
   if(!x||typeof x!=='object'||Object.keys(x).sort().join()!=='area,pan,product')throw Error('Untrusted model fields')
   const opt=allowed.get(JSON.stringify([x.product,x.pan,x.area]))
   if(!opt||seen.has(opt.area))throw Error('Unknown or restricted step')
   seen.add(opt.area)
   return {...opt,number:n+1,alternates:options.filter(v=>v.code!==opt.code&&v.area===opt.area)}
 })
}
export function recordLook(items,steps,at,receipt,request={},undo=false){
 const picked=new Map()
 if(!steps.length)throw Error('Choose the products actually worn')
 if(!undo){
  const fresh=new Set(candidates(items,request).map(x=>x.code))
  if(steps.some(x=>!fresh.has(x.code)))throw Error('Collection changed. Build a new look.')
 }
 for(const s of steps){
  if(!picked.has(s.product))picked.set(s.product,new Set())
  picked.get(s.product).add(s.pan)
 }
 if(!undo&&items.some(p=>p.events?.some(e=>e.id===receipt)))return items
 return items.map(p=>{
  if(!picked.has(p.id))return p
  const pans=[...picked.get(p.id)]
  if(undo){
   const prior=p.events?.find(e=>e.kind==='wear'&&e.id===receipt)
   if(!prior||p.events.some(x=>x.undo===receipt))return p
   return {...useStep(p,null,-1,at,receipt),pans:(p.pans||[]).map(q=>prior.pans.includes(q.id)?{...q,uses:Math.max(0,+q.uses-1)}:q)}
  }
  const next=useStep(p,null,1,at,receipt)
  next.events.at(-1).pans=pans
  next.pans=(next.pans||[]).map(q=>pans.includes(q.id)?{...q,uses:(+q.uses||0)+1}:q)
  return next
 })
}
export const classification=['Official statement','Reporting','Promotion','Commentary','Unconfirmed','Court filing','PR Newswire']
export function normalizeArticle(x){
 const u=new URL(x.url)
 if(u.protocol!=='https:'||u.username||u.password)throw Error('HTTPS source required.')
 u.hash=''
 for(const k of Array.from(u.searchParams.keys()))if(/^(utm_|fbclid|igsh|gclid)/i.test(k))u.searchParams.delete(k)
 return {...x,url:u.href,classification:classification.includes(x.classification)?x.classification:'Unconfirmed',corrections:x.corrections||[]}
}
export function independentFeed(stories,view,asOf=Date.now()){
 const rows=new Map(),alerts=[]
 for(const rec of stories){
  const x=normalizeArticle(rec)
  if(x.notice){alerts.push(x);continue}
  if(!Number.isFinite(Date.parse(x.date))||Date.parse(x.date)>asOf||asOf-Date.parse(x.date)>(view.days===1?1:7)*864e5)continue
  const key=x.syndicatedId||x.url
  let stored=rows.get(key)
  if(!stored)rows.set(key,stored={...x,sources:[]})
  if(!stored.sources.some(s=>s.url===x.url))stored.sources.push(x)
  if(x.correction)stored.corrections.push(x.correction)
 }
 return {stories:[...rows.values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)),alerts}
}
export function recallStatus(rec,product,asOf=Date.now()){
 if(!rec?.ok||!Array.isArray(rec.rows)||!rec.rows.length)return {status:'unavailable',matches:[]}
 const age=asOf-Date.parse(rec.checkedAt)
 if(!(age>=0&&age<864e5))return {status:'stale',matches:[]}
 const equal=(a,b)=>a&&b&&String(a).trim().toLowerCase()===String(b).trim().toLowerCase()
 const matches=[]
 for(const row of rec.rows){
  if(!row||!row.action||!/^https:\/\/(?:[a-z0-9-]+\.)*(?:fda\.gov|canada\.ca|canada\.gc\.ca)\//i.test(row.action)||!row.date||!dateOK(row.date))continue
  const exactProduct=!!(row.code&&product.code&&barcode(row.code)&&typeof row.code==='string'&&typeof product.code==='string'&&row.code.padStart(14,'0')===product.code.padStart(14,'0'))
  if(!exactProduct&&(!product.brand||!String(row.description||'').toLowerCase().includes(product.brand.toLowerCase())))continue
  const facts=['market','variant','lot']
  const match=exactProduct&&facts.every(k=>equal(row[k],product[k]))&&row.classification&&row.confirmed===true
  matches.push({...row,certainty:match?'exact':'potential',lifecycle:row.terminated?'terminated':'review'})
 }
 return {status:matches.length?'review':'no confirmed match in this sample',matches}
}
