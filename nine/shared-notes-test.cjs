const path=require('path'),fs=require('fs'),assert=require('assert/strict'),{pathToFileURL}=require('url');
const {chromium}=require(process.env.PLAYWRIGHT_DIR||path.join(require('os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const tmp=fs.mkdtempSync(path.join(require('os').tmpdir(),'nine-notes-'));
 try{
  const context=await browser.newContext({locale:'de-DE',offline:true});
  const source=path.resolve('play/R9-SI-Studio.html');
  const copy=path.join(tmp,'R9-SI-Studio.html');
  fs.copyFileSync(source,copy);
  const errors=[];
  async function open(file,id){
   const page=await context.newPage();
   page.on('pageerror',err=>errors.push(err.message));
   await page.goto(pathToFileURL(file).href+'?assets&id='+encodeURIComponent(id));
   const control=name=>page.locator('#nineShow').locator('#'+name);
   await control('mark').waitFor();
   return {page,control};
  }
  const first=await open(source,'tree:oak'),second=await open(copy,'tree:palm');
  async function edit(win,value){
   await win.control('mark').click();
   await win.control('memo').fill(value);
  }
  async function save(win){
   await win.control('saveNote').click();
   await win.control('review').waitFor({state:'hidden'});
  }
  const read=async win=>new Map(await win.page.evaluate(()=>JSON.parse(localStorage.getItem('nine.review.v1')||'[]')));
  await Promise.all([edit(first,'Eiche'),edit(second,'Palme')]);
  await Promise.all([save(first),save(second)]);
  const stored=await read(first);
  assert.equal(stored.get('tree:oak'),'Eiche');assert.equal(stored.get('tree:palm'),'Palme');
  await second.page.evaluate(()=>ninePanel.show('tree:oak'));
  await Promise.all([edit(first,'Rinde'),edit(second,'Blätter')]);
  await save(first);
  await second.control('saveNote').click();
  await second.control('conflict').waitFor({timeout:5000});
  assert.equal(await second.control('memo').inputValue(),'Blätter');
  assert.equal((await read(second)).get('tree:oak'),'Rinde');
  await second.control('keepDraft').click();
  await second.control('review').waitFor({state:'hidden'});
  assert.equal((await read(first)).get('tree:oak'),'Blätter');
  assert.equal((await read(first)).get('tree:palm'),'Palme');
  assert.deepEqual(errors,[]);
  console.log('PASS concurrent offline notes and conflicts across two build paths');
 }finally{
  await browser.close();
  fs.rmSync(tmp,{recursive:true,force:true});
 }
})().catch(err=>{console.error(err);process.exitCode=1});
