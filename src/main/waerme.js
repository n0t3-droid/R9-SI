// ============================================================================
// Wärme · warmth (v0.72): the good you do in this world, as points. Not a count of nice words: the measure is how much
// better a person is after what you did. wb(d) is their wellbeing (drives.js: mood m weighs 0.6, the four needs —
// rested e, fed f, company s, the new n — 0.1 each), and a deed gives 60 points per whole of wellbeing it adds:
// a hungry one fed ≈ 9, a sad one comforted ≈ 4, a kind word ≈ 1 — and nothing at all when it changes nothing. One
// person gives you at most 30 a day, so warmth cannot be farmed from one face; a request done for someone (a quest) is
// worth 12 on top. Warmth is spent on things that are good for everyone: the first is a festival the village holds for
// you (wunschfest.js).
// Kept in the world's save (meta.warm, meta.warmAll — all ever given). A guest in a shared world keeps none.
// ============================================================================
(function (VR) {
  'use strict';
  const T = (k, v, fb) => (VR.I18N ? VR.I18N.t(k, v, fb) : (fb !== undefined ? fb : k));
  const W = VR.Waerme = {};
  W.K = 60; W.CAP = 30; W.QUEST = 12;
  W.wb = (d) => (d ? 0.6 * (d.m || 0) + 0.1 * ((d.e || 0) + (d.f || 0) + (d.s || 0) + (d.n === undefined ? 0.5 : d.n)) : 0);
  W.have = (g) => Math.floor((g && g.meta && g.meta.warm) || 0);
  // a deed's warmth: the person's wellbeing now against wb0 (taken before the deed)
  W.gain = function (g, a, wb0, why) {
    const d = a && a.dr; if (!d) return 0;
    const dw = W.wb(d) - wb0; if (!(dw > 0.004)) return 0;
    return W.award(g, Math.max(1, Math.round(dw * W.K)), why, a);
  };
  // n points (a person's daily cap when a is given) → the points given
  W.award = function (g, n, why, a) {
    const M = g && g.meta; if (!M || M.guest || !(n > 0)) return 0;
    const day = g.env ? g.env.day | 0 : 0;
    if (a && a.p) {
      const cap = M.warmCap || (M.warmCap = {}), id = (a.vil ? a.vil.id : '') + ':' + a.p.id;
      let c = cap[id];
      if (!c || c[0] !== day) {
        c = cap[id] = [day, 0];
        const ks = Object.keys(cap); if (ks.length > 120) for (const k of ks) if (cap[k][0] !== day) delete cap[k];
      }
      n = Math.min(n, W.CAP - c[1]); if (n <= 0) return 0;
      c[1] += n;
    }
    M.warm = (M.warm || 0) + n; M.warmAll = (M.warmAll || 0) + n;
    W.pop(g, n, why);
    return n;
  };
  W.spend = function (g, n) {
    const M = g && g.meta; if (!M || M.guest || W.have(g) < n) return false;
    M.warm -= n; W.pop(g, -n);
    return true;
  };
  // the little warm line over the hotbar: "+9 ♥ Wärme"
  W.pop = function (g, n, why) {
    if (typeof document === 'undefined' || !n) return;
    const ui = document.getElementById('ui'); if (!ui) return;
    let el = document.getElementById('warmpop');
    if (!el) { el = document.createElement('div'); el.id = 'warmpop'; ui.appendChild(el); }
    el.textContent = (n > 0 ? '+' + n : String(n)) + ' ♥ ' + T('g.warm.name') + ' · ' + W.have(g);
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    if (n > 0 && g.audio && g.audio.play && Math.random() < 0.7) { try { g.audio.play('pop'); } catch (e) { /* no sound */ } }
    void why;
  };
})(VR);
