const path=require('path'),fs=require('fs'),assert=require('assert/strict'),{pathToFileURL}=require('url');
const {chromium}=require(process.env.PLAYWRIGHT_DIR||path.join(require('os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
 const page=await browser.newPage({locale:'de-DE'});
 await page.goto(pathToFileURL(path.resolve('play/R9-SI-Studio.html')).href+'?assets&id=tree%3Apalm');
 const panel=page.locator('#nineShow');
 await panel.locator('#mark').click();
 const popup=page.waitForEvent('popup');await panel.locator('#assetLink').click();
 const target=await popup;await target.waitForFunction(()=>window.ninePanel?.snapshot().id==='tree:palm'&&document.querySelector('#nineShow').shadowRoot.querySelector('#tag').textContent==='Palme');
 console.log('PASS offline note opens the palm in a new studio window');
 }finally{await browser.close()}
})().catch(err=>{console.error(err.message);process.exitCode=1});
