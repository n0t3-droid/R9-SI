// ============================================================================
// Länder · the lands and their peoples (v0.71, vgen 25): the overworld is split into lands about 3 km across (a jittered
// grid, each place belongs to the nearest land's middle) — the Heartland round the world's middle is the Herzwelt's, every
// other land's people is chosen by the climate of its middle: the Ashani of the hot dry sun lands, the Lumea of the hot
// wet rain lands, the Hjeldar of the cold, the Kirapa of the mountains, the Ondari of the coasts; mild inland is the
// Herzwelt folk's. Their names are in their own sound (names.js PEOPLES).
//   sun        0…1, how much sunlight the land gets in the year (warm, dry and high → more): it sets the skin tones of the
//              people born there, as sunlight did for real peoples — a spread round the land's middle tone, and one in eight
//              a traveller's child from anywhere. Families pass their looks on (villagers.js).
// Nothing else follows from a land: a person's kind (outgoing, curious, kind…) is their own, the same spread in every land.
// Pure; the worker gives a village its land (worker_main.js villageplan), the generator names the village in its tongue.
// ============================================================================
(function (VR) {
  'use strict';
  const L = VR.Lands = {};
  L.CELL = 3000;      // a land's size (blocks between the middles)
  L.HEART = 2400;     // the Heartland's lands: their middle within this of the world's middle
  L.KINDS = ['herz', 'sonne', 'regen', 'frost', 'hoch', 'kuste'];
  L.TRAVEL = 0.125;   // the share of people whose family came from elsewhere
  const h01 = (a, b, c) => { let h = Math.imul((a | 0) ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul((b | 0) + 0x165667b1, 0x9e3779b1) ^ Math.imul((c | 0) + 0x7feb352d, 0x846ca68b); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; };
  const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  L.on = (g) => !!(g && VR.GEN && g.vgen >= (VR.GEN.LANDS_VGEN || 1e9) && g.singleBiome < 0 && !g.flat && g.computeClimate);
  // the climate without the rivers' network (cheap, the same for the whole land)
  const climate = (g, x, z) => (VR.Rivers && VR.Rivers.raw ? VR.Rivers.raw(g, x, z) : g.computeClimate(x, z));
  // a land by its grid cell: its middle, people, sunlight, seed (cached per generator)
  L.cell = function (g, I, J) {
    const C = g._lands || (g._lands = new Map()), key = I + ',' + J;
    let o = C.get(key); if (o) return o;
    const S = L.CELL, s = g.seed | 0;
    const x = (I + 0.5 + (h01(I, J, s ^ 0x11) - 0.5) * 0.8) * S, z = (J + 0.5 + (h01(I, J, s ^ 0x22) - 0.5) * 0.8) * S;
    let t = 0, hu = 0, mt = 0, co = 0, n = 0;
    for (const [dx, dz] of [[0, 0], [700, 0], [-700, 0], [0, 700], [0, -700]]) { const c = climate(g, x + dx, z + dz); t += c.t; hu += c.h; mt += c.mountain || 0; co += c.c; n++; }
    t /= n; hu /= n; mt /= n; co /= n;
    const heart = Math.hypot(x, z) < L.HEART;
    const kind = heart ? 'herz' : t < -0.3 ? 'frost' : mt > 0.45 ? 'hoch' : t > 0.3 && hu < 0.05 ? 'sonne' : t > 0.2 ? 'regen' : co < 0.02 ? 'kuste' : 'herz';
    const sun = cl(0.45 + 0.42 * t - 0.18 * hu + 0.1 * mt + (h01(I, J, s ^ 0x33) - 0.5) * 0.08);
    o = { I, J, x, z, kind, sun, seed: Math.floor(h01(I, J, s ^ 0x44) * 2147483647), id: I + '_' + J };
    if (C.size > 400) C.clear();
    C.set(key, o);
    return o;
  };
  // the land a place belongs to (the nearest middle of the 3 × 3 cells round it)
  L.at = function (g, x, z) {
    const S = L.CELL, I0 = Math.floor(x / S), J0 = Math.floor(z / S);
    let best = null, bd = Infinity;
    for (let J = J0 - 1; J <= J0 + 1; J++) for (let I = I0 - 1; I <= I0 + 1; I++) {
      const o = L.cell(g, I, J), d = (o.x - x) ** 2 + (o.z - z) ** 2;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  };
  // what a village's plan carries of its land (worker → main): {k, sun, id, name}
  L.info = function (g, x, z) { const o = L.at(g, x, z); return { k: o.kind, sun: +o.sun.toFixed(3), id: o.id, name: L.name(o) }; };
  L.name = (o) => {
    if (o.kind === 'herz' || !VR.Names) return '';
    // (no syllable twice in a row: Ewa·mau·mau → the next try)
    for (let k = 0; k < 8; k++) { const w = VR.Names.place(o.kind, o.seed + k * 7919, 3); if (!/(.{2,4})\1/i.test(w)) return w; }
    return VR.Names.place(o.kind, o.seed, 3);
  };
  // a village's name in its land's tongue (the Herzwelt's: VillageGen's German compounds)
  L.siteName = function (g, x, z, seed, fallback) {
    const o = L.at(g, x, z);
    return o.kind === 'herz' || !VR.Names ? fallback(seed) : VR.Names.place(o.kind, seed);
  };
  // a skin tone (an index into the 7 tones, light → dark) for a person born in a land of sunlight sun: a normal spread round
  // the land's middle tone, one in eight a traveller's child (any tone)
  L.skin = function (sun, seed, n) {
    n = n || 7;
    if (h01(seed, 1, 0x51) < L.TRAVEL) return Math.floor(h01(seed, 2, 0x52) * n) % n;
    const mu = 0.4 + 5.4 * cl(sun), u1 = Math.max(1e-6, h01(seed, 3, 0x53)), u2 = h01(seed, 4, 0x54);
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return Math.max(0, Math.min(n - 1, Math.round(mu + z * 0.9)));
  };
  // hair and eyes lean with the sun too (dark hair and eyes common where it is sunny; fair hair, blue and green eyes more
  // likely in the cold), never a rule: p(fair hair), p(light eyes)
  L.fairHair = (sun) => 0.08 + 0.45 * (1 - cl(sun)) * (1 - cl(sun));
  L.lightEyes = (sun) => 0.1 + 0.55 * (1 - cl(sun)) * (1 - cl(sun));
})(typeof VR !== 'undefined' ? VR : (self.VR = self.VR || {}));
