const domains=[...indie.map(x=>x[1]),'sephora.com','ulta.com','rarebeauty.com','maccosmetics.com','elfcosmetics.com','colourpop.com','maybelline.com','natashadenona.com','charlottetilbury.com','fentybeauty.com','hudabeauty.com','urbandecay.com','tartecosmetics.com','nyxcosmetics.com','toofaced.com','patmcgrath.com','anastasiabeverlyhills.com','beautybay.com','colourpop.com']
async function get(url){
 for(let i=0;i<4;i++){
 let u=new URL(url)
 if(u.protocol!=='https:'||u.port||u.username||u.password||!domains.concat(['news.google.com','world.openbeautyfacts.org','youtube.com']).includes(u.hostname.replace(/^www\./,'')))throw Error('Unsupported source')
 let r=await fetch(u,{redirect:'manual',signal:AbortSignal.timeout(15000),headers:{'User-Agent':'VanityEdit/1.0 (personal cosmetics inventory)'}})
 if(r.status>=300&&r.status<400){url=new URL(r.headers.get('location'),u);continue}
 if(!r.ok)throw Error('Unavailable')
 return (await r.text()).slice(0,4000000)
 }throw Error()
}
const clean=s=>s?.replace(/<!\[CDATA\[|\]\]>/g,'').replace(/<[^>]*>/g,' ').replaceAll('&amp;','&').replaceAll('&quot;','"').replaceAll('&#39;',"'").replace(/\s+/g,' ').trim()
export default {async fetch(r){
 let {pathname:p,searchParams:q}=new URL(r.url)

 if(Object.hasOwn(assets,p))return new Response(assets[p],{headers:{'content-type':(p.endsWith('.css')?'text/css':p.endsWith('.js')?'text/javascript':'text/plain')+';charset=utf-8'}})
 try{
 if(p==='/indie'&&/^[0-3]$/.test(q.get('brand'))){
 const i=Number(q.get('brand')),domain=(i===0?'www.':'')+indie[i][1],page=Math.min(30,Math.max(1,parseInt(q.get('page'))||1))
 const src='https://'+domain+'/products.json?limit=50'+(page===1?'':'&page='+page)
 const items=JSON.parse(await get(src)).products
 return Response.json(items.map(x=>({name:x.title,brand:indie[i][0],cat:category(x.product_type+' '+x.title),url:'https://'+domain+'/products/'+encodeURIComponent(x.handle),image:x.images?.[0]?.src,date:x.published_at,shades:x.variants?.map(v=>v.title).filter(v=>v!=='Default Title').slice(0,150)||[]})))
 }
 if(p==='/canada-notices')return await canadaNotices()
 if(p==='/recalls')return await recallFeed()
 if(p==='/videos'&&/^UC[A-Za-z0-9_-]{22}$/.test(q.get('channel'))){
 let xml=await get('https://www.youtube.com/feeds/videos.xml?channel_id='+q.get('channel'))
 return Response.json(xml.split('<entry>').slice(1,q.get('channel')==='UCR96_hHJu3HE6vmu39_bRAw'?16:7).map(x=>({sources:credits(x.match(/<media:description>([\s\S]*?)<\/media:description>/)?.[1]||''),name:clean(x.match(/<title>(.*?)<\/title>/)?.[1]),url:'https://www.youtube.com/watch?v='+x.match(/<yt:videoId>([\w-]+)/)?.[1],date:x.match(/<published>(.*?)<\/published>/)?.[1]})))
 }
 if(p==='/')return new Response(page,{headers:{'Content-Type':'text/html;charset=utf-8','Referrer-Policy':'no-referrer'}})
 if(p==='/news'){
 let search=[q.get('creator')?.slice(0,70),topics[q.get('topic')]||topics['Top stories']].filter(Boolean).join(' ')
 let xml=await get('https://news.google.com/rss/search?hl=en-US&gl=US&ceid=US:en&q='+encodeURIComponent(search+' when:'+(q.get('days')==='1'?1:7)+'d'))
 return Response.json(xml.split('<item>').slice(1,16).map(x=>({name:clean(x.match(/<title>(.*?)<\/title>/)?.[1]),url:clean(x.match(/<link>(.*?)<\/link>/)?.[1]),date:x.match(/<pubDate>(.*?)<\/pubDate>/)?.[1]})))
 }
 if(p==='/code'&&/^(?:[0-9]{8}|[0-9]{12,14})$/.test(q.get('n'))&&barcode(q.get('n'))){
 // Exact public package evidence. Preserve the scanned representation.
 if(q.get('n').padStart(14,'0')==='800897275112'.padStart(14,'0'))return Response.json({
   code:'800897275112',brand:'NYX Professional Makeup',name:'Make ’Em Wonder Soft Matte Buildable Foundation',
   shade:'01 Pale',cat:'Foundation',size:'30 ml',origin:'NYX · verify the shade on your package',
   source:'https://www.nyxcosmetics.com/face/foundation-makeup/make-%E2%80%98em-wonder-soft-matte-buildable-foundation/800897275112.html',
   corroboration:'https://www.dm.de/p/d/3124371/nyx-professional-makeup-foundation-make-em-wonder-01-pale'
 })
 let a=JSON.parse(await get('https://world.openbeautyfacts.org/api/v2/product/'+q.get('n')+'.json')).product
 if(!a)return Response.json({found:false})
 const digits=q.get('n')
 if(a.code!=null&&(!barcode(a.code)||String(a.code).padStart(14,'0')!==digits.padStart(14,'0')))return Response.json({found:false})
 return Response.json({code:a.code?String(a.code):null,name:a.product_name,brand:a.brands,shade:a.shade||'',size:/\d/.test(a.quantity)?a.quantity:undefined,ingredients:/(,|;)/.test(a.ingredients_text_en||a.ingredients_text)?a.ingredients_text_en||a.ingredients_text:undefined})
 }
 if(p==='/product'){
 let url=new URL(q.get('url'));if(!domains.includes(url.hostname.replace(/^www\./,'')))return Response.json({error:'Store not supported. Paste product details below.'})
 let x=productPage(await get(url))
 if(!x.brand)x.brand=indie.find(a=>a[1]===url.hostname.replace(/^www\./,''))?.[0]
 return Response.json(x)

 }
 }catch{return Response.json({error:'No result from this source. Try another source or enter details manually.'})}
 return new Response('',{status:404})
}}
