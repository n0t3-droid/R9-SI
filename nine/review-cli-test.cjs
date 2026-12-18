'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {main}=require('./cli');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'review-')), file=path.join(dir,'Review Test.json');
try {
 const review=(items,format='9show-review/1')=>{
   fs.writeFileSync(file,JSON.stringify({format,items}));
   return main(['review',file]);
 };
 const oak={id:'tree:oak',source:'../../private',name:'fake',note:'$(echo test)\n\x1b[31m'};
 const result=review([oak,{id:'tree:birch',note:''}]);
 assert.equal(result.items[0].previewUrl,'http://127.0.0.1:9349/studio.html?assets&id=tree%3Aoak');
 assert.equal(result.count,2);assert.equal(result.sources.length,1);
 assert.equal(result.items[0].note,oak.note);assert.notEqual(result.items[0].name,oak.name);
 assert.equal(result.sources[0].source,'src/shared/gen_common.js');
 assert.deepEqual(result.sources[0].topics,require('./brain/index.json').bySource[result.sources[0].source]??[]);
 assert.equal(review([]).count,0);
 for(const rows of [[null],[oak,oak],[{...oak,id:'__proto__'}],[{...oak,note:3}],[{...oak,note:'x'.repeat(801)}],{}])
   assert.throws(()=>review(rows));
 assert.throws(()=>review([],'9show-review/2'));
 fs.truncateSync(file,32000001);assert.throws(()=>main(['review',file]),/32 MB/);
 assert.throws(()=>main(['review']));
 console.log('PASS review CLI');
}finally{fs.unlinkSync(file);fs.rmdirSync(dir)}
