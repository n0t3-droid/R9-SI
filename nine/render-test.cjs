const path=require('path'),fs=require('fs'),assert=require('assert/strict'),{pathToFileURL}=require('url');
const {chromium}=require(process.env.PLAYWRIGHT_DIR||path.join(require('os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 try{
 const p=await b.newPage();
 for(const f of ['village.js','viewer.js'])await p.addScriptTag({path:path.join(__dirname,f)});
 const result=await p.evaluate(async manifest=>{
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const checks={};
 let hidden=false;
 Object.defineProperty(document,'hidden',{get:()=>hidden});
 function hide(v){hidden=v;document.dispatchEvent(new Event('visibilitychange'))}
 let count=0,draws=0;
 const proto=CanvasRenderingContext2D.prototype,put=proto.putImageData;
 proto.putImageData=function(...a){draws++;return put.apply(this,a)};
 const raf=window.requestAnimationFrame.bind(window);
 window.requestAnimationFrame=f=>raf(t=>{count++;f(t)});
 for(const quality of ['potato','low','mesh']){
 const c=document.createElement('canvas');c.style.cssText='width:320px;height:180px';document.body.append(c);
 const obj=quality==='mesh'?NineMesh.mount(c,manifest,{quality:'low'}):NineVillage.mount(c,{quality});
 await wait(230);count=draws=0;const start=performance.now();await wait(600);checks[quality]=count;checks[quality+"Draws"]=draws;checks[quality+"Ms"]=performance.now()-start;
 hide(true);count=0;obj.set({time:.15});await wait(180);checks[quality+'Hidden']=count;
 hide(false);count=0;await wait(250);checks[quality+'Resume']=count;
 obj.set({paused:true});await wait(100);count=0;await wait(150);checks[quality+'Paused']=count;
 obj.destroy();count=0;hide(true);hide(false);await wait(130);checks[quality+'Gone']=count;c.remove();
 }
 return checks;
 },require('./art/manifest.json'));
 console.log(result);
 for(const q of ['potato','low','mesh']){
 for(const k of ['Hidden','Paused','Gone'])assert.equal(result[q+k],0);
 assert(result[q+'Resume']>0);
 }
 assert.equal(result.mesh,0);
 for(const [q,n] of [["potato",12],["low",20]])assert(result[q+"Draws"]>0&&result[q+"Draws"]<=Math.ceil(result[q+"Ms"]*n/1000)+1);
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,400));process.exitCode=1});

