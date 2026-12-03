// vgen 23 · the towns fit the ground (gen_village.js T23): the owner's Fliederfeld and the nearest places of two more seeds,
// planned at vgen 22 and at vgen 23 (VR.VillageGen's plan: its roads as [x, y, z] polylines, its buildings' boxes):
//  a · no road runs through water as a trench (a road surface at or below the sea); a crossing is a causeway of at most
//      16 blocks (6 of the plan's points, which keep every third)
//  b · no road climbs more than a block a step
//  c · the roads keep to the ground: a road surface more than 4 above or 3 below the ground is rare (the plaza's
//      approach and the junctions excepted: under 2 % of points)
//  d · no house floor stands more than 8 above the lowest ground under its walls (vgen 22: up to 49, on a sky isle's road)
//  e · the towns keep their houses: at least 60 % of vgen 22's buildings per town
//   node test/towns23.js
'use strict';
const W = require('../lab/lib/world.js');
const SEA = W.VR.C.SEA;
let fails = 0;
const check = (ok, msg, info) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (info !== undefined ? '  (' + info + ')' : '')); };
const SPECS = [[3616214791, 294, -1044, 60, 1], [777, 0, 0, 2000, 3], [12345, 0, 0, 2000, 3]];
function stats(vgen) {
  const out = [];
  for (const [seed, ax, az, r, n] of SPECS) {
    const g = W.gen(seed, vgen), S = (x, z) => g.surfaceY(x, z);
    const sites = W.sitesNear(g, ax, az, r).slice(0, n);
    for (const site of sites) {
      const p = W.plan(g, site);
      let wet = 0, trench = 0, run = 0, maxRun = 0, steep = 0, off = 0, pts = 0, maxLift = 0, liftAt = null;
      for (const road of p.roads || []) {
        const P = road.pts || road; if (!Array.isArray(P)) continue;
        run = 0;
        for (let i = 0; i < P.length; i++) {
          const [x, y, z] = P[i], gy = S(x, z), dv = (y - 1) - Math.max(gy, SEA + 1); pts++;   // (over water the ground is the waterline + 1: a causeway's deck)
          if (gy <= SEA + 1) { wet++; run++; if (run > maxRun) maxRun = run; } else run = 0;
          if (gy <= SEA + 1 && y - 1 <= SEA) trench++;
          if (dv > 4 || dv < -3) off++;
          if (i) { const [px, py, pz] = P[i - 1], h = Math.ceil(Math.hypot(x - px, z - pz)); if (h > 0 && Math.abs(y - py) > h) steep++; }   // (the plan keeps every third point: a block a step allows as many blocks as the points lie apart)
        }
      }
      const blds = [...(p.homes || []), ...(p.work || []), ...(p.lots || [])].filter((b) => b.box);
      for (const b of blds) {
        const [x0, y0, z0, x1, , z1] = b.box.map((v, i) => (i === 1 || i === 4 ? v : i < 3 ? v + 1 : v - 1));   // (the box holds the yard's ring: the walls stand one in)
        const mn = Math.min(S(x0, z0), S(x1, z0), S(x0, z1), S(x1, z1), S((x0 + x1) >> 1, (z0 + z1) >> 1));
        if (y0 - mn > maxLift) { maxLift = y0 - mn; liftAt = [(x0 + x1) >> 1, y0, (z0 + z1) >> 1]; }
      }
      out.push({ seed, name: site.name, wet, trench, maxRun, steep, off, pts, maxLift, liftAt, blds: blds.length });
    }
  }
  return out;
}
const A = stats(22), B = stats(23);
for (let i = 0; i < B.length; i++) {
  const a = A[i], b = B[i];
  console.log(`  · ${b.seed} ${b.name}: road points over water ${a.wet} → ${b.wet} (as a trench ${a.trench} → ${b.trench}, longest crossing ${a.maxRun} → ${b.maxRun} points), steps > 1 ${a.steep} → ${b.steep}, off the ground ${a.off}/${a.pts} → ${b.off}/${b.pts}, highest floor over the ground ${a.maxLift} → ${b.maxLift}, buildings ${a.blds} → ${b.blds}`);
}
check(B.every((b) => b.trench === 0 && b.maxRun <= 6), 'a · no road as a trench through water; crossings short causeways', B.map((b) => `${b.trench}/${b.maxRun}`).join(' '));
check(B.every((b) => b.steep === 0), 'b · no road steeper than a block a step', B.map((b) => b.steep).join(' '));
check(B.every((b) => b.off <= Math.max(2, b.pts * 0.02)), 'c · the roads keep to the ground', B.map((b) => `${b.off}/${b.pts}`).join(' '));
check(B.every((b) => b.maxLift <= 8), 'd · no floor more than 8 above the ground', B.map((b) => b.maxLift).join(' '));
check(B.every((b, i) => b.blds >= A[i].blds * 0.6), 'e · the towns keep most of their buildings', B.map((b, i) => `${A[i].blds}→${b.blds}`).join(' '));
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
