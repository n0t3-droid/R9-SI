// Old worlds stay as they were: a world keeps the generator version it was made with (meta.vgen), so a change behind a new
// vgen must leave every chunk of the older versions byte-identical. This test hashes the blocks of fixed chunks for
// vgen 20 to 23 (the owner's world by Fliederfeld, its valley lake and cave country, a town and open land in two other
// seeds, and chunks far out) and compares them with the hashes recorded before the vgen-23 and vgen-24 work.
//   node test/vgen_keep.js            check against test/vgen_keep.json
//   node test/vgen_keep.js --write    record the baseline (only on a tree whose generator is known good)
'use strict';
const fs = require('fs');
const path = require('path');
const W = require('../lab/lib/world.js');
const FILE = path.join(__dirname, 'vgen_keep.json');
const WRITE = process.argv.includes('--write');
const fnv = (h, a) => { for (let i = 0; i < a.length; i++) { h ^= a[i] & 0xffff; h = Math.imul(h, 16777619) >>> 0; h ^= (a[i] >>> 16) & 0xffff; h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };
// [seed, chunk x, chunk z]: Fliederfeld's centre and edge, the valley lake, cave and aquifer country under the hills, a
// coast, a village in seed 777 and one in 12345, open land and chunks far out
const SPOTS = [
  [3616214791, 18, -66], [3616214791, 21, -65], [3616214791, 33, -85], [3616214791, 34, -85], [3616214791, 48, -121],
  [3616214791, 76, -60], [3616214791, -34, -133], [3616214791, -9, -60], [3616214791, 0, 0], [3616214791, 600, -900],
  [777, 20, -60], [777, 0, 0], [777, -300, 410],
  [12345, 0, 0], [12345, -45, -66], [12345, 1200, 75],
];
const VGENS = [20, 21, 22, 23];
const got = {};
let n = 0;
const t0 = Date.now();
for (const v of VGENS) {
  const gens = new Map();
  for (const [seed, cx, cz] of SPOTS) {
    let g = gens.get(seed); if (!g) { g = W.gen(seed, v); gens.set(seed, g); }
    const c = W.chunk(g, cx, cz);
    got[`${v}:${seed}:${cx},${cz}`] = fnv(2166136261, c.blocks).toString(16);
    n++;
  }
}
if (WRITE) {
  fs.writeFileSync(FILE, JSON.stringify(got, null, 1) + '\n');
  console.log(`recorded ${n} chunk hashes (${Date.now() - t0} ms) → ${FILE}`);
  process.exit(0);
}
const want = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const diff = Object.keys(want).filter((k) => want[k] !== got[k]);
console.log(`${n} chunks of vgen ${VGENS.join(', ')} in ${Date.now() - t0} ms`);
for (const k of diff.slice(0, 8)) console.log(`  ✗ ${k}: ${want[k]} → ${got[k]}`);
console.log(diff.length ? `\n${diff.length} FAILED (an older generator version changed)` : '\nALL OK');
process.exit(diff.length ? 1 : 0);
