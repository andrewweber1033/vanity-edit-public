import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID as uuid} from 'node:crypto'
import {stage,totals,prices,weighing,project,moveToOwned,useStep} from '../inventory.js'
import {plan,candidates,validatePlan,recordLook,independentFeed,recallStatus} from '../makeup.js'
import {localChoice} from '../choice.js'
import {blank,writeSnapshot,stateOf,receive,synchronize,resolve} from '../shelf.js'
const fixture={id:33,name:'Synthetic',brand:'Example',cat:'Eyeshadow',uses:5,goal:7,target:'uses',history:['2026-01-08'],ingredients:'sample',pans:[{id:'a',name:'Shade A',verified:true,usesAllowed:['lid'],family:'red',depth:'dark',undertone:'warm',finish:'matte',evidence:'fixture',placementProof:'fixture',ingredients:'sample',uses:3,position:'1:2'}]}
const time='2026-02-09T12:15:00.000Z'
test('unsupported, expired, recalled and uncertain inventory cannot feed looks',()=>{
 for(const attrs of [{wish:true},{empty:true},{recalled:true},{excluded:true},{expiry:'2020-04-12'},{check:'uncertain'},{identityConfirmed:false,identified:false},{unowned:true},{recallHold:true},{warning:'restricted'},{brand:''},{expiry:'junk'},{number:20}]){
  assert.equal(plan([{...fixture,...attrs}]).length,0,Object.keys(attrs).join())
 }
 assert.deepEqual(plan([fixture],{anchor:'404'}),[])
 assert.deepEqual(plan([fixture],{minutes:1}),[])
 assert.deepEqual(plan([fixture],{exclusions:['sample']}),[])
 assert.deepEqual(plan([fixture],{finish:'sparkle'}),[])
 assert.deepEqual(plan([fixture],{family:'blue'}),[])
 assert.equal(plan([fixture],{anchor:'33',priority:true})[0].shade,'Shade A')
})
test('structured requests reject unknown IDs, made-up shades, recalled placements and overspecification',async()=>{
 const allowed=candidates([fixture])
 const step={product:33,pan:'a',area:'lid'}
 const expected=validatePlan({steps:[step]},allowed)
 const reply=async choice=>localChoice(async q=>{assert.ok(!JSON.stringify(q).includes(fixture.name));return JSON.stringify({steps:choice})},[fixture])
 const ok=await reply([step])
 assert.equal(ok.steps[0].code,expected[0].code)
 assert.equal(ok.error,false)
 for(const bad of [{...step,pan:'ghost'},{...step,product:31},{...step,area:'lip'},{...step,shade:'Imagined'}]){
   assert.throws(()=>validatePlan({steps:[bad]},allowed))
   assert.equal((await reply([bad])).error,true)
 }
 assert.equal((await localChoice(null,[fixture])).mode,'deterministic')
 assert.equal((await localChoice(null,[])).steps.length,0)
})
test('one wear per physical item and selected pan with idempotent undo',()=>{
 const steps=plan([fixture]),receipt=uuid()
 const a=recordLook([fixture],steps,time,receipt)
 assert.equal(a[0].uses,6);assert.equal(a[0].pans[0].uses,4)
 assert.deepEqual(recordLook(a,steps,time,receipt),a)
 const b=recordLook(a,steps,time,receipt,{},true)
 assert.equal(b[0].uses,5);assert.equal(b[0].pans[0].uses,3)
 assert.deepEqual(b[0].history,fixture.history)
 assert.deepEqual(recordLook(b,steps,time,receipt,{},true),b)
 assert.equal(project(b[0]).goal.percentage,500/7)
})
test('same packaging, zero, valid timeline and capped goals',()=>{
 const a=weighing({...fixture,target:'weight',grams:1},'sealed',12,time)
 const b=weighing(a,'sealed',0,time)
 assert.equal(project(b).goal.percentage,100)
 assert.equal(b.weighIns.length,2)
 assert.throws(()=>weighing(a,'refill',10,time))
 assert.throws(()=>weighing(a,'sealed',13,time))
 assert.throws(()=>weighing(a,'sealed',0,'2025-02-29'))
 assert.equal(prices({...fixture,uses:0,paidPrice:22}).perUse,null)
})
test('reference dollars never count as purchases, manual ownership and currency coverage',()=>{
 const p={...fixture,wish:true,price:16,currency:'USD'}
 assert.equal(prices(p).paid,null)
 const b=moveToOwned(p,'0','USD')
 assert.equal(b.wish,false)
 assert.equal(b.purchases.length,1)
 assert.equal(prices(b).paid,0)
 const [usd,other]=totals([b,{...p,id:2},{...p,id:3,currency:'CAD'}])
 assert.equal(usd.total,2);assert.equal(usd.known.paid,1);assert.equal(usd.known.landed,0)
 assert.equal(other.list,16)
})
test('legacy roundtrip, diff, no replacement of edited data, double restore, stale edits and tombstones',()=>{
 const preview=stage([fixture]);assert.ok(preview.legacy)
 const kept=stage([fixture],[{...fixture,uses:8}])
 assert.equal(kept.products[0].uses,8);assert.equal(kept.added,0)
 assert.deepEqual(kept.rows[0].fields,['uses'])
 assert.equal(stage([fixture,{...fixture,id:10}]).duplicates.length,1)
 const a=writeSnapshot(blank(),[fixture])
 const b=writeSnapshot(a,[]),tomb=b.pending.at(-1)
 assert.equal(tomb.deleted,true)
 assert.equal(writeSnapshot(b,[]).pending.length,2)
 assert.equal(writeSnapshot(b,[fixture]).pending.at(-1).base,2)
})
test('alerts stay outside editorial filters, sources and corrections are retained',()=>{
 const x={url:'https://example.org/a?utm_source=blog',date:time,classification:'Reporting',name:'Launch'}
 const now=Date.parse(time)
 const feed=independentFeed([x,{...x,url:'https://example.org/a',correction:'Updated date'},{...x,notice:true,date:'2024-01-01'}],{days:1},now)
 assert.equal(feed.stories.length,1)
 assert.ok(feed.stories[0].corrections.includes('Updated date'))
 assert.equal(feed.alerts.length,1)
 assert.equal(recallStatus(null,fixture).status,'unavailable')
 const row={action:'https://www.fda.gov/sample',date:time.slice(0,10),terminated:true,description:'Example',lot:'abc',market:'US',variant:'1',code:'036000291452',confirmed:true,classification:'I'}
 const report={ok:true,rows:[row],checkedAt:time}
 assert.equal(recallStatus(report,fixture,now+86400000).status,'stale')
 assert.equal(recallStatus(report,fixture,now).matches[0].certainty,'potential')
 const hit=recallStatus(report,{...fixture,...row},now).matches[0]
 assert.equal(hit.certainty,'exact');assert.equal(hit.lifecycle,'terminated')
})
