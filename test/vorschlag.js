// Vorschlag-Modus (v0.57, src/main/vorschlag.js): look at a spot, press B — what fits there. In node, on the
// generator's own worlds (seed 3616214791, the owner's):
//  a · the survey names the place: a lake shore (the valley's lake), a hilltop, open land, indoors in Fliederfeld
//  b · the suggestions fit: a bridge as long as the water, a house no wider than the flat ground (+ the lot's slack), a
//      castle only where there is room; indoors furniture only
//  c · deterministic (the same spot and page → the same ids), vast (ten pages of open land: many different things),
//      never the same type twice in a row, every id one the Bauhand can hold (Forge DNA that builds, a villa of the
//      catalogue, a model that exists)
//   node test/vorschlag.js
'use strict';
const V = require('./load_shared.js');
const W = require('../lab/lib/world.js');
require('../src/main/vorschlag.js');
const VS = V.Vorschlag, R = V.R, F = V.F;
let fails = 0;
const check = (ok, msg, info) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (info !== undefined ? '  (' + info + ')' : '')); };
const g = W.gen(3616214791, 23);   // (the owner's world as it is: made at vgen 23 — in a vgen-24 world the rivers move Fliederfeld and the lake)
const get = (x, y, z) => W.block(g, x, y, z);
const sky = (x, y, z) => { if (y < 0 || y > 255) return 15; const c = W.chunk(g, x >> 4, z >> 4); if (!c.light) c.light = V.computeColumnLight(c.blocks, true); return c.light[(y << 8) | ((z & 15) << 4) | (x & 15)] >>> 12; };
const ray = (e, t) => { const dx = t[0] - e[0], dy = t[1] - e[1], dz = t[2] - e[2]; const h = V.PHYS.raycast(get, e[0], e[1], e[2], dx, dy, dz, 140); return h ? { hit: h, look: [dx, dz] } : null; };
const at = (e, t) => { const r = ray(e, t); if (!r) return null; return VS.survey({ get, sky, hit: r.hit, look: r.look }); };

console.log('a · the survey');
// the valley's lake (lab: water from x 514 to 546 at z −1360): from the shore, looking west across it
const shore = at([562.5, 69.62, -1359.5], [549, 64, -1360]);
check(shore && shore.ctx === 'shore' && shore.span >= 12, `by the valley's lake: ${shore && shore.ctx}, the water ${shore && shore.wFrom} ahead, ${shore && shore.span} across`, JSON.stringify(shore && { flat: shore.flat, relief: shore.relief }));
// a hilltop: the highest ground of a stretch of the owner's world, looked at from above
let best = null; for (let x = -400; x <= 400; x += 8) for (let z = -1300; z <= -800; z += 8) { const y = g.surfaceY(x, z); if (!best || y > best[1]) best = [x, y, z]; }
const hill = at([best[0] + 0.5, best[1] + 30, best[2] + 6.5], [best[0] + 0.5, best[1], best[2] + 0.5]);
check(hill && hill.ctx === 'hill', `the highest ground near the town (${best.join(', ')}): ${hill && hill.ctx}`, JSON.stringify(hill && { relief: hill.relief, flat: hill.flat }));
// open land: a flat stretch with nothing built (found by the survey itself)
let open = null;
for (let x = -900; x <= 900 && !open; x += 37) for (let z = -900; z <= 900 && !open; z += 41) {
  const y = g.surfaceY(x, z); if (y <= V.C.SEA + 1) continue;
  const s = at([x + 0.5, y + 12, z + 8.5], [x + 0.5, y, z + 0.5]); if (s && s.ctx === 'open' && s.flat >= 13) open = s;
}
check(!!open, `open land somewhere: ${open ? open.at.join(', ') + ', flat ' + open.flat : 'none found'}`);
// indoors: a floor under a roof in Fliederfeld (an air cell with built ground below and a built ceiling within 6)
let inside = null;
for (let x = 270; x <= 330 && !inside; x++) for (let z = -1070; z <= -1020 && !inside; z++) {
  const top = W.top(g, x, z, 140).y;
  for (let y = top - 1; y > top - 14 && !inside; y--) {
    if (get(x, y, z) || get(x, y + 1, z)) continue;
    const below = get(x, y - 1, z); if (!below || !(R.T.flags[below] & F.SOLID)) continue;
    let ceil = false; for (let k = 2; k <= 6; k++) if (get(x, y + k, z)) { ceil = true; break; }
    if (!ceil || sky(x, y, z) >= 13) continue;
    const s = VS.survey({ get, sky, hit: { x, y: y - 1, z, face: 2 }, look: [1, 0] });
    if (s.ctx === 'indoor') inside = s;
  }
}
check(!!inside, `indoors in Fliederfeld: ${inside ? inside.at.join(', ') : 'none found'}`);

console.log('b · the suggestions fit');
const types = (L) => L.map((c) => c.type);
const sShore = VS.suggest(shore, 0);
const br = sShore.find((c) => c.type === 'bridge');
const P = br && V.Forge.parse(br.id.slice(2));
check(!!br && P.params.l === Math.min(120, Math.max(10, shore.bridge + 3)), `by the lake a bridge from the spot to the far bank + 3 (${P && P.params.l} for ${shore.bridge})`, types(sShore).join(' '));
{ // the far bank is real ground where the bridge says: water just before it, land at it (along the axis the Bauhand lays it)
  const [fx, , fz] = shore.at, lk = [549 - 562.5, -1360 + 1359.5], ax = Math.abs(lk[0]) >= Math.abs(lk[1]);
  const d = ax ? [Math.sign(lk[0]), 0] : [0, Math.sign(lk[1])], top = (t) => W.top(g, fx + d[0] * t, fz + d[1] * t, 140);
  const kindAt = (t) => { const tp = top(t); return tp && tp.s ? (/water/.test(R.types[R.T.type[tp.s]].name) ? 'water' : 'land') : '?'; };
  check(shore.bridge > 0 && kindAt(shore.bridge - 1) === 'water' && kindAt(shore.bridge) === 'land', `the bridge ends on the far bank (${shore.bridge} blocks out: ${kindAt(shore.bridge - 1)} → ${kindAt(shore.bridge)})`);
  // the far bank not loaded yet (a short view distance): no bridge into the unknown
  const r = ray([562.5, 69.62, -1359.5], [549, 64, -1360]);
  const cut = VS.survey({ get, sky, hit: r.hit, look: r.look, loaded: (x) => x > fx - 40 });
  check(cut.bridge === 0 && !VS.suggest(cut, 0).some((c) => c.type === 'bridge') && !VS.suggest(cut, 1).some((c) => c.type === 'bridge'), `the far bank past the loaded land: no bridge (${cut.ctx}, ${types(VS.suggest(cut, 0)).join(' ')})`);
}
const sOpen = open ? VS.suggest(open, 0) : [];
const houses = sOpen.filter((c) => c.type === 'house').map((c) => V.Forge.parse(c.id.slice(2)));
check(houses.length > 0 && houses.every((h) => h.params.w <= open.flat + 4), `open land: houses no wider than the flat ground + 4 (${houses.map((h) => h.params.w).join(', ')} ≤ ${open && open.flat + 4})`, types(sOpen).join(' '));
const castles = [0, 1, 2, 3].flatMap((pg) => VS.suggest(hill, pg)).filter((c) => c.type === 'castle').map((c) => V.Forge.parse(c.id.slice(2)));
check(castles.every((c) => c.params.w <= hill.flat + 8 && c.params.w >= 24), `castles only with room (${castles.length} on the hill, widths ${castles.map((c) => c.params.w).join(', ') || '—'}, flat ${hill.flat})`);
const sIn = inside ? VS.suggest(inside, 0) : [];
check(sIn.length >= 6 && sIn.every((c) => c.type === 'furniture'), `indoors: furniture only (${sIn.length})`, sIn.map((c) => c.id).join(' '));

console.log('c · deterministic, vast, holdable');
check(JSON.stringify(VS.suggest(open, 3)) === JSON.stringify(VS.suggest(open, 3)), 'the same spot and page → the same row');
const ids = new Set(), kinds = new Set(); let twice = 0;
for (let pg = 0; pg < 10; pg++) { const L = VS.suggest(open, pg); L.forEach((c) => { ids.add(c.id); kinds.add(c.type); }); for (let i = 1; i < L.length; i++) if (L[i].type === L[i - 1].type) twice++; }
check(ids.size >= 60 && kinds.size >= 7, `ten pages of open land: ${ids.size} different things of ${kinds.size} kinds`);
check(twice === 0, 'never the same kind twice in a row', twice);
// looking elsewhere in the same kind of place: what is in the hand stays where it is, the rest of the row fits the new spot
{
  const row0 = VS.suggest(open, 0), moved = Object.assign({}, open, { at: [open.at[0] + 64, open.at[1], open.at[2] + 40], flat: 13 });
  const re = VS.refit ? VS.refit(row0, 2, moved, 0) : null, fresh = new Set(VS.suggest(moved, 0).map((c) => c.id));
  const others = re ? re.filter((c, i) => i !== 2) : [];
  const twice2 = re ? re.filter((c, i) => i > 0 && c.type === re[i - 1].type).length : 0;
  check(!!re && re.length === row0.length && re[2].id === row0[2].id && others.every((c) => fresh.has(c.id)) && new Set(re.map((c) => c.id)).size === re.length && twice2 === 0,
    'looked elsewhere (same kind of place): the one in the hand stays, the others fit the new spot', re ? types(re).join(' ') : 'no VS.refit');
}
let bad = [];
for (const s of [shore, hill, open, inside]) for (let pg = 0; pg < 3; pg++) for (const c of VS.suggest(s, pg)) {
  const d = V.Ding ? V.Ding.parse(c.id) : { kind: c.id[0], key: c.id.slice(2) };
  if (!d) { bad.push(c.id); continue; }
  if (d.kind === 'f') { try { const gr = V.Forge.build(d.key); if (!gr || !gr.meta || !(gr.meta.n > 0)) bad.push(c.id); } catch (e) { bad.push(c.id + ' ' + e.message); } }
  else if (d.kind === 'h') { const C = V.VillageGen.plan2.CATALOGUE; if (!C[+d.key]) bad.push(c.id); }
  else if (d.kind === 'm') { if (!V.VM.MODELS[d.key]) bad.push(c.id); }
  else bad.push(c.id);
}
check(bad.length === 0, 'every suggestion is one the Bauhand can hold (Forge DNA that builds, a catalogue villa, a model)', bad.slice(0, 4).join(' | '));
let ms = Infinity;   // (the best of five batches: a busy machine's spikes are not the survey's)
for (let b = 0; b < 5; b++) { const t0 = Date.now(); for (let i = 0; i < 4; i++) at([562.5, 69.62, -1359.5], [549, 64, -1360]); ms = Math.min(ms, (Date.now() - t0) / 4); }
// the game knows each column's highest block (its height map): the survey starts there instead of 28 above the spot —
// the same answer, much faster
const tops = new Map(), LEAF = F.LEAVES || 0;
const top = (x, z) => { const k = x * 65536 + z; let v = tops.get(k); if (v === undefined) { v = W.top(g, x, z, 255, (s) => !!(s && (R.T.flags[s] & (F.SOLID | F.FLUID | LEAF)))).y; tops.set(k, v); } return v; };
const atT = (e, t) => { const r = ray(e, t); return r ? VS.survey({ get, sky, top, hit: r.hit, look: r.look }) : null; };
const same = [[[562.5, 69.62, -1359.5], [549, 64, -1360]], [[best[0] + 0.5, best[1] + 30, best[2] + 6.5], [best[0] + 0.5, best[1], best[2] + 0.5]]].every(([e, t]) => JSON.stringify(at(e, t)) === JSON.stringify(atT(e, t)));
let msT = Infinity;
for (let b = 0; b < 5; b++) { const t0 = Date.now(); for (let i = 0; i < 4; i++) atT([562.5, 69.62, -1359.5], [549, 64, -1360]); msT = Math.min(msT, (Date.now() - t0) / 4); }
check(same && msT < ms * 0.6, `with the height map: the same survey (shore, hill), ${msT.toFixed(1)} ms instead of ${ms.toFixed(1)}`, same ? '' : 'different');
check(ms < 25, `a survey in node: ${ms.toFixed(1)} ms (the game's main thread reads loaded columns, faster)`);
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
