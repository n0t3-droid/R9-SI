'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const VR = {
  CityCarPhysics: null,
  PHYS: {
    overlaps(get, x0, y0, z0, x1, y1, z1) {
      const minX = Math.floor(x0), maxX = Math.floor(x1 - 1e-6);
      const minY = Math.floor(y0), maxY = Math.floor(y1 - 1e-6);
      const minZ = Math.floor(z0), maxZ = Math.floor(z1 - 1e-6);
      for (let y = minY; y <= maxY; y++) for (let z = minZ; z <= maxZ; z++) for (let x = minX; x <= maxX; x++) if (get(x, y, z)) return true;
      return false;
    }
  }
};
const context = { window: { VR }, VR, console, Math, Number, Object, Array, String };
vm.runInNewContext(fs.readFileSync('src/main/citycar_physics.js', 'utf8'), context, { filename: 'citycar_physics.js' });
vm.runInNewContext(fs.readFileSync('src/main/citycars.js', 'utf8'), context, { filename: 'citycars.js' });

function fixture(raw) {
  const blocks = new Set();
  const world = {
    isLoaded() { return true; },
    topAt() { return 5; },
    getBlock(x, y, z) { return blocks.has(`${x},${y},${z}`) || y < 0 ? 1 : 0; },
    nbFn() { return () => 0; }
  };
  const player = {
    pos: [0.5, 6, 0.5], vel: [0, 0, 0], yaw: 0, pitch: 0, flying: false, target: null, breaking: null,
    teleport(x, y, z) { this.pos = [x, y, z]; this.vel = [0, 0, 0]; return true; }
  };
  const game = {
    world, player, camMode: 1, settings: { renderDist: 8 },
    gadgets: { riding: null },
    ui: { hint() {} },
    audio: { play() {} }
  };
  const meta = { afterlineVehicle: raw };
  return { game, meta, blocks };
}
function input({ hits = [], down = [] } = {}) {
  return { hit: (k) => hits.includes(k), down: (k) => down.includes(k), padMove: { fwd: 0, str: 0 }, mouse: { dx: 0, dy: 0 }, captured: false, sensitivity: 0.0024 };
}

let f = fixture(null);
let cars = new VR.CityCars(f.game, f.meta);
assert.ok(cars.car && Number.isFinite(cars.car.x), 'a new story world receives a parked coupe');
assert.equal(cars.enter(), true, 'the nearby coupe can be entered');
assert.equal(f.game.gadgets.riding.type, 'citycar', 'entering a coupe integrates with the existing vehicle state');
cars.drive(0.016, input(), false); // discard the interaction key for this entry frame
const before = cars.car.z;
cars.drive(0.08, input({ down: ['KeyW'] }), false);
assert.ok(cars.car.z < before, 'W accelerates the car forward');
const camera = cars.vehicleCam({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 1, far: 100 });
assert.ok(camera && camera.fixed && Number.isFinite(camera.x), 'occupied coupe supplies a bounded follow camera');

const saved = {};
cars.save(saved);
assert.ok(saved.afterlineVehicle && Number.isFinite(saved.afterlineVehicle.z), 'car position is serialized into world metadata');
const restored = new VR.CityCars(f.game, saved);
assert.equal(restored.car.z, saved.afterlineVehicle.z, 'saved car position reloads');

cars.drive(0.016, input({ hits: ['KeyE'] }), false);
assert.equal(f.game.gadgets.riding, null, 'E safely exits and clears vehicle control');
assert.ok(Number.isFinite(f.game.player.pos[0]) && Number.isFinite(f.game.player.pos[2]), 'exit position remains finite');
assert.equal(cars.vehicleCam({ x: 0, y: 0, z: 0 }), null, 'camera falls back after leaving the coupe');

const corrupt = new VR.CityCars(f.game, { afterlineVehicle: { x: NaN, y: Infinity, z: 'bad', yaw: Infinity, speed: 999 } });
assert.ok([corrupt.car.x, corrupt.car.y, corrupt.car.z, corrupt.car.yaw, corrupt.car.speed].every(Number.isFinite), 'malformed save coordinates normalize safely');
assert.ok(Math.abs(corrupt.car.speed) <= VR.CityCarPhysics.MAX_SPEED, 'malformed speed is clamped');

f = fixture(null);
cars = new VR.CityCars(f.game, f.meta);
cars.enter();
for (let z = -9; z < 2; z++) for (let x = -3; x < 4; x++) f.blocks.add(`${x},6,${z}`);
assert.equal(cars.exit(), false, 'exit refuses a blocked or unloaded candidate instead of teleporting through geometry');
assert.equal(f.game.gadgets.riding.type, 'citycar', 'a failed dismount keeps the player in control');
cars.destroy();
assert.equal(f.game.gadgets.riding, null, 'teardown releases vehicle ownership');

f = fixture(null);
f.meta.experience = 'afterline';
f.meta.guest = true;
assert.equal(new VR.CityCars(f.game, f.meta).mission, null, 'guests cannot advance the host mission');
console.log('ALL OK');
