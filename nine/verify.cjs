'use strict';
// Sequential on purpose: avoid racing GPU contexts or competing for RAM.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.dirname(__dirname);
const checks={
 core:['trees.cjs','catalog-test.js','brain/test.js','cli-test.js','review-cli-test.cjs','pipeline/test.js','physics-test.cjs','ai-test.cjs','updates-test.cjs','gate-test.cjs','http-test.cjs','mesh-test.cjs'],
 browser:['render-test.cjs','review-test.cjs','shared-notes-test.cjs','search-test.cjs','link-test.cjs','check.cjs','texture-test.cjs','tree-test.cjs','export-test.cjs','island-test.cjs','live-test.cjs','save-test.cjs','navigation-test.cjs'],
 baseline:['id_snapshot','lang','gen_same','mesh_same','light_same','roads','wohnen'].map(n=>'../test/'+n+'.js')
};
const which=process.argv[2]||'core';
if(!Object.hasOwn(checks,which))throw Error('node nine/verify.cjs core|browser|baseline');
const jobs=checks[which],results=[];
const live=path.join(__dirname,'live');fs.mkdirSync(live,{recursive:true});
const status=(state,detail)=>fs.writeFileSync(path.join(live,'Pruefung.json'),JSON.stringify({name:'QA · '+which,state,detail}));
for(const file of jobs){
 const start=Date.now();status('active',(results.length+1)+' / '+jobs.length+' · '+file);
 const result=spawnSync(process.execPath,[path.resolve(__dirname,file)],{cwd:root,windowsHide:true,timeout:480000,maxBuffer:16000000,encoding:'utf8'});
 const ok=result.status===0;
 results.push({file,ok,ms:Date.now()-start});
 console.log(ok?'PASS':'FAIL',file,results.at(-1).ms+'ms');
 if(!ok) console.error(String(result.error||result.stderr||result.stdout).slice(-1800));
}
const bad=results.filter(r=>!r.ok).map(r=>r.file);
const msg=(jobs.length-bad.length)+' / '+jobs.length+' bestanden'+(bad.length?' · '+bad.join(', '):'');
console.log(msg);
status(bad.length?'blocked':'done',msg);
if(bad.length)process.exitCode=1;


