// v0.60 · the rivers' current (gen_rivers.js RV.flow → the column's flow bytes → the mesher → the water shader): a river's
// still water shows which way it runs. Measured in four boxes of 6 × 6 chunks with rivers (vgen 24):
//  a · every column of a river's channel gets the current, no lake and no sea does (a column is a river's where the chunk
//      put water and the network's query lies inside the river's width; still water anywhere else has no flow byte)
//  b · the current runs downstream: 3 blocks along its way, the river's level is never higher (on 99 % of the columns —
//      a bend can carry the step a block over to the neighbouring reach)
//  c · fast water lies by the steps: every column within 2 blocks of a step (a river's surface one block or more higher
//      beside it) is fast, and most of a calm reach is not
//  d · the tints come with it for a saved column too: g.tints(cx, cz) (the worker's relight) gives the same bytes as the
//      chunk's generation
//  e · nothing of the world changes: the chunks' blocks at vgen 24 are the same with and without the current
//  f · the mesher turns a flowing column's top into running water (kind 6) on its course, a still one stays water (kind 1)
//   node test/riverflow.js
'use strict';
const W = require('../lab/lib/world.js');
const VR = W.VR, S = VR.GEN.S();
let fails = 0;
const check = (ok, msg, info) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (info !== undefined ? '  (' + info + ')' : '')); };
const BOXES = [[3616214791, 80, -52], [777, 140, 104], [12345, 128, 20], [20261204, -148, 8]];
const N = 6;
const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

let riverCols = 0, flowCols = 0, strayFlow = 0, down = 0, downOk = 0, nearStep = 0, nearStepFast = 0, calm = 0, calmFast = 0, relightSame = 0, relightAll = 0;
for (const [seed, bx, bz] of BOXES) {
  const g = W.gen(seed, 24), net = VR.Rivers.net(g);
  const cols = new Map();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) cols.set((bx + i) + ',' + (bz + j), g.generate(bx + i, bz + j));
  const top = (x, z) => {   // the highest water block of a column in the box (-1: none or outside)
    const c = cols.get((x >> 4) + ',' + (z >> 4)); if (!c) return -2;
    const col = ((z & 15) << 4) | (x & 15);
    for (let y = 200; y > 1; y--) { const b = c.blocks[(y << 8) | col]; if (b === S.water) return y; if (b && b !== S.water && (VR.R.T.flags[b] & VR.F.SOLID)) return -1; }
    return -1;
  };
  const flowAt = (x, z) => { const c = cols.get((x >> 4) + ',' + (z >> 4)); return c && c.tints.flow ? c.tints.flow[((z & 15) << 4) | (x & 15)] : 0; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const cx = bx + i, cz = bz + j, c = cols.get(cx + ',' + cz);
    // d · the relight's tints
    const t2 = g.tints(cx, cz);
    relightAll++;
    if ((!c.tints.flow && !t2.flow) || (c.tints.flow && t2.flow && Buffer.compare(Buffer.from(c.tints.flow), Buffer.from(t2.flow)) === 0)) relightSame++;
    for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
      const x = cx * 16 + lx, z = cz * 16 + lz, t = top(x, z), f = flowAt(x, z);
      if (t < 0) continue;   // (no water: a step's rock, a frozen river's ice — a flow byte there draws nothing)
      const q = net.query(x, z, {});
      const river = q && q.d < q.hw;
      if (river) { riverCols++; if (f & 0x80) flowCols++; } else if (f) strayFlow++;
      if (!(f & 0x80)) continue;
      // b · downstream
      const d = DIRS[f & 7], x3 = x + d[0] * 3, z3 = z + d[1] * 3, t3 = top(x3, z3);
      if (t3 >= 0) { down++; if (t3 <= t) downOk++; }
      // c · by a step
      let step = false;
      for (let oz = -2; oz <= 2 && !step; oz++) for (let ox = -2; ox <= 2; ox++) { const tn = top(x + ox, z + oz); if (tn >= 0 && Math.abs(tn - t) >= 1) { step = true; break; } }
      if (step) { nearStep++; if (f & 8) nearStepFast++; }
      else if (q.hw >= 3.5) { calm++; if (f & 8) calmFast++; }
    }
  }
}
console.log('river flow (vgen 24, ' + BOXES.length + ' boxes of ' + N + ' × ' + N + ' chunks)');
check(riverCols > 500 && flowCols === riverCols && strayFlow === 0, 'a · every river column has the current, no lake or sea column', flowCols + ' / ' + riverCols + ' river columns, ' + strayFlow + ' others');
check(down > 400 && downOk / down >= 0.99, 'b · the current runs downstream (3 blocks on, never higher)', downOk + ' / ' + down);
check(nearStep > 20 && nearStepFast / nearStep >= 0.9, 'c · fast water by the steps', nearStepFast + ' / ' + nearStep + ' by a step fast; ' + calmFast + ' / ' + calm + ' of the calm reaches');
check(calm > 100 && calmFast / calm < 0.5, 'c · … and most of a calm reach is calm', calmFast + ' / ' + calm);
check(relightSame === relightAll, 'd · a saved column gets the same current (g.tints)', relightSame + ' / ' + relightAll);

// e · the blocks are the vgen-24 blocks: the hashes test/vgen_keep.json keeps for vgen 24, if it keeps them; else the
//     blocks of a chunk with RV.flow switched off
{
  const g = W.gen(777, 24), keep = VR.Rivers.flow;
  const a = g.generate(141, 105).blocks.slice();
  VR.Rivers.flow = () => null;
  const g2 = W.gen(777, 24), b = g2.generate(141, 105).blocks;
  VR.Rivers.flow = keep;
  check(Buffer.compare(Buffer.from(a.buffer), Buffer.from(b.buffer)) === 0, 'e · the blocks are the same with and without the current');
}

// f · the mesher: a padded section of still water with a flow byte → kind 6 on its course; without → kind 1
{
  const PS = 20, PSS = PS * PS, PAD = 2;
  const blocks = new Uint16Array(PS * PS * PS), light = new Uint16Array(PS * PS * PS).fill(0xf000);
  for (let y = 0; y < 8; y++) for (let z = 0; z < PS; z++) for (let x = 0; x < PS; x++) blocks[(y + PAD) * PSS + z * PS + x] = y < 4 ? S.stone : S.water;
  const tint = new Uint16Array(PS * PS).fill(0x1234);
  const flow = new Uint8Array(256); flow.fill(0x80 | 2 | 8);   // +z, fast
  const job = (fl) => ({ blocks: blocks.slice(), light: light.slice(), grass: tint.slice(), foliage: tint.slice(), water: tint.slice(), flow: fl, sy: 0, ox: 0, oz: 0, fancyLeaves: true, smooth: true });
  const kinds = (r) => { const a = r.trans, out = { k1: 0, k6: 0, rot: new Set(), fast: 0 }; if (!a) return out; for (let o = 0; o + 7 < a.length; o += 8) { const k = (a[o + 5] >> 8) & 7, face = a[o + 5] & 7; if (face !== 2) continue; if (k === 1) out.k1++; if (k === 6) { out.k6++; out.rot.add((a[o + 3] >> 12) & 3); if ((a[o + 3] >> 15) & 1) out.fast++; } } return out; };
  const r1 = kinds(VR.meshSection(job(flow))), r0 = kinds(VR.meshSection(job(null)));
  check(r1.k6 > 0 && r1.k1 === 0 && r1.rot.size === 1 && r1.rot.has(2) && r1.fast === r1.k6, 'f · the mesher: a river column runs on its course (kind 6, +z, fast)', JSON.stringify({ k6: r1.k6, k1: r1.k1, rot: [...r1.rot] }));
  check(r0.k6 === 0 && r0.k1 > 0, 'f · … still water without the current stays still (kind 1)', JSON.stringify({ k6: r0.k6, k1: r0.k1 }));
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
