// ============================================================================
// R9-SI Lab · Schnitt: eine senkrechte Scheibe durch die Welt, Block für Block, wie das Spiel sie erzeugt.
// A vertical cut through the world as the game generates it — for what a map from above or an iso view cannot show:
// caves, aquifers, foundations. Colours from the game's textures (lab/lib/colors.js); air under ground dark, open sky
// light; water and lava as the game tints them. A cell of water standing against air is marked with a red dot.
//   node lab/tools/slice.js --seed 3616214791 --vgen 23 --z -1936 --x 740,800 --y 5,45 --px 6 --out lab/out/cut.png
//   (--x N --z A,B cuts along z instead)
// ============================================================================
'use strict';
const W = require('../lib/world.js');
const C = require('../lib/colors.js');
const P = require('../lib/png.js');
const S = W.VR.GEN.S();
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const range = (v) => v.split(',').map(Number);
const seed = +arg('seed', 3616214791), vgen = +arg('vgen', W.newestVgen()), px = +arg('px', 6);
const [y0, y1] = range(arg('y', '5,64'));
const alongX = !String(arg('x', '0,64')).includes(',') ? false : true;
const fixed = alongX ? +arg('z', 0) : +arg('x', 0);
const [a0, a1] = range(alongX ? arg('x', '0,64') : arg('z', '0,64'));
const out = arg('out', 'lab/out/slice.png');
const g = W.gen(seed, vgen);
const at = (u, y) => (alongX ? W.block(g, u, y, fixed) : W.block(g, fixed, y, u));
const wd = a1 - a0 + 1, ht = y1 - y0 + 1, img = P.image(wd * px, ht * px, [0, 0, 0, 255]);
const fluid = (b) => b === S.water || b === S.lava;
let walls = 0;
for (let u = a0; u <= a1; u++) {
  // covered: solid somewhere above (scan down from the top once per column)
  let covered = false;
  const col = [];
  for (let y = 255; y >= y0; y--) { const b = at(u, y); if (y <= y1) col[y - y0] = [b, covered]; if (b && !fluid(b)) covered = true; }
  for (let y = y0; y <= y1; y++) {
    const [b, cov] = col[y - y0];
    let c;
    if (b === 0) c = cov ? [12, 14, 22, 255] : [150, 190, 235, 255];
    else if (b === S.water) c = [40, 90, 200, 255];
    else if (b === S.lava) c = [235, 120, 30, 255];
    else c = C.face(b, 'front');
    // water or lava with air beside it (in the cut or across it) or under it: a wall
    let wall = false;
    if (fluid(b)) {
      const nb = [at(u - 1, y), at(u + 1, y), at(u, y - 1), alongX ? W.block(g, u, y, fixed - 1) : W.block(g, fixed - 1, y, u), alongX ? W.block(g, u, y, fixed + 1) : W.block(g, fixed + 1, y, u)];
      wall = nb.some((v) => v === 0);
      if (wall) walls++;
    }
    const X = (u - a0) * px, Y = (y1 - y) * px;
    for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
      const o = ((Y + j) * img.w + X + i) * 4;
      const dot = wall && i >= px / 3 && i < px - px / 3 && j >= px / 3 && j < px - px / 3;
      const e = i === 0 || j === 0 ? 0.88 : 1;   // a faint grid
      img.data[o] = dot ? 255 : c[0] * e; img.data[o + 1] = dot ? 40 : c[1] * e; img.data[o + 2] = dot ? 40 : c[2] * e; img.data[o + 3] = 255;
    }
  }
}
P.save(img, out);
console.log(JSON.stringify({ out, seed, vgen, cut: alongX ? `z ${fixed}, x ${a0}…${a1}` : `x ${fixed}, z ${a0}…${a1}`, y: [y0, y1], walls }));
