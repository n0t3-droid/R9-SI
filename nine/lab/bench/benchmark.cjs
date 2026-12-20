'use strict';
// node benchmark.cjs path/to/R9-SI.html [label]
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const label = process.argv[3] || new Date().toISOString().replace(/[:.]/g,'-');
if (!/^[\w-]+$/.test(label)) throw Error('Name nur mit Buchstaben, Ziffern, _ oder -.');
const json = path.join(__dirname,label+'.json');
const status = path.resolve(__dirname,'../../live/Benchmark.json');
const save = (file,value) => fs.writeFileSync(file, JSON.stringify(value,null,2)+'\n');
const progress = (detail,state='active') => {
  if(fs.existsSync(path.dirname(status))) save(status,{name:'Benchmark',state,detail});
  console.log(new Date().toISOString(),detail);
};
const config = {
  viewport:{width:1280,height:720}, seed:75026, start:[0.5,98,4.5],
  yaw:0, pitch:-0.42, distance:48, warmupMs:4000, durationMs:6000,
  order:['potato','low','low','potato','potato','low']
};
const round = v=>Math.round(v*100)/100;
function pct(a,p){
  if(!a.length) throw Error('Leere Messreihe');
  return round([...a].sort((a,b)=>a-b)[Math.ceil(a.length*p)-1]);
}
async function main(){
  const file=path.resolve(process.argv[2] || process.env.R9_GAME || path.join(__dirname,'../../../play/R9-SI.html'));
  if(fs.existsSync(json))throw Error('Datei existiert, bitte anderen Namen wählen: '+label);
  let pw;
  try { pw=require.resolve('playwright/package.json'); }
  catch { pw=require.resolve(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json')); }
  const { chromium }=require(path.dirname(pw));
  const data={started:new Date().toISOString(),game:path.basename(file),sha256:crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),
    config, platform:os.platform()+' '+os.release(),cpu:os.cpus()[0].model,logicalCores:os.cpus().length,
    node:process.version, playwright:require(pw).version, errors:[], runs:[]};
  progress('Chrome startet mit isoliertem Profil und 1280 × 720 Pixeln.');
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--mute-audio']});
  try {
    data.chrome=browser.version();
    const ctx=await browser.newContext({viewport:config.viewport,screen:config.viewport,deviceScaleFactor:1,offline:true,locale:'de-DE'});
    const page=await ctx.newPage();
    // A renderer stalled on a graphics transition can also block in-page timers.
    async function evaluate(fn,arg){
      let watchdog;
      try{
        return await Promise.race([
          page.evaluate(fn,arg),
          new Promise((_,reject)=>{watchdog=setTimeout(()=>reject(Error('Renderer antwortet seit 180 s nicht')),180000);})
        ]);
      }finally{clearTimeout(watchdog);}
    }
    const error=m=>{if(data.errors.length<10)data.errors.push(m.replace(/file:\/\/\/.*?\.html/gi,'game.html').slice(0,200));};
    page.on('pageerror',e=>error(e.message));
    page.on('console',m=>{if(m.type()==='error')error(m.text());});
    await page.goto(pathToFileURL(file).href+'?mp=off',{timeout:90000});
    if(!await evaluate(()=>!!window.VR?.game?.renderer?.gl))throw Error('WebGL 2 fehlt');
    await evaluate(async seed=>{
      const g=VR.game;
      await g.bootReady;
      g.applyPreset('potato');
      Object.assign(g.settings,{scale:1,dynRes:false});
      g.applySettings('*');
      await g.createWorld({name:'R9 Benchmark',mode:'creative',type:'default',seed:String(seed),difficulty:'peaceful',cheats:true,kit:false});
    },config.seed);
    await page.waitForFunction(()=>VR.game.state==='play',null,{timeout:120000});
    Object.assign(data,await evaluate(()=>{
      const g=VR.game, gl=g.renderer.gl;
      if(!g.player.creative)throw Error('Kreativwelt fehlt');
      return {gpu:VR.GL.rendererName,webgl:gl.getParameter(gl.VERSION),vgen:g.meta.vgen,seed:g.meta.seed,spawn:[...g.player.pos]};
    }));
    console.log(data.gpu,data.webgl,'spawn',data.spawn);
    const counts={potato:0,low:0};
    for (const preset of config.order){
      const run=++counts[preset];
      progress(preset+' · Durchgang '+run+'/3 · Position einrichten und aufwärmen');
      await evaluate(({preset,c})=>{
        const g=VR.game,p=g.player;
        g.applyPreset(preset);
        Object.assign(g.settings,{scale:1,dynRes:false});
        g.applySettings('*');
        g.ui.show(null);
        g.input.captured=true;
        g.env.setTime(1000);
        Object.assign(p,{pos:[...c.start],flying:true,yaw:c.yaw,pitch:c.pitch,vel:[0,0,0]});
      },{preset,c:config});
      await page.waitForTimeout(config.warmupMs);
      for (const moving of [false,true]){
        progress(preset+' · Durchgang '+run+'/3 · '+(moving?'48 Blöcke Kameraflug':'Standbild in laufender Welt'));
        const result=await evaluate(({moving,c,preset})=>new Promise((resolve,reject)=>{
          const g=VR.game, r=g.renderer, p=g.player, gl=r.gl;
          const frames=[], fps=[], wall=[], start=[...p.pos];
          let t0, prev, wall0, prevWall, firstFrame, lastFPS;
          const timeout=setTimeout(()=>reject(Error('Messung ohne Bildfortschritt')),45000);
          function frame(now){
            const current=performance.now();
            if(g.state!=='play'||g.ui.screen||g.glLost||gl.isContextLost()||document.hidden||g.settings.preset!==preset||g.settings.dynRes||
               r.w!==1280||r.h!==720||gl.drawingBufferWidth!==1280||gl.drawingBufferHeight!==720){
              reject(Error('Unerwarteter Zustand '+[g.state,g.ui.screen,r.w,r.h,gl.drawingBufferWidth,gl.drawingBufferHeight,g.settings.preset,g.settings.dynRes]));
              return;
            }
            if(t0===undefined){t0=now;wall0=current;firstFrame=g.frame;}
            else {
              frames.push(Math.round((now-prev)*1000)/1000);
              wall.push(Math.round((current-prevWall)*1000)/1000);
              if(lastFPS!==g.fps && g.fps>0)fps.push([Math.round(now-t0),Math.round(g.fps*100)/100]);
            }
            lastFPS=g.fps;
            const elapsed=now-t0;
            if(elapsed>=c.durationMs){
              clearTimeout(timeout);
              resolve({frames,wall,fps,start,end:[...p.pos],gameFrames:g.frame-firstFrame,wallMs:current-wall0,renderDistance:g.settings.renderDist,
                internal:[r.w,r.h],buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight]});
              return;
            }
            if(moving)p.pos[2]=c.start[2]-c.distance*(elapsed/c.durationMs);
            prev=now;prevWall=current;
            requestAnimationFrame(frame);
          }
          requestAnimationFrame(frame);
        }),{moving,c:config,preset});
        const {frames,wall,fps,start,end}=result;
        const summary={preset,run,moving,gameFps:pct(fps.map(p=>p[1]),.5),
          p50:pct(frames,.5),p95:pct(frames,.95),wallP95:pct(wall,.95),n:frames.length,
          gameHz:round(result.gameFrames*1000/result.wallMs),distance:round(Math.hypot(...end.map((v,i)=>v-start[i])))};
        console.log(summary);
        if(summary.distance<(moving?44:0)||summary.distance>(moving?49:0.1)||result.gameFrames<10)throw Error('Strecke oder Bildzahl unplausibel');
        data.runs.push({...summary,...result});
        save(json,data);
      }
    }
    data.finished=new Date().toISOString();
    save(json,data);
    require('./report.cjs')(json);
    progress('12 Messreihen bei 720p abgeschlossen. Bericht und Rohwerte liegen vor.','done');
  } finally {await browser.close();}
}
main().catch(e=>{console.error(e);progress('Messung unterbrochen: '+e.message.slice(0,110),'blocked');process.exitCode=1;});
