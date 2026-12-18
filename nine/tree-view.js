function mountTree(id,blocks){
 const canvas=el('canvas','');canvas.className='scene';stage.append(canvas);
 canvas.tabIndex=0;canvas.setAttribute('aria-label',t('Baum drehen mit Pfeiltasten','Rotate tree with arrow keys'));
 const ctx=canvas.getContext('2d'), {sin,cos}=Math;
 let yaw=.65,drag=null,frame=0,bare=false;
 let atlas=null,retry=0,attempt=0;
 const faces=new Map();
 function obtainAtlas(){
  if(typeof VR==='undefined'||!VR.Icons)return;
  const tex=window.__studioCore?.texInfo?.();
  atlas=VR.game?.icons||(tex?.albedo?.[0]?new VR.Icons(tex):null);
  if(atlas)schedule();
  else if(++attempt<120)retry=setTimeout(obtainAtlas,500);
 }
 function faceOf(name,axis,sign,shade){
  if(!atlas)return null;
  const f=axis*2+(sign<0?1:0),key=name+':'+f;
  if(faces.has(key))return faces.get(key);
  const state=VR.R.byName[name]?.defaultState,T=VR.R.T;
  let face=null;
  if(state!=null&&T.shape[state]!==VR.SHAPE.VOXEL){
   const layer=T.tex[state*6+f]&4095;
   if((layer+1)*atlas.N*atlas.N*4<=atlas.alb.length)
    face=atlas.face(layer,atlas.tintOf(state),shade,T.layer[state]===0);
  }
  faces.set(key,face);
  return face;
 }
 const clean=el('button',t('Krone ausblenden','Hide canopy'));
 clean.style.cssText='position:absolute;bottom:10px;right:10px';
 const foliage=s=>/leaves|vine|hanging_moss|palm_frond|palm_crown|cocoa|flower|wart_block|shroomlight/.test(s);
 if(blocks.some(b=>foliage(b[3]))&&blocks.some(b=>!foliage(b[3]))) stage.append(clean);
 clean.onclick=()=>{bare=!bare;clean.textContent=bare?t('Krone zeigen','Show canopy'):t('Krone ausblenden','Hide canopy');schedule()};
 const coords=[0,1,2].map(i=>blocks.map(b=>b[i])),bounds=coords.map(a=>[Math.min(...a),Math.max(...a)]);
 const center=bounds.map(([l,h])=>(l+h)/2),[w,h,d]=bounds.map(([l,h])=>h-l+1);
 const palette=s=>foliage(s)?(/orange/.test(s)?[219,114,42]:/cherry/.test(s)?[236,137,169]:/pale/.test(s)?[170,187,172]:/spruce/.test(s)?[43,114,97]:/birch/.test(s)?[147,184,68]:[90,155,73]):/birch/.test(s)?[220,210,187]:/stone|rock/.test(s)?[126,139,145]:/ice/.test(s)?[123,199,237]:/red_mushroom/.test(s)?[215,59,48]:[142,93,55];
 // The crop is always the full model. Hiding foliage only changes the inspection view.
 let exportsBar=null;
 if(studio&&VR.Schem&&VR.Custom){
  exportsBar=el('span','');exportsBar.style.cssText='display:flex;gap:4px';
  const createGrid=()=>{
   const blocksOut=new Uint16Array(w*h*d).fill(VR.Schem.KEEP);
   for(const [x,y,z,name] of blocks){
    const state=VR.R.byName[name]?.defaultState;
    if(!state)throw Error(name);
    blocksOut[((y-bounds[1][0])*d+z-bounds[2][0])*w+x-bounds[0][0]]=state;
   }
   return {sx:w,sy:h,sz:d,blocks:blocksOut};
  };
  for(const [kind,title] of [['json',t('Bauteil','Part')],['vox','VOX']]){
   const btn=el('button',title+' ↓');btn.dataset.format=kind;
   btn.title=t('Gesamtes Modell exportieren','Export full model');
   btn.onclick=()=>{
    try{
     const grid=createGrid(),base='R9-'+id.slice(5)+'-75026';
     const blob=kind==='json'?new Blob([JSON.stringify(VR.Schem.toJSON(grid,base))],{type:'application/json'}):
      new Blob([VR.Schem.writeVox(grid,s=>VR.BlockColors.colorOf(s))],{type:'application/octet-stream'});
     const a=el('a','');a.href=URL.createObjectURL(blob);a.download=base+'.'+kind;
     a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }catch(error){notice(t('Export fehlgeschlagen · ','Export failed · ')+error.message)}
   };
   exportsBar.append(btn);
  }
  $('#tag').after(exportsBar);
 }

 function render(){
  frame=0; const W=canvas.width=Math.max(1,canvas.clientWidth),H=canvas.height=Math.max(1,canvas.clientHeight);
  const c=cos(yaw),s=sin(yaw),r=Math.hypot(w,d),k=Math.min(W*.87/r,H*.82/(h*.92+r*.39));
  const project=(x,y,z)=>[W/2+(x*c-z*s)*k,H*.47+((x*s+z*c)*.39-y*.92)*k];
  const bg=ctx.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#83c6dc');bg.addColorStop(.71,'#e1f3db');bg.addColorStop(1,'#b3d2a5');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
  ctx.fillStyle='#38624933';ctx.beginPath();ctx.ellipse(W/2,H*.47+h*.46*k,k*r*.37,k*r*.09,0,0,7);ctx.fill();
  const cells=blocks.filter(b=>!bare||!foliage(b[3])).map(([x,y,z,name])=>[x-center[0],y-center[1],z-center[2],name]);
  const depth=([x,y,z])=>(x*s+z*c)*.92+y*.39;
  const occupied=new Set(cells.map(b=>b.slice(0,3).join()));
  ctx.lineWidth=.65;ctx.lineJoin='round';ctx.imageSmoothingEnabled=false;
  let textured=0;
  for(const [x,y,z,name] of cells.sort((a,b)=>depth(a)-depth(b))){
   const color=palette(name),noise=1+.085*sin(17*x+57*y+97*z);
   for(const [axis,sign,shade] of [[0,s>=0?1:-1,.77],[2,c>=0?1:-1,.96],[1,1,1.22]]){
    const p=[x,y,z];p[axis]+=sign;if(occupied.has(p.join()))continue;
    p[axis]-=.5*sign;ctx.beginPath();
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
     const q=p.slice();q[(axis+1)%3]+=u*.5;q[(axis+2)%3]+=v*.5;ctx.lineTo(...project(...q));
    }
    ctx.closePath();ctx.fillStyle=ctx.strokeStyle='rgb('+color.map(n=>Math.round(n*shade*noise)).join()+')';ctx.fill();ctx.stroke();
    const tile=faceOf(name,axis,sign,shade);
    if(tile){
     // Keep bark upright. The flat base fills alpha holes on cutout foliage.
     const [cx,cy]=project(...p),ux=k*(axis===0?s*sign:axis===2?c*sign:c),
       uy=k*.39*(axis===0?-c*sign:axis===2?s*sign:s),
       vx=axis===1?-k*s:0,vy=axis===1?k*.39*c:k*.92;
     if(Math.abs(ux*vy-uy*vx)>.01){
      ctx.setTransform(ux,uy,vx,vy,cx-(ux+vx)/2,cy-(uy+vy)/2);
      ctx.drawImage(tile,0,0,1,1);
      ctx.resetTransform();textured++;
     }
    }
   }
  }
  canvas.dataset.texturedFaces=String(textured);
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(render)}
 canvas.style.cursor='grab';canvas.onpointerdown=e=>{drag=e.clientX;canvas.setPointerCapture(e.pointerId)};
 canvas.onlostpointercapture=()=>drag=null;
 canvas.onpointermove=e=>{if(drag!==null){yaw+=(e.clientX-drag)*.012;drag=e.clientX;schedule()}};
 canvas.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();yaw+=e.key==='ArrowLeft'?-.25:.25;schedule()}};
 const ro=new ResizeObserver(schedule);ro.observe(canvas);schedule();
 $('#meta').textContent=id+' · Seed 75026 · '+blocks.length+t(' Blöcke',' blocks')+' · '+[w,h,d].join(' × ')+t(' · Ziehen zum Drehen',' · Drag to orbit');
 obtainAtlas();
 return {destroy(){exportsBar?.remove();ro.disconnect();clearTimeout(retry);cancelAnimationFrame(frame);faces.clear()}};
}

