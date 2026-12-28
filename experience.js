import {blank,writeSnapshot,openShelf,stateOf} from './shelf.js'
import {stage,prices,totals,day,id,weighing,uncertainty,useStep,moveToOwned} from './inventory.js'
import {placements,plan,recordLook,creators} from './makeup.js'
const el=k=>document.getElementById(k)
const txt=x=>String(x??'').replace(/[<>"'&]/g,x=>'&#'+x.charCodeAt(0)+';')
export async function profile(){
 const current=new URL(location.href)
 if(!['localhost','127.0.0.1'].includes(current.hostname)||current.protocol!=='http:')throw Error('Start a private sample server on this machine.')
 return null
}
export async function ledger(key,initial,onUpdate,alertUser){
 const db=await openShelf(key)
 let raw=await db.get(),token=null,working=false
 if(!raw.sequence)raw=await db.apply(s=>s.sequence?s:writeSnapshot(blank(),initial.products,initial.looks,false))
 function redraw(){onUpdate(stateOf(raw))}
 async function guard(fn){
  if(working)return alertUser('Save already in progress.')
  working=true
  try{raw=await fn();redraw();return true}
  catch(e){alertUser(e.message)}
  finally{working=false}
 }
 return {get state(){return stateOf(raw)},close:db.close,
  async save(products,looks=stateOf(raw).looks,importing=false){
    const snapshot=importing?id():false
    const ok=await guard(()=>db.save(raw.sequence,products,looks,snapshot))
    if(ok&&snapshot){token=snapshot;redraw()}
    
    return ok
  },
  async review(rawFile,products){
   const preview=stage(rawFile,products,stateOf(raw).looks)
   const {rows,duplicates,added}=preview
   const dialog=el('modal')
   dialog.innerHTML=`<h2>Review import</h2><p>${added} new · ${duplicates.length} held · Existing edits take precedence</p><div class=diff>${rows.map(x=>'<p>Row '+x.row+' · '+x.action+' '+txt(x.fields.join(', '))+'</p>').join('')}</div><div class=row><button id=cancelPreview>Cancel</button><button id=acceptPreview class=primary>Apply reviewed additions</button></div>`
   if(!dialog.open)dialog.showModal()
   el('cancelPreview').onclick=()=>dialog.close()
   el('acceptPreview').onclick=()=>this.save(preview.products,preview.looks,true)
  },
  controls(){
   const status=el('note'),s=stateOf(raw)
   if(token){
    const undo=document.createElement('button')
    undo.textContent='Undo last import'
    undo.onclick=()=>guard(()=>db.undo(token)).then(ok=>{if(ok){token=null;redraw()}})
    status.append(undo)
   }
  }}
}
export function priceSummary(items){
 return totals(items).map(x=>txt(x.currency)+' · reference '+(x.known.list?x.list.toFixed(2):'—')+' ('+x.known.list+'/'+x.total+') · paid '+(x.known.paid?x.paid.toFixed(2):'—')+' ('+x.known.paid+'/'+x.total+') · landed '+(x.known.landed?x.landed.toFixed(2):'—')+' ('+x.known.landed+'/'+x.total+')').join(' / ')
}
export function details(p){
 const input=(k,label,type='text')=>`<label>${label}<input id="ve-${k}" type="${type}" ${type==='number'?'step=any min=0':''} value="${txt(p[k])}"></label>`
 const fields={paidPrice:'Amount paid',tax:'Tax',duties:'Duties',shipping:'Shipping'}
 el('form').querySelector('#state').closest('label').insertAdjacentHTML('beforebegin',`
 <details id=evidence><summary>Variant, cost &amp; progress</summary>
 <div class=two>${input('currency','Currency (ISO)')}${Object.entries(fields).map(([k,v])=>input(k,v,'number')).join('')}${input('lot','Package lot')}${input('market','Market')}${input('packaging','Packaging ID')}${input('sku','Variant SKU')}</div>
 <p>${p.weighIns?.length||0} readings · Same packaging required · ${prices(p).perUse?.toFixed(2)??'Unknown'} paid per use</p>
 <label>Exact package evidence URL<input type=url id=packageProof pattern="https://.+" value="${txt(p.packageProof)}"></label>
 <label><input type=checkbox id=checkedProof ${p.identityConfirmed?'checked':''}> I reviewed the actual label, size, market and variant</label>
 <label><input type=checkbox id=hold ${p.recallHold?'checked':''}> Hold for recall review</label>
 <label><input type=checkbox id=exclude ${p.excluded?'checked':''}> Exclude from routines</label>
 <label><input type=checkbox id=progress> Save selected photo as dated progress evidence</label>
 <label>Photo attribution or rights<input id=rights value="${txt(p.rights)}"></label>
 <p>${uncertainty(p)?'Identity needs review. ':''}${(p.sources||[]).map(x=>/^https:\/\//.test(x.url)?'<a href="'+txt(x.url)+'" target=_blank rel=noreferrer>'+txt(x.field)+' · '+txt(x.confidence)+'</a>':'').join(' · ')}</p>
 </details>
 <details><summary>Verified shades &amp; placement</summary>
 <p>Only include placements supported by the label. Record the source and any restrictions. Verified shades become available in Look Studio.</p>
 <div id=pans></div><button type=button id=addPan>Add shade</button></details>`)
 const pans=structuredClone(p.pans||[])
 function add(q){
   const box=document.createElement('fieldset')
   box.innerHTML='<legend>Shade '+(el('pans').children.length+1)+'</legend><div class=two>'+Object.entries({name:'Shade',position:'Row / column',family:'Color family',finish:'Finish',depth:'Depth',undertone:'Undertone',evidence:'Shade source',placementProof:'Placement label',swatch:'Observed hex color',ingredients:'Shade ingredients',goal:'Target uses'}).map(([k,v])=>'<label>'+v+'<input data-k="'+k+'" value="'+txt(q[k])+'"></label>').join('')+'</div>'+placements.map(k=>'<label><input type=checkbox data-area="'+k+'" '+(q.usesAllowed?.includes(k)?'checked':'')+'>'+k+'</label>').join('')+['verified','warningReviewed','empty','excluded'].map(k=>'<label><input type=checkbox data-k="'+k+'" '+(q[k]?'checked':'')+'>'+k+'</label>').join('')+'<small>'+Number(q.uses||0)+' logged uses</small>'
   el('pans').append(box)
 }
 pans.forEach(add)
 el('addPan').onclick=()=>{const q={id:id(),uses:0};pans.push(q);add(q)}
 return (x,source)=>{
  for(const k of [...Object.keys(fields),'currency','lot','market','sku','packaging'])x[k]=el('ve-'+k).value.trim()||null
  x.rights=el('rights').value.trim()||null
  x.packageProof=el('packageProof').value.trim()||null
  const changed=['brand','name','shade','market','size','sku','code'].some(k=>(p[k]||'')!==(x[k]||''))
  if(p.identityConfirmed&&changed){
   x.identityConfirmed=false;x.productionHold=true;x.check='Verify revised label'
  }else if(el('checkedProof').checked){
   if(!x.market||!x.packageProof||!x.brand||!x.name||!x.size||!x.shade&&!x.sku)throw Error('Record the package source, market, size and exact shade or SKU.')
   if(!p.identityConfirmed)x.sources=[...(x.sources||[]),{url:x.packageProof,field:'identity / exact package',confidence:'Owner confirmation',date:day(),market:x.market,sku:x.sku}]
   x.identityConfirmed=true;x.identified=true;x.productionHold=false;x.check=''
  }else if(p.number!=null||p.identityConfirmed){x.identityConfirmed=false;x.productionHold=true}
  if(el('checkedProof').checked&&!p.identityConfirmed&&!p.number&&!x.brand)throw Error('Confirm the brand.')

  x.excluded=el('exclude').checked;x.recallHold=el('hold').checked
  if(el('progress').checked){
   if(!x.photo)throw Error('Select a progress photo.')
   x.progressPhotos=[...(p.progressPhotos||[]),{date:day(),data:x.photo,rights:x.rights}]
   x.photo=p.photo||''
  }
  x.pans=pans.map((q,i)=>{
    const box=el('pans').children[i],v={...q,usesAllowed:[...box.querySelectorAll('[data-area]:checked')].map(z=>z.dataset.area)}
    for(const f of box.querySelectorAll('[data-k]'))v[f.dataset.k]=f.type==='checkbox'?f.checked:f.value.trim()
    if(v.goal&&(!Number.isInteger(+v.goal)||+v.goal<1))throw Error('Check shade target.')
    return v
  })
  if(p.weighIns?.length&&(x.packaging!==p.packaging||+x.startWeight!==+p.startWeight||x.currentWeight===''))throw Error('Keep a consistent weigh-in baseline.')
  if(x.currentWeight!==''&&x.currentWeight!=null&&(x.currentWeight!==String(p.currentWeight)||!p.weighIns?.length&&x.packaging)){
   if(p.packaging&&x.packaging!==p.packaging)throw Error('Use the same packaging.')
   Object.assign(x,weighing(x,x.packaging,x.currentWeight))
  }
  if(source&&x.code===source.code)x.sources=[...(x.sources||[]),{url:source.source,field:'barcode / variant',confidence:'Package review',date:day(),market:x.market,sku:x.sku,currency:x.currency}]
  if(p.wish&&!x.wish){if(x.empty)throw Error('Mark it owned first.');Object.assign(x,moveToOwned({...x,wish:true},x.paidPrice,x.currency))}
  if(source?.corroboration&&source.code===x.code)x.sources.push({url:source.corroboration,field:'package size / shade',confidence:'Retail listing · verify market',date:day(),market:x.market})
  if(x.ingredients&&x.ingredients!==p.ingredients)x.ingredientSets=[...(p.ingredientSets||[]),{shade:x.shade,market:x.market,text:x.ingredients,source:x.url,date:day(),review:true}]
  if(x.url&&x.url!==p.url&&!source)x.sources=[...(x.sources||[]),{url:x.url,field:'reference',confidence:'Unverified link',date:day(),market:x.market,sku:x.sku}]
  if(x.target!==p.target||x.goal!==String(p.goal??'')||x.grams!==String(p.grams??''))x.goals=[...(p.goals||[]),{id:id(),date:day(),target:x.target,goal:x.goal||null,grams:x.grams||null,due:x.due||null,baseline:+x.uses||0}]
  if(x.lot&&x.lot!==p.lot)x.lots=[...(p.lots||[]),{id:id(),date:day(),code:x.lot,expiry:x.expiry||null,market:x.market}]
  if(x.price!==''&&x.price!=null&&(String(x.price)!==String(p.price)||x.currency!==p.currency))x.observations=[...(p.observations||[]),{date:day(),amount:+x.price,currency:x.currency||null,market:x.market||null,variant:x.shade||null,url:x.url||null,type:'reference'}]
  if(p.currency&&x.currency!==p.currency&&p.paidPrice!=null&&p.paidPrice!=='')throw Error('Keep the recorded purchase currency.')
  if(x.paidPrice!=null&&!x.currency)throw Error('Enter a currency for the paid amount.')
  if(x.paidPrice!=null&&String(x.paidPrice)!==String(p.paidPrice??'')&&!(p.wish&&!x.wish))x.purchases=[...(p.purchases||[]),{id:id(),at:day(),amount:+x.paidPrice,currency:x.currency,method:'manual',market:x.market}]
  if(x.empty&&!p.empty)x.events=[...(x.events||[]),{id:id(),kind:'finished',at:new Date().toISOString(),finalUses:+x.uses}]
  return x
 }
}
