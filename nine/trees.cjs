'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
module.exports=function trees(){
 const ctx=vm.createContext({});
 function load(name){vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/shared/'+name+'.js'),'utf8'),ctx,{filename:name+'.js'})}
 load('core');
 const {VR}=ctx, names=['air','dirt'], flags=[0,1];
 VR.F={SOLID:1,LEAVES:2,PLANT:4,REPLACE:8};
 VR.R={T:{flags},byName:new Proxy({},{get:()=>true}),S(name){
   if(!names.includes(name)){names.push(name);flags.push(/leaves/.test(name)?3:/vine|moss_carpet|propagule/.test(name)?4:1)}
   return names.indexOf(name);
 }};
 load('flora');load('gen_common');
 const out={};
 for(const [key,grow] of Object.entries(VR.GEN.TREES)){
   const cells=new Map(),w={t18:true,v13:true,
    get(x,y,z){return cells.get([x,y,z].join())?.[3]??(y<64?1:0)},
    set(x,y,z,s){if(y>=64)cells.set([x,y,z].join(),[x,y-64,z,s]);return true},
    place(x,y,z,s,mode){const cur=this.get(x,y,z);if(cur&&!(flags[cur]&(mode?14:8)))return false;return this.set(x,y,z,s)}
   };
   grow(w,0,64,0,new VR.RNG(75026));
   const voxels=[...cells.values()].map(([x,y,z,s])=>[x,y,z,names[s]]);
   if(!voxels.length||voxels.some(([x,y,z,n])=>![x,y,z].every(Number.isInteger)||!n))throw Error(key);
   out['tree:'+key]=voxels;
 }
 return out;
};
if(require.main===module){
 const t=module.exports();require('node:assert/strict').deepEqual(t,module.exports());
 for(const [k,v] of Object.entries(t))console.log(k,v.length,...new Set(v.map(c=>c[3])));
}
