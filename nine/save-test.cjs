const path=require('path'),fs=require('fs'),assert=require('assert/strict'),{pathToFileURL}=require('url');
const {chromium}=require(process.env.PLAYWRIGHT_DIR||path.join(require('os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']});
 try{
 const context=await b.newContext({viewport:{width:960,height:620}});
 const p=await context.newPage();p.setDefaultTimeout(160000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message.slice(0,160)));
 const boot=async()=>{
 await p.goto('http://127.0.0.1:9349/index.html');
 await p.waitForFunction(()=>window.NineUpdates&&VR.game?.bootReady!=null);
 await p.evaluate(async()=>{const g=VR.game;await g.bootReady;g.applyPreset('potato');Object.assign(g.settings,{scale:.6,renderDist:4,master:0});g.applySettings('*');if(!g.store.ok)throw Error('IndexedDB unavailable')});
 };
 const ready=()=>p.waitForFunction(()=>VR.game.state==='play',{},{polling:200});
 await boot();console.log('boot');
 await p.evaluate(async()=>{const g=VR.game;if((await g.store.listWorlds()).length)throw Error('profile not empty');
 await g.createWorld({name:'Rollback QA',mode:'survival',difficulty:'peaceful',type:'default',seed:'912',cheats:false,kit:true})});
 await ready();console.log('play');
 const saved=await p.evaluate(async()=>{
 const g=VR.game,w=g.world,[x,y,z]=Array.from(g.player.pos,Math.floor),state=VR.R.S('stone'),wall=[];
 const ai=NineAI.value,steering=NinePhysics.value;
 if(!NineUpdates.apply({light:NineUpdates.light,clouds:NineUpdates.clouds,ai:ai===1.23?1.24:1.23,steering})||NineAI.value===ai)throw Error('tuning');
 for(let i=0;i<6;i++){
 const pos=[x+(i%3)-1,y+3+Math.floor(i/3),z+2];
 if(w.getBlock(...pos)===state||!w.isLoaded(pos[0],pos[2]))throw Error('unusable site');
 w.setBlock(...pos,state,VR.SB_EDIT);if(w.getBlock(...pos)!==state)throw Error('building');wall.push(pos);
 }
 const inv=g.player.inv,prev=inv.slots.filter(s=>s?.id==='stone').reduce((n,s)=>n+s.n,0);inv.add('stone',7);
 window.dispatchEvent(new ErrorEvent('error',{filename:location.origin+'/ai.js',message:'QA synthetic failure'}));
 if(NineAI.value!==ai||NinePhysics.value!==steering)throw Error('rollback');
 await g.saveMeta();await w.saveAll();return {id:g.meta.id,wall,state,inventory:prev+7,ai};
 });
 console.log('saved',saved);
 await p.goto('about:blank');await boot();
 await p.evaluate(async id=>{const g=VR.game;if(g.store.mem.worlds.has(id))throw Error('dirty memory');
 const m=(await g.store.listWorlds()).find(x=>x.id===id);if(!m)throw Error('world missing');await g.loadWorld(m)},saved.id);
 await ready();
 const result=await p.evaluate(({wall,state})=>{const g=VR.game;return {wall:wall.filter(pos=>g.world.getBlock(...pos)===state).length,inventory:g.player.inv.slots.filter(s=>s?.id==='stone').reduce((n,s)=>n+s.n,0)}},saved);
 console.log('reloaded',result);assert.deepEqual(result,{wall:6,inventory:saved.inventory});assert.deepEqual(errors,[]);console.log('PASS');
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,550));process.exitCode=1});
