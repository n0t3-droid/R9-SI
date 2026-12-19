// ============================================================================
// Aussichten (t-vista, vgen 11; docs/superpowers/plans/2026-10-15-t-vista.md). The Heartland was laid out but not
// composed: walking outward, every landmark was behind you; the woods closed the views the land allowed; no place was
// staged for the eye. New worlds (vgen ≥ 11) get, on t-land's ways (the same network as vgen 10):
//   · eye-catchers at the outward ends — windmills at the two farms without one, a belvedere tower at the north
//     crossroads and one over the falls' spring, a round white temple (monopteros) in the east grove — and gates where
//     the ways leave the temple's plaza and enter Nova Haven;
//   · sight windows: walking either way along a way, a landmark is in view at least every 60 blocks — where only the
//     woods close a view the terrain allows, a corridor toward the landmark is kept free of trees (LAND.KEEP.VIEW);
//   · vista points every ~200 blocks: a spur jutting from the way toward a great landmark — paved, a low balustrade
//     along both sides (the leading lines), a bench facing the view, lanterns — framed by a tree pair at its
//     start, a grove in the middle distance beside the sight axis, the view cone free of trees; the composition (eye,
//     yaw, pitch with the landmark's top in the upper third, the leading lines, the landmark's box) is recorded and
//     listed as a 'vista' spawn of its chunk (the game's wow moments, wowmoment.js);
//   · far forms: the landmarks as boxes for the horizon tiles (lod.js) and the far ring (far.js).
// Everything is a land piece (LAND.PIECES, order 5.5: after t-land's pieces, before the hedges) or a pure function of
// the world: the same plan in every worker. Older worlds keep every chunk (test/vista_v10_same.js).
// ============================================================================
(function (VR) {
  'use strict';
  const LAND = VR.Land, HEART = VR.Heart, R = VR.R, M = VR.M, GEN = VR.GEN, SEA = VR.C.SEA;
  if (!LAND || !HEART || !R) return;
  const VISTA = VR.Vista = {};
  VISTA.VGEN = 11;
  VISTA.on = (g) => !!(g && g.vgen >= VISTA.VGEN && LAND.on(g));
  const st = LAND.st, h01 = LAND.h01, FACE4 = LAND.FACE4;
  const ck = (x, z) => x * 65536 + z;
  const Y = HEART.PLAT;
  const DEG = Math.PI / 180;

  // ---------------------------------------------------------------- rasters, 8-block cells (once per world and worker)
  // the ground (the design's height — within ±2 of the generated surface on the open land — raised over the temple and
  // the city's lots, their bulk blocks a view too) and where trees can stand (the woods' density, none in a zone)
  const RC = 8, RN = 224, R0 = -RC * RN / 2;
  const TOWERS = [[50, -24, 4, 74], [-50, -24, 4, 74], [24, -37, 3.5, 60], [-24, -37, 3.5, 60], [40, 8, 7, 50], [-40, 8, 7, 50], [69, -5, 12, 24]];
  VISTA.rasters = function (g) {
    if (g._vistaR) return g._vistaR;
    const H = new Float32Array(RN * RN), W = new Uint8Array(RN * RN);
    for (let j = 0; j < RN; j++) for (let i = 0; i < RN; i++) {
      const X = R0 + i * RC + RC / 2, Z = R0 + j * RC + RC / 2, k = j * RN + i;
      const D = HEART.design(g, X, Z);
      let h = D ? D.H : 70;
      if (X >= -55 && X <= 55 && Z >= -40 && Z <= 20) h = Math.max(h, Math.abs(X) <= 16 ? Y + 44 : Y + 28);   // the temple's tiers and wings
      else if (X >= -120 && X <= 116 && Z >= -176 && Z <= -12) h = Math.max(h, Y + 8);                          // Nova Haven's lots
      // the temple's fluted towers, its pad towers and the domed hall (test/vista_preview.js: a vista looked at the
      // citadel through the domed hall)
      for (const [tx, tz, r, top] of TOWERS) if (Math.abs(X - tx) <= r + RC / 2 && Math.abs(Z - tz) <= r + RC / 2) h = Math.max(h, Y + top);
      H[k] = h;
      if (!D || h <= SEA + 2 || LAND.zoneAt(g, X, Z)) continue;
      W[k] = Math.round(255 * LAND.woodAt(g, X, Z).d);
    }
    g._vistaR = { H, W };
    return g._vistaR;
  };
  const rIdx = (x, z) => { const i = Math.floor((x - R0) / RC), j = Math.floor((z - R0) / RC); return i < 0 || j < 0 || i >= RN || j >= RN ? -1 : j * RN + i; };
  VISTA.groundAt = (Rr, x, z) => { const k = rIdx(x, z); return k < 0 ? 70 : Rr.H[k]; };
  VISTA.woodsAt = (Rr, x, z) => { const k = rIdx(x, z); return k < 0 ? 0 : Rr.W[k] / 255; };

  // ---------------------------------------------------------------- the landmarks
  // {id, name, x, z, top, base, r, great (a vista may face it), members (the isles)}. The tops are vgen 11's (the
  // dome's lantern spire, the citadel's spires, the lighthouse); the land's pieces from the plan.
  VISTA.landmarks = function (g, P) {
    if (P && P._vistaLm) return P._vistaLm;
    const out = [], pc = (k) => P ? P.pieces.filter(p => p.kind === k) : [];
    out.push({ id: 'temple', x: 0, z: -15, top: Y + 87, base: Y, r: 52, great: true });
    out.push({ id: 'dome', x: 69, z: -5, top: Y + 31, base: Y, r: 13, great: false });
    const CIT = VR.CitadelGen, C = HEART.CITADEL;
    let ctop = 249;
    if (CIT && CIT.heartSite) { try { const s = CIT.heartSite(g, C), m = s.towers.find(t => t.kind === 'main'); if (m) ctop = s.y + 2 + m.h; } catch (e) { /* the fixed site's numbers */ } }
    out.push({ id: 'citadel', x: C.x, z: C.z, top: ctop, base: C.y, r: 30, great: true });
    if (VR.IslesGen) {
      const L = VR.IslesGen.list(g), mem = L.map(I => ({ x: I.x, z: I.z, top: Math.round(I.y + I.dome + 1), r: I.r }));
      out.push({ id: 'isles', x: HEART.ISLES.x, z: HEART.ISLES.z, top: Math.max(...mem.map(q => q.top)), base: Math.min(...L.map(I => I.y)) - 20, r: 110, great: true, members: mem });
    }
    for (const p of pc('lighthouse')) out.push({ id: 'lighthouse', x: p.x, z: p.z, top: p.top + 1, base: p.y, r: 4, great: true });
    for (const p of pc('waterfall')) out.push({ id: 'falls', x: p.x, z: p.z, top: p.top + 2, base: SEA, r: 5, great: true });
    out.push({ id: 'nova', x: 0, z: -140, top: Y + 20, base: Y, r: 95, great: true });
    const STA = VR.StationGen;
    if (STA && STA.site) { try { const s = STA.site(g); out.push({ id: 'station', x: s.x, z: s.z, top: s.y + 66, base: s.y - 20, r: 30, great: true }); } catch (e) { /* none */ } }
    for (const p of pc('lookout')) out.push({ id: 'lookout', x: p.x, z: p.z, top: p.top + 2, base: p.y, r: 4, great: true });
    { const mem = []; for (let x = -200; x <= 200; x += 100) { const D = HEART.design(g, x, -322); mem.push({ x, z: -322, top: Math.round((D ? D.H : 110) + 9), r: 40 }); }
      out.push({ id: 'hills', x: 0, z: -322, top: Math.max(...mem.map(q => q.top)), base: 90, r: 150, great: true, members: mem }); }
    for (const p of pc('windmill')) out.push({ id: 'mill_' + p.farm, x: p.x, z: p.z, top: p.y + 6, base: p.y - 10, r: 4, great: false });
    for (const p of pc('belvedere')) out.push({ id: p.name, x: p.x, z: p.z, top: p.top + 2, base: p.y, r: 4, great: false });
    for (const p of pc('monopteros')) out.push({ id: 'monopteros', x: p.x, z: p.z, top: p.top + 1, base: p.y, r: 6, great: false });
    for (const p of pc('obelisk')) out.push({ id: p.name, x: p.x, z: p.z, top: p.top, base: p.y, r: 2, great: false });
    if (P) P._vistaLm = out;
    return out;
  };
  // how far a landmark reads: by its height (a 16-high windmill to ~350, the temple and the citadel to 1100)
  const rangeOf = (L) => Math.min(1100, 16 * (L.top - L.base) + 100);

  // ---------------------------------------------------------------- does the eye see a landmark
  // e: the eye [x, y, z]; dir: the way's direction (dx, dz) and the cone's half angle, or null (any direction); trees:
  // the woods block the line where a 13-high tree could reach into it (the keep raster's VIEW cells are open). Returns
  // the member seen {x, z, top, r, d} or null.
  const SEEN = { x: 0, z: 0, top: 0, r: 0, d: 0 };
  VISTA.sees = function (g, Rr, P, ex, ey, ez, dx, dz, cone, L, trees) {
    const mem = L.members || null, n = mem ? mem.length : 1, rng = rangeOf(L);
    for (let m = 0; m < n; m++) {
      const q = mem ? mem[m] : L, vx = q.x - ex, vz = q.z - ez, d = Math.hypot(vx, vz);
      if (d > rng || d < 12) continue;
      if (dx !== null) {
        let a = Math.atan2(vz, vx) - Math.atan2(dz, dx);
        a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) - Math.atan2(q.r * 0.6, d);
        if (a > cone) continue;
      }
      const el = (q.top - ey) / d;
      if (el < -0.08) continue;
      let ok = true;
      for (let s = 6; s < d - q.r * 0.5 && ok; s += 4) {
        const x = ex + vx * s / d, z = ez + vz * s / d, line = ey + el * s, gr = VISTA.groundAt(Rr, x, z);
        if (gr + (s < 24 ? -1 : 1) > line) { ok = false; break; }   // (near the eye the raster's cell is coarser than the way cut into it)
        if (trees && s <= 220 && gr + 13 > line && VISTA.woodsAt(Rr, x, z) > 0.08 && !(LAND.keepAt(P, x, z) & 32)) ok = false;
      }
      if (ok) { SEEN.x = q.x; SEEN.z = q.z; SEEN.top = q.top; SEEN.r = q.r; SEEN.d = d; return SEEN; }
    }
    return null;
  };
  const CONE = 45 * DEG, STEP = 4, EYE = 1.62;
  // the way's direction at sample i walking dir (+1 a → b, −1 b → a)
  const tangent = (Ln, i, dir) => { const n = Ln.pts.length, a = Ln.pts[Math.max(0, Math.min(n - 1, i - 3 * dir))], b = Ln.pts[Math.max(0, Math.min(n - 1, i + 3 * dir))]; return [b[0] - a[0], b[1] - a[1]]; };
  // every way, both directions: the runs without a landmark in view ({line, dir, from, to, len}); trees counted or not
  VISTA.coverage = function (g, P, trees) {
    const Rr = VISTA.rasters(g), LM = VISTA.landmarks(g, P), runs = [];
    let samples = 0, seen = 0, worst = 0;
    P.lines.forEach((Ln, li) => {
      const n = Ln.pts.length;
      for (const dir of [1, -1]) {
        let run = 0, from = -1;
        for (let k = 0; k < n; k += STEP) {
          const i = dir > 0 ? k : n - 1 - k, [tx, tz] = tangent(Ln, i, dir);
          if (!tx && !tz) continue;
          const [px, pz] = Ln.pts[i], ey = Ln.y[i] + EYE;
          let hit = false;
          for (const L of LM) if (VISTA.sees(g, Rr, P, px, ey, pz, tx, tz, CONE, L, trees)) { hit = true; break; }
          samples++;
          if (hit) { seen++; if (run > 60) runs.push({ line: li, dir, from, to: i, len: run }); worst = Math.max(worst, run); run = 0; from = -1; }
          else { if (from < 0) from = i; run += STEP; }
        }
        if (run > 60) runs.push({ line: li, dir, from, to: dir > 0 ? n - 1 : 0, len: run });
        worst = Math.max(worst, run);
      }
    });
    return { samples, seen, share: seen / Math.max(1, samples), worst, runs };
  };

  // ---------------------------------------------------------------- building helpers
  const groundOf = (g, P) => (x, z) => { const k = ck(x, z); let y = P.gy.get(k); if (y === undefined) { y = g.surfaceY(x, z); P.gy.set(k, y); } return y; };
  const keepSet = (P, x, z, bit) => { const k = LAND._keepIdx(x, z); if (k >= 0) P.keep[k] |= bit; };
  // a spot near (sx, sz) for a w × w footprint: r0…r1 out, the ground within ±1 over it, no way, piece, field, pond
  // within pad; the score (higher = better) picks among the free ones
  function spotNear(g, P, gy, sx, sz, w, r0, r1, pad, score) {
    let best = null;
    for (let r = r0; r <= r1; r += 2) for (let a = 0; a < 6.283; a += 0.26) {
      const x = Math.round(sx + Math.cos(a) * r), z = Math.round(sz + Math.sin(a) * r), h = w >> 1;
      let ok = true, lo = 999, hi = -999;
      for (let dz = -h - pad; dz <= h + pad && ok; dz++) for (let dx = -h - pad; dx <= h + pad; dx++) {
        const qx = x + dx, qz = z + dz;
        if (P.cells.has(ck(qx, qz)) || (LAND.keepAt(P, qx, qz) & (2 | 4 | 16)) || LAND.zoneAt(g, qx, qz)) { ok = false; break; }
        if (Math.abs(dx) <= h && Math.abs(dz) <= h) { const y = gy(qx, qz); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      }
      if (!ok || hi - lo > 2 || lo <= SEA + 1) continue;
      const s = (score ? score(x, z, hi) : 0) - r * 0.01;
      if (!best || s > best.s) best = { x, z, y: hi, s };
    }
    return best;
  }
  // how many samples of the ways see a point of this height from within reach, ahead (the eye-catchers' place)
  function aheadScore(g, P, x, z, top, reach) {
    const Rr = VISTA.rasters(g), L = { x, z, top, base: top - 20, r: 3 };
    let n = 0;
    for (const Ln of P.lines) {
      const m = Ln.pts.length;
      for (let i = 0; i < m; i += 8) {
        const [px, pz] = Ln.pts[i]; if (Math.abs(px - x) > reach || Math.abs(pz - z) > reach) continue;
        for (const dir of [1, -1]) { const [tx, tz] = tangent(Ln, i, dir); if ((tx || tz) && VISTA.sees(g, Rr, P, px, Ln.y[i] + EYE, pz, tx, tz, 30 * DEG, L, false)) n++; }
      }
    }
    return n;
  }

  // ---- a belvedere: a square stone tower, an open loggia on four corner piers at its top, a slate pyramid, a lantern
  // finial; its door toward `face`
  function belvedere(g, P, K, x, z, F, H, face, name) {
    const put = K.put, gy = groundOf(g, P), SB = st('stone_bricks'), MB = st('mossy_stone_bricks'), CH = st('chiseled_stone_bricks'), WALL = st('stone_brick_wall'), PL = st('polished_andesite');
    const dv = [[0, -1], [1, 0], [0, 1], [-1, 0]][face & 3], loggia = F + H - 4;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const qx = x + dx, qz = z + dz, y0 = gy(qx, qz), edge = Math.abs(dx) === 2 || Math.abs(dz) === 2, corner = Math.abs(dx) === 2 && Math.abs(dz) === 2;
      for (let y = Math.min(y0, F - 1) - 1; y < F; y++) put(qx, y, qz, SB);
      put(qx, F, qz, edge ? CH : PL);
      for (let y = F + 1; y <= F + H; y++) {
        let s = 0;
        if (y < loggia) s = edge ? (h01(qx * 3 + y, qz, 21) < 0.16 ? MB : SB) : 0;
        else if (y === loggia || y === F + H) s = edge ? CH : (y === F + H ? SB : 0);
        else s = corner ? SB : 0;                                       // the loggia: open between the corner piers
        put(qx, y, qz, s);
      }
      if (edge && !corner) put(qx, loggia + 1, qz, WALL);              // its parapet
    }
    // a door, slit windows, a ladder up the inside to the loggia
    put(x + dv[0] * 2, F + 1, z + dv[1] * 2, 0); put(x + dv[0] * 2, F + 2, z + dv[1] * 2, 0);
    for (let y = F + 5; y < loggia - 1; y += 4) for (const [ax, az] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) if (!(ax === dv[0] * 2 && az === dv[1] * 2)) put(x + ax, y, z + az, 0);
    const back = (face + 2) & 3, lv = [[0, -1], [1, 0], [0, 1], [-1, 0]][back];
    for (let y = F + 1; y < loggia; y++) put(x + lv[0], y, z + lv[1], st('ladder', { facing: face & 3 }));
    put(x + lv[0], loggia, z + lv[1], 0);
    // the slate pyramid over the loggia and a lantern finial
    const T = F + H;
    for (let k = 0; k <= 2; k++) for (let dz = -(3 - k); dz <= 3 - k; dz++) for (let dx = -(3 - k); dx <= 3 - k; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== 3 - k) continue;
      const f = Math.abs(dx) >= Math.abs(dz) ? (dx < 0 ? 3 : 1) : (dz < 0 ? 0 : 2);
      put(x + dx, T + 1 + k, z + dz, st('vx_roof_slate', { facing: f }));
    }
    put(x, T + 1, z, SB); put(x, T + 2, z, SB); put(x, T + 3, z, st('vx_ridge_slate', { facing: 1 }));
    put(x, T + 4, z, CH); put(x, T + 5, z, st('lantern', { hanging: 0 }));
    for (const [ax, az] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(x + ax, loggia + 1, z + az, st('lantern', { hanging: 0 }));
    LAND._markDisc(P, x, z, 5, LAND.KEEP.PIECE);
    LAND.addSpawn(P, ['beacon', x, T + 5, z], x, z);
    P.pieces.push({ kind: 'belvedere', name, x, z, y: F, top: T + 5, h: H });
  }
  // ---- a monopteros: a round temple of eight white columns on a stepped plinth, an entablature, a dome, a gilded finial
  function monopteros(g, P, K, x, z, F) {
    const put = K.put, gy = groundOf(g, P), QB = st('quartz_bricks') || st('smooth_quartz'), QP = st('quartz_pillar', { axis: 0 }) || QB, QS = st('smooth_quartz') || QB, QK = st('quartz_block') || QB, GOLD = st('gold_block') || st('vx_lantern');
    const RR = 5.2;
    for (let dz = -7; dz <= 7; dz++) for (let dx = -7; dx <= 7; dx++) {
      const d = Math.hypot(dx, dz), qx = x + dx, qz = z + dz; if (d > 6.6) continue;
      const y0 = gy(qx, qz), top = d <= 4.6 ? F : d <= 5.6 ? F - 1 : F - 2;   // three steps up
      for (let y = Math.min(y0, top - 1); y <= top; y++) put(qx, y, qz, y === top ? (d <= 4.6 ? QS : QB) : QB);
      for (let y = top + 1; y <= F + 13; y++) put(qx, y, qz, 0);
    }
    // eight columns on the octagon, the entablature ring over them
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + Math.PI / 8, cx = Math.round(x + Math.cos(a) * 4), cz = Math.round(z + Math.sin(a) * 4);
      for (let y = F + 1; y <= F + 6; y++) put(cx, y, cz, QP);
    }
    for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) { const d = Math.hypot(dx, dz); if (d >= 3.3 && d <= RR) { put(x + dx, F + 7, z + dz, QK); if (d >= 4.4) put(x + dx, F + 8, z + dz, st('smooth_quartz_slab', { type: 'bottom' }) || QS); } }
    // the dome in courses, a gold band, the finial
    for (let k = 0; k < 4; k++) { const rr = 4.4 - k * 1.15; for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) { const d = Math.hypot(dx, dz); if (d <= rr && d > rr - 1.3) put(x + dx, F + 8 + k, z + dz, k === 0 ? GOLD : QS); } }
    put(x, F + 12, z, QS); put(x, F + 13, z, GOLD); put(x, F + 14, z, st('lantern', { hanging: 0 }));
    put(x, F + 6, z, st('lantern', { hanging: 1 }));
    LAND._markDisc(P, x, z, 8, LAND.KEEP.PIECE); LAND._markDisc(P, x, z, 13, LAND.KEEP.CLEAR);
    P.pieces.push({ kind: 'monopteros', x, z, y: F, top: F + 14 });
  }
  // ---- an obelisk: a white needle on a stepped plinth, a gilded tip with a lantern — the filler eye-catcher on a rise
  // ahead of a way that would otherwise look into empty country
  function obelisk(g, P, K, x, z, F, H) {
    const put = K.put, gy = groundOf(g, P), SB = st('stone_bricks'), CH = st('chiseled_stone_bricks'), Q = st('smooth_quartz') || st('quartz_bricks'), QP = st('quartz_pillar', { axis: 0 }) || Q, GOLD = st('gold_block') || CH;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const qx = x + dx, qz = z + dz, y0 = gy(qx, qz), ring = Math.max(Math.abs(dx), Math.abs(dz));
      for (let y = Math.min(y0, F - 1) - 1; y < F; y++) put(qx, y, qz, SB);
      put(qx, F, qz, ring === 2 ? SB : CH);
      if (ring <= 1) put(qx, F + 1, qz, ring === 1 ? SB : CH);
      for (let y = F + (ring <= 1 ? 2 : 1); y <= F + H + 3; y++) put(qx, y, qz, 0);
    }
    const shaft = Math.round(H * 0.55);
    for (let y = F + 2; y < F + 2 + shaft; y++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (Math.abs(dx) + Math.abs(dz) < 2 || y < F + 2 + shaft - 2) put(x + dx, y, z + dz, Q);
    for (let y = F + 2 + shaft; y < F + H; y++) put(x, y, z, QP);
    put(x, F + H, z, GOLD); put(x, F + H + 1, z, st('lantern', { hanging: 0 }));
    LAND._markDisc(P, x, z, 4, LAND.KEEP.PIECE); LAND._markDisc(P, x, z, 7, LAND.KEEP.CLEAR);
    P.pieces.push({ kind: 'obelisk', name: 'obelisk_' + P.pieces.filter(p => p.kind === 'obelisk').length, x, z, y: F, top: F + H + 1 });
  }
  // ---- a gate across a way: two piers either side, an arch over it, lanterns; the temple's in its slate stone with an
  // orange light bar, the city's white with a cyan line
  function gate(g, P, K, Ln, i, style) {
    const put = K.put, gy = groundOf(g, P), [px, pz] = Ln.pts[i], y = Math.round(Ln.y[i]);
    const [tx, tz] = tangent(Ln, i, 1), l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l;
    const S = style === 'temple' ? { pier: st('temple_stone'), cap: st('temple_stone_band'), bar: st('temple_light_bar'), top: st('temple_stone_smooth') } : { pier: st('quartz_pillar', { axis: 0 }) || st('quartz_bricks'), cap: st('quartz_bricks'), bar: st('neon_cyan'), top: st('smooth_quartz') || st('quartz_bricks') };
    const H = 6, half = 3;
    const cells = [];
    for (let o = -half; o <= half; o++) { const x = Math.round(px + nx * o), z = Math.round(pz + nz * o); if (!cells.some(c => c[0] === x && c[1] === z)) cells.push([x, z, o]); }
    // (a pier never on the way: where two ways meet it steps outward until it is off it, the lintel reaching it)
    for (const c of cells.slice()) if (Math.abs(c[2]) === half && P.cells.has(ck(c[0], c[1]))) {
      for (let k = 1; k <= 3; k++) {
        const o2 = c[2] + Math.sign(c[2]) * k, x2 = Math.round(px + nx * o2), z2 = Math.round(pz + nz * o2);
        cells.push([c[0], c[1], c[2], true]); c[0] = x2; c[1] = z2;   // (the cell it left: the lintel's)
        if (!P.cells.has(ck(x2, z2))) break;
      }
    }
    for (const [x, z, o, lintel] of cells) {
      if (Math.abs(o) === half && !lintel) {   // a pier from the ground
        if (P.cells.has(ck(x, z))) continue;
        const g0 = gy(x, z);
        for (let yy = Math.min(g0, y) - 1; yy <= y + H; yy++) put(x, yy, z, yy === y + H ? S.cap : S.pier);
        put(x, y + H + 1, z, st('lantern', { hanging: 0 }));
      } else {
        const arch = Math.round(Math.sqrt(Math.max(0, half * half - o * o)) * 0.7);   // the arch's soffit rises to the middle
        put(x, y + H, z, Math.abs(o) <= 1 ? S.bar : S.top);
        for (let yy = y + H - 1; yy >= y + H - 1 - Math.max(0, 1 - arch); yy--) if (yy > y + 4) put(x, yy, z, S.top);
      }
    }
    P.pieces.push({ kind: 'gate', style, x: Math.round(px), z: Math.round(pz), y, line: P.lines.indexOf(Ln), i });
  }

  // ---------------------------------------------------------------- the piece
  VISTA.SPUR = 7;                 // the spur's walk (blocks) from the way's edge to its widening
  LAND.PIECES.push(Object.assign(function vista(g, P, K) {
    if (!VISTA.on(g)) return;
    const gy = groundOf(g, P), t0 = Date.now();
    P.vistas = []; P.windows = [];
    // ---- 1. the eye-catchers at the outward ends
    // windmills at the farms that have none (t-land built two: farm_c and farm_n), where the lanes in see them best
    for (const site of P.sites.filter(s => s.kind === 'farm')) {
      if (P.pieces.some(p => p.kind === 'windmill' && p.farm === site.id)) continue;
      const rng = new VR.RNG(M.hash2(site.x, site.z, g.seed ^ 0x3171) >>> 0);
      let best = null;
      for (let k = 0; k < 10; k++) {
        const Wm = LAND.findLot(g, P, gy, rng, site.x, site.z, 5, 5, 14, 36, 2, [], 4); if (!Wm) continue;
        const cx = Math.round((Wm.rect[0] + Wm.rect[2]) / 2), cz = Math.round((Wm.rect[1] + Wm.rect[3]) / 2), s = aheadScore(g, P, cx, cz, Wm.hi + 16, 420);
        if (!best || s > best.s) best = { Wm, s };
      }
      if (best) { LAND._markKeep(P, best.Wm.rect[0] - 3, best.Wm.rect[1] - 3, best.Wm.rect[2] + 3, best.Wm.rect[3] + 3, LAND.KEEP.PIECE); LAND.windmill(g, P, K, best.Wm, gy, rng, site); }
    }
    // a belvedere at the north crossroads, where the three ways that meet there see it best
    const site = (id) => P.sites.find(s => s.id === id);
    const cn = site('cross_n');
    if (cn) { const sp = spotNear(g, P, gy, cn.x, cn.z, 5, 7, 16, 2, (x, z, y) => aheadScore(g, P, x, z, y + 31, 560)); if (sp) belvedere(g, P, K, sp.x, sp.z, sp.y + 1, 26, FACE4(cn.x - sp.x, cn.z - sp.z), 'belvedere_n'); }
    // a smaller one over the falls' spring, on the cliff top the way climbs to
    const fs = site('falls');
    if (fs) { const sp = spotNear(g, P, gy, fs.x, fs.z, 5, 5, 12, 1, (x, z, y) => aheadScore(g, P, x, z, y + 16, 420) + y * 0.05); if (sp) belvedere(g, P, K, sp.x, sp.z, sp.y + 1, 13, FACE4(fs.x - sp.x, fs.z - sp.z), 'belvedere_falls'); }
    // the round temple in the east grove, beyond the way's end
    const es = site('east');
    if (es) { const sp = spotNear(g, P, gy, es.x, es.z, 13, 8, 20, 1, (x, z, y) => aheadScore(g, P, x, z, y + 14, 520)); if (sp) monopteros(g, P, K, sp.x, sp.z, sp.y + 1); }
    P._vistaLm = null;   // (the landmarks again, with the eye-catchers)
    // ---- 2. gates where the ways leave the temple's plaza and enter Nova Haven (12 blocks out along the way)
    for (const id of ['temple_w', 'temple_e', 'city_w', 'city_e']) {
      const si = P.sites.findIndex(s => s.id === id); if (si < 0) continue;
      for (const Ln of P.lines) {
        const n = Ln.pts.length; if (n < 30) continue;
        const at = Ln.a === si ? 12 : Ln.b === si ? n - 13 : -1; if (at < 0) continue;
        if (Ln.deck[at] || LAND.zoneAt(g, Math.round(Ln.pts[at][0]), Math.round(Ln.pts[at][1]))) continue;
        gate(g, P, K, Ln, at, id.startsWith('temple') ? 'temple' : 'city');
      }
    }
    // ---- 3. the vista points (VISTA.choose) and their spurs, frames and groves; 4. the sight windows
    VISTA.choose(g, P);
    for (const V of P.vistas) VISTA.buildSpur(g, P, K, V);
    VISTA.openWindows(g, P);
    // ---- 5. where a way still looks into empty country for more than 60 blocks: an obelisk on the best rise ahead
    VISTA.fill(g, P, K);
    // ---- 6. the frames and the groves, after the windows: a frame tree never in a way's window (test/vista.js: an oak
    // in a window toward the citadel), its own vista's cone cut round it
    for (const V of P.vistas) { VISTA.dressFrame(g, P, V); VISTA.dressGrove(g, P, V); }
    P.vistaMs = Date.now() - t0;
  }, { order: 5.5 }));

  // ---------------------------------------------------------------- the vista points
  // Candidates every 6 blocks of every way (not on a bridge, not by the temple or the city): a great landmark in view
  // from the spur's start — its top above the horizon line behind it and the line to it over the land — at a size the
  // eye reads (2–30° up), room for the spur toward it; the score likes a rise, a big landmark, a near-straight-on view.
  // Then greedily the best, none within 150 of another, a landmark not twice within 400.
  VISTA.SPACING = 150;
  VISTA.POSTS = 5;                // the lantern posts along the walk (blocks from the way's middle), the picture's lower corners
  const ASPECT = 16 / 9;          // (the composition's frame: the game's window on a desktop)
  const WEIGHT ={ temple: 1.4, citadel: 1.35, isles: 1.4, lighthouse: 1.15, falls: 1.0, nova: 1.0, station: 1.05, lookout: 0.9, hills: 0.95 };
  VISTA.horizonOk = function (g, Rr, ex, ey, ez, q) {
    // the terrain behind the landmark along the same bearing: its elevation stays under the top's (a silhouette on sky)
    const vx = q.x - ex, vz = q.z - ez, d = Math.hypot(vx, vz), elTop = (q.top - ey) / d;
    for (let s = d + 40; s <= d + 1600; s += 40) {
      const x = ex + vx * s / d, z = ez + vz * s / d;
      let h = VISTA.groundAt(Rr, x, z);
      if (rIdx(x, z) < 0) { const c = g.computeClimate ? g.computeClimate(x, z) : null; h = c ? c.H : 70; }
      if ((h - ey) / s >= elTop) return false;
    }
    return true;
  };
  VISTA.choose = function (g, P) {
    const Rr = VISTA.rasters(g), LM = VISTA.landmarks(g, P).filter(L => L.great), gy = groundOf(g, P), cand = [];
    const nearSite = (x, z) => P.sites.some(s => (s.kind === 'temple' || s.kind === 'city') && Math.hypot(s.x - x, s.z - z) < 34);
    const targets = [];
    for (const L of LM) for (const q of (L.members || [L])) targets.push({ L, q: { x: q.x, z: q.z, top: q.top, r: q.r, base: L.base } });
    const one = { id: '', members: null, x: 0, z: 0, top: 0, base: 0, r: 0 };
    P.lines.forEach((Ln, li) => {
      const n = Ln.pts.length; if (n < 30) return;
      const [tx0, tz0] = tangent(Ln, n >> 1, 1);
      for (let i = 8; i < n - 8; i += 6) {
        if (Ln.deck[i] || Ln.deck[Math.max(0, i - 4)] || Ln.deck[Math.min(n - 1, i + 4)]) continue;
        const [px, pz] = Ln.pts[i], y = Math.round(Ln.y[i]);
        if (nearSite(px, pz) || LAND.zoneAt(g, Math.round(px), Math.round(pz))) continue;
        // the rise: the way here over the land round it (a ring of 8 at 24 blocks)
        let ring = 0; for (let k = 0; k < 8; k++) ring += VISTA.groundAt(Rr, px + Math.cos(k * 0.785) * 24, pz + Math.sin(k * 0.785) * 24);
        const rise = y - ring / 8, ey = y + EYE + 1.2;
        const [tx, tz] = tangent(Ln, i, 1), tl = Math.hypot(tx, tz) || 1;
        // the cheap tests first (range, size, the line over the land), then the costly ones for the best few
        const ok = [];
        for (const T of targets) {
          const { L, q } = T, vx = q.x - px, vz = q.z - pz, d = Math.hypot(vx, vz); if (d < (L.id === 'hills' ? 200 : 70) || d > rangeOf(L)) continue;
          const elTop = Math.atan2(q.top - ey, d), elBase = Math.atan2((L.base || Y) - ey, d), size = elTop - Math.max(elBase, -6 * DEG);
          if (elTop < 2 * DEG || elTop > 30 * DEG || size < 2.5 * DEG) continue;
          one.x = q.x; one.z = q.z; one.top = q.top; one.r = q.r; one.base = L.base; one.id = L.id;
          if (!VISTA.sees(g, Rr, P, px, ey, pz, null, null, 0, one, false)) continue;
          const ux = vx / d, uz = vz / d, side = Math.abs(ux * tz / tl - uz * tx / tl);   // 1 = straight off the way's side
          // (the bigger the landmark stands, the better — up to 15° of the eye's height: vista.mjs's first pictures of
          // the temple from 500–630 m were a tenth of the frame; the trailer's landmarks fill it. The hills' crest — a
          // wall of green from under 200 m — reads from further out)
          const sc = (WEIGHT[L.id] || 1) * Math.min(2.5, size / (6 * DEG)) * (1 + 0.12 * Math.max(-2, Math.min(6, rise))) * (0.75 + 0.25 * side) * (1 + h01(px, pz, 0x715) * 0.05);
          ok.push({ T, d, ux, uz, elTop, size, sc });
        }
        ok.sort((a, b) => b.sc - a.sc);
        let best = null;
        for (const o of ok.slice(0, 3)) {
          const { T, d, ux, uz } = o, { L, q } = T;
          if (!VISTA.horizonOk(g, Rr, px, ey, pz, q)) continue;
          // the spur's room: its cells free (the way's own cells only at its start), dry, the ground near the way's level
          let room = true, drop = 0;
          for (let t = 2; t <= VISTA.SPUR + 2 && room; t++) for (let oo = -3; oo <= 3; oo++) {
            const x = Math.round(px + ux * t - uz * oo), z = Math.round(pz + uz * t + ux * oo), k2 = ck(x, z);
            if ((P.cells.has(k2) && t > 3) || (LAND.keepAt(P, x, z) & (2 | 4 | 16)) || LAND.zoneAt(g, x, z)) { room = false; break; }
            const g0 = gy(x, z); if (g0 <= SEA + 1 || g0 > y + 1 || g0 < y - 6) { room = false; break; }
            drop = Math.max(drop, y - g0);
          }
          if (!room) continue;
          best = { li, i, x: px, z: pz, y, lm: L.id, q, u: [ux, uz], d, sc: o.sc * (1 + 0.04 * Math.min(5, drop)), rise, drop, elTop: o.elTop, size: o.size };
          break;
        }
        if (best) cand.push(best);
      }
      void tx0; void tz0;
    });
    cand.sort((a, b) => b.sc - a.sc);
    P._vistaCand = cand;   // (the tests read every candidate)
    const sel = [];
    const far = (c, sp) => sel.every(s => Math.hypot(s.x - c.x, s.z - c.z) >= sp);
    const varied = (c, r) => !sel.some(s => s.lm === c.lm && Math.hypot(s.x - c.x, s.z - c.z) < r);
    // greedily the best, a landmark not yet faced counting more, one faced often less (variety along the walks)
    const left = cand.slice();
    for (;;) {
      let bi = -1, bs = -1;
      for (let k = 0; k < left.length; k++) {
        const c = left[k]; if (!far(c, 100) || !varied(c, 180)) continue;
        let n = 0; for (const s2 of sel) if (s2.lm === c.lm) n++;
        const sc = c.sc * (n === 0 ? 1.3 : Math.pow(0.88, n));
        if (sc > bs) { bs = sc; bi = k; }
      }
      if (bi < 0) break;
      sel.push(left.splice(bi, 1)[0]);
    }
    // then per way: no stretch longer than 220 blocks without one (the best candidate in the gap, 60 from its ends)
    P.lines.forEach((Ln, li) => {
      const mine = cand.filter(c => c.li === li);
      for (let guard = 0; guard < 6 && mine.length; guard++) {
        const at = sel.filter(s => s.li === li).map(s => s.i).concat([0, Ln.pts.length - 1]).sort((a, b) => a - b);
        let g0 = 0, g1 = 0; for (let k = 1; k < at.length; k++) if (at[k] - at[k - 1] > g1 - g0) { g0 = at[k - 1]; g1 = at[k]; }
        if (g1 - g0 <= 200) break;
        const c = mine.find(c => c.i > g0 + 60 && c.i < g1 - 60 && !sel.includes(c) && far(c, 90));
        if (!c) break;
        sel.push(c);
      }
    });
    // the record: the spur, the composition, the leading lines (the walls). A little over a standing eye, looking down
    // the walk — its walls the leading lines from the picture's lower corners, the lantern posts halfway along it in the
    // lower corners (±0.72 of the half width), the bench and the end lanterns in the lower third, the landmark's top a
    // quarter of the frame's height under its top edge. The lens narrows for a small landmark (62° → 46°: it stands up to
    // 30 % of the frame's height) and the eye steps back over the way as far as the lens needs to keep the posts in
    // the corners. (vista.mjs's runs: the eye 3 back across the way and low — the far verge and the gate's piers filled
    // the picture; the eye in the mouth at 62° — the walls from the corners, but the temple from 400–630 m a tenth of
    // the frame and the mouth posts beside the eye, cut by the frame's edge or not in it at all, 21 of 21)
    sel.forEach((c, k) => {
      const [ux, uz] = c.u, fov = Math.round(Math.max(46, Math.min(62, c.size / DEG / 0.3))), th = Math.tan(fov * DEG / 2);
      const te = Math.min(0.5, VISTA.POSTS - 3 / (0.72 * ASPECT * th));
      // (on the spur's axis — the middle of its first cell, as buildSpur lays it out: the way's point itself stood up to
      // a block to the side, one post at the frame's edge)
      const ex = Math.round(c.x) + 0.5 + ux * te, ez = Math.round(c.z) + 0.5 + uz * te, ey = c.y + EYE + 2.2;
      const vx = c.q.x - ex, vz = c.q.z - ez, d = Math.hypot(vx, vz), elTop = Math.atan2(c.q.top - ey, d);
      // (a high landmark — the isles, the station on its peak — is not looked up at by more than 6°: its top climbs into
      // the frame's upper part instead, so the walk's end still closes the picture's foot)
      const pitch = Math.max(Math.min(elTop - Math.atan(0.45 * th), 6 * DEG), elTop - Math.atan(0.9 * th));
      const yaw = Math.atan2(-vx, -vz);
      const lead = [-2, 2].map(o => [[c.x + ux * 2 - uz * o, c.y + 1.5, c.z + uz * 2 + ux * o], [c.x + ux * (VISTA.SPUR + 1) - uz * o, c.y + 1.5, c.z + uz * (VISTA.SPUR + 1) + ux * o]]);
      const r = c.q.r, box = [c.q.x - r, c.q.base, c.q.z - r, c.q.x + r, c.q.top, c.q.z + r];
      // (no arch over the walk any more: from the composition's eye an arch 5 blocks out filled half the picture with
      // its piers and lintel — vista.mjs, the lighthouse from 403 m: a brick doorway and a sliver of lake — and its
      // vistas' landmarks are small anyway; the lantern posts and the frame trees frame them like the others)
      // the wow moment (wowmoment.js) only where the landmark stands big — 11° of the eye's height, or the isles' flock
      // from under 260 m (vista.mjs: from 400–700 m a lighthouse or the temple a sliver over the land: a bench, a view, no swing)
      P.vistas.push({ id: 'v' + k, line: c.li, i: c.i, x: Math.round(c.x), z: Math.round(c.z), y: c.y, u: c.u, lm: c.lm, aim: [c.q.x, c.q.top, c.q.z], d: Math.round(c.d), rise: +c.rise.toFixed(1), drop: c.drop, eye: [+ex.toFixed(2), +ey.toFixed(2), +ez.toFixed(2)], te: +te.toFixed(2), yaw: +yaw.toFixed(4), pitch: +pitch.toFixed(4), fov, lead, box, frame: 'trees', wow: c.size >= 11 * DEG || (c.lm === 'isles' && c.d <= 260), score: +c.sc.toFixed(3) });
    });
    return P.vistas;
  };

  // ---- the spur: paved, low walls along it (the leading lines), its widening with the bench and lanterns, the terrace
  // under it where the land falls away
  VISTA.buildSpur = function (g, P, K, V) {
    const put = K.put, gy = groundOf(g, P), [ux, uz] = V.u, y = V.y, L = VISTA.SPUR;
    const white = P.sites.some(s => (s.kind === 'temple' || s.kind === 'city') && Math.hypot(s.x - V.x, s.z - V.z) < 90);
    const PAVE = white ? (st('vx_floor_plaza') || st('flagstone')) : st('flagstone'), BASE = st('stone_bricks'), MB = st('mossy_stone_bricks');
    const WALL = white ? st('vx_balustrade') : st('stone_brick_wall'), LANT = st('lantern', { hanging: 0 }), POST = st('stone_brick_wall');
    const sx = V.x + 0.5, sz = V.z + 0.5;
    const r = L + 4;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const x = V.x + dx, z = V.z + dz, cx = x + 0.5 - sx, cz = z + 0.5 - sz;
      const t = cx * ux + cz * uz, o = -cx * uz + cz * ux, ao = Math.abs(o);
      const W = t > L - 1.5 ? 3 : 2;
      const floor = t >= 0.5 && t <= L + 1 && ao <= W - 0.5;
      const wall = (t >= 1 && t <= L + 1.5 && ao > W - 0.5 && ao <= W + 0.5) || (t > L + 1 && t <= L + 2 && ao <= W + 0.5);
      if (!floor && !wall) continue;
      if (P.cells.has(ck(x, z))) continue;                                    // (the way itself)
      const g0 = gy(x, z);
      for (let yy = g0 + 1; yy < y; yy++) put(x, yy, z, h01(x * 7 + yy, z, 31) < 0.15 ? MB : BASE);   // the terrace's wall
      put(x, y, z, floor ? PAVE : BASE);
      for (let yy = y + 1; yy <= Math.max(y + 4, g0 + 2); yy++) put(x, yy, z, 0);
      if (wall) put(x, y + 1, z, WALL);
      keepSet(P, x, z, LAND.KEEP.PIECE);
    }
    // the bench at the widening, facing the landmark; a lantern on each end corner, a post with a lantern at the start
    const at = (t, o) => [Math.round(sx + ux * t - uz * o - 0.5), Math.round(sz + uz * t + ux * o - 0.5)];
    { const [bx, bz] = at(L - 0.5, 0); put(bx, y + 1, bz, st('vx_bench', { facing: FACE4(ux, uz) })); }
    for (const o of [-3, 3]) { const [lx, lz] = at(L + 1.6, o); put(lx, y + 1, lz, POST); put(lx, y + 2, lz, LANT); }
    // a lantern post either side of the walk halfway along it (like the two at its end), the picture's lower corners —
    // four lights converging on the landmark. (vista.mjs's runs: four-high gate piers at ±2 hid a third of the picture
    // and stood on the way at 19 of 21 spurs; posts at the mouth stood beside the eye, cut by the frame's edge or out of
    // it at all 21; test/vista_preview.js measures them.)
    const MPOST = white ? (st('quartz_pillar', { axis: 0 }) || POST) : POST;
    // (the cell whose middle lies nearest the post's place in the spur's frame — a rounded point strays up to a block on
    // a slanting spur: test/vista_preview.js found the posts from 2.4 to 3.9 off the axis — outside the walls, off the way)
    const cellNear = (t, o) => {
      const [bx, bz] = at(t, o); let best = null, bd = 1e9;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        const x = bx + dx, z = bz + dz, cx = x + 0.5 - sx, cz = z + 0.5 - sz, tt = cx * ux + cz * uz, oo = -cx * uz + cz * ux;
        if (Math.abs(oo) <= 2.5 || Math.sign(oo) !== Math.sign(o) || P.cells.has(ck(x, z))) continue;
        const e = (tt - t) * (tt - t) + (oo - o) * (oo - o); if (e < bd) { bd = e; best = [x, z]; }
      }
      return bd <= 1.2 ? best : null;
    };
    for (const o of [-3, 3]) {
      const pc = cellNear(VISTA.POSTS, o);
      if (!pc) continue;
      const [lx, lz] = pc, g0 = gy(lx, lz);
      for (let yy = g0 + 1; yy <= y; yy++) put(lx, yy, lz, BASE);   // (its footing where the land falls away)
      put(lx, y + 1, lz, MPOST); put(lx, y + 2, lz, LANT); put(lx, y + 3, lz, 0);
      keepSet(P, lx, lz, LAND.KEEP.PIECE);
    }
    // the spawn the game's wow moment reads: the trigger (the spur's start), the composition
    LAND.addSpawn(P, ['vista', V.id, V.x, y + 1, V.z, V.eye[0], V.eye[1], V.eye[2], V.yaw, V.pitch, V.fov, V.lm, V.wow ? 1 : 0], V.x, V.z);
    P.pieces.push({ kind: 'vista', id: V.id, x: V.x, z: V.z, y, lm: V.lm });
  };

  // ---- the sight windows. Walking either way along every way: where a run without a landmark in view (the trees
  // counted) reaches 40 blocks, the best sample of the run whose view the land allows opens a window — a corridor toward
  // the landmark, ±4 blocks, as far as a 13-high tree could still reach into the line — and the run starts again there.
  // The vista points' view cones (the landmark's width and 4° more, 160 blocks) are opened first.
  VISTA.openWindows = function (g, P, waysOnly) {
    const Rr = VISTA.rasters(g), LM = VISTA.landmarks(g, P);
    const corridor = (ex, ey, ez, q, half, maxLen) => {
      const vx = q.x - ex, vz = q.z - ez, d = Math.hypot(vx, vz), el = (q.top - ey) / d, ux = vx / d, uz = vz / d;
      let len = 0;
      for (let s = 3; s <= Math.min(maxLen, d - q.r); s += 2) if (VISTA.groundAt(Rr, ex + ux * s, ez + uz * s) + 13 > ey + el * s) len = s;
      // (a crown reaches out from its trunk: a cherry's arching boughs up to 9 blocks, a dark oak's or a fancy oak's 5 —
      // their trunks are kept that much further from the line)
      let cut = 0;
      for (let s = 3; s <= len; s += 2) for (let o = -half - 10; o <= half + 10; o += 2) {
        const x = ex + ux * s - uz * o, z = ez + uz * s + ux * o, k = LAND._keepIdx(x, z);
        if (k < 0 || (P.keep[k] & 32)) continue;
        if (Math.abs(o) > half) { const q = LAND.woodAt(g, x, z); if (q.d < 0.05 || Math.abs(o) > half + (q.kind === 4 ? 10 : q.kind === 2 || q.kind === 0 ? 4 : 2)) continue; }
        if (VISTA.woodsAt(Rr, x, z) > 0.05) cut++;
        P.keep[k] |= 32;
      }
      return { len, cut };
    };
    // the vista points' cones
    if (!waysOnly) for (const V of P.vistas) {
      const q = { x: V.aim[0], z: V.aim[2], top: V.aim[1], r: 4 }, [ex, ey, ez] = V.eye;
      const d = Math.hypot(q.x - ex, q.z - ez), half = Math.min(14, Math.round(Math.tan(Math.atan2((V.box[3] - V.box[0]) / 2, d) + 4 * DEG) * 30));
      const w = corridor(ex, ey, ez, q, Math.max(6, half) + 3, 160);
      // (f-arrival, vgen 13: and the whole landmark's cone — VISTA.clearCone)
      const c = VISTA.coneOn(g) ? VISTA.clearCone(g, P, V) : null;
      P.windows.push(c ? { vista: V.id, x: Math.round(ex), z: Math.round(ez), lm: V.lm, len: Math.max(w.len, c.len), cut: w.cut + c.cut, cone: c.cells } : { vista: V.id, x: Math.round(ex), z: Math.round(ez), lm: V.lm, len: w.len, cut: w.cut });
    }
    // the ways
    P.lines.forEach((Ln, li) => {
      const n = Ln.pts.length;
      for (const dir of [1, -1]) {
        let run = 0, cands = [];
        for (let k = 0; k < n; k += STEP) {
          const i = dir > 0 ? k : n - 1 - k, [tx, tz] = tangent(Ln, i, dir);
          if (!tx && !tz) continue;
          const [px, pz] = Ln.pts[i], ey = Ln.y[i] + EYE;
          let hit = false;
          for (const L of LM) if (VISTA.sees(g, Rr, P, px, ey, pz, tx, tz, CONE, L, true)) { hit = true; break; }
          if (hit) { run = 0; cands = []; continue; }
          run += STEP;
          // what the land would show here without the woods: the great ones first, the nearest window
          for (const L of LM) {
            const s = VISTA.sees(g, Rr, P, px, ey, pz, tx, tz, CONE, L, false);
            if (s) { cands.push({ i, px, pz, ey, q: { x: s.x, z: s.z, top: s.top, r: s.r }, w: L.great ? 1 : 0.7, d: s.d, lm: L.id }); break; }
          }
          if (run >= 40 && cands.length) {
            const c = cands.reduce((a, b) => (b.w / (1 + b.d / 900) > a.w / (1 + a.d / 900) ? b : a));
            const w = corridor(c.px, c.ey, c.pz, c.q, 6, 220);
            if (w.len > 0) { const l = Math.hypot(c.q.x - c.px, c.q.z - c.pz) || 1; (P._wayLines || (P._wayLines = [])).push([c.px, c.pz, (c.q.x - c.px) / l, (c.q.z - c.pz) / l, w.len, c.lm]); }
            P.windows.push({ line: li, dir, i: c.i, x: Math.round(c.px), z: Math.round(c.pz), lm: c.lm, len: w.len, cut: w.cut });
            run = Math.abs(i - c.i); cands = [];
          }
        }
      }
    });
  };

  // ---- f-arrival (vgen 13; docs/superpowers/plans/2026-10-23-f-arrival.md §3.2): a vista's view cleared as a cone, not
  // a corridor — the corridor (constant width, the line to the landmark's top) fell behind the cone after ~60 blocks and
  // let the woods hide the landmark's lower half (v0.49's arrivals: 15 of 25 wow vistas of two seeds hid more than 10 %
  // of it). Every keep cell whose middle lies in the landmark's span from the eye (all of it: every member of the isles)
  // and 2° more — a crown's reach beyond (a cherry's 9, a dark or fancy oak's 5, the rest 3) —, from 3 blocks to the
  // landmark's near edge (220 at most), where a tree (15 high, on the land's raster ±2) could reach the line to the
  // landmark's lower fifth, becomes VIEW: no tree of the woods, the parkland or a grove stands there.
  VISTA.CONE_VGEN = 13;
  VISTA.coneOn = (g) => !!g && (g.vgen | 0) >= VISTA.CONE_VGEN;
  VISTA.clearCone = function (g, P, V) {
    const L = VISTA.landmarks(g, P).find(l => l.id === V.lm); if (!L) return { len: 0, cut: 0, cells: 0 };
    const Rr = VISTA.rasters(g), [ex, ey, ez] = V.eye, ax = -Math.sin(V.yaw), az = -Math.cos(V.yaw);
    const ang = (vx, vz) => Math.atan2(ax * vz - az * vx, ax * vx + az * vz);   // (signed, from the view's axis)
    let aLo = 9, aHi = -9, dNear = 1e9, dMid = 0, n = 0;
    for (const q of (L.members || [L])) {
      const vx = q.x - ex, vz = q.z - ez, d = Math.hypot(vx, vz), r = q.r || L.r; if (d < 1) continue;
      const a = ang(vx, vz), h = Math.asin(Math.min(1, r / d));
      aLo = Math.min(aLo, a - h); aHi = Math.max(aHi, a + h); dNear = Math.min(dNear, d - r); dMid += d; n++;
    }
    if (!n) return { len: 0, cut: 0, cells: 0 };
    aLo -= 2 * DEG; aHi += 2 * DEG; dMid /= n;
    const sMax = Math.max(12, Math.min(220, dNear)), slope = (L.base + 0.2 * (L.top - L.base) - ey) / dMid;
    // the wedge's box on the keep raster (2-block cells: every cell's middle tested)
    let x0 = ex, x1 = ex, z0 = ez, z1 = ez;
    for (const a of [aLo, aHi, (aLo + aHi) / 2]) for (const s of [sMax / 2, sMax]) {
      const c = Math.cos(a), sn = Math.sin(a), dx = ax * c - az * sn, dz = az * c + ax * sn, r = s / Math.max(0.2, Math.cos(Math.min(1.3, Math.abs(a))));
      x0 = Math.min(x0, ex + dx * r); x1 = Math.max(x1, ex + dx * r); z0 = Math.min(z0, ez + dz * r); z1 = Math.max(z1, ez + dz * r);
    }
    let cells = 0, cut = 0, len = 0;
    const ev = (v) => Math.floor(v / 2) * 2;   // (the raster's cells start at even blocks)
    for (let z = ev(z0 - 12); z <= z1 + 12; z += 2) for (let x = ev(x0 - 12); x <= x1 + 12; x += 2) {
      const k = LAND._keepIdx(x, z); if (k < 0) continue;
      const cx = x + 1, cz = z + 1, vx = cx - ex, vz = cz - ez, s = vx * ax + vz * az;   // (the cell's middle: the raster is 2-aligned)
      if (s < 3 || s > sMax) continue;
      const a = ang(vx, vz), q = LAND.woodAt(g, cx, cz), reach = q.kind === 4 ? 9 : q.kind === 2 || q.kind === 0 ? 5 : 3, m = Math.atan2(reach, s);
      if (a < aLo - m || a > aHi + m) continue;
      if (VISTA.groundAt(Rr, cx, cz) + 17 <= ey + slope * s) continue;   // (no tree there reaches the line)
      if (!(P.keep[k] & 32)) { P.keep[k] |= 32; cells++; if (q.d > 0.05) cut++; }
      if (s > len) len = Math.round(s);
    }
    return { len, cut, cells };
  };
  VISTA.fill = function (g, P, K) {
    const Rr = VISTA.rasters(g), gy = groundOf(g, P);
    for (let round = 0; round < 3; round++) {
      const runs = VISTA.coverage(g, P, true).runs;
      if (!runs.length) break;
      let placed = 0;
      for (const r of runs) {
        const Ln = P.lines[r.line], n = Ln.pts.length, mid = Math.max(0, Math.min(n - 1, Math.round(r.from + r.dir * r.len / 2)));
        const [tx, tz] = tangent(Ln, mid, r.dir), tl = Math.hypot(tx, tz) || 1, hx = tx / tl, hz = tz / tl;
        // the run's samples (every 4): an obelisk is worth as many as see it
        const samp = []; for (let k = 0; k <= r.len; k += 4) { const i = Math.max(0, Math.min(n - 1, r.from + r.dir * k)); const t = tangent(Ln, i, r.dir); samp.push([Ln.pts[i][0], Ln.y[i] + EYE, Ln.pts[i][1], t[0], t[1]]); }
        let best = null;
        for (let dist = 50; dist <= 170; dist += 10) for (let a = -25; a <= 25; a += 5) {
          const ca = Math.cos(a * DEG), sa = Math.sin(a * DEG), x = Math.round(Ln.pts[mid][0] + (hx * ca - hz * sa) * dist), z = Math.round(Ln.pts[mid][1] + (hz * ca + hx * sa) * dist);
          let ok = true, hi = -999, lo = 999;
          for (let dz = -3; dz <= 3 && ok; dz++) for (let dx = -3; dx <= 3; dx++) {
            const qx = x + dx, qz = z + dz;
            if (P.cells.has(ck(qx, qz)) || (LAND.keepAt(P, qx, qz) & (1 | 2 | 4 | 16)) || LAND.zoneAt(g, qx, qz)) { ok = false; break; }
            if (Math.abs(dx) <= 2 && Math.abs(dz) <= 2) { const y = gy(qx, qz); hi = Math.max(hi, y); lo = Math.min(lo, y); }
          }
          if (!ok || hi - lo > 2 || lo <= SEA + 2) continue;
          const L = { x, z, top: hi + 15, base: hi, r: 2 };
          let seen = 0; for (const q of samp) if (VISTA.sees(g, Rr, P, q[0], q[1], q[2], q[3], q[4], CONE, L, false)) seen++;
          const sc = seen + hi * 0.01;
          if (seen && (!best || sc > best.sc)) best = { x, z, y: hi, sc };
        }
        if (!best) continue;
        if (P.pieces.some(p => p.kind === 'obelisk' && Math.hypot(p.x - best.x, p.z - best.z) < 60)) continue;
        obelisk(g, P, K, best.x, best.z, best.y + 1, 13);
        placed++;
      }
      if (!placed) break;
      P._vistaLm = null;
      VISTA.openWindows(g, P, true);
    }
  };
  // ---- a vista's frame and its middle ground: a tree pair beside the walk (the picture's sides; in its own vista's cone —
  // the view is cut round them — but never in a way's window), a grove 50–200 blocks out beside the sight axis (none in
  // a corridor)
  const planTree = (g, P, x, z, kind, view, frameOf, crown) => {
    x = Math.round(x); z = Math.round(z);
    if (LAND.zoneAt(g, x, z) || P.cells.has(ck(x, z)) || (LAND.keepAt(P, x, z) & (1 | 2 | 4 | 16 | (view ? 32 : 0)))) return false;
    // (a frame tree: its crown never in a way's window — test/vista.js: two oaks in windows toward the citadel and the
    // monopteros; its own vista's cone is cut round it)
    // (a window from the way beside the vista toward its own landmark is the vista's view: the frame stands in it)
    if (frameOf && P._wayLines) for (const [px, pz, ux, uz, len, lm] of P._wayLines) {
      if (lm === frameOf.lm && Math.hypot(px - frameOf.x, pz - frameOf.z) < 20) continue;
      const t = (x + 0.5 - px) * ux + (z + 0.5 - pz) * uz; if (t > 1 && t < len + crown && Math.abs(-(x + 0.5 - px) * uz + (z + 0.5 - pz) * ux) < crown + 1.5) return false;
    }
    // (a frame tree's crown never over a way: test/vista.js found an oak's boughs at head height over one)
    if (crown) for (let dz = -crown; dz <= crown; dz++) for (let dx = -crown; dx <= crown; dx++) if (dx * dx + dz * dz <= crown * crown && P.cells.has(ck(x + dx, z + dz))) return false;
    const y0 = groundOf(g, P)(x, z); if (y0 <= SEA + 2) return false;
    if (P.trees.some(t => Math.abs(t.x - x) < 4 && Math.abs(t.z - z) < 4)) return false;
    P.trees.push(frameOf ? { x, z, y: y0 + 1, kind, frame: frameOf.id } : { x, z, y: y0 + 1, kind });
    return true;
  };
  // a world point in a vista's picture: [x, y] in −1…1 (right, up) and the depth, or null behind the eye
  VISTA.ndc = function (V, x, y, z) {
    const dx = x - V.eye[0], dy = y - V.eye[1], dz = z - V.eye[2], sy = Math.sin(V.yaw), cy = Math.cos(V.yaw);
    const f = -dx * sy - dz * cy, r = dx * cy - dz * sy, cp = Math.cos(V.pitch), sp = Math.sin(V.pitch), f2 = f * cp + dy * sp, u2 = -f * sp + dy * cp;
    const t = Math.tan(V.fov * DEG / 2); return f2 <= 0.05 ? null : [r / (f2 * t * ASPECT), u2 / (f2 * t), f2];
  };
  // the landmark's box across the picture: [left, right] in −1…1
  const boxSpan = (V) => { let l = 9, r = -9; const [x0, y0, z0, x1, y1, z1] = V.box; for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) { const q = VISTA.ndc(V, x, y, z); if (q) { l = Math.min(l, q[0]); r = Math.max(r, q[0]); } } return [l, r]; };
  // (f-arrival, vgen 13) the whole landmark across the picture: every member's box (its disc, the landmark's base to the
  // member's top)
  const spanAll = (g, P, V) => {
    const L = VISTA.landmarks(g, P).find(q => q.id === V.lm); if (!L) return boxSpan(V);
    let l = 9, r = -9;
    for (const q of (L.members || [L])) { const rr = q.r || L.r; for (const x of [q.x - rr, q.x + rr]) for (const y of [L.base, q.top]) for (const z of [q.z - rr, q.z + rr]) { const p = VISTA.ndc(V, x, y, z); if (p) { l = Math.min(l, p[0]); r = Math.max(r, p[0]); } } }
    return l <= r ? [l, r] : boxSpan(V);
  };
  VISTA.dressFrame = function (g, P, V) {
    const [ux, uz] = V.u;
    P.trees = P.trees || [];
    // a cherry's arching crown or a broad oak's either side, far enough out that the crowns close the picture's sides and
    // leave the landmark free (from the eye ~50° off the axis, the crowns reaching in to ~25° — and never over the
    // landmark's box: test/vista_preview.js saw a cherry pair hide the isles, looked at from under them)
    V.framed = 0;
    // (a cherry's boughs arch 8–9 blocks: in a narrower lens they reach across the axis — test/vista_preview.js: a pink
    // crown over half the picture under the isles — so it frames the wide pictures, a broad oak the narrow ones)
    const fk = V.fov >= 56 && h01(V.x, V.z, 0x7a1) < 0.5 ? 4 : 0;
    // (f-arrival, vgen 13: the span of the whole landmark — every member of the isles, not the one the vista aims at:
    // an oak 7 blocks out hid a third of them —, and the crown 8 blocks from the eye at least: the v0.49 arrival opened
    // under a cherry's canopy)
    const v13 = VISTA.coneOn(g), span = v13 ? spanAll(g, P, V) : boxSpan(V), reach = fk === 4 ? 8.5 : 5, clearOf = (x, z, sd) => {
      const ex = V.eye[0] + ux * 8, ez = V.eye[2] + uz * 8, dx = ex - x, dz = ez - z, l = Math.hypot(dx, dz) || 1;
      if (v13 && Math.hypot(x + 0.5 - V.eye[0], z + 0.5 - V.eye[2]) - reach < 8) return false;
      const q = VISTA.ndc(V, x + 0.5 + dx / l * reach, V.y + 7, z + 0.5 + dz / l * reach);   // (the crown's inner edge: a cherry's boughs arch far)
      const q4 = VISTA.ndc(V, x + 0.5 + dx / l * 4, V.y + 5, z + 0.5 + dz / l * 4);           // (its body: inside the picture's side, or it frames nothing)
      return !!q && !!q4 && Math.abs(q4[0]) < 0.97 && (sd > 0 ? q[0] > span[1] + 0.08 : q[0] < span[0] - 0.08);
    };
    // (3.5 further out along the walk than the first design: the eye moved from 3 behind the spur's start into its mouth;
    // laid out for the 62° lens with the eye in the mouth — a narrower lens, the eye further back: the trunks turned in
    // by as much as the picture's half width narrows, so the crowns still close its sides)
    const te = V.te === undefined ? 0.5 : V.te, halfH = Math.atan(Math.tan(V.fov * DEG / 2) * ASPECT), narrow = Math.atan(Math.tan(31 * DEG) * ASPECT) - halfH;
    const designed = (fk === 4 ? [[8.5, 11], [9.5, 12], [7.5, 10], [10.5, 12], [6.5, 10], [9.5, 10], [8.5, 14], [10.5, 15]] : [[7.5, 9], [8.5, 10], [6.5, 9], [9.5, 9], [8.5, 8], [10.5, 10], [8.5, 12], [10.5, 13]])
      .map(([ft, fo0]) => [ft, narrow > 0.01 ? (ft - te) * Math.tan(Math.atan2(fo0, ft - 0.5) - narrow) : fo0]);
    // (and where those are taken — the way, a field, a window: further along, the trunk 2–11° outside the picture's
    // side, its crown reaching in)
    const more = []; for (const dd of [8, 10, 12, 14]) for (const a of [2, 5, 8, 11]) more.push([te + dd, dd * Math.tan(halfH + a * DEG)]);
    for (const sd of [-1, 1]) for (const [ft, fo] of designed.concat(more)) {
      const o = sd * fo, x = V.x + ux * ft - uz * o, z = V.z + uz * ft + ux * o;
      if (!clearOf(Math.round(x), Math.round(z), sd)) continue;
      if (planTree(g, P, x, z, fk, false, V, fk === 4 ? 7 : 5)) { V.framed++; break; }
    }
  };
  VISTA.dressGrove = function (g, P, V) {
    const [ux, uz] = V.u, kindHere = (x, z) => { const q = LAND.woodAt(g, x, z); return q.kind === 3 ? 0 : q.kind; };
    P.trees = P.trees || [];
    V.grove = 0; V.groveAt = null;
    const s0 = h01(V.z, V.x, 0x7a2) < 0.5 ? -1 : 1;
    for (const sd of [s0, -s0]) for (const ang of [22, 28, 34, 18]) for (const dist of [90, 60, 130, 170]) {
      if (V.groveAt) break;
      const a = sd * ang * DEG, ca = Math.cos(a), sa = Math.sin(a), gx = V.eye[0] + (ux * ca - uz * sa) * dist, gz = V.eye[2] + (uz * ca + ux * sa) * dist;
      const cx = Math.round(gx), cz = Math.round(gz);
      if (LAND.zoneAt(g, cx, cz) || (LAND.keepAt(P, cx, cz) & (1 | 2 | 4 | 16 | 32)) || g.surfaceY(cx, cz) <= SEA + 2) continue;
      if (LAND.woodAt(g, cx, cz).d >= 0.3) { V.grove = -1; V.groveAt = [cx, cz]; break; }   // (the woods there are the middle ground already)
      let n = 0;
      for (let k = 0; k < 9; k++) { const b = k * 2.4, rr = k === 0 ? 0 : 4 + 6 * h01(k, V.x, 0x7a5); if (planTree(g, P, gx + Math.cos(b) * rr, gz + Math.sin(b) * rr, kindHere(cx, cz), true)) n++; }
      if (n >= 3) { V.grove = n; V.groveAt = [cx, cz]; }
    }
  };

  // ---------------------------------------------------------------- the lighthouse on the far coast (t-land's hook)
  // The lake's east shore — across the water from the beach, the pier and the temple's ways, under the isles — 46 high.
  LAND.lighthouseAt = function (g) { return VISTA.on(g) ? { a0: -0.95, a1: 0.45, H: 46 } : null; };

  // ---------------------------------------------------------------- far forms
  // The landmarks as boxes {x0, y0, z0, x1, y1, z1, c: [r, g, b], k (0 lit, 4 glowing)} in world coordinates, for the
  // tiles that hold their anchor (each drawn once a level): the temple (the horizon only — the far ring has its
  // skyline), the land's towers and the isles' falls.
  VISTA.lodBoxes = function (g, x0, z0, x1, z1, ring) {
    if (!VISTA.on(g) || x1 < -820 || x0 > 820 || z1 < -820 || z0 > 820) return null;
    const out = [], P = LAND.plan(g), inT = (x, z) => x >= x0 && x < x1 && z >= z0 && z < z1;
    if (ring !== 1 && inT(0, -10)) VISTA.templeBoxes(out);
    for (const p of P.pieces) {
      if (!inT(p.x, p.z)) continue;
      if (p.kind === 'lighthouse') { box(out, p.x, p.z, 3.2, p.y, p.top - 5, WHITE); for (let y = p.y + 3; y < p.top - 5; y += 8) box(out, p.x, p.z, 3.3, y, y + 4, RED); box(out, p.x, p.z, 4, p.top - 5, p.top - 4, GREY); box(out, p.x, p.z, 1.7, p.top - 4, p.top - 2, LAMP, 4); box(out, p.x, p.z, 1.2, p.top - 2, p.top, RED); }
      else if (p.kind === 'lookout') { box(out, p.x, p.z, 2.5, p.y, p.top, STONE); box(out, p.x, p.z, 3.5, p.top, p.top + 1, WOOD); box(out, p.x, p.z, 0.6, p.top + 1, p.top + 2, LAMP, 4); }
      else if (p.kind === 'belvedere') { box(out, p.x, p.z, 2.5, p.y, p.top - 5, STONE); box(out, p.x, p.z, 3, p.top - 5, p.top - 3, SLATE); box(out, p.x, p.z, 1.5, p.top - 3, p.top - 1, SLATE); box(out, p.x, p.z, 0.6, p.top - 1, p.top, LAMP, 4); }
      else if (p.kind === 'monopteros') { box(out, p.x, p.z, 6, p.y - 2, p.y, WHITE); box(out, p.x, p.z, 4.3, p.y, p.y + 7, WHITE); box(out, p.x, p.z, 5, p.y + 7, p.y + 9, WHITE); box(out, p.x, p.z, 3, p.y + 9, p.y + 12, WHITE); box(out, p.x, p.z, 0.8, p.y + 12, p.top, GOLD, 4); }
      else if (p.kind === 'obelisk') { box(out, p.x, p.z, 2.5, p.y - 1, p.y + 1, STONE); box(out, p.x, p.z, 1.5, p.y + 1, p.y + 9, WHITE); box(out, p.x, p.z, 0.5, p.y + 9, p.top - 1, WHITE); box(out, p.x, p.z, 0.6, p.top - 1, p.top, GOLD, 4); }
      else if (p.kind === 'windmill') { box(out, p.x, p.z, 2.4, p.y - 8, p.y + 3, WHITE); box(out, p.x, p.z, 1.6, p.y + 3, p.y + 5, ROOF); }
      else if (p.kind === 'waterfall' && p.curtain && p.curtain.length) { const xs = p.curtain.map(c => c[0]), zs = p.curtain.map(c => c[1]); out.push({ x0: Math.min(...xs), x1: Math.max(...xs) + 1, z0: Math.min(...zs), z1: Math.max(...zs) + 1, y0: SEA, y1: p.top + 1, c: FOAM, k: 0 }); }
    }
    for (const f of VISTA.isleFalls(g)) if (inT(f.x, f.z)) out.push({ x0: f.x, x1: f.x + 2, z0: f.z, z1: f.z + 2, y0: f.foot, y1: f.top + 1, c: f.lava ? LAVA : FOAM, k: f.lava ? 4 : 0 });
    return out;
  };
  const WHITE = [232, 236, 240], RED = [200, 60, 50], GREY = [150, 150, 156], LAMP = [255, 214, 140], STONE = [138, 136, 132], WOOD = [110, 84, 56], SLATE = [70, 76, 90], GOLD = [230, 190, 80], ROOF = [160, 70, 52], FOAM = [214, 236, 255], LAVA = [255, 122, 26];
  const box = (out, x, z, r, y0, y1, c, k) => out.push({ x0: x - r + 0.5, x1: x + r + 0.5, z0: z - r + 0.5, z1: z + r + 0.5, y0, y1, c, k: k || 0 });
  // the temple from afar (TRAILER.md §4; gen_temple.js's measures): the three tiers with their light bars, the wings,
  // the fluted towers with their bands, the pad towers' saucers, the domed hall and its lantern spire
  const SL = [108, 122, 140], SLD = [80, 92, 108], BAR = [255, 122, 26], CY = [58, 240, 255], AMB = [255, 176, 42];
  VISTA.templeBoxes = function (out) {
    const B = (x0, x1, y0, y1, z0, z1, c, k) => out.push({ x0, x1: x1 + 1, y0, y1: y1 + 1, z0, z1: z1 + 1, c, k: k || 0 });
    B(-22, 22, Y + 1, Y + 19, -40, 20, SL); B(-22, 22, Y + 20, Y + 20, -40, 20, BAR, 4);
    B(-16, 16, Y + 21, Y + 33, -30, 14, SL); B(-16, 16, Y + 34, Y + 34, -30, 14, BAR, 4);
    B(-10, 10, Y + 35, Y + 43, -22, 8, SL); B(-10, 10, Y + 44, Y + 44, -22, 8, BAR, 4);
    B(-3, 3, Y + 45, Y + 50, -13, -7, SLD); B(0, 0, Y + 51, Y + 55, -10, -10, [255, 58, 58], 4);
    for (const sx of [-1, 1]) {
      B(sx > 0 ? 22 : -55, sx > 0 ? 55 : -22, Y + 1, Y + 27, -28, 15, SL); B(sx > 0 ? 22 : -55, sx > 0 ? 55 : -22, Y + 28, Y + 28, -28, 15, BAR, 4);
      for (const [tx, tz, r, h] of [[50, -24, 4, 74], [24, -37, 3.5, 60]]) {
        const x = sx * tx; out.push({ x0: x - r, x1: x + r + 1, y0: Y + 1, y1: Y + 1 + h, z0: tz - r, z1: tz + r + 1, c: SL, k: 0 });
        for (let t = 11; t < h; t += 12) out.push({ x0: x - r - 0.2, x1: x + r + 1.2, y0: Y + 1 + t, y1: Y + 3 + t, z0: tz - r - 0.2, z1: tz + r + 1.2, c: AMB, k: 4 });
        out.push({ x0: x - 0.6, x1: x + 1.6, y0: Y + 5, y1: Y + h - 4, z0: tz - r - 0.3, z1: tz + r + 1.3, c: CY, k: 4 });
        out.push({ x0: x - r * 0.6, x1: x + r * 0.6 + 1, y0: Y + 1 + h, y1: Y + 1 + h + 8, z0: tz - r * 0.6, z1: tz + r * 0.6 + 1, c: SLD, k: 0 });
        out.push({ x0: x, x1: x + 1, y0: Y + h + 9, y1: Y + h + 13, z0: tz, z1: tz + 1, c: [255, 58, 58], k: 4 });
      }
      const px = sx * 40; out.push({ x0: px - 2, x1: px + 3, y0: Y + 1, y1: Y + 47, z0: 6, z1: 11, c: SL, k: 0 }); out.push({ x0: px - 7, x1: px + 8, y0: Y + 47, y1: Y + 50, z0: 1, z1: 16, c: SLD, k: 0 }); out.push({ x0: px - 7.2, x1: px + 8.2, y0: Y + 48, y1: Y + 49, z0: 0.8, z1: 16.2, c: CY, k: 4 });
    }
    // the domed hall: the drum, the dome in two steps, the lantern (amber glass) and its spire
    out.push({ x0: 57, x1: 82, y0: Y + 1, y1: Y + 8, z0: -17, z1: 8, c: SL, k: 0 }, { x0: 59, x1: 80, y0: Y + 8, y1: Y + 14, z0: -15, z1: 6, c: SL, k: 0 }, { x0: 62, x1: 77, y0: Y + 14, y1: Y + 19, z0: -12, z1: 3, c: SL, k: 0 });
    out.push({ x0: 66, x1: 73, y0: Y + 19, y1: Y + 24, z0: -8, z1: -1, c: AMB, k: 4 }, { x0: 66, x1: 73, y0: Y + 24, y1: Y + 25, z0: -8, z1: -1, c: BAR, k: 4 }, { x0: 67, x1: 72, y0: Y + 25, y1: Y + 27, z0: -7, z1: -2, c: SLD, k: 0 }, { x0: 69, x1: 70, y0: Y + 27, y1: Y + 31, z0: -5, z1: -4, c: [255, 58, 58], k: 4 });
    return out;
  };
  // the designed isles' falls, as gen_realm.js lays them (the same walk out from the centre, the same curtain's foot):
  // {x, z, top, foot, lava}
  VISTA.isleFalls = function (g) {
    if (g._vistaFalls) return g._vistaFalls;
    const out = []; let bridges = null;
    if (VR.IslesGen && g.islandAt) for (const I of VR.IslesGen.list(g)) for (let f = 0; f < (I.falls || 0); f++) {
      const a = ((I.seed * 0.618 + f * 0.37) % 1) * Math.PI * 2;
      let fx = 0, fz = 0, ft = null;
      for (let r = 0; r < I.r * 1.4; r += 1) { const px = Math.round(I.x + Math.cos(a) * r), pz = Math.round(I.z + Math.sin(a) * r), J = g.islandAt(px, pz); if (J && J.isle === I) { fx = px; fz = pz; ft = J; } else if (ft) break; }
      if (!ft) continue;
      const o1 = [Math.round(Math.cos(a)), Math.round(Math.sin(a))], fs = ((I.seed | 0) * 31 + f * 17) >>> 0, base = 18 + fs % 12;
      const x = fx + o1[0] - (o1[0] > 0 ? 1 : 0), z = fz + o1[1] - (o1[1] > 0 ? 1 : 0);
      // (a curtain over another island's top ends on it: not a fall into the void)
      // (nor one that meets a bridge or the viaduct between the isles under its lip)
      if (!bridges) { bridges = new Set(); const ch = VR.IslesGen.build(g); for (const b of ch.values()) { for (let i = 0; i < b.o.length; i += 4) if (b.o[i + 3]) bridges.add(b.o[i] * 65536 + b.o[i + 2]); } }
      // (and where every cell of the 2 × 2 is the isle's own ground, the water only fills the rim pool: no curtain)
      let over = false, free = 0; for (const [ox, oz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const J = g.islandAt(x + ox, z + oz); if ((J && J.isle !== I && J.top < ft.top) || bridges.has((x + ox) * 65536 + z + oz)) over = true; if (!J || J.isle !== I || J.top < ft.top - 1) free++; }
      if (over || !free) continue;
      out.push({ x, z, top: ft.top, foot: ft.top - base - 6, lava: !!I.lava, isle: I.name });
    }
    return (g._vistaFalls = out);
  };

  // ============================================================================ the sight (f-arrival · R50-02)
  // docs/superpowers/plans/2026-10-23-f-arrival.md §3. What a vista's eye sees of its landmark — without a chunk: a model of
  // the view from what the plan knows — the land's surface (surfaceY; the lakes at the sea's level), the trees as their
  // builders plant them (the woods' grid, the parkland's solo trees, the plan's own: planted into a sparse recorder — the
  // exact cells), the plan's pieces (P.ops: the spur, the gates, the towers; their air cuts the land) — and the landmark
  // as its far form, what the game draws at those distances (the temple's and the citadel's boxes, the isles' columns,
  // the station's tower on its peak, the land's towers). Rays from the eye:
  //   VISTA.aim(g, P, V)          the arrival's camera: at the vista's eye, aimed at the landmark's silhouette, the lens
  //                               narrowed (FOV_MIN … the vista's own, FOV_MAX at most) until the silhouette fills TARGET of
  //                               the frame, its top under the frame's top
  //   VISTA.sight(g, P, V, cam)   at a camera: share (the silhouette's rays of the frame's), hidden (of them, stopped nearer
  //                               than the landmark — outside its own footprint), near (of the upper half's rays, stopped
  //                               within NEAR blocks), ok = share ≥ SHARE, hidden ≤ HIDE, near = 0
  //   VISTA.arrivals(g, P, o)     the worker's records (worker_main.js 'vistas'): every vista's; the wow ones measured in
  //                               the order of their score until the first ok (first.js FI.pick takes the best ok)
  // test/arrival.js §3 checks the picks with real blocks (rays through the generated chunks).
  const SIGHT = VISTA.SIGHT = { W: 64, H: 36, NEAR: 6, HIDE: 0.10, SHARE: 0.09, TARGET: 0.13, FOV_MIN: 27, FOV_MAX: 62, REACH: 460, SW: 80, SH: 45, SFOV: 80 };
  const HITS = { arr: null };
  const hitsOf = () => {
    if (HITS.arr && HITS.arr.length === R.T.flags.length) return HITS.arr;
    const F = VR.F, a = new Uint8Array(R.T.flags.length);
    for (let s = 1; s < a.length; s++) { const f = R.T.flags[s]; a[s] = (f & (F.OPAQUE | F.LEAVES | F.FLUID)) || ((f & F.SOLID) && !(f & F.PLANT)) ? 1 : 0; }
    return (HITS.arr = a);
  };
  // the landmark as the game draws it far: {boxes (6 numbers a box), isles (discs: the columns of islandAt), peak (a disc
  // of land above `above`), x, z, r, base, top}
  VISTA.shape = function (g, P, id) {
    const L = VISTA.landmarks(g, P).find(l => l.id === id); if (!L) return null;
    const S = { id, x: L.x, z: L.z, r: L.r, base: L.base, top: L.top, boxes: [], isles: null, peak: null, discs: (L.members || [L]).map(q => ({ x: q.x, z: q.z, r: Math.min(60, (q.r || L.r) + 6) })) };
    const add = (x0, y0, z0, x1, y1, z1) => S.boxes.push(x0, y0, z0, x1, y1, z1);
    if (id === 'temple') { const out = []; VISTA.templeBoxes(out); for (const b of out) add(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1); }
    else if (id === 'citadel') {
      const CIT = VR.CitadelGen, s = CIT && CIT.heartSite ? CIT.heartSite(g, HEART.CITADEL) : null;
      if (s) for (const b of CIT.lodBoxes(s, g)) {
        if (b.night !== undefined) continue;   // (the beam: the night's)
        if (b.slits) { add(b.x - b.w, b.y0, b.z - b.r - 0.6, b.x + b.w, b.y1, b.z + b.r + 0.6); add(b.x - b.r - 0.6, b.y0, b.z - b.w, b.x + b.r + 0.6, b.y1, b.z + b.w); }
        else add(b.x - b.r, b.y0, b.z - b.r, b.x + b.r, b.y1, b.z + b.r);
      }
    } else if (id === 'isles') S.isles = (L.members || []).map(q => ({ x: q.x, z: q.z, r: q.r + 5 }));
    else if (id === 'station') {
      const STA = VR.StationGen, s = STA && STA.site ? STA.site(g) : null;
      if (s) {
        // (gen_station.js: the tower r 6–8 and 42 high, the mast and its disc, the radial modules of three levels, 5 wide)
        add(s.x - 6.2, s.y - 14, s.z - 6.2, s.x + 7.2, s.y + 43, s.z + 7.2); add(s.x - 0.5, s.y + 43, s.z - 0.5, s.x + 1.5, s.y + 72, s.z + 1.5); add(s.x - 5, s.y + 69, s.z - 5, s.x + 6, s.y + 71, s.z + 6);
        for (let lvl = 0; lvl < 3; lvl++) for (let k = 0; k < 4; k++) {
          const a = k * Math.PI / 2 + lvl * Math.PI / 4 + 0.3, y0 = s.y + 6 + lvl * 12, len = 9 + (lvl === 1 ? 3 : 0);
          for (let u = 6.5; u <= 5 + len; u += 3) add(s.x + Math.cos(a) * u - 1.5, y0, s.z + Math.sin(a) * u - 1.5, s.x + Math.cos(a) * u + 2.5, y0 + 7, s.z + Math.sin(a) * u + 2.5);
        }
      }
      S.peak = { x: L.x, z: L.z, r: L.r + 6, above: L.base };
    } else {
      const lb = VISTA.lodBoxes(g, L.x - L.r - 8, L.z - L.r - 8, L.x + L.r + 9, L.z + L.r + 9, 2) || [];
      for (const b of lb) add(b.x0, b.y0, b.z0, b.x1, b.y1, b.z1);
    }
    if (!S.boxes.length && !S.isles && !S.peak) { add(L.x - L.r, L.base, L.z - L.r, L.x + L.r + 1, L.top + 1, L.z + L.r + 1); S.coarse = true; }
    return S;
  };
  // the camera's frame: forward f, right r, up u (the game's: forward (−sin yaw, ·, −cos yaw)); the ray of the frame's
  // point (nx, ny) in −1…1, normalised into d
  const camBasis = (cam) => { const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), f = [-Math.sin(cam.yaw) * cp, sp, -Math.cos(cam.yaw) * cp], r = [Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)]; return { f, r, u: [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], th: Math.tan(cam.fov * DEG / 2) }; };
  const rayOf = (B, nx, ny, d) => { const a = nx * B.th * ASPECT, b = ny * B.th; d[0] = B.f[0] + B.r[0] * a + B.u[0] * b; d[1] = B.f[1] + B.r[1] * a + B.u[1] * b; d[2] = B.f[2] + B.r[2] * a + B.u[2] * b; const l = Math.hypot(d[0], d[1], d[2]); d[0] /= l; d[1] /= l; d[2] /= l; return d; };
  // where a ray from e along d (unit) meets the landmark first: the distance, or Infinity
  function landmarkHit(g, S, e, d, cache) {
    let best = Infinity;
    const B = S.boxes, ix = 1 / (d[0] || 1e-12), iy = 1 / (d[1] || 1e-12), iz = 1 / (d[2] || 1e-12);
    for (let k = 0; k < B.length; k += 6) {
      let t0 = (B[k] - e[0]) * ix, t1 = (B[k + 3] - e[0]) * ix; if (t0 > t1) { const q = t0; t0 = t1; t1 = q; }
      let u0 = (B[k + 1] - e[1]) * iy, u1 = (B[k + 4] - e[1]) * iy; if (u0 > u1) { const q = u0; u0 = u1; u1 = q; }
      if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1;
      let v0 = (B[k + 2] - e[2]) * iz, v1 = (B[k + 5] - e[2]) * iz; if (v0 > v1) { const q = v0; v0 = v1; v1 = q; }
      if (v0 > t0) t0 = v0; if (v1 < t1) t1 = v1;
      if (t1 >= t0 && t1 > 0) { const t = Math.max(0, t0); if (t < best) best = t; }
    }
    const hs = Math.hypot(d[0], d[2]);
    const march = (q, test) => {   // along the ray through a disc (x, z, r), a block at a time
      if (hs < 1e-6) return;
      const ox = e[0] - q.x, oz = e[2] - q.z, a = hs * hs, b = 2 * (ox * d[0] + oz * d[2]), c = ox * ox + oz * oz - q.r * q.r, D = b * b - 4 * a * c;
      if (D < 0) return;
      const sq = Math.sqrt(D), t0 = Math.max(0, (-b - sq) / (2 * a)), t1 = Math.min(best, (-b + sq) / (2 * a)), st = 0.9 / hs;
      for (let t = t0; t <= t1; t += st) { const x = e[0] + d[0] * t, y = e[1] + d[1] * t, z = e[2] + d[2] * t; if (test(Math.floor(x), y, Math.floor(z))) { if (t < best) best = t; return; } }
    };
    if (S.isles) for (const q of S.isles) march(q, (x, y, z) => { const k = x * 65536 + z; let J = cache.isl.get(k); if (J === undefined) { J = g.islandAt ? g.islandAt(x, z) : null; J = J ? [J.bottom, J.top] : null; cache.isl.set(k, J); } return !!J && y >= J[0] && y <= J[1] + 1; });
    if (S.peak) march(S.peak, (x, y, z) => y >= S.peak.above && y <= cache.surf(x, z) + 1);
    return best;
  }
  // the distance at which a ray from e along d enters the landmark's footprint (its own land, trees and rock are its)
  function footprintAt(S, e, d) {
    let best = Infinity; const hs = Math.hypot(d[0], d[2]); if (hs < 1e-6) return best;
    for (const q of S.discs) {
      const ox = e[0] - q.x, oz = e[2] - q.z, a = hs * hs, b = 2 * (ox * d[0] + oz * d[2]), c = ox * ox + oz * oz - q.r * q.r, D = b * b - 4 * a * c;
      if (D < 0) continue;
      const sq = Math.sqrt(D), t0 = (-b - sq) / (2 * a), t1 = (-b + sq) / (2 * a);
      if (t1 > 0) best = Math.min(best, Math.max(0, t0));
    }
    return best;
  }
  // a cache of the land's surface: exact columns within 40 blocks of the eye, 4-block cells beyond (as far.js's forms)
  function surfCache(g, e) {
    const near = new Map(), far = new Map();
    return (x, z) => {
      if (Math.abs(x - e[0]) <= 40 && Math.abs(z - e[2]) <= 40) { const k = x * 65536 + z; let h = near.get(k); if (h === undefined) { h = g.surfaceY(x, z); near.set(k, h); } return h; }
      const X = x >> 2, Z = z >> 2, k = X * 65536 + Z; let h = far.get(k); if (h === undefined) { h = g.surfaceY(X * 4 + 2, Z * 4 + 2); far.set(k, h); } return h;
    };
  }
  // the arrival's camera: the silhouette from a wide look round the vista's own (rays at the landmark alone), the lens
  // that makes it TARGET of the frame, the aim at its middle, its top a little under the frame's top
  VISTA.aim = function (g, P, V, S) {
    S = S || VISTA.shape(g, P, V.lm);
    const cache = { isl: new Map(), surf: surfCache(g, V.eye) };
    const wide = { yaw: V.yaw, pitch: V.pitch, fov: SIGHT.SFOV }, Bw = camBasis(wide), d = [0, 0, 0];
    const dA = (2 * Bw.th / SIGHT.SH) * (2 * Bw.th * ASPECT / SIGHT.SW);   // a ray's patch of the frame (tangent plane)
    let w = 0, sx = 0, sy = 0, sz = 0, top = -9, lo = 9, aLo = 9, aHi = -9, n = 0;
    for (let j = 0; j < SIGHT.SH; j++) for (let i = 0; i < SIGHT.SW; i++) {
      const nx = (i + 0.5) / SIGHT.SW * 2 - 1, ny = 1 - (j + 0.5) / SIGHT.SH * 2;
      rayOf(Bw, nx, ny, d);
      if (landmarkHit(g, S, V.eye, d, cache) === Infinity) continue;
      const a = nx * Bw.th * ASPECT, b = ny * Bw.th, sa = dA / Math.pow(1 + a * a + b * b, 1.5);   // its solid angle
      n++; w += sa; sx += d[0] * sa; sy += d[1] * sa; sz += d[2] * sa;
      const el = Math.asin(d[1]), az = Math.atan2(-d[0], -d[2]) - V.yaw, azn = Math.atan2(Math.sin(az), Math.cos(az));
      if (el > top) top = el; if (el < lo) lo = el; if (azn < aLo) aLo = azn; if (azn > aHi) aHi = azn;
    }
    if (!n) return { eye: V.eye.slice(), yaw: V.yaw, pitch: V.pitch, fov: V.fov, n: 0, omega: 0 };
    const cl = Math.hypot(sx, sy, sz), c = [sx / cl, sy / cl, sz / cl], yaw = Math.atan2(-c[0], -c[2]), elc = Math.asin(c[1]);
    // the frame's solid angle at a vertical lens f: a rectangular pyramid of half-tangents (ASPECT·t, t)
    const omega = (f) => { const t = Math.tan(f * DEG / 2), A = ASPECT * t; return 4 * Math.asin(A * t / Math.sqrt((1 + A * A) * (1 + t * t))); };
    const fmax = Math.max(SIGHT.FOV_MAX, V.fov);
    let lo2 = SIGHT.FOV_MIN, hi2 = fmax;
    for (let k = 0; k < 30; k++) { const m = (lo2 + hi2) / 2; if (w / omega(m) > SIGHT.TARGET) lo2 = m; else hi2 = m; }
    let fov = Math.min(fmax, Math.max(SIGHT.FOV_MIN, (lo2 + hi2) / 2));
    // (it fits: its width within 90 % of the frame's, its height within 80 %)
    const half = Math.max(Math.abs(aLo - (yaw - V.yaw)), Math.abs(aHi - (yaw - V.yaw)));
    const needH = Math.atan(Math.tan(Math.min(1.45, half / 0.9)) / ASPECT) * 2 / DEG, needV = (top - lo) / 0.8 / DEG;
    fov = Math.min(fmax, Math.max(fov, needH, needV));
    // (the middle at 46 % from the top, the top at least 12 % under the frame's top; looking up 20° at most, down 8°)
    const f = fov * DEG, pitch = Math.max(-8 * DEG, Math.min(20 * DEG, Math.max(elc + 0.04 * f, top - 0.38 * f)));
    return { eye: V.eye.slice(), yaw: +yaw.toFixed(4), pitch: +pitch.toFixed(4), fov: +fov.toFixed(1), n, omega: +w.toFixed(5) };
  };
  // the occluders round a view: the cells of the trees and the plan's pieces over a region (the frame's footprint on the
  // land out to `reach` and its trees' crowns), the land's surface
  function scene(g, P, cam, reach) {
    const B = camBasis(cam), d = [0, 0, 0], e = cam.eye;
    let x0 = e[0], x1 = e[0], z0 = e[2], z1 = e[2];
    for (const [nx, ny] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0], [-1, 0], [1, 0]]) { rayOf(B, nx, ny, d); const hl = Math.hypot(d[0], d[2]) || 1e-6, x = e[0] + d[0] / hl * reach, z = e[2] + d[2] / hl * reach; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const M = 14, bx0 = Math.floor(x0) - M, bz0 = Math.floor(z0) - M, bx1 = Math.ceil(x1) + M, bz1 = Math.ceil(z1) + M, NX = bx1 - bx0 + 1, NZ = bz1 - bz0 + 1;
    const cells = new Map(), colTop = new Int16Array(NX * NZ).fill(-1), H = hitsOf(), F = VR.F;
    const colOf = (x, z) => { const ix = x - bx0, iz = z - bz0; return ix < 0 || iz < 0 || ix >= NX || iz >= NZ ? -1 : ix * NZ + iz; };
    const setCell = (x, y, z, s) => { const c = colOf(x, z); if (c < 0 || y < 0 || y > 255) return; cells.set(c * 256 + y, s); if (s > 0 && H[s] && y > colTop[c]) colTop[c] = y; };
    // the plan's pieces, in the order they are stamped (air: -1, a cut in the land)
    const cx0 = bx0 >> 4, cx1 = bx1 >> 4, cz0 = bz0 >> 4, cz1 = bz1 >> 4;
    if (P.ops) for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) { const b = P.ops.get(cx * 4096 + cz); if (b) for (let i = 0; i < b.length; i += 4) setCell(b[i], b[i + 1], b[i + 2], b[i + 3] || -1); }
    // the trees, into a recorder with ColumnWriter's rules (a log takes a leaf's cell, a leaf only air)
    const rec = {
      v13: GEN.treeFix(g), ok: () => true,
      get: (x, y, z) => { const c = colOf(x, z); if (c < 0) return 0; const v = cells.get(c * 256 + y); return v > 0 ? v : 0; },
      set: (x, y, z, s) => setCell(x, y, z, s || -1),
      place: (x, y, z, s, mode) => {
        const c = colOf(x, z); if (c < 0 || y < 0 || y > 255) return false;
        const cur = cells.get(c * 256 + y);
        if (!(cur > 0)) { setCell(x, y, z, s); return true; }
        const fl = R.T.flags[cur];
        if (mode === 1) { if ((fl & (F.LEAVES | F.REPLACE | F.PLANT)) || ((fl & F.FLUID) && (fl & F.WATER))) { setCell(x, y, z, s); return true; } return false; }
        if (mode === 2 || ((fl & F.REPLACE) && !(fl & F.FLUID))) { setCell(x, y, z, s); return true; }
        return false;
      },
    };
    // (only the trees whose crown may reach into the frame: their foot within its horizontal wedge, 10 blocks to spare)
    const half = Math.atan(B.th * ASPECT / Math.max(0.2, Math.cos(Math.abs(cam.pitch) + Math.atan(B.th)))) + 4 * DEG;
    const inWedge = (x, z) => { const vx = x + 0.5 - e[0], vz = z + 0.5 - e[2], dd = Math.hypot(vx, vz); if (dd < 12) return true; if (dd > reach + 12) return false; let a = Math.atan2(-vx, -vz) - cam.yaw; a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); return a <= half + Math.atan2(10, dd); };
    rec.t18 = GEN.trees2(g);   // (t-trees2: the sight model plants the trees the world grows)
    if (LAND.woodsTrees) { LAND.woodsTrees(g, P, rec, bx0 + 6, bz0 + 6, bx1 - 6, bz1 - 6, inWedge); LAND.soloTrees(g, P, rec, bx0 + 6, bz0 + 6, bx1 - 6, bz1 - 6, inWedge); }
    if (P.trees && LAND.planTree) for (const t of P.trees) if (t.x >= bx0 + 6 && t.x <= bx1 - 6 && t.z >= bz0 + 6 && t.z <= bz1 - 6 && inWedge(t.x, t.z)) LAND.planTree(g, rec, t);
    let maxY = 0; for (let i = 0; i < colTop.length; i++) if (colTop[i] > maxY) maxY = colTop[i];
    return { cells, colTop, colOf, bx0, bz0, NX, NZ, surf: surfCache(g, e), H, maxY };
  }
  // the first occluder along a ray (block by block): its distance, or Infinity before tMax
  function occluderHit(Sc, e, d, tMax) {
    let x = Math.floor(e[0]), y = Math.floor(e[1]), z = Math.floor(e[2]);
    const sx = d[0] > 0 ? 1 : -1, sy = d[1] > 0 ? 1 : -1, sz = d[2] > 0 ? 1 : -1;
    const tdx = Math.abs(1 / (d[0] || 1e-12)), tdy = Math.abs(1 / (d[1] || 1e-12)), tdz = Math.abs(1 / (d[2] || 1e-12));
    let tx = (d[0] > 0 ? x + 1 - e[0] : e[0] - x) * tdx, ty = (d[1] > 0 ? y + 1 - e[1] : e[1] - y) * tdy, tz = (d[2] > 0 ? z + 1 - e[2] : e[2] - z) * tdz, t = 0;
    const cells = Sc.cells, top = Sc.colTop, H = Sc.H;
    while (t < tMax) {
      if (d[1] > 0 && y > Sc.maxY && y > 215) return Infinity;   // (above every tree, piece and hill: the sky)
      if (y > 262 && d[1] >= 0) return Infinity;
      if (y < 1) return t;
      const c = Sc.colOf(x, z);
      if (c >= 0 && y <= top[c]) { const v = cells.get(c * 256 + y); if (v > 0 && H[v]) return t; }
      if (y <= Math.max(Sc.surf(x, z), SEA)) { const v = c >= 0 ? cells.get(c * 256 + y) : undefined; if (v !== -1) return t; }
      if (tx < ty && tx < tz) { t = tx; tx += tdx; x += sx; }
      else if (ty < tz) { t = ty; ty += tdy; y += sy; }
      else { t = tz; tz += tdz; z += sz; }
    }
    return Infinity;
  }
  VISTA.sight = function (g, P, V, cam, S) {
    S = S || VISTA.shape(g, P, V.lm);
    cam = cam || VISTA.aim(g, P, V, S);
    const dl = Math.hypot(S.x - cam.eye[0], S.z - cam.eye[2]), reach = Math.min(SIGHT.REACH, dl + S.r + 8);
    const Sc = scene(g, P, cam, reach), cache = { isl: new Map(), surf: Sc.surf };
    const B = camBasis(cam), d = [0, 0, 0], W = SIGHT.W, H = SIGHT.H;
    let lm = 0, hid = 0, near = 0, clutter = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      rayOf(B, (i + 0.5) / W * 2 - 1, 1 - (j + 0.5) / H * 2, d);
      const tl = landmarkHit(g, S, cam.eye, d, cache), tf = footprintAt(S, cam.eye, d);
      const to = occluderHit(Sc, cam.eye, d, Math.min(tl, tf, reach));
      if (tl < Infinity) { lm++; if (to < tl - 1.5) hid++; }
      if (j < H / 2) { if (to < SIGHT.NEAR) near++; if (to < 20) clutter++; }
    }
    const share = lm / (W * H), hidden = lm ? hid / lm : 1, nearF = near / (W * H / 2);
    return { ok: share >= SIGHT.SHARE && hidden <= SIGHT.HIDE && near === 0, share: +share.toFixed(4), hidden: +hidden.toFixed(4), near: +nearF.toFixed(4), clutter: +(clutter / (W * H / 2)).toFixed(4), fov: cam.fov, cells: Sc.cells.size };
  };
  // the worker's records of a world's vistas (worker_main.js 'vistas' → first.js): the wow ones measured, best score first,
  // until one is ok (o.budget ms, o.max vistas at most)
  VISTA.arrivals = function (g, P, o) {
    o = o || {};
    const recs = (P.vistas || []).map(v => ({ id: v.id, x: v.x, y: v.y, z: v.z, u: v.u, eye: v.eye, yaw: v.yaw, pitch: v.pitch, fov: v.fov, lm: v.lm, wow: !!v.wow, score: v.score, aim: v.aim, d: v.d }));
    const order = recs.filter(r => r.wow && Number.isFinite(r.score)).sort((a, b) => b.score - a.score || (String(a.id) < String(b.id) ? -1 : 1));
    const t0 = Date.now(), budget = o.budget || 5000, max = o.max || 8;
    let n = 0;
    for (const r of order) {
      if (n >= max || Date.now() - t0 > budget) break;
      n++;
      const V = P.vistas.find(v => v.id === r.id);
      try {
        const S = VISTA.shape(g, P, V.lm), cam = VISTA.aim(g, P, V, S), s = VISTA.sight(g, P, V, cam, S);
        r.arrive = { eye: cam.eye, yaw: cam.yaw, pitch: cam.pitch, fov: cam.fov };
        r.sight = s;
        if (s.ok) break;
      } catch (e) { if (VR.VillageGen && VR.VillageGen.probe && e === VR.VillageGen.probe) throw e; r.sight = { ok: false, err: String((e && e.message) || e) }; }
    }
    return recs;
  };
})(VR);
