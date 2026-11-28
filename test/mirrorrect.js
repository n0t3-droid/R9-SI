// The water's mirror rectangle (renderer.js mirrorRect, v0.57), in node:
//  a · conservative: every point of a translucent section's box (grown by the cull's PAD for the waves) that the camera
//      can draw — in front of the near plane, on the screen — lies inside the rectangle (random cameras and sections)
//  b · a box that reaches behind the eye is clipped at the near plane, not given up: from a shore or a ridge with water
//      below, the mirror is still narrowed where the water does not reach
//  c · small water far ahead: a small rectangle
//   node test/mirrorrect.js
'use strict';
const V = require('./load_shared.js');
require('../src/main/renderer.js');
const RP = V.Renderer.prototype, M4 = V.mat4, NEAR = 0.06;
let fails = 0;
const check = (ok, msg, info) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (info !== undefined ? '  (' + info + ')' : '')); };
// a renderer with only what mirrorRect reads: the unjittered projection, the camera-relative view, the frame size
function cam(dir, up) {
  const r = Object.create(RP);
  r.projNJ = M4.create(); r.view = M4.create();
  M4.perspective(r.projNJ, 1.2, 16 / 9, NEAR, 1200);
  M4.lookAt(r.view, 0, 0, 0, dir[0], dir[1], dir[2], 0, 1, 0);
  r.w = 1280; r.h = 720; r.q = { water: 1 }; r.stats = {};
  return r;
}
const sec = (ox, oy, oz) => ({ ox, oy, oz, mesh: [null, null, {}] });
const E = { wind: 1, rain: 0 };
const PAD = (V.HzCull && V.HzCull.PAD) || 1.25;
let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };

console.log('a · conservative');
{
  let bad = 0, pts = 0, rects = 0, crossing = 0, crossRect = 0;
  for (let k = 0; k < 400; k++) {
    const yaw = rnd() * Math.PI * 2, pitch = (rnd() - 0.6) * 1.4;
    const dir = [Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw)];
    const r = cam(dir), camPos = [rnd() * 16, 40 + rnd() * 30, rnd() * 16];
    const n = 1 + Math.floor(rnd() * 3), vis = [];
    for (let i = 0; i < n; i++) vis.push(sec(Math.floor((rnd() - 0.5) * 6) * 16, Math.floor(rnd() * 5) * 16, Math.floor((rnd() - 0.5) * 6) * 16));
    const M = M4.create(); M4.mul(M, r.projNJ, r.view);
    // (a box with corners on both sides of the eye's plane)
    const crosses = vis.some((s) => { let f = 0, b = 0; for (let c = 0; c < 8; c++) { const x = s.ox - PAD + (c & 1 ? 16 + 2 * PAD : 0) - camPos[0], y = s.oy - PAD + (c & 2 ? 16 + 2 * PAD : 0) - camPos[1], z = s.oz - PAD + (c & 4 ? 16 + 2 * PAD : 0) - camPos[2]; const w = M[3] * x + M[7] * y + M[11] * z + M[15]; if (w >= NEAR) f++; else b++; } return f && b; });
    const R = r.mirrorRect(vis, camPos, E);
    if (crosses) { crossing++; if (R) crossRect++; }
    if (!R) continue;
    rects++;
    for (const s of vis) for (let i = 0; i < 300; i++) {
      const x = s.ox - PAD + rnd() * (16 + 2 * PAD) - camPos[0], y = s.oy - PAD + rnd() * (16 + 2 * PAD) - camPos[1], z = s.oz - PAD + rnd() * (16 + 2 * PAD) - camPos[2];
      const w = M[3] * x + M[7] * y + M[11] * z + M[15]; if (w < NEAR) continue;
      const nx = (M[0] * x + M[4] * y + M[8] * z + M[12]) / w, ny = (M[1] * x + M[5] * y + M[9] * z + M[13]) / w;
      if (nx < -1 || nx > 1 || ny < -1 || ny > 1) continue;
      pts++;
      if (nx < R[0] - 1e-6 || nx > R[2] + 1e-6 || ny < R[1] - 1e-6 || ny > R[3] + 1e-6) bad++;
    }
  }
  check(pts > 5000 && bad === 0, `${pts} drawable points of the boxes: all inside the rectangle`, `${bad} outside, ${rects} rectangles`);
  console.log('b · boxes behind the eye');
  check(crossing > 20 && crossRect > 0, `of ${crossing} cameras with a box reaching behind the eye, ${crossRect} still get a rectangle (clipped at the near plane)`);
}
{
  // a shore: the eye 2 above the water, the water's section right under it, looking along the shore at the land
  const r = cam([1, -0.15, 0.02]);
  const R = r.mirrorRect([sec(-16, 48, -16), sec(-16, 48, 0)], [0.5, 66, 0.5], E);
  check(!!R && R[3] < 0.95, `standing by the water, looking along the shore: narrowed (${R ? R.map((v) => v.toFixed(2)).join(' ') : 'whole screen: ' + r.stats.reflWhy})`);
}
console.log('c · small water far ahead');
{
  const r = cam([0, -0.25, -1]);
  const R = r.mirrorRect([sec(0, 48, -160)], [8, 80, 8], E);
  const area = R ? (R[2] - R[0]) * (R[3] - R[1]) / 4 : 1;
  check(!!R && area < 0.25, `one water section 160 ahead: ${(area * 100).toFixed(1)} % of the screen`);
}
console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
process.exit(fails ? 1 : 0);
