// ============================================================================
// AFTERLINE's grounded courier coupe. It reuses R9-SI's world collision,
// player, voxel model and vehicle-control state; no external assets or services.
// ============================================================================
(function (VR) {
  'use strict';
  const PH = VR.PHYS, M = VR.M, TAU = Math.PI * 2;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const finite = (n, fallback) => Number.isFinite(n) ? n : fallback;
  const wrap = (n) => { n %= TAU; if (n > Math.PI) n -= TAU; if (n < -Math.PI) n += TAU; return n; };
  const carText = (key, de, en) => VR.I18N && VR.I18N.tx ? VR.I18N.tx(key, null, de, en) : de;

  class CityCars {
    constructor(game, meta) {
      this.g = game;
      this.meta = meta || game.meta || {};
      this.time = 0;
      this.hintT = 0;
      this.skipInputOnce = false;
      this.controls = { throttle: 0, steer: 0, brake: false, handbrake: false };
      this.cameraYaw = game.player ? game.player.yaw : 0;
      this.cameraPitch = -0.16;
      this.drawPos = [0, 0, 0]; this.riderPos = [0, 0, 0];
      this.drawLight = { sky: 1, bl: [0, 0, 0] };
      this.car = this.normalize(this.meta.afterlineVehicle, this.spawnPoint());
      this.car.rider = false;
      this.mission = this.meta.experience === 'afterline' && !this.meta.guest ? new VR.AfterlineMission(game, this.meta) : null;
      if (!this.meta.afterlineVehicle) this.save(this.meta);
    }
    spawnPoint() {
      const g = this.g, p = g.player, w = g.world;
      const yaw = finite(p && p.yaw, 0), x = finite(p && p.pos && p.pos[0], 0) - Math.sin(yaw) * 2.8, z = finite(p && p.pos && p.pos[2], 0) - Math.cos(yaw) * 2.8;
      const loaded = !!(w && w.isLoaded && w.isLoaded(x, z));
      const y = loaded && w.topAt ? w.topAt(Math.floor(x), Math.floor(z)) + 1 : finite(p && p.pos && p.pos[1], 6);
      return { x, y, z, yaw };
    }
    normalize(raw, spawn) {
      raw = raw && typeof raw === 'object' ? raw : {};
      const fallback = spawn || { x: 0, y: 1, z: 0, yaw: 0 };
      const coordinate = (n, d) => Number.isFinite(n) && Math.abs(n) <= 100000 ? n : d;
      const car = VR.CityCarPhysics.create(coordinate(raw.x, fallback.x), coordinate(raw.y, fallback.y), coordinate(raw.z, fallback.z), wrap(coordinate(raw.yaw, fallback.yaw)));
      car.speed = clamp(finite(raw.speed, 0), VR.CityCarPhysics.MIN_SPEED, VR.CityCarPhysics.MAX_SPEED);
      car.steer = clamp(finite(raw.steer, 0), -1, 1);
      return car;
    }
    get occupied() { return !!(this.g.gadgets && this.g.gadgets.riding && this.g.gadgets.riding.type === 'citycar' && this.g.gadgets.riding.car === this.car); }
    near() {
      const p = this.g.player, c = this.car;
      if (!p || !p.pos) return false;
      const dx = p.pos[0] - c.x, dy = p.pos[1] - c.y, dz = p.pos[2] - c.z;
      return dx * dx + dz * dz <= 3.3 * 3.3 && Math.abs(dy) <= 3.2;
    }
    preUpdate(dt, input, blocked) {
      this.time += dt;
      if (this.mission && !blocked && !this.occupied) this.mission.tick(dt, this.car, false, input);
      if (this.occupied || blocked || !input || !input.hit('KeyE')) return false;
      if (this.near()) return this.enter();
      return false;
    }
    enter() {
      const g = this.g, p = g.player, gad = g.gadgets;
      if (!p || !gad || gad.riding || !this.near() || !this.loaded(this.car.x, this.car.z)) return false;
      gad.riding = { type: 'citycar', car: this.car };
      this.car.rider = true;
      p.flying = false; p.target = null; p.breaking = null; p.yaw = this.car.yaw;
      p.pos[0] = this.car.x; p.pos[1] = this.car.y + 0.35; p.pos[2] = this.car.z;
      p.vel[0] = 0; p.vel[1] = 0; p.vel[2] = 0; p.fallStart = null; p.onGround = true;
      this.cameraYaw = this.car.yaw; this.cameraPitch = -0.16; this.skipInputOnce = true;
      if (g.audio) g.audio.play('click');
      if (g.ui && g.ui.hint) g.ui.hint(carText('g.car.driveHint', 'WASD fahren · Leertaste Handbremse · E aussteigen', 'WASD drive · Space handbrake · E exit'), 3000);
      if (this.mission) this.mission.enter();
      if (g.afterline && g.afterline.onEnterCar) g.afterline.onEnterCar();
      return true;
    }
    exit() {
      const g = this.g, p = g.player, gad = g.gadgets, c = this.car;
      if (!this.occupied || !p || !gad) return false;
      const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), rx = cy, rz = -sy;
      const spots = [
        [c.x + rx * 1.35, c.y, c.z + rz * 1.35],
        [c.x - rx * 1.35, c.y, c.z - rz * 1.35],
        [c.x + sy * 1.9, c.y, c.z + cy * 1.9],
        [c.x - sy * 1.9, c.y, c.z - cy * 1.9]
      ];
      let chosen = null;
      for (const s of spots) if (this.playerSpaceClear(s[0], s[1], s[2])) { chosen = s; break; }
      if (!chosen) {
        if (g.ui && g.ui.hint) g.ui.hint(carText('g.car.exitBlocked', 'Kein sicherer Platz zum Aussteigen', 'No safe place to exit'), 1800);
        return false;
      }
      gad.riding = null; c.rider = false;
      p.teleport(chosen[0], chosen[1], chosen[2]); p.yaw = c.yaw; p.pitch = 0; p.onGround = true;
      if (g.ui && g.ui.hint) g.ui.hint(carText('g.car.enterHint', 'E · Coupé fahren', 'E · enter coupe'), 1800);
      if (g.afterline && g.afterline.onExitCar) g.afterline.onExitCar();
      return true;
    }
    loaded(x, z) { const w = this.g.world; return !!(w && w.isLoaded && w.isLoaded(x, z)); }
    playerSpaceClear(x, y, z) {
      const w = this.g.world;
      if (!this.loaded(x, z)) return false;
      const get = (bx, by, bz) => w.getBlock(bx, by, bz);
      return !PH.overlaps(get, x - 0.3, y, z - 0.3, x + 0.3, y + 1.8, z + 0.3, w.nbFn && w.nbFn());
    }
    blockedAt(x, z, y) {
      const w = this.g.world;
      if (!this.loaded(x, z)) return true;
      const a = Math.abs(Math.cos(this.car.yaw)), b = Math.abs(Math.sin(this.car.yaw));
      const hx = 0.88 * a + 1.58 * b, hz = 0.88 * b + 1.58 * a;
      const get = (bx, by, bz) => w.getBlock(bx, by, bz);
      return PH.overlaps(get, x - hx, y + 0.08, z - hz, x + hx, y + 1.35, z + hz, w.nbFn && w.nbFn());
    }
    drive(dt, input, blocked) {
      const g = this.g, p = g.player, c = this.car;
      if (!this.occupied || !p) return;
      if (this.mission && !blocked) this.mission.tick(dt, c, true, input);
      if (this.skipInputOnce) { this.skipInputOnce = false; this.syncPlayer(); return; }
      if (!blocked && input.hit('KeyE')) { this.exit(); return; }
      if (!blocked && input.captured) {
        this.cameraYaw = wrap(this.cameraYaw - input.mouse.dx * input.sensitivity);
        this.cameraPitch = clamp(this.cameraPitch - input.mouse.dy * input.sensitivity * (input.invertY ? -1 : 1), -0.65, 0.25);
      }
      const down = (key) => !blocked && input.down(key);
      const pm = !blocked && input.padMove ? input.padMove : null;
      const touch = !blocked && input.touchMove ? input.touchMove : null;
      const fwd = Math.max(down('KeyW') || down('ArrowUp') ? 1 : 0, pm ? pm.fwd : 0, touch ? touch.fwd : 0);
      const rev = Math.max(down('KeyS') || down('ArrowDown') ? 1 : 0, pm ? -pm.fwd : 0, touch ? -touch.fwd : 0);
      const right = Math.max(down('KeyD') || down('ArrowRight') ? 1 : 0, pm ? pm.str : 0, touch ? touch.str : 0);
      const left = Math.max(down('KeyA') || down('ArrowLeft') ? 1 : 0, pm ? -pm.str : 0, touch ? -touch.str : 0);
      const ctrl = this.controls;
      ctrl.throttle = fwd - rev; ctrl.steer = right - left;
      ctrl.handbrake = down('Space') || down('ShiftLeft') || down('ShiftRight'); ctrl.brake = ctrl.handbrake || down('ControlLeft') || down('ControlRight');
      const oldX = c.x, oldZ = c.z;
      VR.CityCarPhysics.step(c, ctrl, dt, (x, z, y) => this.blockedAt(x, z, y));
      const w = g.world;
      if (w && w.isLoaded(c.x, c.z) && w.topAt) {
        const floor = w.topAt(Math.floor(c.x), Math.floor(c.z)) + 1;
        if (Math.abs(floor - c.y) <= 1) c.y = floor;
      }
      this.syncPlayer();
      if (c.bumped && (oldX !== c.x || oldZ !== c.z) && g.afterline && g.afterline.onCarBump) g.afterline.onCarBump();
      if (c.bumped && g.audio) g.audio.play('hurt');
    }
    syncPlayer() {
      const p = this.g.player, c = this.car;
      p.pos[0] = c.x; p.pos[1] = c.y + 0.35; p.pos[2] = c.z;
      p.vel[0] = 0; p.vel[1] = 0; p.vel[2] = 0;
      p.yaw = c.yaw; p.flying = false; p.onGround = true; p.fallStart = null;
      p.target = null; p.breaking = null;
    }
    vehicleCam(cam) {
      if (!this.occupied) return null;
      const g = this.g, c = this.car, mode = g.camMode | 0;
      if (mode === 0) {
        cam.x = c.x - Math.sin(c.yaw) * 0.25; cam.y = c.y + 1.08; cam.z = c.z - Math.cos(c.yaw) * 0.25;
        cam.yaw = c.yaw; cam.pitch = this.cameraPitch; cam.roll = 0; cam.fixed = true;
        return cam;
      }
      const yaw = mode === 2 ? this.cameraYaw + Math.PI : this.cameraYaw;
      const dist = mode === 2 ? 7.5 : 5.2;
      cam.x = c.x + Math.sin(yaw) * dist; cam.y = c.y + 2.7; cam.z = c.z + Math.cos(yaw) * dist;
      cam.yaw = yaw; cam.pitch = this.cameraPitch; cam.roll = 0; cam.fixed = true;
      return cam;
    }
    draw(r, E, cam) {
      const g = this.g, ents = g.entities, c = this.car;
      if (!ents || !r || !r.gl) return;
      if (this.mission) this.mission.drawMarker(r, cam);
      const dx = c.x - cam.x, dy = c.y - cam.y, dz = c.z - cam.z;
      if (dx * dx + dz * dz > 130 * 130) return;
      if (VR.mat4 && VR.mat4.boxInFrustum && !VR.mat4.boxInFrustum(r.planes, dx - 2, dy - 0.2, dz - 2, dx + 2, dy + 2, dz + 2)) return;
      const model = VR.getVoxModel(r.gl, 'city_coupe');
      if (!model) return;
      const p = ents.beginVox(r, E), light = this.drawLight, lv = g.world.getLight(Math.floor(c.x), Math.floor(c.y + 0.7), Math.floor(c.z));
      light.sky = (lv >>> 12) / 15; light.bl[0] = ((lv >> 8) & 15) / 15; light.bl[1] = ((lv >> 4) & 15) / 15; light.bl[2] = (lv & 15) / 15;
      const pos = this.drawPos; pos[0] = c.x; pos[1] = c.y; pos[2] = c.z;
      ents.drawModel(r, p, model, pos, cam, c.yaw, null, light, {});
      if (c.rider && g.camMode !== 0 && g.gadgets && g.gadgets.drawRider) { const rp = this.riderPos; rp[0] = c.x; rp[1] = c.y + 0.72; rp[2] = c.z; g.gadgets.drawRider(r, p, rp, cam, c.yaw, light, 0); }
    }
    save(meta) {
      const m = meta || this.meta, c = this.car;
      if (!m) return;
      if (this.mission) m.afterline = this.meta.afterline;
      m.afterlineVehicle = { v: 1, x: finite(c.x, 0), y: finite(c.y, 1), z: finite(c.z, 0), yaw: wrap(finite(c.yaw, 0)), speed: 0, steer: 0 };
    }
    destroy() {
      if (this.mission) this.mission.destroy();
      if (this.g && this.g.gadgets && this.occupied) this.g.gadgets.riding = null;
      if (this.car) this.car.rider = false;
      this.g = null;
    }
  }
  VR.CityCars = CityCars;
})(VR);
