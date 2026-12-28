import {reports,watchNotices,bindNotices,researchQueue} from './newsroom.js'
import {connect,download} from './storage-ui.js'
import {details,priceSummary} from './experience.js'
import {renderStudio} from './studio.js'
import {useStep,id,moveToOwned,validateProduct} from './inventory.js'
import {spreadsheet} from './manual.js'
import {mountScan} from './scanner.js'
import {categories as cats,category,barcode,goal,wear,csvRows,extract,indie,brandName,brandKey,topics,radarSource} from './model.js'

const $=s=>document.getElementById(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';'),safe=s=>/^https:\/\//i.test(s)?esc(s):'',link=(url,name)=>'<a class=btn rel="noopener noreferrer" target=_blank href="'+safe(url)+'">'+esc(name)+' ↗</a>',enc=encodeURIComponent
const tabs=['Collection','Project Pan','Wishlist','Look Studio','Makeup News','Creators','Indie brands']
let samples=['Rosewood Nine','Velvet Petal','Peach Veil','Midnight Lash'].map((name,i)=>({id:i+1,name,brand:['Muse Atelier','Maison Rose','Soleil','Noir Studio'][i],shade:['Warm neutrals','Berry rose','Soft apricot','Jet black'][i],cat:['Eyeshadow','Lipstick','Blush','Mascara'][i],price:[48,26,34,24][i],uses:[12,8,4,16][i],goal:[20,0,10,0][i],art:i}))
const testShelf=false;let demo=localStorage.vePublicMode!=='mine',data=[],tab=0,filter='',query='',db,timeout,days=1
function msg(s){$('toast').textContent=s;clearTimeout(timeout);timeout=setTimeout(()=>$('toast').textContent='',4000)}
let req=indexedDB.open('vePublicSamples',1);req.onupgradeneeded=()=>req.result.createObjectStore('collections');req.onsuccess=()=>{db=req.result;load()};req.onerror=()=>alert('Allow browser storage to use Vanity Edit.')
let book,owner
async function load(){
 try{
  book?.close()
  const session=await connect(db,demo,samples,s=>{data=s.products;$('modal').close();draw()},msg)
  book=session.book;owner=session.owner
  data=book.state.products;go(0)
 }catch(e){$('body').textContent=e.message}
}
async function save(next,looks){return book.save(next,looks)}
function backup(){download(book.state)}
$('restore').onchange=async e=>{
 try{await book.review(JSON.parse(await e.target.files[0].text()),data)}
 catch(e){msg(e.message)}
 finally{e.target.value=''}
}
function switchMode(){if(owner)return;brandFilter="";topic="Top stories";demo=!demo;localStorage.vePublicMode=demo?'demo':'mine';load()}
function go(n){tab=n;filter=query='';draw()}
const owned=()=>data.filter(p=>!p.wish&&matches(p)),pan=p=>!!goal(p),usable=()=>owned().filter(p=>!p.empty&&(!p.expiry||p.expiry>=new Date().toLocaleDateString("sv-SE"))),money=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2})
function draw(){
$('extras').innerHTML=''
$('mode').textContent=demo?'Use my collection →':'View test shelf'
$('note').textContent=(testShelf?'Test inventory · ':demo?'Sample products • ':'')+'Saved in this browser only. Export regularly.'
book.controls()
$('nav').innerHTML=tabs.map((t,i)=>`<button class="${i===tab?'here':''}" onclick="go(${i})">${t}</button>`).join('')
let list=data.filter(matches).filter(p=>tab===0?!p.wish:tab===1?pan(p):p.wish)
$('body').innerHTML=`<div class="row spread"><div><h1>${tab===0?'My collection':tabs[tab]}</h1><div class="row stats">${demo?'<span class=brand>'+(testShelf?'Palette test collection':'Sample shelf')+'</span>':''}${tab<3?`<span><b>${list.length}</b> products</span><span><b>${money(list.reduce((n,p)=>n+(+p.price||0),0))}</b> priced subtotal</span>${tab===2?'':`<span><b>${list.reduce((n,p)=>n+(+p.uses||0),0)}</b> uses</span>`}`:''}</div></div>${tab<3?`<div class=row>${tab===0?'<button onclick="importer()">Import CSV / XLSX</button>':''}<button onclick="edit();$('scan').open=true;$('code').focus()"><svg viewBox="0 0 24 24" class=icon fill=none stroke=currentColor stroke-width=1.7><path d="M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4M7 8v8m3-8v8m4-8v8m3-8v8"/></svg>Scan</button><button class=primary onclick="edit()">＋ ${['Add product','Set goal','Add wish'][tab]}</button></div>`:''}</div>`
if(testShelf&&tab===0)$('body').innerHTML+='<p class="muted">Imported palettes · Prices are partial reference values. Color tags and pan counts are suggestions. Check packaging for your exact formulation.</p>'
if(tab===6)return directory()
$('body').innerHTML+=brandBar()
if(tab<3)$('body').insertAdjacentHTML('beforeend','<small class=summary>'+priceSummary(list)+'</small>')
if(tab===0)$('extras').insertAdjacentHTML('beforeend',researchQueue(data,esc))
if(tab===0||tab===1){
 const all=owned().filter(pan),active=all.filter(p=>!goal(p).done&&!p.empty),count=all.filter(p=>goal(p).done).length,avg=all.length?Math.round(all.reduce((n,p)=>n+goal(p).percentage,0)/all.length):0
 $('body').innerHTML+=`<div class=ribbon><div class=ring style="--n:${avg}%"><b>${avg}%</b></div><div class=summary><h3>${tab===0?'Project Pan':'Your goals'}</h3><small>${all.length?avg+'% average progress · '+active.length+' active · '+count+' completed · '+owned().filter(p=>p.empty).length+' empties':'Set your first goal by uses, weight, hitting pan or finishing a product.'}</small></div><button onclick="${tab===0?'go(1)':'edit()'}">${tab===0?'View goals →':'New goal ＋'}</button></div>`
 const logs=data.flatMap((p,i)=>!matches(p)?[]:(p.history||[]).map(date=>({date,i,name:p.name}))).sort((a,b)=>b.date.localeCompare(a.date))
 if(logs.length)$('extras').innerHTML+='<details class=panel><summary>Wear journal · '+logs.length+' logged uses</summary>'+logs.slice(0,100).map(o=>'<div class=journalentry>'+esc(new Date(o.date).toLocaleString())+' · '+esc(o.name)+'</div>').join('')+'</details>'
}
if(tab===3)return studio()
if(tab===4)return news()
if(tab===5)return creators()
$('body').innerHTML+=(tab===2?shop():tab===1?'<p>Set a use target, log each wear and mark products as finished when they’re empty.</p>':'')+`<div class="row spread bar"><div class=row>${['',...cats.filter(c=>list.some(p=>p.cat===c))].map(c=>`<button class="pill ${c===filter?'on':''}" onclick="choose('${c}')">${c||'All products'}</button>`).join('')}</div><input type=search placeholder="Search your shelf…" aria-label="Find product" value="${esc(query)}" oninput="searchShelf(this.value)"></div><section id=cards class=grid></section>`
cards()
}
function cards(){
$('cards').innerHTML=data.map((p,i)=>{
if(!matches(p)||(tab===0?p.wish:tab===1?!pan(p):!p.wish)||(filter&&filter!==p.cat)||![p.brand,p.name,p.cat,p.code,p.shade].join(' ').toLowerCase().includes(query.toLowerCase()))return ''
let img=!p.photo&&shopImage(p.image)?'background:center/contain no-repeat #fff url("'+shopImage(p.image)+'")':/^data:image\/(?:jpeg|webp);base64,[a-z0-9+/=]+$/i.test(p.photo)?'background:center/contain no-repeat #fff url('+p.photo+')':Number.isInteger(p.art)?'background-position:'+(p.art%2*100)+'% '+(p.art>1?100:0)+'%':'background:linear-gradient(125deg,#f8e5df,#e6b7b7);font:54px Georgia'
return `<article><button aria-label="Edit ${esc(p.name)}" class=pic style="${esc(img)}" onclick="edit(${i})"><span>${esc(p.cat)}</span>${img.startsWith('background:linear')?esc(p.name.slice(0,1)):''}</button><div class=info><div class="row spread"><b class=brand>${esc(p.brand||'Unbranded')}</b><small>${p.price!==''&&p.price!=null?esc(p.currency||'Reference')+' '+(+p.price).toFixed(2):''}</small></div><h3>${esc(p.name)}</h3><small>${esc([p.count?p.count+' pans':'',p.shade,p.size].filter(Boolean).join(" · ")||p.cat)}</small>${p.check?'<small class=tag>'+esc(p.check)+'</small>':''}${p.expiry?`<small>Expires ${esc(p.expiry)}</small>`:''}${pan(p)?`<div class=track><small>${goal(p).done?'✓ Complete':'Project Pan'} · ${esc(goal(p).label)}</small><progress aria-label="Goal progress" max="100" value="${goal(p).percentage}"></progress><small>${p.due?'Due '+esc(p.due):''}</small></div>`:''}${p.uses&&p.paidPrice!=null&&p.paidPrice!==''?'<small>'+esc(p.currency)+' '+(+p.paidPrice/p.uses).toFixed(2)+' paid per use</small>':''}${p.release?'<span class=tag>'+esc(p.release)+' '+esc(p.launch||'')+'</span>':''}${safe(p.source)?link(p.source,p.origin||'Source'):''}<div class="row spread bottom"><button onclick="edit(${i})">Details</button>${p.wish?`${safe(p.url)?link(p.url,'Shop'):''}<button onclick="acquired(${i})">Purchased</button>`:p.empty?'Finished':`${p.history?.length?`<button class=undo aria-label="Undo last use" title="Undo last use" onclick="logWear(${i},true)">↶</button>`:''}<button onclick="logWear(${i})">＋ Log use${pan(p)?'':' · '+(+p.uses)}</button>`}</div></div></article>`}).join('')||'<p style="grid-column:1/-1">No products here yet. Add a product or change your filters.</p>'
}
function change(i,x){save(data.map((p,j)=>j===i?{...p,...x}:p))}
function shop(){return '<div class="panel row">'+link('https://www.sephora.com/shop/makeup-cosmetics','Browse Sephora')+link('https://www.ulta.com/shop/makeup','Browse Ulta')+'<span>Copy a product link and paste it into Add wish.</span></div>'}
async function ai(prompt,img){
if(['localhost','127.0.0.1'].includes(location.hostname)&&document.querySelector('meta[name=ollama]')){
let answer=await fetch('/local-ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt,image:img?.src.split(',')[1]})})
if(!answer.ok)throw Error()
return (await answer.json()).answer
}
let opts={expectedInputs:[{type:'text',languages:['en']},...(img?[{type:'image'}]:[])],expectedOutputs:[{type:'text',languages:['en']}]}
if(!window.LanguageModel||await LanguageModel.availability(opts)==='unavailable')throw Error()
let session=await LanguageModel.create(opts)
try{return await session.prompt(img?[{role:'user',content:[{type:'text',value:prompt},{type:'image',value:img}]}]:prompt)}finally{session.destroy()}
}
function edit(i=-1,seed={}){
 edit.release?.()

let p=data[i]||{wish:tab===2,uses:0,goal:tab===1?10:'',brand:selectedBrand(),...seed},photo=p.photo
let field=(id,label,type='text',opts='')=>`<label>${label}<input id=${id} type=${type} ${opts} value="${esc(p[id])}"></label>`
let m=$('modal')
m.innerHTML=`<form id=form><div class="row spread"><h2>${i>=0?'Product details':p.wish?'Add wish':'Add product'}</h2><button type=button onclick="$('modal').close()">✕</button></div>
${tab===1&&i<0?'<label>Set a goal for an existing product<select id=existing><option value="">New product</option>'+data.map((x,j)=>x.wish||x.empty?'':'<option value="'+j+'">'+esc(x.name)+'</option>').join('')+'</select></label>':''}
${p.number?`<p class=statusline>Inventory #${p.number} · ${esc(p.check||'Test entry')} · ${esc(p.paid?'Item price before shipping and duties':'Reference price, when known')}</p><div class=row>${safe(p.url)?link(p.url,p.origin||'Product') :''}${safe(p.photoSource)?link(p.photoSource,'Original photo'):''}</div><p class=muted>${esc(p.warning||'Confirm the ingredient list on your own packaging.')}</p>`:''}
<label>Product photo<input type=file id=file accept="image/*"></label><div class=row><img id=preview alt="" src="${/^data:image\/(?:jpeg|webp);base64,/.test(photo)?esc(photo):''}"><button type=button id=identify>Read label with local AI</button></div>
<details id=scan ${i<0?'open':''}><summary>Scan or type a barcode</summary>
<div class=row>${field('code','UPC / EAN · scanner or keyboard')}<button type=button id=lookup>Look up</button><button id=barcode type=button>Scan photo</button><button type=button id=live>Use camera</button><video hidden muted playsinline id=camera></video></div>
${field('url','Manufacturer or store URL','url','placeholder="https://…" pattern="https://.+"')}
<button type=button id=pull>Fetch product details</button>
<details><summary>Paste product page text</summary><textarea id=raw style="width:100%" rows=4></textarea><button type=button id=parse>Extract size & ingredients</button></details>
<small>Supports select brands including all four indie picks, MAC, e.l.f. and Rare Beauty. Barcode lookup uses Open Beauty Facts. Check all suggestions against your exact shade.</small></details>
<small>Scan the full number, then press Enter or Tab. For a scanner without a suffix, choose Look up.</small><div id=status role=status style="color:#82294a"></div>
${field('name','Product name','text','required')}<div class=two>${field('brand','Brand','text','list=brands')}<datalist id=brands>${indie.map(([n])=>'<option>'+esc(n)+'</option>').join('')}</datalist><label>Category<select id=cat>${cats.map(c=>'<option '+(p.cat===c?'selected':'')+'>'+c+'</option>').join('')}</select></label>${field('shade','Shade')}${field('size','Net weight / volume')}${field('count','Pan count','number','min=0')}${field('price','Reference price','number','min=0 step=.01')}${field('uses','Uses','number','min=0')}${field('opened','Opened','date')}${field('expiry','Expiry date','date')}</div>
<div id=goalbox><label>Project Pan goal<select id=target>${[['none','No goal'],['uses','Number of uses'],['hit','Hit pan'],['empty','Finish this product'],['weight','Grams used']].map(([k,t])=>'<option value="'+k+'" '+((p.target||(+p.goal?'uses':'none'))===k?'selected':'')+'>'+t+'</option>').join('')}</select></label>
<div id=usebox>${field('goal','Target uses','number','min=0')}</div><div id=hitbox><input type=checkbox id=hit ${p.hit?'checked':''}> I can see the pan</div>
<div id=weights>${field('startWeight','Starting weight including packaging (g)','number','min=0 step=0.01')}${field('currentWeight','Current weight including packaging (g)','number','min=0 step=0.01')}${field('grams','Grams to use','number','min=0 step=0.01')}</div>
<div id=duebox>${field('due','Goal date','date')}</div></div>
<details ${p.wish?'open':''}><summary>Launch & discovery source</summary>${field('source','Article or Instagram post','url','pattern="https://.+"')}${field('origin','Source name')}<label>Release status<select id=release><option value="">Unknown</option>${['Rumored','Teased','Announced','Preorder','Available','Discontinued'].map(v=>'<option '+(v===p.release?'selected':'')+'>'+v+'</option>').join('')}</select></label>${field('launch','Expected launch date','date')}</details>
<label>Ingredients<textarea id=ingredients rows=3>${esc(p.ingredients)}</textarea></label>
<label>Status<select id=state><option>Owned</option><option ${p.wish?'selected':''}>Wishlist</option><option ${p.empty?'selected':''}>Finished</option></select></label>
<div class="row spread">${i>=0?'<button type=button id=del>Delete</button>':''}<button class=primary>Save product</button></div></form>`
if(!m.open)m.showModal();m.scrollTop=0
 if(!p.photo&&shopImage(p.image))$('preview').src=shopImage(p.image)
$('target').onchange=()=>{for(let [id,value] of [['weights','weight'],['hitbox','hit'],['usebox','uses']])$(id).hidden=$('target').value!==value;$('duebox').hidden=$('target').value==='none'}
$('target').onchange()
let cameraReader,scanControl,matchSource
const enrich=details(p)
function stop(){cameraReader?.reset();cameraReader=null;let v=$('camera');if(v){v.srcObject?.getTracks().forEach(t=>t.stop());v.hidden=true;$('live').textContent='Use camera'}}
m.onclose=()=>{scanControl?.dispose();stop()}
$('live').onclick=async()=>{if(cameraReader)return stop();scanControl.invalidate()
 try{let reader=cameraReader=new ZXing.BrowserMultiFormatReader();$('camera').hidden=false;$('live').textContent='Stop camera'
 await reader.decodeFromVideoDevice(null,$('camera'),r=>{if(r&&m.open&&reader===cameraReader){const text=r.getText();stop();scanControl.camera(text)}})
 if(!m.open||cameraReader!==reader)reader.reset()
 }catch{stop();tell('Camera unavailable. Use a photo or USB scanner instead.')}}
if($('existing'))$('existing').onchange=e=>{if(e.target.value){stop();edit(+e.target.value);if($('target').value==='none'){$('target').value='uses';$('target').onchange()};$('target').focus()}}
let status=$('status'),tell=s=>status.textContent=s
function fill(x){
 if(x.error)return tell(x.error);let foreign=x.price&&x.currency!=='USD'?' Source price '+x.price+' '+(x.currency||'in unspecified currency')+'. Enter a reference price manually.':'';if(foreign)delete x.price
 let t=x.details||''
 if(t)Object.assign(x,extract(t))
 if(!x.cat&&x.name)x.cat=category(x.name)
 let n=0
 for(let k of ['name','brand','code','price','shade','size','ingredients','cat'])if(x[k]&&['string','number'].includes(typeof x[k])&&(!$ (k).value||k==='cat'&&cats.includes(x[k]))){$(k).value=x[k];n++}
 let c=cats.find(c=>String(x.name).toLowerCase().includes(c.toLowerCase()));if(c)$('cat').value=c
 tell((n?'Review the suggested fields. Ingredients may be incomplete.':'No new fields found. Enter details manually.')+foreign)
}
async function fetchData(path){tell('Looking up…');try{let x=await (await fetch(path)).json();if(status.isConnected)fill(x)}catch{tell('Lookup unavailable. Enter details manually.')}}
$('parse').onclick=()=>fill({details:$('raw').value.replace(/\s+/g,' ')})
$('pull').onclick=()=>fetchData('/product?url='+enc($('url').value))
scanControl=mountScan({field:$('code'),button:$('lookup'),dialog:m,stock:()=>data,region:status,editing:i>=0,
 request:async(code,signal)=>{
   const response=await fetch('/code?n='+encodeURIComponent(code),{signal,cache:'no-store',referrerPolicy:'no-referrer'})
   if(!response.ok)throw Error()
   const reply=await response.json()
   if(reply.error)throw Error()
   return reply
 },apply:option=>{
   if(!m.open||!status.isConnected)return
   if($('name').value&&$('name').value!==option.name){
     tell('A different draft is open. Its fields were preserved. Start a new draft for the next item.');return
   }
   if($('brand').value&&option.brand&&brandKey($('brand').value)!==brandKey(option.brand))return tell('Brand conflict. This draft was kept.')
   if($('shade').value&&option.shade&&$('shade').value!==option.shade)return tell('The shade differs. Keep this draft and check the label.')
   matchSource=option;fill(option)
   if(cats.includes(option.cat))$('cat').value=option.cat
   if(!$('url').value)$('url').value=option.source
 }})
edit.release=()=>{scanControl.dispose();stop()}
$('file').onchange=async e=>{try{let img=await createImageBitmap(e.target.files[0]),c=document.createElement('canvas'),s=Math.min(1,1050/Math.max(img.width,img.height));c.width=img.width*s;c.height=img.height*s;c.getContext('2d').drawImage(img,0,0,c.width,c.height);$('preview').src=photo=c.toDataURL('image/jpeg',.88);$('name').placeholder=e.target.files[0].name}catch{tell('Choose a supported photo such as JPG or PNG.')}}
$('barcode').onclick=async()=>{try{if(!photo)return tell('Choose a photo of the barcode first.');scanControl.invalidate();const prior=$("code").value;let r=await new ZXing.BrowserMultiFormatReader().decodeFromImageElement($('preview'));if(status.isConnected&&m.open&&$("code").value===prior)scanControl.camera(r.getText())}catch{tell('No barcode found. Try a clear, level photo or use a Bluetooth or USB scanner.')}}
$('identify').onclick=async()=>{if(!photo)return tell('Select a photo first.');tell('Reading with on-device AI…');try{let a=await ai('Return JSON only for visible makeup label. Keys name, brand, shade, size, cat. Omit unknowns. cat must be one of '+cats,$('preview'));if(status.isConnected)fill(JSON.parse(a.slice(a.indexOf('{'),a.lastIndexOf('}')+1)))}catch{tell('Local image AI unavailable or unreadable label. You can still save the photo and enter details.')}}
if(i>=0)$('del').onclick=()=>{if(confirm('Delete this product?'))save(data.filter((_,j)=>j!==i))}
$('form').onsubmit=e=>{e.preventDefault();if(document.activeElement===$('code')||status.dataset.phase==='valid')return tell('Check the code and review the draft before saving.');let x={...p,id:p.id||Date.now(),photo,wish:$('state').value==='Wishlist',empty:$('state').value==='Finished'}
for(let k of ['name','brand','code','price','shade','size','ingredients','cat','url','goal','due','uses','opened','expiry','target','startWeight','currentWeight','grams','count','source','origin','release','launch'])x[k]=$(k).value.trim()

try{enrich(x,matchSource);validateProduct(x)}catch(e){return tell(e.message)}
if(!x.name)return tell('Enter a name.')
if(matchSource&&x.code!==matchSource.code)return tell('The code changed after review. Clear this draft and scan the new item.')
x.brand=brandName(x.brand);if(!matches(x))brandFilter='';x.uses=+x.uses;x.hit=$('hit').checked
 if(x.uses<(p.history||[]).length)return alert('Undo journal entries before lowering this count.')
 if(x.target==='uses'&&!(+x.goal>0))return alert('Enter a positive number of uses.')
 if(x.target==='weight'&&!(+x.grams>0&&+x.startWeight>=+x.grams&&x.currentWeight!==''&&+x.currentWeight<=+x.startWeight))return alert('Enter starting and current weights and a valid positive target.')
 if(x.expiry&&x.opened&&x.expiry<x.opened)return alert('Expiry is earlier than the opened date.')
if(i<0&&data.some(a=>brandKey(a.brand)===brandKey(x.brand)&&a.name.toLowerCase()===x.name.toLowerCase()&&(a.shade||'').toLowerCase()===(x.shade||'').toLowerCase())&&!confirm('This product already appears on your shelf. Save another?'))return
 if(x.code&&data.some((a,j)=>j!==i&&String(a.code||'').padStart(14,'0')===x.code.padStart(14,'0'))&&!confirm('This barcode is already on your shelf. Save another?'))return
query=filter='';if(x.wish)tab=2;else if(tab!==1||!pan(x))tab=0
i<0?save([x,...data]):change(i,x)}
}
function studio(){renderStudio(data,book.state.looks,save,esc,msg)}
const people=['Lisa Eldridge','NikkieTutorials','Jackie Aina','Robert Welsh','Allie Dawson','Alexandra Anele','Danessa Myricks','Pat McGrath','Jen Luv']
function creators(){
$('body').innerHTML+='<p>Find tutorials featuring products on your shelf.</p><label>Product<select id=focus><option value="">All makeup</option>'+usable().map(p=>'<option>'+esc([p.brand,p.name].join(' '))+'</option>').join('')+'</select></label><div class=grid id=people></div>'
$('focus').onchange=()=>$('people').innerHTML=people.map((n,i)=>'<article class=panel><h3>'+n+'</h3><div class=row>'+link('https://www.youtube.com/results?search_query='+enc(n+' makeup tutorial '+($('focus').value||selectedBrand())),'YouTube')+(channels[i]?'<button onclick="videos('+i+')">Latest videos</button>':'')+'<button onclick="coverage('+i+')">Coverage</button></div></article>').join('')
$('focus').onchange()
}
const channels={8:'UCR96_hHJu3HE6vmu39_bRAw',0:'UCFghPtzFcmyDiID1ASMA4Dg',1:'UCzTKskwIc_-a0cGvCXA848Q',4:'UCYkKaWBTn4ArCq5EMW61p-g'}
async function videos(i){
 let m=$('modal');m.onclose=null
 m.innerHTML='<div class="row spread"><h2>'+people[i]+'</h2><button onclick="$(\'modal\').close()">Close</button></div>'+link('https://www.youtube.com/channel/'+channels[i]+'/videos','Open channel')+'<div id=latest>Loading videos…</div>';m.showModal()
 let result=$('latest')
 try{let rows=await(await fetch('/videos?channel='+channels[i])).json()
 if(!rows.length)throw Error()
 result.innerHTML=rows.map(x=>'<p>'+link(x.url,x.name)+'</p>').join('')
 }catch{result.textContent='The video feed is unavailable. Use the channel link above.'}
}
function importer(){
 let m=$('modal');m.onclose=null
 m.innerHTML=`<div class="row spread"><h2>Import a spreadsheet</h2><button onclick="$('modal').close()">Close</button></div>
 <p>Select a CSV or XLSX workbook. Include Name or Palette Name. Optional fields include Brand, Shade, Category, Retail Price, Barcode, Uses, Goal, Status, Size, Ingredients and URL.</p>
 <small>One product per row. Keep barcode columns as text. Review the first worksheet and its anchored photos.</small>
 <label>CSV or workbook<input id=csvFile type=file accept=".csv,.xlsx,text/csv"></label>
 <div id=importLog></div><button disabled class=primary id=confirmImport>Import selected collection</button>`
 m.showModal()
 $('csvFile').onchange=async e=>{
 let btn=$('confirmImport'),log=$('importLog');btn.disabled=true
 let file=e.target.files[0];if(!file||file.size>16000000){log.textContent='Select a CSV or XLSX under 16 MB.';return}
 let r
 try{r=file.name.toLowerCase().endsWith('.xlsx')?await spreadsheet(file):Papa.parse(await file.text(),{header:true,skipEmptyLines:'greedy'})}catch(e){log.textContent=e.message;return}
 if(r.errors.some(x=>x.code!=='UndetectableDelimiter')){log.textContent='Check CSV column counts and quotes.';return}
 let {items,issues}=csvRows(r.data,data)
 issues.push(...(r.issues||[]))
 if(r.photos)for(const [j,row]of r.data.entries()){
  const candidate=csvRows([row],[]).items[0]
  const p=candidate&&items.find(x=>x.name===candidate.name&&x.brand===candidate.brand&&x.shade===candidate.shade)
  if(p&&r.photos[j]&&!p.photo)p.photo=r.photos[j]
 }
 log.innerHTML='<p>'+items.length+' ready · '+issues.length+' skipped · '+(demo?'Sample shelf':'My collection')+'</p><p>'+esc(issues.slice(0,30).join('\n'))+'</p>'+items.slice(0,30).map(p=>'<div>'+esc([p.brand,p.name,p.cat].join(' · '))+'</div>').join('')
 btn.disabled=!items.length;btn.textContent='Import '+items.length+' products';btn.onclick=()=>{filter=query='';book.review(items,data)}
 }
}
Object.assign(window,{$,go,edit,change,acquired(i){if(confirm('Move this item to owned inventory?'))change(i,moveToOwned(data[i],null,data[i].currency))},backup,switchMode,importer,videos,
 choose(c){filter=c;draw()},searchShelf(s){query=s;cards()},logWear(i,undo){
 const p=data[i],old=p.events?.findLast(q=>q.kind==='wear'&&!p.events.some(e=>e.undo===q.id))
 if(undo&&old?.pans)return msg('Undo this routine in Look Studio.')
 change(i,undo&&!old?wear(p,true):useStep(p,null,undo?-1:1,new Date().toISOString(),old&&undo?old.id:id()))
},
 coverage(i){topic='Top stories';tab=4;days=7;draw();news(people[i])}})

let brandFilter='',topic='Top stories',catalogPage=1,storeNo=0,liveCatalog=[],newsRows=[],artist='Lisa Eldridge'
function matches(p){return !brandFilter||indie.some(([n],i)=>(brandFilter==='all'||String(i)===brandFilter)&&brandKey(n)===brandKey(p.brand))}
function selectedBrand(){return indie[brandFilter]?.[0]||(brandFilter==='all'?'':'')}
function brandBar(){return `<div class="row brands"><select aria-label="Filter by brand" onchange="selectBrand(this.value)"><option value="">All brands</option><option value=all ${brandFilter==='all'?'selected':''}>Four indie favorites</option>${indie.map(([n],i)=>'<option value="'+i+'" '+(String(i)===brandFilter?'selected':'')+'>'+esc(n)+'</option>').join('')}</select><button class=plain onclick="go(6)">Browse indie catalogs ↗</button></div>`}
function shopImage(s){try{let u=new URL(s);if(u.protocol==='https:'&&u.hostname==='cdn.shopify.com')return u.href.replace(/"/g,'%22');return ''}catch{return ''}}
async function directory(){
 $('body').innerHTML+=`<p>Browse the four favorites and save a product to your current shelf.</p><div class=row>${indie.map(([n],i)=>`<button class="pill ${storeNo===i?'on':''}" onclick="openStore(${i})">${n}</button>`).join('')}</div><div class="row spread bar">${link('https://'+indie[storeNo][1],'Visit store')}<input id=catalogSearch aria-label="Search this page" placeholder="Search this page…" type=search></div><div id=catalog class=grid>Loading catalog…</div><div class=row id=paging></div>`
 let box=$('catalog'),filterBox=$('catalogSearch')
 try{let result=await(await fetch('/indie?brand='+storeNo+'&page='+catalogPage)).json()
 if(!box.isConnected)return
 if(!Array.isArray(result))throw Error()
 liveCatalog=result
 function paint(){box.innerHTML=result.map((p,i)=>p.name.toLowerCase().includes(filterBox.value.toLowerCase())?`<article>${shopImage(p.image)?'<img class=product loading=lazy alt="" src="'+esc(shopImage(p.image))+'">':''}<div class=info><span class=brand>${esc(p.brand)}</span><h3>${esc(p.name)}</h3><div class="row bottom"><button onclick="catalogAdd(${i},true)">♡ Wishlist</button><button onclick="catalogAdd(${i},false)">＋ Own it</button>${link(p.url,'View')}</div></div></article>`:'').join('')||'No listings on this page.'}
 filterBox.oninput=paint;paint()
 $('paging').innerHTML=(catalogPage>1?'<button onclick="openStore('+storeNo+','+(catalogPage-1)+')">Previous</button>':'')+'Page '+catalogPage+' · '+result.length+' items '+(result.length===50&&catalogPage<30?'<button onclick="openStore('+storeNo+','+(catalogPage+1)+')">Next</button>':'')
 }catch{box.textContent='Catalog unavailable. Visit the store or add a product link manually.'}
}
const radar=['Makeup On Your Radar','TrendMood'],profiles=['makeup.on.your.radar','trendmood1']
function social(){
return `<section class=social>${radar.map((name,i)=>`<div><span class=brand>Instagram · source</span><h3>${name}</h3><div class=row>${link('https://www.instagram.com/'+profiles[i]+'/','@'+profiles[i])}<button onclick="clipPost(${i})">Save post to wishlist</button></div></div>`).join('')}</section><small>Open Instagram to browse. Paste a post link to save it. Social posts can include rumors or affiliate links.</small>`}
function clipPost(i){
 let m=$('modal');m.onclose=null
 m.innerHTML=`<h2>${radar[i]}</h2><label>Instagram post or reel URL<input type=url id=clip placeholder="https://www.instagram.com/p/…"></label><label>Product or collection<input id=clipName></label><p id=clipError></p><div class=row><button onclick="$('modal').close()">Cancel</button><button id=next class=primary>Review wish</button></div>`;m.showModal()
 $('next').onclick=()=>{let source=radarSource($('clip').value.trim()),name=$('clipName').value.trim();if(!source||!name){$('clipError').textContent='Enter an Instagram post or reel link and a product name.';return}
 edit(-1,{wish:true,source,name,cat:category(name),origin:radar[i],release:'Rumored'})}
}
const recallUrl='https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts'
async function news(person=''){
 $('body').querySelector('#news')?.remove()
 let special=['Jen Luv','Recalls'].includes(topic),scope=[person,selectedBrand()].filter(Boolean).join(' '),q=[scope,topics[topic]].filter(Boolean).join(' ')
 $('body').insertAdjacentHTML('beforeend',`<section id=news>${social()}<div class="row bar">${[...Object.keys(topics),'Jen Luv','Recalls'].map((v,i)=>`<button class="pill ${v===topic?'on':''}" onclick="pickTopic(${i})">${v}</button>`).join('')}</div><div class=panel><div class="row spread"><h2>${esc(person||topic)}</h2>${special?'':`<div class=row>${[1,7].map(n=>`<button class="pill ${days===n?'on':''}" onclick="period(${n})">${n===1?'Daily':'Weekly'}</button>`).join('')}${link('https://news.google.com/search?q='+enc(q+' when:'+days+'d'),'Google News')}</div>`}</div><div id=feed>Loading sources…</div></div><details class=panel><summary>Where stories come from</summary><p>Daily and weekly tabs use Google News search. Check original publisher dates and brand statements. Industry includes WWD, Happi, Beauty Independent, Glossy, Cosmetics Business, Beauty Packaging and The Business of Fashion. Community reports, commentary and leaks may be incorrect.</p><p>Jen Luv lists recent uploads and recognized direct publisher links in public descriptions. Short links and unrecognized domains are omitted. Instagram requires opening each profile. The recall tab reads the FDA public announcements file separately, regardless of filters.</p></details></section>`)
 let feed=$('feed')
 if(!$('notices')){
   $('news').insertAdjacentHTML('afterbegin',watchNotices(esc,link))
   bindNotices(data,esc,link)
 }
 try{
 if(topic==='Recalls'){
 feed.innerHTML=`<div class=row>${link(recallUrl,'FDA announcements')}${link(recallUrl+'/enforcement-reports','FDA enforcement reports')}${link('https://recalls-rappels.canada.ca/en','Health Canada')}</div><p>Checking U.S. cosmetic notices across all dates and brands…</p>`
 let a=await(await fetch('/recalls')).json()
 if(!a.rows?.length)throw Error()
 feed.lastElementChild.textContent='Limited source. Latest date in FDA file · '+a.latest+'. '+a.rows.length+' cosmetic-related announcements, including historical entries. Check exact product, lot and current status with the FDA. A missing match does not establish safety.'
 feed.insertAdjacentHTML('beforeend',a.rows.map(x=>`<div class=story><b class=brand>FDA · ${esc(x.date)} ${x.terminated?' · '+esc(x.terminated):''}</b><h3>${esc(x.name)}</h3><p>${esc(x.reason)}</p>${link(x.url,'Check FDA notice')}</div>`).join(''))
 return
 }
 if(topic==='Jen Luv'){
 let rows=await(await fetch('/videos?channel='+channels[8])).json();if(!rows.length)throw Error()
 feed.innerHTML='<p>Latest uploads across all brands. Links below each episode come from its description.</p>'+rows.map(x=>`<div class=story><small>Creator commentary · ${esc(x.date?.slice(0,10))}</small><h3>${link(x.url,x.name)}</h3><div class=row>${x.sources.map(y=>link(y.url,y.label)).join('')||'See video description for more.'}</div></div>`).join('')
 return
 }
 let rows=await(await fetch('/news?topic='+enc(topic)+'&days='+days+'&creator='+enc(scope))).json()
 if(!feed.isConnected)return
 if(!rows.length)throw Error()
 newsRows=reports(rows.filter(x=>safe(x.url)),topic,days)
 let caution=topic==='Rumor mill'?'Unconfirmed · verify with brand':topic==='Hot tea & gossip'?'Commentary · claims may be disputed':'Search result · check original report'
 feed.innerHTML=newsRows.map((x,i)=>`<div class=story><span class=brand>${caution}</span> · <small>${esc(x.date)}</small><h3>${link(x.url,x.name)}</h3><button onclick="newsWish(${i})">♡ Save product from story</button></div>`).join('')
 }catch{if(topic==='Recalls')feed.insertAdjacentHTML('beforeend','<p>FDA file unavailable. Use the official links above.</p>');else feed.innerHTML=topic==='Jen Luv'?link('https://www.youtube.com/channel/'+channels[8],'Open Jen Luv'):'No current results or source unavailable. Try Weekly or open Google News.'}
}
Object.assign(window,{clipPost,selectBrand(v){brandFilter=v;filter=query='';draw()},openStore(i,n=1){storeNo=i;catalogPage=n;draw()},catalogAdd(i,wish){let item=liveCatalog[i];edit(-1,{...item,wish});if(item.shades.length){$('shade').setAttribute('list','shades');$('shade').insertAdjacentHTML('afterend','<datalist id=shades>'+item.shades.map(s=>'<option>'+esc(s)+'</option>').join('')+'</datalist>')}},
 pickTopic(i){topic=[...Object.keys(topics),'Jen Luv','Recalls'][i];news()},period(n){days=n;news()},newsWish(i){edit(-1,{wish:true,source:newsRows[i].url,origin:newsRows[i].name,release:topic==='Rumor mill'?'Rumored':''})}})
