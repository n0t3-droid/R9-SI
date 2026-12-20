'use strict';
// Run the original scenes in isolated processes. No change to production or historical hashes.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const phase=process.argv[2];
if(!phase){
 for(const mode of ['legacy','current']){
  require('node:child_process').execFileSync(process.execPath,[__filename,mode],{
   env:{...process.env,R9_SKIP:mode==='legacy'?'road_blocks':''},stdio:'inherit'});
 }
 console.log('PASS historical hashes and current stable sky partition');
}else{
 assert(['legacy','current'].includes(phase));
 const V=require('../test/load_shared.js');
 const read=f=>fs.readFileSync(path.join(root,f),'utf8');
 const hook='res.vxOut = partSky(res.vx); res.vxFarOut = partSky(res.vxFar);';
 const src=read('src/shared/mesher.js');
 assert.equal(src.split(hook).length,2);
 const current=V.meshSection;
 vm.runInThisContext(src.replace(hook,''));
 const originalOrder=V.meshSection;
 if(phase==='legacy'){
  require('../test/mesh_same.js');
 }else{
  let jobs=0,mixed=0;
  V.meshSection=job=>{
   const a=structuredClone(originalOrder(job)),b=current(job);jobs++;
   for(const k of ['opaque','cutout','trans','vis'])assert.deepEqual(a[k],b[k]);
   for(const k of ['vx','vxFar']){
    const raw=a[k],out=b[k],outside=[],inside=[];
    assert.equal(raw.length%32,0);
    for(let i=0;i<raw.length;i+=32){
     const lit=[6,14,22,30].some(j=>(raw[i+j]>>>12)>=14);
     (lit?outside:inside).push(i);
    }
    assert.equal(b[k+'Out'],outside.length);
    if(outside.length&&inside.length)mixed++;
    assert.equal(raw.length,out.length);
    let at=0;
    for(const start of outside.concat(inside))
     for(let i=0;i<32;i++)assert.equal(out[at++],raw[start+i]);
   }
   return b;
  };
  // Reuse the historical scene setup without treating a different ordering as corruption.
  const test=read('test/mesh_same.js');
  const end=test.indexOf('const all = jobs(');
  assert(end>0);
  const setup=test.slice(0,test.indexOf('\n',end));
  new Function('require',setup+'\nfor(const look of ["classic","seamless"]){V.setLook(look);V.VX.clearCache();for(const j of all) V.meshSection(j);}')(require('node:module').createRequire(path.join(root,'test/mesh_same.js')));
  assert.equal(jobs,96);assert(mixed>0);
  console.log({jobs,mixed});
 }
}

