const path=require('path'),fs=require('fs'),assert=require('assert/strict'),{pathToFileURL}=require('url');
const {chromium}=require(process.env.PLAYWRIGHT_DIR||path.join(require('os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{let b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--mute-audio']});
try{for(let url of ['play/R9-SI-Studio.html','play/R9-SI.html','http://127.0.0.1:9349/studio.html']){
let pg=await b.newPage({viewport:{width:980,height:660},locale:'de-DE'});pg.setDefaultTimeout(90000);let err=[];pg.on('pageerror',e=>err.push(e.message));
let live=url.startsWith('http');await pg.goto((live?url:pathToFileURL(path.resolve(url)).href)+'?assets',{timeout:120000});
await pg.waitForFunction(()=>window.ninePanel&&document.querySelector('#nineShow').shadowRoot.querySelector('#count').textContent.includes('6151'));
const view=async id=>pg.evaluate(async id=>{await ninePanel.show(id);await new Promise(r=>setTimeout(r,360));let q=document.querySelector('#nineShow').shadowRoot;return [q.querySelector('#tag').textContent,q.querySelector('canvas')?.width,q.querySelector('#meta').textContent.slice(0,60)]},id);
for(let id of ['demo','blend','b:1','m:vm_sofa_charcoal','tree:oak']){let v=await view(id);console.log(url,id,v);assert(v[1],id)}
await pg.locator('#nineShow').locator('#q').fill('tree:oak');assert.equal(await pg.locator('#nineShow').locator('#list button').count(),1);
if(live){let n=path.join(__dirname,'live/Integration.json'),t='Live-Test '+Date.now();fs.writeFileSync(n,JSON.stringify({name:'Integration',detail:t,state:'active'}));await pg.waitForFunction(t=>nineLive.data.jobs.some(j=>j.detail===t),t);assert.equal(await pg.locator('#nineShow').locator('#q').inputValue(),'tree:oak');fs.writeFileSync(n,JSON.stringify({name:'Integration',detail:'Live-Update ohne Neustart und Offline-Vorschauen geprüft',state:'done'}))}
console.log('page errors',err);assert(!err.length);await pg.close()}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})

