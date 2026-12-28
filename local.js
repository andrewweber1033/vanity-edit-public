import http from 'node:http'
import app from './dist/server/index.js'
const port=Number(process.argv.includes('--port')?process.argv[process.argv.indexOf('--port')+1]:process.env.PORT||5173)
http.createServer(async(req,res)=>{
 try {
 if(!['127.0.0.1','localhost'].some(h=>req.headers.host===h+':'+port)){res.writeHead(403);return res.end()}
 if(req.headers['sec-fetch-site']==='cross-site'&&req.url!=='/'){res.writeHead(403);return res.end()}
 if(!req.url.startsWith('/')||req.url.startsWith('//')){res.writeHead(400);return res.end()}
 if(req.method==='GET'&&req.url==='/favicon.ico'){res.writeHead(204);return res.end()}
 if(req.method==='GET'&&req.url==='/api/session'){res.writeHead(204,{'X-VE-Local':'demo'});return res.end()}
 if(req.method!=='GET'){res.writeHead(405);return res.end()}
 const r=await app.fetch(new Request('http://localhost'+req.url))
 res.writeHead(r.status,Object.fromEntries(r.headers))
 res.end(Buffer.from(await r.arrayBuffer()))
 }catch{res.writeHead(500);res.end('Request failed')}
}).listen(port,'127.0.0.1',()=>console.log('Vanity Edit at http://127.0.0.1:'+port))
