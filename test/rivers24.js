// vgen 24 · rivers that run downhill (gen_rivers.js): the rivers rise in the hills and run down to the sea, every lake is
// held by its rim and spills into the river below it. Measured on the blocks the game generates, in nine boxes of
// 12 × 12 chunks (the owner's world by Fliederfeld among them), and on the river network over wide land:
//  a · there are rivers above the sea: surface water above sea level in every box
//  b · no river runs uphill: along the centre line of every river, block by block, the water never rises (the network's
//      levels over 8 × 8 km of three seeds, and the generated water in the boxes)
//  c · no water stands against air: no water block with air beside it or under it near a river or in a lake's reach,
//      inside the chunks and across every border between two chunks of a box (each chunk generated on its own)
//  d · every pool spills downhill: each stretch of surface water above the sea at one level (a pool, a lake, a reach of a
//      river between two steps) touches, across at most one step, water lower than itself
//  e · the same chunk is the same in any order: a chunk generated alone and inside its box is byte-identical
//  f · the time per chunk at vgen 24 stays within a fifth of vgen 23's once a generator has its land about it (a box after
//      a box beside it: the network of an area is built once — the first box of a new generator pays it, reported)
//   node test/rivers24.js
'use strict';
const W = require('../lab/lib/world.js');
const VR = W.VR, S = VR.GEN.S(), SEA = VR.C.SEA;
let fails = 0;
const check = (ok, msg, info) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (info !== undefined ? '  (' + info + ')' : '')); };
// (Fliederfeld's town among lakes, and in four seeds the boxes of 12 × 12 chunks with the most rivers and lakes away from
//  the Heartland — lab: the network's segments and lake tiles per box)
const BOXES = [[3616214791, 10, -80], [3616214791, 80, -52], [3616214791, 92, 104], [777, -112, 32], [777, 140, 104], [12345, -100, -136], [12345, 128, 20], [20261204, 80, -100], [20261204, -148, 8]];
const N = 12;
const solid = (b) => !!(b && (VR.R.T.flags[b] & VR.F.SOLID));

// the water top of a column (the highest water block under open sky, or -1): from the top down, past air and plants
function surfaceWater(get, x, z) {
  for (let y = 200; y > 1; y--) {
    const b = get(x, y, z);
    if (b === S.water) return y;
    if (b === S.ice || b === S.packed) return y;   // (a frozen river or lake: its ice is its top, frozen through where it is shallow)
    if ((solid(b) && !W.leaves(b)) || b === S.lava) return -1;   // (a crown over the river hides nothing)
  }
  return -1;
}

function box(seed, vgen, bx, bz) {
  const g = W.gen(seed, vgen), C = new Map();
  let ms = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const t0 = process.hrtime.bigint();
    C.set((bx + i) + ',' + (bz + j), g.generate(bx + i, bz + j).blocks);
    ms += Number(process.hrtime.bigint() - t0) / 1e6;
  }
  const x0 = bx * 16, z0 = bz * 16, x1 = x0 + N * 16 - 1, z1 = z0 + N * 16 - 1;
  const get = (x, y, z) => { if (x < x0 || x > x1 || z < z0 || z > z1 || y < 0 || y > 255) return -1; return C.get((x >> 4) + ',' + (z >> 4))[(y << 8) | ((z & 15) << 4) | (x & 15)]; };
  return { g, C, get, x0, z0, x1, z1, ms: ms / (N * N) };
}

const RV = () => VR.Rivers;
const res = { above: [], uphillNet: 0, netSteps: 0, netSegs: 0, uphill: 0, steps: 0, walls: 0, wallAt: [], pools: 0, dryAt: [], dry: 0, same: true, ms23: 0, ms24: 0, warm23: 0, warm24: 0 };

// b (the network): the levels of every river over 8 × 8 km of three seeds, walked along each segment and across each join
for (const seed of [3616214791, 777, 20261204]) {
  const g = W.gen(seed, 24), net = RV() && RV().on(g) ? RV().net(g) : null;
  if (!net) continue;
  for (const sg of net.segmentsIn(-4096, -4096, 4096, 4096)) {
    res.netSegs++;
    for (let k = 1; k < sg.lv.length; k++) { res.netSteps++; if (Math.floor(sg.lv[k] + 0.5) > Math.floor(sg.lv[k - 1] + 0.5)) res.uphillNet++; }
    const nx = sg.next;   // the segment it flows into (none at the sea)
    if (nx && Math.floor(nx.lv[0] + 0.5) > Math.floor(sg.lv[sg.lv.length - 1] + 0.5)) res.uphillNet++;
  }
}

for (const [seed, bx, bz] of BOXES) {
  const B23 = box(seed, 23, bx, bz), B = box(seed, 24, bx, bz);
  res.ms23 += B23.ms / BOXES.length; res.ms24 += B.ms / BOXES.length;
  const { get, x0, z0, x1, z1 } = B;
  // the rivers' reach: within 6 of a river's bank or where a lake may stand — with the level expected there (a sky isle's
  // pool over it is not taken for the river, and a bridge, a rail or a crown over the river hides nothing)
  const net = RV() && RV().on(B.g) ? RV().net(B.g) : null;
  const zone = new Uint8Array(N * 16 * N * 16), zlv = new Int16Array(N * 16 * N * 16).fill(-1), Q = {};
  if (net) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const q = net.query(x, z, Q), lk = net.lakeAt(x, z, 255), k = (z - z0) * N * 16 + (x - x0);
    if (q && q.d < q.hw + 6) { zone[k] = 1; zlv[k] = q.top; }
    if (lk >= 0) { zone[k] = 1; zlv[k] = Math.max(zlv[k], lk); }
  }
  // a · surface water above the sea (in the reach: the highest water or ice from 2 over the expected level down)
  const top = new Int16Array(N * 16 * N * 16).fill(-1);
  let above = 0;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const k = (z - z0) * N * 16 + (x - x0);
    let y = -1;
    if (zone[k]) { for (let yy = zlv[k] + 2; yy >= zlv[k] - 4; yy--) { const b = get(x, yy, z); if (b === S.water || b === S.ice || b === S.packed) { y = yy; break; } if (solid(b) && yy <= zlv[k]) break; } }
    else y = surfaceWater(get, x, z);
    top[k] = y; if (y > SEA) above++;
  }
  res.above.push(above);
  // b · the generated water along the network's centre lines, block by block (columns without water — a step's rock —
  //     are skipped; the water after them must not stand higher than before)
  if (net) for (const sg of net.segmentsIn(x0, z0, x1, z1)) {
    let last = Infinity;
    const P = sg.pts;
    for (let k = 1; k < P.length; k++) {
      const [ax, az] = P[k - 1], [cx, cz] = P[k], n = Math.max(1, Math.ceil(Math.hypot(cx - ax, cz - az)));
      for (let s = 0; s < n; s++) {
        const x = Math.round(ax + (cx - ax) * s / n), z = Math.round(az + (cz - az) * s / n);
        if (x < x0 || x > x1 || z < z0 || z > z1) { last = Infinity; continue; }
        const y = top[(z - z0) * N * 16 + (x - x0)];
        if (y < 0) continue;
        res.steps++;
        if (y > last) res.uphill++;
        last = y;
      }
    }
  }
  // c · water against air in the rivers' reach, from 16 under its level to 2 over it (a sky isle's waterfall stands in the
  //     air by design), inside the box (borders included: get reads the neighbour chunk)
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const k = (z - z0) * N * 16 + (x - x0);
    if (!zone[k]) continue;
    for (let y = Math.max(5, zlv[k] - 16); y <= zlv[k] + 2; y++) {
      if (get(x, y, z) !== S.water) continue;
      if (get(x, y - 1, z) === 0 || get(x - 1, y, z) === 0 || get(x + 1, y, z) === 0 || get(x, y, z - 1) === 0 || get(x, y, z + 1) === 0) { res.walls++; if (res.wallAt.length < 6) res.wallAt.push([x, y, z].join(',')); }
    }
  }
  // d · pools: four-connected surface water at one level above the sea; a pool not touching the box's edge must touch,
  //     within two blocks (one step of rock between), surface water lower than itself
  const W16 = N * 16, seen = new Uint8Array(W16 * W16);
  for (let k = 0; k < W16 * W16; k++) {
    if (seen[k] || top[k] <= SEA || !zone[k] || top[k] > zlv[k] + 2) continue;
    const lv = top[k], q = [k]; seen[k] = 1; let edge = false, out = false;
    for (let h = 0; h < q.length; h++) {
      const c = q[h], cx = c % W16, cz = (c / W16) | 0;
      if (cx === 0 || cz === 0 || cx === W16 - 1 || cz === W16 - 1) edge = true;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        const nx = cx + dx, nz = cz + dz; if (nx < 0 || nz < 0 || nx >= W16 || nz >= W16) continue;
        const nk = nz * W16 + nx, t = top[nk];
        if (t >= 0 && t < lv) out = true;
        if (Math.abs(dx) + Math.abs(dz) === 1 && t === lv && !seen[nk]) { seen[nk] = 1; q.push(nk); }
      }
    }
    if (edge) continue;
    res.pools++;
    if (!out) { res.dry++; if (res.dryAt.length < 6) res.dryAt.push([x0 + k % W16, lv, z0 + ((k / W16) | 0)].join(',')); }
  }
  // e · one chunk of the box (one with river water above the sea if there is one) generated alone by a fresh generator
  let pick = null;
  for (let k = 0; k < W16 * W16 && !pick; k++) if (top[k] > SEA) pick = [(x0 + k % W16) >> 4, (z0 + ((k / W16) | 0)) >> 4];
  if (pick) { const lone = W.gen(seed, 24).generate(pick[0], pick[1]).blocks, inBox = B.C.get(pick[0] + ',' + pick[1]); for (let i = 0; i < lone.length; i++) if (lone[i] !== inBox[i]) { res.same = false; break; } }
}

// f · time: a box beside a first one, the same generator (three seeds), at both versions
for (const [seed, bx, bz] of [[12345, -100, -136], [777, -112, 32], [20261204, 80, -100]]) for (const v of [23, 24]) {
  const g = W.gen(seed, v);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) g.generate(bx + i, bz + j);
  const t0 = process.hrtime.bigint();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) g.generate(bx + N + i, bz + j);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / (N * N) / 3;
  if (v === 23) res.warm23 += ms; else res.warm24 += ms;
}
console.log(`  · surface water above the sea per box: ${res.above.join(', ')} columns`);
console.log(`  · the network: ${res.netSegs} river segments, ${res.netSteps} steps of level, ${res.uphillNet} uphill`);
console.log(`  · the generated rivers: ${res.steps} blocks along the centre lines, ${res.uphill} uphill; ${res.walls} water blocks against air; ${res.pools} pools, ${res.dry} without a way down`);
if (res.wallAt.length) console.log('    walls at ' + res.wallAt.join('  '));
if (res.dryAt.length) console.log('    pools without a way down at ' + res.dryAt.join('  '));
console.log(`  · time: vgen 23 ${res.warm23.toFixed(1)} ms a chunk, vgen 24 ${res.warm24.toFixed(1)} ms (a fresh generator's first box: ${res.ms23.toFixed(1)} and ${res.ms24.toFixed(1)} ms — the land about it is planned once)`);
console.log('a · rivers above the sea');
check(res.above.every((a) => a > 200), 'surface water above sea level in every box', res.above.join(' '));
console.log('b · no river runs uphill');
check(res.netSegs > 200 && res.uphillNet === 0, 'the network: the level never rises along a river or at a join', `${res.uphillNet} of ${res.netSteps}`);
check(res.steps > 500 && res.uphill === 0, 'the generated water never rises along a river', `${res.uphill} of ${res.steps}`);
console.log('c · no water stands against air');
check(res.walls === 0, 'inside the chunks and across their borders', res.walls);
console.log('d · every pool spills downhill');
check(res.pools > 20 && res.dry === 0, 'each pool above the sea has water below it within a step', `${res.dry} of ${res.pools}`);
console.log('e · any order');
check(res.same, 'a chunk alone is the chunk in its box');
console.log('f · time');
check(res.warm24 < res.warm23 * 1.2 + 0.5, `${res.warm24.toFixed(1)} ms a chunk (vgen 23: ${res.warm23.toFixed(1)})`);
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
