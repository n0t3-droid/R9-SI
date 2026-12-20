const path=require('path'),fs=require('fs'),assert=require('assert/strict'),{pathToFileURL}=require('url');
const {chromium}=require(process.env.PLAYWRIGHT_DIR||path.join(require('os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 try{
 const p=await b.newPage({viewport:{width:980,height:660},locale:'de-DE'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(pathToFileURL(path.resolve('play/R9-SI-Studio.html')).href+'?assets',{timeout:90000});
 const q=p.locator('#nineShow');await q.locator('#trees').click();await q.locator('#island').click();
 const canvas=q.locator('[data-island]');await canvas.waitFor({timeout:15000});
 await p.waitForTimeout(500);await p.screenshot({path:'../9show-Insel.png'});
 const before=await canvas.screenshot();const box=await canvas.boundingBox();
 await p.mouse.move(box.x+80,box.y+60);await p.mouse.down();await p.mouse.move(box.x+190,box.y+80,{steps:5});await p.mouse.up();await p.waitForTimeout(300);
 assert(!before.equals(await canvas.screenshot()));
 await q.locator('#island').click();assert.equal(await canvas.count(),0);
 assert.equal(await q.locator('[data-format]').count(),2);assert.deepEqual(errors,[]);
 console.log('PASS island orbit, return, export controls');
 }finally{await b.close()}
})().catch(err=>{console.error(err.message.slice(0,480));process.exitCode=1});
