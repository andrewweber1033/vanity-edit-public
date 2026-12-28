import {test} from 'node:test'
import assert from 'node:assert/strict'
import {capture,inspectCode,equivalent,cosmetics} from '../scanner.js'
const upc='036000291452',short='10000000'
const inputs=['00000000','12345670','036000291452','4006381333931','10012345000017']
function lab(){
 let active=true,callbacks=new Map(),seq=0,events=[],posts=[],answer={}
 const clock={setTimeout(fn,ms){callbacks.set(++seq,{fn,ms});return seq},clearTimeout(i){callbacks.delete(i)}}
 const field=capture({clock,active:()=>active,show:e=>events.push(e),
  request:(code,signal)=>new Promise((resolve,reject)=>{posts.push({code,signal,resolve,reject})})})
 return {events,posts,field,tick:()=>[...callbacks.values()].forEach(a=>a.fn()),disable:()=>{active=false;field.interrupt()}}
}
test('synthetic UPC strings are compared as digits, not assumed valid',()=>{
 assert.equal(inspectCode(short).digits,short)
 assert.equal(inspectCode(short).checksum,false)
 assert.equal(inspectCode(upc).digits,upc)
 assert.equal(inspectCode(upc).checksum,true)
 assert.ok(equivalent('0'+upc,upc))
})
test('reject malformed, unsupported and whitespace, preserve zeros',()=>{
 for(const raw of [upc,upc+'\r',upc+'\n',upc+'\r\n',upc+'\t'])assert.equal(inspectCode(raw).digits,upc)
 for(const v of ['0','abc','',short,'000341','0003 1234','+'+upc,'0'.repeat(11),'8'.repeat(15),'4\n3','0123456789',upc+' ','  '+upc,'００００００００'])assert.equal(inspectCode(v).checksum,false)
 for(const code of inputs)assert.equal(inspectCode(code).checksum,true,code)
})
test('a shorter valid prefix is never auto-processed',()=>{
 const x=lab()
 for(const code of inputs.slice(0,4)){
  x.field.input(code);x.tick();assert.equal(x.posts.length,0)
  assert.equal(x.events.at(-1).phase,'manual')
 }
 x.field.input(inputs.at(-1));x.tick();assert.equal(x.posts.length,1)
})
test('duplicate suffixes, same-item rescan and ambiguous response',async()=>{
 const x=lab()
 x.field.input(upc);x.field.finish();x.field.finish();x.field.finish('CRLF')
 assert.equal(x.posts.length,1)
 x.field.input(upc);const later=x.field.finish();assert.equal(x.posts.length,2)
 x.posts[0].resolve({code:upc,name:'Stale'})
 x.posts[1].resolve({code:upc,name:'Current'})
 await later;assert.deepEqual(x.events.at(-1).choices.map(v=>v.name),['Current'])
})
test('next item wins, blur cancels and stale responses never show',async()=>{
 for(const action of ['close','switch','blur','hidden','owner']){
  const x=lab();x.field.input(upc);const first=x.field.finish()
  if(action==='close')x.field.close()
  else if(action==='switch'){x.field.input(inputs[2]);await x.field.input('bad')}
  else x.disable()
  assert.equal(x.posts[0].signal.aborted,true)
  x.posts[0].resolve({code:upc,name:'Stale'})
  await first
  assert.ok(!x.events.some(s=>s.choices.length))
 }
})
test('offline and stalled requests preserve the full number and require manual retry',async()=>{
 const o=lab();o.field.input(upc);let done=o.field.finish()
 o.posts[0].reject(Error('offline'));await done
 assert.equal(o.field.raw,upc);assert.equal(o.events.at(-1).phase,'offline')
 o.field.finish();assert.equal(o.posts.length,1)
 o.field.retry();o.tick()
 assert.equal(o.posts[1].signal.aborted,true)
 assert.equal(o.events.at(-1).phase,'offline')
})
test('no implicit cross-code, no silent shade choice and no food provider',()=>{
 assert.equal(cosmetics({code:inputs[3],name:'Unrelated'},upc).length,0)
 assert.equal(cosmetics(null,upc).length,0)
 const m=cosmetics({code:upc,variants:[{name:'Example',shade:'01'},{name:'Example',shade:'02'}]},upc)
 assert.deepEqual(m.map(x=>x.shade),['01','02'])
 assert.ok(m.every(x=>x.code===upc&&new URL(x.source).hostname==='world.openbeautyfacts.org'))
})
