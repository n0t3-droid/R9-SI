// ============================================================================
// 🎮 Gamepad (F5 · Steuerung): the standard layout read each frame, no DOM in
// the mapping itself (tested in node: test/pad_map.js).
//   sticks: left = walk (analog), right = look; a radial dead zone of 0.15
//   A jump · B sneak (menus: back) · X Aktion (V, ctx.js — e-ctx) · Y inventory · View map · Start pause (Escape) · D-pad down undo
//   LB / RB turn the hotbar · LT place (right button) · RT break (left button, held)
//   stick click sprint · R3 camera · D-pad: menu focus, and left / right turn the hotbar
//   in a ship (VR.game.flight) ship(polled) gives the ship's keys instead (input.js): see ship() below
// poll(list, prev) → { connected, index, id, move[x,y], look[x,y], down[], pressed[],
//   released[], physPressed[], mouseDown[3], mouseClicked[3], wheel, dpad[], menu[], buttons[] }
// stick(x, y, dz) · rumbleFor(fallBlocks) → { strong, weak, duration } | null
// navNearest(rects, cur, dir) → index of the button the focus moves to (or cur)
// vibrate(plan) plays the plan on the last connected pad that has an actuator
// ============================================================================
(function (VR) {
  'use strict';
  const DZ = 0.15;
  // button index → what it does: an action id (held and pressed), a physical key name, a mouse button, a wheel step,
  // a D-pad direction, or a menu key
  const MAP = {
    0: { act: 'jump', menu: 'ok' },
    1: { act: 'sneak', menu: 'back' },
    2: { act: 'veh' },   // e-ctx: the west face button is the Aktion (erlebnis §1)
    3: { act: 'inv' },
    4: { wheel: -1 },
    5: { wheel: 1 },
    6: { mouse: 2, trig: true },
    7: { mouse: 0, trig: true },
    8: { act: 'map' },
    9: { phys: 'Escape' },
    10: { act: 'sprint' },
    11: { act: 'cam' },
    12: { dpad: 'up' }, 13: { dpad: 'down', act: 'undo' }, 14: { dpad: 'left' }, 15: { dpad: 'right' },   // e-ctx: undo moved from X to the D-pad's down (menus: still a focus move)
  };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  function stick(x, y, dz) {
    const z = dz === undefined ? DZ : dz;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return [0, 0];
    const m = Math.hypot(x, y);
    if (m <= z || m === 0) return [0, 0];
    const r = Math.min(1, (m - z) / (1 - z));   // the magnitude after the dead zone, 0..1
    return [clamp(x * r / m, -1, 1), clamp(y * r / m, -1, 1)];
  }
  const isDown = (b) => !!b && (b.pressed === true || b.value > 0.5);
  function pickPad(list) {
    if (!list || typeof list.length !== 'number') return null;
    for (let i = 0; i < list.length; i++) {
      const g = list[i];
      if (g && g.connected !== false && Array.isArray(g.buttons)) return g;
    }
    return null;
  }
  // one frame of the pad: the state, with the edges (pressed / released / clicked / wheel / dpad / menu) since prev
  function poll(list, prev) {
    const g = pickPad(list);
    const out = { connected: false, index: -1, id: '', move: [0, 0], look: [0, 0], down: [], pressed: [], released: [], physPressed: [], mouseDown: [false, false, false], mouseClicked: [false, false, false], wheel: 0, dpad: [], menu: [], buttons: [] };
    if (!g) return out;
    const was = (prev && Array.isArray(prev.buttons)) ? prev.buttons : [];
    const ax = Array.isArray(g.axes) ? g.axes : [];
    out.connected = true; out.index = g.index === undefined ? 0 : g.index; out.id = String(g.id || '');
    out.move = stick(ax[0], ax[1]);
    out.look = stick(ax[2], ax[3]);
    const seen = new Set();
    for (let i = 0; i < g.buttons.length && i < 17; i++) {
      const on = isDown(g.buttons[i]);
      out.buttons[i] = on;
      const edge = on && !was[i];
      const fell = !on && !!was[i];
      const m = MAP[i];
      if (on) {
        if (m && m.act) { if (!seen.has(m.act)) { out.down.push(m.act); seen.add(m.act); } }
        if (m && m.mouse !== undefined) out.mouseDown[m.mouse] = true;
      }
      if (!m) continue;
      if (edge) {
        if (m.act) out.pressed.push(m.act);
        if (m.phys) out.physPressed.push(m.phys);
        if (m.mouse !== undefined) out.mouseClicked[m.mouse] = true;
        if (m.wheel) out.wheel += m.wheel;
        if (m.dpad) out.dpad.push(m.dpad);
        if (m.menu) out.menu.push(m.menu);
      }
      if (fell && m.act) out.released.push(m.act);
    }
    return out;
  }
  // 🚀 in a ship (flight.js asks for its keys by their default names): the left stick turns (A / D) and climbs or sinks
  // (Space / Shift), RT / LT the throttle (W / S), A boost (B), B hover (X), X gear (F), Y view (C), LB look back (Q),
  // the D-pad: up autopilot (G), down land / get out (V), left lights (L), right ramp (R); RB is the left mouse button
  // (the control you aim at, or the guns), R3 the middle one. Start and the look stick stay as they are (input.js).
  // out = { keys: [], mouse: [3] } is filled in place: no allocation per frame
  const SHIP_BTN = [[0, 'KeyB'], [1, 'KeyX'], [2, 'KeyF'], [3, 'KeyC'], [4, 'KeyQ'], [6, 'KeyS'], [7, 'KeyW'], [12, 'KeyG'], [13, 'KeyV'], [14, 'KeyL'], [15, 'KeyR']];
  const SHIP_STICK = 0.45;
  function ship(p, out) {
    const o = out || { keys: [], mouse: [false, false, false] };
    o.keys.length = 0; o.mouse[0] = false; o.mouse[1] = false; o.mouse[2] = false;
    if (!p || !p.connected) return o;
    const b = p.buttons || [], mx = p.move ? p.move[0] : 0, my = p.move ? p.move[1] : 0;
    if (mx < -SHIP_STICK) o.keys.push('KeyA'); else if (mx > SHIP_STICK) o.keys.push('KeyD');
    if (my < -SHIP_STICK) o.keys.push('Space'); else if (my > SHIP_STICK) o.keys.push('ShiftLeft');
    for (let i = 0; i < SHIP_BTN.length; i++) if (b[SHIP_BTN[i][0]]) o.keys.push(SHIP_BTN[i][1]);
    o.mouse[0] = !!b[5]; o.mouse[1] = !!b[11];
    return o;
  }
  // the rumble for a landing: nothing for a step, a firmer and longer buzz for a longer fall
  function rumbleFor(h) {
    if (!Number.isFinite(h) || h < 0.9) return null;
    const i = clamp((h - 0.9) / 5, 0.1, 1);
    return { strong: +(0.25 + 0.6 * i).toFixed(3), weak: +(0.15 + 0.5 * i).toFixed(3), duration: Math.round(80 + 120 * i) };
  }
  // the focus moves to the nearest rect in the pressed direction (a 45° cone); no candidate → stay
  function navNearest(rects, cur, dir) {
    if (!Array.isArray(rects) || !rects[cur]) return -1;
    const c = rects[cur], cx = c.x + c.w / 2, cy = c.y + c.h / 2;
    let best = cur, bs = Infinity;
    rects.forEach((r, j) => {
      if (j === cur) return;
      const dx = r.x + r.w / 2 - cx, dy = r.y + r.h / 2 - cy;
      const along = dir === 'right' ? dx : dir === 'left' ? -dx : dir === 'down' ? dy : dir === 'up' ? -dy : 0;
      const across = dir === 'right' || dir === 'left' ? Math.abs(dy) : Math.abs(dx);
      if (along <= 0 || across > along) return;
      const score = along + 2 * across;
      if (score < bs) { bs = score; best = j; }
    });
    return best;
  }
  let last = null;
  function vibrate(plan, index) {
    if (!plan || typeof navigator === 'undefined' || !navigator.getGamepads) return false;
    const list = navigator.getGamepads() || [];
    const g = (index !== undefined && list[index]) || pickPad(list);
    const a = g && g.vibrationActuator;
    if (!a || typeof a.playEffect !== 'function') return false;
    try { a.playEffect('dual-rumble', { startDelay: 0, duration: plan.duration, weakMagnitude: plan.weak, strongMagnitude: plan.strong }); last = g; return true; } catch (e) { return false; }
  }
  VR.Pad = { MAP, DZ, stick, poll, ship, rumbleFor, navNearest, vibrate, pickPad, last: () => last };
})(typeof VR !== 'undefined' ? VR : (self.VR = self.VR || {}));
