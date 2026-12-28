import {unzipSync,strFromU8} from './inflate.js'
const nodes=(p,k)=>[...p.getElementsByTagNameNS('*',k)]
const first=(p,k)=>nodes(p,k)[0]
function parse(text){
 if(!text||/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('Invalid worksheet.')
 const doc=new DOMParser().parseFromString(text,'application/xml')
 if(doc.querySelector('parsererror'))throw Error('Malformed XML.')
 return doc
}
function column(str){return [...str].reduce((a,b)=>26*a+b.charCodeAt(0)-64,0)-1}
export async function spreadsheet(file){
 if(file.size>16000000)throw Error('Workbook exceeds 16 MB.')
 let n=0,entries=0
 const assets=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:e=>{
  if(++entries>3000||e.originalSize>10000000||(n+=e.originalSize)>40000000||e.name.includes('..'))throw Error('Workbook exceeds safe import limits.')
  return /^xl\/(workbook\.xml|worksheets\/|_rels\/|sharedStrings\.xml|styles\.xml|drawings\/|media\/)/.test(e.name)
 }})
 const read=k=>assets[k]?parse(strFromU8(assets[k])):null
 const text=node=>nodes(node,'t').map(x=>x.textContent).join('')
 const shared=read('xl/sharedStrings.xml')
 const strings=shared?nodes(shared,'si').map(text):[]
 function rel(name,tag){
  if(!tag)return
  const key=tag.getAttribute('r:id')||tag.getAttribute('r:embed')
  const {pathname}=new URL('https://local/'+name)
  const loc=pathname.replace(/\/([^/]+)$/,'/_rels/$1.rels').slice(1)
  const rels=read(loc)
  const r=rels&&nodes(rels,'Relationship').find(x=>x.getAttribute('Id')===key)
  if(!r||r.getAttribute('TargetMode')==='External')return
  const path=new URL(r.getAttribute('Target'),'https://local/'+name)
  if(path.origin==='https://local'&&path.pathname.startsWith('/xl/'))return path.pathname.slice(1)
 }
 const book=read('xl/workbook.xml')
 const path=book&&rel('xl/workbook.xml',first(book,'sheet'))||'xl/worksheets/sheet1.xml'
 const sheet=read(path)
 if(!sheet)throw Error('Missing first worksheet.')
 const styles=read('xl/styles.xml'),formats=new Map()
 if(styles)for(const f of nodes(styles,'numFmt'))formats.set(f.getAttribute('numFmtId'),f.getAttribute('formatCode'))
 const xf=styles?nodes(first(styles,'cellXfs')||styles,'xf'):[]
 const data=[],photos=[],ids=new Map(),issues=[]
 let titles
 for(const row of nodes(sheet,'row')){
  const cells=[]
  for(const c of nodes(row,'c')){
   const col=column(c.getAttribute('r')?.match(/^[A-Z]+/)?.[0]||'')
   if(col<0||col>=256)throw Error('Check column references.')
   if(first(c,'f'))throw Error('Use values in place of formulas before importing.')
   const type=c.getAttribute('t'),raw=first(c,'v')?.textContent??''
   let v=type==='s'?strings[+raw]:type==='inlineStr'?text(c):raw
   const fmt=formats.get(xf[+c.getAttribute('s')]?.getAttribute('numFmtId'))
   if(/^0{8,14}$/.test(fmt)&&/^\d+$/.test(v))v=v.padStart(fmt.length,'0')
   cells[col]=v??''
  }
  if(!cells.some(Boolean))continue
  if(!titles){titles=cells.map(x=>x.trim());continue}
  if(data.length>=5000)throw Error('Split the worksheet at 5,000 products.')
  ids.set(Number(row.getAttribute('r'))-1,data.length)
  data.push(Object.fromEntries(titles.flatMap((t,j)=>t?[[t,cells[j]??'']]:[])))
 }
 const drawing=rel(path,first(sheet,'drawing'))
 if(drawing){
  const doc=read(drawing)
  if(!doc)throw Error('Check embedded drawing references.')
  for(const box of [...nodes(doc,'oneCellAnchor'),...nodes(doc,'twoCellAnchor')]){
   const k=ids.get(+first(first(box,'from'),'row').textContent)
   const image=rel(drawing,first(box,'blip'))
   const bytes=assets[image]
   if(k==null||photos[k]||!bytes||!/\.(png|webp|jpe?g)$/i.test(image)){issues.push('Unmatched or additional image. Check row anchors.');continue}
   let s=''
   for(let i=0;i<bytes.length;i+=12288)s+=String.fromCharCode(...bytes.subarray(i,i+12288))
   photos[k]='data:image/'+image.split('.').pop().toLowerCase().replace('jpg','jpeg')+';base64,'+btoa(s)
  }
 }
 return {data,photos,issues,errors:[]}
}
