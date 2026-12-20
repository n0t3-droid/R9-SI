const vm = require('node:vm'), fs = require('node:fs'), assert = require('node:assert/strict');
const ctx = { VR:{M:{ clamp:(v,a,b)=>Math.max(a,Math.min(v,b)) }} };
ctx.window = ctx;
for (const file of ['../src/main/autos.js','physics.js'])
  vm.runInNewContext(fs.readFileSync(require('path').join(__dirname,file),'utf8'),ctx);
const api = ctx.NinePhysics;
const g = { gadgets:{}, world:{col:()=>true}, meta:{wall:0, inventory:10} };
const cars = new ctx.VR.Autos(g);
cars.probe = ()=>({h:[0,0,0,0],hi:0,avg:0,room:true,water:0,road:4});
function turn() {
  const c={pos:[0,0,0],spd:10,steer:0,yaw:0,vel:[],vy:0,spin:0,pitch:0,roll:0,drawY:0};
  cars.step(c,1/30,{down:k=>k==='KeyA'},false);
  return c.yaw;
}
const baseline=turn();
assert(baseline>0);
for (const x of [NaN,Infinity,'1',null,1.21,0.79]) assert.equal(api.apply(x),'rejected');
cars.enter({yaw:0},{});
assert.equal(api.apply(1.2),'deferred');
assert.equal(turn(),baseline);
cars.release(g.gadgets.riding);
g.gadgets.riding=null;
assert(Math.abs(turn()-baseline*1.2)<1e-10);
g.meta.wall++;g.meta.inventory--;
cars.enter({yaw:0},{});
assert.equal(api.rollback(),'deferred');
assert.equal(api.value,1.2);
cars.release(g.gadgets.riding);
assert.equal(turn(),baseline);
assert.equal(g.meta.wall,1);
assert.equal(g.meta.inventory,9);
assert.equal(api.pending,null);
console.log('PASS steering, bounds, deferral, rollback, metadata');
