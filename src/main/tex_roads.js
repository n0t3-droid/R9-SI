// ============================================================================
// v0.75 · the texture of the country roads' paint (src/shared/road_blocks.js), procedural, our own:
//   asphalt_line   white road paint over the asphalt: a worn, slightly grainy white with the dark grain showing at
//                  its frayed edge (a cell of the edge line or of a dash of the centre line)
// ============================================================================
(function (VR) {
  'use strict';
  const TX = VR.TX, REC = VR.TEXREC, C = TX && TX.C, hh = TX && TX.hash, N = (TX && TX.N) || 32;
  if (!REC || !TX || !REC.asphalt) return;
  REC.asphalt_line = () => {
    const img = REC.asphalt();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const e = Math.min(x, y, N - 1 - x, N - 1 - y), wear = hh(x, y, 4127);
      if (e < 2 && wear < 0.55) continue;                  // the frayed rim: asphalt shows through
      if (wear < 0.05) continue;                           // and a few pits
      img.set(x, y, TX.scale(C(0xeeeee6), 0.86 + hh(x, y, 4128) * 0.16), 1);
      img.ro[y * N + x] = 0.62;
    }
    return img;
  };
})(VR);
