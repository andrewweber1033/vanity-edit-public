const official='https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts'
async function recallFeed(){
 const r=await fetch(official+'/datatables-data',{signal:AbortSignal.timeout(25000),redirect:'error'})
 if(!r.ok)throw Error()
 const bytes=new Uint8Array(await r.arrayBuffer())
 if(bytes.length>4000000)throw Error()
 const xl=archive.unzipSync(bytes,{filter:x=>['xl/sharedStrings.xml','xl/worksheets/sheet1.xml'].includes(x.name)&&x.originalSize<5000000})
 const xml=k=>new TextDecoder().decode(xl['xl/'+k+'.xml'])
 const strings=Array.from(xml('sharedStrings').matchAll(/<si>([\s\S]*?)<\/si>/g),m=>clean(m[1]))
 if(strings[3]!=='Product-Types')throw Error()
 let rows=[],latest=0
 for(let m of xml('worksheets/sheet1').matchAll(/<row [^>]*>(.*?)<\/row>/g)){
 let x={}
 for(let c of m[1].matchAll(/<c r="([A-G])\d+"[^>]*><v>(\d+)<\/v>/g))x[c[1]]=strings[+c[2]]
 if(!Date.parse(x.A))continue
 latest=Math.max(latest,Date.parse(x.A))
 if(/cosmetics/i.test(x.D)||/mascara|lipstick|eye ?shadow|makeup|blush palette/i.test(x.C))rows.push({name:x.B+' · '+x.C,brand:x.B,date:x.A,reason:x.E,terminated:x.G||'',url:'https://www.fda.gov/search?s='+encodeURIComponent(x.B+' '+x.C+' recall')})
 }
 if(!latest)throw Error()
 return Response.json({latest:new Date(latest).toISOString().slice(0,10),rows:rows.sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))})
}

async function canadaNotices(){
 const result=await fetch('https://recalls-rappels.canada.ca/sites/default/files/opendata-donneesouvertes/HCRSAMOpenData.json',{redirect:'error',signal:AbortSignal.timeout(14000)})
 if(!result.ok||Number(result.headers.get('content-length'))>28000000)throw Error()
 const reader=result.body.getReader(),parts=[]
 let total=0
 for(;;){
  const {done,value}=await reader.read()
  if(done)break
  if((total+=value.length)>28000000){await reader.cancel();throw Error()}
  parts.push(value)
 }
 const rows=canadaRows(await new Response(new Blob(parts)).json())
 if(!rows.length)throw Error()
 return Response.json({latest:rows[0].date,rows:rows.slice(0,90)},{headers:{'Cache-Control':'private, max-age=3600'}})
}
function canadaRows(rows){
 return rows.filter(x=>/beauty and personal care/i.test(x.Category)&&/^https:\/\/recalls-rappels\.canada\.ca\/en\/alert-recall\//.test(x.URL)&&/^\d{4}-\d\d-\d\d$/.test(x['Last updated'])).map(x=>({
  name:x.Title,reason:x.Issue,url:x.URL,category:x.Category,market:'CA',date:x['Last updated'],severity:x['Recall class']||null,terminated:x.Archived==='1'?'Archived':''
 })).sort((a,b)=>b.date.localeCompare(a.date))
}
