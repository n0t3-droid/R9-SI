// ============================================================================
// Aufmerksamkeit · attention (v0.60): what a person in the world looks at, decided by a small field of neurons instead of
// a rule. Every thing that could catch the eye (you, a friend who speaks, a thunderclap, the way ahead) is one unit; its
// salience (0…1: how near, how fast it comes, whether it looks back, how loud) drives it. The units:
//   a · activation, leaky:     τ da/dt = −a + s·(1 − h) + fix − INH · Σ(others' a⁺)       (τ = TAU)
//       the one attended now holds a little more (fix = FIX: the eye stays on what it has), and the units inhibit each
//       other, so one wins (winner-take-all) and a sudden strong one takes over
//   h · habituation, slow:     the attended unit tires (dh/dt = up · (1 − h)), every other one recovers (dh/dt = −dn · h)
// The winner is the unit with the most activation above TH; none: the eyes wander. A person you stand beside looks at you,
// tires of it and looks away, and glances back after a while; one who comes close quickly or looks at them catches the
// eye again at once; a thunderclap takes every eye for a moment. A shy person tires sooner (up × shy). Plain numbers, no
// learning here: the units are the person's moment, their memory of you lives in their soul (seelen.js).
// ============================================================================
(function (VR) {
  'use strict';
  const A = VR.Attention = {
    TAU: 0.16,     // seconds: how fast a unit follows its input
    INH: 1.1,      // how strongly the units inhibit each other
    FIX: 0.12,     // the attended unit's hold
    TH: 0.22,      // the least activation that takes the eye
    UP: 0.24,      // habituation while attended (per second, toward 1)
    DN: 0.07,      // its recovery while not (per second, toward 0)
  };
  // st: the person's field ({u: {id: {a, h}}, cur: id|null}); cands: [{id, s}] this moment; shy: 0.5…2 (1: as most)
  // → the id the person attends, or null
  A.step = function (st, cands, dt, shy) {
    const u = st.u || (st.u = {});
    dt = Math.min(0.1, Math.max(0, dt));
    const k = Math.min(1, dt / A.TAU), up = A.UP * (shy || 1);
    let tot = 0;
    for (const id in u) if (u[id].a > 0) tot += u[id].a;
    const seen = st.seen || (st.seen = {});
    for (const id in seen) seen[id] = 0;
    for (let i = 0; i < cands.length; i++) {
      const c = cands[i], n = u[c.id] || (u[c.id] = { a: 0, h: 0 });
      seen[c.id] = 1;
      const own = n.a > 0 ? n.a : 0;
      const inp = c.s * (1 - n.h) + (st.cur === c.id ? A.FIX : 0) - A.INH * (tot - own);
      n.a += (inp - n.a) * k;
    }
    // the units of things gone fall silent and rest
    for (const id in u) if (!seen[id]) { const n = u[id]; n.a -= n.a * k; n.h -= n.h * A.DN * dt; if (n.a < 0.001 && n.h < 0.01) { delete u[id]; delete seen[id]; } }
    let best = null, ba = A.TH;
    for (const id in u) if (u[id].a > ba) { ba = u[id].a; best = id; }
    for (const id in u) { const n = u[id]; if (id === best) n.h += (1 - n.h) * up * dt; else n.h -= n.h * A.DN * dt; }
    st.cur = best;
    return best;
  };
})(typeof VR !== 'undefined' ? VR : (self.VR = self.VR || {}));
