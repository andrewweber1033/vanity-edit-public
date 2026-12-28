export const categories=['Eyeshadow','Face palette','Lipstick','Blush','Mascara','Foundation','Concealer','Eyeliner','Bronzer','Highlighter','Powder','Lip gloss','Brows','Other']
export function category(v){
 const s=String(v||'').toLowerCase()
 return categories.find(c=>s.includes(c.toLowerCase()))||(/palette|eye shadow/.test(s)?'Eyeshadow':'Other')
}
export function barcode(s){
 const v=String(s).trim()
 return /^(\d{8}|\d{12,14})$/.test(v)&&[...v].reverse().reduce((n,c,i)=>n+Number(c)*(i%2?3:1),0)%10===0
}
export function goal(p){
 if(p.wish)return null
 let label,done=false,percentage=0
 switch(p.target){
 case 'hit':label=p.hit?'Pan reached':'Hit pan';done=!!p.hit;break
 case 'empty':label=p.empty?'Finished':'Use it up';done=!!p.empty;break
 case 'weight':{
 let loss=+p.startWeight-(p.currentWeight===''?+p.startWeight:+p.currentWeight)
 label=Math.max(0,loss).toFixed(1)+' / '+Number(p.grams)+' g used';percentage=loss/+p.grams*100;done=loss>=p.grams-1e-8;break}
 case 'none':return null
 default:if(!(+p.goal>0))return null
 label=p.uses+' / '+p.goal+' uses';percentage=p.uses/p.goal*100;done=+p.uses>=+p.goal
 }
 return {label,done,percentage:done?100:Math.max(0,Math.min(100,percentage||0))}
}
export function wear(p,undo=false,date=new Date().toISOString()){
 const history=[...(p.history||[])]
 if(undo){if(!history.length)return p;history.pop()}else{if(p.empty||p.wish)return p;history.push(date)}
 return {...p,history,uses:Math.max(0,+p.uses+(undo?-1:1))}
}
export function csvRows(rows,existing,stamp=Date.now()){
 const seen=new Set(),items=[],issues=[]
 const key=p=>[p.brand,p.name,p.shade].map(s=>String(s||'').trim().toLowerCase()).join('|')
 function register(p){if(p.code)seen.add(String(p.code).padStart(14,'0'));seen.add(key(p))}
 existing.forEach(register)
 rows.forEach((row,i)=>{
 const x=Object.fromEntries(Object.entries(row).map(([k,v])=>[k.toLowerCase().replace(/[^a-z]/g,''),String(v??'').trim()]))
 let name=x.name||x.product||x.productname||x.palettename||x.palette,code=x.barcode||x.upc||x.code||'',price=(x.price||x.retailprice||x.value||'').replace(/[$,]/g,'')
 let p={name,brand:brandName(x.brand||x.manufacturer),shade:x.shade||x.color||'',code,price,cat:category(x.category||x.type||name),uses:Number(x.uses||0),goal:Number(x.goal||0),wish:/wish/i.test(x.status),empty:/empty|finished/i.test(x.status),ingredients:x.ingredients||'',size:x.weight||x.size||'',url:x.url||'',id:stamp+i}
 let reason=!name?'Missing product name':code&&!barcode(code)?'Invalid barcode':!Number.isFinite(+price)||+price<0||![p.uses,p.goal].every(n=>Number.isSafeInteger(n)&&n>=0)?'Invalid number':seen.has(key(p))||code&&seen.has(code.padStart(14,'0'))?'Duplicate':''
 if(reason)issues.push('Row '+(i+2)+' · '+reason);else{items.push(p);register(p)}
 })
 return {items,issues}
}
export function extract(text){
 let s=text.replace(/\s+/g,' ')
 let size=s.match(/(?:fill weight|net wt[.]?|net weight)[: ]+((?:\d+\s*[x×]\s*)?\d+(?:[.,]\d+)?\s*(?:fl\.?\s*oz|oz|ml|g|grams)\b(?:\s*\/\s*\d+(?:[.,]\d+)?\s*(?:oz|ml|g)\b)?)/i)?.[1]||s.match(/\b\d+(?:[.,]\d+)?\s*(?:fl\.?\s*oz|oz|ml|g|grams)\b/i)?.[0]
 s=s.replace(/ingredients made of .{1,120}?the ingredients are - /i,'Ingredients: ')
 let ingredients=s.split(/(?:^|\s)(?:full )?ingredients\s*[:\-]?\s*/i).slice(1).map(part=>part.split(/how to use|directions|reviews|shipping|packaging|fill weight|beauty looks|as a donor|as a proud|our commitment|donor group|giving back|what else|questions|free standard|you may also|about the brand|similar products|shop the|how to apply|research results|precautions|read more/i)[0].trim()).filter(part=>part.length<=15000&&part.split(/[,;]/).length>=3).sort((a,b)=>b.split(',').length-a.split(',').length)[0]
 return {size,ingredients}
}
export function productPage(html){
 const clean=s=>s?.replace(/<[^>]*>/g,' ').replaceAll('&amp;','&').replaceAll('&quot;','"').replaceAll('&#39;',"'").replace(/\s+/g,' ').trim()
 let a={}
 function walk(x){if(!x||typeof x!=='object')return;if([x['@type']].flat().includes('Product')&&!a.name)a=x;else Object.values(x).forEach(walk)}
 for(let m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)){try{walk(JSON.parse(m[1]))}catch{}}
 let body=clean(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' '))
 let name=a.name||clean(html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"]+)"/i)?.[1])||clean(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1])||clean(html.match(/<title[^>]*>(.*?)<\/title>/i)?.[1])
 if(!name||/access denied|just a moment|captcha|403 forbidden|not found/i.test(name))return {error:'No accessible product. Paste the page text instead.'}
 return {name,brand:a.brand?.name||a.brand||clean(html.match(/<title[^>]*>[^<]+? - ([^<|]+)\| Sephora/i)?.[1]),currency:[a.offers].flat()[0]?.priceCurrency,price:[a.offers].flat()[0]?.price,code:a.gtin13||a.gtin12||a.gtin,shade:a.color,...extract(body)}
}
export const indie=[["Oden’s Eye",'odenseye.se'],['Fantasy Cosmetica','fantasycosmetica.com'],['Bella Beauté Bar','bellabeautebar.com'],['ColourPop','colourpop.com']]
export function brandKey(v){
 const k=String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'').replace(/(?:cosmetics|makeup)$/,'')
 return k==='bbb'?'bellabeautebar':k==='fantasy'&&/cosmetics/i.test(v)?'fantasycosmetica':k==='colorpop'?'colourpop':k
}
export function brandName(v){return indie.find(([name])=>brandKey(name)===brandKey(v))?.[0]||String(v||'').trim()}
export const publishers={'wwd.com':'WWD','happi.com':'Happi','beautypackaging.com':'Beauty Packaging','businessoffashion.com':'The Business of Fashion','allure.com':'Allure','beautyindependent.com':'Beauty Independent','thefashionlaw.com':'The Fashion Law','dockets.justia.com':'Court docket · Justia','prnewswire.com':'Press release · PR Newswire','thekit.ca':'The Kit','fda.gov':'FDA','cosmeticsbusiness.com':'Cosmetics Business','glossy.co':'Glossy'}
export function credits(description){
 const found=new Map()
 for(let a of description.matchAll(/https:\/\/[^\s<>"']+/gi)){
 try{let u=new URL(a[0].replaceAll('&amp;','&').replace(/[.,)]+$/,'')),host=u.hostname.replace(/^www\./,'')
 let label=publishers[host]||indie.find(x=>x[1]===host)?.[0]
 if(typeof label==='string'&&!u.username&&!u.password){u.search='';u.hash='';found.set(u.href,{label,url:u.href})}
 }catch{}
 }
 return [...found.values()]
}
export const topics={
 'Top stories':'(makeup OR cosmetics) beauty',
 'New launches':'(makeup OR eyeshadow OR lipstick) (launches OR releases OR drops)',
 'Indie beauty':'("Oden’s Eye" OR "Fantasy Cosmetica" OR "Bella Beauté Bar" OR ColourPop)',
 'Collabs':'(makeup OR cosmetics) (collaboration OR collab OR partners)',
 'Coming soon':'makeup (upcoming OR preorder OR teaser OR "coming soon")',
 'Rumor mill':'(makeup OR cosmetics) (rumored OR rumour OR leaked OR speculation OR "sneak peek")',
 'Hot tea & gossip':'(makeup OR "beauty influencer") (backlash OR drama OR controversy OR responds OR lawsuit)',
 'Industry':'(beauty OR makeup) (site:wwd.com OR site:allure.com OR site:happi.com OR site:beautyindependent.com OR site:beautypackaging.com OR site:businessoffashion.com OR site:glossy.co OR site:cosmeticsbusiness.com)'
}
export function radarSource(s){
 try{let u=new URL(s);if(!['instagram.com','www.instagram.com'].includes(u.hostname)||u.protocol!=='https:')return ''
 let m=u.pathname.match(/^\/(?:[\w.]+\/)?(p|reel|tv)\/([\w-]+)\/?$/)
 return m?'https://www.instagram.com/'+m[1]+'/'+m[2]+'/':''}catch{return ''}
}
export function chooseLook(products,request,prioritize,anchor,today=new Date().toLocaleDateString('sv-SE')){
 const words=request.toLowerCase().split(/[^a-z]+/).filter(x=>x.length>2)
 const eligible=products.filter(x=>!x.wish&&!x.empty&&(!x.expiry||x.expiry>=today)&&!['Identify exact palette','Confirm identity'].includes(x.check))
 const score=x=>(String(x.id)===String(anchor)?1000:0)+(prioritize&&goal(x)&&!goal(x).done?6:0)+words.filter(w=>(x.name+' '+x.shade+' '+x.brand).toLowerCase().includes(w)).length*4
 const ranked=eligible.slice().sort((a,b)=>score(b)-score(a)||a.uses-b.uses)
 return ['Foundation','Concealer','Brows','Eyeshadow','Eyeliner','Mascara','Face palette','Blush','Bronzer','Highlighter','Lipstick','Lip gloss','Powder'].map(cat=>ranked.find(x=>x.cat===cat)).filter(Boolean)
}
