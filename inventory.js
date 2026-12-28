/** Local and server-side inventory rules. No UI, database or model dependencies. */
import {categories,brandName,brandKey,goal,barcode} from './model.js'
export const day=()=>new Date().toLocaleDateString('sv-SE')
const dollars=v=>v===''||v==null?null:Number(v)
const nonnegative=(n)=>typeof n==='number'&&Number.isFinite(n)&&n>=0
export function prices(p) {
  // Old price fields were reference prices. Never assume that they were paid.
  const list=dollars(p.listPrice??p.price), paid=dollars(p.paidPrice??(p.paid===true?p.price:null))
  const extra=['tax','duties','shipping'].map(k=>dollars(p[k]))
  const landed=[paid,...extra].every(nonnegative)?extra.reduce((a,b)=>a+b,paid):null
  return {list,paid,landed,currency:p.currency||null,perUse:paid!==null&&p.uses>0?paid/p.uses:null}
}
export function totals(rows) {
  const sums=new Map()
  for(const p of rows){
    const {currency,list,paid,landed}=prices(p)
    const key=currency||'Unspecified'
    const bucket=sums.get(key)??{currency:key,total:0,list:0,paid:0,landed:0,known:{list:0,paid:0,landed:0}}
    bucket.total++
    for(const [k,v]of Object.entries({list,paid,landed}))if(nonnegative(v)){
      bucket.known[k]++
      bucket[k]=Math.round((bucket[k]+v+Number.EPSILON)*100)/100
    }
    sums.set(key,bucket)
  }
  return [...sums.values()]
}
export const id=()=>crypto.randomUUID()
export const normalized=s=>String(s??'').normalize('NFKD').replace(/\p{Mark}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
export function dateOK(s){
 return typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
}
export function uncertainty(p){
 return p.productionHold===true||!!p.check||p.identified===false||!p.name?.trim()||!p.brand?.trim()||
   (p.number!=null&&p.identityConfirmed!==true)
}
export function validateProduct(p){
 if(!p||typeof p!=='object'||Array.isArray(p)||!(Number.isSafeInteger(p.id)&&p.id>0)||typeof p.name!=='string'||!p.name.trim()||!categories.includes(p.cat))throw Error('Check product identity and category.')
 for(const k of ['number','uses','goal','count'])if(p[k]!=null&&p[k]!==''&&(!Number.isSafeInteger(+p[k])||+p[k]<0))throw Error('Check counts.')
 for(const k of ['price','paidPrice','listPrice','shipping','tax','duties','startWeight','currentWeight','grams'])if(p[k]!=null&&p[k]!==''&&!nonnegative(+p[k]))throw Error('Check amounts.')
 if(p.currency&&!/^[A-Z]{3}$/.test(p.currency))throw Error('Use a three-letter currency.')
 if(p.history&&(!Array.isArray(p.history)||p.history.length>Number(p.uses||0)||p.history.some(x=>typeof x!=='string'||!dateOK(x.slice(0,10))||!Number.isFinite(Date.parse(x)))))throw Error('Check wear dates.')
 if(p.photo&&!/^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/i.test(p.photo))throw Error('Check image format.')
 if(p.code&&(typeof p.code!=='string'||!barcode(p.code)))throw Error('Check barcode.')
 if(p.pans!=null&&(!Array.isArray(p.pans)||p.pans.length>500||p.pans.some(q=>!q||typeof q.id!=='string'||!/^[\w-]{1,72}$/.test(q.id)||!q.name?.trim()||!Array.isArray(q.usesAllowed)||q.usesAllowed.some(x=>!['lid','crease','outer corner','base','cheek','lip','brow','lash','liner','highlight'].includes(x)))||new Set(p.pans.map(q=>q.id)).size!==p.pans.length))throw Error('Check pan IDs and placement labels.')
 for(const field of ['weighIns','events','observations','sources','ingredientSets','goals','progressPhotos','lots','purchases'])if(p[field]!=null&&!Array.isArray(p[field]))throw Error('Expected a record list.')
 return p
}
export function stage(raw,current=[],routines=[]){
 const legacy=Array.isArray(raw), products=legacy?raw:raw?.products
 if(!Array.isArray(products)||products.length>5000||!legacy&&raw.version!=null&&![1,2,3,4].includes(raw.version))throw Error('Use a supported shelf backup.')
 const looks=legacy||!raw.looks?routines:raw.looks
 if(!Array.isArray(looks)||looks.some(r=>typeof r?.mood!=='string'||typeof r?.text!=='string'))throw Error('Check saved routines.')
 const rows=[],duplicates=[],proposed=[],used=new Map(),ids=new Set(),changes=[]
 const byId=new Map(current.map(p=>[p.id,p]))
 const key=p=>[brandKey(p.brand),normalized(p.name),normalized(p.shade)].join(':')
 for(const x of current)used.set(key(x),x.id)
 for(const [index,p] of products.entries()){
  validateProduct(p)
  const old=byId.get(p.id), other=used.get(key(p)), repeat=ids.has(p.id)
  const blocked=repeat||!!old||(other!=null&&other!==p.id)
  const diff=old?Array.from(new Set([...Object.keys(old),...Object.keys(p)])).filter(k=>JSON.stringify(old[k])!==JSON.stringify(p[k])):[]
  const action=repeat?'Repeated ID':old?(diff.length?'Keep edits':'Unchanged'):blocked?'Possible duplicate':'Add'
  const row={row:index+1,id:p.id,action,fields:diff}
  rows.push(row)
  if(blocked)duplicates.push(row)
  else proposed.push(structuredClone({...p,uses:Number(p.uses??0)}))
  ids.add(p.id);used.set(key(p),p.id)
 }
 const routinesOut=structuredClone(routines)
 for(const x of looks)if(!routinesOut.some(y=>JSON.stringify(y)===JSON.stringify(x)))routinesOut.push(structuredClone(x))
 return {rows,duplicates,added:proposed.length,products:[...current,...proposed],looks:routinesOut,legacy}
}
export function weighing(p,pack,weight,stamp=new Date().toISOString()){
 if(!pack?.trim()||p.packaging&&p.packaging!==pack||weight===''||weight===null||!nonnegative(+weight)||!dateOK(stamp.slice(0,10)))throw Error('Use the same labeled packaging and record grams.')
 const prev=p.weighIns||[], first=prev[0]?.grams??(p.startWeight!==''&&p.startWeight!=null?+p.startWeight:+weight)
 if(+weight>first||prev.length&&stamp<prev.at(-1).date)throw Error('Check the package, date and reading.')
 return {...p,packaging:pack,startWeight:first,currentWeight:+weight,weighIns:[...prev,{id:id(),date:stamp,grams:+weight,packaging:pack}]}
}
export function useStep(p,panId,delta,date,receipt) {
 if(![1,-1].includes(delta)||!dateOK(date.slice(0,10))||delta>0&&(p.empty||p.wish))throw Error('Cannot record use.')
 if(panId&&!p.pans?.some(x=>x.id===panId))throw Error('Unknown pan.')
 const events=p.events||[]
 if(delta>0&&events.some(e=>e.id===receipt))return p
 const old=delta<0?events.find(e=>e.kind==='wear'&&e.id===receipt):null
 if(delta<0&&(!old||events.some(x=>x.undo===receipt)))return p
 const history=[...(p.history||[])]
 if(old){const i=history.lastIndexOf(old.at);if(i<0)throw Error('Wear history changed.');history.splice(i,1)}
 else history.push(date)
 const evt=old?{id:id(),kind:'undo',at:date,undo:receipt}:{id:receipt,kind:'wear',at:date,panId}
 return {...p,uses:Number(p.uses||0)+delta,history,events:[...events,evt],pans:(p.pans||[]).map(q=>q.id===panId?{...q,uses:Math.max(0,Number(q.uses||0)+delta)}:q)}
}
export function moveToOwned(p,paidPrice,currency,on=day()){
 if(!p.wish||!dateOK(on))throw Error('Select a wishlist entry.')
 const amount=dollars(paidPrice)
 if(amount!=null&&(!nonnegative(amount)||!/^[A-Z]{3}$/.test(currency)))throw Error('Check the price and currency.')
 return {...p,wish:false,empty:false,paidPrice:amount,currency:currency||p.currency||null,purchases:[...(p.purchases||[]),{id:id(),at:on,amount,currency:currency||null,source:'manual'}]}
}
export function project(p){
 const g=goal(p)
 return {goal:g,lastUse:[...(p.history||[])].sort().at(-1)??null,perUse:prices(p).perUse,remaining:g?Math.max(0,100-g.percentage):null}
}
export function decodeCode(value){
 const s=String(value??'').trim()
 if(!barcode(s))throw Error('Check all UPC or EAN digits, including leading zeros.')
 return s
}
