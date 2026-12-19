'use strict';
// Publish exactly the bytes tested in a separate process. The HTTP handler
// always reads the in-memory snapshot, never a partially written candidate.
const fs=require('node:fs'),path=require('node:path');
const exec=require('node:util').promisify(require('node:child_process').execFile);
const digest=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
function read(f){
 if(fs.statSync(f).size>4096)throw Error('Datei zu groß');
 return fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'');
}
function atomic(file,text){
 const staging=file+'.'+process.pid+'.tmp';
 fs.writeFileSync(staging,text);
 fs.renameSync(staging,file);
}
function gate(dir,notify){
 const target=path.join(dir,'settings.json'),input=path.join(dir,'candidate.json');
 let current=null,pending=false,seen='',stamp=0;
 const job=(state,detail)=>atomic(path.join(dir,'live','Freigabe.json'),JSON.stringify({name:'Live-Prüfung',state,detail}));
 async function verify(raw){
  const value=JSON.stringify(JSON.parse(raw));
  await exec(process.execPath,[path.join(__dirname,'updates-test.cjs'),'--verify',value],{windowsHide:true,timeout:25000});
  return value;
 }
 async function scan(){
  if(pending)return;
  pending=true;
  try{
   if(!current&&!stamp){
    stamp=1;
    try{current=await verify(read(target));notify(current)}catch{job('blocked','Gespeicherte Einstellungen ungültig. Grundwerte bleiben aktiv.')}
   }
   let raw;
   try{raw=read(input)}catch{
    if(seen!=='missing')job('blocked','Kandidat fehlt oder ist zu groß. Letzte Freigabe bleibt aktiv.');
    seen='missing';return;
   }
   const hash=digest(raw);if(seen===hash)return;
   seen=hash;
   job('active','Licht, Wolken, KI und Lenkung testen');
   const result=await verify(raw);
   if(read(input)!==raw){seen='';return}
   if(result!==current){
    atomic(target,result);
    current=result;notify(result);
   }
   const v=JSON.parse(result);
   job('done','Freigegeben · Licht '+v.light+' · Wolken '+v.clouds+' · KI '+v.ai+' · Lenkung '+v.steering);
  }catch{
   job('blocked','Prüfung fehlgeschlagen. Letzte Freigabe bleibt aktiv. candidate.json prüfen.');
  }finally{pending=false}
 }
 return {scan,get data(){return current}};
}
module.exports=gate;
