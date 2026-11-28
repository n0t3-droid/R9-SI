// The water's mirror only where the water can read it (v0.57, renderer.js mirrorRect / narrowPlanes): in the real game
// (a headless browser, SwiftShader, seed 3616214791, the lake by the valley spot), the picture with the narrowed mirror
// is the picture with the whole mirror — pixel for pixel beyond the frames' own noise — while the mirror is drawn only in
// the rectangle where the water can read it (scissored; fewer sections where the rectangle is narrow across). Low preset
// (water tier 1). The world frozen as in the golden shots. (The rectangle itself: test/mirrorrect.js.)
//  a · node: the narrowed planes keep exactly the points whose NDC lies in the rectangle
//  b · the game: four views of the lake and a scan of 48 directions from the ridge, on/off/on
//   nohup bash test/wt_run.sh mirrorrect.mjs 1800 > .tmp_tests/mirrorrect.log 2>&1 &   (VIEWS=ridge,lake: those only)
import { chromium } from '/home/dev/.npm-global/lib/node_modules/playwright/index.mjs';
import sharp from '/home/dev/.npm-global/lib/node_modules/sharp/lib/index.js';
import fs from 'fs';
import { createRequire } from 'module';
const ROOT = new URL('../', import.meta.url).pathname;
const require = createRequire(import.meta.url);
const G = require(ROOT + 'test/golden_wait.js');
const W = 480, H = 270, OUT = ROOT + 'test/shots/';
let fails = 0;
const check = (ok, msg, info) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (info !== undefined ? '  (' + info + ')' : '')); };
fs.mkdirSync(OUT, { recursive: true });

console.log('a · the narrowed planes');
{
  const V = require(ROOT + 'test/load_shared.js');
  require(ROOT + 'src/main/renderer.js');
  const RP = V.Renderer.prototype, M4 = V.mat4;
  const proj = M4.create(), view = M4.create(), m = M4.create();
  M4.perspective(proj, 1.1, 16 / 9, 0.06, 1200);
  M4.lookAt(view, 0, 0, 0, 0.2, -0.3, -1, 0, 1, 0);   // (the eye at the origin, looking forward and a little down)
  M4.mul(m, proj, view);
  const r = [-0.4, -0.7, 0.3, 0.1], p = new Float32Array(24);
  M4.frustum(p, m); RP.narrowPlanes(p, m, r);
  let bad = 0, n = 0, seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 20000; i++) {
    const x = (rnd() - 0.5) * 200, y = (rnd() - 0.5) * 200, z = -rnd() * 300 - 0.1;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15]; if (w <= 0.06) continue;
    const nx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w, ny = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, nz = (m[2] * x + m[6] * y + m[10] * z + m[14]) / w;
    if (nz < -1 || nz > 1) continue;
    const inR = nx >= r[0] && nx <= r[2] && ny >= r[1] && ny <= r[3];
    const inP = M4.boxInFrustum(p, x, y, z, x, y, z);
    if (Math.abs(nx - r[0]) < 1e-4 || Math.abs(nx - r[2]) < 1e-4 || Math.abs(ny - r[1]) < 1e-4 || Math.abs(ny - r[3]) < 1e-4) continue;
    n++; if (inR !== inP) bad++;
  }
  check(n > 1000 && bad === 0, `${n} random points: inside the narrowed frustum exactly when their NDC lies in the rectangle`, `${bad} wrong`);
}

console.log('b · the game');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--disable-background-timer-throttling'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, locale: 'de-DE' });
await page.addInitScript(() => { let a = 0x9e3779b9; Math.random = function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; });
await page.addInitScript(() => { const iv = setInterval(() => { const g = window.VR && window.VR.game; if (g && g.state === 'title') { clearInterval(iv); g.createWorld({ name: 'Spiegel', mode: 'creative', difficulty: 'peaceful', seed: 3616214791 }); } }, 200); });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e.stack || e.message).slice(0, 300)));
await page.goto('file://' + ROOT + 'dist/index.html', { waitUntil: 'commit', timeout: 120000 });
const wait = (ms) => page.waitForTimeout(ms);
const ev = (fn, arg) => page.evaluate(fn, arg);
let started = false;
for (let i = 0; i < 400; i++) { await wait(500); if (await ev(() => !!(window.VR && VR.game && VR.game.state === 'play')).catch(() => false)) { started = true; break; } }
check(started, 'the world started');
const step = async (n, dt = 33) => { for (let k = 0; k < n; k += 20) await ev(([m, d]) => { const g = VR.game; if (!g.renderer._render) { g.renderer._render = g.renderer.render; g.renderer.render = function (F) { if (window.__norender) { this.setupCamera(F.cam); return; } return this._render(F); }; } window.__norender = true; for (let i = 0; i < m; i++) { g.last = performance.now() - d; g.loop(performance.now()); } }, [Math.min(20, n - k), dt]); };
const lookFrom = (P, T) => ev(([P, T]) => { const p = VR.game.player; p.flying = true; p.noclip = true; p.teleport(P[0], P[1] - (p.eye || 1.62), P[2]); p.vel[0] = p.vel[1] = p.vel[2] = 0; const e = p.eyePos(), dx = T[0] - e[0], dy = T[1] - e[1], dz = T[2] - e[2]; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); p.viewYaw = p.yaw; }, [P, T]);
const freeze = () => ev(() => { const g = VR.game; g.zenFreezeTime = true; g.zenFreezeWeather = true; if (g.env.wx && g.env.wx.force) g.env.wx.force('klar'); g.env.rain = 0; g.env.rainTarget = 0; g.hideHud = true; g.camMode = 0; });
const preset = (p, rd) => ev(([p, rd]) => { const g = VR.game; g.applyPreset(p); g.settings.dynRes = false; g.settings.renderDist = rd; g.settings.particles = false; g.applySettings('*'); }, [p, rd]);
const grab = (on) => ev((on) => {
  const g = VR.game, r = g.renderer, E = g.entities, V = g.villages, keep = [E && E.draw, E && E.drawTranslucent, V && V.draw];
  const mov = [[g, 'starships'], [g, 'traffic'], [g, 'padLife'], [g, 'lifeDirector'], [g, 'wild'], [g.hall || {}, 'flight'], [g, 'trails']].map(([o, k]) => o[k] && o[k].draw ? [o[k], o[k].draw] : null).filter(Boolean);
  for (const m of mov) m[0].draw = () => {};
  const P = g.particles, spawn0 = P && P.spawn;
  try {
    if (E) { E.draw = () => {}; if (E.drawTranslucent) E.drawTranslucent = () => {}; } if (V) V.draw = () => {};
    g.env.anim = 600; g.env.cloudDrift = [540, 0];
    if (P) { P.n = 0; P.count = 0; P.spawn = () => -1; }
    VR.Renderer.MIRROR_RECT = on;
    window.__norender = false;
    let st = null;
    for (let i = 0; i < 10; i++) { g.last = performance.now() - 33; g.loop(performance.now()); st = { secs: r.stats.reflSecs | 0, draws: r.stats.reflDraws | 0, rect: r.stats.reflRect, on: !!r.reflOn, why: r.stats.reflWhy }; if (P) { P.n = 0; P.count = 0; } }
    return Object.assign({ png: r.gl.canvas.toDataURL('image/png') }, st);
  } finally { window.__norender = true; VR.Renderer.MIRROR_RECT = true; if (E) { E.draw = keep[0]; if (keep[1]) E.drawTranslucent = keep[1]; } if (V) V.draw = keep[2]; if (P) P.spawn = spawn0; for (const m of mov) m[0].draw = m[1]; }
}, on);
const raw = async (b64) => (await sharp(Buffer.from(b64.split(',')[1], 'base64')).removeAlpha().raw().toBuffer({ resolveWithObject: true }));
const diff = (a, b) => { let n = 0, big = 0; for (let i = 0; i < a.data.length; i += 3) { const d = Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]); if (d > 6) n++; if (d > 60) big++; } return { n, big }; };

if (started) {
  await freeze();
  // the lake west of the valley spot (lab: the water from x 514 to 546 at z −1360, the ridge to the east)
  const views = [
    ['lake', [562.5, 69.62, -1359.5], [530, 63, -1362]],
    ['edge', [562.5, 69.62, -1359.5], [528, 64, -1392]],
    ['shore', [548.5, 68.62, -1336.5], [520, 63, -1340]],
    ['ridge', [600.5, 90, -1360], [530, 63, -1365]],   // (high above the ridge, looking at the lake)
    ['scan', [600.5, 90, -1360], null],                  // (the same eye: the direction where the water fills the least of the screen)
  ];
  await preset('low', 5); await freeze();
  let narrowed = 0, fewer = 0;
  const only = process.env.VIEWS ? process.env.VIEWS.split(',') : null;   // (VIEWS=ridge: one view — SwiftShader settles each in minutes)
  for (const [name, P, T] of views.filter((v) => !only || only.includes(v[0]))) {
    await lookFrom(P, T || [P[0] - 40, P[1] - 20, P[2]]);
    await ev(() => { window.__norender = false; });
    const t0 = Date.now(); let s = null, n = 0;
    while (Date.now() - t0 < 420000) {
      await wait(2000);
      s = await ev(() => { const g = VR.game, w = g.world, p = g.player; const rd = Math.max(1, (w.renderDist | 0) - 1), pcx = Math.floor(p.pos[0]) >> 4, pcz = Math.floor(p.pos[2]) >> 4; let dirty = 0; for (const c of w.cols.values()) { let k = 0; for (const sc of c.sec) if (sc.dirty || sc.pending) k++; const ex = c.cx - pcx, ez = c.cz - pcz; if (k && ex * ex + ez * ez <= rd * rd) dirty += k; } return { state: g.state, busy: g.pool.busy, pend: w.pending.size, dirty, up: w.uploadQ ? w.uploadQ.size : 0, lod: g.horizon ? g.horizon.inflight || 0 : 0 }; });
      if (G.settledOk(s, n++)) { s.ok = true; break; }
    }
    await wait(3000);
    await step(10, 33);
    if (T === null) {   // (a scan: from this eye, the direction in which the water leaves most of the screen to the rest)
      const best = await ev(() => {
        const g = VR.game, r = g.renderer, p = g.player, seen = {}; let best = null;
        window.__norender = false;
        for (let k = 0; k < 16; k++) for (const pitch of [-0.2, -0.4, -0.6]) {
          p.yaw = k * Math.PI / 8; p.viewYaw = p.yaw; p.pitch = pitch;
          for (let i = 0; i < 2; i++) { g.last = performance.now() - 33; g.loop(performance.now()); }
          const why = r.reflOn ? r.stats.reflWhy : 'no water'; seen[why] = (seen[why] || 0) + 1;
          if (r.reflOn && why === 'rect' && (!best || r.stats.reflRect < best.rect)) best = { yaw: p.yaw, pitch, rect: r.stats.reflRect };
        }
        window.__norender = true;
        if (best) { p.yaw = best.yaw; p.viewYaw = best.yaw; p.pitch = best.pitch; }
        return { best, seen };
      });
      console.log(`  · ${name}: scanned 48 directions ${JSON.stringify(best.seen)}; the narrowest ${best.best ? (best.best.rect * 100).toFixed(0) + ' %' : '—'}`);
      await step(4, 33);
    }
    const a = await grab(true), b = await grab(false), a2 = await grab(true);
    const A = await raw(a.png), B = await raw(b.png), A2 = await raw(a2.png);
    const noise = diff(A, A2), d = diff(A, B);
    fs.writeFileSync(OUT + `mirror_${name}_on.png`, Buffer.from(a.png.split(',')[1], 'base64'));
    fs.writeFileSync(OUT + `mirror_${name}_off.png`, Buffer.from(b.png.split(',')[1], 'base64'));
    console.log(`  · ${name}: settled ${!!(s && s.ok)}; mirror ${a.on ? 'on' : 'OFF'} (${a.why}), rectangle ${(a.rect * 100).toFixed(0)} % of the screen; sections ${b.secs} → ${a.secs}, draws ${b.draws} → ${a.draws}; pixels differing on/off ${d.n} (big ${d.big}), on/on ${noise.n} (big ${noise.big})`);
    check(d.big <= noise.big + 2 && d.n <= noise.n + Math.max(20, noise.n * 0.5), `${name}: the same picture with the narrowed mirror (beyond the frames' own noise)`, `${d.n}/${d.big} vs ${noise.n}/${noise.big}`);
    check(a.secs <= b.secs, `${name}: never more sections in the mirror`);
    if (a.on && a.rect < 0.9) narrowed++;
    if (a.secs < b.secs) fewer++;
  }
  // (the gain is the scissor — the mirror's pixels outside the rectangle are not drawn; fewer sections only where the
  // rectangle is narrow across, the mirrored world below the horizon is in it)
  check(narrowed > 0, `somewhere the mirror is narrowed (${narrowed} views narrowed, ${fewer} with fewer sections too)`);
}
check(errs.length === 0, 'no page errors', errs.slice(0, 2).join(' | '));
await browser.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
