const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path');
const ctx={addEventListener(){},console};ctx.window=ctx;
for(const f of ['ai.js','physics.js','updates.js'])vm.runInNewContext(fs.readFileSync(path.join(__dirname,f),'utf8'),ctx);
const u=ctx.NineUpdates, v={light:1.04,clouds:1.1,ai:.95,steering:1.05};
assert(u.apply(v));
for(const key of Object.keys(v)){
  assert(!u.apply({...v,[key]:Infinity}));
  assert(!u.apply({...v,[key]:'1'}));
}
assert.equal(u.light,1.04);assert.equal(u.clouds,1.1);
assert(u.rollback('light'));assert.equal(u.light,1);assert.equal(u.clouds,1.1);
assert(u.rollback('ai'));assert.equal(ctx.NineAI.value,1);assert.equal(ctx.NinePhysics.value,1.05);
assert(u.apply(v));assert.equal(u.light,1);
console.log('PASS isolated rollback, invalid settings, quarantine');
if(process.argv[2]){
  const verify=process.argv[2]==='--verify';
  const data=JSON.parse(verify?process.argv[3]:fs.readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,''));
  const check={addEventListener(){}};check.window=check;
  for(const name of ['ai.js','physics.js','updates.js'])vm.runInNewContext(fs.readFileSync(path.join(__dirname,name),'utf8'),check);
  assert(check.NineUpdates.apply(data));
  assert.deepEqual([check.NineUpdates.light,check.NineUpdates.clouds,check.NineAI.value,check.NinePhysics.value],[data.light,data.clouds,data.ai,data.steering]);
  assert(u.apply(data));
  for(const name of ['ai-test.cjs','physics-test.cjs'])require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,name)],{stdio:'inherit'});
  if(verify)process.exit(0);
  const target=path.join(__dirname,'settings.json');
  fs.writeFileSync(target+'.tmp',JSON.stringify(data));
  fs.renameSync(target+'.tmp',target);
}
