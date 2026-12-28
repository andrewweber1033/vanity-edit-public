import app from './dist/server/index.js'
const targets={Oden:'/indie?brand=0',Fantasy:'/indie?brand=1',BBB:'/indie?brand=2',ColourPop:'/indie?brand=3',Jen:'/videos?channel=UCR96_hHJu3HE6vmu39_bRAw',FDA:'/recalls',Artificer:'/product?url=https://fantasycosmetica.com/products/artificer-palette',Ulta:'/product?url=https://www.ulta.com/p/lash-sensational-sky-high-mascara-pimprod2020260',Sephora:'/product?url=https://www.sephora.com/product/rare-beauty-by-selena-gomez-soft-pinch-liquid-blush-P97989778?skuId=3000262',OBF:'/code?n=3600530733859',daily:'/news?days=1',weekly:'/news?days=7',Allie:'/videos?channel=UCYkKaWBTn4ArCq5EMW61p-g',Lisa:'/videos?channel=UCFghPtzFcmyDiID1ASMA4Dg',Nikkie:'/videos?channel=UCzTKskwIc_-a0cGvCXA848Q'}
await Promise.all(Object.entries(targets).map(async([k,path])=>{
 try{const x=await(await app.fetch(new Request('http://localhost'+path))).json()
 if(x.rows){console.log(k,x.latest,x.rows.length);return}if(!x.name&&!x.length)process.exitCode=1
 console.log(k,Array.isArray(x)?x.length+' entries':{name:x.name,brand:x.brand,price:x.price,size:x.size,ingredientChars:x.ingredients?.length,error:x.error})
 }catch{console.log(k,'unavailable');process.exitCode=1}
}))
