'use strict';
// Exercise the real HTTP transport without writing a candidate in the user's project.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'nine-http-')),dir=path.join(tmp,'nine');
 fs.mkdirSync(dir);fs.mkdirSync(path.join(tmp,'src/main'),{recursive:true});
 let child;
 try{
  for(const name of ['server.js','gate.cjs','updates-test.cjs','updates.js','ai.js','physics.js','ai-test.cjs','physics-test.cjs','../src/main/autos.js','../src/main/villages.js'])
    fs.copyFileSync(path.join(__dirname,name),path.join(dir,name));
  const file=path.join(dir,'candidate.json'),v={ai:1.04,light:1.01,steering:1,clouds:.95};
  fs.writeFileSync(file,JSON.stringify(v));
  fs.writeFileSync(path.join(dir,'history.jsonl'),'{"truncated"');
  const net=require('node:net'),probe=net.createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');
  const port=probe.address().port;await new Promise(r=>probe.close(r));
  const url='http://127.0.0.1:'+port;
  child=spawn(process.execPath,['server.js'],{cwd:dir,windowsHide:true,env:{...process.env,NINE_PORT:String(port)}});
  child.stderr.on('data',d=>process.stderr.write(d));
  async function until(fn){
   for(let i=0;i<80;i++){if(child.exitCode!==null)throw Error('server stopped');if(await fn().catch(()=>false))return;await wait(150)}
   throw Error('server timeout');
  }
  const query=async name=>(await fetch(url+name)).json();
  await until(async()=> (await query('/settings.json'))?.ai===v.ai);
  const old=(await query('/status')).versions['/settings.json'];
  fs.writeFileSync(path.join(dir,'settings.json'),JSON.stringify({...v,ai:1.4}));
  fs.writeFileSync(file,JSON.stringify({...v,clouds:-1}));
  await until(async()=> (await query('/status')).jobs.some(j=>j.state==='blocked'));
  assert.deepEqual(await query('/settings.json'),v);
  assert.equal((await query('/status')).versions['/settings.json'],old);
  const next={...v,ai:1.15};fs.writeFileSync(file,JSON.stringify(next));
  await until(async()=> (await query('/settings.json')).ai===next.ai);
  assert.deepEqual(await query('/settings.json'),next);
  assert((await query('/status')).versions['/settings.json']>old);
  console.log('PASS isolated HTTP, failed candidate held, next release published');
 }finally{
  if(child&&child.exitCode===null){const exit=once(child,'exit');child.kill();await exit}
  fs.rmSync(tmp,{recursive:true,force:true});
 }
})().catch(err=>{console.error(err);process.exitCode=1});
