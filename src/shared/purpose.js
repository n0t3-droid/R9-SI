// ============================================================================
// Sinn · purpose and meaning (v0.70): what a person lives for, and how living it makes their days full.
//   purpose p   one of six, from their work and their seed: care (for others), make (things grow and get built), teach
//               (pass on what they know), explore (find the new), joy (bring it to others), keep (look after the place and
//               its creatures). Six in every village, none for everyone.
//   meaning u   0…1: rises while they do what serves their purpose (P.ACTS) and when they help someone; fades slowly on a
//               day without it. It is part of the mood (drives.js tick: m → 0.25 + 0.75 (0.8 N + 0.2 u)).
//   kindness emp 0…1: how readily they go to someone in need. It grows each time helping brings meaning (the helper) and a
//               little each time they are helped (passing it on) — so a village that helps grows kinder: evolution by
//               what fills a life, not by who wins.
//   intention   0…1: at night each looks back on the day (reflect): a day without meaning becomes an intention for the next
//               (their purpose weighs more in every choice), a full day lets it rest.
//   dreams      a child's lean toward the purposes of the grown-ups they spend time with and love (learnFrom): what they
//               want to be one day (dream).
// Helping: need(b) — the hungry, the lonely, the sad, the worn out; score(a, b, w) — how much a wants to go to b (only if a
// can: a starving person shares no bread, a crushed one comforts nobody; friends first, strangers too); give(a, b, k) — what
// it does to both. villages.js walks them over and lets them speak. Pure; the numbers live in the soul (drives.js pack).
// ============================================================================
(function (VR) {
  'use strict';
  const P = VR.Purpose = {};
  P.KINDS = ['care', 'make', 'teach', 'explore', 'joy', 'keep'];
  // the acts of villages.js that serve each purpose
  P.ACTS = {
    care: ['care', 'home'],
    make: ['work', 'garden'],
    teach: ['learn', 'school', 'teach'],
    explore: ['stroll', 'park'],
    joy: ['plaza', 'cafe', 'festival', 'joy', 'play'],
    keep: ['patrol', 'garden', 'park'],
  };
  // the purposes a work leans to (the first twice as likely); the rest of the people take theirs from the seed
  const ROLE = { farmer: ['make', 'keep'], gardener: ['keep', 'make'], crafter: ['make'], trader: ['joy', 'explore'], teacher: ['teach', 'care'], ranger: ['keep', 'care'], barista: ['joy', 'care'], cashier: ['joy'], pilot: ['explore'], operator: ['make', 'explore'], child: [], elder: ['teach', 'care'] };
  P.ROLE = ROLE;   // (v0.72: the language talks — sprache_game.js says whether one's work is what they live for)
  const hs = (x) => { let h = Math.imul((x | 0) ^ 0x7f4a7c15, 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  P.ofRole = function (role, seed) {
    const L = ROLE[role] || [], r = hs(seed + 101);
    if (L.length && r < 0.6) return r < 0.4 || L.length === 1 ? L[0] : L[1];
    return P.KINDS[Math.floor(hs(seed + 103) * P.KINDS.length) % P.KINDS.length];
  };
  // v0.71 · who they are: a person's trait (villagers.js TRAITS) shapes their kind, so what the talk window says of them is
  // what they do — the shy keep to themselves, the energetic seek people, the curious the new, the wise are steady, the kind
  // go to those in need; and it leans their purpose (a kind one most often lives for others, a jokester for joy)
  P.TRAIT = {
    shy: { ext: [0.6, 0.85] }, energetic: { ext: [1.3, 1.6], temp: 1.3 }, curious: { open: [1.3, 1.6], p: 'explore' },
    dreamy: { open: [1.1, 1.4], ext: [0.7, 1.0] }, jokester: { ext: [1.2, 1.6], p: 'joy' }, wise: { temp: 0.6, p: 'teach' },
    kind: { emp: 0.2, p: 'care' }, cheerful: { ext: [1.1, 1.4], p: 'joy' },
  };
  P.character = function (d, trait, seed) {
    const T = P.TRAIT[trait]; if (!T) return d;
    const at = (lo, hi, k) => lo + (hi - lo) * hs(seed + k);
    if (T.ext) d.ext = at(T.ext[0], T.ext[1], 211);
    if (T.open) d.open = at(T.open[0], T.open[1], 213);
    if (T.temp && d.temp) d.temp = Math.max(0.03, Math.min(0.4, d.temp * T.temp));
    return d;
  };
  // gives d its purpose and the rest, once (a soul from before v0.70 gets them here); trait (v0.71): who they are
  P.init = function (d, role, seed, kid, trait) {
    if (trait) P.character(d, trait, seed | 0);
    const Tt = trait ? P.TRAIT[trait] : null;
    if (P.KINDS.indexOf(d.p) < 0) d.p = Tt && Tt.p && hs(seed + 109) < 0.65 ? Tt.p : P.ofRole(kid ? 'child' : role, seed | 0);
    if (!(d.u >= 0)) d.u = 0.5;
    if (!(d.emp >= 0)) d.emp = Math.min(0.9, 0.3 + 0.35 * hs(seed + 107) + (d.p === 'care' ? 0.15 : 0) + (Tt && Tt.emp ? Tt.emp : 0));
    if (!(d.intent >= 0)) d.intent = 0;
    if (!d.lean || typeof d.lean !== 'object') d.lean = {};
    return d;
  };
  P.serves = (p, act) => !!(P.ACTS[p] && P.ACTS[p].indexOf(act) >= 0);
  // time passes: min game minutes at act
  P.tick = function (d, min, act) {
    if (!(min > 0) || !d.p) return;
    if (act === 'sleep') return;
    d.u = cl(d.u + min * (P.serves(d.p, act) ? 1 / 300 : -1 / 1600));
  };
  // what serving one's purpose adds to the worth of a choice: more after a day with little meaning, more with an intention
  P.fit = function (d, act) {
    if (!d.p || !P.serves(d.p, act)) return 0;
    return 0.03 + 0.06 * (1 - (d.u >= 0 ? d.u : 0.5)) + 0.05 * (d.intent || 0);
  };
  // who needs help: {k: 'f' hungry | 's' lonely | 'm' sad | 'e' worn out, sev 0…1}, or null
  P.need = function (b) {
    let best = null;
    const cand = (k, v, at, w) => { if (v < at) { const sev = ((at - v) / at) * w; if (!best || sev > best.sev) best = { k, sev }; } };
    cand('f', b.f, 0.3, 1); cand('s', b.s, 0.25, 0.8); cand('m', b.m, 0.35, 0.9); cand('e', b.e, 0.15, 0.6);
    return best;
  };
  // can a help with k at all
  // (bread is shared by one who has clearly more than the hungry one; comfort by one not low themselves)
  P.can = (a, k, b) => (k === 'f' ? a.f > 0.35 && a.f > (b ? b.f : 0) + 0.2 : k === 'e' ? a.e > 0.35 : a.m > 0.4) && a.f > 0.15 && a.e > 0.12;
  // how much a wants to go to b now (0: not at all): the need, a's kindness, how dear b is, a carer's calling
  P.score = function (a, b, wab) {
    const n = P.need(b); if (!n || !P.can(a, n.k, b)) return 0;
    return Math.min(1, n.sev * ((a.emp || 0.4) + 0.6 * (wab || 0) + (a.p === 'care' ? 0.25 : 0) + 0.1 * (a.intent || 0) * (a.p === 'care' ? 1 : 0)));
  };
  // a helps b with k (ia, ib: their ids for the liking): the need eased, meaning for the helper, kindness grows on both sides,
  // gratitude
  P.give = function (a, b, k, ia, ib) {
    if (k === 'f') { b.f = cl(b.f + 0.35); a.f = cl(a.f - 0.08); }
    else if (k === 's') b.s = cl(b.s + 0.3);
    else if (k === 'm') b.m = cl(b.m + 0.15);
    else if (k === 'e') b.e = cl(b.e + 0.08);
    b.m = cl(b.m + 0.05);
    a.u = cl((a.u >= 0 ? a.u : 0.5) + 0.15); a.m = cl(a.m + 0.05);
    // (kindness grows toward 0.9, a step at a time: a helper by 1.2 % of what is left, the helped by 0.6 %)
    a.emp = cl((a.emp || 0.4) + 0.012 * Math.max(0, 0.9 - (a.emp || 0.4)));
    b.emp = cl((b.emp || 0.4) + 0.006 * Math.max(0, 0.9 - (b.emp || 0.4)));
    if (b.W && ia !== undefined) b.W[ia] = cl((b.W[ia] || 0) + 0.15);
    if (a.W && ib !== undefined) a.W[ib] = cl((a.W[ib] || 0) + 0.05);
  };
  // the night's thought: an empty day becomes tomorrow's intention, a full one lets it rest → true if a new intention formed
  P.reflect = function (d) {
    const u = d.u >= 0 ? d.u : 0.5, was = d.intent || 0;
    d.intent = u < 0.4 ? cl(was * 0.5 + (0.4 - u) * 2) : was * 0.4;
    return d.intent > was + 0.05;
  };
  // a child learns from a grown-up with purpose p, min minutes near them, liking w
  P.learnFrom = function (kid, p, min, w) {
    if (P.KINDS.indexOf(p) < 0) return;
    const L = kid.lean || (kid.lean = {});
    L[p] = Math.min(1, (L[p] || 0) + min * 0.002 * (0.1 + (w || 0)));
    for (const k in L) if (k !== p) L[k] *= 1 - min * 0.0002;
  };
  // what a child wants to be: the purpose they lean to most (or their own, while they lean to none)
  P.dream = function (kid) {
    let b = null, bv = 0.05;
    for (const k in kid.lean || {}) if (kid.lean[k] > bv) { bv = kid.lean[k]; b = k; }
    return b || kid.p;
  };
})(typeof VR !== 'undefined' ? VR : (self.VR = self.VR || {}));
