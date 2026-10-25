'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = { window: { VR: {} } };
vm.runInNewContext(fs.readFileSync('src/main/citycar_physics.js', 'utf8'), context, { filename: 'citycar_physics.js' });
const P = context.window.VR.CityCarPhysics;
assert.ok(P, 'city-car physics is loaded');
const clear = () => false;

let car = P.create(0, 0, 0, 0);
for (let i = 0; i < 120; i++) P.step(car, { throttle: 1 }, 1 / 60, clear);
assert.ok(car.speed > 10 && car.speed < 32, 'throttle accelerates into a bounded cruise speed');
assert.ok(car.z < 0, 'yaw zero drives along the negative z road axis');
for (let i = 0; i < 500; i++) P.step(car, { throttle: 1 }, 1 / 60, clear);
assert.ok(car.speed <= P.MAX_SPEED, 'forward speed has a hard cap');

let reverse = P.create(0, 0, 0, 0);
for (let i = 0; i < 120; i++) P.step(reverse, { throttle: -1 }, 1 / 60, clear);
assert.ok(reverse.speed < 0 && reverse.speed >= P.MIN_SPEED, 'reverse has a slower hard cap');
assert.ok(reverse.z > 0, 'reverse travels in the opposite direction');

let braking = P.create(0, 0, 0, 0);
for (let i = 0; i < 100; i++) P.step(braking, { throttle: 1 }, 1 / 60, clear);
const beforeBrake = braking.speed;
for (let i = 0; i < 15; i++) P.step(braking, { brake: true }, 1 / 60, clear);
assert.ok(braking.speed < beforeBrake, 'brake reduces forward speed');

let lowTurn = P.create(0, 0, 0, 0);
lowTurn.speed = 1;
P.step(lowTurn, { steer: -1 }, 0.08, clear);
let highTurn = P.create(0, 0, 0, 0);
highTurn.speed = 20;
P.step(highTurn, { steer: -1 }, 0.08, clear);
assert.ok(Math.abs(highTurn.yaw) > Math.abs(lowTurn.yaw), 'steering authority grows with speed');

let blocked = P.create(0, 0, 0, 0);
blocked.speed = 18;
P.step(blocked, { throttle: 1 }, 0.08, () => true);
assert.equal(blocked.x, 0);
assert.equal(blocked.z, 0, 'a blocked road prevents movement through the wall');
assert.ok(Math.abs(blocked.speed) < 18, 'impact sheds speed');
assert.equal(blocked.bumped, true);

let hugeDt = P.create(0, 0, 0, 0);
P.step(hugeDt, { throttle: 1, steer: 1 }, 1000, clear);
assert.ok(Number.isFinite(hugeDt.x) && Number.isFinite(hugeDt.z) && Number.isFinite(hugeDt.yaw));
assert.ok(hugeDt.speed <= P.MAX_SPEED, 'large frame deltas stay bounded');

let invalid = P.create(NaN, Infinity, 0, NaN);
P.step(invalid, { throttle: NaN, steer: Infinity }, 0.08, clear);
assert.ok([invalid.x, invalid.y, invalid.z, invalid.yaw, invalid.speed].every(Number.isFinite), 'invalid state and input cannot poison the simulation');
assert.equal(P.step(invalid, {}, -1, clear), invalid, 'the stepper reuses the car object');

console.log('ALL OK');
