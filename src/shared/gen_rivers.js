// ============================================================================
// Flüsse, die bergab fließen (vgen 24) · Rivers that run downhill.
// Before vgen 24 every river was a channel cut down to the sea along the zero line of a noise: flat at sea level, through
// hill and plain alike. Now a drainage network decides where water goes, and the land is shaped around it:
//   · nodes on a jittered 64-block grid, each with the height of the land there (the climate before any river)
//   · Φ, a node's distance in steps to the sea (a breadth-first search over the grid, the Heartland a wall); every node
//     drains to a neighbour that is nearer the sea, or as near and lower: Φ never rises along a flow, so there are no
//     loops and every river reaches the sea (a whole lake basin drains over its lowest way out)
//   · a river begins where three nodes drain in a row (the longest chain above a node); its width grows with the nodes
//     that drain into it
//   · levels: the sea's is the sea level; a node's is its land minus 5, but never below the level of the node it drains
//     to and never more than a slope above it (0.10 blocks a block, more in the mountains). Between two nodes the level
//     follows the lowest land on the way down (a running minimum, held above the next node's level): it never rises
//   · the course: a smooth curve from node to node (Hermite, tangent to the next stretch, so every river and every
//     tributary joins without a kink), with one or two seeded bends
//   · the land: the climate's height is cut down to a valley round the river (a flood plain, steeper in the mountains);
//     in the chunk the channel is dug, the water filled to the level, a step of rock where the level falls by a block
//     (water never stands against air), the banks closed, and ground lower than the river near it flooded: a lake held
//     by its rim, flowing out with the river
// The same blocks in any order: everything is a function of the seed and the place. Older worlds keep every chunk.
// ============================================================================
(function (VR) {
  'use strict';
  const M = VR.M, GEN = VR.GEN, SEA = VR.C.SEA;
  const OG = VR.OverworldGen && VR.OverworldGen.prototype;
  if (!OG || !GEN) return;
  const RV = VR.Rivers = {};
  RV.S = 64;          // the nodes' grid (blocks)
  RV.JIT = 0.7;       // a node anywhere in the middle 70 % of its cell
  RV.SRC = 3;         // a river begins where three nodes drain in a row
  RV.ACC_D = 8;       // a river's width counts the nodes that drain into it from up to 8 steps upstream
  RV.DV = 5;          // a river's surface lies this far under the land at its nodes
  RV.SMAX = 0.1;      // the steepest a river falls, blocks a block …
  RV.SMTN = 0.14;     // … and this much more in the mountains
  RV.SSTEP = 0.34;    // the steepest a river falls within a stretch: a block in three
  RV.WALL_R = 1050;   // the Heartland keeps its own waters (its designed river and lake): no river nearer the origin
  RV.RQ = 56;         // a river shapes the land this far from its centre line
  RV.LAKE_R = 104;    // a lake's water reaches this far from a node of its hollow (where the ground is lower than its level)
  RV.RIM = 4;         // a lake keeps its rim against a valley's cut this far (in 4-block corners) round its water
  RV.PADS = [12, 32]; // the search for the sea round a block of nodes: this far, then further
  RV.LAT = [20];      // … and the land beside a river, this far to each side, lies at least DL above its surface
  RV.DL = 2;
  RV.MAXNODES = 150000;   // (about 40 MB of nodes at most; past it every cache is dropped and rebuilt as needed)
  const ss = M.smoothstep, lerp = M.lerp;
  RV.on = (g) => !!(g && g.vgen >= GEN.RIVER_VGEN && g.singleBiome < 0 && !g.flat);
  RV.hw = (acc) => Math.min(9, 1.5 + 0.9 * Math.sqrt(acc));   // half the width of a river through which acc nodes drain (6 blocks at a source, 13 where 30 nodes drain)
  const prevCompute = OG.computeClimate;
  RV.raw = (g, X, Z) => prevCompute.call(g, X, Z);            // the climate before the rivers (the realm and the Heartland in it)

  // (the flood's scratch arrays, kept between blocks: one search at a time in a worker)
  let SCR = null;
  function scratch(NN, own) {
    if (own) return { n: own, E: new Float64Array(own), wl: new Uint8Array(own), F: new Float64Array(own), done: new Uint8Array(own), heap: new Int32Array(own * 8 + 16), mark: new Int8Array(own), q: new Int32Array(own), seen: new Int32Array(own), stamp: 0, P2: new Int16Array(own) };
    if (SCR && SCR.n >= NN) return SCR;
    return (SCR = { n: NN, E: new Float64Array(NN), wl: new Uint8Array(NN), F: new Float64Array(NN), done: new Uint8Array(NN), heap: new Int32Array(NN * 8 + 16), mark: new Int8Array(NN), q: new Int32Array(NN), seen: new Int32Array(NN), stamp: 0, P2: new Int16Array(NN) });
  }

  class Net {
    constructor(g) {
      this.g = g; this.seed = g.seed >>> 0;
      this.heart = !!(VR.Heart && VR.Heart.on && VR.Heart.on(g));
      this.rows = new Map(); this.nn = 0;
      this.blocks = new Map(); this.tiles = new Map(); this.ltiles = new Map(); this.rawH = new Map();
    }
    h01(I, J, s) { return (M.hash2(I | 0, J | 0, (this.seed ^ s) | 0) >>> 0) / 4294967296; }
    // (memory: everything here is a function of the seed and the place, so a full cache is simply dropped)
    trim() { if (this.nn > RV.MAXNODES) { this.rows.clear(); this.nn = 0; this.blocks.clear(); this.tiles.clear(); this.ltiles.clear(); this.rawH.clear(); } }
    node(I, J) {
      let row = this.rows.get(I);
      if (row !== undefined) { const n = row.get(J); if (n !== undefined) return n; } else { row = new Map(); this.rows.set(I, row); }
      const S = RV.S, x = (I + 0.5 + (this.h01(I, J, 0x51) - 0.5) * RV.JIT) * S, z = (J + 0.5 + (this.h01(I, J, 0x52) - 0.5) * RV.JIT) * S;
      const c = RV.raw(this.g, Math.round(x / 4) * 4, Math.round(z / 4) * 4);
      const wall = (this.heart && Math.hypot(x, z) < RV.WALL_R) || (c.ember || 0) > 0.2 || (c.prism || 0) > 0.2 || (c.canyon || 0) > 0.05;
      const n = { I, J, x, z, E: c.H, mtn: c.mountain || 0, t: c.t || 0, wall, sea: !wall && c.H < SEA - 0.5, F: undefined, P2: 0, lk: undefined, mask: null, down: -1, dI: 0, dJ: 0, kids: null, up: 0, acc: 0, L: -1, seg: undefined };
      row.set(J, n); this.nn++;
      return n;
    }
    // the raw land height at the corner nearest (x, z)
    rawAt(x, z) {
      const X = Math.round(x / 4) * 4, Z = Math.round(z / 4) * 4;
      let row = this.rawH.get(X);
      if (row !== undefined) { const h = row.get(Z); if (h !== undefined) return h; } else { row = new Map(); this.rawH.set(X, row); }
      const h = RV.raw(this.g, X, Z).H; row.set(Z, h);
      return h;
    }
    // F: the height a drop must climb on its way to the sea — over every way from the node, the lowest of its highest
    // point (Priority-Flood over the grid of nodes, the walls closed); F > E: the node lies in a hollow that fills to F.
    // P2: in a flat of equal F (a filled hollow), the steps to its way out. Computed for a block of 16 × 16 nodes at a time
    // in a window round it: exact for each node whose hollow (the nodes below F joined to it) does not reach the window's
    // edge (no way out of the window can be lower then); else the window grows (12 → 32 nodes). -1: no sea within reach.
    F(n) { if (n.F === undefined) this.fill(n); return n.F; }
    P2(n) { if (n.F === undefined) this.fill(n); return n.P2; }
    fill(n) {
      const BI = Math.floor(n.I / 16), BJ = Math.floor(n.J / 16), b = this.fblock(BI, BJ), k = (n.J - BJ * 16) * 16 + (n.I - BI * 16);
      n.F = b.F[k]; n.P2 = b.P2[k];
    }
    fblock(BI, BJ) {
      let row = this.blocks.get(BI);
      if (row !== undefined) { const b = row.get(BJ); if (b !== undefined) return b; } else { row = new Map(); this.blocks.set(BI, row); }
      const I0 = BI * 16, J0 = BJ * 16, out = { F: new Float64Array(256).fill(-1), P2: new Int16Array(256).fill(0) };
      const nested = this.flooding; this.flooding = true;
      try { this.flood(I0, J0, out, nested); } finally { this.flooding = nested; }
      row.set(BJ, out);
      return out;
    }
    flood(I0, J0, out, nested) {
      for (let pi = 0; pi < RV.PADS.length; pi++) {
        const P = RV.PADS[pi], last = pi === RV.PADS.length - 1, Wd = 16 + 2 * P, NN = Wd * Wd;
        const B = nested ? scratch(0, NN) : scratch(NN), E = B.E, wl = B.wl, F = B.F, done = B.done, heap = B.heap;
        wl.fill(0, 0, NN); F.fill(Infinity, 0, NN); done.fill(0, 0, NN);
        let hn = 0;
        const push = (k) => { let i = hn++; heap[i] = k; while (i > 0) { const p = (i - 1) >> 1; if (F[heap[p]] <= F[k]) break; heap[i] = heap[p]; i = p; } heap[i] = k; };
        const pop = () => { const top = heap[0], k = heap[--hn]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hn) break; if (c + 1 < hn && F[heap[c + 1]] < F[heap[c]]) c++; if (F[heap[c]] >= F[k]) break; heap[i] = heap[c]; i = c; } heap[i] = k; return top; };
        for (let j = 0; j < Wd; j++) for (let i = 0; i < Wd; i++) {
          const nd = this.node(I0 - P + i, J0 - P + j), k = j * Wd + i;
          E[k] = nd.E;
          if (nd.wall) wl[k] = 1; else if (nd.sea) { F[k] = nd.E; push(k); }
        }
        while (hn > 0) {
          const k = pop(); if (done[k]) continue; done[k] = 1;
          const i = k % Wd, j = (k / Wd) | 0;
          for (let dj = -1; dj <= 1; dj++) {
            const jj = j + dj; if (jj < 0 || jj >= Wd) continue;
            for (let di = -1; di <= 1; di++) {
              const ii = i + di; if ((di === 0 && dj === 0) || ii < 0 || ii >= Wd) continue;
              const kk = jj * Wd + ii; if (wl[kk] || done[kk]) continue;
              const f = E[kk] > F[k] ? E[kk] : F[k];
              if (f < F[kk]) { F[kk] = f; push(kk); }
            }
          }
        }
        // exactness: each core node's hollow must stay inside the window
        let ok = true;
        const mark = B.mark, q = B.q, seen = B.seen;
        mark.fill(0, 0, NN);
        for (let j = P; j < P + 16 && (ok || last); j++) for (let i = P; i < P + 16; i++) {
          const k = j * Wd + i;
          if (wl[k]) continue;
          if (F[k] === Infinity) { ok = false; continue; }
          if (!(E[k] < F[k]) || mark[k] === 1) continue;
          // the hollow: the nodes joined to k below F[k]
          const f = F[k]; let qh = 0, qt = 0, edge = false;
          const st = ++B.stamp; seen[k] = st; q[qt++] = k;
          while (qh < qt) {
            const c = q[qh++], ci = c % Wd, cj = (c / Wd) | 0;
            if (ci === 0 || cj === 0 || ci === Wd - 1 || cj === Wd - 1) { edge = true; break; }
            for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
              if (di === 0 && dj === 0) continue;
              const cc = (cj + dj) * Wd + ci + di;
              if (seen[cc] === st || wl[cc] || !(E[cc] < f)) continue;
              seen[cc] = st; q[qt++] = cc;
            }
          }
          if (edge) ok = false; else for (let t = 0; t < qt; t++) if (F[q[t]] === f) mark[q[t]] = 1;
        }
        if (!ok && !last) continue;
        // P2: in a flat of equal F, the steps to a node that has a lower neighbour (breadth first from those)
        const P2 = B.P2; P2.fill(-1, 0, NN); let qh = 0, qt = 0;
        for (let k = 0; k < NN; k++) {
          if (wl[k] || F[k] === Infinity) continue;
          const i = k % Wd, j = (k / Wd) | 0;
          let low = false;
          for (let dj = -1; dj <= 1 && !low; dj++) for (let di = -1; di <= 1; di++) {
            const ii = i + di, jj = j + dj; if ((di === 0 && dj === 0) || ii < 0 || jj < 0 || ii >= Wd || jj >= Wd) continue;
            const kk = jj * Wd + ii; if (!wl[kk] && F[kk] < F[k]) { low = true; break; }
          }
          if (low || E[k] < SEA - 0.5) { P2[k] = 0; q[qt++] = k; }
        }
        while (qh < qt) {
          const c = q[qh++], ci = c % Wd, cj = (c / Wd) | 0;
          for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
            const ii = ci + di, jj = cj + dj; if ((di === 0 && dj === 0) || ii < 0 || jj < 0 || ii >= Wd || jj >= Wd) continue;
            const cc = jj * Wd + ii;
            if (wl[cc] || P2[cc] >= 0 || F[cc] !== F[c]) continue;
            P2[cc] = P2[c] + 1; q[qt++] = cc;
          }
        }
        for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
          const k = (j + P) * Wd + (i + P);
          if (wl[k] || F[k] === Infinity) continue;
          out.F[j * 16 + i] = F[k]; out.P2[j * 16 + i] = P2[k] < 0 ? 9999 : P2[k];
        }
        break;
      }
    }
    // the node n drains into (null: the sea, a wall, a pit with no way out): the lowest neighbour by F; in a flat of equal
    // F (a filled hollow) the neighbour a step nearer its way out. F never rises along a flow and P2 falls in a flat: no loops
    down(n) {
      if (n.down >= 0) return n.down ? this.node(n.dI, n.dJ) : null;
      n.down = 0;
      if (n.sea || n.wall) return null;
      const f = this.F(n);
      let best = null, bF = Infinity, bE = Infinity, flat = null, fP = Infinity, fE = Infinity;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (di === 0 && dj === 0) continue;
        const m = this.node(n.I + di, n.J + dj);
        if (m.wall) continue;
        if (f < 0) { if (m.E < n.E && m.E < bE) { bE = m.E; best = m; } continue; }   // (no sea within reach: plain downhill)
        const fm = this.F(m);
        if (fm < 0) continue;
        if (fm < f) { if (fm < bF || (fm === bF && m.E < bE)) { bF = fm; bE = m.E; best = m; } }
        else if (fm === f) { const p = this.P2(m); if (p < this.P2(n) && (p < fP || (p === fP && m.E < fE))) { fP = p; fE = m.E; flat = m; } }
      }
      const d = best || flat;
      if (d) { n.down = 1; n.dI = d.I; n.dJ = d.J; }
      return d;
    }
    kids(n) {
      if (n.kids) return n.kids;
      const out = [];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (di === 0 && dj === 0) continue;
        const m = this.node(n.I + di, n.J + dj), d = this.down(m);
        if (d && d.I === n.I && d.J === n.J) out.push(m);
      }
      return (n.kids = out);
    }
    // the longest chain draining into n, counted up to SRC (a river or not: the search goes no further up than that)
    up(n) { if (n.up) return n.up; let m = 0; for (const k of this.kids(n)) { const u = this.up(k); if (u > m) m = u; if (m + 1 >= RV.SRC) break; } return (n.up = Math.min(RV.SRC, m + 1)); }
    // the nodes draining through n within ACC_D steps up (the river's width): a bounded look upstream, the same from anywhere
    acc(n) { return n.acc || (n.acc = this.accR(n, RV.ACC_D)); }
    accR(n, r) { let s = 1; if (r > 0) for (const k of this.kids(n)) s += this.accR(k, r - 1); return s; }
    // the level of the top water block at a node: its land minus DV, never below the next node's, never more than a slope
    // above it (in a filled hollow every node takes its way out's level: a flat lake)
    level(n) {
      if (n.L >= 0) return n.L;
      if (n.sea) return (n.L = SEA);
      const d = this.down(n), g = n.E - RV.DV;
      if (!d) return (n.L = Math.max(SEA, Math.round(g)));
      const ld = this.level(d), len = Math.hypot(d.x - n.x, d.z - n.z), smax = RV.SMAX + RV.SMTN * n.mtn;
      return (n.L = Math.round(Math.min(Math.max(g, ld), ld + smax * len)));
    }
    // a lake: a node of a filled hollow (F above its land) whose way out is a river; its level, else -1
    lake(n) {
      if (n.lk !== undefined) return n.lk;
      n.lk = -1;
      if (n.sea || n.wall) return -1;
      const f = this.F(n);
      if (!(f > n.E)) return -1;
      // follow the flat to its way out (the node whose next is lower)
      let m = n;
      for (let s = 0; s < 400; s++) { const d = this.down(m); if (!d) return -1; if (this.F(d) < f) break; m = d; }
      if (!this.visible(m)) return -1;
      const L = this.level(n);
      return (n.lk = L >= n.E - 0.5 ? L : -1);
    }
    // the lake nodes whose water can reach the 64-block tile (TI, TJ)
    tileLakes(TI, TJ) {
      let row = this.ltiles.get(TI);
      if (row !== undefined) { const t = row.get(TJ); if (t !== undefined) return t; } else { row = new Map(); this.ltiles.set(TI, row); }
      const T = RV.S, R = RV.LAKE_R, x0 = TI * T - R, z0 = TJ * T - R, x1 = TI * T + T + R, z1 = TJ * T + T + R, out = [];
      for (let J = Math.floor(z0 / T); J <= Math.floor(z1 / T); J++) for (let I = Math.floor(x0 / T); I <= Math.floor(x1 / T); I++) {
        const n = this.node(I, J);
        if (n.x < x0 || n.x > x1 || n.z < z0 || n.z > z1 || this.lake(n) < 0) continue;
        out.push(n);
      }
      row.set(TJ, out);
      return out;
    }
    // a lake node's water on the 4-block grid of corners: every corner joined to the node through land lower than the lake's
    // surface, within LAKE_R (a hollow beside the lake behind a ridge stays dry: it has no way out)
    lakeMask(n) {
      if (n.mask) return n.mask;
      const R = RV.LAKE_R >> 2, W = 2 * R + 1, X0 = (Math.round(n.x / 4) - R) * 4, Z0 = (Math.round(n.z / 4) - R) * 4;
      const m = new Uint8Array(W * W), q = new Int32Array(W * W), lim = n.lk + 0.5;
      // (a river lower than the lake keeps a strip of land between them: its course, widened by 4 blocks past its banks, is
      //  closed to the lake's water before the fill — m = 2)
      const T = RV.S, R4 = R * 4;
      for (let TJ = Math.floor((Z0) / T); TJ <= Math.floor((Z0 + 2 * R4) / T); TJ++) for (let TI = Math.floor((X0) / T); TI <= Math.floor((X0 + 2 * R4) / T); TI++) {
        for (const sg of this.tile(TI, TJ)) {
          if (sg.maxx + 16 < X0 || sg.minx - 16 > X0 + 2 * R4 || sg.maxz + 16 < Z0 || sg.minz - 16 > Z0 + 2 * R4) continue;
          const lv = this.levels(sg), P = sg.pts;
          for (let k = 0; k <= sg.K; k++) {
            if (Math.floor(lv[k] + 0.5) >= n.lk) continue;
            const rr = (sg.hw0 + (sg.hw1 - sg.hw0) * k / sg.K + 4) / 4, ci = (P[2 * k] - X0) / 4, cj = (P[2 * k + 1] - Z0) / 4;
            for (let jj = Math.max(0, Math.floor(cj - rr)); jj <= Math.min(W - 1, Math.ceil(cj + rr)); jj++) for (let ii = Math.max(0, Math.floor(ci - rr)); ii <= Math.min(W - 1, Math.ceil(ci + rr)); ii++) {
              if ((ii - ci) * (ii - ci) + (jj - cj) * (jj - cj) <= rr * rr) m[jj * W + ii] = 2;
            }
          }
        }
      }
      let qh = 0, qt = 0;
      const c0 = R * W + R;
      if (m[c0] === 2) { m.fill(0); return (n.mask = { m, dist: new Uint8Array(W * W).fill(255), W, X0, Z0 }); }
      m[c0] = 1; q[qt++] = c0;
      while (qh < qt) {
        const c = q[qh++], ci = c % W, cj = (c / W) | 0;
        for (let k = 0; k < 4; k++) {
          const ii = ci + (k === 0 ? 1 : k === 1 ? -1 : 0), jj = cj + (k === 2 ? 1 : k === 3 ? -1 : 0);
          if (ii < 0 || jj < 0 || ii >= W || jj >= W) continue;
          const cc = jj * W + ii;
          if (m[cc] || (ii - R) * (ii - R) + (jj - R) * (jj - R) > R * R) continue;
          if (this.rawAt(X0 + ii * 4, Z0 + jj * 4) >= lim) continue;
          m[cc] = 1; q[qt++] = cc;
        }
      }
      for (let c = 0; c < W * W; c++) if (m[c] === 2) m[c] = 0;
      // the rim: for each corner outside the water within RIM corners of it, its distance to the water (a breadth-first ring)
      const dist = new Uint8Array(W * W).fill(255);
      qh = 0; qt = 0;
      for (let c = 0; c < W * W; c++) if (m[c]) { dist[c] = 0; q[qt++] = c; }
      while (qh < qt) {
        const c = q[qh++], ci = c % W, cj = (c / W) | 0, d = dist[c] + 1;
        if (d > RV.RIM) continue;
        for (let k = 0; k < 4; k++) {
          const ii = ci + (k === 0 ? 1 : k === 1 ? -1 : 0), jj = cj + (k === 2 ? 1 : k === 3 ? -1 : 0);
          if (ii < 0 || jj < 0 || ii >= W || jj >= W) continue;
          const cc = jj * W + ii; if (dist[cc] <= d) continue;
          dist[cc] = d; q[qt++] = cc;
        }
      }
      return (n.mask = { m, dist, W, X0, Z0 });
    }
    // the height a lake's rim keeps against the valleys (the climate's carving): over the land within RIM corners of a lake's
    // water, its level + 1 rising half a block a block outward; 0 where no lake is near
    rimAt(X, Z) {
      const list = this.tileLakes(Math.floor(X / RV.S), Math.floor(Z / RV.S));
      let h = 0;
      for (let i = 0; i < list.length; i++) {
        const n = list[i], k = this.lakeMask(n), ii = Math.round((X - k.X0) / 4), jj = Math.round((Z - k.Z0) / 4);
        if (ii < 0 || jj < 0 || ii >= k.W || jj >= k.W) continue;
        const d = k.dist[jj * k.W + ii];
        if (d === 0 || d === 255) continue;
        const r = n.lk + 1 + d * 2;
        if (r > h) h = r;
      }
      return h;
    }
    // the lake a column lies in: the nearest lake node whose water reaches the column's corner and stands over its ground
    lakeAt(x, z, tc) {
      const list = this.tileLakes(Math.floor(x / RV.S), Math.floor(z / RV.S));
      let best = -1, bd = RV.LAKE_R * RV.LAKE_R;
      for (let i = 0; i < list.length; i++) {
        const n = list[i], d2 = (n.x - x) * (n.x - x) + (n.z - z) * (n.z - z);
        if (d2 >= bd || !(tc < n.lk)) continue;
        const k = this.lakeMask(n), ii = Math.round((x - k.X0) / 4), jj = Math.round((z - k.Z0) / 4);
        if (ii < 0 || jj < 0 || ii >= k.W || jj >= k.W || !k.m[jj * k.W + ii]) continue;
        bd = d2; best = n.lk;
      }
      return best;
    }
    visible(n) { return !n.sea && !n.wall && !!this.down(n) && this.up(n) >= RV.SRC; }
    // the river from node n to the node it drains into: its course (K + 1 points), the level and the width along it
    seg(n) {
      if (n.seg !== undefined) return n.seg;
      if (!this.visible(n)) return (n.seg = null);
      const d = this.down(n);
      const ax = n.x, az = n.z, bx = d.x, bz = d.z, len = Math.hypot(bx - ax, bz - az);
      const t0x = (bx - ax) / len, t0z = (bz - az) / len;
      let t1x = t0x, t1z = t0z;
      const dd = d.sea ? null : this.down(d);
      if (dd) { const l2 = Math.hypot(dd.x - bx, dd.z - bz); t1x = (dd.x - bx) / l2; t1z = (dd.z - bz) / l2; }
      const a1 = (this.h01(n.I, n.J, 0x53) - 0.5) * 0.36, a2 = (this.h01(n.I, n.J, 0x54) - 0.5) * 0.24;
      const K = Math.max(8, Math.ceil(len / 4));
      const pts = new Float64Array(2 * (K + 1)), lv = new Float64Array(K + 1);
      let minx = Infinity, minz = Infinity, maxx = -Infinity, maxz = -Infinity;
      for (let k = 0; k <= K; k++) {
        const t = k / K, t2 = t * t, t3 = t2 * t;
        const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
        const sn = Math.sin(Math.PI * t), o = len * sn * sn * (a1 + a2 * Math.sin(2 * Math.PI * t));
        const x = h00 * ax + h10 * t0x * len + h01 * bx + h11 * t1x * len - t0z * o;
        const z = h00 * az + h10 * t0z * len + h01 * bz + h11 * t1z * len + t0x * o;
        pts[2 * k] = x; pts[2 * k + 1] = z;
        if (x < minx) minx = x; if (x > maxx) maxx = x; if (z < minz) minz = z; if (z > maxz) maxz = z;
      }
      return (n.seg = { I: n.I, J: n.J, dI: d.I, dJ: d.J, sea: d.sea, pts, lv: null, K, hw0: RV.hw(this.acc(n)), hw1: RV.hw(this.acc(d)), mtn: n.mtn, t: n.t, minx, minz, maxx, maxz });
    }
    // the level along a segment (computed when a query first needs it): from its node's level down to the next node's, as
    // low as the land under it and beside it allows on the way (a running minimum, held above the next node's level) —
    // it never rises, and the river is never laid above the ground beside it
    levels(sg) {
      if (sg.lv) return sg.lv;
      const K = sg.K, pts = sg.pts, lv = new Float64Array(K + 1);
      const L0 = this.level(this.node(sg.I, sg.J)), L1 = this.level(this.node(sg.dI, sg.dJ));
      let m = L0;
      lv[0] = L0;
      for (let k = 1; k < K; k++) {
        const x = pts[2 * k], z = pts[2 * k + 1], dx = pts[2 * k + 2] - pts[2 * k - 2], dz = pts[2 * k + 3] - pts[2 * k - 1], dl = Math.hypot(dx, dz) || 1, nx = -dz / dl, nz = dx / dl;
        let g = this.rawAt(x, z) - RV.DV;
        for (const r of RV.LAT) { const a = this.rawAt(x + nx * r, z + nz * r) - RV.DL, b = this.rawAt(x - nx * r, z - nz * r) - RV.DL; if (a < g) g = a; if (b < g) g = b; }
        if (g < m) m = g;
        lv[k] = m > L1 ? m : L1;
      }
      lv[K] = L1;
      // … and never steeper than a block in three on the way (from the next node back up: the river cuts into a steep slope
      // rather than tumbling down it step on step — each step of rock has two blocks of water below it)
      let len = 0;
      for (let k = K - 1; k >= 0; k--) {
        const dl = Math.hypot(pts[2 * k + 2] - pts[2 * k], pts[2 * k + 3] - pts[2 * k + 1]), st = dl * RV.SSTEP;
        if (lv[k] > lv[k + 1] + st) lv[k] = lv[k + 1] + st;
        len += dl;
      }
      const slope = (lv[0] - lv[K]) / Math.max(1, len);
      sg.qh = slope > 0.2 ? 3 : slope > 0.1 ? 2 : 1;
      return (sg.lv = lv);
    }
    // the segment a segment flows into (null at the sea or a pit)
    next(sg) { if (sg.sea) return null; return this.seg(this.node(sg.dI, sg.dJ)); }
    // every river segment that can shape the 64-block tile (TI, TJ)
    tile(TI, TJ) {
      let row = this.tiles.get(TI);
      if (row !== undefined) { const t = row.get(TJ); if (t !== undefined) return t; } else { row = new Map(); this.tiles.set(TI, row); }
      const T = RV.S, x0 = TI * T, z0 = TJ * T, x1 = x0 + T, z1 = z0 + T, R = RV.RQ, out = [];
      for (let J = TJ - 4; J <= TJ + 4; J++) for (let I = TI - 4; I <= TI + 4; I++) {
        const sg = this.seg(this.node(I, J));
        if (!sg || sg.maxx + R < x0 || sg.minx - R > x1 || sg.maxz + R < z0 || sg.minz - R > z1) continue;
        out.push(sg);
      }
      row.set(TJ, out);
      return out;
    }
    // the river nearest (x, z) — the one whose bank is nearest — within RQ: its distance d, half width hw, level L (the top
    // water block: top), the channel's depth; null if none
    query(x, z, out) {
      this.trim();
      const T = RV.S, list = this.tile(Math.floor(x / T), Math.floor(z / T));
      if (list.length === 0) return null;
      const R = RV.RQ;
      let best = null, bs = Infinity, bd = 0, bk = 0, bu = 0;
      for (let s = 0; s < list.length; s++) {
        const sg = list[s];
        if (x < sg.minx - R || x > sg.maxx + R || z < sg.minz - R || z > sg.maxz + R) continue;
        const P = sg.pts;
        let md = Infinity, mk = 0, mu = 0;
        for (let k = 0; k < sg.K; k++) {
          const ax = P[2 * k], az = P[2 * k + 1], dx = P[2 * k + 2] - ax, dz = P[2 * k + 3] - az, l2 = dx * dx + dz * dz;
          let u = l2 > 0 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0;
          u = u < 0 ? 0 : u > 1 ? 1 : u;
          const ex = ax + dx * u - x, ez = az + dz * u - z, d2 = ex * ex + ez * ez;
          if (d2 < md) { md = d2; mk = k; mu = u; }
        }
        const d = Math.sqrt(md);
        if (d >= R) continue;
        const hw = sg.hw0 + (sg.hw1 - sg.hw0) * (mk + mu) / sg.K, sc = d - hw;
        if (sc < bs) { bs = sc; best = sg; bd = d; bk = mk; bu = mu; }
      }
      if (!best) return null;
      if (!best.lv) this.levels(best);
      const o = out || {};
      o.d = bd; o.hw = best.hw0 + (best.hw1 - best.hw0) * (bk + bu) / best.K;
      o.L = best.lv[bk] + (best.lv[bk + 1] - best.lv[bk]) * bu;
      // the top water block: the level rounded, on a steep stretch to whole steps of 2 or 3 blocks above the next node's level
      // (fewer, higher steps with longer pools between them; the floor keeps it falling, and at the next node it is that level)
      const qh = best.qh, qb = best.lv[best.K];
      o.top = qh > 1 ? qb + qh * Math.floor((o.L - qb + 0.5) / qh) : Math.floor(o.L + 0.5);
      o.dep = 1 + Math.round(o.hw * 0.5);
      o.t = best.t; o.seg = best; o.k = bk; o.u = bu;
      return o;
    }
    // every river segment whose course touches the box (the lab, the tests)
    segmentsIn(x0, z0, x1, z1) {
      const T = RV.S, out = [], seen = new Set();
      for (let TJ = Math.floor(z0 / T); TJ <= Math.floor(z1 / T); TJ++) for (let TI = Math.floor(x0 / T); TI <= Math.floor(x1 / T); TI++) {
        for (const sg of this.tile(TI, TJ)) {
          const k = sg.I + ',' + sg.J;
          if (seen.has(k) || sg.maxx < x0 || sg.minx > x1 || sg.maxz < z0 || sg.minz > z1) continue;
          seen.add(k);
          const o = Object.assign({}, sg);
          o.pts = []; for (let i = 0; i <= sg.K; i++) o.pts.push([sg.pts[2 * i], sg.pts[2 * i + 1]]);
          o.lv = Array.from(this.levels(sg));
          const nx = this.next(sg); o.next = nx ? { lv: Array.from(this.levels(nx)) } : null;
          out.push(o);
        }
      }
      return out;
    }
  }
  RV.Net = Net;
  RV.net = (g) => g._rivers || (g._rivers = new Net(g));

  // ---------------------------------------------------------------- the climate: the valleys
  // (the outermost layer: the realm's and the Heartland's shapes are in the height already, the rivers cut into the final land)
  const QC = {};
  OG.computeClimate = function (X, Z) {
    const c = prevCompute.call(this, X, Z);
    if (!RV.on(this)) return c;
    c.rvTop = 0;
    const net = RV.net(this), q = net.query(X, Z, QC);
    if (!q) { const lk = net.lakeAt(X, Z, c.H); if (lk >= 0) c.rvTop = lk; return c; }
    const dp = Math.max(0, q.d - q.hw), mt = c.mountain || 0, H0 = c.H;
    const Hv = q.top + 1 + dp * (0.28 + 0.6 * mt) + (dp > 4 ? (dp - 4) * (dp - 4) * (0.012 + 0.03 * mt) : 0);
    if (Hv < c.H) c.H = lerp(Hv, c.H, ss(RV.RQ - 16, RV.RQ, q.d));
    if (c.H < H0) { const rim = net.rimAt(X, Z); if (rim > c.H) c.H = Math.min(H0, rim); }   // (a lake's rim is not cut away)
    c.A = lerp(c.A, Math.min(c.A, 1), 1 - ss(q.hw + 2, q.hw + 24, q.d));
    c.river = Math.max(c.river || 0, 1 - ss(q.hw, q.hw + 8, q.d));
    if (q.d < q.hw + 1) c.rvTop = q.top;
    else { const lk = net.lakeAt(X, Z, c.H); if (lk >= 0) c.rvTop = lk; }   // (the far view: a lake's water)
    return c;
  };

  // the top water block of a river or a lake at a column (what the chunk will fill there; the sea is the caller's: ground at
  // or under the sea level), -1: none — for the towns' plans (roads cross on a causeway or end at the bank, no house stands
  // in the water)
  const QW = {};
  OG.waterTop = function (x, z) {
    if (!RV.on(this)) return -1;
    const net = RV.net(this), q = net.query(x, z, QW);
    if (q && q.d < q.hw) return q.top;
    return net.lakeAt(x, z, this.surfaceY(x, z));
  };

  // ---------------------------------------------------------------- the current: which way a river runs, and how fast
  // One byte a column for the mesher (null: no river in the chunk): bit 7 set where a river's channel is, bits 0–2 the way it
  // runs downstream in eighths of a turn (0: +x, 2: +z — along its course's tangent there), bit 3 fast water: within 4
  // blocks of a step up or down along the course, or a narrow river (under 7 blocks across). Lakes and the sea stand still.
  // Read only from the network, so a saved column gets it again from the generator (worker relight) and every block stays
  // as it was: nothing of the world changes, the water only shows where it goes.
  const QF = {}, QF2 = {};
  RV.flow = function (g, cx, cz) {
    if (!RV.on(g)) return null;
    const net = RV.net(g), T = RV.S, x0 = cx * 16, z0 = cz * 16;
    let any = false;
    for (let TJ = Math.floor(z0 / T); TJ <= Math.floor((z0 + 15) / T) && !any; TJ++) for (let TI = Math.floor(x0 / T); TI <= Math.floor((x0 + 15) / T); TI++) if (net.tile(TI, TJ).length) { any = true; break; }
    if (!any) return null;
    const out = new Uint8Array(256);
    let wet = false;
    for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
      const x = x0 + lx + 0.5, z = z0 + lz + 0.5, q = net.query(x0 + lx, z0 + lz, QF);
      if (!q || q.d >= q.hw) continue;
      const P = q.seg.pts, k = q.k, dx = P[2 * k + 2] - P[2 * k], dz = P[2 * k + 3] - P[2 * k + 1], dl = Math.hypot(dx, dz) || 1;
      const d8 = ((Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) % 8) + 8) % 8;
      const top = q.top, tx = dx / dl, tz = dz / dl;
      let fast = q.hw < 3.5;
      for (let s = -4; s <= 4 && !fast; s += 2) {
        if (s === 0) continue;
        const r = net.query(Math.floor(x + tx * s), Math.floor(z + tz * s), QF2);
        if (r && r.d < r.hw && r.top !== top) fast = true;   // (the next reach's step too)
      }
      out[lz * 16 + lx] = 0x80 | d8 | (fast ? 8 : 0);
      wet = true;
    }
    return wet ? out : null;
  };

  // ---------------------------------------------------------------- the chunk: channel, water, steps, banks, lakes
  // Each column of the chunk and two rings round it: W, the block above its water (0: none); a channel column (inside the
  // river's width) is dug to its bed, a lake column (ground under the level of a filled hollow near it) is filled from its ground,
  // an ocean column is the sea's. A water column beside higher water is a step: rock up to the higher level − 1 (the
  // water above it is held, the water below stands against the step's face). Every column beside water closes its air
  // within that water's height; cave fluid beside the channel's open air turns to rock. Each decision reads only the
  // place, so neighbouring chunks agree.
  const Q = {};
  RV.chunk = function (g, cx, cz, blocks, top, biome, climate) {
    const net = RV.net(g), S = GEN.S(), T = RV.S, x0 = cx * 16, z0 = cz * 16;
    let any = false;
    for (let TJ = Math.floor((z0 - 2) / T); TJ <= Math.floor((z0 + 17) / T) && !any; TJ++) for (let TI = Math.floor((x0 - 2) / T); TI <= Math.floor((x0 + 17) / T); TI++) if (net.tile(TI, TJ).length) { any = true; break; }
    if (!any) {   // (no river near: a lake?)
      for (let TJ = Math.floor((z0 - 2) / T); TJ <= Math.floor((z0 + 17) / T) && !any; TJ++) for (let TI = Math.floor((x0 - 2) / T); TI <= Math.floor((x0 + 17) / T); TI++) if (net.tileLakes(TI, TJ).length) { any = true; break; }
      if (!any) return;
    }
    const N = 20, Wt = new Int16Array(N * N), kind = new Uint8Array(N * N), lo = new Int16Array(N * N), tp = new Int16Array(N * N), wt = new Int16Array(N * N).fill(-1);
    let wet = false, lk = -1;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = x0 - 2 + i, z = z0 - 2 + j, k = j * N + i, own = i >= 2 && i < 18 && j >= 2 && j < 18;
      const tc = own ? top[(j - 2) * 16 + (i - 2)] : g.surfaceY(x, z);
      tp[k] = tc;
      const r = net.query(x, z, Q);
      if (r && r.d < r.hw) {
        const bed = Math.min(tc, r.top - Math.max(1, Math.round(r.dep * (1 - (r.d / r.hw) * (r.d / r.hw)))));
        Wt[k] = r.top + 1; kind[k] = 1; lo[k] = bed + 1; wet = true;
      } else if ((lk = net.lakeAt(x, z, tc)) >= 0) {
        Wt[k] = lk + 1; kind[k] = 2; lo[k] = tc + 1; wet = true;
      } else if (tc < SEA) {
        Wt[k] = SEA + 1; kind[k] = 3; lo[k] = tc + 1;
      }
    }
    if (!wet) return;
    // steps: a water column beside higher water
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const k = j * N + i; if (!Wt[k]) continue;
      const mx = Math.max(Wt[k - 1], Wt[k + 1], Wt[k - N], Wt[k + N]);
      if (mx > Wt[k]) wt[k] = mx - 1;
    }
    const We = (k) => (wt[k] >= 0 ? 0 : Wt[k]);
    const solid = (b) => b !== 0 && (VR.R.T.flags[b] & VR.F.SOLID) !== 0;
    const fluid = (b) => b === S.water || b === S.lava;
    for (let j = 2; j < 18; j++) for (let i = 2; i < 18; i++) {
      const k = j * N + i, col = (j - 2) * 16 + (i - 2), tc = tp[k];
      const x = x0 + i - 2, z = z0 + j - 2;
      const rb = climate && climate[col] && climate[col].t < -0.45 ? VR.BIOME.frozen_river : VR.BIOME.river;
      if (wt[k] >= 0 && kind[k] !== 0) {
        // a step: rock from the lowest water beside it (or its own) up to the higher level − 1, the channel open above
        let from = kind[k] === 3 ? lo[k] : Math.min(lo[k], tc + 1);
        for (const nk of [k - 1, k + 1, k - N, k + N]) if (Wt[nk] > Wt[k] && We(nk) > 0 && lo[nk] < from) from = lo[nk];
        const topRock = wt[k];
        for (let y = Math.max(1, from - 1); y <= topRock; y++) {
          const bi = (y << 8) | col;
          if (!solid(blocks[bi])) blocks[bi] = y === topRock ? ((M.hash3(x, y, z, g.seed) & 3) === 0 ? S.andesite : S.mossycobble) : S.stone;
        }
        if (kind[k] === 1) for (let y = topRock + 1; y <= tc; y++) blocks[(y << 8) | col] = 0;
        if (kind[k] !== 3) biome[col] = rb;
      } else if (kind[k] === 1) {
        const W = Wt[k], b0 = lo[k] - 1;
        for (let y = Math.max(1, b0 - 1); y <= b0; y++) { const bi = (y << 8) | col; if (!solid(blocks[bi])) blocks[bi] = S.stone; }
        for (let y = b0 + 1; y < W; y++) blocks[(y << 8) | col] = S.water;
        for (let y = W; y <= tc; y++) blocks[(y << 8) | col] = 0;
        biome[col] = rb;
      } else if (kind[k] === 2) {
        const W = Wt[k];
        for (let y = Math.max(1, tc - 1); y <= tc; y++) { const bi = (y << 8) | col; if (!solid(blocks[bi])) blocks[bi] = S.stone; }
        for (let y = tc + 1; y < W; y++) { const bi = (y << 8) | col, b = blocks[bi]; if (b === 0 || fluid(b)) blocks[bi] = S.water; }
        biome[col] = rb;
      }
      const ownW = We(k);
      for (const nk of [k - 1, k + 1, k - N, k + N]) {
        // the banks: air beside a neighbour's river or lake water, within its height
        const wn = We(nk);
        if (wn > 0 && kind[nk] !== 3 && wn > ownW) {
          for (let y = Math.max(1, lo[nk]); y < wn; y++) { const bi = (y << 8) | col; if (blocks[bi] === 0) blocks[bi] = S.stone; }
        }
        // cave fluid beside the channel's open air (above its water or its step, up to the land it was dug from)
        if (kind[nk] === 1) {
          const a0 = wt[nk] >= 0 ? wt[nk] + 1 : Wt[nk];
          for (let y = a0; y <= tp[nk]; y++) {
            if (y < ownW) continue;
            const bi = (y << 8) | col; if (fluid(blocks[bi])) blocks[bi] = S.stone;
          }
        }
      }
    }
  };
})(VR);
