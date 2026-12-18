(() => {
  if (window.NineUpdates) return;
  const limits = {light:[.85,1.15], clouds:[.5,1.5], ai:[.75,1.5], steering:[.8,1.2]};
  const visual = {light:1, clouds:1}, previous = {}, blocked = new Set();
  const api = key => key==='ai'?window.NineAI:key==='steering'?window.NinePhysics:null;
  function change(key,n) {
    const mod=api(key);
    if(mod) return mod.apply(n);
    visual[key]=n;
    return true;
  }
  function apply(data) {
    if(!data || !window.NineAI || !window.NinePhysics ||
      Object.keys(data).length!==4 || !Object.entries(limits).every(([k,[lo,hi]])=>
        Number.isFinite(data[k]) && data[k]>=lo && data[k]<=hi)) return false;
    for(const k of Object.keys(limits)){
      const mod=api(k), old=mod?mod.value:visual[k];
      if(blocked.has(k+':'+data[k])) continue;
      if(old!==data[k]) previous[k]=old;
      change(k,data[k]);
    }
    return true;
  }
  function rollback(k){
    if(!Object.hasOwn(previous,k)) return false;
    const mod=api(k);
    blocked.add(k+':'+(mod?(mod.pending??mod.value):visual[k]));
    const result=change(k,previous[k]);
    delete previous[k];
    return result;
  }
  window.NineUpdates=Object.freeze({apply,rollback,get light(){return visual.light},get clouds(){return visual.clouds}});
  // Only roll back failures attributable to a particular module.
  window.addEventListener('error',e=>{
    const key={'/ai.js':'ai','/physics.js':'steering'}[new URL(e.filename||location.href,location.href).pathname];
    if(key) rollback(key);
  });
  let seq=0;
  async function sync(){
    if(!window.NineAI||!window.NinePhysics||!window.nineLive?.data?.versions['/settings.json']) return;
    const id=++seq;
    try{
      const data=await (await fetch('/settings.json',{cache:'no-store'})).json();
      if(id===seq&&!apply(data)) console.warn('9show: ungültige Werte verworfen');
    }catch(e){console.warn('9show',e)}
  }
  window.addEventListener('nine-module',sync);
  window.addEventListener('nine-change',e=>{if(e.detail.url==='/settings.json')sync()});
  sync();
})();
