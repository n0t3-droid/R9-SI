// ============================================================================
// Deterministic low-allocation street-car movement, independent of world/render.
// Yaw 0 faces north (-Z), matching the player camera in R9-SI.
// ============================================================================
(function (VR) {
  'use strict';
  const MAX_SPEED = 30;
  const MIN_SPEED = -9;
  const MAX_DT = 0.08;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const finite = (n, fallback) => Number.isFinite(n) ? n : fallback;
  const inputAxis = (n) => Number.isFinite(n) ? clamp(n, -1, 1) : 0;

  function create(x, y, z, yaw) {
    return {
      x: finite(x, 0),
      y: finite(y, 0),
      z: finite(z, 0),
      yaw: finite(yaw, 0),
      speed: 0,
      steer: 0,
      grounded: true,
      bumped: false
    };
  }

  function step(car, input, dt, collision) {
    if (!car || typeof car !== 'object') return car;
    input = input && typeof input === 'object' ? input : {};
    dt = Number.isFinite(dt) ? clamp(dt, 0, MAX_DT) : 0;
    car.x = finite(car.x, 0);
    car.y = finite(car.y, 0);
    car.z = finite(car.z, 0);
    car.yaw = finite(car.yaw, 0);
    car.speed = clamp(finite(car.speed, 0), MIN_SPEED, MAX_SPEED);
    car.steer = clamp(finite(car.steer, 0), -1, 1);
    car.grounded = true;
    car.bumped = false;

    const throttle = inputAxis(input.throttle);
    const steer = inputAxis(input.steer);
    const handbrake = !!input.handbrake;
    const brake = !!input.brake || handbrake;

    if (throttle) {
      const reversingThroughZero = (throttle > 0 && car.speed < 0) || (throttle < 0 && car.speed > 0);
      const accel = reversingThroughZero ? 24 : (throttle > 0 ? 14 : 8);
      car.speed += throttle * accel * dt;
    } else if (Math.abs(car.speed) > 0) {
      const drag = 3.2 * dt;
      car.speed = Math.abs(car.speed) <= drag ? 0 : car.speed - Math.sign(car.speed) * drag;
    }
    if (brake && car.speed) {
      const force = (handbrake ? 36 : 24) * dt;
      car.speed = Math.abs(car.speed) <= force ? 0 : car.speed - Math.sign(car.speed) * force;
    }
    car.speed = clamp(car.speed, MIN_SPEED, MAX_SPEED);

    const steerBlend = Math.min(1, dt * 8);
    car.steer += (steer - car.steer) * steerBlend;
    const speedFactor = Math.min(1, Math.abs(car.speed) / 4);
    const turnBoost = handbrake ? 1.35 : 1;
    const reverse = car.speed < 0 ? -0.72 : 1;
    car.yaw -= car.steer * speedFactor * turnBoost * reverse * 1.7 * dt;

    const distance = car.speed * dt;
    const count = Math.max(1, Math.min(16, Math.ceil(Math.abs(distance) / 0.4)));
    const dx = -Math.sin(car.yaw) * distance / count;
    const dz = -Math.cos(car.yaw) * distance / count;
    const blocked = typeof collision === 'function' ? collision : null;
    for (let i = 0; i < count; i++) {
      const nx = car.x + dx, nz = car.z + dz;
      if (blocked && blocked(nx, nz, car.y)) {
        car.bumped = true;
        car.speed *= -0.12;
        if (Math.abs(car.speed) < 1) car.speed = 0;
        break;
      }
      car.x = nx;
      car.z = nz;
    }
    return car;
  }

  VR.CityCarPhysics = { MAX_SPEED, MIN_SPEED, MAX_DT, create, step };
})(window.VR || (window.VR = {}));
