const path=require('path'),fs=require('fs'),assert=require('assert/strict'),{pathToFileURL}=require('url');
const {chromium}=require(process.env.PLAYWRIGHT_DIR||path.join(require('os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 for(const url of ['http://127.0.0.1:9349/studio.html',pathToFileURL(path.resolve('play/R9-SI-Studio.html')).href,pathToFileURL(path.resolve('play/R9-SI.html')).href]){
 const p=await b.newPage({viewport:{width:768,height:478},locale:'de-DE'});
 p.on('pageerror',e=>console.log(e.message.slice(0,120)));
 await p.goto(url+'?assets',{timeout:90000});
 const q=p.locator('#nineShow');await q.locator('#trees').click({timeout:20000});
 await p.waitForFunction(()=>document.querySelector('#nineShow').shadowRoot.querySelector('#count').textContent.startsWith('22 /'),null,{timeout:10000});
 const canvas=q.locator('#stage canvas');
 await canvas.waitFor();await p.waitForTimeout(350);
 await p.screenshot({path:'../9show-Eiche.png'});
 const hash=()=>canvas.evaluate(c=>c.toDataURL());
 const a=await hash();await canvas.press('ArrowRight');await p.waitForTimeout(200);assert.notEqual(a===await hash(),true);
 await q.locator('#stage button').click();await p.waitForTimeout(200);assert.equal(await q.locator('#stage button').innerText(),'Krone zeigen');
 const results=await p.evaluate(async()=>{
 const r=document.querySelector('#nineShow').shadowRoot,images=[];
 for(const button of r.querySelectorAll('#list button')){
 await ninePanel.show(button.dataset.id);await new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(res)));
 const c=r.querySelector('#stage canvas');images.push(c.toDataURL().length);
 }
 return images});
 assert.equal(results.length,22);assert(Math.min(...results)>2000);console.log('PASS',url,results.length);await p.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,400));process.exitCode=1});
