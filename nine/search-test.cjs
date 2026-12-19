const path=require('path'),fs=require('fs'),assert=require('assert/strict'),{pathToFileURL}=require('url');
const {chromium}=require(process.env.PLAYWRIGHT_DIR||path.join(require('os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
 const p=await browser.newPage({locale:'de-DE'});
 await p.goto(pathToFileURL(path.resolve('play/R9-SI-Studio.html')).href+'?assets');
 const q=p.locator('#nineShow'), search=q.locator('#q');
 await q.locator('#trees').click();
 for(const term of ['grosse Eiche','EICHE   grosse','GEN_COMMON fancyOak']){
  await search.fill(term);
  await q.locator('#list button[data-id="tree:fancyOak"]').waitFor();
 }
 await search.fill('tree:oak');await q.locator('#list button[data-id="tree:oak"]').click();
 await q.locator('#mark').click();await q.locator('#memo').fill('Prüfung');await q.locator('#saveNote').click();
 await search.fill('prufung tree:oak');assert.equal(await q.locator('#list button').count(),1);
 await search.fill('prufung tree:palm');assert.equal(await q.locator('#list [data-id]').count(),0);
 await q.locator('#resetSearch').click();assert.equal(await search.inputValue(),'');assert.equal(await q.locator('#count').innerText(),'6151 / 6151');assert(await search.evaluate(el=>el.getRootNode().activeElement===el));
 console.log('PASS cross-field words, spelling, note search');
 }finally{await browser.close()}
})().catch(err=>{console.error(err.message);process.exitCode=1});
