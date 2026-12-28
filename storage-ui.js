import {ledger,profile} from './experience.js'
export async function connect(db,demo,samples,show,msg){
 const owner=await profile()
 const localKey=demo?'public-samples':'public-mine'
 const scope=owner||localKey
 let initial={products:[],looks:[]}
 if(!owner){
  const prior=await new Promise((ok,no)=>{
   let req=db.transaction('collections').objectStore('collections').get(localKey)
   req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error)
  })
  initial.products=prior??(demo?structuredClone(samples):[])
  initial.looks=[]
 }
 const book=await ledger(scope,initial,show,msg)
 return {book,owner}
}
export function download(state){
 const a=document.createElement('a')
 const contents={version:4,products:state.products,looks:state.looks}
 a.href=URL.createObjectURL(new Blob([JSON.stringify(contents)],{type:'application/json'}))
 a.download='vanity-'+new Date().toISOString().slice(0,10)+'.json'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
