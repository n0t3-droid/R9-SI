const path=require('path'),fs=require('fs'),assert=require('assert/strict'),{pathToFileURL}=require('url');
const {chromium}=require(process.env.PLAYWRIGHT_DIR||path.join(require('os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try {
 const p=await b.newPage({viewport:{width:768,height:478},locale:'de-DE'});p.setDefaultTimeout(45000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(pathToFileURL(path.resolve('play/R9-SI-Studio.html')).href+'?assets',{timeout:90000});
 const q=p.locator('#nineShow');await q.locator('#trees').click();
 await p.waitForFunction(()=>window.ninePanel?.snapshot().id==='tree:oak'&&document.querySelector('#nineShow').shadowRoot.querySelector('#list button'));
 const result=await p.evaluate(async()=>{
  const root=document.querySelector('#nineShow').shadowRoot,files=new Map(),output=[];
  const old=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function(){files.set(this.download,fetch(this.href).then(r=>r.arrayBuffer()))};
  try{
   for(const [id,blocks] of Object.entries(nineTreeData())){
    await ninePanel.show(id);
    const names=[...root.querySelectorAll('button[data-format]')];
    if(names.length!==2)throw Error('Missing export controls '+id);
    for(const n of names)n.click();
    for(const ext of ['json','vox']){
     const name='R9-'+id.slice(5)+'-75026.'+ext;
     if(!files.has(name))throw Error(name+' '+root.querySelector('#notice').textContent);
     const bytes=new Uint8Array(await files.get(name));
     const g=await VR.Schem.read(name,bytes,()=>1);
     const mins=[0,1,2].map(i=>Math.min(...blocks.map(b=>b[i])));
     const occupied=g.blocks.filter(v=>v!==VR.Schem.KEEP&&v>0).length;
     if(occupied!==blocks.length)throw Error(name+' occupied '+occupied);
     for(const [x,y,z,block] of blocks){
      const index=((y-mins[1])*g.sz+z-mins[2])*g.sx+x-mins[0],value=g.blocks[index];
      if(!value||value===VR.Schem.KEEP||(ext==='json'&&value!==VR.R.byName[block].defaultState))throw Error(name+' mismatch '+block);
     }
     output.push({name,bytes:Array.from(bytes)});
    }
   }
  }finally{HTMLAnchorElement.prototype.click=old}
  return output;
 });
 assert.equal(result.length,44);assert.deepEqual(errors,[]);
 if(process.argv[2]){
  const dir=path.resolve(process.argv[2]);
  fs.mkdirSync(dir);
  const manifest=[];
  for(const entry of result){
   assert.match(entry.name,/^R9-[a-zA-Z0-9_]+-75026\.(json|vox)$/);
   const payload=Buffer.from(entry.bytes);
   fs.writeFileSync(path.join(dir,entry.name),payload,{flag:'wx'});
   manifest.push(require('node:crypto').createHash('sha256').update(payload).digest('hex')+'  '+entry.name);
  }
  fs.writeFileSync(path.join(dir,'SHA256SUMS.txt'),manifest.join('\n')+'\n');
 }
 await p.evaluate(()=>ninePanel.show('tree:oak'));
 await p.waitForFunction(()=>+document.querySelector('#nineShow').shadowRoot.querySelector('#stage canvas')?.dataset.texturedFaces>0);
 const done=p.waitForEvent('download');await q.locator('[data-format=json]').click();
 const file=await done;assert.equal(file.suggestedFilename(),'R9-oak-75026.json');assert.equal(JSON.parse(fs.readFileSync(await file.path(),'utf8')).r9,'bauteil');
 await p.screenshot({path:'../9show-Werkbank.png'});console.log('PASS 44 exports with import, coordinates, JSON states and download');
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,600));process.exitCode=1});
