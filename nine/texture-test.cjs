const path=require('path'),fs=require('fs'),assert=require('assert/strict'),{pathToFileURL}=require('url');
const {chromium}=require(process.env.PLAYWRIGHT_DIR||path.join(require('os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try {
 for(const name of ['R9-SI-Studio','R9-SI']){
 const p=await b.newPage({viewport:{width:840,height:600},locale:'de-DE'});
 p.on('pageerror',e=>console.log(e.message.slice(0,200)));
 const url=pathToFileURL(path.resolve('play/'+name+'.html')).href;
 await p.goto(url+'?assets',{timeout:120000});
 const canvas=p.locator('#nineShow').locator('#stage canvas');
 await p.locator('#nineShow').locator('#trees').click({timeout:30000});
 await p.waitForFunction(()=>+document.querySelector('#nineShow').shadowRoot.querySelector('#stage canvas')?.dataset.texturedFaces>0,null,{timeout:85000});
 console.log(name,await canvas.getAttribute('data-textured-faces'));
 await canvas.screenshot({path:'../Texturen-'+name+'.png'});
 await p.locator('#nineShow').locator('#stage button').click();
 await p.waitForTimeout(500);
 assert(Number(await canvas.getAttribute('data-textured-faces'))>0);
 await p.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,400));process.exitCode=1});
