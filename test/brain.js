// v0.68 · Gehirn (src/shared/brain.js): a person's little network of neurons learns what a free hour is worth in which moment.
//  a · context: the park is lovely on a dry evening and dreary in the rain — after a few weeks of it the brain expects so
//  b · each starts different (weights from the seed) and without opinion (every output near 0)
//  c · it generalizes over the needs: the café when lonely helps, when not it does nothing — the brain expects more of it lonely
//  d · it stays sound: 20 000 random lessons, every weight finite and small
//  e · the save keeps it: rounded to 3 places, the outputs change by under 0.01
//   node test/brain.js
'use strict';
const VR = require('./load_shared.js');
const B = VR.Brain, D = VR.Drives;
let fails = 0;
const check = (ok, msg, info) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (info !== undefined ? '  (' + info + ')' : '')); };
let rs = 99; const r = () => { rs = (rs * 1103515245 + 12345) >>> 0; return rs / 4294967296; };
const lv = (o) => Object.assign({ e: 0.6, f: 0.6, s: 0.6, n: 0.6, m: 0.6 }, o);
console.log('brain');
{
  const w = B.fresh(7);
  for (let k = 0; k < 400; k++) {
    const d = lv({ e: r(), f: r(), s: r(), n: r(), m: 0.3 + r() * 0.5 }), tod = 10500 + r() * 1500, rain = r() < 0.5 ? 1 : 0;
    B.learn(w, B.input(d, tod, rain), 'park', rain ? -0.3 : 0.3);
  }
  const dry = B.q(w, B.input(lv(), 11000, 0), 'park'), wet = B.q(w, B.input(lv(), 11000, 1), 'park');
  check(dry > 0.15 && wet < -0.15, 'a · the park: lovely on a dry evening, dreary in the rain', dry.toFixed(2) + ' / ' + wet.toFixed(2));
}
{
  const a = B.fresh(1), b = B.fresh(2), x = B.input(lv(), 6000, 0);
  const diff = a.some((v, i) => v !== b[i]), mx = Math.max(...B.ACTS.map((k) => Math.abs(B.q(a, x, k))));
  check(diff && mx < 0.15 && a.length === B.SIZE, 'b · each different, no opinion yet', 'max |q| ' + mx.toFixed(3) + ', ' + B.SIZE + ' weights');
}
{
  const w = B.fresh(3);
  for (let k = 0; k < 500; k++) { const s = r(); B.learn(w, B.input(lv({ s, e: r(), f: r() }), r() * 24000, 0), 'cafe', s < 0.35 ? 0.35 : 0); }
  const lonely = B.q(w, B.input(lv({ s: 0.15 }), 6000, 0), 'cafe'), not = B.q(w, B.input(lv({ s: 0.85 }), 6000, 0), 'cafe');
  check(lonely > not + 0.12, 'c · the café when lonely: it expects more', lonely.toFixed(2) + ' vs ' + not.toFixed(2));
}
{
  const w = B.fresh(4);
  for (let k = 0; k < 20000; k++) B.learn(w, B.input(lv({ e: r(), f: r(), s: r(), n: r(), m: r() }), r() * 24000, r()), B.ACTS[k % B.ACTS.length], (r() * 2 - 1) * 0.5);
  check(w.every((v) => Number.isFinite(v) && Math.abs(v) < 20), 'd · sound after 20 000 lessons', 'max |w| ' + Math.max(...w.map(Math.abs)).toFixed(2));
  const p = B.pack(w), x = B.input(lv(), 3000, 0), dq = Math.max(...B.ACTS.map((k) => Math.abs(B.q(w, x, k) - B.q(p, x, k))));
  check(dq < 0.01, 'e · the save keeps it', 'Δq ' + dq.toFixed(4));
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
