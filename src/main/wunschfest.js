// ============================================================================
// Ein Fest für dich · the festival as a gift (v0.72), the first thing warmth buys (waerme.js, 40 ♥). Every village holds
// its Lantern Festival every third evening (festival.js: the dance round the well, the music, the sky lanterns, the
// fireworks). Warmth asks it for one more — tonight, or tomorrow evening when tonight's hour has passed — and they hold it
// for you: when it opens, one of them says whom it is for, and through the evening the people who like you come by
// with a warm word, one at a time, while you are at the square.
//   start(g, vil)  'now' · 'tonight' · 'tomorrow' (paid) · 'busy' (a festival night already) · 'poor' · 'none'
//   kept           vil.st.festWish (the day), vil.st.festFor (your name) — a reload keeps the wish
// festival.js's festivalDay is wrapped: the wished day is a festival day.
// ============================================================================
(function (VR) {
  'use strict';
  const T = (k, v, fb) => (VR.I18N ? VR.I18N.t(k, v, fb) : (fb !== undefined ? fb : k)), TL = (k) => (VR.I18N && VR.I18N.list ? VR.I18N.list(k) : []);
  const F = VR.Wunschfest = {};
  F.COST = 40; F.LATE = 14000; F.GAP = 7;
  // (v0.73: in the language of your talks with them — sprache_game.js)
  const pick = (k, v) => {
    const f = () => { const A = TL(k); let s = A.length ? A[Math.floor(Math.random() * A.length)] : ''; for (const q in v || {}) s = s.split('{' + q + '}').join(v[q]); return s; };
    const SG = VR.SpracheGame; return SG && SG.inLang ? SG.inLang(SG.myLang(), f) : f();
  };
  const pname = (g) => { const n = g.settings && g.settings.playerName; return n && String(n).trim() ? String(n).trim().slice(0, 24) : T('g.talk.traveler'); };
  // the wished day is a festival day (festival.js)
  const Vs = VR.Villages;
  if (Vs && Vs.prototype.festivalDay && !Vs.prototype.festivalDay.__wish) {
    const base = Vs.prototype.festivalDay;
    Vs.prototype.festivalDay = function (vil) { const day = (this.g.env && this.g.env.day) || 0; if (vil && vil.st && vil.st.festWish === day) return true; return base.call(this, vil); };
    Vs.prototype.festivalDay.__wish = true;
  }
  F.start = function (g, vil) {
    const V = g.villages;
    if (!vil || !vil.plan || !vil.plan.plaza || !V) return 'none';
    const day = (g.env.day || 0), tod = g.env.timeOfDay % 24000;
    const wishDay = tod < F.LATE ? day : day + 1;
    if ((vil.st.festWish | 0) >= day && vil.st.festWish !== undefined) return 'busy';
    if (V.festivalDay && V.festivalDay(vil) && tod < F.LATE) return 'busy';
    if (!(VR.Waerme && VR.Waerme.spend(g, F.COST))) return 'poor';
    vil.st.festWish = wishDay; vil.st.festFor = pname(g); vil.st.festThanked = [];
    return wishDay > day ? 'tomorrow' : V.festivalOn && V.festivalOn(vil, tod) ? 'now' : 'tonight';
  };
  // every frame (sprache_game.js tick): the dedication when it opens, then one warm word every 7 s from one who likes you
  F.tick = function (g, dt) {
    const V = g.villages; if (!V || !V.known || !V.festivalOn) return;
    const day = g.env.day || 0, tod = g.env.timeOfDay % 24000, p = g.player.pos;
    for (const vil of V.known.values()) {
      const st = vil.st; if (!vil.active || !st || st.festWish !== day || !V.festivalOn(vil, tod)) continue;
      const pz = vil.plan.plaza; if (Math.hypot(p[0] - pz.x, p[2] - pz.z) > 40) continue;
      const pn = st.festFor || pname(g);
      if (st.festSaid !== day) {
        const who = vil.agents.find((a) => a.elder && a.pose !== 'sleep') || vil.agents.find((a) => a.role === 'mayor') || vil.agents.find((a) => !a.kid && a.pose !== 'sleep');
        if (who) { st.festSaid = day; const line = pick('g.wfest.dedicate', { p: pn }); who.say(line, 6); if (g.ui && g.ui.chatLine) g.ui.chatLine('🏮 ' + who.p.name + ': ' + line, '#ffd38a'); }
        F.t = 0; continue;
      }
      F.t = (F.t || 0) + dt; if (F.t < F.GAP) continue; F.t = 0;
      const done = st.festThanked || (st.festThanked = []);
      let best = null, bd = 24 * 24;
      for (const a of vil.agents) {
        if (a.pose === 'sleep' || a.bubble || done.indexOf(a.p.id) >= 0 || !a.dr || (a.dr.W.you || 0) < 0.12) continue;
        const d2 = (a.pos[0] - p[0]) ** 2 + (a.pos[2] - p[2]) ** 2; if (d2 < bd) { bd = d2; best = a; }
      }
      if (!best) continue;
      done.push(best.p.id);
      best.say(pick('g.wfest.thanksYou', { p: pn }), 4.5); best.waveT = 1.4; best.lookAt = [p[0], p[1] + 1.5, p[2]];
      if (best.dr) { best.dr.m = Math.min(1, best.dr.m + 0.04); }
      if (V.hearts) V.hearts(best);
    }
  };
})(VR);
