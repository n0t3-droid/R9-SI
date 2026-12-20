const path=require('path'),fs=require('fs'),assert=require('assert/strict'),{pathToFileURL}=require('url');
const {chromium}=require(process.env.PLAYWRIGHT_DIR||path.join(require('os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
 try{
 const p=await b.newPage({viewport:{width:1150,height:720},locale:'de-DE'});
 p.on('pageerror',e=>console.log(e.message.slice(0,160)));
 await p.goto('http://127.0.0.1:9349/index.html',{timeout:90000});
 await p.waitForFunction(()=>window.NineUpdates?.light===1.04,null,{timeout:60000});
 console.log(await p.evaluate(()=>[NineAI.value,NinePhysics.value,NineUpdates.clouds]));
 assert.deepEqual(await p.evaluate(()=>[NineAI.value,NinePhysics.value,NineUpdates.clouds]),[.95,1.05,1.1]);
 assert(await p.evaluate(()=>NineUpdates.rollback('ai')&&NineAI.value===1&&NinePhysics.value===1.05));
 await p.keyboard.press('F9');
 await p.waitForFunction(()=>window.ninePanel);
 await p.evaluate(()=>ninePanel.show('demo'));
 await p.waitForTimeout(1400);
 await p.screenshot({path:'../9show-Vorschau.png'});
 console.log('PASS browser');
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,200));process.exitCode=1});
