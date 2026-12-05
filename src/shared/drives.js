// ============================================================================
// Bedürfnisse · drives (v0.61): what a person wants, kept by a few neurons of the body and the heart instead of a clock.
// Five levels, each 0…1 (1: fully met):
//   e · rested      falls while awake (faster at work), rises asleep
//   f · fed         falls with time, rises eating (breakfast, lunch, the café, a picnic)
//   s · company     falls alone, rises with people near (more with the ones the person likes)
//   n · novelty     falls doing the same thing, rises doing something else or going somewhere new
//   m · mood        follows the others: m → 0.25 + 0.75 · (weighted mean of e, f, s, n) slowly, plus what happened
// The free time of a day (the lunch hour, the evening, an elder's day, a child's play) is chosen by these: every choice
// has what it does to the levels (EFF); its worth is the rise of the mean need it brings, plus what the person learned it
// brought before (a value per choice, learned from the mood it left: V ← V + α (Δm − V)), weighed by the person's own
// liking (soft choice, a temperature per person: some always do the same, some try all). Who a person likes grows from the
// hours spent near each other in a good mood (Hebb: w ← w + η · m · near − decay · w) and draws them to each other.
// Plain numbers, a few dozen per person; they live in the person's soul (seelen.js mind.dr) and survive a save.
// ============================================================================
(function (VR) {
  'use strict';
  const D = VR.Drives = {};
  // per game minute (a day is 1440 minutes = 24 000 ticks)
  D.RATE = { e: 1 / 1500, ew: 1 / 1100, es: 1 / 400, f: 1 / 600, s: 1 / 300, n: 1 / 240 };   // (awake a day: about 0.7 of the rest gone; fed: a meal lasts half a day)
  D.ALPHA = 0.25;    // how fast a choice's value is learned
  D.ETA = 0.004;     // how fast liking grows per minute near someone in a good mood
  D.WDECAY = 0.0004; // and fades per minute apart
  D.WMAX = 24;       // the people a person keeps liking for (the strongest)
  // what a choice does to the levels per game minute (and whether it is company): the free-time choices of villages.js
  D.EFF = {
    lunch:   { f: 1 / 25, n: 1 / 300 },
    cafe:    { f: 1 / 35, s: 1 / 60, n: 1 / 90, social: 1 },
    plaza:   { s: 1 / 45, n: 1 / 120, social: 1 },
    stroll:  { n: 1 / 40, e: -1 / 1400 },
    park:    { e: 1 / 400, n: 1 / 80, s: 1 / 200, social: 0.5 },
    garden:  { n: 1 / 70, e: -1 / 1800 },
    home:    { e: 1 / 300, s: 1 / 260, f: 1 / 90 },   // (supper at home)
    play:    { n: 1 / 30, s: 1 / 50, e: -1 / 900, social: 1 },
    learn:   { n: 1 / 50 },
  };
  const K = ['e', 'f', 's', 'n'];
  // a person's own kind, from the seed: ext (0.6 reserved … 1.6 outgoing: how fast company is missed), open (0.6 homely … 1.6
  // curious: how fast the same grows dull)
  const hs = (x) => { let h = Math.imul((x | 0) ^ 0x9e3779b9, 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  D.fresh = (seed) => ({ e: 0.8, f: 0.7, s: 0.6, n: 0.6, m: 0.65, V: {}, W: {}, last: '', temp: 0.08 + ((seed >>> 5) % 100) / 400, h: seed | 0, ext: 0.6 + hs(seed + 11), open: 0.6 + hs(seed + 23) });
  const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  // the weights of the needs in the mood: the most wanted counts most (a hungry person is unhappy whatever else is met)
  D.need = (d) => { let s = 0, w = 0; for (const k of K) { const lack = 1 - d[k], wk = 0.5 + 2 * lack * lack; s += d[k] * wk; w += wk; } return s / w; };
  // time passes: min game minutes doing act (a free choice of EFF, or 'work', 'sleep', 'school'), with near: the number of
  // people near (company) and liked: the summed liking of the ones near (from D.liking)
  D.tick = function (d, min, act, near, liked) {
    if (!(min > 0)) return;
    const R = D.RATE, ef = D.EFF[act] || null;
    const sleep = act === 'sleep';
    d.e = clamp(d.e + min * (sleep ? R.es : -(act === 'work' || act === 'school' ? R.ew : R.e)));
    d.f = clamp(d.f - min * R.f * (sleep ? 0.25 : 1));
    const comp = Math.min(1, (near || 0) / 3) * (1 + Math.min(1, liked || 0));
    const ext = d.ext || 1, open = d.open || 1;
    d.s = clamp(d.s + min * (comp > 0.15 ? comp / 200 : -R.s * ext * (sleep ? 0.2 : 1)));
    d.n = clamp(d.n - min * R.n * open * (sleep ? 0 : act === d.last ? 1.4 : 0.6));
    if (ef) for (const k of K) if (ef[k]) d[k] = clamp(d[k] + min * ef[k]);
    if (act === 'breakfast') d.f = clamp(d.f + min / 30);
    const target = 0.25 + 0.75 * D.need(d);
    d.m += (target - d.m) * Math.min(1, min / 60);
  };
  // the worth of a choice now: the rise of the need it brings in an hour (from EFF), plus the learned value
  D.worth = function (d, act) {
    const ef = D.EFF[act]; if (!ef) return -1;
    const t = { e: d.e, f: d.f, s: d.s, n: d.n };
    for (const k of K) if (ef[k]) t[k] = clamp(t[k] + 60 * ef[k]);
    if (act === d.last) t.n = clamp(t.n - 60 * D.RATE.n * 0.8);
    // (the person's kind weighs what a choice brings: the outgoing like being among people — the reserved find it a little
    // tiring — and value company more, the curious what is new)
    const ext = d.ext || 1, open = d.open || 1;
    return D.need(t) - D.need(d) + ((ef.social || 0) * 0.04 + (t.s - d.s) * 0.3) * (ext - 1) + (t.n - d.n) * 0.12 * (open - 1) + (d.V[act] || 0);
  };
  // choose among the allowed choices: soft (the person's temperature), r a random number 0…1 (seeded by the caller)
  D.choose = function (d, opts, r) {
    if (!opts.length) return null;
    const w = opts.map((o) => D.worth(d, o)), mx = Math.max(...w), T = Math.max(0.02, d.temp);
    let sum = 0; const p = w.map((x) => { const v = Math.exp((x - mx) / T); sum += v; return v; });
    let acc = 0; for (let i = 0; i < opts.length; i++) { acc += p[i] / sum; if (r < acc) return opts[i]; }
    return opts[opts.length - 1];
  };
  // a choice is over: learn what it was worth (the mood it left, from the mood it started with)
  D.learn = function (d, act, m0) {
    if (!D.EFF[act]) return;
    const v = d.V[act] || 0;
    d.V[act] = v + D.ALPHA * ((d.m - m0) - v);
    d.last = act;
  };
  // Hebb: min minutes near the people ids (in mood m) — liking grows; the rest fades a little
  D.near = function (d, ids, min) {
    const W = d.W, k = D.ETA * min * Math.max(0, d.m - 0.3);
    for (const id in W) W[id] *= Math.max(0, 1 - D.WDECAY * min);
    for (const id of ids) W[id] = Math.min(1, (W[id] || 0) + k * (1 - (W[id] || 0)));
    const keys = Object.keys(W);
    if (keys.length > D.WMAX) { keys.sort((a, b) => W[b] - W[a]); for (const id of keys.slice(D.WMAX)) delete W[id]; }
    for (const id of keys) if (W[id] < 0.005) delete W[id];
  };
  D.liking = (d, ids) => { let s = 0; for (const id of ids) s += d.W[id] || 0; return s; };
  // the one among ids the person likes most (or null)
  D.favourite = (d, ids) => { let b = null, bw = 0.05; for (const id of ids) { const w = d.W[id] || 0; if (w > bw) { bw = w; b = id; } } return b; };
  // places (v0.65): spots the person came to on their walks, each with a value learned from how their mood changed there
  // (V ← V + α (Δm·10 − V), Δm per visit); a spot of negative value is forgotten, at most PMAX kept (the least valued go).
  // A walk picks among the valued ones by their worth (null: none worth it — the village's roads as before)
  D.PMAX = 6;
  D.place = function (d, at, dm) {
    const P = d.P || (d.P = []);
    let e = null;
    for (const q of P) if (Math.abs(q[0] - at[0]) + Math.abs(q[2] - at[2]) < 4) { e = q; break; }
    if (!e) { e = [at[0] | 0, at[1] | 0, at[2] | 0, 0]; P.push(e); }
    e[3] += D.ALPHA * (dm * 10 - e[3]);
    for (let i = P.length - 1; i >= 0; i--) if (P[i][3] < -0.02) P.splice(i, 1);
    if (P.length > D.PMAX) { P.sort((a, b) => b[3] - a[3]); P.length = D.PMAX; }
  };
  D.pickPlace = function (d, r) {
    const P = d.P; if (!P || !P.length) return null;
    let sum = 0; for (const q of P) if (q[3] > 0.01) sum += q[3];
    if (sum <= 0) return null;
    let acc = 0; for (const q of P) { if (q[3] <= 0.01) continue; acc += q[3] / sum; if (r < acc) return q; }
    return null;
  };
  // the strongest need now, for what the person says ('' when all are met)
  D.lack = (d) => { let b = '', bv = 0.3; for (const k of K) if (d[k] < bv) { bv = d[k]; b = k; } return b; };
})(typeof VR !== 'undefined' ? VR : (self.VR = self.VR || {}));
