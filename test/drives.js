// v0.61 · Bedürfnisse (src/shared/drives.js): the people's needs as a few neurons — rested, fed, company, novelty, mood —
// choose their free time; what a choice left behind is learned; who they like grows from time spent together.
//  a · a hungry person goes to eat, a lonely one to people, a bored one somewhere new
//  b · a month of free hours: no person does one thing all the time, and two people do not live the same month
//  c · a choice that always leaves the mood worse is learned and chosen less
//  d · Hebb: two who spend their evenings together like each other more than a stranger; each is the other's favourite
//  e · everything stays bounded (levels 0…1, liking for at most WMAX people)
//  f · the mood follows the body: fed, rested, in company is happier than hungry, tired and alone
//  g · personality: an outgoing person seeks people more than a reserved one, a curious one new places more
//  h · the player is liked the same way: time near in a good mood, not in a bad one
//  j · the save: packed and unpacked, everything comes back (levels, kind, values, liking, places, brain), and through the soul's save
//  k · hearsay: told by a friend that the park was lovely, a person expects more of it — more from a friend than a stranger
//  l · moods are catching: after a talk a glad one and a low one are nearer each other, more so between friends
//  i · places: a spot where the mood rose is kept and chosen again; one where it fell is forgotten; at most PMAX kept
//   node test/drives.js
'use strict';
const VR = require('./load_shared.js');
const D = VR.Drives;
let fails = 0;
const check = (ok, msg, info) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (info !== undefined ? '  (' + info + ')' : '')); };
let rs = 12345; const rnd = () => { rs = (rs * 1103515245 + 12345) >>> 0; return rs / 4294967296; };
const OPTS = ['lunch', 'cafe', 'plaza', 'stroll', 'park', 'home'];
console.log('drives');
{
  const hungry = Object.assign(D.fresh(7), { f: 0.1, temp: 0.03 }), lonely = Object.assign(D.fresh(7), { s: 0.1, temp: 0.03 }), bored = Object.assign(D.fresh(7), { n: 0.08, f: 0.9, s: 0.9, temp: 0.03 });
  const pick = (d) => { const c = {}; for (let i = 0; i < 200; i++) { const o = D.choose(d, OPTS, rnd()); c[o] = (c[o] || 0) + 1; } return c; };
  const h = pick(hungry), l = pick(lonely), b = pick(bored);
  check(((h.lunch || 0) + (h.cafe || 0)) > 150, 'a · hungry → eat', JSON.stringify(h));
  check(((l.plaza || 0) + (l.cafe || 0)) > 150, 'a · lonely → to people', JSON.stringify(l));
  check(((b.stroll || 0) + (b.park || 0)) > 150, 'a · bored → somewhere new', JSON.stringify(b));
}
// a month: each day work 8 h, two free blocks (lunch hour, evening 3 h in hour steps), sleep 8 h
function month(seed, days, hook, set) {
  const d = Object.assign(D.fresh(seed), set || {}), count = {};
  const free = (hours) => { for (let k = 0; k < hours; k++) { const o = D.choose(d, OPTS, rnd()), m0 = d.m; count[o] = (count[o] || 0) + 1; D.tick(d, 60, o, D.EFF[o].social ? 3 : 0, 0); if (hook) hook(d, o); D.learn(d, o, m0); } };
  for (let day = 0; day < days; day++) { D.tick(d, 30, 'breakfast', 2, 0); D.tick(d, 240, 'work', 2, 0); free(1); D.tick(d, 240, 'work', 2, 0); free(3); D.tick(d, 480, 'sleep', 0, 0); }
  return { d, count };
}
{
  const A = month(11, 30), B = month(9999, 30);
  const tot = (c) => Object.values(c).reduce((x, y) => x + y, 0);
  const maxShare = (c) => Math.max(...Object.values(c)) / tot(c);
  const diff = OPTS.reduce((s, o) => s + Math.abs((A.count[o] || 0) - (B.count[o] || 0)), 0) / tot(A.count);
  check(maxShare(A.count) < 0.6 && maxShare(B.count) < 0.6 && Object.keys(A.count).length >= 4, 'b · no one thing all the time', JSON.stringify(A.count) + ' · ' + JSON.stringify(B.count));
  check(diff > 0.1, 'b · two people live different months', 'difference ' + (diff * 100).toFixed(0) + ' %');
  // c · the park always leaves them worse (a cold wind there, say)
  const base = month(21, 30).count.park || 0;
  const sad = month(21, 30, (d, o) => { if (o === 'park') d.m = Math.max(0, d.m - 0.15); }), sp = sad.count.park || 0;
  check(sp < base * 0.6 && (sad.d.V.park || 0) < 0, 'c · a choice that leaves the mood worse is chosen less', 'park ' + base + ' → ' + sp + ', value ' + (sad.d.V.park || 0).toFixed(3));
  // e
  const ok = ['e', 'f', 's', 'n', 'm'].every((k) => A.d[k] >= 0 && A.d[k] <= 1);
  check(ok, 'e · levels stay within 0…1', ['e', 'f', 's', 'n', 'm'].map((k) => k + ' ' + A.d[k].toFixed(2)).join(' '));
}
{
  const a = Object.assign(D.fresh(1), { m: 0.8 }), b = Object.assign(D.fresh(2), { m: 0.8 });
  for (let day = 0; day < 20; day++) { D.near(a, ['b'], 180); D.near(b, ['a'], 180); D.near(a, ['x' + day], 20); }
  check((a.W.b || 0) > 3 * (a.W.x5 || 0) && D.favourite(a, ['b', 'x5', 'x19']) === 'b' && D.favourite(b, ['a', 'zz']) === 'a', 'd · Hebb: those who spend evenings together like each other', 'a→b ' + (a.W.b || 0).toFixed(3) + ', a→stranger ' + (a.W.x5 || 0).toFixed(3));
  const c = D.fresh(3); c.m = 0.9;
  for (let i = 0; i < 400; i++) D.near(c, ['p' + i], 30);
  check(Object.keys(c.W).length <= D.WMAX, 'e · liking for at most ' + D.WMAX + ' people', Object.keys(c.W).length + '');
}
{
  const good = Object.assign(D.fresh(5), { e: 0.9, f: 0.9, s: 0.9, n: 0.8 }), bad = Object.assign(D.fresh(5), { e: 0.15, f: 0.1, s: 0.2, n: 0.6 });
  D.tick(good, 120, 'plaza', 3, 0.5); D.tick(bad, 120, 'work', 0, 0);
  check(good.m > bad.m + 0.25, 'f · the mood follows the body', good.m.toFixed(2) + ' vs ' + bad.m.toFixed(2));
}
{
  const soc = (c) => (c.plaza || 0) + (c.cafe || 0), nov = (c) => (c.stroll || 0) + (c.park || 0);
  const out = month(31, 30, null, { ext: 1.6, open: 1 }).count, shy = month(31, 30, null, { ext: 0.6, open: 1 }).count;
  check(soc(out) > soc(shy) * 1.15, 'g · an outgoing person seeks people more', soc(out) + ' vs ' + soc(shy));
  const cur = month(41, 30, null, { ext: 1, open: 1.6 }).count, home = month(41, 30, null, { ext: 1, open: 0.6 }).count;
  check(nov(cur) > nov(home) * 1.15, 'g · a curious person goes somewhere new more', nov(cur) + ' vs ' + nov(home));
  const fr = D.fresh(4), seeds = new Set(); for (let i = 0; i < 50; i++) { const f = D.fresh(i * 7919); seeds.add(f.ext.toFixed(2) + f.open.toFixed(2)); }
  check(fr.ext >= 0.6 && fr.ext <= 1.6 && seeds.size > 30, 'g · everyone their own (ext, open from the seed)', seeds.size + ' kinds in 50');
}
{
  const glad = Object.assign(D.fresh(8), { m: 0.85 }), low = Object.assign(D.fresh(8), { m: 0.25 });
  for (let k = 0; k < 10; k++) { D.near(glad, ['you'], 30); D.near(low, ['you'], 30); }
  check((glad.W.you || 0) > 0.3 && (low.W.you || 0) === 0, 'h · liking for the player grows near in a good mood only', (glad.W.you || 0).toFixed(2) + ' vs ' + (low.W.you || 0).toFixed(2));
}
{
  const d = D.fresh(12); let rr = 3; const rn = () => { rr = (rr * 1103515245 + 12345) >>> 0; return rr / 4294967296; };
  for (let k = 0; k < 6; k++) { D.place(d, [10, 64, 20], 0.08); D.place(d, [50, 64, -30], -0.06); D.place(d, [90, 64, 5], 0.01); }
  const c = {}; for (let i = 0; i < 300; i++) { const p = D.pickPlace(d, rn()); const k = p ? p[0] : 'none'; c[k] = (c[k] || 0) + 1; }
  check((c[10] || 0) > 150 && !c[50], 'i · a good spot is chosen again, a bad one forgotten', JSON.stringify(c));
  for (let k = 0; k < 40; k++) D.place(d, [k * 7, 64, k], 0.05);
  check(d.P.length <= D.PMAX, 'i · at most ' + D.PMAX + ' places kept', d.P.length + '');
}
{
  const d = D.fresh(77); d.e = 0.31; d.m = 0.82; d.V.park = 0.12; d.W.you = 0.66; d.W['3:1'] = 0.4; D.place(d, [5, 70, 9], 0.05); d.last = 'cafe';
  if (VR.Brain) { d.B = VR.Brain.fresh(77); VR.Brain.learn(d.B, VR.Brain.input(d, 6000, 0), 'park', 0.3); }
  const u = D.unpack(JSON.parse(JSON.stringify(D.pack(d))));
  const same = u && Math.abs(u.e - 0.31) < 0.01 && Math.abs(u.m - 0.82) < 0.01 && Math.abs(u.V.park - 0.12) < 0.002 && Math.abs(u.W.you - 0.66) < 0.002 && u.P.length === 1 && u.last === 'cafe' && Math.abs(u.ext - d.ext) < 0.01 && (!VR.Brain || (u.B && Math.abs(VR.Brain.q(u.B, VR.Brain.input(u, 6000, 0), 'park') - VR.Brain.q(d.B, VR.Brain.input(d, 6000, 0), 'park')) < 0.01));
  const S = VR.Seelen; let thru = false;
  if (S && S.save) { const st = { p: { 'v1/0:0': Object.assign(S.newMind(), { dr: d }) }, r: {}, q: {} }; const back = S.load(JSON.parse(JSON.stringify(S.save(st)))); const m = back.p['v1/0:0']; thru = !!(m && m.dr && Math.abs(m.dr.W.you - 0.66) < 0.002); }
  check(same && thru && D.unpack(null) === null && D.unpack([1, 2]) === null, 'j · the save brings everything back, through the soul too', JSON.stringify(D.pack(d)).length + ' chars');
}
{
  const told = (w) => { const d = D.fresh(5); d.B = VR.Brain.fresh(5); const x = VR.Brain.input(d, 11000, 0), q0 = VR.Brain.q(d.B, x, 'park'); for (let k = 0; k < 3; k++) D.hear(d, 'park', 0.4, w, x); return VR.Brain.q(d.B, x, 'park') - q0; };
  const fr = told(0.8), st = told(0.05);
  check(fr > 0.05 && fr > st * 2, 'k · hearsay: a friend\'s word moves the brain more than a stranger\'s', '+' + fr.toFixed(3) + ' vs +' + st.toFixed(3));
}
{
  const pair = (w) => { const a = Object.assign(D.fresh(1), { m: 0.85 }), b = Object.assign(D.fresh(2), { m: 0.3 }); a.W.b = w; b.W.a = w; D.catchMood(a, b, w, w); return [a.m, b.m]; };
  const f = pair(0.8), s0 = pair(0);
  check(f[0] < 0.85 && f[1] > 0.3 && (f[0] - f[1]) < (s0[0] - s0[1]) && s0[1] > 0.3, 'l · moods are catching, more between friends', f.map((v) => v.toFixed(2)).join('/') + ' vs ' + s0.map((v) => v.toFixed(2)).join('/'));
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
