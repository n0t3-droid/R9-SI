// ============================================================================
// Landstraßen · country roads between the villages (vgen 26, v0.75). Wide, gentle, drivable: two lanes of asphalt with
// white edge lines and a dashed centre line, gravel shoulders, the land cut or filled at 45° beside them (Weiche Natur
// sculpts those slopes), bridges over rivers, lakes and valleys. Deterministic per world seed, like the sky rails
// (gen_rails.js), and laid after every other structure of a chunk:
//   links   each village to its east and to its south neighbour (the next cell; a diagonal cell only when that one
//           holds no village, two cells on when both are empty) — a net of roads over the land
//   gates   where a road leaves a village: toward the neighbour, kept clear of the rail station and of the other gates; a
//           modern town's gates are its straight streets along the axes. gen_village.js lays a street to every gate
//   line    A* over a 16-block lattice of the land (slope, water, other villages, the rail lines, the citadel), the path
//           smoothed into curves (Chaikin), resampled every block; the height follows the land within an 11 % grade,
//           smoothed, at least two blocks over water (in Nahtlos the asphalt's one-block steps are ramps)
//   apply   each column of the corridor by its exact distance from the centre line: carriageway, shoulder or slope; a
//           column that holds something built (a house, a wall, a station) is left as it is
//   near    the roads round a point for the game (worker 'roads'): the traffic (autos.js) and the map
// ============================================================================
(function (VR) {
  'use strict';
  const VG = VR.VillageGen, M = VR.M;
  if (!VG) return;
  const SEA = VR.C.SEA, F = VR.F, R = VR.R;
  const RD = VR.RoadGen = {};
  const STEP = 16, MAXLEN = 1350, GRADE = 0.11, AGRADE = 0.06, WH = 1.4, PILLAR = 16, DS = 3;   // (the A* lattice, the grade the road holds, the one the search prefers, its heuristic's weight, the profile's sample spacing)
  const HALF = 4.5, SHOULDER = 5.5;            // carriageway |w| < 4.5 (9 cells), gravel to 5.5, then the slopes
  RD.on = (g) => !!(g && VR.GEN && g.vgen >= (VR.GEN.ROADS_VGEN || 1e9) && g.singleBiome < 0 && !g.flat && g.climateAt && g.surfaceY);
  RD.HALF = HALF; RD.SHOULDER = SHOULDER; RD.GRADE = GRADE;

  // ---------------------------------------------------------------- which villages link up
  const mkLink = (a, b) => a.id < b.id ? { key: 'r' + a.id + '|' + b.id, a, b } : { key: 'r' + b.id + '|' + a.id, a: b, b: a };
  // the nearest site among cands in a 120° cone round (dx, dz)
  function pick(s, cands, dx, dz) {
    let best = null, bd = MAXLEN * MAXLEN;
    for (const o of cands) {
      if (!o || o.id === s.id) continue;
      const ex = o.x - s.x, ez = o.z - s.z, d2 = ex * ex + ez * ez, along = ex * dx + ez * dz;
      if (along <= 0 || along * along < d2 * 0.25) continue;
      if (d2 < bd) { bd = d2; best = o; }
    }
    return best;
  }
  // the links a site starts: east and south
  RD.out = function (g, s) {
    if (!s) return [];
    const C = g._roadOut || (g._roadOut = new Map());
    let L = C.get(s.id); if (L) return L;
    if (C.size > 900) C.clear();
    const S = (i, j) => VG.site(g, i, j), i = s.i, j = s.j;
    const e1 = S(i + 1, j), s1 = S(i, j + 1);
    const E = e1 ? pick(s, [e1], 1, 0) : pick(s, [S(i + 1, j - 1), S(i + 1, j + 1)], 1, 0) || pick(s, [S(i + 2, j)], 1, 0);
    const So = s1 ? pick(s, [s1], 0, 1) : pick(s, [S(i - 1, j + 1), S(i + 1, j + 1)], 0, 1) || pick(s, [S(i, j + 2)], 0, 1);
    L = [];
    for (const o of [E, So]) if (o) { const lk = mkLink(s, o); if (!L.some((l) => l.key === lk.key)) L.push(lk); }
    C.set(s.id, L);
    return L;
  };
  // every link touching a site: its own and those of the west and north neighbours that end at it
  RD.linksOf = function (g, s) {
    if (!s) return [];
    const L = [], add = (lk) => { if (lk && !L.some((l) => l.key === lk.key)) L.push(lk); };
    for (const lk of RD.out(g, s)) add(lk);
    for (const [di, dj] of [[-1, 0], [-1, -1], [-1, 1], [-2, 0], [0, -1], [-1, -1], [1, -1], [0, -2]]) {
      const o = VG.site(g, s.i + di, s.j + dj); if (!o) continue;
      for (const lk of RD.out(g, o)) if (lk.a.id === s.id || lk.b.id === s.id) add(lk);
    }
    L.sort((p, q) => (p.key < q.key ? -1 : p.key > q.key ? 1 : 0));
    return L;
  };

  // ---------------------------------------------------------------- the gates
  const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const AXES = [0, Math.PI / 2, Math.PI];      // a modern town's streets (east, south, west; the hall stands north)
  // where the rail line leaves a site (its station, gen_rails.js): the directions roads keep away from
  function railExits(g, s) {
    const RG = VR.RailGen, out = [];
    if (!RG || !RG.linksOf) return out;
    for (const lk of RG.linksOf(g, s)) {
      const Ln = RG.line(g, lk); if (!Ln || !Ln.pts.length) continue;
      const P = lk.a.id === s.id ? Ln.pts[0] : Ln.pts[Ln.pts.length - 1];
      out.push(Math.atan2(P[1] - s.z, P[0] - s.x));
    }
    return out;
  }
  // [{key, ang}] — the angle (x += cos, z += sin) each road leaves the site at
  RD.gates = function (g, s) {
    if (!s || !RD.on(g)) return [];
    const C = g._roadGates || (g._roadGates = new Map());
    let G = C.get(s.id); if (G) return G;
    if (C.size > 900) C.clear();
    const links = RD.linksOf(g, s);
    G = links.map((lk) => { const o = lk.a.id === s.id ? lk.b : lk.a; return { key: lk.key, ang: Math.atan2(o.z - s.z, o.x - s.x) }; });
    const axis = s.style === 'modern' && g.vgen >= 21, rad = VG.siteRad(g, s);
    // how wet the way out along an angle is: the samples in water (a lake, a bay, a river) or on its shore, from near the
    // plaza to beyond the edge — a street ends at a shore it cannot cross (gen_village.js), so a gate looks for dry land
    // (and how rough: a step of more than 3 blocks between samples 6 apart is ground a street cannot climb)
    const wetness = (a) => { let n = 0, prev = null; for (let r = 24; r <= rad + 34; r += 6) { const x = Math.round(s.x + Math.cos(a) * r), z = Math.round(s.z + Math.sin(a) * r), h = g.surfaceY(x, z); if (h <= SEA + 2 || (g.waterTop && g.waterTop(x, z) >= 0)) n++; else if (prev !== null && Math.abs(h - prev) > 3) n++; prev = h; } return n; };
    if (axis) {
      // the axis street for each gate: the nearest free one, a dry one before a wet one (the nearest gates choose first)
      const used = new Set(), wet = AXES.map(wetness);
      const cost = (k, n) => Math.abs(wrapA(G[k].ang - AXES[n])) + wet[n] * 0.12;
      const order = G.map((q, k) => k).sort((p, q) => Math.min(...AXES.map((a, n) => cost(p, n))) - Math.min(...AXES.map((a, n) => cost(q, n))));
      for (const k of order) {
        let best = -1, bd = 1e9;
        AXES.forEach((a, n) => { const d = cost(k, n); if (!used.has(n) && d < bd) { bd = d; best = n; } });
        if (best >= 0) { used.add(best); G[k].ang = AXES[best]; } else G[k].ang = -Math.PI / 2;
      }
    } else {
      const rails = railExits(g, s);
      // a gate whose way out is wet turns toward the driest way within 60°, 15° at a time
      for (const q of G) {
        let w = wetness(q.ang); if (!w) continue;
        let bestA = q.ang;
        for (const d of [0.26, -0.26, 0.52, -0.52, 0.79, -0.79, 1.05, -1.05]) { const w2 = wetness(q.ang + d); if (w2 < w) { w = w2; bestA = q.ang + d; if (!w) break; } }
        q.ang = wrapA(bestA);
      }
      for (const q of G) for (const r of rails) { const d = wrapA(q.ang - r); if (Math.abs(d) < 0.4) q.ang = wrapA(r + (d >= 0 ? 0.45 : -0.45)); }
      // gates closer than 30° fan out
      for (let pass = 0; pass < 3; pass++) for (let a = 0; a < G.length; a++) for (let b = a + 1; b < G.length; b++) {
        const d = wrapA(G[b].ang - G[a].ang); if (Math.abs(d) >= 0.52) continue;
        const push = (0.52 - Math.abs(d)) / 2 * (d >= 0 ? 1 : -1);
        G[a].ang = wrapA(G[a].ang - push); G[b].ang = wrapA(G[b].ang + push);
      }
    }
    C.set(s.id, G);
    return G;
  };
  const gateOf = (g, s, key) => { const q = RD.gates(g, s).find((x) => x.key === key); return q ? q.ang : 0; };
  // where the village's street to a gate really ends ({x, z, y: its surface}), from the village's plan (a far view's plan
  // will do: VG.plan(…, lod) — in a worker job a plan not made yet parks the job until it is, VG.probe). null: the street
  // stops well inside the place (a shore, a cliff) — the road then starts at the edge
  RD.gateEnd = function (g, s, ang) {
    const C = g._roadEnds || (g._roadEnds = new Map()), key = s.id + '@' + ang.toFixed(4);
    if (C.has(key)) return C.get(key);
    if (C.size > 600) C.clear();
    const plan = VG.plan(g, s, true), rad = VG.siteRad(g, s), dx = Math.cos(ang), dz = Math.sin(ang);
    let best = null, bs = -1e9;
    if (plan && plan.roads) for (const r of plan.roads) for (const p of r) {
      const ex = p[0] - s.x, ez = p[2] - s.z, along = ex * dx + ez * dz, lat = Math.abs(ez * dx - ex * dz);
      if (lat > 4 || along < rad * 0.4) continue;
      const sc = along - lat * 3;
      if (sc > bs) { bs = sc; best = p; }
    }
    const out = best && bs >= rad - 16 ? { x: best[0] + 0.5, z: best[2] + 0.5, y: best[1] } : null;
    C.set(key, out);
    return out;
  };

  // ---------------------------------------------------------------- the line
  RD.line = function (g, lk) {
    const C = g._roadLines || (g._roadLines = new Map());
    let Ln = C.get(lk.key);
    if (Ln !== undefined) return Ln;
    if (C.size > 40) C.delete(C.keys().next().value);
    Ln = build(g, lk);
    C.set(lk.key, Ln);
    return Ln;
  };
  // a small binary heap of node indices by score
  function Heap() { this.a = []; this.f = []; }
  Heap.prototype.push = function (n, f) { const a = this.a, F2 = this.f; let i = a.length; a.push(n); F2.push(f); while (i > 0) { const p = (i - 1) >> 1; if (F2[p] <= f) break; a[i] = a[p]; F2[i] = F2[p]; i = p; } a[i] = n; F2[i] = f; };
  Heap.prototype.pop = function () { const a = this.a, F2 = this.f, top = a[0], ln = a.pop(), lf = F2.pop(); if (a.length) { let i = 0; const n = a.length; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && F2[c + 1] < F2[c]) c++; if (F2[c] >= lf) break; a[i] = a[c]; F2[i] = F2[c]; i = c; } a[i] = ln; F2[i] = lf; } return top; };
  // the rail lines near a link (their axis-aligned runs: [x0, z0, x1, z1]) — the road keeps 10 blocks from them
  function railRuns(g, lk) {
    const RG = VR.RailGen, runs = [];
    if (!RG || !RG.linksOf) return runs;
    const seen = new Set();
    for (const s of [lk.a, lk.b]) for (const rl of RG.linksOf(g, s)) {
      if (seen.has(rl.key)) continue; seen.add(rl.key);
      const Ln = RG.line(g, rl); if (!Ln) continue;
      const P = Ln.pts; let k0 = 0;
      for (let k = 1; k <= P.length; k++) if (k === P.length || P[k][2] !== P[k0][2] || P[k][2] === 2) { const a = P[k0], b = P[k - 1]; runs.push([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]); k0 = k; }
    }
    return runs;
  }
  const near2 = (r, x, z) => { const dx = x < r[0] ? r[0] - x : x > r[2] ? x - r[2] : 0, dz = z < r[1] ? r[1] - z : z > r[3] ? z - r[3] : 0; return dx * dx + dz * dz; };

  function build(g, lk) {
    const A = lk.a, B = lk.b, ga = gateOf(g, A, lk.key), gb = gateOf(g, B, lk.key);
    // a modern town's fourth road would meet the town hall (no street runs north there): that link has no road
    const north = (s, a) => s.style === 'modern' && g.vgen >= 21 && Math.abs(a + Math.PI / 2) < 0.01;
    if (north(A, ga) || north(B, gb)) return null;
    const rA = VG.siteRad(g, A), rB = VG.siteRad(g, B);
    const P = (s, a, r) => [s.x + Math.cos(a) * r, s.z + Math.sin(a) * r];
    // the ends: where the gate streets end (their height too), else at the edge
    const eA = RD.gateEnd(g, A, ga), eB = RD.gateEnd(g, B, gb);
    const inA = eA ? [eA.x, eA.z] : P(A, ga, rA - 2), outA = P(A, ga, rA + 18), inB = eB ? [eB.x, eB.z] : P(B, gb, rB - 2), outB = P(B, gb, rB + 18);
    const straight = Math.hypot(outB[0] - outA[0], outB[1] - outA[1]);
    if (straight < 24) return null;
    // ---- A* over the land (a lattice aligned to the world, so neighbouring lines share their samples: g._roadHC)
    const PAD = 192, x0 = Math.floor((Math.min(outA[0], outB[0]) - PAD) / STEP) * STEP, z0 = Math.floor((Math.min(outA[1], outB[1]) - PAD) / STEP) * STEP;
    const W = Math.ceil((Math.max(outA[0], outB[0]) + PAD - x0) / STEP) + 1, H = Math.ceil((Math.max(outA[1], outB[1]) + PAD - z0) / STEP) + 1, N = W * H;
    const bad = new Int8Array(N).fill(-1);
    const gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), shut = new Uint8Array(N);
    const runs = railRuns(g, lk), heart = g.vgen >= 6 && VR.Heart && VR.Heart.on && VR.Heart.on(g) ? VR.Heart.CITADEL : null;
    const HC = g._roadHC || (g._roadHC = new Map()); if (HC.size > 250000) HC.clear();
    const nx = (n) => x0 + (n % W) * STEP, nz = (n) => z0 + Math.floor(n / W) * STEP;
    // a lattice point's land: [height, water (0 dry, 1 river / lake / shallow sea, 2 open sea)]
    const land = (x, z) => { const key = x * 65536 + z; let v = HC.get(key); if (!v) { const h = g.surfaceY(x, z); v = [h, h <= SEA ? (h <= SEA - 8 ? 3 : h <= SEA - 3 ? 2 : 1) : (g.waterTop && g.waterTop(x, z) >= 0 ? 1 : 0)]; HC.set(key, v); } return v; };
    const hAt = (n) => land(nx(n), nz(n))[0], wetAt = (n) => land(nx(n), nz(n))[1];
    // the other places in reach: no road through them (their radius and 20 blocks)
    const others = [];
    { const CELL = VG.cell(g); for (let cj = Math.floor(z0 / CELL) - 1; cj <= Math.floor((z0 + H * STEP) / CELL) + 1; cj++) for (let ci = Math.floor(x0 / CELL) - 1; ci <= Math.floor((x0 + W * STEP) / CELL) + 1; ci++) { const o = VG.site(g, ci, cj); if (o && o.id !== A.id && o.id !== B.id) others.push([o.x, o.z, (VG.siteRad(g, o) + 20) ** 2]); } }
    // (its own two places too: once out of its gate the road never goes back through a town — the search starts and
    // ends 18 blocks beyond their edges)
    for (const o of [A, B]) others.push([o.x, o.z, (VG.siteRad(g, o) + 6) ** 2]);
    const badAt = (n) => {
      let b = bad[n];
      if (b < 0) {
        const x = nx(n), z = nz(n);
        b = 0;
        for (const o of others) if ((o[0] - x) ** 2 + (o[1] - z) ** 2 < o[2]) { b = 1; break; }
        if (!b && heart && Math.hypot(x - heart.x, z - heart.z) < 80) b = 1;
        if (!b && g.nearestOutpost) { const o = g.nearestOutpost(x, z); if (o && (o.x - x) ** 2 + (o.z - z) ** 2 < 40 * 40) b = 1; }
        bad[n] = b;
      }
      return b;
    };
    const node = (x, z) => { const u = Math.max(0, Math.min(W - 1, Math.round((x - x0) / STEP))), v = Math.max(0, Math.min(H - 1, Math.round((z - z0) / STEP))); return v * W + u; };
    const s0 = node(outA[0], outA[1]), s1 = node(outB[0], outB[1]);
    const heu = (n) => Math.hypot(nx(n) - nx(s1), nz(n) - nz(s1)) * WH;   // (weighted: a little longer way, found much faster)
    const open = new Heap();
    gs[s0] = 0; open.push(s0, heu(s0));
    let found = false, steps = 0;
    const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    while (open.a.length) {
      const n = open.pop();
      if (shut[n]) continue;
      if (n === s1) { found = true; break; }
      shut[n] = 1;
      if (++steps > 20000) break;
      const u = n % W, v = (n - u) / W, h0 = hAt(n);
      for (const [du, dv] of D8) {
        const uu = u + du, vv = v + dv; if (uu < 0 || vv < 0 || uu >= W || vv >= H) continue;
        const m = vv * W + uu; if (shut[m]) continue;
        if (m !== s1 && badAt(m)) continue;
        const dist = du && dv ? STEP * 1.41421 : STEP, gr = Math.abs(hAt(m) - h0) / dist;
        let c = dist * (1 + (gr / AGRADE) * (gr / AGRADE) * 0.8);
        const w = wetAt(m); if (w) c += dist * (w === 3 ? 60 : w === 2 ? 26 : 6);   // (a river or a shore is bridged; a lake is gone round when the land allows, the open sea almost always)
        if (runs.length) { const mx = nx(m), mz = nz(m); for (const r of runs) if (near2(r, mx, mz) < 100) { c += dist * 2.5; break; } }
        const t = gs[n] + c;
        if (t < gs[m]) { gs[m] = t; from[m] = n; open.push(m, t + heu(m)); }
      }
    }
    if (!found) return null;
    const path = [];
    for (let n = s1; n >= 0; n = from[n]) { path.push([nx(n), nz(n)]); if (n === s0) break; }
    path.reverse();
    // ---- the shape: the radial ends, the grid's zig-zags pulled straight (Douglas–Peucker, 5 blocks), then curves
    let pts = [inA, outA].concat(path.slice(1, -1), [outB, inB]);
    pts = simplify(pts, 5);
    for (let k = 0; k < 4; k++) pts = chaikin(pts);
    const L = resample(pts, 1);
    const n = L.length >> 1;
    if (n < 40 || n > straight * 2.4 + 80) return null;
    // ---- the height profile
    const gr = new Float32Array(n), req = new Float32Array(n).fill(-1e9), wl = new Float32Array(n).fill(-1);
    // the land under the line: a sample every DS blocks (the ground, the water there), the points between interpolated
    const ns = Math.ceil((n - 1) / DS) + 1, sg = new Float32Array(ns), sw = new Float32Array(ns);
    for (let k = 0; k < ns; k++) { const i = Math.min(n - 1, k * DS), qx = Math.floor(L[2 * i]), qz = Math.floor(L[2 * i + 1]), h = g.surfaceY(qx, qz); sg[k] = h; sw[k] = h <= SEA ? SEA : (g.waterTop ? g.waterTop(qx, qz) : -1); }
    for (let i = 0; i < n; i++) { const f = i / DS, k = Math.min(ns - 2, Math.floor(f)), t = Math.min(1, f - k); gr[i] = sg[k] * (1 - t) + sg[k + 1] * t; wl[i] = Math.max(sw[k], sw[k + 1]); }
    for (let i = 0; i < n; i++) { let w = -1; for (let k = -7; k <= 7; k++) { const q = wl[Math.max(0, Math.min(n - 1, i + k))]; if (q > w) w = q; } if (w >= 0) req[i] = w + (i < 12 || i > n - 13 ? 1 : 2); }
    // (where a street ends the road takes its height, whatever water lies beside it: the village chose that ground)
    const G0 = Math.min(n, 30);
    if (eA) for (let i = 0; i < G0; i++) req[i] = -1e9;
    if (eB) for (let i = n - G0; i < n; i++) req[i] = -1e9;
    let Hh = boxSmooth(gr, 8);
    // the ends meet the streets at their height (a street over water is a causeway a block over it: so may the road's end be)
    const e0 = eA ? eA.y - 1 : Math.max(gr[0], req[0]), e1 = eB ? eB.y - 1 : Math.max(gr[n - 1], req[n - 1]);
    // every height within the grade of both ends (the envelope), the water clearance inside it, the land's line smoothed
    // inside that; then sweeps that keep each step within the grade, the ends held
    const Lo = new Float32Array(n), Up = new Float32Array(n);
    for (let i = 0; i < n; i++) { Up[i] = Math.min(e0 + GRADE * i, e1 + GRADE * (n - 1 - i)); Lo[i] = Math.max(e0 - GRADE * i, e1 - GRADE * (n - 1 - i)); if (Lo[i] > Up[i]) Lo[i] = Up[i] = (Lo[i] + Up[i]) / 2; }
    const env = () => { for (let i = 0; i < n; i++) Hh[i] = Math.max(Lo[i], Math.min(Up[i], Hh[i])); Hh[0] = e0; Hh[n - 1] = e1; };
    for (let i = 0; i < n; i++) if (Hh[i] < req[i]) Hh[i] = req[i];
    env();
    for (let it = 0; it < 3; it++) {
      for (let i = 1; i < n - 1; i++) Hh[i] = Math.max(Hh[i - 1] - GRADE, Math.min(Hh[i - 1] + GRADE, Hh[i]));
      for (let i = n - 2; i >= 1; i--) Hh[i] = Math.max(Hh[i + 1] - GRADE, Math.min(Hh[i + 1] + GRADE, Hh[i]));
      for (let i = 0; i < n; i++) if (Hh[i] < req[i]) Hh[i] = req[i];
      env();
    }
    for (let i = n - 2; i >= 1; i--) Hh[i] = Math.max(Hh[i + 1] - GRADE, Math.min(Hh[i + 1] + GRADE, Hh[i]));
    env();
    for (let i = 0; i < n; i++) Hh[i] = Math.min(240, Math.max(SEA + 1, Hh[i]));
    const pos = new Float32Array(L), S = new Float32Array(n);
    for (let i = 1; i < n; i++) S[i] = S[i - 1] + Math.hypot(pos[2 * i] - pos[2 * i - 2], pos[2 * i + 1] - pos[2 * i - 1]);
    const bridge = new Uint8Array(n);
    let span = 0;
    for (let i = 0; i < n; i++) { bridge[i] = (Hh[i] - gr[i] > 7 || wl[i] >= 0 && Hh[i] - wl[i] >= 1.5 && gr[i] <= wl[i]) ? 1 : 0; span += bridge[i]; }
    // a road that would be mostly bridge (a lake, a fjord between the places) is not built: the ferries and the rails link them
    if (span > Math.max(240, n * 0.3)) return null;
    // a bridge is one piece: short gaps between two bridged stretches close
    for (let i = 1; i < n - 1; i++) if (!bridge[i]) { let a = i - 1; while (a >= 0 && !bridge[a] && i - a < 6) a--; let b = i + 1; while (b < n && !bridge[b] && b - i < 6) b++; if (a >= 0 && b < n && bridge[a] && bridge[b] && b - a < 8) bridge[i] = 2; }
    const Ln = { key: lk.key, n, pos, H: Hh, gr, S, len: S[n - 1], bridge, a: A.id, b: B.id, names: [A.name, B.name], steps, endA: !!eA, endB: !!eB };
    index(Ln);
    return Ln;
  }
  // Douglas–Peucker: points closer than tol to the chord between two kept points go
  function simplify(P, tol) {
    if (P.length < 3) return P;
    const keep = new Uint8Array(P.length); keep[0] = keep[1] = keep[P.length - 1] = keep[P.length - 2] = 1;
    const rec = (a, b) => {
      const [ax, az] = P[a], [bx, bz] = P[b], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      let worst = -1, wd = tol * tol;
      for (let k = a + 1; k < b; k++) { const t = Math.max(0, Math.min(1, ((P[k][0] - ax) * dx + (P[k][1] - az) * dz) / l2)), ex = ax + dx * t - P[k][0], ez = az + dz * t - P[k][1], d2 = ex * ex + ez * ez; if (d2 > wd) { wd = d2; worst = k; } }
      if (worst >= 0) { keep[worst] = 1; rec(a, worst); rec(worst, b); }
    };
    rec(1, P.length - 2);
    return P.filter((p, k) => keep[k]);
  }
  // Chaikin's corner cutting, both ends kept
  function chaikin(P) {
    if (P.length < 3) return P;
    const out = [P[0]];
    for (let k = 0; k < P.length - 1; k++) {
      const [ax, az] = P[k], [bx, bz] = P[k + 1];
      if (k > 0) out.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25]);
      if (k < P.length - 2) out.push([ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]);
    }
    out.push(P[P.length - 1]);
    return out;
  }
  // points every `step` blocks along the polyline: a flat [x, z, x, z, …]
  function resample(P, step) {
    const out = [P[0][0], P[0][1]];
    let carry = 0;
    for (let k = 0; k < P.length - 1; k++) {
      const [ax, az] = P[k], [bx, bz] = P[k + 1], l = Math.hypot(bx - ax, bz - az);
      let t = step - carry;
      while (t <= l) { out.push(ax + (bx - ax) * t / l, az + (bz - az) * t / l); t += step; }
      carry = l - (t - step);
    }
    const lx = P[P.length - 1][0], lz = P[P.length - 1][1];
    if (Math.hypot(out[out.length - 2] - lx, out[out.length - 1] - lz) > 0.3) out.push(lx, lz);
    return out;
  }
  function boxSmooth(a, r) {
    const n = a.length, out = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) { const j = i + k; if (j < 0 || j >= n) continue; s += a[j]; c++; } out[i] = s / c; }
    return out;
  }
  // the corridor's reach at each point (the slopes need room) and the chunks it touches → the points near each chunk
  function index(Ln) {
    const n = Ln.n, P = Ln.pos, reach = new Float32Array(n), map = new Map();
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (let i = 0; i < n; i++) {
      reach[i] = Ln.bridge[i] ? SHOULDER + 1.5 : SHOULDER + 1 + Math.min(16, Math.abs(Ln.H[i] - Ln.gr[i]) + 2);
      const x = P[2 * i], z = P[2 * i + 1], r = reach[i] + 1.5;
      x0 = Math.min(x0, x - r); z0 = Math.min(z0, z - r); x1 = Math.max(x1, x + r); z1 = Math.max(z1, z + r);
      for (let cz = Math.floor((z - r) / 16); cz <= Math.floor((z + r) / 16); cz++) for (let cx = Math.floor((x - r) / 16); cx <= Math.floor((x + r) / 16); cx++) {
        const k = cx + ',' + cz; let L = map.get(k); if (!L) { L = []; map.set(k, L); }
        if (L[L.length - 1] !== i) L.push(i);
      }
    }
    Ln.reach = reach; Ln.chunks = map; Ln.box = [x0, z0, x1, z1];
  }
  // the nearest point of the centre line to (x, z) among the indices I: {w (signed, + to the left of travel), i, t, s}
  RD.project = function (Ln, I, x, z, out) {
    const P = Ln.pos, n = Ln.n;
    let bd = 1e18, bi = -1, bt = 0, bw = 0;
    for (const i of I) {
      if (i >= n - 1) continue;
      const ax = P[2 * i], az = P[2 * i + 1], dx = P[2 * i + 2] - ax, dz = P[2 * i + 3] - az, l2 = dx * dx + dz * dz || 1e-6;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), ex = x - (ax + dx * t), ez = z - (az + dz * t), d2 = ex * ex + ez * ez;
      if (d2 < bd) { bd = d2; bi = i; bt = t; bw = (dx * ez - dz * ex) / Math.sqrt(l2); }
    }
    out = out || {};
    out.i = bi; out.t = bt; out.w = bw; out.d = Math.sqrt(bd);
    if (bi >= 0) { out.s = Ln.S[bi] + (Ln.S[bi + 1] - Ln.S[bi]) * bt; out.h = Ln.H[bi] + (Ln.H[bi + 1] - Ln.H[bi]) * bt; }
    return out;
  };

  // ---------------------------------------------------------------- the blocks
  let TB = null;
  function tables() {
    if (TB && TB.n === R.types.length) return TB;
    const nT = R.types.length, NAT = new Uint8Array(nT), CLR = new Uint8Array(nT), SOFT = new Uint8Array(nT);
    const ROCK = /^(stone|andesite|granite|diorite|tuff|deepstone|deepslate|calcite|dripstone_block|basalt|smooth_basalt|blackstone|sandstone|red_sandstone|terracotta|\w+_terracotta|\w+_ore|cobblestone|mossy_cobblestone)$/;
    const VEG = /^(vx_palm_\w+|vx_royal_trunk|vx_bush|vx_bush_light|vx_fruit_\w+|vm_palm_crown|vm_bush_blossom|vx_fieldstone)$/;   // (the land's own: palms, bushes, fruit trees, field stones)
    const OURS = /^(asphalt|asphalt_dash|asphalt_line|asphalt_slab|asphalt_line_slab|gravel)$/;
    for (const t of R.types) {
      if (!t || !t.name) continue;
      const o = t.o || {}, nm = t.name;
      const tree = /_log$|_stem$|_leaves$|_wood$/.test(nm) || VEG.test(nm);
      const nat = o.cat === 'nature' || /^Natural/.test(o.group || '') || ROCK.test(nm) || tree || OURS.test(nm);
      NAT[t.id] = nat ? 1 : 0;
      const fl = R.T.flags[t.defaultState] || 0;
      CLR[t.id] = tree || (fl & (F.PLANT | F.REPLACE | F.LEAVES)) || /^(snow|vines|tall_grass|short_grass|fern|large_fern)$/.test(nm) ? 1 : 0;   // (cleared over the road)
      SOFT[t.id] = /^(grass_block|dirt|coarse_dirt|podzol|mycelium|sand|red_sand|snow_block|moss_block|mud|clay|rooted_dirt)$/.test(nm) ? 1 : 0;
    }
    const st = VG.st;
    TB = {
      n: nT, NAT, CLR, SOFT, TYPE: R.T.type, FL: R.T.flags,
      ASPH: st('asphalt'), LINE: st('asphalt_line') || st('white_concrete'),
      GRAVEL: st('gravel'), DIRT: st('dirt'), GRASS: st('grass_block'), STONE: st('stone'), SAND: st('sand'), SANDSTONE: st('sandstone'),
      DECK: st('stone_bricks'), PILLAR: st('stone_bricks'), PILLAR_B: st('chiseled_stone_bricks') || st('stone_bricks'), PARAPET: st('stone_brick_wall'),
      RAIL: st('vx_railing_black') || st('stone_brick_wall'), POST: st('vx_bollard') || 0,
      LAMP0: st('vx_lamppost', { head: 0 }), LAMP1: st('vx_lamppost', { head: 1 }),
    };
    return TB;
  }
  RD.tables = tables;
  const PJ = {};
  // lay one line's columns of this chunk into out.blocks
  function layChunk(g, Ln, cx, cz, out) {
    const I = Ln.chunks.get(cx + ',' + cz); if (!I || !I.length) return 0;
    const T = tables(), B = out.blocks, x0 = cx * 16, z0 = cz * 16, NAT = T.NAT, CLR = T.CLR, TY = T.TYPE, FL = T.FL;
    // the candidate segments: the indices and their neighbours
    const J = []; for (const i of I) { if (i > 0 && J[J.length - 1] !== i - 1) J.push(i - 1); if (J[J.length - 1] !== i) J.push(i); }
    const idx = (lx, y, lz) => (y << 8) | (lz << 4) | lx;
    const Pp = Ln.pos, nn = Ln.n, P0 = [Pp[0], Pp[1], Pp[2], Pp[3]], PN = [Pp[2 * nn - 2], Pp[2 * nn - 1], Pp[2 * nn - 4], Pp[2 * nn - 3]];   // (the first point and the next; the last and the one before)
    let laid = 0;
    for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
      const x = x0 + lx + 0.5, z = z0 + lz + 0.5, q = RD.project(Ln, J, x, z, PJ);
      if (q.i < 0) continue;
      const i = q.i, reach = Ln.reach[i] + (Ln.reach[i + 1] - Ln.reach[i]) * q.t;
      if (q.d > reach) continue;
      // where the road starts at a village street's end, nothing behind that end is the road's: the street goes on
      // there at its own heights (the corridor round a road's end at the edge reaches back and closes the gap)
      if (i === 0 && Ln.endA && (x - P0[0]) * (P0[2] - P0[0]) + (z - P0[1]) * (P0[3] - P0[1]) < 0) continue;
      if (i === Ln.n - 2 && Ln.endB && (x - PN[0]) * (PN[0] - PN[2]) + (z - PN[1]) * (PN[1] - PN[3]) > 0) continue;
      const k = Math.floor(q.w + 0.5), aw = Math.abs(q.w), br = Ln.bridge[i] || Ln.bridge[i + 1];
      const y0 = Math.round(q.h);   // the road's block (its top is the surface)
      if (y0 < 2 || y0 > 245) continue;
      // the column: its ground (the highest natural solid), water, and whether something built stands in the way
      let top = -1, water = -1, built = false, topS = 0;
      for (let y = Math.min(254, y0 + 44); y >= Math.max(1, y0 - 40); y--) {
        const s = B[idx(lx, y, lz)]; if (!s) continue;
        const fl = FL[s], t = TY[s];
        if (fl & F.FLUID) { if (water < 0) water = y; continue; }
        if (!NAT[t]) { if (y >= y0 - 2 && y <= y0 + 3) { built = true; break; } continue; }   // (a car needs three blocks: a rail deck four over the road is a bridge over it)
        if (CLR[t]) continue;
        if (!(fl & F.SOLID)) continue;
        top = y; topS = s; break;
      }
      if (built || top < 0) continue;
      const soft = T.SOFT[TY[topS]], sandy = topS === T.SAND || TY[topS] === TY[T.SANDSTONE];
      const fillS = sandy ? T.SAND : soft ? T.DIRT : T.STONE, capS = soft ? topS : (sandy ? T.SAND : topS);
      const clearUp = (from, to) => { for (let y = from; y <= Math.min(254, to); y++) { const p = idx(lx, y, lz), s = B[p]; if (s && !(FL[s] & F.FLUID) && NAT[TY[s]]) B[p] = 0; } };
      // the trees over the corridor go, all of them (a tall spruce's top, the crown of one beside the road)
      for (let y = Math.max(top, y0) + 1; y <= Math.min(254, y0 + 34); y++) { const p = idx(lx, y, lz), s = B[p]; if (s && CLR[TY[s]]) B[p] = 0; }
      if (aw < SHOULDER) {
        const road = aw < HALF;
        let surfS;
        if (road) surfS = (k === 0 ? ((Math.floor(q.s / 3) & 1) === 0) : (Math.abs(k) === 4)) ? T.LINE : T.ASPH;
        else surfS = br ? T.DECK : T.GRAVEL;
        if (br) {
          // the bridge deck: two blocks thick, a parapet along its edge, pillars every PILLAR blocks
          B[idx(lx, y0, lz)] = surfS; if (y0 > 1) B[idx(lx, y0 - 1, lz)] = T.DECK;
          clearUp(y0 + 1, y0 + 6);
          if (!road && T.PARAPET) B[idx(lx, y0 + 1, lz)] = T.PARAPET;
          const ps = q.s % PILLAR;
          if (aw < 3.5 && ps < 2 && q.s > 8 && q.s < Ln.len - 8) {
            let floor = water >= 0 ? -1 : top;
            if (water >= 0) for (let y = water; y > 1; y--) { const s = B[idx(lx, y, lz)]; if (s && !(FL[s] & F.FLUID)) { floor = y; break; } }
            for (let y = Math.max(1, floor); y <= y0 - 2; y++) B[idx(lx, y, lz)] = ps < 1 && aw < 1 ? T.PILLAR_B : T.PILLAR;
          }
        } else {
          for (let y = top + 1; y <= y0 - 1; y++) B[idx(lx, y, lz)] = fillS;
          B[idx(lx, y0, lz)] = surfS;
          clearUp(y0 + 1, Math.max(top, y0) + 9);
          // a guard rail along a high embankment, white posts with reflectors every 25 blocks
          if (!road && y0 - top >= 3 && T.RAIL) B[idx(lx, y0 + 1, lz)] = T.RAIL;
          else if (!road && T.POST && (Math.floor(q.s) % 25) === 0 && aw > 5) B[idx(lx, y0 + 1, lz)] = T.POST;
        }
        laid++;
      } else if (!br) {
        // the slope: 45° from the shoulder's edge down to the land or up into it
        const d = aw - SHOULDER, y1 = y0;
        let ground = top;
        if (top < y0) {
          const t = Math.round(y1 - d);
          if (t > top) { for (let y = top + 1; y < t; y++) B[idx(lx, y, lz)] = fillS; B[idx(lx, t, lz)] = capS; clearUp(t + 1, t + 8); ground = t; }
        } else if (top > y0) {
          const t = Math.round(y1 + d);
          if (top > t) { clearUp(t + 1, top + 9); if (soft) B[idx(lx, t, lz)] = topS; ground = t; }
        }
        // street lamps along the last stretch into a village, every 30 blocks, on alternate sides
        if (k !== 0 && Math.abs(aw - 6.5) < 0.5 && T.LAMP0) {
          const s = q.s, fromEnd = Math.min(s, Ln.len - s);
          if (fromEnd < 140 && fromEnd > 6 && (Math.floor(s) % 30) === 0 && ((Math.floor(s / 30) & 1) === (q.w > 0 ? 1 : 0))) {
            if (ground >= y0 - 1 && ground <= y0 + 1) { B[idx(lx, ground + 1, lz)] = T.LAMP0; B[idx(lx, ground + 2, lz)] = T.LAMP1; }
          }
        }
      }
    }
    return laid;
  }

  // ---------------------------------------------------------------- per chunk
  RD.near = function (g, x, z, r) {
    if (!RD.on(g)) return [];
    const CELL = VG.cell(g), out = [], seen = new Set(), R0 = Math.ceil(r / CELL) + 1, ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    for (let dj = -R0; dj <= R0; dj++) for (let di = -R0; di <= R0; di++) {
      const s = VG.site(g, ci + di, cj + dj); if (!s) continue;
      for (const lk of RD.out(g, s)) {
        if (seen.has(lk.key)) continue; seen.add(lk.key);
        if (Math.hypot((lk.a.x + lk.b.x) / 2 - x, (lk.a.z + lk.b.z) / 2 - z) > r + 400) continue;
        const Ln = RD.line(g, lk); if (Ln) out.push(Ln);
      }
    }
    return out;
  };
  // what the game thread needs: the centre line every 2 blocks with its height (x, h, z), the bridges, the names
  RD.describe = function (Ln) {
    const m = Math.ceil(Ln.n / 2), P = new Float32Array(m * 3);
    for (let k = 0; k < m; k++) { const i = Math.min(Ln.n - 1, k * 2); P[k * 3] = Ln.pos[2 * i]; P[k * 3 + 1] = Ln.H[i] + 1; P[k * 3 + 2] = Ln.pos[2 * i + 1]; }
    return { key: Ln.key, pts: P, len: Ln.len, names: Ln.names, a: Ln.a, b: Ln.b };
  };
  // is (x, z) on a road's carriageway or shoulder (the rail pillars keep off it)
  RD.onRoad = function (g, x, z, pad) {
    if (!RD.on(g)) return false;
    const cx = Math.floor(x) >> 4, cz = Math.floor(z) >> 4, k = cx + ',' + cz;
    for (const Ln of RD.near(g, x, z, 200)) {
      const I = Ln.chunks.get(k); if (!I) continue;
      const J = []; for (const i of I) { if (i > 0) J.push(i - 1); J.push(i); }
      const q = RD.project(Ln, J, x + 0.5, z + 0.5, {});
      if (q.i >= 0 && q.d < SHOULDER + (pad || 1)) return true;
    }
    return false;
  };
  RD.apply = function (g, cx, cz, out) {
    if (!RD.on(g)) return;
    const CELL = VG.cell(g), x0 = cx * 16, z0 = cz * 16, ci = Math.floor((x0 + 8) / CELL), cj = Math.floor((z0 + 8) / CELL);
    const seen = new Set(), lines = [];
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const s = VG.site(g, ci + di, cj + dj); if (!s) continue;
      for (const lk of RD.out(g, s)) {
        if (seen.has(lk.key)) continue; seen.add(lk.key);
        const minx = Math.min(lk.a.x, lk.b.x) - 260, maxx = Math.max(lk.a.x, lk.b.x) + 260, minz = Math.min(lk.a.z, lk.b.z) - 260, maxz = Math.max(lk.a.z, lk.b.z) + 260;
        if (x0 + 16 < minx || x0 > maxx || z0 + 16 < minz || z0 > maxz) continue;
        const Ln = RD.line(g, lk); if (!Ln || !Ln.chunks.has(cx + ',' + cz)) continue;
        lines.push(Ln);
      }
    }
    lines.sort((p, q) => (p.key < q.key ? -1 : 1));
    for (const Ln of lines) layChunk(g, Ln, cx, cz, out);
  };

  const OG = VR.OverworldGen && VR.OverworldGen.prototype;
  if (OG) {
    const prevGen = OG.generate;
    OG.generate = function (cx, cz) {
      const out = prevGen.call(this, cx, cz);
      if (this.singleBiome < 0 && RD.on(this)) { try { RD.apply(this, cx, cz, out); } catch (e) { if (VG.probe && e === VG.probe) throw e; if (!this._roadErr) { this._roadErr = 1; console.warn('road gen', e); } } }
      return out;
    };
  }
})(VR);
