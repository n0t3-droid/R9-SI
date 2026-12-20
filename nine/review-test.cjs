const path=require('path'),fs=require('fs'),assert=require('assert/strict'),{pathToFileURL}=require('url');
const {chromium}=require(process.env.PLAYWRIGHT_DIR||path.join(require('os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try {
 const p=await b.newPage({viewport:{width:768,height:478},locale:'de-DE'});
 p.setDefaultTimeout(45000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const q=p.locator('#nineShow'),at=id=>q.locator('#'+id);
 await p.goto('http://127.0.0.1:9349/studio.html?assets');
 await at('trees').click();await at('mark').click();
 const memo='Rinde aus der Nähe prüfen. Schatten am Stamm vergleichen.';
 await at('memo').fill(memo);await at('saveNote').click();
 await p.reload();await at('queue').click();
 await p.waitForFunction(()=>window.ninePanel?.snapshot().id==='tree:oak');
 assert.equal(await at('tag').innerText(),'Eiche');
 const done=p.waitForEvent('download');await at('export').click();
 const data=JSON.parse(fs.readFileSync(await (await done).path(),'utf8'));
 assert.equal(data.items[0].note,memo);assert.equal(data.items[0].id,'tree:oak');
 const put=items=>at('upload').setInputFiles({name:'review.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...data,items}))});
 await put([{id:'tree:palm',note:'test'},{id:'invalid',note:'X'}]);
 await at('notice').getByText(/abgelehnt/).waitFor();
 assert.equal(await q.locator('#list button').count(),1);
 await put([{id:'tree:palm',note:'Früchte'},{id:'tree:oak',note:'test'}]);
 await at('notice').getByText(/1 neu/).waitFor();
 assert.equal(await q.locator('#list button').count(),2);
 await at('mark').click();assert.equal(await at('memo').inputValue(),memo);
 await p.waitForTimeout(500);await p.screenshot({path:'../9show-Arbeitsliste.png'});
 await at('dismiss').click();await at('queue').click();await at('q').fill('Eiche');
 assert(await q.locator('#list button[data-id="tree:oak"]').count());
 await p.evaluate(()=>{window.nineLive.load('/panel.js')});
 await p.waitForTimeout(1000);assert.equal(await at('q').inputValue(),'Eiche');
 assert.deepEqual(errors,[]);console.log('PASS notes, download, atomic import, duplicates, live search');
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,480));process.exitCode=1})
