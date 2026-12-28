/** Browser and API share an immutable revision protocol. Each device retries only
 * the original operation ID, never a guessed merge. Deletions retain their revision. */
import {validateProduct,id,stage} from './inventory.js'
export const keyOf=(kind,key)=>kind+'/'+key
export const kinds=['product','routine','story','notice','tutorial','event','artist','substitution']
export function validateChange(m){
 if(!m||!kinds.includes(m.kind)||typeof m.key!=='string'||!/^[\w.-]{1,96}$/.test(m.key)||typeof m.op!=='string'||!/^[a-f0-9-]{36}$/i.test(m.op)||!Number.isSafeInteger(m.base)||m.base<0||typeof m.deleted!=='boolean')throw Error('Invalid change')
 if(m.deleted){if(m.value!==null)throw Error('Invalid tombstone');return}
 if(!m.value||Array.isArray(m.value)||typeof m.value!=='object'||'owner'in m.value||'owner_id'in m.value||Object.hasOwn(m.value,'__proto__'))throw Error('Invalid record')
 if(m.kind==='product'){
   validateProduct(m.value)
   if(String(m.value.id)!==m.key)throw Error('Mismatched product')
 }else if(m.kind==='routine'&&(typeof m.value.text!=='string'||typeof m.value.mood!=='string'))throw Error('Invalid look')
}
export function blank(){return {format:4,rows:{},pending:[],conflicts:{},cursor:0,sequence:0}}
const copy=structuredClone
export function stateOf(s) {
 const rows=Object.values(s.rows).filter(x=>!x.deleted).sort((a,b)=>b.rank-a.rank)
 return {products:rows.filter(x=>x.kind==='product').map(x=>x.value),looks:rows.filter(x=>x.kind==='routine').map(x=>x.value),
   notes:rows.filter(x=>!['routine','product'].includes(x.kind)),count:s.pending.length,conflicts:Object.values(s.conflicts),sequence:s.sequence}
}
function change(s,kind,key,value,rank){
 const idKey=keyOf(kind,key),old=s.rows[idKey]
 if(s.conflicts[idKey])throw Error('Resolve this edit first.')
 if(old&&old.deleted&&value===null)return
 if(old&&JSON.stringify(old.value)===JSON.stringify(value)&&old.rank===rank)return
 const m={kind,key,op:id(),value:copy(value),base:old?.revision||0,deleted:value===null,rank}
 validateChange(m)
 s.pending.push(m)
 s.rows[idKey]={...m,revision:m.base+1}
}
export function writeSnapshot(old,products,looks=[],track=true){
 const s=copy(old), keep=new Set(), validate=(kind,key,value,rank)=>{
  const code=keyOf(kind,key)
  if(keep.has(code))throw Error('Repeated identity')
  keep.add(code)
  change(s,kind,key,value,rank)
 }
 for(const p of products)validate('product',String(p.id),p,p.order??s.rows['product/'+p.id]?.rank??p.id)
 for(const [i,r]of looks.entries()){
  const key=r.routineKey??id()
  validate('routine',key,{...r,routineKey:key},s.rows['routine/'+key]?.rank??Date.now()-i)
 }
 for(const [k,row] of Object.entries(old.rows))if(!row.deleted&&['product','routine'].includes(row.kind)&&!keep.has(k))change(s,row.kind,row.key,null,row.rank)
 if(!track)s.pending=[]
 s.sequence++
 return s
}
export function resolve(s,code,takeMine){
 const v=copy(s),conf=v.conflicts[code]
 if(!conf)throw Error('Conflict expired')
 const {remote,local}=conf
 delete v.conflicts[code]
 v.rows[code]=remote
 v.pending=v.pending.filter(m=>keyOf(m.kind,m.key)!==code)
 if(takeMine)change(v,local.kind,local.key,local.value,local.rank)
 v.sequence++
 return v
}
export function receive(previous,events,ack){
 const s=copy(previous)
 if(ack){
  const first=s.pending[0]
  if(!first||ack.op!==first.op)throw Error('Unexpected receipt')
  const code=keyOf(first.kind,first.key)
  if(ack.conflict){
   s.conflicts[code]={local:s.rows[code],remote:ack.remote}
   s.pending=s.pending.filter(m=>keyOf(m.kind,m.key)!==code)
  }else{
   if(ack.revision!==first.base+1)throw Error('Revision mismatch')
   s.pending.shift()
  }
 }
 for(const remote of events){
  if(!Number.isSafeInteger(remote.cursor)||remote.cursor<=s.cursor)continue
  const code=keyOf(remote.kind,remote.key),row=s.rows[code]
  if(s.conflicts[code])s.conflicts[code].remote=remote
  else if(!s.pending.some(m=>keyOf(m.kind,m.key)===code)&&(!row||remote.revision>row.revision))s.rows[code]=remote
  s.cursor=remote.cursor
 }
 s.sequence++
 return s
}
export async function synchronize(store,send,read){
 for(let turn=0;turn<6000;turn++){
   const local=await store.get()
   if(local.pending.length){
    const ack=await send(local.pending[0])
    await store.apply(cur=>receive(cur,[],ack))
   }else{
    const page=await read(local.cursor)
    if(!Array.isArray(page.events))throw Error('Could not read changes')
    await store.apply(cur=>receive(cur,page.events))
    if(!page.more)return stateOf(await store.get())
   }
 }
 throw Error('Sync pending. Resume sync to continue.')
}
function upgrade(db){
 for(const k of ['shelves','snapshots'])if(!db.objectStoreNames.contains(k))db.createObjectStore(k)
}
export async function openShelf(scope){
 if(typeof scope!=='string'||!/^[\w:-]{1,116}$/.test(scope))throw Error('Unknown shelf')
 const db=await new Promise((ok,no)=>{
   const req=indexedDB.open('vePublicChanges',1)
   req.onupgradeneeded=()=>upgrade(req.result)
   req.onsuccess=()=>ok(req.result)
   req.onerror=()=>no(req.error)
 })
 function transact(fn,snapshot=false,readOnly=false){
   return new Promise((ok,no)=>{
     const tx=db.transaction(['shelves','snapshots'],readOnly?'readonly':'readwrite')
     const records=tx.objectStore('shelves'),req=records.get(scope)
     let result,fail
     req.onsuccess=()=>{
      try{
        const previous=req.result||blank()
        if(snapshot)tx.objectStore('snapshots').add({scope,prior:previous,at:Date.now()},scope+':'+snapshot)
        result=fn(previous)
        if(!readOnly)records.put(result,scope)
      }catch(e){fail=e;tx.abort()}
     }
     tx.oncomplete=()=>ok(result)
     tx.onabort=()=>no(fail||tx.error||Error('Unable to save'))
   })
 }
 return {get:()=>transact(x=>x,false,true),apply:transact,
  async save(seq,products,looks,guard=false){
   return transact(s=>{if(s.sequence!==seq)throw Error('A newer revision exists. Reload this shelf before editing.');return writeSnapshot(s,products,looks)},guard)
  },
  async undo(token){
    return new Promise((ok,no)=>{
     const tx=db.transaction(['shelves','snapshots'],'readwrite')
     const q=tx.objectStore('snapshots').get(scope+':'+token),current=tx.objectStore('shelves').get(scope)
     let x
     current.onsuccess=()=>{try{
       if(q.result?.scope!==scope||current.result.sequence!==q.result.prior.sequence+1)throw Error('Stale rollback')
       x={...q.result.prior,sequence:current.result.sequence+1}
       tx.objectStore('shelves').put(x,scope)
       tx.objectStore('snapshots').delete(scope+':'+token)
     }catch{tx.abort()}}
     tx.oncomplete=()=>ok(x)
     tx.onabort=()=>no(Error('Rollback only applies to the latest unsynced import.'))
    })
  },close:()=>db.close()}
}
