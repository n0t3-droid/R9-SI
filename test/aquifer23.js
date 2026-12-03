// vgen 23 · underground water without walls (gen_overworld.js aquifer / aquiferAt): on 324 chunks in nine-by-nine blocks
// of four seeds (the owner's world among them),
//  a · no fluid under ground stands against air: no water or lava below y 40 with air beside it or under it — inside a
//      chunk and across every border between two chunks of a block (each chunk generated on its own)
//  b · the same count at vgen 22 is not zero (the walls the audit of 3 Dec 2026 found: the test sees them)
//  c · the caves still hold water: the flooded share of the open space from y 11 to 39 is a sane amount
//  d · the time per chunk at vgen 23 stays within a fifth of vgen 22's
//   node test/aquifer23.js
'use strict';
const W = require('../lab/lib/world.js');
const S = W.VR.GEN.S();
let fails = 0;
const check = (ok, msg, info) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (info !== undefined ? '  (' + info + ')' : '')); };
const BLOCKS = [[3616214791, 44, -125], [3616214791, -36, -136], [12345, 10, 10], [20261203, -640, 812]];
const N = 9;
const fluid = (b) => b === S.water || b === S.lava;
function measure(vgen) {
  let walls = 0, wallChunks = 0, borderWalls = 0, water = 0, air = 0, ms = 0;
  for (const [seed, bx, bz] of BLOCKS) {
    const g = W.gen(seed, vgen), C = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const t0 = process.hrtime.bigint(); C.push(g.generate(bx + i, bz + j).blocks); ms += Number(process.hrtime.bigint() - t0) / 1e6; }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const b = C[j * N + i], E = i + 1 < N ? C[j * N + i + 1] : null, Sx = j + 1 < N ? C[(j + 1) * N + i] : null;
      let w = 0;
      for (let y = 5; y < 40; y++) for (let col = 0; col < 256; col++) {
        const bi = (y << 8) | col, v = b[bi], lx = col & 15, lz = col >> 4;
        if (v === 0) air++; else if (v === S.water) water++;
        if (fluid(v)) {
          if (b[bi - 256] === 0 || (lx > 0 && b[bi - 1] === 0) || (lx < 15 && b[bi + 1] === 0) || (lz > 0 && b[bi - 16] === 0) || (lz < 15 && b[bi + 16] === 0)) w++;
        }
        // across the border to the east and to the south (both ways: fluid on either side, air on the other)
        if (lx === 15 && E) { const u = E[bi - 15]; if ((fluid(v) && u === 0) || (fluid(u) && v === 0)) borderWalls++; }
        if (lz === 15 && Sx) { const u = Sx[bi - 240]; if ((fluid(v) && u === 0) || (fluid(u) && v === 0)) borderWalls++; }
      }
      walls += w; if (w) wallChunks++;
    }
  }
  return { walls, wallChunks, borderWalls, flooded: water / Math.max(1, water + air), ms: ms / (BLOCKS.length * N * N) };
}
const v22 = measure(22), v23 = measure(23);
const n = BLOCKS.length * N * N;
console.log(`  · vgen 22: ${v22.walls} walls inside chunks (${v22.wallChunks} of ${n} chunks), ${v22.borderWalls} across borders; flooded ${(v22.flooded * 100).toFixed(1)} %; ${v22.ms.toFixed(1)} ms a chunk`);
console.log(`  · vgen 23: ${v23.walls} walls inside chunks (${v23.wallChunks} of ${n} chunks), ${v23.borderWalls} across borders; flooded ${(v23.flooded * 100).toFixed(1)} %; ${v23.ms.toFixed(1)} ms a chunk`);
console.log('a · vgen 23: no fluid against air under ground');
check(v23.walls === 0, 'inside the chunks', v23.walls);
check(v23.borderWalls === 0, 'across the chunk borders', v23.borderWalls);
console.log('b · vgen 22: the walls are there (the test sees them)');
check(v22.walls > 0 && v22.wallChunks > n * 0.05, `${v22.wallChunks} of ${n} chunks with walls`);
console.log('c · the caves still hold water');
check(v23.flooded > 0.02 && v23.flooded < 0.6, `flooded share ${(v23.flooded * 100).toFixed(1)} % (vgen 22: ${(v22.flooded * 100).toFixed(1)} %)`);
console.log('d · time');
check(v23.ms < v22.ms * 1.2 + 0.5, `${v23.ms.toFixed(1)} ms a chunk (vgen 22: ${v22.ms.toFixed(1)})`);
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
