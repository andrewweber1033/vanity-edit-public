import {barcode} from './model.js'
export function inspectCode(value) {
 const raw=String(value??'')
 const digits=raw.replace(/[\r\n\t]+$/,'')
 const format=({8:'EAN-8',12:'UPC-A',13:'EAN-13',14:'GTIN-14'})[digits.length]||null
 const accepted=!!digits
 const checksum=!!format&&/^[0-9]+$/.test(digits)&&barcode(digits)
 return {digits,format,accepted,checksum,reason:!digits?'Scan or type a code':!/^[0-9]+$/.test(digits)?'Digits only':!format?'Expected 8, 12, 13 or 14 digits':!checksum?'Check digit mismatch':''}
}
export function equivalent(a,b) {
 return inspectCode(a).checksum&&inspectCode(b).checksum&&a.padStart(14,'0')===b.padStart(14,'0')
}
export function cosmetics(record,code) {
 if(!record||typeof record!=='object'||!equivalent(String(record.code||''),code))return []
 const list=record.variants||[record]
 return list.filter(p=>p&&typeof p.name==='string'&&p.name.trim()&&(!p.code||equivalent(String(p.code),code))).map(x=>({
  name:x.name.trim(),brand:String(x.brand||''),shade:String(x.shade||''),corroboration:x.corroboration,size:String(x.size||''),ingredients:String(x.ingredients||''),
  code,source:x.source||'https://world.openbeautyfacts.org/product/'+code,origin:x.origin||'Open Beauty Facts · community · verify variant'
 }))
}
// Completion owns a single generation. A new input, suspension or close invalidates it.
export function capture({request,show,clock=globalThis,active=()=>true,interval=650}){
 let generation=0,timer=null,raw='',job,settled=false,finished=false
 function cancel(){generation++;clock.clearTimeout(timer);job?.abort();job=null}
 function emit(phase,note,choices=[]){show({phase,note,choices,raw})}
 function reset(){cancel();raw='';settled=false;finished=false}
 function input(text){
   if(!active())return
   cancel();raw=String(text);settled=false;finished=false
   if(!raw)return emit('ready','Ready for digits.')
   emit('read',raw.length+' characters received.')
   if(/[\n\t\r]$/.test(raw))return finish('suffix')
   timer=clock.setTimeout(()=>{
     if(!active()||settled)return
     // Shorter valid prefixes cannot be auto-submitted after an arbitrary pause.
     if(raw.length===14&&inspectCode(raw).checksum)return finish('complete')
     emit('manual','No terminator received. Check the entire printed number, then choose Look up.')
   },Math.min(1500,Math.max(300,interval)))
 }
 async function finish(origin='manual'){
   if(!active()||settled)return
   const result=inspectCode(raw)
   raw=result.digits
   if(!raw)return emit('ready',result.reason)
   settled=true
   cancel()
   if(!result.checksum){finished=true;return emit('invalid',result.reason+' · '+raw+'. Check the label, or enter details manually.')}
   const rev=generation
   const controller=job=new AbortController()
   const live=()=>generation===rev&&active()&&!controller.signal.aborted
   emit('valid',result.format+' verified · '+raw+' · Checking exact cosmetic matches…')
   timer=clock.setTimeout(()=>{
    if(live()){cancel();finished=true;emit('offline','Lookup timed out. Keep the code and enter the product manually or retry.')}
   },8500)
   try{
    const answer=await request(raw,controller.signal)
    if(!live())return
    const options=cosmetics(answer,raw)
    if(options.length)emit('review','Review the exact brand, product and shade. Nothing has been added.',options)
    else emit('missing','No confirmed cosmetic match. Code kept for manual entry.')
   }catch{
    if(live())emit('offline','Catalog unavailable. Enter the details manually, or retry.')
   }finally{
    if(rev===generation){clock.clearTimeout(timer);finished=true;job=null}
   }
 }
 return {input,finish,reset,close:reset,interrupt:cancel,get raw(){return raw},get locked(){return settled},get finished(){return finished},get generation(){return generation},retry(){if(finished){settled=false;return finish('retry')}}}
}
export function mountScan({field,button,dialog,stock,apply,request,region,editing,requestTimeout}){
 const doc=field.ownerDocument,win=doc.defaultView,fold=field.closest('details')
 const panel=doc.createElement('section')
 panel.setAttribute('aria-live','polite');panel.className='scan-response';region.after(panel)
 const cleanup=new AbortController()
 const listen=(el,type,fn)=>el.addEventListener(type,fn,{signal:cleanup.signal})
 let explicit=false,closed=false
 const visible=()=>!closed&&dialog.open&&doc.visibilityState==='visible'&&field.isConnected&&fold.open&&field.getClientRects().length&&field.checkVisibility({opacityProperty:true,visibilityProperty:true})&&doc.hasFocus()
 const eligible=()=>visible()&&(doc.activeElement===field||explicit&&doc.activeElement===button)
 const message=s=>{region.textContent=s}
 const ctl=capture({request,active:eligible,show({note,phase,choices,raw}){
   if(!visible())return
   region.dataset.phase=phase
   region.textContent=note
   panel.replaceChildren()
   const exists=stock().filter(p=>equivalent(String(p.code||''),raw))
   if(exists.length){
    const dupe=doc.createElement('p')
    dupe.textContent=exists.length+' existing item(s) with this code. Check the variant before saving.'
    panel.append(dupe)
   }
   for(const opt of choices){
    const review=doc.createElement('button')
    review.type='button'
    review.textContent=[opt.brand,opt.name,opt.shade||'Shade not confirmed'].filter(Boolean).join(' · ')+' — Review match'
    review.onclick=()=>{
     if(!visible()||raw!==field.value||ctl.raw!==raw||!confirm('Does this match your exact package and shade? This only prepares a draft.'))return
     apply(opt)
     message('Match selected. Verify the fields and save manually. No inventory change yet.')
     panel.replaceChildren()
    }
    panel.append(review)
    const info=doc.createElement('small')
    info.textContent=opt.origin
    panel.append(info)
    for(const url of [opt.source,opt.corroboration]){
     if(typeof url!=='string'||!URL.canParse(url)||!/^https:\/\//.test(url))continue
     const ref=doc.createElement('a')
     ref.href=url;ref.rel='noopener noreferrer';ref.target='_blank'
     ref.textContent=' · '+new URL(url).hostname
     panel.append(ref)
    }
   }
   if(['invalid','valid','offline','missing','review'].includes(phase)&&doc.activeElement===field)field.setSelectionRange(0,field.value.length)
 }})
 field.setAttribute('inputmode','numeric');field.spellcheck=false;field.autocomplete='off'
 field.setAttribute('aria-describedby','status')
 listen(field,'input',e=>{
   if(!visible()||doc.activeElement!==field||e.isComposing)return
   explicit=false
   ctl.input(field.value)
 })
 listen(field,'paste',e=>{
   if(!eligible())return
   const value=e.clipboardData?.getData('text/plain')
   if(value==null)return
   e.preventDefault()
   const trailing=/[\t\r\n]+$/.test(value)
   field.value=trailing?value.replace(/[\t\r\n]+$/,''):value
   ctl.input(field.value)
   if(trailing)ctl.finish('paste')
 })
 listen(field,'keydown',e=>{
   if(!eligible()||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return
   if(!['Enter','Tab','\r','\n','\t'].includes(e.key))return
   if(e.key==='Tab'&&(!field.value||ctl.locked))return
   e.preventDefault()
   if(e.repeat||!field.value||ctl.locked)return
   if(field.value!==ctl.raw)ctl.input(field.value)
   ctl.finish('suffix')
 })
 const leave=()=>{explicit=false;ctl.interrupt();if(region.dataset.phase==='valid'){region.dataset.phase='interrupted';message('Lookup stopped. Choose Look up to try again.')}}
 listen(field,'blur',leave)
 listen(button,'blur',leave)
 listen(win,'blur',leave)
 listen(doc,'visibilitychange',()=>{if(doc.hidden)leave()})
 listen(fold,'toggle',()=>{if(!fold.open)leave()})
 listen(dialog,'close',()=>{closed=true;cleanup.abort();ctl.close()})
 button.onclick=()=>{
   if(!visible()||![field,button].includes(doc.activeElement))return
   explicit=true
   if(field.value===ctl.raw&&ctl.locked&&!ctl.finished)ctl.reset()
   if(field.value!==ctl.raw||!ctl.locked){ctl.input(field.value);ctl.finish()}
   else ctl.retry()
 }
 return {invalidate:()=>{ctl.reset();panel.replaceChildren()},camera(value){
   if(!visible()||!dialog.contains(doc.activeElement))return
   // Photo and barcode-reader output use the same review gate. No simulated key events.
   field.value=String(value)
   ctl.reset()
   if(doc.activeElement!==field){
     explicit=true
     const rev=ctl.generation
     const onScreen=doc.activeElement
     if(typeof onScreen?.id!=='string'||!['live','barcode'].includes(onScreen.id))return
     const tmp=capture({request,active:()=>visible()&&rev===ctl.generation&&dialog.contains(doc.activeElement),show:({note,choices,raw})=>{
      if(rev!==ctl.generation||raw!==field.value)return
      message(note)
      panel.replaceChildren()
      for(const c of choices){
       const b=doc.createElement('button');b.type='button';b.textContent=c.name+' · '+(c.shade||'Shade unconfirmed')+' — Review match'
       b.onclick=()=>{if(rev===ctl.generation&&field.value===raw&&confirm('Confirm this exact package and variant for the draft?'))apply(c)}
       panel.append(b)
      }
     }})
     tmp.input(field.value);tmp.finish('image')
   }else{ctl.input(field.value);ctl.finish('image')}
 },dispose(){closed=true;cleanup.abort();ctl.close()}}
}
