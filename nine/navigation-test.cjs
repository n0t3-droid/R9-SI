const path=require('path'),fs=require('fs'),assert=require('assert/strict'),{pathToFileURL}=require('url');
const {chromium}=require(process.env.PLAYWRIGHT_DIR||path.join(require('os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']});
 try{
 const root=path.resolve(process.argv[2]||path.join(__dirname,'../play'));
 const url=f=>pathToFileURL(path.join(root,f)).href+'?mp=off';
 const game='R9-SI.html',studio='R9-SI-Studio.html';
 for(const [from,tile,to,hash] of [[game,'bauen',studio,'#bauen'],[game,'erschaffen',studio,'#erschaffen/photo'],[studio,'play',game,'']]){
 const ctx=await browser.newContext({viewport:{width:1280,height:800},offline:true});
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(150000);
 p.on('pageerror',e=>errors.push(e.message.slice(0,200)));
 p.on('requestfailed',r=>{if(r.isNavigationRequest())console.log('failed',r.url())});
 try {
 await p.goto(url(from));if(from===game)await p.evaluate(async()=>await VR.game.bootReady);
 const selector=(from===game?'#title':'#tiles')+' [data-tile="'+tile+'"]';
 console.log('starting',tile);
 await p.locator(selector).click({timeout:120000});
 if(tile==='erschaffen'){
 await p.locator('#wizard.on [data-tile="mehr"]').click();
 await p.locator('#wizard.on [data-tile="foto"]').click();
 }
 await p.waitForURL(u=>u.href.split('#')[0]===url(to),{timeout:120000});
 await p.waitForFunction(isGame=>!!(isGame?window.VR?.game:window.VR?.StudioStart),to===game);
 console.log(tile,p.url());assert.equal(new URL(p.url()).hash,hash);assert.deepEqual(errors,[]);
 }catch(e){console.error(tile,p.url(),errors,await p.locator('body').innerText({timeout:3000}).then(s=>s.slice(0,300)).catch(()=>''));throw e}
 finally{await ctx.close()}
 }
 console.log('PASS 3 navigation paths');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,900));process.exitCode=1});


