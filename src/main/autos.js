// ============================================================================
// Autos · cars on the country roads (v0.75, the roads: src/shared/gen_roads.js, vgen 26).
//   Your car   W gas · S brake, then reverse · A/D steer · Space the handbrake · V or Shift out. Fast on asphalt (up to
//              108 km/h), slower on the land, it climbs a kerb but not a wall, rolls down a slope, never into deep
//              water. Its four wheels feel the ground (the smooth ground of Nahtlos too): the body pitches and leans.
//              Get one from the inventory (creative) or buy one in a village (wohnen.js), right-click it to drive.
//   Traffic    the people's cars on the roads between the villages: every road has a few, each in its lane, as fast as
//              the curves allow, on a timetable (so a car is where it should be when you arrive); a car brakes for you
//              or your car in its lane and goes on when the way is free. Headlights and tail lights at dusk and night.
// Cost 🟢: the roads come from the worker every few hundred blocks; a car is a few multiplies a frame, drawn within 220
// blocks (Very Low: within 120, no lights).
// ============================================================================
(function (VR) {
  'use strict';
  const T = (k, v, fb) => (VR.I18N ? VR.I18N.t(k, v, fb) : (fb !== undefined ? fb : k));
  const F = VR.F, R = VR.R, PH = VR.PHYS, M = VR.M;
  const VMAX = 30, VSOFT = 15, VROUGH = 9, VREV = 7, ACC = 7.5, BRAKE = 17, ROLLR = 0.9;
  const WB = 1.6, TW = 0.82;           // half wheelbase and half track (blocks) — where the four wheels touch the ground
  const LANE = 2.0, NPCV = 22, ALAT = 3.2, DWELL = 8, SEEN = 220;
  const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const A = VR.Autos = function (g) { this.g = g; this.cars = []; this.lines = new Map(); this.npc = []; this.clock = g.env ? ((g.env.day || 0) * 24000 + (g.env.ticks || 0)) / 20 : 0; this.pollT = 1; this.pollAt = null; this.busy = false; this.glowT = 0; this.load(); };
  A.STYLES = () => VR.CAR_STYLES || ['kompakt'];
  A.PAINTS = () => VR.CAR_PAINTS || ['red'];
  A.kindOf = (style, paint) => 'car_' + (style || 'kompakt') + '_' + (paint || 'red');

  // ---------------------------------------------------------------- the ground under a wheel
  // the surface height at (x, z) searched down from y + 1.3: {h, water, road} — h the top (the sloped top of smooth
  // ground in Nahtlos, half a block for a bottom slab), water a fluid there, road a built surface (the fast one)
  let ROADT = null;
  const roadTable = () => {
    if (ROADT && ROADT.length === R.types.length) return ROADT;
    ROADT = new Uint8Array(R.types.length);
    for (const t of R.types) if (t && t.name) ROADT[t.id] = /asphalt|concrete|paver|_path|path_block|plaza|stone_bricks|smooth_stone|planks|granite_paver|polished|floor|deck|tiles?$/.test(t.name) ? 1 : (/^(sand|red_sand|snow_block|snow|gravel|mud|soul_sand)$/.test(t.name) ? 2 : 0);
    return ROADT;
  };
  A.ground = function (w, x, y, z, out) {
    out = out || {};
    const bx = Math.floor(x), bz = Math.floor(z), top = Math.floor(y + 1.3), RT = roadTable();
    const get = (a, b, c) => w.getBlock(a, b, c);
    out.h = null; out.water = false; out.road = 0;
    for (let yy = top; yy >= top - 7; yy--) {
      const s = get(bx, yy, bz); if (!s) continue;
      const fl = R.T.flags[s];
      if (fl & F.FLUID) { out.h = yy + 0.88; out.water = true; return out; }
      if (!(fl & F.SOLID) || (fl & F.REPLACE)) continue;
      const t = R.types[R.T.type[s]];
      out.road = RT[t.id];
      if (t.o && t.o.kind === 'slab') { const ty = t.get ? t.get(s, 'type') : 2; out.h = yy + (ty === 0 ? 0.5 : 1); return out; }
      if (fl & F.SMOOTH) { const sh = PH.smoothHeight(get, x, yy + 1.01, z); out.h = sh >= 0 ? sh : yy + 1; return out; }
      out.h = yy + 1; return out;
    }
    return out;
  };

  // ---------------------------------------------------------------- your car
  class Car {
    constructor(au, x, y, z, yaw, kind) {
      this.au = au; this.pos = [x, y, z]; this.yaw = yaw || 0; this.kind = kind || A.kindOf(); this.spd = 0; this.vy = 0;
      this.steer = 0; this.pitch = 0; this.roll = 0; this.spin = 0; this.rider = null; this.vel = [0, 0, 0]; this.drawY = y;
    }
    hitbox() { const p = this.pos, c = Math.abs(Math.cos(this.yaw)), s = Math.abs(Math.sin(this.yaw)), hx = s * 2.1 + c * 1.0, hz = c * 2.1 + s * 1.0; return [p[0] - hx, p[1], p[2] - hz, p[0] + hx, p[1] + 1.6, p[2] + hz]; }
    onUse(pl) { this.au.enter(this, pl); }
    forward() { return [-Math.sin(this.yaw), -Math.cos(this.yaw)]; }
  }
  A.Car = Car;
  A.prototype.spawn = function (x, y, z, yaw, kind) { const c = new Car(this, x, y, z, yaw, kind); this.cars.push(c); this.save(); return c; };
  // (the cars you own stay where you left them: the world's meta keeps them)
  A.prototype.save = function () { const g = this.g; if (!g.meta) return; g.meta.autos = this.cars.map((c) => [Math.round(c.pos[0] * 10) / 10, Math.round(c.pos[1] * 10) / 10, Math.round(c.pos[2] * 10) / 10, Math.round(c.yaw * 100) / 100, c.kind]); };
  A.prototype.load = function () { const g = this.g, L = g.meta && g.meta.autos; if (!Array.isArray(L)) return; for (const a of L) if (Array.isArray(a) && a.length >= 5) this.cars.push(new Car(this, +a[0], +a[1], +a[2], +a[3], String(a[4]))); };
  function endDrive(owner) {
    if (A.driverOwner !== owner) return;
    A.driverOwner = null;
    if (globalThis.NinePhysics) globalThis.NinePhysics.flush();
  }
  A.prototype.destroy = function () { endDrive(this); this.cars.length = 0; this.lines.clear(); this.npc.length = 0; };
  A.prototype.enter = function (car, pl) {
    const g = this.g, gd = g.gadgets;
    if (!gd || gd.riding) return;
    if (pl.sneaking) {   // (sneak + right-click: back into the inventory)
      const i = this.cars.indexOf(car); if (i >= 0) this.cars.splice(i, 1);
      if (!pl.creative || !pl.inv.count('car')) pl.inv.add('car', 1);
      this.save(); if (g.audio) g.audio.play('pop');
      return;
    }
    gd.riding = { type: 'car', car }; A.driverOwner = this;
    car.rider = pl; pl.flying = false; pl.target = null; pl.breaking = null; pl.yaw = car.yaw; pl.pitch = -0.18;
    if (g.audio) g.audio.play('click');
    if (g.ui && g.ui.hint) g.ui.hint(T('g.car.hint'), 4200);
    if (g.codex && g.codex.event) g.codex.event('car');
  };
  // where you step out: beside the driver's door, else the other side, else on the roof
  A.prototype.exitSpot = function (r) {
    const c = r.car, rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
    return [[c.pos[0] - rx * 1.7, c.pos[1] + 0.1, c.pos[2] - rz * 1.7], [c.pos[0] + rx * 1.7, c.pos[1] + 0.1, c.pos[2] + rz * 1.7], [c.pos[0], c.pos[1] + 1.8, c.pos[2]]];
  };
  A.prototype.release = function (r) { const c = r && r.car; if (!c) return; c.rider = null; c.spd = 0; endDrive(this); if (this.g.audio) this.g.audio.loop('engine', 0); this.save(); };

  // the wheels on the ground at a place: the four heights, how hard the ground is, and whether the car may stand there
  const GW = [{}, {}, {}, {}], GB = {};
  A.prototype.probe = function (c, x, z, yaw, y) {
    const w = this.g.world, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const P = [[WB, -TW], [WB, TW], [-WB, -TW], [-WB, TW]];   // front left, front right, rear left, rear right
    let lo = 1e9, hi = -1e9, road = 0, water = 0, sum = 0;
    for (let k = 0; k < 4; k++) {
      const q = A.ground(w, x + fx * P[k][0] + rx * P[k][1], y, z + fz * P[k][0] + rz * P[k][1], GW[k]);
      if (q.h === null) { q.h = y - 6; }
      if (q.water) water++;
      if (q.road === 1) road++; else if (q.road === 2) road -= 0.5;
      sum += q.h; if (q.h < lo) lo = q.h; if (q.h > hi) hi = q.h;
    }
    // the body: at its nose, its middle and its tail the ground lies within a kerb's height, and nothing solid stands
    // over that ground where the body goes (a trunk, a wall, the roof of a tunnel)
    let room = true;
    for (const a of [WB + 0.45, 0, -WB - 0.45]) {
      const bx = x + fx * a, bz = z + fz * a, q = A.ground(w, bx, y, bz, GB);
      if (q.h !== null && q.h > y + 1.15) { room = false; break; }
      const g0 = q.h === null ? y : q.h, fbx = Math.floor(bx), fbz = Math.floor(bz);
      for (let yy = Math.floor(g0 + 0.02); yy <= Math.floor(g0 + 1.3); yy++) { const s = w.getBlock(fbx, yy, fbz); if (s && (R.T.flags[s] & F.SOLID) && !(R.T.flags[s] & F.REPLACE) && !(R.T.flags[s] & F.SMOOTH && yy < g0)) { room = false; break; } }
      if (!room) break;
    }
    return { h: GW.map((q) => q.h), lo, hi, avg: sum / 4, road, water, room };
  };
  // one step of your car's physics (input null: rolling free, nobody in it)
  A.prototype.step = function (c, dt, input, blocked) {
    const g = this.g, w = g.world;
    if (!w.col(Math.floor(c.pos[0]) >> 4, Math.floor(c.pos[2]) >> 4)) return;
    const k = (code) => !!input && !blocked && !(g.ui && g.ui.typing) && input.down(code);
    const thr = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0), st = (k('KeyA') || k('ArrowLeft') ? 1 : 0) - (k('KeyD') || k('ArrowRight') ? 1 : 0), hb = k('Space');
    const here = this.probe(c, c.pos[0], c.pos[2], c.yaw, c.pos[1]);
    const vmax = here.road >= 2 ? VMAX : here.road <= -1 ? VROUGH : VSOFT;
    c.steer += (st - c.steer) * Math.min(1, dt * (st ? 5 : 8));
    let s = c.spd;
    if (thr > 0) s = s < -0.5 ? Math.min(0, s + BRAKE * dt) : s + ACC * dt * Math.max(0, 1 - s / vmax);
    else if (thr < 0) s = s > 0.5 ? Math.max(0, s - BRAKE * dt) : Math.max(-VREV, s - ACC * 0.6 * dt);
    else s -= Math.sign(s) * Math.min(Math.abs(s), (ROLLR + Math.abs(s) * 0.06) * dt);
    if (s > vmax) s = Math.max(vmax, s - BRAKE * 0.5 * dt);   // (off the road it slows to what the land allows)
    if (hb) s -= Math.sign(s) * Math.min(Math.abs(s), BRAKE * 1.3 * dt);
    // gravity along a slope: down it rolls, up it holds back
    if (input || Math.abs(s) > 0.6) s += Math.max(-2, Math.min(2, (here.h[2] + here.h[3] - here.h[0] - here.h[1]) / (4 * WB))) * 9.8 * dt * 0.35;   // (a parked car keeps its brake on)
    // steering: sharper slow, gentler fast, the other way round in reverse
    const yr = c.steer * 1.9 * (globalThis.NinePhysics?.value ?? 1) * Math.min(1, Math.abs(s) / 4) / (1 + Math.abs(s) / 20) * (s >= 0 ? 1 : -1) * (hb ? 1.35 : 1);
    const yaw2 = c.yaw + yr * dt;
    const fx = -Math.sin(yaw2), fz = -Math.cos(yaw2);
    const nx = c.pos[0] + fx * s * dt, nz = c.pos[2] + fz * s * dt;
    const there = this.probe(c, nx, nz, yaw2, c.pos[1]);
    const wall = there.hi > c.pos[1] + 1.15 || !there.room || there.water >= 2;
    if (wall) {
      if (Math.abs(s) > 7 && g.audio) { g.audio.play('hurt'); if (g.particles) for (let i = 0; i < 6; i++) g.particles.spawn(c.pos[0] + fx * 2.2, c.pos[1] + 0.8, c.pos[2] + fz * 2.2, (Math.random() - 0.5) * 3, 2, (Math.random() - 0.5) * 3, { life: 0.4, size: 0.08, col: [0.7, 0.7, 0.7] }); }
      s *= -0.2; c.yaw = yaw2 * 0.5 + c.yaw * 0.5;
    } else {
      c.pos[0] = nx; c.pos[2] = nz; c.yaw = yaw2;
      const target = there.avg;
      if (target < c.pos[1] - 0.05) { c.vy -= 28 * dt; c.pos[1] = Math.max(target, c.pos[1] + c.vy * dt); if (c.pos[1] <= target) c.vy = 0; }
      else { c.pos[1] = target; c.vy = 0; }
      // the body follows the wheels: nose up or down, a lean toward the low side
      const h = there.h, pt = Math.atan2((h[0] + h[1]) - (h[2] + h[3]), 4 * WB), rl = Math.atan2((h[1] + h[3]) - (h[0] + h[2]), 4 * TW);
      c.pitch += (pt - c.pitch) * Math.min(1, dt * 8);
      c.roll += (M.clamp(rl - c.steer * Math.min(1, Math.abs(s) / 25) * 0.06, -0.4, 0.4) - c.roll) * Math.min(1, dt * 7);
    }
    c.spd = s; c.spin += s * dt / 0.375;
    c.vel[0] = fx * s; c.vel[1] = c.vy; c.vel[2] = fz * s;
    c.drawY += (c.pos[1] - c.drawY) * Math.min(1, dt * 14);   // (a step up the kerb is a short bounce, not a jump)
    if (c.pos[1] < -40) { const i = this.cars.indexOf(c); if (i >= 0) this.cars.splice(i, 1); if (g.gadgets && g.gadgets.riding && g.gadgets.riding.car === c) g.gadgets.dismount(); }
    if (input && g.audio) g.audio.loop('engine', 0.1 + Math.min(1, Math.abs(s) / VMAX) * 0.28, 0.25 + Math.min(1, Math.abs(s) / VMAX) * 0.9 + (thr > 0 ? 0.08 : 0));
  };
  // gadgets.js drive(): the ride (V or Shift: out)
  A.prototype.driveRide = function (dt, input, blocked, r) {
    const g = this.g, p = g.player, c = r.car;
    if (this.cars.indexOf(c) < 0) { g.gadgets.dismount(); return; }
    if (!blocked && (input.hit('ShiftLeft') || input.hit('ShiftRight') || input.hit('KeyV'))) { g.gadgets.dismount(); return; }
    this.step(c, dt, input, blocked);
    p.pos = [c.pos[0], c.pos[1] + 0.55, c.pos[2]]; p.vel = c.vel.slice(); p.fallStart = null; p.onGround = true;
    // the view comes round behind the car while the mouse rests
    if (!input.mouse.dx && !input.mouse.dy) { p.yaw += wrapA(c.yaw - p.yaw) * Math.min(1, dt * (Math.abs(c.spd) > 2 ? 2.2 : 0.6)); }
  };
  A.prototype.hud = function (r) { const c = r.car; return T('g.car.hud', { v: Math.round(Math.abs(c.spd) * 3.6) }); };
  // the camera: behind and above the car (a little further back the faster it goes), never through a wall
  A.prototype.camera = function (cam, r) {
    const g = this.g, c = r.car, p = g.player, gd = g.gadgets;
    const dist = (g.camMode === 2 ? 11 : g.camMode === 1 ? 8.5 : 6.4) + Math.min(2.5, Math.abs(c.spd) / 12);
    const t = [c.pos[0], c.drawY + 1.7, c.pos[2]];
    const e = gd && gd.chase ? gd.chase(t, dist, 1.3, p) : [t[0] + Math.sin(p.yaw) * dist, t[1] + 1.5, t[2] + Math.cos(p.yaw) * dist];
    return Object.assign(cam, { x: e[0], y: e[1], z: e[2], roll: 0, fixed: true, fov: cam.fov * (1 + Math.min(0.1, Math.abs(c.spd) / 300)) });
  };

  // ---------------------------------------------------------------- the traffic
  class Road {
    constructor(d) {
      this.key = d.key; this.names = d.names || ['?', '?'];
      const P = d.pts, n = P.length / 3;
      this.p = []; for (let i = 0; i < n; i++) this.p.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
      this.s = [0]; for (let i = 1; i < n; i++) this.s.push(this.s[i - 1] + Math.hypot(this.p[i][0] - this.p[i - 1][0], this.p[i][2] - this.p[i - 1][2]));
      this.L = this.s[n - 1];
      // the speed each point allows (a curve's radius: the turn over 12 blocks either side), then the timetable
      const v = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const a = this.p[Math.max(0, i - 6)], b = this.p[i], c = this.p[Math.min(n - 1, i + 6)];
        const t1 = Math.atan2(b[2] - a[2], b[0] - a[0]), t2 = Math.atan2(c[2] - b[2], c[0] - b[0]), dth = Math.abs(wrapA(t2 - t1)), len = Math.hypot(c[0] - a[0], c[2] - a[2]) || 1;
        const rad = dth > 1e-3 ? len / dth : 1e9;
        v[i] = Math.max(7, Math.min(NPCV, Math.sqrt(ALAT * rad)));
      }
      for (let i = 0; i < n; i++) { let m = v[i]; for (let k = -6; k <= 6; k++) { const q = v[Math.max(0, Math.min(n - 1, i + k))]; if (q < m) m = q; } v[i] = m; }   // (it slows before the bend)
      this.t = [0]; for (let i = 1; i < n; i++) this.t.push(this.t[i - 1] + (this.s[i] - this.s[i - 1]) / ((v[i] + v[i - 1]) / 2));
      this.T = this.t[n - 1];
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const q of this.p) { x0 = Math.min(x0, q[0]); z0 = Math.min(z0, q[2]); x1 = Math.max(x1, q[0]); z1 = Math.max(z1, q[2]); }
      this.box = [x0, z0, x1, z1];
      // a car for every 260 blocks each way (one at least, six at most), each its paint and body
      const h = hashStr(this.key), K = Math.max(1, Math.min(6, Math.floor(this.L / 260)));
      this.cars = [];
      for (let dir = 0; dir < 2; dir++) for (let j = 0; j < K; j++) {
        const hj = Math.imul(h ^ (j * 2654435761) ^ (dir * 40503), 2246822519) >>> 0, S = A.STYLES(), Pp = A.PAINTS();
        this.cars.push({ road: this, dir, off: ((h % 997) / 997 + j / K + dir * 0.37) * (this.T + DWELL), kind: A.kindOf(S[hj % S.length], Pp[(hj >>> 8) % Pp.length]), pos: [0, 0, 0], yaw: 0, pitch: 0, shown: false, lag: 0, v: 0, sd: -1, spin: 0, vel: [0, 0, 0] });
      }
    }
    distTo(x, z) { const b = this.box; const dx = x < b[0] ? b[0] - x : x > b[2] ? x - b[2] : 0, dz = z < b[1] ? b[1] - z : z > b[3] ? z - b[3] : 0; return Math.hypot(dx, dz); }
    // the point at arc length s: [x, y, z] and the heading
    at(s, out) {
      const S = this.s, n = S.length;
      let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
      const a = this.p[lo], b = this.p[hi], f = Math.max(0, Math.min(1, (s - S[lo]) / ((S[hi] - S[lo]) || 1)));
      out[0] = a[0] + (b[0] - a[0]) * f; out[1] = a[1] + (b[1] - a[1]) * f; out[2] = a[2] + (b[2] - a[2]) * f;
      out[3] = Math.atan2(b[2] - a[2], b[0] - a[0]);
      return out;
    }
    // the arc length a car of the timetable has reached at time tau (0 … T)
    sOf(tau) {
      const t = this.t, n = t.length;
      let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= tau) lo = m; else hi = m; }
      const f = Math.max(0, Math.min(1, (tau - t[lo]) / ((t[hi] - t[lo]) || 1)));
      return this.s[lo] + (this.s[hi] - this.s[lo]) * f;
    }
  }
  A.Road = Road;
  A.prototype.poll = function (dt) {
    const g = this.g, p = g.player;
    this.pollT -= dt;
    if (this.pollT > 0 || this.busy || !p || !g.pool || !g.pool.direct) return;
    if (VR.DimReg && VR.DimReg.actorsHome && !VR.DimReg.actorsHome(g.dim)) return;
    this.pollT = 4;
    if (this.pollAt && Math.hypot(p.pos[0] - this.pollAt[0], p.pos[2] - this.pollAt[1]) < 180) return;
    this.busy = true;
    const at = [p.pos[0], p.pos[2]];
    g.pool.direct(0, { type: 'roads', dim: g.dim, x: Math.floor(at[0]), z: Math.floor(at[1]), r: 700 }, null, (m) => {
      this.busy = false;
      if (!m || !m.lines || this.g.autos !== this) return;
      this.pollAt = at;
      for (const d of m.lines) if (!this.lines.has(d.key) && d.pts && d.pts.length >= 30) this.lines.set(d.key, new Road(d));
      for (const [k, L] of this.lines) if (L.distTo(at[0], at[1]) > 1400) this.lines.delete(k);
    });
  };
  // where the player stands in a car's lane ahead of it (or the player's car): how far ahead along the road, else Infinity
  const PQ = [0, 0, 0, 0];
  A.prototype.aheadGap = function (c, s, sgn) {
    const g = this.g, p = g.player, rd = c.road, gd = g.gadgets, mine = gd && gd.riding && gd.riding.type === 'car' ? gd.riding.car : null;
    let best = Infinity;
    const obs = [p.pos]; for (const o of this.cars) if (o !== mine) obs.push(o.pos); if (mine) obs.push(mine.pos);
    for (const q of obs) {
      for (let ds = 3; ds <= 30; ds += 3) {
        rd.at(Math.max(0, Math.min(rd.L, s + sgn * ds)), PQ);
        const hd = PQ[3] + (sgn < 0 ? Math.PI : 0), rx = -Math.sin(hd), rz = Math.cos(hd);
        const lx = PQ[0] + rx * LANE, lz = PQ[2] + rz * LANE;
        if (Math.hypot(q[0] - lx, q[2] - lz) < 2.4 && Math.abs(q[1] - PQ[1]) < 3) { if (ds < best) best = ds; break; }
      }
    }
    return best;
  };
  A.prototype.traffic = function (dt) {
    const g = this.g, p = g.player, px = p.pos[0], pz = p.pos[2];
    this.npc.length = 0;
    const far = g.settings && g.settings.preset === 'verylow' ? 120 : SEEN;
    for (const rd of this.lines.values()) {
      if (rd.distTo(px, pz) > far + 60) { for (const c of rd.cars) { c.shown = false; c.sd = -1; c.lag = 0; } continue; }
      for (const c of rd.cars) {
        const per = rd.T + DWELL, tau = ((this.clock + c.off) % per + per) % per;
        if (tau >= rd.T || tau < 1.5 || tau > rd.T - 1.5) { c.shown = false; c.sd = -1; c.lag = 0; continue; }   // (in the village)
        let sTab = rd.sOf(tau);
        if (c.dir) sTab = rd.L - sTab;
        const sgn = c.dir ? -1 : 1;
        // braking for the way ahead, catching up with the timetable after
        let s = c.sd < 0 ? sTab : c.sd;
        const behind = (sTab - s) * sgn;
        const gap = this.aheadGap(c, s, sgn);
        let want = gap < 9 ? 0 : gap < 18 ? 6 : (behind > 2 ? NPCV * 1.25 : Math.max(4, behind * 2 + NPCV * 0.8));
        if (behind < -1) want = 0;
        c.v += M.clamp(want - c.v, -BRAKE * dt, ACC * 0.8 * dt);
        s += sgn * c.v * dt;
        if (behind < 0.5 && gap > 18) { s = sTab; c.v = Math.min(NPCV, c.v); }
        c.sd = s;
        rd.at(Math.max(0, Math.min(rd.L, s)), PQ);
        const hd = PQ[3] + (c.dir ? Math.PI : 0), rx = -Math.sin(hd), rz = Math.cos(hd);
        const x = PQ[0] + rx * LANE, z = PQ[2] + rz * LANE, y = PQ[1];
        if (Math.hypot(x - px, z - pz) > far) { c.shown = false; continue; }
        const was = c.shown;
        if (was && dt > 0) { c.vel[0] = (x - c.pos[0]) / dt; c.vel[1] = (y - c.pos[1]) / dt; c.vel[2] = (z - c.pos[2]) / dt; if (Math.hypot(c.vel[0], c.vel[2]) > 45) c.vel.fill(0); }
        c.pos[0] = x; c.pos[1] = y; c.pos[2] = z;
        c.yaw = -hd - Math.PI / 2;   // (models face −z: the yaw for heading hd)
        c.spin += c.v * dt / 0.375;
        c.shown = true;
        this.npc.push(c);
      }
    }
  };
  A.prototype.update = function (dt) {
    const g = this.g, p = g.player;
    if (!p) return;
    this.clock += dt;
    this.poll(dt);
    const gd = g.gadgets, mine = gd && gd.riding && gd.riding.type === 'car' ? gd.riding.car : null;
    for (const c of this.cars) if (c !== mine) { const dx = c.pos[0] - p.pos[0], dz = c.pos[2] - p.pos[2]; if (dx * dx + dz * dz < 160 * 160) this.step(c, dt, null, true); }
    this.traffic(dt);
    this.atmosphere(dt);
  };
  // the traffic's sound (one loop, by the nearest car) and the lights at dusk and night
  A.prototype.atmosphere = function (dt) {
    const g = this.g, p = g.player, E = g.env, night = E ? (E.night || 0) : 0;
    let near = 1e9;
    for (const c of this.npc) { const d = Math.hypot(c.pos[0] - p.pos[0], c.pos[2] - p.pos[2]); if (d < near) near = d; }
    if (g.audio && g.audio.loop) g.audio.loop('flyby', near < 40 ? (1 - near / 40) * 0.07 : 0, 0.7);
    if (!g.particles || !(g.settings && g.settings.particles > 0) || night < 0.12) return;
    this.glowT -= dt; if (this.glowT > 0) return; this.glowT = 0.05;
    const HEAD = [1, 0.93, 0.74], TAIL = [1, 0.12, 0.08];
    const lights = (c, lit) => {
      const f = [-Math.sin(c.yaw), -Math.cos(c.yaw)], r = [Math.cos(c.yaw), -Math.sin(c.yaw)], y = (c.drawY !== undefined ? c.drawY : c.pos[1]) + 0.6;
      for (const side of [-0.6, 0.6]) {
        g.particles.glow(c.pos[0] + f[0] * 2.15 + r[0] * side, y, c.pos[2] + f[1] * 2.15 + r[1] * side, HEAD, 0.13, 0.32, 0);
        if (lit) g.particles.glow(c.pos[0] + f[0] * 6 + r[0] * side, y - 0.5, c.pos[2] + f[1] * 6 + r[1] * side, HEAD, 0.1, 0.25, 0);
        g.particles.glow(c.pos[0] - f[0] * 2.15 + r[0] * side * 1.1, y + 0.05, c.pos[2] - f[1] * 2.15 + r[1] * side * 1.1, TAIL, 0.1, 0.22, 0);
      }
    };
    for (const c of this.npc) { const d = Math.hypot(c.pos[0] - p.pos[0], c.pos[2] - p.pos[2]); if (d < 140) lights(c, d < 70); }
    const gd = g.gadgets; if (gd && gd.riding && gd.riding.type === 'car') lights(gd.riding.car, true);
  };
  // ---------------------------------------------------------------- drawing (inside the entities' voxel pass)
  A.prototype.draw = function (r, E, cam, prog) {
    const g = this.g, ents = g.entities, gl = r.gl; if (!ents) return;
    const one = (c, y) => {
      const dx = c.pos[0] - cam.x, dz = c.pos[2] - cam.z; if (dx * dx + dz * dz > SEEN * SEEN) return;
      const model = VR.getVoxModel(gl, c.kind) || VR.getVoxModel(gl, A.kindOf()); if (!model) return;
      const sp = c.spin || 0, steer = (c.steer || 0) * 0.45;
      const pose = { wheel_fl: [sp, steer, 0], wheel_fr: [sp, steer, 0], wheel_rl: [sp, 0, 0], wheel_rr: [sp, 0, 0] };
      const light = ents.lightAt(c.pos[0], y + 1.2, c.pos[2]);
      ents.drawModel(r, prog, model, [c.pos[0], y, c.pos[2]], cam, c.yaw, pose, light, { pitch: -(c.pitch || 0), roll: c.roll || 0, shadeH: 1.6 });
    };
    for (const c of this.cars) one(c, c.drawY !== undefined ? c.drawY : c.pos[1]);
    for (const c of this.npc) one(c, c.pos[1]);
  };
})(VR);
