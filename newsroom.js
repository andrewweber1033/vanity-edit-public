import {independentFeed,normalizeArticle} from './makeup.js'
import {uncertainty} from './inventory.js'
const site=(s)=>{try{return new URL(s).hostname.replace(/^www\./,'')}catch{return ''}}
export function reports(rows,topic,days,now=Date.now()){
 const stories=[]
 for(const r of rows){
  try{
   let label=topic==='Hot tea & gossip'?'Commentary':'Unconfirmed'
   if(site(r.url)==='www.prnewswire.com'||site(r.url)==='prnewswire.com')label='PR Newswire'
   if(['courtlistener.com','pacer.uscourts.gov'].includes(site(r.url)))label='Court filing'
   const x=normalizeArticle({...r,classification:label})
   stories.push({...x,syndicatedId:x.syndicatedId||x.url})
  }catch{}
 }
 return independentFeed(stories,{days},now).stories
}
export function watchNotices(esc,link){
 const fda='https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts'
 const ca='https://recalls-rappels.canada.ca/en'
 return `<aside id=notices class=panel><details open><summary>Product notices · Separate from news filters</summary>
 <p>${link(fda,'FDA notices')} ${link('https://www.accessdata.fda.gov/scripts/ires/index.cfm','Enforcement reports')} ${link(ca,'Health Canada')}</p>
 <p id=noticeInfo role=status>Not checked yet. Verify the market, package and lot with the agency.</p>
 <button id=checkNotices>Check public notices</button><div id=noticeList></div></details></aside>`
}
export function bindNotices(products,esc,link){
 const check=document.getElementById('checkNotices')
 const info=document.getElementById('noticeInfo'),panel=document.getElementById('noticeList')
 if(!check)return
 check.onclick=async()=>{
  check.disabled=true
  info.textContent='Reading official public data. Matching takes place on this device.'
  const sources=await Promise.allSettled(['/recalls','/canada-notices'].map(async path=>{
    const res=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(27000)})
    if(!res.ok)throw Error()
    const rec=await res.json()
    if(!rec.latest||!Array.isArray(rec.rows)||!rec.rows.length)throw Error()
    return rec
  }))
  if(!panel.isConnected)return
  let messages=[],stories=[]
  sources.forEach(({value,status},i)=>{
    const country=i?'Canada':'US'
    if(status!=='fulfilled'){messages.push(country+' unavailable or empty');return}
    const age=Date.now()-Date.parse(value.latest)
    messages.push(country+' · latest file date '+value.latest+' · '+(!(age>=0&&age<86400000)?'freshness unconfirmed':'recent file'))
    for(const row of value.rows){
     const hay=[row.brand,row.name,row.reason].join(' ').toLowerCase()
     const relevant=products.filter(x=>!x.wish&&x.brand?.length>=3&&hay.includes(x.brand.toLowerCase()))
     const terminated=row.terminated?'Archived or terminated · confirm lifecycle':'Verify current status'
     const proof=i?row.url:'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts'
     stories.push({rank:relevant.length?1:0,date:row.date,html:`<article class=story><b>${esc(country)} · ${esc(row.date)} · ${esc(row.severity||'Class unknown')}</b>
      <h3>${esc(row.name)}</h3><span>${terminated} · ${esc(row.reason)}</span>
      <p>${relevant.length?'Possible brand overlap · '+relevant.map(x=>esc(x.name)).join(', '):'Variant and lot need verification.'}</p>
      ${link(proof,i?'Read official action':'FDA recall directory')}</article>`})
    }
  })
  info.textContent=messages.join(' / ')+'. This limited sample cannot establish product safety. A name overlap requires verification.'
  panel.innerHTML=stories.sort((a,b)=>b.rank-a.rank||Date.parse(b.date)-Date.parse(a.date)).map(x=>x.html).join('')
  check.disabled=false
 }
}
export function researchQueue(items,esc){
 const held=items.filter(uncertainty)
 const missing=items.filter(p=>!p.photo||!p.ingredients||!p.size||p.price==null||p.price==='')
 const rows=Array.from(new Set(held.concat(missing)))
 return `<details class=panel><summary>Product review · ${held.length} identity holds · ${missing.length} with missing fields</summary>
 <p>${items.filter(x=>x.photo).length}/${items.length} photos · ${items.filter(x=>x.ingredients).length}/${items.length} ingredient records · ${items.filter(x=>x.size).length}/${items.length} quantities. Coverage includes unverified records.</p>
 ${rows.map(p=>'<p><button onclick="edit('+items.indexOf(p)+')">'+esc(p.name)+'</button> '+esc([uncertainty(p)?'Review package identity':'',!p.photo?'photo':'',!p.ingredients?'ingredients':'',!p.size?'size':'',p.price==null||p.price===''?'price':''].filter(Boolean).join(' · '))+'</p>').join('')}</details>`
}
