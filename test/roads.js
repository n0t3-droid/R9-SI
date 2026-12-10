// v0.75 · Landstraßen (src/shared/gen_roads.js, vgen 26): the country roads between the villages.
//  a · vgen 25 is untouched: no roads, its chunks the same as without the roads module (R9_SKIP=gen_roads, a second run)
//  b · vgen 26: most neighbouring villages are linked (two seeds)
//  c · every line: steps within the grade, points a block apart, never under the water clearance in the open
//  d · the chunks: asphalt (or its paint) on the road's height along the line, room above it, no tree over the carriageway
//  e · bridges: a deck where the line is bridged, the white lines on it
//  f · the villages lay a street to their gates: most road ends meet a street at its height
//  g · where a sky rail crosses a road, no pillar stands on the road (the viaduct spans over it)
//   node test/roads.js
'use strict';
const { execFileSync } = require('child_process');
if (process.argv[2] === '--hash') {   // (the child run for a: a vgen-25 chunk hash, with or without gen_roads)
  const W = require('../lab/lib/world.js'), g = W.gen(4242, 25), VG = W.VR.VillageGen, s = W.findSite(g, { r: 2500, near: g.findSpawn() });
  let h = 2166136261 >>> 0;
  const R0 = VG.siteRad(g, s) + 24;
  for (const [dx, dz] of [[R0, 0], [-R0, 0], [0, R0], [0, -R0], [R0 * 0.7, R0 * 0.7], [0, 0]]) {
    const o = W.chunk(g, Math.floor((s.x + dx) / 16), Math.floor((s.z + dz) / 16));
    for (let i = 0; i < o.blocks.length; i += 7) { h ^= o.blocks[i]; h = Math.imul(h, 16777619) >>> 0; }
  }
  console.log(h.toString(16)); process.exit(0);
}
const W = require('../lab/lib/world.js'), VR = W.VR, RD = VR.RoadGen, VG = VR.VillageGen, SEA = VR.C.SEA;
let fails = 0;
const check = (ok, msg, info) => { if (!ok) { fails++; console.log('  ✗ ' + msg + (info ? '  — ' + info : '')); } else console.log('  ✓ ' + msg + (info ? '  (' + info + ')' : '')); };

// ---- a
{
  const g25 = W.gen(4242, 25);
  const on25 = RD.on(g25);
  const run = (env) => execFileSync(process.execPath, [__filename, '--hash'], { env: Object.assign({}, process.env, env), encoding: 'utf8' }).trim();
  const h1 = run({}), h2 = run({ R9_SKIP: 'gen_roads,road_blocks' });
  check(!on25 && h1 === h2, 'a · vgen 25 untouched: no roads, its chunks as without the roads module', 'hash ' + h1 + (h1 === h2 ? '' : ' vs ' + h2));
}

// ---- b, c, f: the lines round the spawn of two worlds
const worlds = [];
for (const seed of [4242, 3616214791]) {
  const g = W.gen(seed, 26), sp = g.findSpawn(), CELL = VG.cell(g), ci = Math.floor(sp[0] / CELL), cj = Math.floor(sp[2] / CELL);
  const links = new Map();
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const s = VG.site(g, ci + di, cj + dj); if (!s) continue; for (const lk of RD.out(g, s)) links.set(lk.key, lk); }
  const t0 = Date.now(), lines = [];
  for (const lk of links.values()) { const Ln = RD.line(g, lk); if (Ln) lines.push([lk, Ln]); }
  worlds.push({ seed, g, links, lines, ms: (Date.now() - t0) / Math.max(1, links.size) });
}
{
  const nL = worlds.reduce((a, w) => a + w.links.size, 0), nOk = worlds.reduce((a, w) => a + w.lines.length, 0);
  check(nOk >= nL * 0.7 && nOk >= 10, 'b · most neighbouring villages linked by a road', nOk + '/' + nL + ' links · ' + worlds.map((w) => Math.round(w.ms) + ' ms').join(' / ') + ' a line (with the villages\' plans)');
}
{
  const bad = [];
  let pts = 0;
  for (const w of worlds) for (const [lk, Ln] of w.lines) {
    for (let i = 1; i < Ln.n; i++) {
      pts++;
      const dh = Math.abs(Ln.H[i] - Ln.H[i - 1]), dd = Math.hypot(Ln.pos[2 * i] - Ln.pos[2 * i - 2], Ln.pos[2 * i + 1] - Ln.pos[2 * i - 1]);
      if (dh > RD.GRADE + 1e-4) { bad.push(lk.key + ' grade ' + dh.toFixed(3) + ' @' + i); break; }
      if (dd > 1.05) { bad.push(lk.key + ' gap ' + dd.toFixed(2) + ' @' + i); break; }
      if (Ln.H[i] < SEA + 1 - 1e-3) { bad.push(lk.key + ' under the sea @' + i); break; }
    }
  }
  check(!bad.length, 'c · every line: steps within the 11 % grade, a point every block, over the sea', bad.length ? bad.slice(0, 3).join(' | ') : pts + ' steps');
}
// ---- d, e: the chunks along the lines
{
  const T = RD.tables(), R = VR.R, nm = (s) => (s ? R.types[R.T.type[s]].name : 'air');
  let n = 0, road = 0, room = 0, trees = 0, br = 0, deck = 0, lines = 0;
  const miss = [];
  for (const w of worlds) for (const [lk, Ln] of w.lines.slice(0, 5)) {
    for (let i = 40; i < Ln.n - 40; i += Math.max(7, Math.floor(Ln.n / 30))) {
      const x = Math.floor(Ln.pos[2 * i]), z = Math.floor(Ln.pos[2 * i + 1]), y = Math.round(Ln.H[i]);
      if (VG.near(w.g, x, z, 4)) continue;   // (inside a place the village's own blocks may stand)
      const s = W.block(w.g, x, y, z);
      if (Ln.bridge[i]) { br++; if (s === T.ASPH || s === T.LINE) { const below = W.block(w.g, x, y - 1, z); if (below === T.DECK) deck++; } continue; }
      n++;
      if (s === T.ASPH || s === T.LINE) road++; else if (miss.length < 4) miss.push(lk.key + '@' + i + ' ' + nm(s));
      if (!W.block(w.g, x, y + 1, z) && !W.block(w.g, x, y + 2, z)) room++;
      for (let yy = y + 1; yy <= y + 8; yy++) { const t = W.block(w.g, x, yy, z); if (t && (W.leaves(t) || W.isLog(t))) { trees++; break; } }
    }
    lines++;
  }
  check(n > 60 && road >= n * 0.9 && room >= n * 0.9 && trees === 0, 'd · asphalt on the line\'s height, room above it, no tree over the road', road + '/' + n + ' asphalt, ' + room + ' with room, ' + trees + ' trees · ' + lines + ' lines' + (miss.length ? ' · e.g. ' + miss.join(', ') : ''));
  check(br === 0 || deck >= br * 0.8, 'e · a bridge: asphalt on a stone deck', deck + '/' + br + ' bridged samples');
}
// ---- f: the street ends
{
  let ends = 0, met = 0;
  const off = [];
  for (const w of worlds) for (const [lk, Ln] of w.lines) {
    for (const [s, i] of [[lk.a, 0], [lk.b, Ln.n - 1]]) {
      const plan = W.plan(w.g, s); if (!plan) continue;
      const x = Ln.pos[2 * i], z = Ln.pos[2 * i + 1];
      let best = 1e9, by = 0;
      for (const r of plan.roads) for (const p of r) { const d = Math.hypot(p[0] + 0.5 - x, p[2] + 0.5 - z); if (d < best) { best = d; by = p[1]; } }
      ends++;
      if (best <= 3 && Math.abs(by - (Ln.H[i] + 1)) <= 1) met++; else if (off.length < 4) off.push(s.name + ' ' + best.toFixed(0) + ' blocks');
    }
  }
  check(ends > 10 && met >= ends * 0.6, 'f · the road ends meet the villages\' streets at their height', met + '/' + ends + (off.length ? ' · apart: ' + off.join(', ') : ''));
}
// ---- g: rails over roads
{
  const RG = VR.RailGen;
  let cross = 0, blocked = 0, spots = 0; const where = [];
  for (const w of worlds) {
    const rails = new Map();
    for (const [lk] of w.lines) for (const s of [lk.a, lk.b]) for (const rl of RG.linksOf(w.g, s)) if (!rails.has(rl.key)) rails.set(rl.key, RG.line(w.g, rl));
    for (const [lk, Ln] of w.lines) for (const R0 of rails.values()) {
      if (!R0) continue;
      for (let i = 0; i < Ln.n; i += 2) {
        const x = Ln.pos[2 * i], z = Ln.pos[2 * i + 1];
        let hit = -1; for (let k = 0; k < R0.pts.length; k += 1) if (Math.abs(R0.pts[k][0] - x) < 1.5 && Math.abs(R0.pts[k][1] - z) < 1.5) { hit = k; break; }
        if (hit < 0 || R0.Y[hit] < Ln.H[i] + 5) continue;
        cross++;
        for (let k = Math.max(0, hit - 8); k <= Math.min(R0.pts.length - 1, hit + 8); k++) if (k % 10 === 0 && Math.hypot(R0.pts[k][0] - x, R0.pts[k][1] - z) < 6) spots++;   // (where a pillar would have stood)
        const y0 = Math.round(Ln.H[i]);
        // (the viaduct's pillar stuff over the carriageway)
        for (let dw = -3; dw <= 3; dw++) {
          const tx = Ln.pos[2 * Math.min(Ln.n - 1, i + 1)] - x, tz = Ln.pos[2 * Math.min(Ln.n - 1, i + 1) + 1] - z, tl = Math.hypot(tx, tz) || 1;
          const qx = Math.floor(x - tz / tl * dw), qz = Math.floor(z + tx / tl * dw);
          for (let y = y0 + 1; y <= y0 + 3; y++) { const b = W.block(w.g, qx, y, qz); if (b && /stone_bricks|vx_tech_white/.test(W.name(b))) { blocked++; if (where.length < 3) where.push(lk.key + ' ' + qx + ',' + y + ',' + qz + ' ' + W.name(b)); y = 999; dw = 99; } }
        }
        i += 12;
      }
    }
  }
  check(blocked === 0, 'g · a sky rail over a road: no pillar on the road', cross + ' crossings, ' + spots + ' pillar spots kept free' + (where.length ? ' · ' + where.join(' | ') : ''));
}
console.log(fails ? 'FAILED ' + fails : 'ALL OK');
process.exit(fails ? 1 : 0);
