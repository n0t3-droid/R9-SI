const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const gate=require('./gate.cjs');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'9show-gate-'));
 try{
 const source=path.join(dir,'candidate.json'),target=path.join(dir,'settings.json');
 fs.mkdirSync(path.join(dir,'live'));
 const data=JSON.parse(fs.readFileSync(path.join(__dirname,'candidate.json'),'utf8'));
 const list=[],g=gate(dir,x=>list.push(x));
 fs.writeFileSync(source,JSON.stringify(data));await g.scan();assert.equal(list.length,1);
 for(const bad of ['{','X'.repeat(4500),JSON.stringify({...data,steering:1.9}),JSON.stringify({...data,ai:'1'}),'{}']){
  fs.writeFileSync(source,bad);await g.scan();assert.equal(list.length,1);
  assert.equal(g.data,fs.readFileSync(target,'utf8'));
 }
 fs.writeFileSync(source,JSON.stringify({...data,light:.93}));
 const testing=g.scan();
 fs.writeFileSync(source,JSON.stringify({...data,light:.92}));
 await testing;assert.equal(list.length,1);await g.scan();assert.equal(list.length,2);
 assert.equal(JSON.parse(g.data).light,.92);
 fs.writeFileSync(source,'bad');const restart=gate(dir,()=>{});await restart.scan();assert.equal(restart.data,g.data);
 console.log('PASS candidate rejection, supersession, last good restart');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
