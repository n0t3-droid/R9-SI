'use strict';
const fs=require('fs'),path=require('path'),http=require('http'),vm=require('vm');
const root=__dirname, file=p=>path.join(root,p), port=Number(process.env.NINE_PORT||9349);
const clients=new Set(), jobs=new Map(), versions={}, log=file('history.jsonl');
fs.mkdirSync(file('live'),{recursive:true});
let history=fs.existsSync(log)?fs.readFileSync(log,'utf8').trim().split('\n').filter(Boolean).flatMap(s=>{try{return [JSON.parse(s)]}catch{return []}}).slice(-160):[];
function snapshot(){return JSON.stringify({jobs:[...jobs.values()].sort((a,b)=>b.at-a.at),history:history.slice(-48),versions,now:Date.now()})}
function read(p){return fs.readFileSync(file(p),'utf8').replace(/^\uFEFF/,'')}
const routes={'/physics.js':'physics.js','/ai.js':'ai.js','/updates.js':'updates.js','/':'../dist/index.html','/index.html':'../dist/index.html','/studio.html':'../dist/studio.html','/live.js':'live.js','/panel.js':'panel.js','/village.js':'village.js','/catalog.json':'catalog.json','/brain.json':'brain/index.json','/story.png':'lab/story/latest.png','/preview.jpg':'art/preview.jpg','/scene.json':'scene.json','/viewer.js':'viewer.js','/manifest.json':'art/manifest.json'};
const gate=require('./gate.cjs')(root,()=>{
 versions['/settings.json']=Date.now();
 for(const res of clients)res.write('data: '+snapshot()+'\n\n');
});
function scan(){
 gate.scan().catch(e=>console.warn(e.message));
 let update=false;
 for(const f of fs.readdirSync(file('live')).filter(s=>/^[\w-]+\.json$/.test(s)))try{
 const at=Math.round(fs.statSync(file('live/'+f)).mtimeMs),id=f.slice(0,-5);
 if(jobs.get(id)?.at===at)continue;
 const {name,state,detail}=JSON.parse(read('live/'+f));if(!name||!detail)continue;
 const job={id,name:String(name).slice(0,40),state,detail:String(detail).slice(0,300),at};jobs.set(id,job);
 if(!history.some(h=>h.id===id&&h.at===at)){history.push(job);fs.appendFileSync(log,JSON.stringify(job)+'\n');history=history.slice(-160)}update=true;
 }catch{}
 for(const [url,f] of Object.entries(routes))try{
 const v=fs.statSync(file(f)).mtimeMs;if(versions[url]===v)continue;
 if(f.endsWith('.js'))new vm.Script(read(f));
 if(f.endsWith('.json'))JSON.parse(read(f));
 versions[url]=v;update=true;
 }catch{}
 if(update)for(const res of clients)res.write('data: '+snapshot()+'\n\n');
}
scan();setInterval(scan,800);setInterval(()=>{for(const r of clients)r.write(': ping\n\n')},12000);
http.createServer((req,res)=>{
 if(req.headers.host!=='127.0.0.1:'+port||req.method!=='GET'||(req.headers.origin&&req.headers.origin!=='http://127.0.0.1:'+port)){res.writeHead(403);return res.end()}
 const u=req.url.split('?')[0];res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cross-Origin-Resource-Policy','same-origin');
 if(u==='/events'){res.writeHead(200,{'Content-Type':'text/event-stream'});clients.add(res);res.write('retry: 1000\ndata: '+snapshot()+'\n\n');req.on('close',()=>clients.delete(res));return}
 if(u==='/settings.json'){
  res.setHeader('Content-Type','application/json');
  if(!gate.data){res.writeHead(503);return res.end('null')}
  return res.end(gate.data);
 }
 if(u==='/status'){res.setHeader('Content-Type','application/json');return res.end(snapshot())}
 if(u==='/watch'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end('<!doctype html><meta charset=utf-8><title>9show • Live</title><body style="margin:0;background:#08121b"><script src="/live.js"></script>')}
 const f=Object.hasOwn(routes,u)&&routes[u];if(!f||!fs.existsSync(file(f))){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',({'.html':'text/html;charset=utf-8','.js':'application/javascript;charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.json':'application/json;charset=utf-8'})[path.extname(f)]);
 if(f.endsWith('.html'))return res.end(read(f).replace(/<!--nine-start-->[\s\S]*?<!--nine-end-->/,'').replace('</body></html>','<script src="/live.js"></script></body></html>'));
 fs.createReadStream(file(f)).pipe(res)
}).listen(port,'127.0.0.1',()=>console.log('9show http://127.0.0.1:'+port));


