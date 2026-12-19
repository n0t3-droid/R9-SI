// ============================================================================
// 💡 Vorschlag-Modus (v0.57, docs/design/2026-11-28-vorschlag-modus.md): look at a spot, press B — a row of things
// built to fit that place; the chosen one stands at the crosshair as the Bauhand's ghost, a click builds it, Z takes
// it back, the wheel brings the next one, 1–8 pick, 9 the ring (★), R turns, B (or Esc) plays on. No menu, no loading,
// no commands.
//   survey(q)          the place, read from the blocks: the ground's heights round the spot, the largest flat square,
//                      the relief, the water (on it, beside it, the span across it the way you look), the surface,
//                      trees, what is built near and of what, under a roof or not → {ctx, tags, …}   (pure: node tests)
//   suggest(sv, page)  eight Ding ids that fit — Forge DNA sized to the place, catalogue villas where there is room,
//                      furniture indoors, street things in town — deterministic from the spot and the page; the pages
//                      never end and never repeat a type in a row                                       (pure)
//   open() · close() · step(d) · pick(i) · tick(g, p)   the mode in the game, on top of VR.Bauhand (hold, ghost,
//                      place, undo — fitting, levelling, saving and the undo are the Bauhand's)
// ============================================================================
(function (VR) {
  'use strict';
  const VS = VR.Vorschlag = { active: false, cards: [], sel: 0, page: 0, sv: null, at: null };
  const R = VR.R, F = VR.F;
  const tx = (k, v, de, en) => (VR.I18N && VR.I18N.tx ? VR.I18N.tx(k, v, de, en) : String(de).replace(/\{(\w+)\}/g, (m, x) => (v && v[x] !== undefined ? v[x] : m)));
  const hasDoc = typeof document !== 'undefined';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ---------------------------------------------------------------- the blocks' words (once per registry)
  let T = null;
  function tables() {
    if (T && T.n === R.types.length) return T;
    const n = R.types.length, kind = new Uint8Array(n), mat = new Uint8Array(n);
    // kind: 0 air/other · 1 natural ground · 2 water · 3 plant/leaves · 4 log · 5 built · 6 sand · 7 snow · 8 stone
    // mat (what it is built of): 1 brick · 2 wood · 3 stone · 4 sandstone · 5 concrete/glass/metal (modern)
    for (const t of R.types) {
      if (!t || !t.name) continue;
      const nm = t.name, s = t.defaultState, fl = s ? R.T.flags[s] : 0;
      let k = 0;
      if (fl & F.FLUID) k = 2;
      else if (/_leaves$|leaves|vine|sapling|flower|tulip|poppy|dandelion|fern|bush|grass_tall|tall_grass|short_grass|kelp|lily|reed|mushroom$|sugar_cane|bamboo/.test(nm) || (F.LEAVES && fl & F.LEAVES)) k = 3;
      else if (/_log$|_wood$|_stem$|_trunk$/.test(nm)) k = 4;
      else if (/^sand$|red_sand|^gravel$/.test(nm)) k = 6;
      else if (/snow|^ice$|packed_ice|powder/.test(nm)) k = 7;
      else if (/^stone$|andesite|granite|diorite|deepslate|tuff|calcite|cobblestone$|^basalt|blackstone$/.test(nm) && t.cat !== 'build') k = 8;
      else if (/^grass_block$|^dirt$|podzol|mycelium|^clay$|coarse_dirt|rooted_dirt|^mud$|moss_block|farmland|path/.test(nm) || t.cat === 'nature') k = 1;
      else if (fl & F.SOLID) k = 5;
      kind[t.id] = k;
      let m = 0;
      if (/brick/.test(nm)) m = 1; else if (/plank|_wood$|timber|log/.test(nm)) m = 2;
      else if (/sandstone/.test(nm)) m = 4; else if (/concrete|glass|metal|steel|iron|tech|quartz|panel/.test(nm)) m = 5;
      else if (/stone|cobble|slate|granite|andesite/.test(nm)) m = 3;
      mat[t.id] = m;
    }
    T = { n, kind, mat };
    return T;
  }
  const kindOf = (s) => (s ? tables().kind[R.T.type[s]] : 0);

  // ---------------------------------------------------------------- the survey
  // q: {get(x, y, z) → state, sky(x, y, z) → 0…15, loaded(x, z) → bool, top(x, z) → the column's highest solid, fluid or
  //     leaf block (the last three optional), hit: {x, y, z, face}, look: [dx, dz]}
  VS.R = 16; VS.STEP = 2;
  VS.survey = function (q) {
    const get = q.get, h = q.hit, Rr = VS.R, S = VS.STEP, N = (Rr / S) * 2 + 1;
    const lx = q.look ? q.look[0] : 0, lz = q.look ? q.look[1] : 1, ll = Math.hypot(lx, lz) || 1;
    // the spot: the block hit, and the cell in front of its face (where a thing would stand)
    const fx = h.x + (h.face === 0 ? 1 : h.face === 1 ? -1 : 0), fy = h.y + (h.face === 2 ? 1 : h.face === 3 ? -1 : 0), fz = h.z + (h.face === 4 ? 1 : h.face === 5 ? -1 : 0);
    const top0 = Math.min(511, h.y + 28), bot0 = Math.max(1, h.y - 28);
    // the ground of a column: the first natural ground, water, sand, snow, stone or built block from above (plants
    // and leaves are looked through, logs too — the trees are counted, not stood on)
    // (q.top: the column's highest solid, fluid or leaf block — the game's height map; the look starts a few above it,
    // for what lies on the ground without being solid: snow, a carpet, a cane)
    const topQ = q.top || null;
    const ground = (x, z) => {
      let y0 = top0;
      if (topQ) { const t = topQ(x, z) + 4; if (t < bot0) return null; if (t < y0) y0 = t; }
      for (let y = y0; y >= bot0; y--) { const s = get(x, y, z); if (!s) continue; const k = kindOf(s); if (k === 3 || k === 4 || k === 0) continue; return { y, s, k }; }
      return null;
    };
    const H = new Float32Array(N * N), K = new Uint8Array(N * N);
    let water = 0, sand = 0, snow = 0, stone = 0, grass = 0, built = 0, nG = 0, trees = 0;
    const mats = [0, 0, 0, 0, 0, 0];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = h.x - Rr + i * S, z = h.z - Rr + j * S, gr = ground(x, z), o = j * N + i;
      if (!gr) { H[o] = NaN; continue; }
      H[o] = gr.y; K[o] = gr.k; nG++;
      if (gr.k === 2) water++; else if (gr.k === 6) sand++; else if (gr.k === 7) snow++; else if (gr.k === 8) stone++; else if (gr.k === 1) grass++; else if (gr.k === 5) built++;
      // over the ground: trees, and what is built (every other cell up to 12 high)
      if ((i & 1) === 0 && (j & 1) === 0) {
        for (let y = gr.y + 1; y <= gr.y + 12; y += 2) {
          const s = get(x, y, z); if (!s) continue; const k = kindOf(s);
          if (k === 4 || k === 3) { if (k === 4) trees++; continue; }
          if (k === 5) { built++; const m = tables().mat[R.T.type[s]]; if (m) mats[m]++; }
        }
      }
      if (gr.k === 5) { const m = tables().mat[R.T.type[gr.s]]; if (m) mats[m]++; }
    }
    const c = (N * N) >> 1, hc = isNaN(H[c]) ? fy - 1 : H[c];
    // the largest flat square round the spot (in blocks): the ring grows while the heights stay within 2
    let flat = 1;
    for (let r = 1; r <= (N >> 1); r++) {
      let lo = Infinity, hi = -Infinity, ok = true;
      for (let j = -r; j <= r && ok; j++) for (let i = -r; i <= r; i++) { const o = ((N >> 1) + j) * N + (N >> 1) + i, v = H[o]; if (isNaN(v) || K[o] === 2) { ok = false; break; } if (v < lo) lo = v; if (v > hi) hi = v; }
      if (!ok || hi - lo > 2) break;
      flat = r * 2 * S + 1;
    }
    // the relief: the spot against its ring (the outer half of the patch)
    let ringSum = 0, ringN = 0, ringMax = -Infinity, gmax = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const di = i - (N >> 1), dj = j - (N >> 1), d2 = di * di + dj * dj, v = H[j * N + i]; if (isNaN(v)) continue;
      if (d2 >= ((N >> 1) * 0.55) ** 2) { ringSum += v; ringN++; if (v > ringMax) ringMax = v; }
      if (i > 0 && !isNaN(H[j * N + i - 1])) gmax = Math.max(gmax, Math.abs(v - H[j * N + i - 1]) / S);
      if (j > 0 && !isNaN(H[(j - 1) * N + i])) gmax = Math.max(gmax, Math.abs(v - H[(j - 1) * N + i]) / S);
    }
    const ringMean = ringN ? ringSum / ringN : hc, relief = hc - ringMean;
    // the water the way you look: from the spot forward, the first water and the span across it — to the far bank,
    // real ground that is loaded (q.loaded), at most 120 blocks; water to the horizon or past the loaded land: no span
    const onWater = kindOf(get(h.x, h.y, h.z)) === 2, loaded = q.loaded || null;
    const march = (dx, dz) => {
      let from = -1;
      for (let t = 0; t <= 124; t++) {
        const x = Math.round(fx + dx * t), z = Math.round(fz + dz * t);
        if (loaded && !loaded(x, z)) break;
        const gr = ground(x, z), isW = !!gr && gr.k === 2;
        if (from < 0) { if (isW) from = t; else if (t > 10) break; }
        else if (!isW) {
          if (!gr) break;
          const e = t + 4;   // (the landing, and the Bauhand's look one block past it)
          if (loaded && !loaded(Math.round(fx + dx * e), Math.round(fz + dz * e))) break;
          return { from, span: t - from };
        }
      }
      return { from, span: 0 };
    };
    const m1 = march(lx / ll, lz / ll), wFrom = m1.from, span = m1.span;
    // a bridge goes the way the Bauhand lays it, along the axis nearest the look: blocks from the spot to the far bank
    const axX = Math.abs(lx) >= Math.abs(lz), m2 = march(axX ? Math.sign(lx) || 1 : 0, axX ? 0 : Math.sign(lz) || 1);
    const bridge = m2.from >= 0 && m2.from <= 10 && m2.span >= 4 ? m2.from + m2.span : 0;
    // under a roof: little sky at the spot, and something solid above within 12
    let roof = false;
    for (let y = fy + 1; y <= fy + 12 && !roof; y++) { const s = get(fx, y, fz); if (s && kindOf(s) >= 5) roof = true; else if (s && kindOf(s) === 1) roof = true; }
    const sky = q.sky ? q.sky(fx, fy, fz) : 15;
    const indoor = roof && sky < 13;
    const share = (n) => (nG ? n / nG : 0);
    const tags = [];
    if (share(sand) > 0.3 && share(water) < 0.15) tags.push('desert'); else if (share(sand) > 0.15) tags.push('beach');
    if (share(snow) > 0.3) tags.push('snow');
    if (trees > 10) tags.push('forest');
    if (share(stone) > 0.35) tags.push('rocky');
    const mtot = mats.reduce((a, b) => a + b, 0);
    let style = '';
    if (mtot > 6) { let bm = 1; for (let m = 2; m <= 5; m++) if (mats[m] > mats[bm]) bm = m; style = ['', 'backstein', 'holz', 'stein', 'sandstein', 'modern'][bm]; }
    if (style === 'modern') tags.push('modern'); else if (style) tags.push('old');
    // the context
    let ctx = 'open';
    if (indoor) ctx = 'indoor';
    else if (onWater && span === 0) ctx = 'water';
    else if (wFrom >= 0 && wFrom <= 8 && span >= 4) ctx = 'shore';
    else if (onWater) ctx = 'water';
    else if (relief >= 5 && hc >= ringMax - 2) ctx = 'hill';
    else if (share(built) > 0.12 || mtot > 24) ctx = 'town';
    else if (flat < 7 && gmax >= 1) ctx = 'slope';
    return { ctx, tags, style, flat, relief: +relief.toFixed(1), slope: +gmax.toFixed(2), span, wFrom, bridge, water: +share(water).toFixed(2), built: +share(built).toFixed(2), trees, at: [fx, fy, fz], hc };
  };

  // ---------------------------------------------------------------- the suggestions
  const rng = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hashS = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const pickOf = (rnd, a) => a[Math.floor(rnd() * a.length) % a.length];
  const ri = (rnd, a, b) => a + Math.floor(rnd() * (b - a + 1));
  // the styles a place asks for, per Forge type (the first fits best; the type's own list decides what exists)
  function styles(sv, type) {
    const t = sv.tags, st = sv.style;
    const want = [];
    if (t.indexOf('desert') >= 0) want.push('sandstein');
    if (t.indexOf('snow') >= 0 || t.indexOf('forest') >= 0) want.push('holz', 'stein');
    if (t.indexOf('beach') >= 0) want.push('holz', 'weiss');
    if (st === 'modern') want.push('glas', 'beton', 'weiss', 'anthrazit', 'stahl', 'tech');
    else if (st === 'backstein') want.push('backstein', 'stein');
    else if (st === 'holz') want.push('holz', 'landhaus');
    else if (st === 'stein') want.push('stein', 'backstein');
    if (sv.ctx === 'hill' || t.indexOf('rocky') >= 0) want.push('stein', 'fels');
    want.push('holz', 'stein', 'backstein', 'weiss', 'landhaus', 'stadt', 'japan', 'stahl', 'beton', 'glas');
    const own = VR.Forge && VR.Forge.type(type) ? VR.Forge.type(type).styles.map(s => s.id) : [];
    const out = []; for (const w of want) if (own.indexOf(w) >= 0 && out.indexOf(w) < 0) out.push(w);
    for (const o of own) if (out.indexOf(o) < 0) out.push(o);
    return out;
  }
  // (the Forge's own canonical DNA: the same thing is the same id, the cache and the pictures find it again)
  const dna = (type, P, style, seed) => {
    for (const k in P) P[k] = Math.round(P[k]);
    const d = VR.Forge && VR.Forge.dna ? VR.Forge.dna(type, P, seed >>> 0, style) : null;
    return 'f:' + (d || (type + ':' + Object.keys(P).map(k => k + P[k]).join(',') + (style ? ',' + style : '') + '#' + (seed >>> 0).toString(16)));
  };
  // the generators: (sv, rnd) → a Ding id (or null when it does not fit here)
  const FIT = 4;   // (a levelled lot may be a little wider than the flat ground)
  const G = {
    house: (sv, rnd) => { if (sv.flat + FIT < 9) return null; const m = clamp(sv.flat + FIT, 9, 21); return dna('house', { f: ri(rnd, 1, sv.ctx === 'town' ? 3 : 2), w: ri(rnd, 9, m), d: ri(rnd, 10, clamp(m, 10, 17)), r: ri(rnd, 0, 1), g: ri(rnd, 0, 2), c: ri(rnd, 0, 1), b: ri(rnd, 0, 1), p: rnd() < 0.25 ? 1 : 0 }, pickOf(rnd, styles(sv, 'house').slice(0, 3)), ri(rnd, 1, 0xffff)); },
    tower: (sv, rnd) => { const m = clamp(sv.flat + FIT, 12, 40); if (sv.flat + FIT < 12) return null; return dna('tower', { f: ri(rnd, sv.ctx === 'town' ? 8 : 5, sv.ctx === 'town' ? 40 : 18), w: ri(rnd, 12, m), d: ri(rnd, 12, m), p: ri(rnd, 0, 3), s: ri(rnd, 0, 3), c: ri(rnd, 0, 3), u: ri(rnd, 0, 1) }, pickOf(rnd, styles(sv, 'tower').slice(0, 3)), ri(rnd, 1, 0xffff)); },
    bridge: (sv, rnd) => { if (!(sv.bridge >= 4)) return null; return dna('bridge', { l: clamp(sv.bridge + 3, 10, 120), w: ri(rnd, 3, 7), k: ri(rnd, 0, 2), r: ri(rnd, 0, 1), m: 1 }, pickOf(rnd, styles(sv, 'bridge').slice(0, 3)), ri(rnd, 1, 0xffff)); },
    wall: (sv, rnd) => dna('wall', { l: clamp(Math.round(sv.flat * 1.5) + ri(rnd, 0, 12), 8, 60), h: ri(rnd, 1, 4), k: ri(rnd, 0, 2), g: 1 }, pickOf(rnd, styles(sv, 'wall').slice(0, 3)), ri(rnd, 1, 0xffff)),
    lookout: (sv, rnd) => dna('lookout', { h: ri(rnd, sv.ctx === 'hill' ? 12 : 16, 36), k: ri(rnd, 0, 1), p: ri(rnd, 3, 7), r: ri(rnd, 0, 1) }, pickOf(rnd, styles(sv, 'lookout').slice(0, 3)), ri(rnd, 1, 0xffff)),
    hall: (sv, rnd) => { if (sv.flat + FIT < 16) return null; return dna('hall', { l: ri(rnd, 20, clamp(sv.flat + 10, 20, 60)), w: ri(rnd, 12, clamp(sv.flat + FIT, 12, 30)), h: ri(rnd, 6, 10), c: ri(rnd, 0, 1), m: rnd() < 0.6 ? 1 : 0 }, pickOf(rnd, styles(sv, 'hall').slice(0, 3)), ri(rnd, 1, 0xffff)); },
    castle: (sv, rnd) => { if (sv.flat + 8 < 24) return null; const m = clamp(sv.flat + 8, 24, 64); return dna('castle', { w: ri(rnd, 24, m), d: ri(rnd, 24, m), h: ri(rnd, 6, 12), t: 1, k: rnd() < 0.7 ? 1 : 0 }, pickOf(rnd, styles(sv, 'castle').slice(0, 3)), ri(rnd, 1, 0xffff)); },
    stadium: (sv, rnd) => { if (sv.flat + 20 < 50) return null; return dna('stadium', { l: ri(rnd, 50, clamp(sv.flat + 20, 50, 110)), w: ri(rnd, 40, clamp(sv.flat + 10, 40, 80)), t: ri(rnd, 4, 12), r: ri(rnd, 0, 1), k: ri(rnd, 0, 1) }, pickOf(rnd, styles(sv, 'stadium').slice(0, 2)), ri(rnd, 1, 0xffff)); },
    park: (sv, rnd) => { if (sv.flat + 8 < 16) return null; const m = clamp(sv.flat + 8, 16, 64); return dna('park', { w: ri(rnd, 16, m), d: ri(rnd, 16, m), t: ri(rnd, 1, 3), p: rnd() < 0.6 ? 1 : 0, f: rnd() < 0.6 ? 1 : 0 }, pickOf(rnd, styles(sv, 'park').slice(0, 3)), ri(rnd, 1, 0xffff)); },
    shuttle: (sv, rnd) => { if (sv.flat + FIT < 20) return null; return dna('shuttle', { a: ri(rnd, 0, 7), p: 1, h: ri(rnd, 0, 1), s: 1, g: 1, m: 1 }, pickOf(rnd, styles(sv, 'shuttle')), ri(rnd, 1, 0xffff)); },
    villa: (sv, rnd) => { const P = VR.VillageGen && VR.VillageGen.plan2, C = P && P.CATALOGUE; if (!C) return null; const fit = C.map((c, i) => [c, i]).filter(([c]) => Math.max(c.lot[0], c.lot[1]) <= sv.flat + 14); if (!fit.length) return null; return 'h:' + pickOf(rnd, fit)[1]; },
    garden: (sv, rnd) => 'm:' + pickOf(rnd, have(['vm_garden_fountain_stone', 'vm_garden_lounger_teak', 'vm_garden_parasol_sand', 'vm_garden_parasol_terracotta', 'vm_planter', 'vm_lounger', 'vm_parasol'])),
    shoreside: (sv, rnd) => 'm:' + pickOf(rnd, have(['vm_garden_parasol_sand', 'vm_garden_lounger_teak', 'vm_town_lamp', 'vm_parasol', 'vm_lounger'])),
    street: (sv, rnd) => 'm:' + pickOf(rnd, have(['vm_town_lamp', 'vm_bench', 'vm_garden_fountain_stone', 'vm_planter', 'vm_shop_kiosk_touch', 'vm_town_sign_bread', 'vm_town_sign_cup', 'vm_town_sign_flower', 'vm_wall_lantern'])),
    furniture: (sv, rnd) => 'm:' + pickOf(rnd, have(['vm_sofa_sage', 'vm_sofa_navy', 'vm_sofa_cream', 'vm_armchair_charcoal', 'vm_armchair_taupe', 'vm_coffee_table', 'vm_coffee_table_glass', 'vm_dining_table_oak', 'vm_dining_chair_oak', 'vm_desk', 'vm_office_chair', 'vm_tv', 'vm_bookshelf', 'vm_wardrobe_walnut', 'vm_floor_lamp', 'vm_arc_lamp', 'vm_planter', 'vm_kitchen_oak_cabinet', 'vm_deco_aquarium_cabinet', 'vm_side_table'])),
  };
  const HAVE = new Map();
  function have(list) {
    const k = list.join(); let h = HAVE.get(k);
    if (!h) { h = list.filter(n => VR.VM && VR.VM.MODELS && VR.VM.MODELS[n]); if (!h.length) h = list.slice(0, 1); HAVE.set(k, h); }
    return h;
  }
  // what each place asks for, with weights (a type drawn more often comes up more often across the pages)
  VS.MENU = {
    indoor: { furniture: 10 },
    water: { bridge: 4, lookout: 2, park: 1 },
    shore: { bridge: 5, lookout: 3, house: 3, park: 2, hall: 1, shoreside: 2 },
    hill: { castle: 4, lookout: 4, house: 3, tower: 1, hall: 1, wall: 1 },
    town: { house: 5, street: 3, park: 2, hall: 2, tower: 2, villa: 1, lookout: 1 },
    slope: { house: 3, wall: 3, lookout: 3, park: 1, tower: 1 },
    open: { house: 5, villa: 3, park: 2, hall: 2, lookout: 2, castle: 1, wall: 1, stadium: 1, shuttle: 1, garden: 1 },
  };
  VS.N = 8;
  // → [{id, type}] — page 0 starts with the best fit of each type, later pages vary sizes, styles and seeds
  VS.suggest = function (sv, page, n) {
    n = n || VS.N; page = page | 0;
    const menu = VS.MENU[sv.ctx] || VS.MENU.open, types = Object.keys(menu);
    const rnd = rng(hashS([sv.ctx, sv.at[0] >> 3, sv.at[2] >> 3, page].join(':')));
    // the order: every type once (heaviest first, the rest by weight and chance), then weighted draws; never the same
    // type twice in a row, at most twice per page
    // (only the types that fit here count: on a narrow shore a bridge and a lookout may fill the row between them)
    const ok = types.filter((t) => G[t] && G[t](sv, rng(hashS(t + ':probe:' + page))));
    const order = ok.slice().sort((a, b) => (menu[b] + rnd() * 2) - (menu[a] + rnd() * 2));
    const cap = Math.max(2, Math.ceil(n / Math.max(1, ok.length)));
    const tot = ok.reduce((s, t) => s + menu[t], 0), out = [], seen = new Set(), count = {};
    let guard = 0, last = '';
    if (!ok.length) return out;
    const draw = () => { let r = rnd() * tot; for (const t of ok) { r -= menu[t]; if (r <= 0) return t; } return ok[ok.length - 1]; };
    while (out.length < n && guard++ < n * 40) {
      const t = out.length < order.length && guard <= order.length ? order[out.length] : draw();
      if (ok.length > 1 && t === last) continue;
      if ((count[t] || 0) >= cap) continue;
      const id = G[t] ? G[t](sv, rnd) : null;
      if (!id || seen.has(id)) continue;
      seen.add(id); out.push({ id, type: t }); count[t] = (count[t] || 0) + 1; last = t;
    }
    return out;
  };
  // the words of a place (the row's title)
  VS.ctxLabel = (ctx) => ({
    indoor: tx('vs.ctx.indoor', null, '🛋 Drinnen', '🛋 Indoors'), water: tx('vs.ctx.water', null, '💧 Auf dem Wasser', '💧 On the water'),
    shore: tx('vs.ctx.shore', null, '🌊 Am Wasser', '🌊 By the water'), hill: tx('vs.ctx.hill', null, '⛰ Auf dem Hügel', '⛰ On the hill'),
    town: tx('vs.ctx.town', null, '🏘 Im Ort', '🏘 In town'), slope: tx('vs.ctx.slope', null, '⛰ Am Hang', '⛰ On the slope'),
    open: tx('vs.ctx.open', null, '🌿 Freies Land', '🌿 Open land'),
  })[ctx] || '';

  // ---------------------------------------------------------------- the mode in the game
  const game = () => VR.game;
  const BH = () => VR.Bauhand;
  VS.can = function () {
    const g = game(); return !!(g && g.state === 'play' && g.player && g.player.creative && g.meta && !g.meta.guest && BH());
  };
  function lookAt(g) {
    const p = g.player, w = g.world, e = p.eyePos(), dir = p.lookDir();
    const hit = VR.PHYS.raycast((x, y, z) => w.getBlock(x, y, z), e[0], e[1], e[2], dir[0], dir[1], dir[2], 120);
    if (!hit) return null;
    return { hit, look: [dir[0], dir[2]] };
  }
  function surveyHere(g) {
    const la = lookAt(g); if (!la) return null;
    const w = g.world, t0 = performance.now();
    const col = (x, z) => { const c = w.col(x >> 4, z >> 4); return c && c.ready ? c : null; };
    const sv = VS.survey({
      get: (x, y, z) => w.getBlock(x, y, z), sky: w.getLight ? (x, y, z) => w.getLight(x, y, z) >>> 12 : null,
      loaded: (x, z) => !!col(x, z),
      top: (x, z) => { const c = col(x, z); return c && c.height ? c.height[((z & 15) << 4) | (x & 15)] : 511; },   // (a column not there yet: looked at from the top, as before)
      hit: la.hit, look: la.look,
    });
    sv.ms = performance.now() - t0;
    return sv;
  }
  VS.open = function () {
    const g = game(); if (!VS.can()) return false;
    const sv = surveyHere(g); if (!sv) return false;
    VS.sv = sv; VS.page = 0; VS.cards = VS.suggest(sv, 0); VS.sel = 0;
    if (!VS.cards.length) return false;
    VS.active = true;
    ensureDom(); render();
    hold();
    const el = $('#vorschlag'); if (el) { el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }
    bodyClass();
    return true;
  };
  VS.close = function (quiet) {
    if (!VS.active) return false;
    VS.active = false;
    const el = $('#vorschlag'); if (el) el.classList.remove('on');
    const B = BH(); if (B && B.state === 'holding') B.putAway(quiet);
    bodyClass();
    return true;
  };
  function hold() {
    const B = BH(), c = VS.cards[VS.sel]; if (!B || !c) return;
    B.hold(c.id, { from: 'vorschlag', name: cardName(c) });
    render();
  }
  // the wheel: the next suggestion (past the last one the next page — they never end)
  VS.step = function (d) {
    if (!VS.active) return;
    let s = VS.sel + (d > 0 ? 1 : -1);
    if (s >= VS.cards.length) { VS.page++; VS.cards = VS.suggest(VS.sv, VS.page); s = 0; }
    else if (s < 0) { if (VS.page > 0) { VS.page--; VS.cards = VS.suggest(VS.sv, VS.page); s = VS.cards.length - 1; } else s = 0; }
    VS.sel = s; hold();
    const g = game(); if (g && g.audio) g.audio.play('click');
  };
  VS.pick = function (i) {
    if (!VS.active || !VS.cards[i]) return;
    VS.sel = i; hold();
  };
  // the place changes under the crosshair (looked far away, or at something else): the row fits the new place
  let tickT = 0;
  VS.tick = function (g) {
    if (!VS.active) return;
    const B = BH(); if (!B || B.state !== 'holding') { VS.close(true); return; }
    const now = performance.now(); if (now - tickT < 400) return; tickT = now;
    const la = lookAt(g); if (!la || !VS.sv) return;
    const a = VS.sv.at, dx = la.hit.x - a[0], dz = la.hit.z - a[2];
    if (dx * dx + dz * dz < 14 * 14) return;
    const sv = surveyHere(g); if (!sv) return;
    const changed = sv.ctx !== VS.sv.ctx;
    VS.sv = sv;
    if (changed) { VS.page = 0; VS.cards = VS.suggest(sv, 0); VS.sel = 0; hold(); }
    else { VS.cards = VS.refit(VS.cards, VS.sel, sv, VS.page); render(); }
  };
  // ★ Meine (the ninth card, key 9): the row goes, the ring with the favourites and ✨ opens
  VS.mine = function () {
    const B = BH(); VS.close(true);
    return !!(B && B.open());
  };
  // the same kind of place, another spot: the one in the hand stays where it is (you may be carrying it there), the
  // rest of the row fits the new spot (pure)
  VS.refit = function (cards, sel, sv, page) {
    const keep = cards[sel]; if (!keep) return VS.suggest(sv, page);
    const n = cards.length, pool = VS.suggest(sv, page, n).filter((c) => c.id !== keep.id), out = [];
    for (let i = 0; i < n && (pool.length || i === sel); i++) {
      if (i === sel) { out.push(keep); continue; }
      // (still never the same kind twice in a row, the one in the hand included)
      const left = out[i - 1], right = i + 1 === sel ? keep : null;
      let k = pool.findIndex((c) => (!left || c.type !== left.type) && (!right || c.type !== right.type));
      out.push(pool.splice(k < 0 ? 0 : k, 1)[0]);
    }
    return out;
  };
  function cardName(c) {
    const D = VR.Ding;
    if (c.id[0] === 'f' && VR.Forge) { const P = VR.Forge.parse(c.id.slice(2)), t = P && VR.Forge.type(P.type); if (t) { try { const ti = t.title ? t.title(P) : ''; if (ti) return VR.Forge.word ? VR.Forge.word(ti) : ti; } catch (e) { /* the type's name then */ } return VR.I18N && VR.I18N.lang === 'en' ? (t.en || t.name) : t.name; } }
    return D && D.name ? D.name(c.id) : c.id;
  }

  // ---------------------------------------------------------------- the row
  const $ = (s, r) => (hasDoc ? (r || document).querySelector(s) : null);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ICON = { house: '🏠', tower: '🏢', bridge: '🌉', wall: '🧱', lookout: '🗼', hall: '🏛', castle: '🏰', stadium: '🏟', park: '🌳', shuttle: '🚀', villa: '🏡', garden: '⛲', shoreside: '⛱', street: '🏮', furniture: '🛋' };
  function ensureDom() {
    if (!hasDoc || $('#vorschlag')) return;
    const root = $('#ui') || document.body;
    const box = el('div', 'vorschlag'); box.id = 'vorschlag'; box.setAttribute('aria-live', 'polite');
    box.innerHTML = '<div class="vs-head"><span class="vs-ctx"></span><span class="vs-page"></span></div><div class="vs-row"></div><div class="vs-hint"></div>';
    root.appendChild(box);
  }
  function render() {
    const box = $('#vorschlag'); if (!box || !VS.active) return;
    box.querySelector('.vs-ctx').textContent = VS.ctxLabel(VS.sv && VS.sv.ctx);
    box.querySelector('.vs-page').textContent = VS.page ? tx('vs.page', { n: VS.page + 1 }, 'Seite {n}', 'Page {n}') : '';
    const row = box.querySelector('.vs-row'), B = BH();
    const keyNow = VS.cards.map(c => c.id).join('|') + '@' + VS.page;
    if (row.dataset.k !== keyNow) {
      row.dataset.k = keyNow; row.innerHTML = '';
      VS.cards.forEach((c, i) => {
        const b = el('button', 'vs-card'); b.type = 'button'; b.dataset.i = i;
        const pic = B && B.picture ? B.picture(c.id, 64, ICON[c.type] || '✨') : el('span', 'bh-pic', ICON[c.type] || '✨');
        b.appendChild(pic);
        const nm = el('span', 'vs-name'); nm.textContent = cardName(c); b.appendChild(nm);
        const k = el('span', 'vs-key'); k.textContent = String(i + 1); b.appendChild(k);
        b.onmousedown = (e) => { e.preventDefault(); VS.pick(i); };
        row.appendChild(b);
      });
      const mine = el('button', 'vs-card vs-mine'); mine.type = 'button';
      mine.innerHTML = `<span class="bh-pic">★</span><span class="vs-name">${esc(tx('vs.mine', null, 'Meine', 'Mine'))}</span>`;
      const k9 = el('span', 'vs-key'); k9.textContent = '9'; mine.appendChild(k9);
      mine.onmousedown = (e) => { e.preventDefault(); VS.mine(); };
      row.appendChild(mine);
    }
    row.querySelectorAll('.vs-card').forEach((b) => b.classList.toggle('sel', +b.dataset.i === VS.sel && !b.classList.contains('vs-mine')));
    box.querySelector('.vs-hint').textContent = tx('vs.hint', null, 'Klick baut · Rad: nächster · 1–8 wählen · 9 Meine · R dreht · Z zurück · B weiterspielen', 'Click builds · wheel: next · 1–8 pick · 9 mine · R turns · Z undo · B play on');
  }
  VS.render = render;
  // the Bauhand's hand put away (Esc, a digit, the title, the Studio): the row goes with it
  (function hook() {
    const B = BH(); if (!B || B.__vs) return;
    B.__vs = true;
    const pa = B.putAway;
    B.putAway = function (quiet) { const r = pa.call(this, quiet); if (VS.active) { VS.active = false; const e = $('#vorschlag'); if (e) e.classList.remove('on'); } bodyClass(); return r; };
  })();
  function bodyClass() { if (hasDoc && document.body) document.body.classList.toggle('vs-on', !!VS.active); }
  VS.bodyClass = bodyClass;
})(typeof VR !== 'undefined' ? VR : (self.VR = self.VR || {}));
