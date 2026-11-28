// Vorschlag-Modus in the running game (v0.57): the owner's world (seed 3616214791, Zen). By the valley's lake B shows the
// row („🌊 Am Wasser", eight cards and ★, a bridge among them, the first in the hand as the Bauhand's ghost); the wheel
// takes the next one (the hand follows); the bridge's ghost is green across the lake and reaches the far bank; a click
// builds it as one plan (the blocks change), Z takes it back (they are as before); B plays on (the row and the hand
// gone); a bridge of 120 from there says „Reicht über die Sichtweite" (not „Boden lädt" forever); the 🖐 button does
// what B does; 9 (★) opens the ring; no page errors. Render distance 5 (the far bank loaded). (On a sofa B shows its
// card: test/bauhand.mjs.)
// Screenshots: vs_row (the row with its pictures), vs_ghost (the bridge's ghost across the lake), vs_built (built).
//   nohup bash test/wt_run.sh vorschlag.mjs 1500 > .tmp_tests/vorschlag.log 2>&1 &
import { chromium } from '/home/dev/.npm-global/lib/node_modules/playwright/index.mjs';
import { spawn } from 'child_process';
const PORT = 8765 + Math.floor(Math.random() * 200);
const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', '/home/dev/vr/dist'], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 900));
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'de-DE' });
const page = await ctx.newPage();
const logs = [];
page.on('pageerror', e => logs.push('[pageerror] ' + (e.stack || e.message).slice(0, 900)));
const ev = (fn, a) => page.evaluate(fn, a);
const wait = (ms) => page.waitForTimeout(ms);
const safe = async (fn, a) => { try { return await ev(fn, a); } catch (e) { return null; } };
let fails = 0;
const check = (ok, msg, info) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (info !== undefined ? '  (' + info + ')' : '')); };
const shot = (n) => page.screenshot({ path: `/home/dev/vr/test/shots/${n}.png`, timeout: 180000 }).catch(() => {});
const until = async (fn, a, maxS = 30) => { for (let i = 0; i < maxS * 4; i++) { const r = await safe(fn, a); if (r) return r; await wait(250); } return null; };
await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'domcontentloaded', timeout: 180000 });
check(!!(await until(() => !!(window.VR && VR.game && VR.game.state === 'title'), null, 150)), 'the game is at its start screen');
await ev(() => { const g = VR.game; g.applyPreset('potato'); g.settings.dynRes = false; g.settings.renderDist = 5; g.settings.horizon = 0; g.applySettings('*'); g.saveSettings(); });
await ev(() => VR.game.createWorld({ name: 'Vorschlag', mode: 'zen', difficulty: 'peaceful', seed: '3616214791', cheats: true, kit: true }));
check(!!(await until(() => { const g = VR.game; return !!(g && g.state === 'play' && g.player && !g.player.hold); }, null, 180)), 'the owner\'s world is open (Zen)');
await ev(() => { if (VR.Hints) for (const k of ['move', 'fly', 'bauhand', 'bhring', 'bhundo', 'bhchange']) VR.Hints.done(k); });
// stand by the valley's lake, looking at the shore (the lab's spot: the water from x 514 to 546 at z −1360)
const lookFrom = (P, T) => ev(([P, T]) => { const p = VR.game.player; p.flying = true; p.teleport(P[0], P[1] - (p.eye || 1.62), P[2]); p.vel[0] = p.vel[1] = p.vel[2] = 0; const e = p.eyePos(), dx = T[0] - e[0], dy = T[1] - e[1], dz = T[2] - e[2]; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); p.viewYaw = p.yaw; }, [P, T]);
await lookFrom([562.5, 69.62, -1359.5], [549, 64, -1360]);
const loaded = await until(() => { const w = VR.game.world, rd = (x, z) => { const c = w.col(x >> 4, z >> 4); return !!(c && c.ready); }; return rd(530, -1360) && rd(562, -1360) && rd(530, -1392) && rd(486, -1360) && rd(486, -1356) && rd(486, -1364) ? true : null; }, null, 240);
check(!!loaded, 'the lake is loaded, the far bank too');
await wait(1500);
await lookFrom([562.5, 69.62, -1359.5], [549, 64, -1360]);
await page.mouse.move(640, 360);
await page.keyboard.press('b');
const row = await until(() => { const b = document.querySelector('#vorschlag.on'); const V = VR.Vorschlag; return b && V.active ? { ctx: V.sv.ctx, label: b.querySelector('.vs-ctx').textContent, cards: [...b.querySelectorAll('.vs-card')].map(c => c.querySelector('.vs-name').textContent), ids: V.cards.map(c => c.id), sel: V.sel, holding: VR.Bauhand.holding && VR.Bauhand.holding.ding, ms: V.sv.ms } : null; }, null, 10);
console.log('  row', JSON.stringify(row));
check(row && row.ctx === 'shore' && /Am Wasser/.test(row.label), `B by the lake: „${row && row.label}"`, row && row.ctx);
check(row && row.cards.length >= 9 && row.ids.length >= 8, `eight suggestions and ★ (${row && row.cards.length} cards)`);
check(row && row.ids.some(id => /^f:bridge/.test(id)), 'a bridge among them', row && row.ids.join(' '));
check(row && row.holding === row.ids[0], 'the first one in the hand (the Bauhand holds it)', row && row.holding);
check(row && row.ms < 30, `the survey took ${row && row.ms && row.ms.toFixed(1)} ms`);
// the pictures come from the worker
const pics = await until(() => { const n = document.querySelectorAll('#vorschlag .vs-card .bh-pic.has').length; return n >= 4 ? n : null; }, null, 60);
check(pics >= 4, `the cards show the real things (${pics} pictures)`);
await wait(800);
await shot('vs_row');
// the wheel: the next suggestion
await page.mouse.wheel(0, 120); await wait(400);
const next = await safe(() => ({ sel: VR.Vorschlag.sel, holding: VR.Bauhand.holding && VR.Bauhand.holding.ding, id: VR.Vorschlag.cards[VR.Vorschlag.sel].id }));
check(next && next.sel === 1 && next.holding === next.id, 'the wheel takes the next one (the hand follows)', JSON.stringify(next));
// the bridge: its ghost ready and green across the lake, from the spot to the far bank; then a click builds it
const bi = Math.max(0, row ? row.ids.findIndex(id => /^f:bridge/.test(id)) : 0);
await ev((k) => VR.Vorschlag.pick(k), bi);
const green = () => until(() => { const a = VR.Bauhand.ghost; return a && !a.prep && a.ok ? { x0: a.x0, z0: a.z0, x1: a.x1, z1: a.z1, F: a.F, top: a.bp.top, ding: VR.Bauhand.holding.ding, reach: VR.Vorschlag.sv.bridge } : null; }, null, 60);
let ghost = await green();
const why = ghost ? '' : await safe(() => VR.Bauhand.ghost && VR.Bauhand.ghost.why);
check(!!ghost && /^f:bridge/.test(ghost.ding), 'the bridge fits across the lake (its ghost is green)', ghost ? ghost.ding : 'why: ' + why);
check(!!ghost && Math.max(ghost.x1 - ghost.x0, ghost.z1 - ghost.z0) + 1 >= ghost.reach + 1, `it reaches the far bank (${ghost && Math.max(ghost.x1 - ghost.x0, ghost.z1 - ghost.z0) + 1} blocks long, the far bank ${ghost && ghost.reach} out)`);
if (ghost) { await wait(600); await shot('vs_ghost'); }
if (!ghost) { for (let k = 0; k < 8 && !ghost; k++) { if (k === bi) continue; await ev((k) => VR.Vorschlag.pick(k), k); ghost = await green(); } }
if (ghost) {
  const box = (a) => ev((a) => { const w = VR.game.world, out = []; for (let x = a.x0; x <= a.x1; x += 2) for (let z = a.z0; z <= a.z1; z += 2) for (let y = a.F - 1; y <= a.F + Math.min(12, a.top + 1); y++) out.push(w.getBlock(x, y, z)); return out; }, a);
  const before = await box(ghost);
  await page.mouse.down(); await page.mouse.up();
  const built = await until(async () => null, null, 0);
  void built;
  let changed = 0;
  for (let i = 0; i < 120 && !changed; i++) { await wait(500); const now = await box(ghost); changed = now.filter((s, k) => s !== before[k]).length; }
  check(changed > 0, `a click builds it (${changed} cells changed)`);
  const toast = await until(() => { const t = document.querySelector('#bhToast'), r = document.querySelector('#vorschlag .vs-row'); if (!t || !r || !t.classList.contains('on')) return null; const a = t.getBoundingClientRect(), b = r.getBoundingClientRect(); return { text: t.textContent, clear: a.bottom <= b.top || a.top >= b.bottom }; }, null, 8);
  check(!!toast && toast.clear, `the toast stays clear of the row („${toast && toast.text}")`, JSON.stringify(toast));
  // (the picture once the bridge is meshed: no section near it dirty or pending)
  await until(() => { const w = VR.game.world; let n = 0; for (const c of w.cols.values()) { if (Math.abs(c.cx * 16 - 520) > 64 || Math.abs(c.cz * 16 + 1360) > 48) continue; for (const sc of c.sec) if (sc.dirty || sc.pending) n++; } return n === 0 ? true : null; }, null, 40);
  await wait(1200); await shot('vs_built');
  await page.keyboard.press('z');
  let back = false;
  for (let i = 0; i < 60 && !back; i++) { await wait(500); const now = await box(ghost); back = now.every((s, k) => s === before[k]); }
  check(back, 'Z takes it back (the cells as before)');
}
await page.mouse.move(640, 360);
await page.keyboard.press('b');
check(!!(await until(() => !VR.Vorschlag.active && VR.Bauhand.state === 'closed' && !document.querySelector('#vorschlag.on'), null, 10)), 'B plays on: the row and the hand gone');
// a thing that would reach past the view distance: the chip says to go closer (not „the ground is loading" forever)
await ev(() => VR.Bauhand.hold('f:' + VR.Forge.dna('bridge', { l: 120, w: 5, k: 0, r: 0, m: 1 }, 7, 'holz'), { name: 'Brücke 120' }));
const far = await until(() => { const a = VR.Bauhand.ghost, c = document.querySelector('#bhChip'); return a && !a.prep && !a.ok ? { why: a.why, chip: c ? c.textContent : '' } : null; }, null, 60);
check(far && far.why === 'far' && /Sichtweite/.test(far.chip), `a bridge of 120 from here: „${far && far.chip}"`, far && far.why);
await page.keyboard.press('Escape');
// the 🖐 button does what B does (on a touch screen the way in): the row on the spot, again plays on
await until(() => VR.Bauhand.state === 'closed' ? true : null, null, 10);
await lookFrom([562.5, 69.62, -1359.5], [549, 64, -1360]);
await ev(() => document.querySelector('#bhBtn').click());
const viaBtn = await until(() => (VR.Vorschlag.active && document.querySelector('#vorschlag.on') ? true : null), null, 10);
await ev(() => document.querySelector('#bhBtn').click());
const offBtn = await until(() => (!VR.Vorschlag.active && VR.Bauhand.state === 'closed' ? true : null), null, 10);
check(!!viaBtn && !!offBtn, 'the 🖐 button does what B does (the row, and again plays on)', JSON.stringify({ viaBtn, offBtn }));
// 9 is the ★ card: the row goes, the ring opens (the mouse turns the camera while you play — the key is the way there)
await page.keyboard.press('b');
await until(() => (VR.Vorschlag.active ? true : null), null, 10);
await page.keyboard.press('9');
const ring = await until(() => (!VR.Vorschlag.active && VR.Bauhand.state === 'open' && document.querySelector('#bauhand.on') ? true : null), null, 10);
check(!!ring, '9 (★ Meine): the row goes, the ring opens');
await page.keyboard.press('Escape');
check(logs.length === 0, 'no page errors', logs.slice(0, 2).join(' | '));
await browser.close(); srv.kill();
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
