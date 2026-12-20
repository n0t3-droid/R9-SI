// Waypoints on Nova Haven's crescent and avenue (gen_city.js).
(function (VR) {
  'use strict';
  const lines = {
    start: ['Mara: Ivos Tram steht. Nimm das Coupé neben dir mit E.', 'Mara: Ivo’s tram is stranded. Press E beside the coupe.'],
    pickup: ['Ivo wartet am Crescent. Halte neben ihm.', 'Ivo is waiting on the Crescent. Stop beside him.'],
    delivery: ['Ivos Ersatzteil ist an Bord. Halte am Ende der Avenue.', 'Ivo’s spare part is aboard. Stop at the end of the avenue.'],
    choice: ['Funk: Wer bekommt das Ersatzteil? 1 Viertel · 2 Stadtwache · 3 Crew', 'Radio: Who gets the part? 1 Neighborhood · 2 City watch · 3 Crew'],
    neighborhood: ['Auftrag beendet. Das Viertel hat das Ersatzteil.', 'Job complete. The neighborhood has the spare part.'],
    'city-watch': ['Auftrag beendet. Die Stadtwache hat das Ersatzteil.', 'Job complete. City watch has the spare part.'],
    keep: ['Auftrag beendet. Deine Crew behält das Ersatzteil.', 'Job complete. Your crew keeps the spare part.']
  };
  const stops = {findIvo: {x: 0.5, z: -64, name: 'Ivo · Crescent'}, avenue: {x: 2, z: -99, name: 'Avenue · Funkstation', en: 'Avenue · Radio station'}};
  const choices = [['Digit1', 'neighborhood'], ['Digit2', 'city-watch'], ['Digit3', 'keep']];
  class AfterlineMission {
    constructor(game, meta) {
      this.game = game;
      this.nextMarkerUpdate = 0;
      this.meta = meta;
      meta.afterline = VR.AfterlineState.normalize(meta.afterline, meta.seed);
      this.timer = 0;
    }
    target() {
      if (this.meta.guest || (this.meta.dim && this.meta.dim !== 'overworld')) return null;
      const stage = this.meta.afterline.stage;
      if (stage === 'find-ivo') return stops.findIvo;
      if (stage === 'escape' || stage === 'choose') return stops.avenue;
      return null;
    }
    drawMarker(r, cam) {
      const now = performance.now();
      if (now < this.nextMarkerUpdate) return;
      this.nextMarkerUpdate = now + 90;
      const target = this.target(), g = this.game, vp = r.viewProj;
      if (!target || !vp || g.hideHud || g.photo || g.ui.blocking) {
        if (this.marker) this.marker.hidden = true;
        return;
      }
      const x = target.x - cam.x, z = target.z - cam.z;
      const y = (g.world.isLoaded(target.x, target.z) ? g.world.topAt(Math.floor(target.x), Math.floor(target.z)) : 80) + 3 - cam.y;
      const w = vp[3]*x + vp[7]*y + vp[11]*z + vp[15];
      const px = (vp[0]*x + vp[4]*y + vp[8]*z + vp[12]) / w;
      const py = (vp[1]*x + vp[5]*y + vp[9]*z + vp[13]) / w;
      if (w <= 0.1 || Math.abs(px) > 1 || Math.abs(py) > 1) {
        if (this.marker) this.marker.hidden = true;
        return;
      }
      if (!this.marker) {
        this.marker = document.createElement('span');
        this.marker.style.cssText = 'position:absolute;pointer-events:none;transform:translate(-50%,-100%);background:#10262e;color:#ffe9a7;border:1px solid #ffc657;border-radius:8px;padding:3px 8px;white-space:nowrap';
        document.getElementById('hud').appendChild(this.marker);
      }
      const name = target.en && VR.I18N ? VR.I18N.tx('afterline.avenue', null, target.name, target.en) : target.name;
      this.marker.textContent = '◆ ' + name + ' · ' + Math.round(Math.hypot(x,z)) + ' m';
      this.marker.style.left = (50 + px * 50) + '%';
      this.marker.style.top = (50 - py * 50) + '%';
      this.marker.hidden = false;
    }
    destroy() {
      if (this.marker) this.marker.remove();
    }
    event(type, choice) {
      this.meta.afterline = VR.AfterlineState.reduce(this.meta.afterline, {type, choice});
      this.timer = 0;
    }
    enter() {
      if (this.meta.afterline.stage === 'take-car') this.event('carEntered');
    }
    say(id, extra) {
      const [de, en] = lines[id];
      const message = VR.I18N ? VR.I18N.tx('afterline.radio.' + id, null, de, en) : de;
      this.game.ui.hint(message + (extra || ''), 4200);
    }
    tick(dt, car, riding, input) {
      const stage = this.meta.afterline.stage;
      if (stage === 'complete' || (this.game.meta && this.game.meta.dim && this.game.meta.dim !== 'overworld')) return;
      if (stage === 'choose' && riding && input) {
        for (const [key, choice] of choices) {
          if (input.hit(key)) { this.event('choice', choice); this.say(choice); return; }
        }
      }
      this.timer -= dt;
      if (this.timer > 0) return;
      this.timer = 2.5;
      if (!riding) { this.say('start'); return; }
      if (stage === 'choose') { this.say('choice'); return; }
      const pickup = stage === 'find-ivo';
      const target = this.target();
      if (!target) return;
      const dx = target.x - car.x, dz = target.z - car.z;
      const distance = Math.hypot(dx, dz);
      if (distance <= 7 && Math.abs(car.speed) <= 2) {
        this.event(pickup ? 'packageSecured' : 'delivered');
        this.say(pickup ? 'delivery' : 'choice');
        return;
      }
      const heading = ['N','NE','E','SE','S','SW','W','NW'][(Math.round(Math.atan2(dx,-dz) * 4 / Math.PI) + 8) % 8];
      this.say(pickup ? 'pickup' : 'delivery', ' · ' + heading + ' ' + Math.round(distance) + ' m');
    }
  }
  VR.AfterlineMission = AfterlineMission;
})(VR);
