// ============================================================================
// Realm layer for the Overworld — the look of the concept art:
//  · Prism Fields / Crystal Highlands: violet grass, giant glowing crystal spires
//  · Ember Canyons: red-ochre mesas cut by lava rivers, basalt & ember veins
//  · Aether rivers: glowing blue energy instead of water in realm biomes
//  · Sky islands with waterfalls / aetherfalls drifting over every biome
//  · Sternglut outposts: landing pad + docked shuttle, control tower, turrets,
//    elevated maglev rails; crystal meteor craters
// New worlds (vgen ≥ 9, VR.GEN.noCry) have no crystals: the prism lands keep their violet meadows and highlands with
// rock pinnacles of their duskrock where the spires stood, flowers for the small clusters, blossom trees on the islands,
// and the craters hold a dark meteorite (docs/superpowers/plans/2026-10-09-f-nocrystal.md).
// ============================================================================
(function (VR) {
  'use strict';
  const R = VR.R, GEN = VR.GEN, M = VR.M, SEA = VR.C.SEA, F = VR.F;
  const st = (n, p) => R.S(n, p);
  const B = VR.BIOMES, BI = VR.BIOME;
  function addBiome(key, name, temp, down, grass, foliage, water, sky, o) {
    const e = Object.assign({ id: B.length, key, name, temp, down, grass, foliage, water, sky, fog: null, precip: temp < 0.15 ? 'snow' : (down <= 0 ? 'none' : 'rain') }, o || {});
    B.push(e); BI[key] = e.id; return e;
  }
  addBiome('prism_fields', 'Prism Fields', 0.6, 0.7, 0x9c84ff, 0xd07cff, 0x5ae8ff, 0x9aa4ff, { realm: 1 });
  addBiome('crystal_highlands', 'Crystal Highlands', 0.35, 0.6, 0x8aa0ff, 0xb08aff, 0x5ae8ff, 0xa0b0ff, { realm: 1 });
  addBiome('ember_canyons', 'Ember Canyons', 2.0, 0.0, 0xc8a060, 0xb08040, 0x3ac8ff, 0xffb080, { realm: 1, fog: 0x9a5a3a });

  let S = null;
  function states() {
    if (S) return S;
    S = Object.assign({}, GEN.S(), {
      aether: st('aether'), duskrock: st('duskrock'), ochre: st('ochre_rock'), umber: st('umber_rock'), emberOchre: st('ember_ochre'), aetherStone: st('aether_stone'), skySoil: st('skyroot_soil'),
      terraOrange: st('orange_terracotta'), terraRed: st('red_terracotta'), terraBrown: st('brown_terracotta'), terraYellow: st('yellow_terracotta'),
      hull: st('hull_plating'), hullGray: st('hull_plating_gray'), hullDark: st('hull_plating_dark'), pad: st('landing_pad'), hazard: st('hazard_stripes'),
      viewport: st('viewport'), neonCyan: st('neon_cyan'), neonMag: st('neon_magenta'), neonAmber: st('neon_amber'), panel: st('tech_panel'), panelA: st('tech_panel_amber'), panelV: st('tech_panel_violet'),
      lightPanel: st('light_panel', { facing: 5 }), lightPanelUp: st('light_panel', { facing: 4 }), vent: st('vent'), grate: st('metal_grate'), reactor: st('reactor_core'),
      hullSlab: st('hull_slab', { type: 0 }), darkSlab: st('dark_hull_slab', { type: 0 }), darkSlabTop: st('dark_hull_slab', { type: 1 }), beacon: st('launch_beacon'), turret: st('turret'),
      antenna: st('antenna'), prail: st('powered_rail', { shape: 0, powered: 1 }), prailX: st('powered_rail', { shape: 1, powered: 1 }), stripeO: st('hull_stripe_orange', { axis: 2 }), stripeB: st('hull_stripe_blue', { axis: 2 }),
      magma: st('magma_block'), obsidian: st('obsidian'),
      // (vgen 9: the crystal-free pieces)
      duskAether: st('dusk_aether'), mossB: st('moss_block'), mossC: st('moss_carpet'), allium: st('allium'), lilac0: st('lilac', { half: 0 }), lilac1: st('lilac', { half: 1 }),
      azalea: st('azalea'), fAzalea: st('flowering_azalea'), smoothBasalt: st('smooth_basalt'), basaltY: st('basalt', { axis: 0 }),
    });
    return S;
  }
  const CRY = ['violet', 'azure', 'verdant', 'rose', 'amber'];
  const cryBlock = (c) => st(c + '_crystal_block');
  const cryCluster = (c, facing, big) => st(c + '_crystal_cluster', { facing, size: big ? 1 : 0 });

  const OG = VR.OverworldGen.prototype;
  function realmNoise(g) {
    if (g.nRealm) return;
    const s = g.seed, Fr = VR.Fractal;
    g.nRealm = new Fr(s ^ 0x5a17e3, 3, 1 / 820, 0.5);
    g.nMesa = new Fr(s ^ 0x6b28f4, 2, 1 / 90, 0.5);
    g.nCanyon = new Fr(s ^ 0x7c3905, 3, 1 / 260, 0.5);
    g.nIsle = new Fr(s ^ 0x8d4a16, 3, 1 / 120, 0.55);
    g.nIsleR = new Fr(s ^ 0x9e5b27, 2, 1 / 700, 0.5);
    g.nIsleH = new Fr(s ^ 0xaf6c38, 2, 1 / 400, 0.5);
    g.nVein = new Fr(s ^ 0xb07d49, 2, 1 / 18, 0.5);
    g.nCry = new Fr(s ^ 0xc18e5a, 2, 1 / 160, 0.5);
    g.nCrack = new Fr(s ^ 0xd29f6b, 2, 1 / 70, 0.5);
    g.nCrack2 = new Fr(s ^ 0xe3a07c, 2, 1 / 44, 0.5);
  }
  VR.realmNoise = realmNoise;   // (the vents of the Ember Canyon read the crack noise: gen_canyon.js)

  // ---------------- climate & terrain shaping ----------------
  const origCompute = OG.computeClimate;
  OG.computeClimate = function (X, Z) {
    const c = origCompute.call(this, X, Z);
    realmNoise(this);
    c.ember = 0; c.prism = 0; c.canyon = 0;
    if (this.singleBiome >= 0 || this.flat) return c;
    const r = M.clamp(this.nRealm.n2(X, Z) * 1.9, -1, 1);
    const warm = M.smoothstep(-0.05, 0.3, c.t) * (1 - M.smoothstep(0.35, 0.6, c.h));
    const inland = M.smoothstep(-0.02, 0.18, c.c);
    const ember = M.smoothstep(0.34, 0.5, r) * warm * inland;
    const prism = M.smoothstep(0.34, 0.5, -r) * inland * (1 - M.smoothstep(0.55, 0.8, c.mountain));
    c.ember = ember; c.prism = prism;
    if (ember > 0.001) {
      const mesa = 90 + this.nMesa.n2(X, Z) * 14 + c.pv * 8;
      let H = M.lerp(c.H, Math.max(c.H, mesa), ember * 0.92);
      const cn = Math.abs(this.nCanyon.n2(X, Z));
      const canyon = (1 - M.smoothstep(0.04, 0.12, cn)) * ember;
      c.canyon = canyon;
      H = M.lerp(H, 53, canyon);
      c.H = H; c.A = M.lerp(c.A, 2.2, ember * 0.8);
    }
    if (prism > 0.001) { c.H = M.lerp(c.H, c.H + 5 + Math.max(0, c.pv) * 10, prism * 0.7); c.A += prism * 3; }
    return c;
  };
  // every value of a corner that a block's climate interpolates (a later layer — the Heartland — adds its own here,
  // so one pass over the four corners serves them all)
  const KEYS = OG.CLIMATE_KEYS = ['c', 'e', 'w', 't', 'h', 'pv', 'H', 'river', 'mountain', 'windswept', 'swampy', 'inland', 'plateau', 'ember', 'prism', 'canyon'];
  // written out field by field (the same sums as a loop over KEYS, the same order): a loop reads and writes every value
  // by a computed name, which cost more than the rest of a column (800 climates a column)
  // a block's climate (climateAt): the fields the layers interpolate
  class Climate {
    constructor() {
      this.c = 0; this.e = 0; this.w = 0; this.t = 0; this.h = 0; this.pv = 0; this.H = 0; this.river = 0; this.mountain = 0;
      this.windswept = 0; this.swampy = 0; this.inland = 0; this.plateau = 0; this.ember = 0; this.prism = 0; this.canyon = 0;
      this.heart = 0; this.hz1 = 0; this.hz2 = 0; this.hz3 = 0;
    }
  }
  // out (optional): the object to write the climate into (a caller that reads it at once passes its own)
  OG.climateAt = function (x, z, out) {
    const X0 = Math.floor(x / 4) * 4, Z0 = Math.floor(z / 4) * 4;
    const fx = (x - X0) / 4, fz = (z - Z0) / 4;
    const a = this.corner(X0, Z0), b = this.corner(X0 + 4, Z0), c = this.corner(X0, Z0 + 4), d = this.corner(X0 + 4, Z0 + 4);
    const w00 = (1 - fx) * (1 - fz), w10 = fx * (1 - fz), w01 = (1 - fx) * fz, w11 = fx * fz;
    const o = out || new Climate();
    o.c = (a.c || 0) * w00 + (b.c || 0) * w10 + (c.c || 0) * w01 + (d.c || 0) * w11;
    o.e = (a.e || 0) * w00 + (b.e || 0) * w10 + (c.e || 0) * w01 + (d.e || 0) * w11;
    o.w = (a.w || 0) * w00 + (b.w || 0) * w10 + (c.w || 0) * w01 + (d.w || 0) * w11;
    o.t = (a.t || 0) * w00 + (b.t || 0) * w10 + (c.t || 0) * w01 + (d.t || 0) * w11;
    o.h = (a.h || 0) * w00 + (b.h || 0) * w10 + (c.h || 0) * w01 + (d.h || 0) * w11;
    o.pv = (a.pv || 0) * w00 + (b.pv || 0) * w10 + (c.pv || 0) * w01 + (d.pv || 0) * w11;
    o.H = (a.H || 0) * w00 + (b.H || 0) * w10 + (c.H || 0) * w01 + (d.H || 0) * w11;
    o.river = (a.river || 0) * w00 + (b.river || 0) * w10 + (c.river || 0) * w01 + (d.river || 0) * w11;
    o.mountain = (a.mountain || 0) * w00 + (b.mountain || 0) * w10 + (c.mountain || 0) * w01 + (d.mountain || 0) * w11;
    o.windswept = (a.windswept || 0) * w00 + (b.windswept || 0) * w10 + (c.windswept || 0) * w01 + (d.windswept || 0) * w11;
    o.swampy = (a.swampy || 0) * w00 + (b.swampy || 0) * w10 + (c.swampy || 0) * w01 + (d.swampy || 0) * w11;
    o.inland = (a.inland || 0) * w00 + (b.inland || 0) * w10 + (c.inland || 0) * w01 + (d.inland || 0) * w11;
    o.plateau = (a.plateau || 0) * w00 + (b.plateau || 0) * w10 + (c.plateau || 0) * w01 + (d.plateau || 0) * w11;
    o.ember = (a.ember || 0) * w00 + (b.ember || 0) * w10 + (c.ember || 0) * w01 + (d.ember || 0) * w11;
    o.prism = (a.prism || 0) * w00 + (b.prism || 0) * w10 + (c.prism || 0) * w01 + (d.prism || 0) * w11;
    o.canyon = (a.canyon || 0) * w00 + (b.canyon || 0) * w10 + (c.canyon || 0) * w01 + (d.canyon || 0) * w11;
    o.heart = (a.heart || 0) * w00 + (b.heart || 0) * w10 + (c.heart || 0) * w01 + (d.heart || 0) * w11;
    o.hz1 = (a.hz1 || 0) * w00 + (b.hz1 || 0) * w10 + (c.hz1 || 0) * w01 + (d.hz1 || 0) * w11;
    o.hz2 = (a.hz2 || 0) * w00 + (b.hz2 || 0) * w10 + (c.hz2 || 0) * w01 + (d.hz2 || 0) * w11;
    o.hz3 = (a.hz3 || 0) * w00 + (b.hz3 || 0) * w10 + (c.hz3 || 0) * w01 + (d.hz3 || 0) * w11;
    return o;
  };
  const origBiome = OG.biomeFor;
  OG.biomeFor = function (cl, height) {
    if (this.singleBiome >= 0) return this.singleBiome;
    if (cl.ember > 0.5 && height > SEA - 14 && cl.river < 0.6) return BI.ember_canyons;
    if (cl.prism > 0.5 && height > SEA - 1 && cl.river < 0.55) return height > 112 ? BI.crystal_highlands : BI.prism_fields;
    return origBiome.call(this, cl, height);
  };
  const origSpawn = OG.findSpawn;
  OG.findSpawn = function () {
    // prefer a scenic realm spawn: prism fields near ember canyons, else anything nice
    realmNoise(this);
    let best = null;
    for (let r = 0; r < 3000 && !best; r += 48) {
      for (let a = 0; a < 12; a++) {
        const x = Math.round(Math.cos(a * 0.5236 + r * 0.01) * r), z = Math.round(Math.sin(a * 0.5236 + r * 0.01) * r);
        const cl = this.climateAt(x, z);
        const y = this.surfaceY(x, z);
        const b = B[this.biomeFor(cl, y)];
        if (b.key === 'prism_fields' && y > SEA + 2 && y < 110 && cl.river < 0.2 && this.entr.n2(x, z) < 0.3) { best = [x + 0.5, y + 1, z + 0.5]; break; }
      }
    }
    return best || origSpawn.call(this);
  };

  // ---------------- sky islands ----------------
  // archipelagos of floating islands (as in the trailer): each 72-block cell of an island region may hold
  // ---------------------------------------------------------------- o-wander3 · the isles as floating gardens (vgen 15)
  // (pure functions of the position and the isle: hashes and the vein noise, no draw from the chunk's RNG)
  const GH = (x, y, z, k) => M.hashf2(x * 31 + y * 7919, z * 17 - y * 131, 0x15e15 + k);
  let GS = null;
  const gst = () => GS || (GS = {
    vine: (f) => R.byName.vines.state({ faces: f }), berry: (b, t) => R.byName.glow_berry_vine.state({ berries: b ? 1 : 0, tip: t ? 1 : 0 }),
    spore: R.byName.spore_blossom ? R.byName.spore_blossom.defaultState : 0, roots: R.byName.hanging_roots.defaultState,
    shroom: R.byName.lumishroom ? R.byName.lumishroom.defaultState : 0, azalea: R.byName.flowering_azalea ? R.byName.flowering_azalea.defaultState : 0,
    leaves: R.byName.flowering_azalea_leaves ? R.byName.flowering_azalea_leaves.defaultState : 0,
    flowers: ['poppy', 'dandelion', 'cornflower', 'allium', 'oxeye_daisy', 'azure_bluet'].filter(n => R.byName[n]).map(n => R.byName[n].defaultState),
    petals: ['pink_petals', 'wildflowers'].filter(n => R.byName[n]).map(n => R.byName[n].state({ count: 4 })),
  });
  // one cell under the grass: a moss lip under the rim, soil, then warm strata (ochre, umber, terracotta) with moss
  // patches; at the dangling tips moss among the strata and a glowing mushroom here and there
  function gardenCell(g, ISL, S, I, x, y, z) {
    const depth = I.top - y, tip = y - I.bottom, sd = I.isle ? I.isle.seed : 0;
    if (depth <= 3) return I.k < 0.16 && depth >= 2 ? ISL.moss : S.dirt;
    if (GEN.isleCalm(g)) return calmCell(g, ISL, I, x, y, z, tip, sd);
    if (tip <= 1) { const r = GH(x, y, z, 1); return r < 0.03 ? gst().shroom || ISL.moss : r < 0.38 ? ISL.moss : ISL.strata[(y + (sd & 7)) % ISL.strata.length]; }
    if (g.nVein.n3(x * 0.6, y * 0.8, z * 0.6) > 0.4) return ISL.moss;
    return ISL.strata[(y + (sd & 7)) % ISL.strata.length];
  }
  // f-polish9 (vgen 16): calm from below — vgen 15's tips changed block at nearly every column (the jagged bottom ends
  // each column on another stratum, 38 % random moss, 3 % mushrooms: an orange-green speckle). Now the tip layer is one
  // 2-D shape: big moss patches and wide warm fields (a low-frequency noise over x, z, not y), glowing mushrooms only in
  // a few small clusters; above it the strata in bands of 3–4 rows with large moss veins.
  function calmCell(g, ISL, I, x, y, z, tip, sd) {
    const L = ISL.strata.length;
    if (tip <= 2) {
      const m = g.nVein.n2(x * 0.09 + sd * 0.37, z * 0.09 - sd * 0.21);
      if (tip === 0 && m > 0.2 && GH(x >> 2, 0, z >> 2, 11) < 0.07 && GH(x, y, z, 1) < 0.4) return gst().shroom || ISL.moss;
      if (m > -0.12) return ISL.moss;   // (the moss the larger part: from below a green garden with warm fields, not an ember)
      const w = g.nVein.n2(x * 0.05 - sd * 0.13, z * 0.05 + sd * 0.29);
      return ISL.strata[((w > 0.15 ? 1 : w < -0.15 ? 2 : 0) + (sd & 3)) % L];
    }
    if (g.nVein.n3(x * 0.15, y * 0.2, z * 0.15) > 0.45) return ISL.moss;
    return ISL.strata[Math.floor((y + (sd & 7)) / (3 + (sd & 1))) % L];
  }
  // under the column: green vine strands, glowing berry vines, a spore blossom, a few roots
  function gardenUnder(g, blocks, col, I, x, z) {
    if (I.k < 0.12) return;   // (the rim's own curtains hang outside it)
    const K = gst(), r = GH(x, I.bottom, z, 2), yb = I.bottom - 1;
    const hang = (len, f) => { for (let k = 0; k < len; k++) { const y = yb - k; if (y < 2) break; const i = (y << 8) | col; if (blocks[i]) break; blocks[i] = f(k, len); } };
    if (GEN.isleCalm(g)) {   // (f-polish9, vgen 16: fewer and shorter strands under the isle)
      if (r < 0.05) hang(2 + Math.floor(GH(x, 0, z, 3) * 3), () => K.vine(GH(x, 1, z, 4) < 0.5 ? 1 | 2 : 4 | 8));
      else if (r < 0.08) hang(2 + Math.floor(GH(x, 0, z, 3) * 2), (k, n) => K.berry(k % 2 === 1 || k === n - 1, k === n - 1));
      else if (r < 0.095 && K.spore) hang(1, () => K.spore);
      else if (r < 0.11) hang(1 + Math.floor(GH(x, 0, z, 3) * 2), () => K.roots);
      return;
    }
    if (r < 0.11) hang(2 + Math.floor(GH(x, 0, z, 3) * 7), () => K.vine(GH(x, 1, z, 4) < 0.5 ? 1 | 2 : 4 | 8));
    else if (r < 0.16) hang(2 + Math.floor(GH(x, 0, z, 3) * 4), (k, n) => K.berry(k % 2 === 1 || k === n - 1, k === n - 1));
    else if (r < 0.18 && K.spore) hang(1, () => K.spore);
    else if (r < 0.20) hang(1 + Math.floor(GH(x, 0, z, 3) * 3), () => K.roots);
  }
  // on top: more flowers, flowering azaleas along the rim
  function gardenTop(g, blocks, col, I, x, z, S) {
    const i = ((I.top + 1) << 8) | col; if (blocks[i] !== 0) return;
    const K = gst(), r = GH(x, I.top, z, 5);
    if (I.k < 0.16 && r < 0.12 && K.azalea) blocks[i] = K.azalea;
    else if (r < 0.26) blocks[i] = S.shortgrass;
    else if (r < 0.40) { const L = r < 0.33 && K.petals.length ? K.petals : K.flowers; if (L.length) blocks[i] = L[Math.floor(GH(x, 1, z, 6) * L.length) % L.length]; }
  }
  // the rims' vine curtains: an empty column beside a designed isle's rim gets a strand from the rim's top down, on the
  // side facing the isle (the green curtain seen from afar and from below)
  const NB = [[1, 0, 2], [-1, 0, 8], [0, 1, 4], [0, -1, 1]];   // (dx, dz, the vine's face toward that neighbour)
  function gardenCurtains(g, blocks, isl, x0, z0) {
    let any = false; for (let c = 0; c < 256 && !any; c++) if (isl[c] && isl[c].isle && isl[c].isle.designed) any = true;
    if (!any && !(g.designedIslands && g.designedIslands(x0 + 8, z0 + 8))) return;
    const K = gst();
    for (let col = 0; col < 256; col++) {
      const I0 = isl[col]; if (I0 && I0.isle && I0.isle.designed) continue;
      const x = x0 + (col & 15), z = z0 + (col >> 4);
      for (const [dx, dz, f] of NB) {
        const lx = (col & 15) + dx, lz = (col >> 4) + dz;
        const J = lx >= 0 && lx < 16 && lz >= 0 && lz < 16 ? isl[(lz << 4) | lx] : g.islandAt(x + dx, z + dz);
        if (!J || !J.isle || !J.isle.designed || J.isle.lava) continue;
        const calm = GEN.isleCalm(g);   // (f-polish9, vgen 16: curtains in groups on about a quarter of the rim, 2–7 long)
        if (calm ? GH(x >> 2, J.top, z >> 2, 9) > 0.45 || GH(x, J.top, z, 7) > 0.55 : GH(x, J.top, z, 7) > 0.42) break;
        const len = calm ? 2 + Math.floor(GH(x, 0, z, 8) * Math.min(6, Math.max(2, J.top - J.bottom))) : 3 + Math.floor(GH(x, 0, z, 8) * Math.min(12, Math.max(3, J.top - J.bottom)));
        for (let k = 0; k < len; k++) { const y = J.top - k; if (y < 2) break; const i = (y << 8) | col; if (blocks[i]) break; blocks[i] = K.vine(f); }
        break;
      }
    }
  }
  // one island — a grassy, slightly domed top over a deep, jagged, inverted-mountain underside; big ones
  // are rarer, heights vary from 125 to 195. Outlines are domain-warped so no island is a disc.
  const ICELL = 72;
  OG.islandCell = function (i, j) {
    // by i, then j: Smi keys (a double key is boxed at every lookup)
    const cache = this._isleCells || (this._isleCells = { rows: new Map(), n: 0 });
    let row = cache.rows.get(i);
    if (row !== undefined) { const hit = row.get(j); if (hit !== undefined) return hit; }
    if (cache.n > 4000) { cache.rows.clear(); cache.n = 0; row = undefined; }
    let c = null;
    const h = (k) => (M.hash2(i * 7 + k, j * 13 - k, this.seed + 31337) >>> 0) / 4294967296;
    const x = i * ICELL + 14 + h(1) * (ICELL - 28), z = j * ICELL + 14 + h(2) * (ICELL - 28);
    const region = this.nIsleR.n2(x, z);
    if (region > 0.02 && h(3) < 0.35 + region * 1.4) {
      const big = Math.pow(h(4), 1.6);
      c = { x, z, r: 8 + big * 24, y: 128 + h(5) * 64, dome: 1.5 + h(6) * 4, deep: 1.0 + h(7) * 1.1, seed: (h(8) * 1000) | 0, falls: big > 0.15 ? 1 + Math.floor(h(9) * 2.99) : (h(9) < 0.4 ? 1 : 0) };
    }
    if (row === undefined) { row = new Map(); cache.rows.set(i, row); }
    row.set(j, c); cache.n++;
    return c;
  };
  // the column of one island at (x, z): its top and bottom, or null outside its (domain-warped) outline
  OG.islandShape = function (I, x, z) {
    realmNoise(this);
    const dx = x - I.x, dz = z - I.z;
    if (Math.abs(dx) > I.r * 1.35 || Math.abs(dz) > I.r * 1.35) return null;
    const warp = this.nIsle.n2(x * 0.9 + I.seed, z * 0.9) * (I.warp !== undefined ? I.warp : 0.28);
    const R = I.r * (1 + warp);
    const d = Math.hypot(dx, dz);
    if (d >= R) return null;
    const t = 1 - d / R;
    const top = Math.round(I.y + Math.min(1, t * 2.4) * I.dome + this.nVein.n2(x * 0.5, z * 0.5) * 1.2);
    const jag = 0.5 + 0.5 * Math.abs(this.nIsleH.n2(x * 7 + I.seed, z * 7));
    const bottom = Math.round(I.y - 2 - Math.pow(t, 0.75) * I.r * I.deep * jag);
    return { top, bottom: Math.min(bottom, top - 2), k: t, isle: I };
  };
  OG.islandAt = function (x, z) {
    realmNoise(this);
    if (this.singleBiome >= 0) return null;
    let best = null;
    // designed islands (the Heartland's Sky Isles) come first
    const D = this.designedIslands ? this.designedIslands(x, z) : null;
    if (D) for (const I of D) { const sh = this.islandShape(I, x, z); if (sh && (!best || sh.top > best.top)) best = sh; }
    const ci = Math.floor(x / ICELL), cj = Math.floor(z / ICELL);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const I = this.islandCell(ci + di, cj + dj);
      if (!I) continue;
      const sh = this.islandShape(I, x, z);
      if (sh && (!best || sh.top > best.top)) best = sh;
    }
    return best;
  };
  // every island whose outline may reach the chunk at (x0, z0): the 3×3 cells around it plus designed ones
  OG.islandsNear = function (x0, z0) {
    const out = [];
    const D = this.designedIslands ? this.designedIslands(x0 + 8, z0 + 8) : null;
    if (D) for (const I of D) out.push(I);
    const ci = Math.floor((x0 + 8) / ICELL), cj = Math.floor((z0 + 8) / ICELL);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const I = this.islandCell(ci + di, cj + dj); if (I) out.push(I); }
    return out;
  };

  // ---------------- post-generation ----------------
  const origGen = OG.generate;
  OG.generate = function (cx, cz) {
    const out = origGen.call(this, cx, cz);
    if (this.singleBiome < 0) realmPost(this, cx, cz, out);
    return out;
  };

  // the banded ochre strata of the ember lands by height (one table per world; the canyon's hoodoos read it too)
  function realmBands(g) {
    const S = states();
    return g.realmBands || (g.realmBands = (() => { const r = new VR.RNG(g.seed ^ 0xbadc0de); const arr = new Uint16Array(256); const pal = [S.ochre, S.ochre, S.umber, S.terraOrange, S.terraRed, S.ochre, S.terraBrown, S.umber, S.terraYellow]; for (let y = 0; y < 256; y++) arr[y] = pal[r.int(pal.length)]; for (let i = 0; i < 30; i++) { const y = r.int(256); for (let k = 0; k < 2 + r.int(3) && y + k < 256; k++) arr[y + k] = r.chance(0.5) ? S.ochre : S.umber; } return arr; })());
  }
  VR.realmBands = realmBands;
  function topSolid(blocks, col) {
    let y = 254;
    while (y > 1) { const b = blocks[(y << 8) | col]; if (b && !(R.T.flags[b] & (F.FLUID | F.REPLACE | F.PLANT | F.LEAVES)) && (R.T.flags[b] & F.SOLID)) break; y--; }
    return y;
  }

  function realmPost(g, cx, cz, out) {
    const S = states();
    const blocks = out.blocks, biome = out.biome;
    const x0 = cx * 16, z0 = cz * 16;
    const cls = VR.OverworldGen.climateOf(out);   // the columns' climates, as generate made them (the same values as climateAt)
    const rng = new VR.RNG(M.hash2(cx, cz, g.seed + 777));
    const T = R.T, noCry = GEN.noCry(g);
    const bands = realmBands(g);
    for (let col = 0; col < 256; col++) {
      const lx = col & 15, lz = col >> 4, x = x0 + lx, z = z0 + lz;
      const key = B[biome[col]].key;
      const cl = cls ? cls[col] : g.climateAt(x, z);
      if (key === 'ember_canyons' || cl.ember > 0.45) {
        // lava rivers in canyon floors, dry above; the Heartland's river channel runs cyan aether instead (the trailer's
        // glowing river, TRAILER.md §2.2)
        const aetherRiver = cl.heart > 0.5 && cl.river > 0.5;
        for (let y = SEA; y > 20; y--) {
          const i = (y << 8) | col, b = blocks[i];
          if (b === S.water) blocks[i] = y <= 59 ? (aetherRiver ? S.aether : S.lava) : 0;
        }
        // banded ochre walls
        const top = topSolid(blocks, col);
        const shift = Math.round(g.stripN.n3(x * 0.012, 0, z * 0.012) * 6);
        const steep = g.steep ? 0 : 0;
        void steep;
        let d = 0;
        for (let y = top; y > Math.max(8, top - 60); y--) {
          const i = (y << 8) | col, b = blocks[i];
          if (!b) { if (d > 0) d = 0; continue; }
          const fl = T.flags[b];
          if (fl & F.FLUID) continue;
          if (b === S.stone || b === S.dirt || b === S.grass || b === S.sand || b === S.gravel || b === S.deep || b === S.coarse || b === S.sandstone || b === S.andesite || b === S.diorite || b === S.granite || b === S.tuff) {
            let s = bands[M.clamp(y + shift, 0, 255)];
            if (d === 0) { const above = blocks[((y + 1) << 8) | col]; s = (above === 0 || (T.flags[above] & F.PLANT)) && cl.canyon < 0.25 && y > 70 ? S.redsand : s; }
            if (g.nVein.n3 ? false : false) s = S.emberOchre;
            if (d > 2 && rng.chance(0.012)) s = S.emberOchre;
            blocks[i] = s;
            d++;
          } else d++;
        }
        // lava banks → magma / basalt
        for (let y = 50; y <= 60; y++) {
          const i = (y << 8) | col;
          if (blocks[i] !== S.lava) continue;
          const below = ((y - 1) << 8) | col;
          if (blocks[below] && blocks[below] !== S.lava && !(T.flags[blocks[below]] & F.FLUID)) blocks[below] = rng.chance(0.35) ? S.magma : S.basalt;
        }
        // glowing lava cracks across the mesa tops (the trailer's orange lines): magma seams along a noise ridge,
        // with a few open lava pools where two cracks meet
        const ty = topSolid(blocks, col), ai = ((ty + 1) << 8) | col;
        if (ty > 66 && cl.canyon < 0.3 && blocks[ai] === 0) {
          const cr = g.nCrack.n2(x, z), cr2 = g.nCrack2.n2(x, z);
          const wdt = 0.028 + cl.ember * 0.02;
          if (Math.abs(cr) < wdt || Math.abs(cr2) < wdt * 0.6) {
            const pool = Math.abs(cr) < 0.012 && Math.abs(cr2) < 0.012;
            blocks[(ty << 8) | col] = pool ? S.lava : S.magma;
            if (pool) blocks[((ty - 1) << 8) | col] = S.magma;
            if (Math.abs(cr) < wdt * 0.35 && !pool) blocks[((ty - 1) << 8) | col] = S.magma;
          } else if (Math.abs(cr) < wdt * 2.2 && rng.chance(0.5)) blocks[(ty << 8) | col] = S.basalt; // scorched rim
        }
        // dry vegetation
        if (blocks[ai] === 0 && (blocks[(ty << 8) | col] === S.redsand || blocks[(ty << 8) | col] === S.ochre)) {
          const r = rng.next();
          if (r < 0.012) blocks[ai] = S.deadbush; else if (r < 0.02) blocks[ai] = st('short_dry_grass');
        }
      } else if (key === 'prism_fields' || key === 'crystal_highlands') {
        const top = topSolid(blocks, col);
        // duskrock under the soil with glowing aether veins
        for (let y = top - 3; y > Math.max(4, top - 26); y--) {
          const i = (y << 8) | col;
          if (blocks[i] === S.stone) {
            const v = g.nVein.n3(x, y * 1.3, z);
            blocks[i] = Math.abs(v) < 0.045 ? S.aetherStone : S.duskrock;
          }
        }
        // vegetation: violet grass, flowers, small crystals
        const ai = ((top + 1) << 8) | col, gb = blocks[(top << 8) | col];
        if (blocks[ai] === 0 && gb === S.grass) {
          const r = rng.next();
          const cc = CRY[Math.floor((g.nCry.n2(x, z) * 0.5 + 0.5) * 4.999)];
          if (r < 0.018) { const big = rng.chance(0.4); if (!noCry) blocks[ai] = cryCluster(cc, 4, big); else if (big && blocks[ai + 256] === 0) { blocks[ai] = S.lilac0; blocks[ai + 256] = S.lilac1; } else blocks[ai] = S.allium; }   // (vgen 9: violet flowers)
          else if (r < 0.26) blocks[ai] = S.shortgrass;
          else if (r < 0.3 && blocks[ai + 256] === 0) { blocks[ai] = st('tall_grass', { half: 0 }); blocks[ai + 256] = st('tall_grass', { half: 1 }); }
          else if (r < 0.315) blocks[ai] = st('allium');
          else if (r < 0.33) blocks[ai] = st('azure_bluet');
          else if (r < 0.334) blocks[ai] = st('sunstone');
        }
      }
      // aether rivers & lakes in realm regions
      if ((cl.prism > 0.35 || cl.ember > 0.35) && cl.river > 0.25) {
        for (let y = SEA; y > 30; y--) { const i = (y << 8) | col; if (blocks[i] === S.water) blocks[i] = S.aether; else if (blocks[i] && !(T.flags[blocks[i]] & F.FLUID)) break; }
      }
    }
    // ---- sky islands (terrain) ----
    const ISL = g._islStates || (g._islStates = { tuff: st('tuff') || S.stone, andesite: st('andesite') || S.stone, granite: st('granite') || S.stone,
      moss: st('moss_block') || S.dirt, strata: [S.ochre, S.umber, S.terraOrange, S.ochre, S.terraBrown, S.umber, S.terraRed].map(s => s || S.dirt) });
    const isl = new Array(256);
    for (let col = 0; col < 256; col++) {
      const x = x0 + (col & 15), z = z0 + (col >> 4);
      const I = g.islandAt(x, z);
      isl[col] = I;
      if (!I) continue;
      const cl = g.climateAt(x, z);
      const ember = (cl.ember > 0.45 && !(I.isle && I.isle.designed)) || !!(I.isle && I.isle.lava && I.k > 0.9), prism = cl.prism > 0.45 && !(I.isle && I.isle.designed), cold = cl.t < -0.35;
      // o-wander3 (vgen 15): a designed isle's column as a floating garden (its own hashes: the chunk's draws stay as they were)
      const G15 = GEN.isleGarden(g) && !!(I.isle && I.isle.designed) && !ember && !cold;
      for (let y = Math.max(1, I.bottom); y <= Math.min(250, I.top); y++) {
        const i = (y << 8) | col;
        let s;
        if (G15 && y < I.top) { blocks[i] = gardenCell(g, ISL, S, I, x, y, z); continue; }
        if (y === I.top) s = ember ? S.redsand : cold ? S.snowblock : S.grass;
        else if (y >= I.top - 3) s = ember ? S.ochre : S.dirt;
        else {
          // layered underside: soil, warm sandstone-like bands, grey rock, dark tuff at the dangling tips
          const v = g.nVein.n3(x, y * 1.5, z);
          const depth = I.top - y, band = (y + ((I.isle ? I.isle.seed : 0) & 7)) % 9;
          if (prism) s = Math.abs(v) < 0.05 ? S.aetherStone : S.duskrock;
          else if (ember) s = band < 3 ? S.ochre : S.umber;
          else if (g.vgen >= 9 && !(I.isle && I.isle.designed) && depth > 4 && (depth <= 4 + 6 + ((I.isle ? I.isle.seed : 0) % 5) || y - I.bottom <= 2)) {
            // vgen 9 (t-beauty): the trailer's islands (TRAILER.md §3.6, t1_07 · t1_09): under four of soil, six to ten
            // bands of warm strata (ochre, umber, terracotta), and at the dangling tips moss among the dark tuff — seen
            // from a ridge, vgen 8's islands hung as grey cones of stone over the horizon (beauty_audit run 2, far_2)
            s = y - I.bottom <= 2 && depth > 10 ? (rng.chance(0.55) ? ISL.moss : ISL.tuff) : ISL.strata[(y + ((I.isle ? I.isle.seed : 0) & 7)) % ISL.strata.length];
          }
          else if (depth <= 6) s = band < 2 ? S.coarse || S.dirt : S.dirt;
          else if (y - I.bottom <= 3) s = ISL.tuff;
          else s = Math.abs(v) < 0.05 ? ISL.andesite : band === 0 ? ISL.granite : band === 4 ? ISL.andesite : S.stone;
          if (rng.chance(0.004)) s = st(rng.chance(0.6) ? 'iron_ore' : 'diamond_ore');
          if (!prism && !ember && y - I.bottom <= 2 && rng.chance(0.05)) { const c = CRY[rng.int(5)]; if (!noCry) s = cryBlock(c); } // glowing crystal tips (vgen 9: the tuff stays)
        }
        blocks[i] = s;
      }
      if (G15) { gardenUnder(g, blocks, col, I, x, z); gardenTop(g, blocks, col, I, x, z, S); continue; }
      // hanging roots & glow vines under islands
      if (I.k > 0.3 && rng.chance(0.08)) { const len = 1 + rng.int(4); for (let k = 1; k <= len; k++) { const i = ((I.bottom - k) << 8) | col; if (blocks[i]) break; blocks[i] = k === len ? st('hanging_roots') : st('hanging_roots'); } }
      // surface plants on islands
      const ai = ((I.top + 1) << 8) | col;
      if (blocks[ai] === 0 && !ember && !cold && rng.chance(0.3)) blocks[ai] = rng.chance(0.85) ? S.shortgrass : st(rng.pick(['poppy', 'dandelion', 'cornflower', 'allium']));
    }
    if (GEN.isleGarden(g)) gardenCurtains(g, blocks, isl, x0, z0);
    // waterfalls / aetherfalls / lavafalls: 2×2 columns pouring off chosen rim points all the way down
    {
      for (const I of g.islandsNear(x0, z0)) {
        if (!I || !I.falls) continue;
        const nF = I.falls + (I.designed && GEN.isleGarden(g) && !I.lava ? 1 : 0);   // (o-wander3, vgen 15: one more little fall)
        for (let f = 0; f < nF; f++) {
          const a = ((I.seed * 0.618 + f * 0.37) % 1) * Math.PI * 2;
          // walk outward from the centre to the last island column in that direction
          let fx = 0, fz = 0, ft = null;
          for (let r = 0; r < I.r * 1.4; r += 1) {
            const px = Math.round(I.x + Math.cos(a) * r), pz = Math.round(I.z + Math.sin(a) * r);
            const J = g.islandAt(px, pz);
            if (J && J.isle === I) { fx = px; fz = pz; ft = J; } else if (ft) break;
          }
          if (!ft) continue;
          const cl = g.climateAt(fx, fz);
          const fluid = I.lava ? S.lava : cl.ember > 0.45 ? S.lava : cl.prism > 0.35 ? S.aether : S.water;
          const typ = R.types[R.T.type[fluid]];
          const out1 = [Math.round(Math.cos(a)), Math.round(Math.sin(a))];
          // vgen 9: the fall's lead cell — the first of its 2 × 2 cells off the island (the cells over the rim column keep
          // the pool's lip; the curtain proper is the cells outside) — lists the mist spawn of the whole fall
          let lead = -1;
          if (g.vgen >= 9) for (let k = 0; k < 4 && lead < 0; k++) {
            const J = g.islandAt(fx + out1[0] + (k & 1) - (out1[0] > 0 ? 1 : 0), fz + out1[1] + (k >> 1) - (out1[1] > 0 ? 1 : 0));
            if (!(J && J.isle === I)) lead = k;
          }
          for (const [ox, oz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            // spring pool on the rim, falling curtain just outside it
            const sx = fx + ox - (out1[0] > 0 ? 1 : 0), sz = fz + oz - (out1[1] > 0 ? 1 : 0);
            const lx = sx - x0, lz = sz - z0;
            if (lx >= 0 && lx < 16 && lz >= 0 && lz < 16) {
              const J = g.islandAt(sx, sz);
              if (J && J.isle === I) {
                const pi = ((J.top) << 8) | (lz << 4) | lx;
                blocks[pi] = fluid;
                // vgen 9 (t-beauty): the grass and flowers the top grew there go with the soil — vgen 8 left them
                // standing on the pool's water (the audit's lake scan: nothing hovers)
                if (g.vgen >= 9) {
                  const PL = g._poolPlants || (g._poolPlants = new Set(['short_grass', 'tall_grass', 'fern', 'poppy', 'dandelion', 'cornflower', 'allium', 'azure_bluet'].map(n => R.byName[n] && R.byName[n].id).filter(v => v !== undefined)));
                  for (let k = pi + 256; k < pi + 768 && k < blocks.length && blocks[k] && PL.has(R.T.type[blocks[k]]); k += 256) blocks[k] = 0;
                }
              }
            }
            const cx2 = fx + out1[0] + ox - (out1[0] > 0 ? 1 : 0), cz2 = fz + out1[1] + oz - (out1[1] > 0 ? 1 : 0);
            const qx = cx2 - x0, qz = cz2 - z0;
            if (qx < 0 || qx >= 16 || qz < 0 || qz >= 16) continue;
            const col = (qz << 4) | qx;
            // vgen 9 (t-beauty): the fall pours off the rim and dissolves into mist (the trailer's t1_07 · t1_09; TRAILER.md
            // §3.6) — its curtain ends 18 … 29 below the rim, each cell 0, 2, 4 or 6 further (its own step: a ragged
            // end), and the chunk of the lead cell lists a mist spawn at its foot (vents.js puffs the spray there); vgen
            // 8's ran 90 … 100 blocks to the ground as straight blue poles (beauty_audit run 2: water_1, water_r1,
            // far_3). A short drop still lands.
            let yEnd = 2, foot = 0;
            if (g.vgen >= 9) {
              const fs = ((I.seed | 0) * 31 + f * 17) >>> 0, base = 18 + fs % 12;
              foot = ft.top - base;
              yEnd = Math.max(2, foot - ((ox + oz * 2 + (fs >>> 4)) & 3) * 2);
            }
            let y = ft.top;
            for (; y > yEnd; y--) {
              const i = (y << 8) | col, b = blocks[i];
              if (b && (R.T.flags[b] & F.SOLID)) break;
              if (b && (R.T.flags[b] & F.FLUID) && y < ft.bottom) break;
              blocks[i] = typ.state({ level: 8 });
            }
            // (one spawn a fall, by its lead cell, when its curtain ended in the air: the mist round the foot, at the
            //  middle of the 2 × 2 cells)
            if (g.vgen >= 9 && ox + oz * 2 === lead && y === yEnd && !blocks[(yEnd << 8) | col]) {
              if (!out.spawns) out.spawns = [];
              out.spawns.push(['mist', fx + out1[0] - (out1[0] > 0 ? 1 : 0) + 1, foot - 3, fz + out1[1] - (out1[1] > 0 ? 1 : 0) + 1, fluid === S.lava ? 1 : 0]);
            }
          }
          // vgen 10 (t-beauty): the spring pool is held on its rim — a side of a pool cell that is neither the island's
          // ground at the pool's height, another pool cell nor the curtain gets a lip of the island's top block. (Run
          // c3, far_3: grass creeping under a rim pool woke it, the pool spilled over its open side, and the spill ran
          // down to the ground beside the fall as one stream — the pole the fall was made not to be; beauty_rules 10.)
          if (g.vgen >= 10) {
            const ax = out1[0] > 0 ? 1 : 0, az = out1[1] > 0 ? 1 : 0, own = new Set(), pools = [];
            for (const [ox, oz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
              const sx = fx + ox - ax, sz = fz + oz - az, J = g.islandAt(sx, sz), cx2 = sx + out1[0], cz2 = sz + out1[1], J2 = g.islandAt(cx2, cz2);
              if (J && J.isle === I) { pools.push([sx, sz, J.top]); own.add(sx + ',' + sz); }   // (a pool cell)
              if (!(J2 && J2.isle === I && J2.top >= ft.top)) own.add(cx2 + ',' + cz2);          // (a curtain cell: the fall's own way down)
            }
            const lip = fluid === S.lava ? S.redsand : g.climateAt(fx, fz).t < -0.35 ? S.snowblock : S.grass;
            for (const [px, pz, h] of pools) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const nx = px + dx, nz = pz + dz, lx = nx - x0, lz = nz - z0;
              if (own.has(nx + ',' + nz) || lx < 0 || lx > 15 || lz < 0 || lz > 15 || h < 1 || h > 254) continue;
              const N = g.islandAt(nx, nz);
              if (N && N.isle === I && N.top >= h) continue;
              const i = (h << 8) | (lz << 4) | lx;
              if (!blocks[i] || !(R.T.flags[blocks[i]] & F.SOLID)) blocks[i] = lip;
            }
          }
        }
      }
    }
    // ---- multi-column features from the 3x3 neighbourhood ----
    const w = new GEN.ColumnWriter(cx, cz, blocks);
    w.v13 = GEN.treeFix(g); w.t18 = GEN.trees2(g);   // (f-arrival, vgen 13: the trees' tops on their crowns — gen_common.js)
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) realmFeatures(g, w, cx + dx, cz + dz, out.chests);
    // ---- large structures (outposts, craters) ----
    structures(g, w, cx, cz, out);
  }

  // ---------------- per-column features ----------------
  VR.RealmFeatures = (g, w, fcx, fcz, chests) => realmFeatures(g, w, fcx, fcz, chests);
  GEN.sakura = (w, x, y, z, rng) => sakura(w, x, y, z, rng);   // (for the preview and the tests)
  function realmFeatures(g, w, fcx, fcz, chests) {
    const rng = new VR.RNG(M.hash2(fcx, fcz, g.seed + 4242));
    const fx0 = fcx * 16, fz0 = fcz * 16;
    const cl0 = g.climateAt(fx0 + 8, fz0 + 8);
    const h0 = g.surfaceY(fx0 + 8, fz0 + 8);
    const key0 = B[g.biomeFor(cl0, h0)].key;
    // villages keep their streets clear: no spires, giant trees or basalt pillars inside them
    const inVillage = (x, z, pad) => !!(g.villageNear && g.villageNear(x, z, pad));
    const noCry = GEN.noCry(g);
    if (key0 === 'prism_fields' || key0 === 'crystal_highlands') {
      const spires = rng.chance(key0 === 'crystal_highlands' ? 0.55 : 0.32) ? 1 + (rng.chance(0.3) ? 1 : 0) : 0;
      for (let i = 0; i < spires; i++) {
        const x = fx0 + 3 + rng.int(10), z = fz0 + 3 + rng.int(10);
        const y = g.surfaceY(x, z) + 1;
        if (y <= SEA + 1 || inVillage(x, z, 12)) continue;
        const cc = CRY[Math.floor((g.nCry.n2(x, z) * 0.5 + 0.5) * 4.999)];
        if (noCry) rockSpire(g, w, x, y, z, rng, key0 === 'crystal_highlands' ? 1.25 : 1);   // vgen 9: a rock pinnacle of the biome's duskrock
        else spire(w, x, y, z, rng, cc, key0 === 'crystal_highlands' ? 1.25 : 1);
      }
      if (GEN.trees3 && GEN.trees3(g)) {
        // vgen 20 (v0.56.2): one sakura per chunk at most, 4 blocks in from the chunk's edge — trees at least 8 apart, so
        // the crowns never fuse; all of them pink (the old mix of pink and lime crowns clashed on the violet meadow)
        const hx = (Math.imul(fx0 >> 4, 0x27d4eb2d) ^ Math.imul(fz0 >> 4, 0x165667b1) ^ g.seed) >>> 0;
        if ((hx & 1023) / 1024 < 0.62) {
          const x = fx0 + 4 + ((hx >>> 10) % 8), z = fz0 + 4 + ((hx >>> 14) % 8), y = g.surfaceY(x, z) + 1;
          if (y > SEA + 1 && !inVillage(x, z, 6)) sakura(w, x, y, z, new VR.RNG((hx ^ 0x9e3779b9) >>> 0));
        }
      } else {
      const trees = rng.chance(0.7) ? 1 + rng.int(3) : 0;
      for (let i = 0; i < trees; i++) {
        const x = fx0 + rng.int(16), z = fz0 + rng.int(16), y = g.surfaceY(x, z) + 1;
        if (y <= SEA + 1 || inVillage(x, z, 6)) continue;
        prismTree(w, x, y, z, rng);
      }
      }
    } else if (key0 === 'ember_canyons') {
      if (rng.chance(0.18)) { const x = fx0 + 4 + rng.int(8), z = fz0 + 4 + rng.int(8), y = g.surfaceY(x, z) + 1; if (!inVillage(x, z, 8)) basaltPillar(w, x, y, z, rng); }
    }
    // island decorations
    // vgen 21 (v0.56.5): the owner, on a sky island: "trees are not right fused, it doesn't look appealing together, even the
    // colours are not right matching, we need sakura". Three random spots a chunk planted a cherry ball and a broad oak a
    // few blocks apart — the crowns grew into each other, pink into olive. Now the island trees stand on a jittered grid
    // (one spot per 11 × 11 blocks, 9 blocks apart at the least), and each island has one kind: sakura, or (cold) spruce,
    // or green oaks — never pink and olive on one island
    if (g.vgen >= 21) { isleTrees(g, w, fx0, fz0, noCry); void chests; return; }
    for (let k = 0; k < 3; k++) {
      const x = fx0 + rng.int(16), z = fz0 + rng.int(16);
      const I = g.islandAt(x, z);
      if (!I || I.k < 0.35 || (I.isle && I.isle.designed)) continue; // the Sky Isles plant their own gardens
      const cl = g.climateAt(x, z);
      if (cl.ember > 0.45) continue;
      if (cl.prism > 0.45 && rng.chance(0.35)) { if (noCry) { if (GEN.trees3 && GEN.trees3(g)) sakura(w, x, I.top + 1, z, rng); else prismTree(w, x, I.top + 1, z, rng); } else spire(w, x, I.top + 1, z, rng, CRY[rng.int(5)], 0.6); }   // (vgen 9: a blossom tree)
      else if (rng.chance(0.75)) { if (rng.chance(0.3)) GEN.TREES.cherry(w, x, I.top + 1, z, rng); else if (cl.t < -0.3) GEN.TREES.spruce(w, x, I.top + 1, z, rng); else GEN.TREES.fancyOak ? GEN.TREES.fancyOak(w, x, I.top + 1, z, rng) : GEN.TREES.oak(w, x, I.top + 1, z, rng); }
    }
    void chests;
  }
  // giant faceted crystal spire (glows; true colored light)
  function spire(w, x, y, z, rng, color, scale) {
    const blockS = cryBlock(color);
    const h = Math.round((12 + rng.next() * 26) * scale);
    const r0 = (1.6 + rng.next() * 1.8) * Math.sqrt(scale);
    const la = rng.next() * Math.PI * 2, lean = rng.next() * 0.22;
    const ldx = Math.cos(la) * lean, ldz = Math.sin(la) * lean;
    const build = (bx, by, bz, hh, rr, ox, oz) => {
      for (let t = -2; t <= hh; t++) {
        const f = Math.max(0, t) / hh;
        const r = rr * Math.pow(1 - f, 0.85) + 0.45;
        const cx = bx + ox * t, cz = bz + oz * t;
        const ri = Math.ceil(r);
        for (let dx = -ri; dx <= ri; dx++) for (let dz = -ri; dz <= ri; dz++) {
          const px = Math.round(cx + dx), pz = Math.round(cz + dz);
          const ex = px - cx, ez = pz - cz;
          const d = Math.max(Math.abs(ex) * 0.87 + Math.abs(ez) * 0.5, Math.abs(ez)); // hexagonal cross-section
          if (d <= r) w.set(px, by + t, pz, blockS);
        }
        if (t === hh) w.place(Math.round(cx), by + t + 1, Math.round(cz), cryCluster(color, 4, true));
      }
    };
    build(x, y, z, h, r0, ldx, ldz);
    const subs = 2 + rng.int(3);
    for (let i = 0; i < subs; i++) {
      const a = rng.next() * Math.PI * 2, d = r0 + 1.5 + rng.next() * 2;
      const sx = Math.round(x + Math.cos(a) * d), sz = Math.round(z + Math.sin(a) * d);
      build(sx, y, sz, Math.round(h * (0.25 + rng.next() * 0.35)), r0 * 0.45, Math.cos(a) * 0.25, Math.sin(a) * 0.25);
    }
    // scattered shards around the base
    for (let i = 0; i < 10; i++) {
      const a = rng.next() * Math.PI * 2, d = r0 + 1 + rng.next() * 4;
      const sx = Math.round(x + Math.cos(a) * d), sz = Math.round(z + Math.sin(a) * d);
      for (let yy = y + 3; yy > y - 5; yy--) { const b = w.get(sx, yy - 1, sz); if (b > 0 && (R.T.flags[b] & F.OPAQUE)) { w.place(sx, yy, sz, cryCluster(color, 4, rng.chance(0.4))); break; } }
    }
  }
  // vgen 9: a rock pinnacle cluster where a crystal spire would stand — the spire's own draws for its height, girth, lean
  // and companions (the rest of the chunk's features keep theirs), shaped as nature's needles (GEN.pinnacle): duskrock
  // with thin aether-vein lines (glowing texels, no block light), a mossy blunt top with a bush, two to four smaller
  // needles round its foot, and rocks with moss and violet flowers where the shards lay
  function rockSpire(g, w, x, y, z, rng, scale) {
    const S = states();
    const h = Math.round((12 + rng.next() * 26) * scale);
    const r0 = (1.6 + rng.next() * 1.8) * Math.sqrt(scale);
    const la = rng.next() * Math.PI * 2, lean = rng.next() * 0.22;
    const mat = (px, py, pz) => Math.abs(g.nVein.n3(px, py * 1.3, pz)) < 0.045 ? S.duskAether : S.duskrock;
    const seed = M.hash2(x, z, g.seed + 0x9e11);
    const top = GEN.pinnacle(w, x, y, z, { h, r: r0 + 0.6, lean: [Math.cos(la) * lean * h * 0.3, Math.sin(la) * lean * h * 0.3], mat, top: S.mossB, seed });
    const tx = Math.round(x + Math.cos(la) * lean * h * 0.3), tz = Math.round(z + Math.sin(la) * lean * h * 0.3);
    w.place(tx, top + 1, tz, (seed & 1) ? S.fAzalea : S.azalea);
    const subs = 2 + rng.int(3);
    for (let i = 0; i < subs; i++) {
      const a = rng.next() * Math.PI * 2, d = r0 + 1.5 + rng.next() * 2;
      const sx = Math.round(x + Math.cos(a) * d), sz = Math.round(z + Math.sin(a) * d);
      const sh = Math.round(h * (0.25 + rng.next() * 0.35));
      GEN.pinnacle(w, sx, y, sz, { h: sh, r: Math.max(0.8, r0 * 0.45), lean: [Math.cos(a) * sh * 0.12, Math.sin(a) * sh * 0.12], mat, top: S.mossB, seed: seed + i + 1 });
    }
    // rocks and flowers round the foot, on the ground (the spire's shard draws)
    for (let i = 0; i < 10; i++) {
      const a = rng.next() * Math.PI * 2, d = r0 + 1 + rng.next() * 4;
      const sx = Math.round(x + Math.cos(a) * d), sz = Math.round(z + Math.sin(a) * d);
      for (let yy = y + 3; yy > y - 5; yy--) {
        const b = w.get(sx, yy - 1, sz);
        if (b > 0 && (R.T.flags[b] & F.OPAQUE)) { if (rng.chance(0.4)) { if (w.place(sx, yy, sz, S.duskrock)) w.place(sx, yy + 1, sz, S.mossC); } else w.place(sx, yy, sz, S.allium); break; }
      }
    }
  }
  function prismTree(w, x, y, z, rng) {
    const log = st('stripped_birch_log', { axis: 0 }), leaf = GEN.leafState(rng.chance(0.5) ? 'cherry_leaves' : 'azalea_leaves');
    const h = 5 + rng.int(4);
    for (let i = 0; i < h; i++) w.place(x, y + i, z, log, 1);
    GEN.blob(w, x, y + h, z, 3, 2, 3, leaf, rng, 0.6);
    GEN.blob(w, x + 1, y + h + 1, z - 1, 2, 2, 2, leaf, rng, 0.6);
    if (rng.chance(0.5)) w.place(x, y + h + 2, z, st('glow_lichen', { faces: 32 }));
  }
  // vgen 21: the island trees of one feature chunk (see realmFeatures) — a grid cell's spot is planted by the chunk holding it
  const ISLE_G = 11;
  function isleTrees(g, w, fx0, fz0, noCry) {
    for (let gj = Math.floor(fz0 / ISLE_G); gj <= Math.floor((fz0 + 15) / ISLE_G); gj++) for (let gi = Math.floor(fx0 / ISLE_G); gi <= Math.floor((fx0 + 15) / ISLE_G); gi++) {
      const hx = M.hash2(gi, gj, g.seed ^ 0x15e7) >>> 0;
      const x = gi * ISLE_G + 4 + (hx % 3), z = gj * ISLE_G + 4 + ((hx >>> 4) % 3);
      if (x < fx0 || x > fx0 + 15 || z < fz0 || z > fz0 + 15) continue;
      if (((hx >>> 8) & 1023) / 1024 > 0.62) continue;
      const I = g.islandAt(x, z);
      if (!I || I.k < 0.35 || (I.isle && I.isle.designed)) continue;
      const cl = g.climateAt(x, z);
      if (cl.ember > 0.45) continue;
      const rng = new VR.RNG((hx ^ 0x7f4a7c15) >>> 0), y = I.top + 1;
      const isle = I.isle || { seed: 0, x, z }, kh = (M.hash2(isle.seed | 0, Math.round(isle.x), g.seed ^ 0x5a1c) >>> 0) % 100;
      if (cl.prism > 0.45 && !noCry) { spire(w, x, y, z, rng, CRY[rng.int(5)], 0.6); continue; }
      if (cl.prism > 0.45 || (cl.t >= -0.3 && kh < 55)) sakura(w, x, y, z, rng);
      else if (cl.t < -0.3) GEN.TREES.spruce(w, x, y, z, rng);
      else if (GEN.TREES.fancyOak) GEN.TREES.fancyOak(w, x, y, z, rng); else GEN.TREES.oak(w, x, y, z, rng);
    }
  }
  // the sakura (vgen 20): a dark trunk that leans and forks into two limbs, a wide flat cloud of blossom over each,
  // a few blossom strands hanging below the cloud's rim, fallen petals on the ground under it
  function sakura(w, x, y, z, rng) {
    const log = st('cherry_log', { axis: 0 }), pink = GEN.leafState('cherry_leaves');
    const h = 4 + rng.int(2), lx = rng.chance(0.5) ? 1 : -1, lz = rng.chance(0.5) ? 1 : -1;
    for (let i = 0; i < h; i++) w.place(x, y + i, z, log, 1);
    // two limbs: one each way, out two and up two
    const tips = [[x + 2 * lx, z], [x, z + 2 * lz]];
    for (const [tx, tz] of tips) {
      const mx = (x + tx) >> 1, mz = (z + tz) >> 1;
      w.place(mx, y + h, mz, log, 1);
      w.place(tx, y + h + 1, tz, log, 1);
    }
    for (const [tx, tz] of tips) GEN.blob(w, tx, y + h + 2, tz, 3, 2, 3, pink, rng, 0.6);
    GEN.blob(w, x, y + h + 2, z, 2, 2, 2, pink, rng, 0.6);
    // hanging strands at the rim
    for (let k = 0; k < 5; k++) {
      const a = rng.next() * Math.PI * 2, sx = Math.round(x + lx * 0.5 + Math.cos(a) * 3), sz = Math.round(z + lz * 0.5 + Math.sin(a) * 3);
      const n = 1 + rng.int(2);
      for (let j = 1; j <= n; j++) if (!w.get(sx, y + h + 1 - j, sz)) w.place(sx, y + h + 1 - j, sz, pink);
    }
  }
  function basaltPillar(w, x, y, z, rng) {
    const S = states();
    const h = 4 + rng.int(12), r = 1 + rng.int(2);
    for (let t = -2; t < h; t++) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (dx * dx + dz * dz > r * r + 0.5) continue;
      w.set(x + dx, y + t, z + dz, t === h - 1 && rng.chance(0.5) ? S.magma : S.basalt);
    }
  }

  // ---------------- large structures ----------------
  const OUT_CELL = 384;
  function outpostSite(g, i, j) {
    const key = (i + 1048576) * 2097152 + (j + 1048576); // exact pairing (the old xor hash collided for mirrored cells)
    if (g._outCache && g._outCache.has(key)) return g._outCache.get(key);
    if (!g._outCache || g._outCache.size > 400) g._outCache = new Map();
    const rng = new VR.RNG(M.hash2(i, j, g.seed + 31337));
    let site = null;
    const keepOut = VR.Heart && VR.Heart.noRandom(g, i * OUT_CELL + OUT_CELL / 2, j * OUT_CELL + OUT_CELL / 2);
    if (!keepOut && rng.chance(0.85)) {
      const x = i * OUT_CELL + 80 + rng.int(OUT_CELL - 160), z = j * OUT_CELL + 80 + rng.int(OUT_CELL - 160);
      const cl = g.climateAt(x, z);
      const hs = [];
      for (const [dx, dz] of [[0, 0], [-10, -10], [10, -10], [-10, 10], [10, 10], [20, 0], [0, 12], [0, -12]]) hs.push(g.surfaceY(x + dx, z + dz));
      const mn = Math.min(...hs), mx = Math.max(...hs);
      const bk = B[g.biomeFor(cl, hs[0])];
      if (mn > SEA + 1 && mx - mn < 14 && hs[0] < 140 && !bk.ocean && !bk.river && cl.canyon < 0.2) {
        site = { x, z, y: Math.round(hs.reduce((a, b) => a + b, 0) / hs.length) + 2, dir: rng.int(4), rail: rng.chance(0.75), railLen: 120 + rng.int(160), seed: rng.int(1 << 30) };
      }
    }
    g._outCache.set(key, site);
    return site;
  }
  OG.nearestOutpost = function (x, z) {
    const ci = Math.floor(x / OUT_CELL), cj = Math.floor(z / OUT_CELL);
    let best = null, bd = 1e18;
    for (let r = 0; r <= 4; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const s = outpostSite(this, ci + di, cj + dj);
      if (!s) continue;
      const d = (s.x - x) ** 2 + (s.z - z) ** 2;
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  };
  // f-first (review v0.52 R53-09: the adventurer's first outpost was 774 m away): an Abenteuer world's start — a place
  // 200–300 m from the outpost nearest to (x, z), on dry, even ground, on the side of (x, z) where it can be, facing the
  // outpost. Read-only: it asks the climate and the surface, nothing generated changes (no vgen). → {pos, out, yaw, d} | null
  OG.outpostApproach = function (x, z) {
    const o = this.nearestOutpost(x, z); if (!o) return null;
    const base = Math.atan2(z - o.z, x - o.x);
    for (const D of [240, 220, 260, 200, 280]) for (const da of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.3, -1.3, 1.8, -1.8, 2.4, -2.4, Math.PI]) {
      const px = Math.round(o.x + Math.cos(base + da) * D), pz = Math.round(o.z + Math.sin(base + da) * D);
      const y = this.surfaceY(px, pz); if (!(y > SEA + 1 && y < 140)) continue;
      const b = B[this.biomeFor(this.climateAt(px, pz), y)]; if (!b || b.ocean || b.river) continue;
      let even = true;
      for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) if (Math.abs(this.surfaceY(px + dx, pz + dz) - y) > 2) { even = false; break; }
      if (!even) continue;
      const yaw = Math.atan2(-(o.x - px), -(o.z - pz));   // (forward is (−sin yaw, −cos yaw): the outpost ahead)
      return { pos: [px + 0.5, y + 1, pz + 0.5], out: [o.x, o.y, o.z], yaw, d: Math.round(Math.hypot(o.x - px, o.z - pz)) };
    }
    return null;
  };
  function structures(g, w, cx, cz, out) {
    const x0 = cx * 16, z0 = cz * 16;
    const ci = Math.floor(x0 / OUT_CELL), cj = Math.floor(z0 / OUT_CELL);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const s = outpostSite(g, ci + di, cj + dj);
      if (!s) continue;
      // bounding check (outpost radius 28 + rail length)
      const reach = 30 + (s.rail ? s.railLen : 0);
      if (x0 + 16 < s.x - reach || x0 > s.x + reach || z0 + 16 < s.z - reach || z0 > s.z + reach) continue;
      buildOutpost(g, w, s, out);
    }
    // meteor craters
    const CR = 256;
    const mi = Math.floor(x0 / CR), mj = Math.floor(z0 / CR);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const rng = new VR.RNG(M.hash2(mi + di, mj + dj, g.seed + 555));
      if (!rng.chance(0.28)) continue;
      const x = (mi + di) * CR + 30 + rng.int(CR - 60), z = (mj + dj) * CR + 30 + rng.int(CR - 60);
      if (VR.Heart && VR.Heart.noRandom(g, x, z)) continue;
      const r = 5 + rng.int(6);
      if (x0 + 16 < x - r - 3 || x0 > x + r + 3 || z0 + 16 < z - r - 3 || z0 > z + r + 3) continue;
      crater(g, w, x, z, r, rng, out);
    }
  }
  function crater(g, w, x, z, r, rng, out) {
    const S = states();
    const y = g.surfaceY(x, z);
    if (y <= SEA) return;
    const cc = CRY[rng.int(5)], noCry = GEN.noCry(g);
    for (let dx = -r - 2; dx <= r + 2; dx++) for (let dz = -r - 2; dz <= r + 2; dz++) {
      const d = Math.hypot(dx, dz);
      const px = x + dx, pz = z + dz;
      if (!w.ok(px, 10, pz)) continue;
      if (d <= r) {
        const depth = Math.round((1 - (d / r) * (d / r)) * r * 0.55);
        const sy = g.surfaceY(px, pz);
        for (let yy = sy + 3; yy > y - depth; yy--) w.set(px, yy, pz, 0);
        const fy = y - depth;
        w.set(px, fy, pz, (M.hash2(px, pz, 7) & 3) === 0 ? S.aetherStone : S.duskrock);
        if (noCry) {
          // vgen 9: a dark meteorite in the middle (a rounded lump of basalt round a magma core whose glow shows at its
          // sides) and glowing magma spots in the crater floor where the small clusters were
          if (d < 1.6) { const edge = Math.abs(dx) + Math.abs(dz); w.set(px, fy + 1, pz, edge === 1 ? S.magma : S.basaltY); if (edge <= 1) w.set(px, fy + 2, pz, edge === 0 ? S.smoothBasalt : S.basaltY); if (edge === 0) w.set(px, fy + 3, pz, S.smoothBasalt); }
          else if ((M.hash2(px, pz, 9) & 7) === 0) w.set(px, fy, pz, S.magma);
        } else if (d < 1.6) { for (let k = 0; k < 3; k++) w.set(px, fy + 1 + k, pz, cryBlock(cc)); w.set(px, fy + 4, pz, cryCluster(cc, 4, true)); }
        else if ((M.hash2(px, pz, 9) & 7) === 0) w.set(px, fy + 1, pz, cryCluster(cc, 4, false));
      } else if (d <= r + 2) {
        const sy = g.surfaceY(px, pz);
        w.set(px, sy + 1, pz, (M.hash2(px, pz, 5) & 1) ? S.duskrock : S.gravel);
      }
    }
    void out;
  }

  // Outpost: landing pad with docked shuttle, control tower, turrets, maglev rail
  function buildOutpost(g, w, s, out) {
    const S = states();
    const rng = new VR.RNG(s.seed);
    const y = s.y;
    // orientation: rotate local (u,v) → world by dir (0: +z forward)
    const rot = (u, v) => { switch (s.dir) { case 0: return [u, v]; case 1: return [-v, u]; case 2: return [-u, -v]; default: return [v, -u]; } };
    const P = (u, yy, v, st2) => { const [dx, dz] = rot(u, v); w.set(s.x + dx, yy, s.z + dz, st2); };
    const facingRot = (f) => (f + s.dir) % 4;
    const ground = (u, v) => { const [dx, dz] = rot(u, v); return g.surfaceY(s.x + dx, s.z + dz); };
    // --- foundation & pad (13x13), centered at (0,0) ---
    for (let u = -7; u <= 7; u++) for (let v = -7; v <= 7; v++) {
      const edge = Math.abs(u) === 7 || Math.abs(v) === 7;
      const gy = ground(u, v);
      for (let yy = gy + 1; yy < y; yy++) P(u, yy, v, (Math.abs(u) === 7 && Math.abs(v) === 7) || (edge && (u + v) % 4 === 0) ? S.hullDark : (yy < y - 1 ? S.hullGray : S.hullDark));
      P(u, y, v, edge ? S.hazard : S.pad);
      for (let yy = y + 1; yy < y + 12; yy++) P(u, yy, v, 0);
    }
    for (const [u, v] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) { P(u, y + 1, v, S.hullDark); P(u, y + 2, v, S.hullDark); P(u, y + 3, v, S.turret); }
    P(-6, y + 1, 6, S.beacon);
    // edge lights
    for (let k = -6; k <= 6; k += 3) { P(k, y, -8, S.neonCyan); P(k, y, 8, S.neonCyan); P(-8, y, k, S.neonCyan); P(8, y, k, S.neonCyan); }
    // --- a docked mini-voxel starship on the pad (a vehicle spawned by the game) ---
    for (let u = -9; u <= 9; u++) for (let v = -12; v <= 12; v++) for (let yy = 1; yy <= 11; yy++) if (Math.abs(u) > 7 || Math.abs(v) > 7) P(u, y + yy, v, 0);
    if (!out.spawns) out.spawns = [];
    if (w.ok(s.x, 10, s.z)) out.spawns.push(['starship', (s.seed ^ 0x5eed5) >>> 0, s.x, y + 1, s.z, s.dir]);
    void facingRot; void outpostShip;
    // --- control tower at u = 11..19 ---
    const tx0 = 10, tx1 = 19, tv0 = -5, tv1 = 5, floors = 3, fh = 4;
    for (let u = tx0; u <= tx1; u++) for (let v = tv0; v <= tv1; v++) {
      const gy = ground(u, v);
      for (let yy = gy + 1; yy < y; yy++) P(u, yy, v, S.hullDark);
      for (let f = 0; f <= floors; f++) {
        const fy = y + f * fh;
        const wall = u === tx0 || u === tx1 || v === tv0 || v === tv1;
        // floor / roof
        P(u, fy, v, f === floors ? S.hullDark : (wall ? S.hullDark : S.hullGray));
        if (f === floors) continue;
        for (let yy = fy + 1; yy < fy + fh; yy++) {
          if (wall) {
            const corner = (u === tx0 || u === tx1) && (v === tv0 || v === tv1);
            const window = !corner && (yy === fy + 2) && ((u + v) & 1) === 0;
            const door = f === 0 && u === tx0 && Math.abs(v) <= 1 && yy <= fy + 2;
            P(u, yy, v, door ? 0 : window ? S.viewport : corner ? S.hullDark : (yy === fy + 3 ? S.stripeB : S.hull));
          } else P(u, yy, v, 0);
        }
        if (!(u === tx0 || u === tx1 || v === tv0 || v === tv1)) { if (((u + v) & 3) === 0) P(u, fy + fh - 1, v, S.lightPanel); }
      }
    }
    // interior: consoles, crates, stairs (ladder shaft)
    for (let f = 0; f < floors; f++) {
      const fy = y + f * fh;
      P(tx1 - 1, fy + 1, 0, st('console', { facing: facingRot(1) }));
      P(tx1 - 1, fy + 1, -2, S.panel); P(tx1 - 1, fy + 2, -2, S.panelA);
      if (f === 0) { P(tx1 - 1, fy + 1, 3, st('cargo_crate', { facing: facingRot(3) })); const [dx, dz] = rot(tx1 - 1, 3); out.chests.push([s.x + dx, fy + 1, s.z + dz, 'outpost']); }
      if (f === 1) { P(tx0 + 2, fy + 1, -3, st('cargo_crate', { facing: facingRot(1) })); const [dx, dz] = rot(tx0 + 2, -3); out.chests.push([s.x + dx, fy + 1, s.z + dz, 'outpost_rare']); P(tx0 + 3, fy + 1, 3, S.reactor); }
      // ladder shaft at (tx0+1, tv1-1)
      for (let yy = fy + 1; yy <= fy + fh; yy++) { P(tx0 + 1, yy, tv1 - 1, st('ladder', { facing: facingRot(0) })); }
      P(tx0 + 1, fy + fh, tv1 - 1, st('ladder', { facing: facingRot(0) }));
    }
    // roof gear
    const ry = y + floors * fh;
    P(tx0 + 2, ry + 1, tv0 + 2, S.antenna); P(tx1 - 2, ry + 1, tv1 - 2, st('satellite_dish', { facing: facingRot(2) }));
    P(tx1 - 2, ry + 1, tv0 + 2, S.turret); P(tx0 + 4, ry + 1, 0, S.neonMag);
    for (let u = tx0; u <= tx1; u++) { P(u, ry + 1, tv0, S.darkSlab); P(u, ry + 1, tv1, S.darkSlab); }
    // walkway from pad to tower
    for (let u = 8; u < tx0; u++) for (let v = -1; v <= 1; v++) { const gy = ground(u, v); for (let yy = gy + 1; yy < y; yy++) P(u, yy, v, S.hullGray); P(u, y, v, v === 0 ? S.grate : S.hullDark); for (let yy = y + 1; yy < y + 4; yy++) P(u, yy, v, 0); }
    // --- elevated maglev rail heading -u ---
    if (s.rail) {
      const deckY = y + 5;
      for (let u = -9; u >= -9 - s.railLen; u--) {
        const [dx, dz] = rot(u, 0);
        if (!w.ok(s.x + dx, 10, s.z + dz) && !w.ok(s.x + rot(u, 1)[0], 10, s.z + rot(u, 1)[1]) && !w.ok(s.x + rot(u, -1)[0], 10, s.z + rot(u, -1)[1])) continue;
        for (let v = -1; v <= 1; v++) P(u, deckY, v, v === 0 ? S.hullDark : S.darkSlabTop);
        P(u, deckY + 1, 0, (s.dir % 2 === 0) ? S.prailX : S.prail);
        if (u % 4 === 0) { P(u, deckY, -2, S.neonCyan); P(u, deckY, 2, S.neonCyan); }
        if (u % 12 === 0) {
          const gy = Math.min(ground(u, 0), deckY - 1);
          for (let yy = Math.max(2, gy - 2); yy < deckY; yy++) P(u, yy, 0, (yy % 6 === 0) ? S.stripeO : S.hullGray);
        }
        if (u === -9 - s.railLen) { for (let v = -3; v <= 3; v++) for (let uu = u - 5; uu <= u; uu++) P(uu, deckY, v, S.hullDark); P(u - 2, deckY + 1, 0, S.beacon); }
      }
    }
    // entity spawns (turret heads, parked hoverbike)
    if (!out.spawns) out.spawns = [];
    const [hx, hz] = rot(-12, 8);
    if (w.ok(s.x + hx, 10, s.z + hz)) out.spawns.push(['hoverbike', s.x + hx + 0.5, y + 1, s.z + hz + 0.5]);
  }
  // pick a procedural ship that fits the outpost pad without touching its pillars, lights or walkway
  const shipCache = new Map();
  function outpostShip(seed) {
    const SG = VR.ShipGen; if (!SG) return null;
    if (shipCache.has(seed)) return shipCache.get(seed);
    let found = null;
    for (let k = 0; k < 12 && !found; k++) {
      const bp = SG.design((seed + k * 1013) >>> 0, null, { allow: ['interceptor', 'gunship', 'racer', 'dropship', 'shuttle'] });
      const b = SG.bounds(bp);
      if (!bp.helm || b.x0 < -7 || b.x1 > 7 || b.z0 < -11 || b.z1 > 9) continue;
      let ok = true;
      for (let ly = 0; ly < bp.sy && ok; ly++) for (let lz = 0; lz < bp.sz && ok; lz++) for (let lx = 0; lx < bp.sx; lx++) {
        if (!bp.blocks[(ly * bp.sz + lz) * bp.sx + lx]) continue;
        const x = lx - bp.ox, z = lz - bp.oz;
        if ((Math.abs(x) >= 6 && Math.abs(z) >= 6) || (ly === 0 && (Math.abs(x) > 5 || Math.abs(z) > 6))) { ok = false; break; }
      }
      if (ok) found = bp;
    }
    if (shipCache.size > 32) shipCache.clear();
    shipCache.set(seed, found);
    return found;
  }
  // Shuttle blueprint (local coords: u across, yy up from pad+1, v along; nose at v=-9)
  function buildShuttle(P, facingRot, rng) {
    const S = states();
    const L = 9; // half length
    for (let v = -L; v <= L; v++) {
      // body cross-section: half width & height vary along length
      const t = (v + L) / (2 * L); // 0 nose .. 1 tail
      const hw = v < -5 ? 1.2 + (v + L) * 0.6 : v > 6 ? 3.2 - (v - 6) * 0.35 : 3.5;
      const hh = v < -5 ? Math.min(2.5, 1.5 + (v + L) * 0.4) : 2.6; // nose never reaches the pad (keeps the ship separable)
      const cyy = 2.8;
      for (let u = -5; u <= 5; u++) for (let yy = 0; yy <= 6; yy++) {
        const e = Math.pow(Math.abs(u) / (hw + 0.01), 2) + Math.pow(Math.abs(yy - cyy) / (hh + 0.01), 2);
        if (e > 1.12) continue;
        const shell = e > 0.52 || yy <= 1;
        if (!shell) { P(u, yy, v, 0); continue; }
        let s = S.hull;
        if (yy >= cyy + 0.8 && v <= -3 && v >= -8) s = S.viewport; // cockpit canopy
        else if (yy <= 1) s = S.hullDark;
        else if (Math.abs(u) >= Math.floor(hw) && (v % 3 === 0)) s = S.stripeO;
        else if (yy === Math.round(cyy) && Math.abs(u) >= Math.floor(hw)) s = S.stripeB;
        P(u, yy, v, s);
      }
      void t;
    }
    // interior floor & fittings
    for (let v = -6; v <= 7; v++) for (let u = -2; u <= 2; u++) P(u, 1, v, S.hullDark);
    P(0, 2, -6, st('helm', { facing: facingRot(0) }));
    P(0, 2, -5, st('pilot_seat', { facing: facingRot(0) }));
    P(-2, 2, -5, st('console', { facing: facingRot(1) })); P(2, 2, -5, st('console', { facing: facingRot(3) }));
    P(0, 4, -2, S.lightPanel); P(0, 4, 3, S.lightPanel);
    P(2, 2, 5, st('cargo_crate', { facing: facingRot(3) })); P(-2, 2, 5, S.reactor);
    P(-2, 2, 2, st('pilot_seat', { facing: facingRot(1) })); P(2, 2, 2, st('pilot_seat', { facing: facingRot(3) }));
    // side door opening (port side)
    for (let yy = 2; yy <= 3; yy++) for (let v = 0; v <= 1; v++) { P(-3, yy, v, 0); P(-4, yy, v, 0); }
    // wings
    // (wing tips stay >= 2 blocks away from pad turrets & the tower so the ship's flood-fill stays clean)
    for (let v = 0; v <= 5; v++) { const span = 3 + Math.floor(v * 0.5); for (let u = 4; u <= span + 3; u++) { P(u, 2, v, S.hullGray); P(-u, 2, v, S.hullGray); } P(span + 3, 2, v, S.neonCyan); P(-(span + 3), 2, v, S.neonCyan); }
    // tail fin
    for (let v = 5; v <= 9; v++) for (let yy = 6; yy <= 6 + (v - 5); yy++) P(0, yy, v, v === 9 ? S.neonMag : S.hull);
    // thrusters (facing aft)
    for (const u of [-2, 0, 2]) P(u, 3, L + 1, st('thruster', { facing: facingRot(2), lit: 1 }));
    // landing gear
    for (const [u, v] of [[-2, -4], [2, -4], [-2, 5], [2, 5]]) P(u, 0, v, S.hullDark);
    void rng;
  }
  VR.buildShuttle = buildShuttle;
})(VR);
