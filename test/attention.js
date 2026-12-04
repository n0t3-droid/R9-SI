// v0.60 · Aufmerksamkeit (src/shared/attention.js): what a person looks at, a small field of neurons (activation, mutual
// inhibition, habituation). Simulated at 30 steps a second:
//  a · someone comes up: the eye takes them within half a second
//  b · they stand there: the person looks at them, tires and looks away, and glances back — between a fifth and two
//      thirds of a minute on them, in more than one look, no look longer than 12 s
//  c · a shy person looks less (a shorter share than the bold one)
//  d · a thunderclap takes the eye at once and lets it go when it is over
//  e · one who looks back (a higher salience) holds the eye longer than one who only stands there
//  f · nothing there: the eyes wander (no winner), and the field forgets things gone (no growth over an hour)
//   node test/attention.js
'use strict';
const VR = require('./load_shared.js');
const A = VR.Attention;
let fails = 0;
const check = (ok, msg, info) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (info !== undefined ? '  (' + info + ')' : '')); };
const DT = 1 / 30;
function run(secs, candsAt, shy, st) {
  st = st || {};
  const log = [];
  for (let t = 0; t < secs; t += DT) log.push(A.step(st, candsAt(t), DT, shy));
  return { st, log };
}
const share = (log, id) => log.filter((x) => x === id).length / log.length;
const looks = (log, id) => { let n = 0, longest = 0, cur = 0; for (let i = 0; i < log.length; i++) { if (log[i] === id) { cur++; if (i === 0 || log[i - 1] !== id) n++; if (cur > longest) longest = cur; } else cur = 0; } return { n, longest: longest * DT }; };

console.log('attention');
{
  const r = run(1, () => [{ id: 'you', s: 0.65 }]);
  const first = r.log.indexOf('you') * DT;
  check(first >= 0 && first <= 0.5, 'a · someone comes up: the eye takes them', first.toFixed(2) + ' s');
}
const stand = (s) => () => [{ id: 'you', s }, { id: 'ahead', s: 0.15 }];
{
  const r = run(60, stand(0.55)), sh = share(r.log, 'you'), L = looks(r.log, 'you');
  check(sh > 0.2 && sh < 0.67 && L.n >= 3 && L.longest <= 12, 'b · standing beside: looks, tires, looks away, glances back', (sh * 100).toFixed(0) + ' % of a minute, ' + L.n + ' looks, longest ' + L.longest.toFixed(1) + ' s');
  const shy = run(60, stand(0.55), 1.8), bold = run(60, stand(0.55), 0.6);
  check(share(shy.log, 'you') < share(bold.log, 'you'), 'c · a shy person looks less than a bold one', (share(shy.log, 'you') * 100).toFixed(0) + ' % vs ' + (share(bold.log, 'you') * 100).toFixed(0) + ' %');
}
{
  const st = run(10, stand(0.55)).st;
  const r = run(3, (t) => [{ id: 'you', s: 0.55 }, ...(t > 0.5 && t < 1.7 ? [{ id: 'thunder', s: 1 }] : [])], 1, st);
  const at = r.log.indexOf('thunder') * DT, after = r.log.slice(Math.round(2.6 / DT)).includes('thunder');
  check(at >= 0.5 && at <= 0.75 && !after, 'd · a thunderclap takes the eye at once and lets it go', 'at ' + at.toFixed(2) + ' s');
}
{
  const back = run(60, stand(0.8)), only = run(60, stand(0.5));
  check(share(back.log, 'you') > share(only.log, 'you'), 'e · one who looks back holds the eye longer', (share(back.log, 'you') * 100).toFixed(0) + ' % vs ' + (share(only.log, 'you') * 100).toFixed(0) + ' %');
}
{
  const r = run(5, () => []);
  check(r.log.every((x) => x === null), 'f · nothing there: no winner, the eyes wander');
  const st = {};
  for (let k = 0; k < 120; k++) run(30, () => [{ id: 'p' + k, s: 0.6 }], 1, st);
  run(300, () => [], 1, st);
  check(Object.keys(st.u).length <= 2, 'f · things gone are forgotten (no growth)', Object.keys(st.u).length + ' units left');
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
