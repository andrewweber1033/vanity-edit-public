import {candidates,plan,validatePlan} from './makeup.js'
export function structuredRequest(options,body){
 const ids=options.slice(0,100).map(({product,pan,area,attributes})=>({product,pan,area,attributes}))
 return {temperature:0,message:'Return JSON only: steps, each with product, pan, area from options. No other fields.',style:String(body.mood||'').slice(0,80),options:ids}
}
export function parseChoice(answer,allowed,max=12){
 if(typeof answer!=='string'||answer.length>20000)throw Error('Malformed response')
 return validatePlan(JSON.parse(answer),allowed,max)
}
export async function localChoice(infer,items,request={},clock=performance){
 const begin=clock.now()
 const options=candidates(items,request),safe=plan(items,request)
 const chosen=(mode,steps,error=false)=>({mode,steps,error,latencyMs:Math.round(clock.now()-begin)})
 if(!options.length||!safe.length||!infer)return chosen('deterministic',safe)
 try{
  const ids=structuredRequest(options,request)
  const raw=await infer(ids,{signal:AbortSignal.timeout(9000)})
  const steps=parseChoice(raw,options,safe.length)
  if(request.anchor&&!steps.some(x=>String(x.product)===String(request.anchor)))throw Error()
  return chosen('validated local suggestions',steps)
 }catch{return chosen('deterministic',safe,true)}
}
