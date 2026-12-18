// ============================================================================
// Sky traffic: mini-voxel starships cross the sky in formations (fighters,
// freighters, cruisers, the odd capital carrier) and bank through gentle curves.
// t-life (docs/superpowers/plans/2026-10-09-t-life.md §3.1, the owner: "die
// Shuttles verschwinden"): every flight comes in from the horizon and goes out to
// the other one — no warp flash in sight. Its ends lie 640 blocks out on either
// side of the player, its path passes 80–250 blocks from them, and it fades in and
// out with the distance (470 … 610: drawn see-through meanwhile), so nothing pops.
// One, two or three flights are kept in the air (Very Low · Low · Balanced and up;
// Very Low flies single craft), so a craft is almost always in the sky over a
// plaza. When raider drones attack (not in a peaceful world), a defence wing
// arrives and fights them.
// ============================================================================
(function (VR) {
  'use strict';
  // the player's language (lang_de.js / lang_en.js)
  const T = (k, v, fb) => (VR.I18N ? VR.I18N.t(k, v, fb) : (fb !== undefined ? fb : k));
  const M = VR.M;
  const TAU = Math.PI * 2;
  const TYPES = [['interceptor', 30], ['racer', 12], ['gunship', 16], ['freighter', 16], ['dropship', 10], ['shuttle', 10], ['cruiser', 6], ['carrier', 2.5]];
  const SPEED = { interceptor: [38, 55], racer: [48, 66], gunship: [30, 40], freighter: [20, 28], dropship: [26, 34], shuttle: [26, 34], cruiser: [16, 22], carrier: [10, 14] };
  const HZ = 640, FADE0 = 470, FADE1 = 610;   // the horizon flights' ends, and where they fade (blocks from the focus)
  const smooth = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
  const COL_DEF = [0.4, 1, 0.6], COL_HOV = [1, 0.6, 0.28], COL_RUN = [0.52, 0.92, 1];   // (f-flow: the plumes' colours, shared)

  class Traffic {
    constructor(g) {
      this.g = g;
      if (Traffic.hookCtx) Traffic.hookCtx();
      this.ships = [];
      this.t = 6 + Math.random() * 8;
      this.time = 0;
      this.keepT = 0; this.pending = 0;
    }
    // how many flights are kept in the air (Very Low 1, Low 2, else 3) and the most craft at once
    keepN() { const p = this.g.settings && this.g.settings.preset; return p === 'potato' ? 1 : p === 'low' ? 2 : 3; }
    maxN() { const p = this.g.settings && this.g.settings.preset; return p === 'potato' ? 2 : p === 'low' ? 4 : 9; }
    // a flight on its way out: past its middle and beyond 520 blocks (the next one may come)
    leaving(s, fp) { return s.t > 0.5 && Math.hypot(s.pos[0] - fp[0], s.pos[2] - fp[2]) > 520; }
    focus() { const g = this.g; if (g.state === 'play' && g.player) return g.player.pos; if (g.titleCam) return [g.titleCam.x, g.titleCam.y - 30, g.titleCam.z]; return null; }
    // (a peaceful world flies no gunship: t-life, peace.js)
    pickType(rng) { const peace = this.peace(), list = peace ? TYPES.filter(t => t[0] !== 'gunship') : TYPES; let tot = 0; for (const t of list) tot += t[1]; let r = rng.next() * tot; for (const t of list) { r -= t[1]; if (r <= 0) return t[0]; } return 'interceptor'; }
    peace() { const g = this.g; return VR.Peace ? VR.Peace.on(g) : g.difficulty === 'peaceful'; }
    // f-flow (R50-03): the life director is on — its acts are the close passes; the other horizon flights pass far
    calm() { const D = this.g.lifeDirector; return !!(this.g.state === 'play' && D && D.calm && D.calm()); }
    spawnFlight(opts) {
      opts = opts || {};
      const g = this.g, SS = g.starships;
      if (!SS || !this.focus()) return;
      const rng = new VR.RNG((Math.random() * 4294967295) >>> 0);
      const arch = opts.arch && VR.Starship.ARCH[opts.arch] ? opts.arch : this.pickType(rng);
      this.pending++;
      SS.design((Math.random() * 4294967295) >>> 0, arch, null, (d) => { this.pending = Math.max(0, this.pending - 1); this.launch(d, rng, opts); });
    }
    launch(d, rng, opts) {
      let fp = this.focus(); if (!fp) return;
      const m = d.meta, arch = m.arch;
      const big = arch === 'carrier' || arch === 'cruiser';
      const sp = SPEED[arch] || [30, 40]; let speed = rng.range(sp[0], sp[1]);   // (f-flow: a let — a pass on time fits it)
      // (a horizon flight: from 640 blocks out to 640 blocks out on the other side, passing 80–250 blocks from the focus)
      const horizon = !opts.dock && !opts.circle && !opts.defender;
      // (an act of the Regisseur des Lebens, lifedirector.js — opts.over: {a: the heading, pass, alt, t0, contrail, convoy:
      // the craft in line astern, tag}: a low pass over the player, or the sunrise convoy high up)
      const ov = opts.over || null;
      // ---- f-flow (R50-03): opts.near {a, pass, alt, t0, tag} — the life director's close pass ('flyby'): across the view,
      // the pass in front of the eye, a straight line at its height, its own formation. While the director is on, every
      // other horizon flight passes far: a straight line 330–450 to the side (no turn toward the focus at its end), its
      // nearest point ≥ 290 m (no event, no trail; still a craft in the sky). With the director off, on the title and in
      // other dimensions the traffic flies as before.
      const nr = opts.near || null, calm = horizon && !ov && !nr && this.calm(), ln = ov || nr;
      // (ln.at: where the director expects the eye at the pass — a walking player is 60 m on by then)
      if (ln && ln.at) fp = [ln.at[0], fp[1], ln.at[2]];
      let pass;
      if (ln && ln.pass !== undefined) pass = ln.pass;
      else pass = (calm ? rng.range(330, 450) : horizon ? rng.range(80, 250) : rng.range(big ? 60 : 30, big ? 140 : 110)) * (rng.chance(0.5) ? 1 : -1);
      const a = ln && ln.a !== undefined ? ln.a : rng.range(0, TAU), D = horizon ? HZ : rng.range(150, 230);
      const fx = Math.cos(a), fz = Math.sin(a), rx = -fz, rz = fx;
      const alt = ln && ln.alt !== undefined ? fp[1] + ln.alt : M.clamp(fp[1] + rng.range(big ? 55 : 25, big ? 110 : 75), 96, big ? 236 : 226);
      let A = [fp[0] - fx * D + rx * pass, alt + rng.range(-8, 8), fp[2] - fz * D + rz * pass];
      let B = [fp[0] + fx * D + rx * pass * 0.4, alt + rng.range(-12, 12), fp[2] + fz * D + rz * pass * 0.4];
      let C = [(A[0] + B[0]) / 2 + rx * rng.range(-60, 60), (A[1] + B[1]) / 2 + rng.range(-10, 14), (A[2] + B[2]) / 2 + rz * rng.range(-60, 60)];
      if (ln) { A[1] = alt; B[1] = alt + (nr ? rng.range(-3, 5) : 6); B[0] = fp[0] + fx * D + rx * pass; B[2] = fp[2] + fz * D + rz * pass; C = [(A[0] + B[0]) / 2, alt - 2 * ((ov && ov.dip) || 0), (A[2] + B[2]) / 2]; }
      // (ln.when: the moment the director wants the lead at its nearest point, the path's middle — its speed fitted to
      // it within the craft's own range −30 … +30 %: v0.49's came 10 s early to 19 s late, the eye walked on meanwhile)
      if (ln && ln.when !== undefined) { const rem = ln.when - this.time, L0 = Math.hypot(B[0] - A[0], B[2] - A[2]) * 1.1; if (rem > 2) speed = M.clamp((0.5 - (ln.t0 || 0)) * L0 / rem, sp[0] * 0.7, sp[1] * 1.3); }
      else if (calm) { B[0] = fp[0] + fx * D + rx * pass; B[2] = fp[2] + fz * D + rz * pass; const w = rng.range(-30, 30); C = [(A[0] + B[0]) / 2 + rx * w, (A[1] + B[1]) / 2 + rng.range(-10, 14), (A[2] + B[2]) / 2 + rz * w]; }
      // ---- f-flow end
      // a docking flight comes in over the plaza from the south and sets down on the apron in front of the portal
      const dock = opts.dock ? this.dockPoint() : null;
      if (dock) { A = [dock[0] + rng.range(-40, 40), 120, dock[2] + 190]; C = [dock[0] + rng.range(-10, 10), 104, dock[2] + 70]; B = [dock[0], dock[1] + m.height * 0.5 + 2.5, dock[2]]; }
      const len = Math.hypot(B[0] - A[0], B[2] - A[2]) * 1.1;
      const squad = !opts.defender && !opts.circle && (arch === 'interceptor' || arch === 'racer' || arch === 'gunship' || arch === 'shuttle' || arch === 'dropship') && rng.chance(0.5);
      let n = opts.defender ? 1 : squad ? rng.irange(2, 4) : arch === 'interceptor' || arch === 'racer' ? (rng.chance(0.55) ? rng.irange(2, 3) : 1) : arch === 'gunship' && rng.chance(0.3) ? 2 : 1;
      if (this.g.settings && this.g.settings.preset === 'potato') n = 1;   // (Very Low flies single craft)
      if (ov) n = ov.convoy || 1;
      for (let k = 0; k < n; k++) {
        // a V formation: wingmen fall back and out, staggered in height
        const off = k === 0 ? [0, 0, 0] : ov ? [0, -k * 1.5, k * (m.length + 26)] : [(k % 2 ? -1 : 1) * (m.width + (squad ? 6 : 3)) * Math.ceil(k / 2), (squad ? -1.5 : 0) * Math.ceil(k / 2) + rng.range(-1, 1), (m.length + (squad ? 7 : 4)) * Math.ceil(k / 2)];
        this.ships.push({ tag: ov ? ov.tag : nr ? nr.tag : null, near: !!nr, far: calm, contrail: !!(ov && ov.contrail), d, A, B, C, off, t: (ov && ov.t0 ? ov.t0 : nr && nr.t0 ? nr.t0 : 0) - k * 0.02 * (ov ? 0 : 1), dur: len / speed, speed, age: 0, heading: 0, roll: 0, pitch: 0, gear: 0, prevYaw: null, pos: A.slice(), arch, big, fire: rng.range(1, 3), dock: dock ? { phase: 'in', parkT: 0, parkDur: rng.range(9, 15) } : null, defender: !!opts.defender, circle: opts.circle || null, life: opts.life || 0, horizon, wing: k > 0, alpha: horizon ? 0 : 1, arrived: horizon, wt: horizon ? 1 : undefined });
      }
    }
    spawnDefenders() {
      const g = this.g, p = g.player; if (!p || this.peace()) return;   // (no fight in a peaceful world)
      for (let k = 0; k < 2; k++) this.spawnFlight({ arch: 'interceptor', defender: true, circle: { r: 34 + k * 6, h: p.pos[1] + 16 + k * 4, w: (k ? -1 : 1) * 0.55, a0: k * Math.PI }, life: 150 });
      g.ui.chatLine(T('g.chat.defence'), '#9affd8');
    }
    update(dt) {
      const g = this.g, fp = this.focus();
      this.time += dt;
      if (!fp || (g.state === 'play' && !VR.DimReg.actorsHome(g.dim))) return;   // u-moons1: the actors live where the registry says (DimReg.actorsHome: Herzwelt only, never on a moon)
      this.t -= dt;
      const maxShips = this.maxN();
      // the flights kept in the air: when fewer than keepN are on their way in or overhead, the next one sets off
      let live = 0; for (const s of this.ships) if (s.horizon && !s.wing && !s.dead && !this.leaving(s, fp)) live++;
      this.keepT -= dt;
      if (live + this.pending < this.keepN() && this.keepT <= 0 && this.ships.length < maxShips) { this.keepT = 3; this.spawnFlight(); }
      // (now and then one more, for variety, up to the most at once; the apron's landings are the pads' now: padlife.js)
      if (this.t <= 0) {
        this.t = 11 + Math.random() * 22;
        if (this.ships.length < maxShips && !this.pending) this.spawnFlight();
      }
      if (g.state === 'play' && g.raidActive && !this.peace() && !this.ships.some(s => s.defender) && !this.defended) { this.defended = true; this.spawnDefenders(); }
      if (!g.raidActive) this.defended = false;
      let near = 1e9;
      for (let i = this.ships.length - 1; i >= 0; i--) {
        const s = this.ships[i];
        s.age += dt;
        if (s.circle) this.flyCircle(s, dt, fp); else this.flyPath(s, dt);
        if (s.dead) { this.ships.splice(i, 1); continue; }
        const d = Math.hypot(s.pos[0] - fp[0], s.pos[1] - fp[1], s.pos[2] - fp[2]);
        near = Math.min(near, d);
        if (VR.EventLog) VR.EventLog.pass(s, d);   // e-log: a craft's nearest pass (eventlog.js)
        if (s.horizon) s.alpha = 1 - smooth((Math.hypot(s.pos[0] - fp[0], s.pos[2] - fp[2]) - FADE0) / (FADE1 - FADE0));
        // the speed each craft really makes (its plume is hot and short when it idles at the apron)
        if (s.lastPos) { const v = Math.hypot(s.pos[0] - s.lastPos[0], s.pos[1] - s.lastPos[1], s.pos[2] - s.lastPos[2]) / Math.max(dt, 1e-3); s.spd = s.spd === undefined ? v : s.spd + (v - s.spd) * Math.min(1, dt * 3); }
        s.lastPos = s.pos.slice();
        this.exhaust(s, d);
        if (s.defender) this.dogfight(s, dt);
      }
      g.audio.loop('flyby', near < 90 ? (1 - near / 90) * 0.45 : 0, near < 90 ? 0.6 + (1 - near / 90) * 0.6 : 0.5);
    }
    // the Gate Temple's apron: where a docking craft sets down (the runway's deck in front of the portal)
    dockPoint() { const H = VR.Heart; return H ? [H.TEMPLE.x, H.PLAT + 1, H.TEMPLE.front + 10] : null; }
    // docking: the craft comes in over the plaza, settles on the apron with its wingmen beside it, idles there for
    // 9–15 s, then lifts off and leaves the way it came (the same curves in reverse). On the apron it turns round to
    // face the plaza (the portal behind it, as in the trailer's shot D), so it lifts off nose first and does not snap
    // round; its wingmen swing over the leader's back while it turns.
    flyDock(s, dt) {
      const D = s.dock;
      if (D.phase === 'park') { D.parkT += dt; if (D.parkT >= D.parkDur) this.dockLeave(s); }
      if (D.phase !== 'park') {
        s.t += dt / s.dur;
        if (s.t < 0) return;   // a wingman waits for its turn
        if (s.t >= 1) {
          if (D.phase === 'out') { s.dead = true; this.flash(s, false); return; }
          s.t = 1; D.phase = 'park'; D.parkT = 0; D.h0 = s.heading;
          if (!s.arrived) { s.arrived = true; this.dockDust(s); }
        }
      }
      const t = Math.min(1, s.t), P = this.bez(s, t);
      let lift = 0, trail = 1;   // how far a wingman sits behind its leader: all of it on the approach, none on the apron
      if (D.phase !== 'park') {
        const P2 = this.bez(s, Math.min(1, t + 0.01)), yaw = Math.atan2(-(P2[0] - P[0]), -(P2[2] - P[2]));
        if (s.prevYaw !== null) { let dy = yaw - s.prevYaw; while (dy > Math.PI) dy -= TAU; while (dy < -Math.PI) dy += TAU; s.roll += (M.clamp(dy / Math.max(dt, 1e-3) * 2.5, -0.6, 0.6) - s.roll) * Math.min(1, dt * 2); }
        s.prevYaw = yaw; s.heading = yaw;
        if (D.phase === 'out') trail = 0;   // leaving, the wingmen keep their places beside the leader
      } else {
        const turn = Math.atan2(Math.sin(Math.PI - s.heading), Math.cos(Math.PI - s.heading));
        s.heading += turn * Math.min(1, dt * 1.2);
        const done = Math.min(1, Math.abs(Math.atan2(Math.sin(s.heading - D.h0), Math.cos(s.heading - D.h0))) / Math.PI);
        // the formation closes up beside the leader as it turns: behind it now would be inside the temple's hall
        trail = 1 - done;
        if (Math.hypot(s.off[0], s.off[2]) > 0.5) lift = 6 * Math.sin(Math.PI * done);   // a wingman rises over the leader while it turns
        s.roll += (0 - s.roll) * Math.min(1, dt * 2);
      }
      const c = Math.cos(s.heading), sn = Math.sin(s.heading);
      const bob = D.phase === 'park' ? 0.1 * Math.sin(s.age * 1.3) : Math.sin(s.age * 0.7) * 0.6;
      const ox = s.off[0], oz = s.off[2] * trail;
      s.pos = [P[0] + ox * c + oz * sn, P[1] + s.off[1] + bob + lift, P[2] - ox * sn + oz * c];
    }
    dockLeave(s) {
      const D = s.dock, dp = this.dockPoint();
      D.phase = 'out';
      s.A = s.B.slice(); s.C = [dp[0] + (s.B[0] - dp[0]) * 0.3, 104, dp[2] + 80]; s.B = [dp[0], 120, dp[2] + 220];
      s.t = 0; s.dur = Math.max(1, Math.hypot(s.B[0] - s.A[0], s.B[2] - s.A[2]) * 1.1 / Math.max(20, s.speed)); s.prevYaw = null;
      this.dockDust(s);
    }
    // the engines blow the dust off the apron as a craft settles or lifts off (nothing when nobody is near)
    dockDust(s) {
      const g = this.g, P = g.particles, dp = this.dockPoint(), fp = this.focus();
      if (!P || !dp || !fp || Math.hypot(dp[0] - fp[0], dp[2] - fp[2]) > 320) return;
      for (let k = 0; k < 22; k++) {
        const a = Math.random() * TAU, r = 3 + Math.random() * 7, x = s.pos[0] + Math.cos(a) * r, z = s.pos[2] + Math.sin(a) * r;
        P.spawn(x, dp[1] + 0.2, z, Math.cos(a) * 6, 0.6 + Math.random() * 1.2, Math.sin(a) * 6, { life: 0.8 + Math.random() * 0.6, size: 0.3 + Math.random() * 0.3, grav: -0.2, col: [0.72, 0.68, 0.6], drag: 1.5, grow: 1.2, collide: false });
      }
    }
    bez(s, t) { const u = 1 - t, A = s.A, B = s.B, C = s.C; return [u * u * A[0] + 2 * u * t * C[0] + t * t * B[0], u * u * A[1] + 2 * u * t * C[1] + t * t * B[1], u * u * A[2] + 2 * u * t * C[2] + t * t * B[2]]; }
    flyPath(s, dt) {
      if (s.dock) return this.flyDock(s, dt);
      s.t += dt / s.dur;
      if (s.t < 0) return;
      // a horizon flight just ends out there (faded out: no flash); the others jump away
      if (s.t >= 1 && s.horizon) { s.dead = true; return; }
      if (s.t >= 1 && !s.warpOut) { s.warpOut = true; s.wt = 0; this.flash(s, false); }
      const t = Math.min(1, s.t), P = this.bez(s, t), P2 = this.bez(s, Math.min(1, t + 0.01));
      const yaw = Math.atan2(-(P2[0] - P[0]), -(P2[2] - P[2]));
      if (s.prevYaw !== null) { let dy = yaw - s.prevYaw; while (dy > Math.PI) dy -= TAU; while (dy < -Math.PI) dy += TAU; s.roll += (M.clamp(dy / Math.max(dt, 1e-3) * 2.5, -0.6, 0.6) - s.roll) * Math.min(1, dt * 2); }
      s.prevYaw = yaw; s.heading = yaw;
      const c = Math.cos(yaw), sn = Math.sin(yaw);
      s.pos = [P[0] + s.off[0] * c + s.off[2] * sn, P[1] + s.off[1] + Math.sin(s.age * 0.7) * 0.6, P[2] - s.off[0] * sn + s.off[2] * c];
      if (!s.arrived) { s.arrived = true; s.wt = 0; this.flash(s, true); }
      if (s.warpOut) { s.wt += dt; const k = s.wt * s.wt * 260; s.pos[0] += -Math.sin(yaw) * k; s.pos[2] += -Math.cos(yaw) * k; if (s.wt > 0.7) s.dead = true; }
      else s.wt += dt;
    }
    flyCircle(s, dt, fp) {
      const g = this.g, C = s.circle;
      if (!s.arrived) { s.arrived = true; s.wt = 0; C.a = C.a0; this.flash(s, true); }
      s.wt += dt; C.a += dt * C.w;
      const target = [fp[0] + Math.cos(C.a) * C.r, C.h + Math.sin(s.age * 0.8) * 3, fp[2] + Math.sin(C.a) * C.r];
      if (!s.warpOut && (s.age > s.life || (!g.raidActive && s.age > 20))) { s.warpOut = true; s.wt = 0; this.flash(s, false); }
      const prev = s.pos;
      if (s.age < 0.05) s.pos = target; else { const k = Math.min(1, dt * 1.5); s.pos = [prev[0] + (target[0] - prev[0]) * k, prev[1] + (target[1] - prev[1]) * k, prev[2] + (target[2] - prev[2]) * k]; }
      const dx = s.pos[0] - prev[0], dz = s.pos[2] - prev[2];
      if (Math.abs(dx) + Math.abs(dz) > 1e-4) { const yaw = Math.atan2(-dx, -dz); let dy = yaw - s.heading; while (dy > Math.PI) dy -= TAU; while (dy < -Math.PI) dy += TAU; s.heading += dy * Math.min(1, dt * 4); s.roll += (M.clamp(dy * 3, -0.7, 0.7) - s.roll) * Math.min(1, dt * 3); }
      if (s.warpOut) { const k = s.wt * s.wt * 260; s.pos[0] += -Math.sin(s.heading) * k; s.pos[2] += -Math.cos(s.heading) * k; if (s.wt > 0.7) s.dead = true; }
    }
    dogfight(s, dt) {
      const g = this.g, ents = g.entities;
      if (!ents || s.warpOut || this.peace()) return;
      s.fire -= dt; if (s.fire > 0) return;
      let best = null, bd = 60 * 60;
      for (const m of ents.mobs) { if (m.dead || !m.def.hostile) continue; const d2 = (m.pos[0] - s.pos[0]) ** 2 + (m.pos[1] - s.pos[1]) ** 2 + (m.pos[2] - s.pos[2]) ** 2; if (d2 < bd) { bd = d2; best = m; } }
      if (!best) { s.fire = 0.5; return; }
      s.fire = 0.45 + Math.random() * 0.4;
      const o = [s.pos[0], s.pos[1] + 1, s.pos[2]], t = [best.pos[0] - o[0], best.pos[1] + best.h * 0.5 - o[1], best.pos[2] - o[2]], L = Math.hypot(t[0], t[1], t[2]) || 1;
      ents.bolts.push({ pos: o, vel: [t[0] / L * 90, t[1] / L * 90, t[2] / L * 90], dmg: 8, owner: s, friendly: true, life: 1.5, col: [0.4, 1, 0.6] });
      if (g.player && Math.hypot(o[0] - g.player.pos[0], o[2] - g.player.pos[2]) < 60) g.audio.play('laser');
    }
    flash(s, arrive) {
      const g = this.g, fp = this.focus() || s.pos;
      const d = Math.hypot(s.pos[0] - fp[0], s.pos[2] - fp[2]);
      if (d > 320) return;
      const f = [-Math.sin(s.heading), 0, -Math.cos(s.heading)];
      for (let k = 0; k < 26; k++) { const b = (Math.random() - (arrive ? 1 : 0)) * 30; g.particles.spawn(s.pos[0] + f[0] * b, s.pos[1] + 1 + (Math.random() - 0.5) * 2, s.pos[2] + f[2] * b, f[0] * (arrive ? 30 : 60), 0, f[2] * (arrive ? 30 : 60), { life: 0.35 + Math.random() * 0.3, size: 0.6 + Math.random() * 0.8, grav: 0, col: [0.7, 0.9, 1], emis: 1, drag: 3, collide: false }); }
      g.particles.spawn(s.pos[0], s.pos[1] + 1, s.pos[2], 0, 0, 0, { life: 0.35, size: 6, grav: 0, col: [0.8, 0.95, 1], emis: 1, collide: false, grow: 4 });
      if (d < 200) g.audio.play('warp');
    }
    exhaust(s, dist) {
      const g = this.g, m = s.d.meta;
      if (dist > 260 || s.t < 0 || !m) return;
      const c = Math.cos(s.heading), sn = Math.sin(s.heading), f = [-sn, -c];
      const sp = s.spd !== undefined ? s.spd : 40, hov = sp < 6;
      // ---- f-flow (R50-04): a contrail dies in 6 s (was 14), its points 2 m apart; the other smoke within 6 s (was 7); the
      // engine's keys, position and options kept on the craft (no arrays or records a frame)
      if (g.trails && !s.warpOut) {
        if (!s.tid) { s.tid = 'tr' + (Math.random() * 1e9 | 0); s.tk = m.exhaust.map((q, ei) => s.tid + ei); s.ep = [0, 0, 0]; s.eo = { thrust: 0, size: 0, col: null, minor: false, smokeLife: 0, smokeK: 0, smokeStep: 0, smokeMax: 0 }; }
        const O = s.eo, P3 = s.ep;
        O.thrust = hov ? 0.45 : 0.8; O.col = s.defender ? COL_DEF : hov ? COL_HOV : COL_RUN;
        O.smokeLife = s.contrail ? 6 : s.big ? 4.5 : 6; O.smokeK = s.contrail ? 1.6 : 1.15; O.smokeStep = s.contrail ? 2 : 1.1; O.smokeMax = s.contrail ? 180 : 160;
        for (let ei = 0; ei < m.exhaust.length; ei++) { const e = m.exhaust[ei]; P3[0] = s.pos[0] + e[0] * c + e[2] * sn; P3[1] = s.pos[1] + e[1]; P3[2] = s.pos[2] - e[0] * sn + e[2] * c; O.size = e[3] * (s.big ? 1.2 : 0.9); O.minor = ei > 1; g.trails.engine(s.tk[ei] || (s.tid + ei), P3, sp, O); }
      }
      // ---- f-flow end
      for (const e of m.exhaust) {
        if (Math.random() > 0.55) continue;
        const x = s.pos[0] + e[0] * c + e[2] * sn, z = s.pos[2] - e[0] * sn + e[2] * c;
        g.particles.spawn(x, s.pos[1] + e[1], z, -f[0] * 12, 0, -f[1] * 12, { life: 0.25 + Math.random() * 0.2, size: e[3] * (s.big ? 1.2 : 0.8), grav: 0, col: hov ? [1, 0.6, 0.28] : [0.5, 0.85, 1], emis: 1, drag: 3, grow: 0.8, collide: false });
      }
    }
    draw(r, E, layer) {
      const SS = this.g.starships;
      if (!this.ships.length || !SS) return;
      const cam = r.cam;
      let prog = null;
      for (const s of this.ships) {
        const d = s.d; if (!d.gpu || s.t < 0) continue;
        const al = s.alpha === undefined ? 1 : s.alpha;
        if (al < 0.02 || (al < 0.99 && (layer === 'opaque' || !SS.drawAlpha))) continue;
        if (al >= 0.99 && layer !== 'opaque' && !d.gpu.glass) continue;
        const m = d.meta, rad = Math.max(m.length, m.width, m.height) * 0.75;
        const dx = s.pos[0] - cam.x, dy = s.pos[1] - cam.y, dz = s.pos[2] - cam.z;
        if (dx * dx + dz * dz > 650 * 650) continue;
        if (!VR.mat4.boxInFrustum(r.planes, dx - rad, dy - rad, dz - rad, dx + rad, dy + rad, dz + rad)) continue;
        let stretch = 1;
        if (s.warpOut) stretch = 1 + s.wt * 14; else if (s.wt !== undefined && s.wt < 0.35) stretch = 1 + (0.35 - s.wt) * 20;
        const inst = { d, pos: [s.pos[0], s.pos[1] - m.height * 0.5, s.pos[2]], yaw: s.heading, pitch: 0, roll: s.roll, gear: 0 };
        // fading at the horizon: see-through in the translucent pass (its own depth written)
        if (al < 0.99) { if (prog) { SS.end(r, layer); prog = null; } SS.drawAlpha(r, E, inst, cam, al, { sky: 1, bl: [0, 0, 0] }); continue; }
        if (!prog) prog = SS.begin(r, E, layer);
        // (beyond 40 blocks the stand-in seats and the cabin inside the closed hull are not drawn: nobody sees them)
        const far = dx * dx + dy * dy + dz * dz > 1600;
        SS.drawOne(r, prog, inst, cam, layer, { sky: 1, bl: [0, 0, 0] }, stretch, false, layer === 'opaque' && far, far);
      }
      if (prog) SS.end(r, layer);
    }
    // v0.56.5 · Kapern. The owner, flying over the Sky Isles as two craft passed below: "i cant hijack the planes or one of
    // them". Now the Aktion (V) takes a passing craft when you are close to its hull (within HIJACK m along your look):
    // the same design becomes a ship of yours at the craft's pose, you sit at its controls, and it keeps flying at the
    // speed it had (the lever set to it); the traffic craft is gone, its wingmen fly on. The ship stays in the world.
    hijackable(eye, dir) {
      const SS = this.g.starships; if (!SS || !SS.inOcc || !VR.Ctx || !VR.Ctx.hullAlong) return null;
      if (SS.pilot || (this.g.gadgets && this.g.gadgets.riding)) return null;
      let best = null;
      for (const s of this.ships) {
        if (!s || s.dead || s.t < 0 || !s.d || !s.d.meta || !s.d.occ || !s.d.cells || (s.alpha !== undefined && s.alpha < 0.6) || s.warpOut) continue;
        const m = s.d.meta, dx = s.pos[0] - eye[0], dy = s.pos[1] - eye[1], dz = s.pos[2] - eye[2], rad = Math.max(m.length, m.width, m.height) * 0.6;
        if (dx * dx + dy * dy + dz * dz > (Traffic.HIJACK + rad) ** 2) continue;
        const I = { d: s.d, pos: [s.pos[0], s.pos[1] - m.height * 0.5, s.pos[2]], yaw: s.heading, kneel: 0 };
        const hd = VR.Ctx.hullAlong(eye, dir, Traffic.HIJACK, (x, y, z) => SS.inOcc(I, x, y, z), 0.25);
        if (hd !== null && hd !== undefined && (!best || hd < best.hd)) best = { s, hd };
      }
      return best;
    }
    hijack(s) {
      const g = this.g, SS = g.starships, p = g.player;
      if (!SS || !p || !s || s.dead || !s.d || !s.d.meta || !s.d.cells || SS.pilot) return null;
      const m = s.d.meta, key = 'tr-' + ((s.d.seed >>> 0).toString(36)) + '-' + Math.floor(this.time).toString(36);
      const ship = SS.spawn(s.d.seed, m.arch, s.d.palette || null, [s.pos[0], s.pos[1] - m.height * 0.5, s.pos[2]], s.heading, key);
      s.dead = true;
      SS.board(ship, p);
      const fl = ship.flight;
      if (fl && SS.pilot === ship) {
        const v = Math.max(0, s.speed || 0), b = fl.b, h = s.heading;
        if (b && b.vel) { b.vel[0] = -Math.sin(h) * v; b.vel[1] = 0; b.vel[2] = -Math.cos(h) * v; }
        fl.vF = v; fl.throttle = Math.max(0, Math.min(1, v / Math.max(1, fl.cruise || 40)));
        fl.holdAlt = ship.pos[1];
      }
      Traffic.stats.hijacked = (Traffic.stats.hijacked | 0) + 1;
      if (g.ui && g.ui.hint) g.ui.hint(T('g.tr.hijacked', { name: m.name || '' }, 'Gekapert: {name}'), 4500);
      return ship;
    }
    destroy() { this.ships = []; }
  }
  Traffic.HIJACK = 16;   // m: how far along your look a passing craft's hull may be for the Aktion to take it
  Traffic.stats = {};
  // (traffic.js loads before ctx.js: the Aktion's row is hooked in when the first Traffic is made)
  Traffic.hookCtx = () => {
    if (Traffic.__ctx || !(VR.Ctx && VR.Ctx.hooks && Array.isArray(VR.Ctx.hooks.near))) return;
    Traffic.__ctx = true;
    VR.Ctx.hooks.near.push((g, eye, dir) => {
      const Tr = g && g.traffic; if (!Tr || !Tr.hijackable || g.state !== 'play') return null;
      const b = Tr.hijackable(eye, dir); if (!b) return null;
      const t = Math.max(0, b.hd + 0.3);
      return { kind: 'hijack', name: b.s.d.meta.name || '', dist: b.hd, ang: 0, r: 0.3, reach: Traffic.HIJACK + 1, pos: [eye[0] + dir[0] * t, eye[1] + dir[1] * t, eye[2] + dir[2] * t], act: () => Tr.hijack(b.s) };
    });
  };
  VR.Traffic = Traffic;
})(VR);
