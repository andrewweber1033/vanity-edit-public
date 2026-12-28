import fs from 'node:fs'
const read=f=>fs.readFileSync(f,'utf8')
let page=read('index.html')
let assets={...Object.fromEntries(['scanner.js','inventory.js','shelf.js','makeup.js','experience.js','experience.css','newsroom.js','manual.js','storage-ui.js','studio.js','inflate.js'].map(x=>['/'+x,read(x==='inflate.js'?'node_modules/fflate/esm/browser.js':x)])),'/barcode.js':read('node_modules/@zxing/library/umd/index.min.js'),'/csv.js':read('node_modules/papaparse/papaparse.min.js'),'/model.js':read('model.js'),'/app.js':read('app.js'),'/style.css':read('style.css'),'/licenses.txt':['fflate/LICENSE','@zxing/library/LICENSE','@zxing/text-encoding/LICENSE.md','ts-custom-error/LICENSE','papaparse/LICENSE'].map(f=>f+'\n'+read('node_modules/'+f)).join('\n\n')}
fs.mkdirSync('dist/server',{recursive:true})
fs.writeFileSync('dist/server/index.js','const page='+JSON.stringify(page)+',assets='+JSON.stringify(assets)+';\n'+read('model.js').replace(/^export /gm,'')+'\n'+"\nconst archive=(()=>{const module={exports:{}},exports=module.exports;"+read('node_modules/fflate/umd/index.js')+"\nreturn module.exports})();\n"+read('feeds.js')+"\n"+read('catalog.js'))
