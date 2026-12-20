/* Indexed Blender viewer. All world transforms are baked once at mount. */
(function(root) {
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const tiers=['potato','low','balanced','high','ultra'];
const groups=['all','house','tree','car','villager','animal'];
const vertex=`#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec4 pigment;
layout(location=2) in vec4 shift;
uniform mat4 projection;
uniform float target, spread;
out vec3 world;
flat out vec4 paint;
void main(){
 world=position+shift.xyz*spread;
 paint=pigment;
 gl_Position=target>0. && target!=shift.w ? vec4(3.,3.,3.,1.) : projection*vec4(world,1.);
}`;
const fragment=`#version 300 es
precision highp float;
in vec3 world;
flat in vec4 paint;
uniform float sun,dusk,detail,spread;
uniform vec3 light;
out vec4 ink;
float lamp(vec3 p){vec3 d=world-p;return 1./(1.+3.*dot(d,d));}
float shade(vec2 xy,vec2 size){vec2 d=(world.xy-xy)/size;return 1.-smoothstep(.5,1.3,dot(d,d));}
void main(){
 vec3 n=normalize(cross(dFdx(world),dFdy(world)));
 vec3 ambient=mix(vec3(.18,.26,.45),vec3(.54,.55,.61),sun);
 vec3 direct=mix(vec3(.22,.32,.5),vec3(.57,.53,.44),sun)+dusk*vec3(.41,.1,-.07);
 vec3 c=ambient*(.99+.19*n.z)+direct*max(dot(light,n),0.);
 if(detail>.5){
   c+=vec3(.09,.12,.16)*max(0.,dot(n,vec3(.32,.89,.31)));
   if(world.z<.12){
     float ao=shade(vec2(-1.6,1.34),vec2(3.35,2.52))+shade(vec2(1.74,-2.87),vec2(1.78,1.));
     ao+=shade(vec2(-5.3,-.24),vec2(1.15,.88))+shade(vec2(3.28,1.97),vec2(1.32,1.));
     c*=1.-.24*min(ao,1.)*(1.-spread);
   }
 }
 c*=paint.rgb;
 if(detail>1.5){
   float glow=lamp(vec3(-5.6,-1.62,2.26))+lamp(vec3(3.88,-1.41,2.87))+lamp(vec3(-1.6,-1.07,2.44));
   c+=vec3(1.,.51,.13)*glow*(1.-.93*sun)*(1.-spread);
 }
 ink=vec4(mix(c,paint.rgb*vec3(1.11,1.02,.92),paint.a),1.);
}`;
function assembly(name){
 if(name.startsWith('Sonnenhaus'))return [0,.38,1.6,1];
 if(name.startsWith('Wind'))return name.includes('Baum 2')?[1.4,.4,1.42,2]:[name.includes('Baum 4') ? .6:-1.35,.42,1.36,0];
 if(name.startsWith('Bus'))return [1.3,-.95,.87,3];
 if(/^(Mira|Schritt|Ärmel)/.test(name))return [-1.22,-.91,1.24,4];
 if(name.startsWith('Keks'))return [-.32,-1.21,.95,5];
 if(name.startsWith('Wimpel'))return [.06,0,1.05,0];
 return [0,0,name.startsWith('01')?-.55:.24,0];
}
function pack(manifest){
 if(manifest.version!==1 || !manifest.meshes?.length) throw Error('Ungültiger Blender-Export');
 const ms=manifest.meshes;
 const count=ms.reduce((n,m)=>n+m.vertices.length/3,0);
 const data=new Float32Array(count*11);
 const indices=new (count>65535?Uint32Array:Uint16Array)(ms.reduce((n,m)=>n+m.faces.length,0));
 let first=0,at=0;
 for(const m of ms){
   const {matrix:t,vertices:v}=m;
   const rgb=parseInt(m.color.slice(1),16);
   const shift=assembly(m.name);
   for(let j=0;j<v.length;j+=3){
     const i=(first+j/3)*11;
     for(let k=0;k<3;k++)data[i+k]=t[k]*v[j]+t[k+4]*v[j+1]+t[k+8]*v[j+2]+t[k+12];
     data[i+3]=(rgb>>16)/255; data[i+4]=((rgb>>8)&255)/255;
     data[i+5]=(rgb&255)/255; data[i+6]=rgb===0xffdc78?1:0;
     data.set(shift,i+7);
     // The generator batches all four trunks into one material mesh.
     if(m.name.startsWith('03') && rgb===0x6b3b32 && data[i]>2.95 && data[i]<3.62 && data[i+1]>1.66 && data[i+1]<2.29)
       data[i+10]=2;
   }
   for(const k of m.faces){
     if(!Number.isInteger(k)||k<0||k>=v.length/3)throw RangeError('Ungültiger Dreiecksindex');
     indices[at++]=first+k;
   }
   first+=v.length/3;
 }
 return {data,indices};
}

function mount(canvas,manifest,options={}){
 const {data,indices}=pack(manifest);
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power'});
 if(!gl)throw Error('WebGL 2 ist nicht verfügbar.');
 let vao,vbo,ibo,program,u;
 function cleanup(){
   if(vao)gl.deleteVertexArray(vao);
   if(vbo)gl.deleteBuffer(vbo);
   if(ibo)gl.deleteBuffer(ibo);
   if(program){gl.useProgram(null);gl.deleteProgram(program)}
 }
 function init(){
   program=gl.createProgram();
   for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
     const sh=gl.createShader(type);
     gl.shaderSource(sh,src);gl.compileShader(sh);
     if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){
       const msg=gl.getShaderInfoLog(sh);gl.deleteShader(sh);cleanup();throw Error(msg);
     }
     gl.attachShader(program,sh);gl.deleteShader(sh);
   }
   gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
     const msg=gl.getProgramInfoLog(program);cleanup();throw Error(msg);
   }
   u={};
   for(const name of ['projection','sun','dusk','spread','detail','target','light'])
     u[name]=gl.getUniformLocation(program,name);
   vao=gl.createVertexArray();gl.bindVertexArray(vao);
   vbo=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
   gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
   ibo=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);
   gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
   for(const [i,n,start] of [[0,3,0],[1,4,3],[2,4,7]]){
     gl.enableVertexAttribArray(i);
     gl.vertexAttribPointer(i,n,gl.FLOAT,false,44,start*4);
   }
   gl.enable(gl.DEPTH_TEST);
   gl.disable(gl.CULL_FACE);
 }
 init();
 let angle=.39,pitch=.47,zoom=1,time=.43,tier=2,spread=0,target=0;
 let drag=null,dead=false,raf=0;
 const oldTouch=canvas.style.touchAction;
 canvas.style.touchAction='none';
 // Tight projected bounds also keep narrow canvases and exploded views in frame.
 function draw(){
   if(dead||gl.isContextLost())return;
   const w=canvas.clientWidth||300,h=canvas.clientHeight||150;
   const scale=Math.min(root.devicePixelRatio||1,[520,760,1080,1440,1920][tier]/Math.max(w,h));
   const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
   if(canvas.width!==width)canvas.width=width;
   if(canvas.height!==height)canvas.height=height;
   const a=Math.sin(angle),b=Math.cos(angle),s=Math.sin(pitch),c=Math.cos(pitch);
   let l=Infinity,r=-Infinity,t=-Infinity,d=Infinity;
   for(let i=0;i<data.length;i+=11){
     if(target && data[i+10]!==target)continue;
     const x=data[i]+spread*data[i+7],y=data[i+1]+spread*data[i+8],z=data[i+2]+spread*data[i+9];
     const X=b*x+a*y,Y=-a*s*x+b*s*y+c*z;
     l=Math.min(l,X);r=Math.max(r,X);d=Math.min(d,Y);t=Math.max(t,Y);
   }
   const unit=.91*zoom*Math.min(width/(r-l),height/(t-d));
   const U=unit/width,V=unit/height;
   const matrix=[2*b*U,-2*a*s*V,-a*c/40,0, 2*a*U,2*b*s*V,b*c/40,0,
                 0,2*c*V,-s/40,0, -(r+l)*U,-(t+d)*V,0,1];
   const phase=time*2*Math.PI,alt=-Math.cos(phase);
   const sun=clamp(.24+1.6*alt,0,1),dusk=Math.max(0,1-Math.abs(alt-.09)*3.1);
   const x=-Math.sin(phase),y=-.72,z=.28+Math.abs(alt),len=Math.hypot(x,y,z);
   gl.viewport(0,0,width,height);
   gl.clearColor(.027+.043*sun+.13*dusk,.049+.12*sun,.105+.125*sun,1);
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.useProgram(program);gl.bindVertexArray(vao);
   gl.uniformMatrix4fv(u.projection,false,matrix);
   gl.uniform3f(u.light,x/len,y/len,z/len);
   gl.uniform1f(u.sun,sun);gl.uniform1f(u.dusk,dusk);gl.uniform1f(u.detail,tier);
   gl.uniform1f(u.spread,spread);gl.uniform1f(u.target,target);
   gl.drawElements(gl.TRIANGLES,indices.length,indices.BYTES_PER_ELEMENT===4?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT,0);
 }
 function invalidate(){
   if(!dead&&!raf&&!canvas.ownerDocument.hidden)raf=root.requestAnimationFrame(()=>{
     raf=0;if(!dead&&!canvas.ownerDocument.hidden)draw()
   });
 }
 function visibility(){
   if(canvas.ownerDocument.hidden){root.cancelAnimationFrame(raf);raf=0}
   else invalidate();
 }
 function set(opts={}){
   if(dead)return;
   if(Number.isFinite(opts.angle))angle=opts.angle;
   if(Number.isFinite(opts.zoom))zoom=clamp(opts.zoom,.3,4);
   if(Number.isFinite(opts.time))time=clamp(opts.time,0,1);
   if(opts.explode!=null)spread=clamp(Number(opts.explode)||0,0,1);
   if(tiers.includes(opts.quality))tier=tiers.indexOf(opts.quality);
   if(groups.includes(opts.focus))target=groups.indexOf(opts.focus);
   // Static frame 1 stays interactive while paused. No idle animation loop.
   invalidate();
 }
 function start(e){
   if(e.button!==0||drag)return;
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,angle,pitch};
   canvas.setPointerCapture(e.pointerId);
 }
 function move(e){
   if(drag?.id!==e.pointerId)return;
   angle=drag.angle-(e.clientX-drag.x)*.012;
   pitch=clamp(drag.pitch+(e.clientY-drag.y)*.007,.06,1.45);
   invalidate();
 }
 function stop(e){if(drag?.id===e.pointerId)drag=null}
 function wheel(e){
   if(e.ctrlKey||e.metaKey)return;
   e.preventDefault();
   zoom=clamp(zoom*Math.exp(-e.deltaY*(e.deltaMode ? .04 : .0014)),.3,4);
   invalidate();
 }
 const listeners={pointerdown:start,pointermove:move,pointerup:stop,pointercancel:stop,lostpointercapture:stop,
   wheel,webglcontextlost:e=>e.preventDefault(),webglcontextrestored:()=>{init();invalidate()}};
 for(const [name,fn]of Object.entries(listeners))canvas.addEventListener(name,fn,{passive:false});
 const observer=root.ResizeObserver?new ResizeObserver(invalidate):null;
 if(observer)observer.observe(canvas);else root.addEventListener('resize',invalidate);
 canvas.ownerDocument.addEventListener('visibilitychange',visibility);
 set(options);
 function destroy(){
   if(dead)return;
   dead=true;root.cancelAnimationFrame(raf);
   canvas.ownerDocument.removeEventListener('visibilitychange',visibility);
   if(observer)observer.disconnect();else root.removeEventListener('resize',invalidate);
   for(const [name,fn]of Object.entries(listeners))canvas.removeEventListener(name,fn);
   if(drag&&canvas.hasPointerCapture(drag.id))canvas.releasePointerCapture(drag.id);
   canvas.style.touchAction=oldTouch;
   cleanup();
 }
 return {set,destroy};
}
root.NineMesh={mount};
})(window);
