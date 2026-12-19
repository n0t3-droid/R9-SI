// ============================================================================
// Gespräche · dialogue (v0.63): what two people say when they meet, from how they are — not a line drawn from a hat.
// Each person brings their needs (drives.js: the strongest lack, the mood), what they last did with their free time and
// how much they like the other. The opener comes from the one who starts (what weighs on them most), the answer from the
// other's own state (the same lack: they share it; another: they say theirs; fond: warmer), and a third turn closes it.
// Some talks end in a plan both keep: two hungry people go to eat together, two lonely ones to the square. Pure: the
// lines are keys of the language files (g.dl.*) with their slots; villages.js says them and keeps the plan.
// ============================================================================
(function (VR) {
  'use strict';
  const G = VR.Dialog = {};
  const PLACE = { lunch: 'eat', cafe: 'cafe', plaza: 'plaza', stroll: 'walk', park: 'park', garden: 'garden', home: 'home', play: 'play', learn: 'learn' };
  // a: {name, lack ('' | e | f | s | n), m (mood 0…1), last (a free choice or ''), w (liking for the other 0…1), you (liking
  // for the player), pname (the player's name), p, u (their purpose and its meaning: purpose.js)}; b the same.
  // r: a random number source (→ 0…1). → {lines: [{who: 0|1, k, v}], plan: '' | 'eat' | 'plaza' | 'walk'}
  G.talk = function (a, b, r) {
    const L = [], say = (who, k, v) => L.push({ who, k, v: v || {} });
    const A = { n: a.name }, B = { n: b.name };
    let plan = '';
    const warm = a.w > 0.4;
    // the opener: a greeting by how they feel about the other, then what weighs on them
    if (warm) say(0, 'g.dl.hiFond', B); else say(0, 'g.dl.hi', B);
    // (v0.65: one fond of you speaks of you now and then, by your name: a.pname)
    // (v0.70: one whose days are full of meaning speaks of what they live for — a.p, a.u: purpose.js)
    const k = a.lack || ((a.you || 0) > 0.4 && r() < 0.35 ? 'you' : a.p && (a.u || 0) > 0.65 && r() < 0.35 ? 'pp' : a.m > 0.72 ? 'good' : a.m < 0.38 ? 'low' : (a.last && PLACE[a.last] ? 'did' : 'chat'));
    if (k === 'f') {
      say(0, 'g.dl.f');
      if (b.lack === 'f') { say(1, 'g.dl.fToo'); say(0, 'g.dl.fGo'); plan = 'eat'; }
      else if (b.w > 0.35) { say(1, 'g.dl.fJoin', A); plan = 'eat'; }
      else say(1, 'g.dl.fFull');
    } else if (k === 'e') {
      say(0, 'g.dl.e');
      say(1, b.lack === 'e' ? 'g.dl.eToo' : 'g.dl.eRest', A);
    } else if (k === 's') {
      say(0, 'g.dl.s');
      if (b.w > 0.3 || b.lack === 's') { say(1, 'g.dl.sGlad', A); say(0, 'g.dl.sPlaza'); plan = 'plaza'; }
      else say(1, 'g.dl.sBusy');
    } else if (k === 'n') {
      say(0, 'g.dl.n');
      if (b.last && PLACE[b.last]) say(1, 'g.dl.tell.' + PLACE[b.last]);
      else say(1, 'g.dl.nWalk');
      if (b.lack === 'n' || r() < 0.4) { say(0, 'g.dl.nGo'); plan = 'walk'; }
    } else if (k === 'good') {
      say(0, 'g.dl.good');
      say(1, b.m < 0.4 ? 'g.dl.goodLow' : 'g.dl.goodToo', A);
    } else if (k === 'low') {
      say(0, 'g.dl.low');
      say(1, b.w > 0.3 ? 'g.dl.lowFond' : 'g.dl.lowKind', A);
    } else if (k === 'you') {
      say(0, 'g.dl.you', { p: a.pname || '' });
      say(1, (b.you || 0) > 0.3 ? 'g.dl.youToo' : 'g.dl.youMeh', { p: a.pname || '' });
    } else if (k === 'pp') {
      say(0, 'g.dl.pp.' + a.p);
      say(1, b.p === a.p ? 'g.dl.ppSame' : 'g.dl.ppOther');
    } else if (k === 'did') {
      say(0, 'g.dl.did.' + PLACE[a.last]);
      say(1, b.last === a.last ? 'g.dl.didToo' : 'g.dl.didNice');
    } else {
      say(0, 'g.dl.chat');
      say(1, 'g.dl.chatBack');
    }
    // the parting: fond ones say so
    if (L.length < 4) say(L[L.length - 1].who ? 0 : 1, (L[L.length - 1].who ? a.w : b.w) > 0.4 ? 'g.dl.byeFond' : 'g.dl.bye', L[L.length - 1].who ? B : A);
    return { lines: L, plan };
  };
  // every key the talks can use (the language test reads them)
  G.KEYS = (function () {
    const k = ['hi', 'hiFond', 'f', 'fToo', 'fGo', 'fJoin', 'fFull', 'e', 'eToo', 'eRest', 's', 'sGlad', 'sPlaza', 'sBusy', 'n', 'nWalk', 'nGo', 'good', 'goodLow', 'goodToo', 'low', 'lowFond', 'lowKind', 'didToo', 'didNice', 'you', 'youToo', 'youMeh', 'ppSame', 'ppOther', 'chat', 'chatBack', 'bye', 'byeFond'].map((x) => 'g.dl.' + x);
    for (const p of Object.values(PLACE)) { k.push('g.dl.tell.' + p); k.push('g.dl.did.' + p); }
    for (const p of ['care', 'make', 'teach', 'explore', 'joy', 'keep']) k.push('g.dl.pp.' + p);
    return Array.from(new Set(k));
  })();
})(typeof VR !== 'undefined' ? VR : (self.VR = self.VR || {}));
