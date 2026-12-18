const fs=require('fs'),path=require('path');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replace(/^\uFEFF/,'');
const assets={catalog:JSON.parse(read('catalog.json')),brain:JSON.parse(read('brain/index.json')),manifest:JSON.parse(read('art/manifest.json')),preview:'data:image/jpeg;base64,'+fs.readFileSync(path.join(__dirname,'art/preview.jpg')).toString('base64')};
const code=['window.NINE_FILES='+JSON.stringify(assets).replace(/</g,'\\u003c')+';',...['village.js','viewer.js','panel.js'].map(read)].join('\n;\n');
new (require('vm').Script)(code);
const tag='<!--nine-start--><script>'+code.replace(/<\/script/gi,'<\\/script')+'</script><!--nine-end-->';
for(const name of ['index','studio']){
 const file=path.join(__dirname,'../dist/'+name+'.html'),page=fs.readFileSync(file,'utf8').replace(/<!--nine-start-->[\s\S]*?<!--nine-end-->/,'');
 if(!page.includes('</body></html>'))throw Error(file);
 const body=page.replace('</body></html>',()=>tag+'</body></html>');
 fs.writeFileSync(file,body);
 if(process.argv.includes('--release')){
 const target=name==='index'?'R9-SI.html':'R9-SI-Studio.html';
 const out=body.replace(/(index|studio)\.html/g,(s,k)=>k==='index'?'R9-SI.html':'R9-SI-Studio.html');
 fs.writeFileSync(path.join(__dirname,'../play',target),out)
 }
}
