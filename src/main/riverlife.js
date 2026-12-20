// ============================================================================
// Flussleben · the river's spray (v0.66): where a river falls over a step (gen_rivers.js), the water below it churns — fine
// drops leap from the lower pool at the foot of the step and fall back. The places come from the columns' flow bytes (bit 3:
// fast water) and the heightmap: a fast column whose water lies at least a block under a neighbour's water is the foot of
// a step. Found once per chunk and kept; every quarter second each foot within 24 blocks of the eye throws a few drops (at
// most 48 feet at a time). Off with the living air (Lebendige Luft) and on Very Low.
// ============================================================================
(function (VR) {
  'use strict';
  const R = VR.R, F = VR.F;
  class RiverLife {
    constructor(g) { this.g = g; this.cache = new Map(); this.t = 0; this.on = true; this.n = 0; }
    setOn(on) { this.on = !!on; }
    // the feet of the steps in a column (chunk): [[x, y, z, dx, dz] …] — y the lower pool's top water block, (dx, dz) toward
    // the step
    feet(c) {
      let f = this.cache.get(c);
      if (f) return f;
      f = [];
      const w = this.g.world, x0 = c.cx * 16, z0 = c.cz * 16, T = R.T;
      const water = (x, z) => { const y = w.topAt(x, z); for (let k = 0; k < 3; k++) { const b = w.getBlock(x, y - k, z); if (b && (T.flags[b] & F.WATER)) return y - k; } return -1; };
      for (let i = 0; i < 256; i++) {
        const fl = c.flow[i];
        if ((fl & 0x88) !== 0x88) continue;
        const x = x0 + (i & 15), z = z0 + (i >> 4), y = water(x, z);
        if (y < 0) continue;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const yn = water(x + dx, z + dz), solid = w.getBlock(x + dx, y + 1, z + dz);
          // the step: higher water beside, or the step's rock with water above the pool beside it
          if (yn > y || (solid && (T.flags[solid] & F.SOLID) && water(x + 2 * dx, z + 2 * dz) > y)) { f.push([x + 0.5, y + 1, z + 0.5, dx, dz]); break; }
        }
        if (f.length > 40) break;
      }
      this.cache.set(c, f);
      if (this.cache.size > 400) this.cache.delete(this.cache.keys().next().value);
      return f;
    }
    update(dt, o) {
      if (!this.on || !o || !o.particles || !o.eye || o.underwater) return;
      this.t -= dt;
      if (this.t > 0) return;
      this.t = 0.25;
      const w = this.g.world, e = o.eye, P = o.particles, R2 = 24 * 24;
      let n = 0;
      const cx0 = Math.floor(e[0]) >> 4, cz0 = Math.floor(e[2]) >> 4;
      for (let dz = -2; dz <= 2 && n < 48; dz++) for (let dx = -2; dx <= 2 && n < 48; dx++) {
        const c = w.col(cx0 + dx, cz0 + dz);
        if (!c || !c.flow) continue;
        for (const p of this.feet(c)) {
          if ((p[0] - e[0]) ** 2 + (p[2] - e[2]) ** 2 > R2) continue;
          if (++n > 48) break;
          for (let k = 0; k < 3; k++) {
            const s = 0.6 + Math.random() * 1.2;
            P.spawn(p[0] + p[3] * 0.4 + (Math.random() - 0.5) * 0.9, p[1] - 0.05, p[2] + p[4] * 0.4 + (Math.random() - 0.5) * 0.9,
              -p[3] * s + (Math.random() - 0.5) * 0.8, 1.6 + Math.random() * 2.2, -p[4] * s + (Math.random() - 0.5) * 0.8,
              { life: 0.45 + Math.random() * 0.4, size: 0.035 + Math.random() * 0.045, grav: 11, col: [0.86, 0.93, 1], drag: 0.4 });
          }
        }
      }
      this.n = n;
    }
  }
  VR.RiverLife = RiverLife;
})(VR);
