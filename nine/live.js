(()=>{
if(window.nineLive)return;
const solo=location.pathname==='/watch',studio=location.pathname==='/studio.html',host=document.createElement('div'),r=host.attachShadow({mode:'open'});
host.style.cssText='all:initial;position:fixed;z-index:2147483645;top:'+(solo?'0':'66px')+';right:'+(solo?'0':'12px')+';pointer-events:none';document.body.append(host);
r.innerHTML='<style>*{box-sizing:border-box}section{font:13px/1.45 "Segoe UI",sans-serif;color:#eef6fa;background:#0a1724f5;box-shadow:0 12px 40px #0005;border:1px solid #678fa055;border-radius:16px;overflow:hidden;pointer-events:auto;width:min(330px,90vw)}header{display:flex;align-items:center;gap:8px;padding:10px 12px;background:linear-gradient(120deg,#132f42,#101b29)}strong{font-size:17px;letter-spacing:-.7px}b{color:#77f2d1}small{color:#98b1c6;font-size:11px}button,a{cursor:pointer;background:#214052;color:#d9ecf6;border:0;border-radius:7px;padding:7px 10px;font:600 12px Segoe UI;text-decoration:none}button:hover,a:hover{background:#356779}main{overflow:auto;max-height:calc(100vh - 186px);padding:0 13px 10px}article{display:grid;grid-template-columns:10px 1fr auto;gap:3px 8px;padding:10px 0;border-bottom:1px solid #53738640}article p{margin:0;grid-column:2/4;color:#bbceda;font-size:12px;overflow-wrap:anywhere}i{width:7px;height:7px;border-radius:50%;background:#7897ad;align-self:center}i.active{background:#5ff4d1;box-shadow:0 0 9px #57ffce88}i.blocked{background:#ff9861}i.done{background:#88baff}nav{display:flex;gap:6px;padding:10px 12px;align-items:center}#status{flex:1;font:11px Segoe UI;color:#81e7d0}img{width:100%;border-radius:8px;margin-top:10px}.mini main,.mini nav{display:none}.mini{width:auto}.solo{width:100vw;height:100vh;border:0;border-radius:0}.solo main{max-height:calc(100vh - 95px)}.solo article p{font-size:14px}time{color:#7793ab;font-size:11px}</style><section><header><strong>9<b>show</b></strong><span id="status">…</span><button id="open">Assets</button><button id="fold">−</button></header><nav><button id="jobs">Teams</button><button id="hist">Verlauf</button><a target="_blank" href="/studio.html?assets">Studio ↗</a></nav><main><img hidden><div id="rows"></div></main></section>';
const $=s=>r.querySelector(s),box=$('section'),status=$('#status'),ver={},isEn=navigator.language.startsWith('en'),tr=(d,e)=>isEn?e:d;
let last,hist=false,online=false;
if(solo)box.className='solo';
function fold(flag){box.classList.toggle('mini',flag);$('#fold').textContent=flag?'+':'−'}
$('#fold').onclick=()=>fold(!box.classList.contains('mini'));
$('#hist').textContent=tr('Verlauf','History');$('#jobs').onclick=()=>{hist=false;render()};$('#hist').onclick=()=>{hist=true;render()};
function render(){
 if(!last)return;
 const recent=j=>j.state==='active'&&Date.now()-j.at<300000;
 status.textContent=online?'LIVE  •  '+last.jobs.filter(recent).length+' '+tr('aktiv','active'):tr('Verbindung weg','Offline');
 const rows=(hist?[...last.history].sort((a,b)=>b.at-a.at):last.jobs).map(j=>{
 const a=document.createElement('article');a.innerHTML='<i></i><span></span><time></time><p></p>';const st=!hist&&j.state==='active'&&!recent(j)?'idle':j.state;
 a.children[0].className=st;a.children[1].textContent=j.name+' · '+({active:tr('aktiv','active'),done:tr('fertig','done'),blocked:tr('blockiert','blocked'),idle:tr('Stand offen','stale')})[st];
 a.children[2].textContent=new Date(j.at).toLocaleTimeString();a.children[3].textContent=j.detail;return a});
 $('#rows').replaceChildren(...rows);
}
function load(url){const el=document.createElement('script');el.src=url+'?v='+ver[url];el.onload=()=>{el.remove();window.dispatchEvent(new CustomEvent('nine-module',{detail:url}))};el.onerror=()=>{delete ver[url];el.remove()};document.body.append(el)}
window.nineLive={get data(){return last},fold,load,studio};
$('#open').onclick=()=>{if(solo)window.open('/studio.html?assets');else if(window.ninePanel)window.ninePanel.open();else status.textContent=tr('Katalog im Aufbau','Building catalog')};
const stream=new EventSource('/events');stream.onerror=()=>{online=false;render()};stream.onmessage=e=>{
 last=JSON.parse(e.data);online=true;render();
 for(let [url,t] of Object.entries(last.versions)){if(ver[url]===t)continue;let before=ver[url];ver[url]=t;
 if(!solo&&!studio&&['/ai.js','/physics.js','/updates.js'].includes(url))load(url); if(!solo&&['/panel.js','/village.js','/viewer.js'].includes(url))load(url);
 if(url==='/preview.jpg'||url==='/story.png'){$('img').hidden=false;$('img').src=url+'?v='+t}
 if(before&&url.endsWith('.html'))status.textContent=tr('Neuer Build • Vorschau','New build • Preview');
 window.dispatchEvent(new CustomEvent('nine-change',{detail:{url,t}}))
 }
};
setInterval(render,15000);
for(const ev of ['keydown','keyup','mousedown','mouseup','pointerdown','pointerup','wheel','click'])host.addEventListener(ev,e=>e.stopPropagation());
window.addEventListener('keydown',e=>{if(e.code==='F8'){e.preventDefault();fold(!box.classList.contains('mini'))}if(e.code==='F9'){e.preventDefault();$('#open').click()}},true);
if(studio)fold(true)
})();


