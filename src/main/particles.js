// ============================================================================
// Particles: block debris, sparks, smoke, splashes, glows, fireflies, embers
// ============================================================================
(function (VR) {
  'use strict';
  const R = VR.R, F = VR.F;
  const CAP = 4096;
  class Particles {
    constructor(game) {
      this.game = game;
      this.n = 0;
      this.p = new Float64Array(CAP * 3); this.v = new Float32Array(CAP * 3);
      this.life = new Float32Array(CAP); this.max = new Float32Array(CAP);
      this.size = new Float32Array(CAP); this.grav = new Float32Array(CAP); this.drag = new Float32Array(CAP);
      this.layer = new Float32Array(CAP); this.uv = new Float32Array(CAP * 4); this.col = new Float32Array(CAP * 3);
      this.emis = new Float32Array(CAP); this.fade = new Uint8Array(CAP); this.collide = new Uint8Array(CAP); this.grow = new Float32Array(CAP);
      this.alpha = new Float32Array(CAP);   // a particle's own opacity (o.alpha, default 1): the falls' mist is a thin veil (vents.js)
      // t-motion: o.wind — how fast the particle takes up the world's wind (1/s: smoke bends downwind as it rises); o.turb —
      // a curl of sines stirs it (blocks/s²: the falls' mist billows). The world's wind velocity (wx, wz) and the clock
      // are set every frame (game.js: setWind); 0 keeps a particle as it was
      this.windK = new Float32Array(CAP); this.turb = new Float32Array(CAP);
      this.wx = 0; this.wz = 0; this.clock = 0;
      this.data = new Float32Array(CAP * 14);
      this.count = 0;
      this.budget = 1;
    }
    spawn(x, y, z, vx, vy, vz, o) {
      if (this.n >= CAP) return -1;
      if (this.budget < 1 && !o.force && Math.random() > this.budget) return -1;   // force: a spawn the budget does not thin (the living air has its own caps, airlife.js)
      const i = this.n++;
      this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z;
      this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
      this.life[i] = this.max[i] = o.life || 1;
      this.size[i] = o.size || 0.1; this.grav[i] = o.grav === undefined ? 12 : o.grav; this.drag[i] = o.drag || 0.5;
      this.layer[i] = o.layer === undefined ? -1 : o.layer;
      const uv = o.uv || [0, 0, 1, 1]; this.uv.set(uv, i * 4);
      const c = o.col || [1, 1, 1]; this.col[i * 3] = c[0]; this.col[i * 3 + 1] = c[1]; this.col[i * 3 + 2] = c[2];
      this.emis[i] = o.emis || 0; this.fade[i] = o.fade === false ? 0 : 1; this.collide[i] = o.collide === false ? 0 : 1; this.grow[i] = o.grow || 0;
      this.alpha[i] = o.alpha === undefined ? 1 : o.alpha;
      this.windK[i] = o.wind || 0; this.turb[i] = o.turb || 0;
      return i;
    }
    tintFor(state, layer) {
      // a block with its own colour (B1 „🎨 Aussehen"): its chips are that colour on average — the texture's grain stays
      const rc = R.T.rc ? R.T.rc[state] : 0;
      if (rc && VR.Looks) {
        const A = this.game && this.game.tex && this.game.tex.avgColor, c = VR.Looks.from565(rc), out = [1, 1, 1];
        for (let i = 0; i < 3; i++) { const want = Math.pow(((c >> (16 - 8 * i)) & 255) / 255, 2.2), have = A && layer >= 0 ? Math.pow(Math.max(0.03, A[layer * 4 + i]), 2.2) : 0.2; out[i] = Math.min(6, want / have); }
        return out;
      }
      const code = R.T.tint[state];
      if (!code) return [1, 1, 1];
      if (code === 1) return [0.21, 0.52, 0.1]; if (code === 2) return [0.13, 0.43, 0.03]; if (code === 3) return [0.05, 0.18, 0.77];
      return [0.33, 0.61, 0.22];
    }
    breakBlock(x, y, z, state) {
      const layer = R.T.tex[state * 6 + 4] & 0xfff;
      const tint = this.tintFor(state, layer);
      const n = 14 + Math.floor(Math.random() * 6);
      for (let k = 0; k < n; k++) {
        const px = x + 0.15 + Math.random() * 0.7, py = y + 0.15 + Math.random() * 0.7, pz = z + 0.15 + Math.random() * 0.7;
        const u = Math.random() * 0.75, v = Math.random() * 0.75;
        this.spawn(px, py, pz, (px - x - 0.5) * 3 + (Math.random() - 0.5), 2 + Math.random() * 3, (pz - z - 0.5) * 3 + (Math.random() - 0.5), { life: 0.6 + Math.random() * 0.6, size: 0.06 + Math.random() * 0.05, grav: 16, layer, uv: [u, v, u + 0.25, v + 0.25], col: tint, fade: false });
      }
    }
    hitBlock(t, state) {
      const layer = R.T.tex[state * 6 + t.face] & 0xfff;
      const tint = this.tintFor(state, layer);
      for (let k = 0; k < 3; k++) {
        const u = Math.random() * 0.8, v = Math.random() * 0.8;
        this.spawn(t.px + VR.DX[t.face] * 0.05, t.py + VR.DY[t.face] * 0.05, t.pz + VR.DZ[t.face] * 0.05, VR.DX[t.face] * 1.5 + (Math.random() - 0.5) * 2, 1.5 + Math.random() * 2, VR.DZ[t.face] * 1.5 + (Math.random() - 0.5) * 2, { life: 0.4 + Math.random() * 0.3, size: 0.04 + Math.random() * 0.03, grav: 16, layer, uv: [u, v, u + 0.2, v + 0.2], col: tint, fade: false });
      }
    }
    spark(x, y, z, col, n, speed, emis) {
      for (let k = 0; k < (n || 10); k++) {
        const a = Math.random() * 6.28, b = Math.random() * 3.14 - 1.57, s = (speed || 4) * (0.4 + Math.random() * 0.8);
        this.spawn(x, y, z, Math.cos(a) * Math.cos(b) * s, Math.sin(b) * s + 1, Math.sin(a) * Math.cos(b) * s, { life: 0.3 + Math.random() * 0.5, size: 0.05 + Math.random() * 0.05, grav: 6, col: col || [1, 0.7, 0.3], emis: emis === undefined ? 1 : emis, drag: 2 });
      }
    }
    smoke(x, y, z, n, dark) {
      for (let k = 0; k < (n || 4); k++) this.spawn(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, 0.6 + Math.random() * 0.5, (Math.random() - 0.5) * 0.3, { life: 2 + Math.random(), size: 0.18 + Math.random() * 0.12, grav: -0.2, col: dark ? [0.2, 0.2, 0.22] : [0.75, 0.75, 0.78], drag: 0.8, grow: 0.25, collide: false });
    }
    explosion(x, y, z, r) {
      for (let k = 0; k < 40 * r; k++) { const a = Math.random() * 6.28, b = Math.random() * 3.14 - 1.2, s = 4 + Math.random() * 6 * r; this.spawn(x, y, z, Math.cos(a) * Math.cos(b) * s, Math.sin(b) * s, Math.sin(a) * Math.cos(b) * s, { life: 0.5 + Math.random() * 0.6, size: 0.25 + Math.random() * 0.35, grav: -1, col: [1, 0.6 + Math.random() * 0.3, 0.25], emis: 1, drag: 3, grow: 0.8, collide: false }); }
      this.smoke(x, y, z, 30, true);
    }
    splash(x, y, z, col) { for (let k = 0; k < 24; k++) { const a = Math.random() * 6.28, s = 1 + Math.random() * 3; this.spawn(x, y, z, Math.cos(a) * s, 3 + Math.random() * 4, Math.sin(a) * s, { life: 0.6 + Math.random() * 0.4, size: 0.05 + Math.random() * 0.05, grav: 18, col: col || [0.7, 0.85, 1] }); } }
    glow(x, y, z, col, life, size, vy) { return this.spawn(x, y, z, (Math.random() - 0.5) * 0.3, vy === undefined ? 0.3 : vy, (Math.random() - 0.5) * 0.3, { life: life || 2, size: size || 0.06, grav: 0, col, emis: 1, drag: 0.2, collide: false }); }
    // F6 · lamp glow: after dark, the emissive blocks (lamps, lanterns, windows) near the eye get a soft warm halo.
    // The lamps are found by a scan of a 29 × 11 × 29 box every two seconds (their emission is in R.T.emit).
    // (t-city2) Only the lights that read as a point get one (Particles.haloStates): the light lines and strips in the
    // floor, the slab edges and the Villa Nova pieces glow on their own — Nova Haven's kerb lines took the whole budget
    // of 48 and lined every road with warm blobs. A light whose colour is cool (the tech lamps' cyan heads) gets its own
    // colour instead of the warm one.
    lampGlows(dt, eye, night) {
      const w = this.game.world, T = VR.R.T;
      if (!w || !(night > 0.35)) return;
      const HS = Particles.haloStates();
      this.lampT = (this.lampT || 0) - dt;
      if (this.lampT <= 0 || !this.lamps) {
        this.lampT = 2;
        const L = [], ex = Math.floor(eye[0]), ey = Math.floor(eye[1]), ez = Math.floor(eye[2]);
        for (let y = ey - 6; y <= ey + 4 && L.length < 64; y++) for (let z = ez - 14; z <= ez + 14 && L.length < 64; z++) for (let x = ex - 14; x <= ex + 14 && L.length < 64; x++) {
          const s = w.getBlock(x, y, z);
          if (s && T.emit[s] && HS[s]) L.push(x + 0.5, y + 0.5, z + 0.5, s);
        }
        this.lamps = L;
      }
      const L = this.lamps, col = this._haloCol || (this._haloCol = [1, 0.74, 0.42]);
      // t-motion: with the wind in everything on, every lamp keeps one steady halo that flickers gently — a warm flame
      // (two sines) or a cool tech light that breathes (VR.Motion.flicker, one phase per lamp) — drawn once a frame
      const Mo = VR.Motion, S = this.game.settings;
      if (Mo && Mo.flicker && S && S.motion) {
        const HL = Mo.HALO || { size: 0.44, alpha: 1, emis: 1, gain: 0.62 };   // (a soft disc wider than the lamp's head: it shows round it)
        const o = this._ho || (this._ho = { life: 0, size: HL.size, grav: 0, drag: 0, col: [1, 1, 1], emis: HL.emis === undefined ? 1 : HL.emis, collide: false, fade: false, force: true, alpha: HL.alpha });
        o.life = dt * 1.5 + 1e-4;
        const HZ = Particles.haloSizes(), small = HL.small === undefined ? 1 : HL.small;   // (t-polish2: a small lantern's halo smaller)
        for (let i = 0; i < L.length; i += 4) {
          o.size = HL.size * (HZ[L[i + 3]] ? small : 1);
          Particles.haloColor(L[i + 3], col);
          const f = Mo.flicker(this.clock, Mo.hash3(L[i], L[i + 1], L[i + 2]), col[2] < col[0]) * (HL.gain === undefined ? 0.62 : HL.gain);
          o.col[0] = col[0] * f; o.col[1] = col[1] * f; o.col[2] = col[2] * f;
          this.spawn(L[i], L[i + 1], L[i + 2], 0, 0, 0, o);
        }
        return;
      }
      for (let i = 0; i < L.length; i += 4) if (Math.random() < dt * 1.5) { Particles.haloColor(L[i + 3], col); this.glow(L[i], L[i + 1], L[i + 2], col, 1.1, 0.42, 0.04); }
    }
    // the states that get a halo (Uint8Array by state, 1 = a point light), read from the registry once it is complete
    static haloStates() {
      const T = VR.R.T, n = T.type.length;
      if (Particles._hs && Particles._hs.length === n) return Particles._hs;
      const hs = new Uint8Array(n), AREA = Particles.HALO_AREA;
      for (let s = 1; s < n; s++) if (T.emit[s] && !AREA.test(VR.R.types[T.type[s]].name)) hs[s] = 1;
      return (Particles._hs = hs);
    }
    // t-polish2 · the small lights (Uint8Array by state, 1 = a small lantern, a candle, a torch: VR.Motion.HALO.small of the
    // halo's size), read from the registry once it is complete
    static haloSizes() {
      const T = VR.R.T, n = T.type.length;
      if (Particles._hz && Particles._hz.length === n) return Particles._hz;
      const hz = new Uint8Array(n), SM = Particles.HALO_SMALL;
      for (let s = 1; s < n; s++) if (T.emit[s] && SM.test(VR.R.types[T.type[s]].name)) hz[s] = 1;
      return (Particles._hz = hz);
    }
    // the halo's colour: the warm glow of v0.42, or the light's own colour where it is cool (blue above red)
    static haloColor(s, out) {
      const e = VR.R.T.emit[s] | 0, r = (e >> 8) & 15, g = (e >> 4) & 15, b = e & 15, m = Math.max(r, g, b, 1);
      if (b > r) { out[0] = r / m; out[1] = g / m; out[2] = b / m; } else { out[0] = 1; out[1] = 0.74; out[2] = 0.42; }
      return out;
    }
    // t-motion: the world's wind (E.windDir × E.wind, blocks/s) for the particles that take it up
    setWind(E, dt) { const wd = E && E.windDir, k = E ? (E.wind || 0) * 2.2 : 0; this.wx = wd ? wd[0] * k : 0; this.wz = wd ? wd[1] * k : 0; this.clock += dt || 0; }
    update(dt, camPos) {
      const w = this.game.world;
      let i = 0;
      while (i < this.n) {
        this.life[i] -= dt;
        if (this.life[i] <= 0) { this.kill(i); continue; }
        const vi = i * 3;
        this.v[vi + 1] -= this.grav[i] * dt;
        const wk = this.windK[i], tb = this.turb[i];
        if (wk) { const a = 1 - Math.exp(-wk * dt); this.v[vi] += (this.wx - this.v[vi]) * a; this.v[vi + 2] += (this.wz - this.v[vi + 2]) * a; }
        if (tb) { const px = this.p[vi], py = this.p[vi + 1], pz = this.p[vi + 2], t = this.clock; this.v[vi] += tb * dt * Math.sin(py * 0.9 + t * 1.3 + pz * 0.4); this.v[vi + 1] += tb * dt * 0.6 * Math.sin(px * 0.7 + pz * 0.8 + t * 1.1); this.v[vi + 2] += tb * dt * Math.cos(px * 0.8 - t * 1.2 + py * 0.5); }
        const d = Math.exp(-this.drag[i] * dt);
        this.v[vi] *= d; this.v[vi + 1] *= d; this.v[vi + 2] *= d;
        const nx = this.p[vi] + this.v[vi] * dt, ny = this.p[vi + 1] + this.v[vi + 1] * dt, nz = this.p[vi + 2] + this.v[vi + 2] * dt;
        if (this.collide[i] && w) {
          const s = w.getBlock(Math.floor(nx), Math.floor(ny), Math.floor(nz));
          if (s && (R.T.flags[s] & F.SOLID) && (R.T.flags[s] & F.FULL)) { this.v[vi] *= 0.3; this.v[vi + 2] *= 0.3; this.v[vi + 1] = 0; i++; continue; }
        }
        this.p[vi] = nx; this.p[vi + 1] = ny; this.p[vi + 2] = nz;
        this.size[i] += this.grow[i] * dt;
        i++;
      }
      // build instance data
      const D = this.data;
      let o = 0;
      for (let k = 0; k < this.n; k++) {
        const vi = k * 3;
        const x = this.p[vi], y = this.p[vi + 1], z = this.p[vi + 2];
        let lm = 1;
        if (w && !this.emis[k]) { const l = w.getLight(Math.floor(x), Math.floor(y), Math.floor(z)); const sky = (l >>> 12) / 15, bl = Math.max((l >> 8) & 15, (l >> 4) & 15, l & 15) / 15; lm = Math.max(sky * this.game.skyBright, bl * 0.9) * 0.9 + 0.08; }
        const t = this.life[k] / this.max[k];
        D[o] = x - camPos[0]; D[o + 1] = y - camPos[1]; D[o + 2] = z - camPos[2]; D[o + 3] = this.size[k];
        D[o + 4] = this.uv[k * 4]; D[o + 5] = this.uv[k * 4 + 1]; D[o + 6] = this.uv[k * 4 + 2]; D[o + 7] = this.uv[k * 4 + 3];
        D[o + 8] = this.col[vi] * lm; D[o + 9] = this.col[vi + 1] * lm; D[o + 10] = this.col[vi + 2] * lm; D[o + 11] = this.layer[k];
        D[o + 12] = this.emis[k]; D[o + 13] = (this.fade[k] ? Math.min(1, t * 2) : (t < 0.15 ? t / 0.15 : 1)) * this.alpha[k];
        o += 14;
      }
      this.count = this.n;
    }
    kill(i) {
      const j = --this.n;
      if (i === j) return;
      const cp3 = (a) => { a[i * 3] = a[j * 3]; a[i * 3 + 1] = a[j * 3 + 1]; a[i * 3 + 2] = a[j * 3 + 2]; };
      cp3(this.p); cp3(this.v); cp3(this.col);
      for (const a of [this.life, this.max, this.size, this.grav, this.drag, this.layer, this.emis, this.fade, this.collide, this.grow, this.alpha, this.windK, this.turb]) a[i] = a[j];
      for (let k = 0; k < 4; k++) this.uv[i * 4 + k] = this.uv[j * 4 + k];
    }
  }
  // the area lights: no halo (the light lines, strips and bands, the hex floor lights, the lit railings, the Villa Nova
  // pieces — window, slab edge, pad, treads — the temple's slits and light bars, the portal veil) and the recessed ceiling
  // spots (run 2: every villa's hall spots hung as big warm blobs in the air behind its glass)
  Particles.HALO_AREA = /plaza_line|_strip|led_|nova_|light_bar|neon_|hex_light|floor_hex|floor_pad|railing|cove|ledbar|portal_veil|temple_slit|^vx_spot$/;
  // (t-polish2) the small lights: lanterns (the vista balconies', the paths'), candles, torches, sconces, the bollards' and
  // the garden lamps' heads, the table lamps — not the lamp posts' heads, the pendants, the chandeliers
  Particles.HALO_SMALL = /lantern|candle|torch|sconce|bollard|garden_lamp|table_lamp|light_table_/;
  VR.Particles = Particles;
})(VR);
