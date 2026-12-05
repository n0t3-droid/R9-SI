// v0.71 · Länder (src/shared/lands.js): the overworld's lands and peoples (vgen 25).
//  a · the Heartland is the Herzwelt's; over 24 × 24 km there are lands of at least four peoples, lands are big (a land's
//      places lie together: neighbours 100 blocks apart share their land 90 % of the time or more)
//  b · the same place is the same land, whatever was asked before (a fresh generator agrees)
//  c · sunlight follows the climate: the sun lands' mean sun above the Herzwelt's, the Herzwelt's above the frost lands'
//  d · skin tones follow the sunlight: the mean tone of 400 people born in the sunniest land darker than in the least sunny;
//      every land has variety (at least 4 tones among 400) and travellers (some tones 3 or more from its middle)
//  e · each people names in its own sound: pools of at least 40 given names, under 10 % shared between two peoples, none
//      blocked or reserved
//  f · the kind of a person does not follow their land: kindness, how outgoing, how curious — the same spread in every land
//  g · old worlds keep everything: no lands before vgen 25
//   node test/lands.js
'use strict';
const W = require('../lab/lib/world.js');
const VR = W.VR, L = VR.Lands;
let fails = 0;
const check = (ok, msg, info) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (info !== undefined ? '  (' + info + ')' : '')); };
console.log('lands');
const g = W.gen(3616214791, 25);
const kinds = {}, sunBy = {};
for (let z = -12000; z <= 12000; z += 1500) for (let x = -12000; x <= 12000; x += 1500) { const o = L.at(g, x, z); kinds[o.kind] = (kinds[o.kind] || 0) + 1; (sunBy[o.kind] || (sunBy[o.kind] = [])).push(o.sun); }
const heart = L.at(g, 0, 0), h2 = L.at(g, 900, -700);
let same = 0, tot = 0;
for (let k = 0; k < 400; k++) { const x = -10000 + (k * 7919) % 20000, z = -10000 + (k * 104729) % 20000; tot++; if (L.at(g, x, z).id === L.at(g, x + 100, z).id) same++; }
check(heart.kind === 'herz' && h2.kind === 'herz' && Object.keys(kinds).length >= 4 && same / tot >= 0.9, 'a · the Heartland is the Herzwelt\'s, four peoples or more, big lands', JSON.stringify(kinds) + ', neighbours ' + (100 * same / tot).toFixed(0) + ' %');
{
  const g2 = W.gen(3616214791, 25);
  let agree = 0; for (let k = 0; k < 60; k++) { const x = (k * 3571) % 18000 - 9000, z = (k * 2741) % 18000 - 9000; if (L.at(g2, x, z).id === L.at(g, x, z).id && L.at(g2, x, z).kind === L.at(g, x, z).kind) agree++; }
  check(agree === 60, 'b · the same place is the same land in a fresh generator', agree + ' / 60');
}
{
  const m = (k) => (sunBy[k] ? sunBy[k].reduce((a, b) => a + b, 0) / sunBy[k].length : NaN);
  const ok = (!sunBy.sonne || m('sonne') > m('herz')) && (!sunBy.frost || m('herz') > m('frost')) && Object.keys(sunBy).length >= 3;
  check(ok, 'c · sunlight follows the climate', Object.keys(sunBy).map((k) => k + ' ' + m(k).toFixed(2)).join(', '));
}
{
  const tone = (sun) => { const c = new Array(7).fill(0); let s = 0; for (let i = 0; i < 400; i++) { const t = L.skin(sun, i * 7919 + 13); c[t]++; s += t; } return { mean: s / 400, kinds: c.filter((v) => v > 0).length, c }; };
  const hi = tone(0.9), lo = tone(0.12), mid = tone(0.45);
  const far = (T, mu) => T.c.reduce((a, v, i) => a + (Math.abs(i - mu) >= 3 ? v : 0), 0);
  check(hi.mean > mid.mean + 1 && mid.mean > lo.mean + 1 && hi.kinds >= 4 && lo.kinds >= 4 && far(hi, Math.round(hi.mean)) > 0 && far(lo, Math.round(lo.mean)) > 0, 'd · tones follow sunlight, with variety and travellers everywhere', 'mean ' + lo.mean.toFixed(2) + ' / ' + mid.mean.toFixed(2) + ' / ' + hi.mean.toFixed(2) + ', tones ' + lo.kinds + ' / ' + hi.kinds);
}
{
  const P = ['herz', 'sonne', 'regen', 'frost', 'hoch', 'kuste'].map((k) => [k, VR.Names.pool(k)]);
  let ok = true, worst = 0;
  for (const [k, p] of P) { if (p.first.length < 40) ok = false; for (const n of p.first.concat(p.sur, p.kids, p.elders)) if (VR.Names.blocked(n) || VR.Names.reserved(n)) { ok = false; console.log('    blocked/reserved', k, n); } }
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const A = new Set(P[i][1].first), sh = P[j][1].first.filter((n) => A.has(n)).length / P[j][1].first.length; if (sh > worst) worst = sh; }
  check(ok && worst < 0.1, 'e · each people names in its own sound', 'most shared ' + (100 * worst).toFixed(0) + ' %');
}
{
  const D = VR.Drives, Pu = VR.Purpose, by = {};
  for (let i = 0; i < 600; i++) { const seed = i * 2654435761 >>> 0, land = L.KINDS[i % 6], d = D.fresh(seed); Pu.init(d, 'farmer', seed, false); const o = by[land] || (by[land] = { emp: 0, ext: 0, open: 0, n: 0 }); o.emp += d.emp; o.ext += d.ext; o.open += d.open; o.n++; }
  const vals = (k) => Object.values(by).map((o) => o[k] / o.n), spread = (k) => Math.max(...vals(k)) - Math.min(...vals(k));
  check(spread('emp') < 0.06 && spread('ext') < 0.1 && spread('open') < 0.1, 'f · a person\'s kind does not follow their land (people are made without it)', 'spread emp ' + spread('emp').toFixed(3) + ', ext ' + spread('ext').toFixed(3) + ', open ' + spread('open').toFixed(3));
}
{
  check(!L.on(W.gen(3616214791, 24)) && L.on(g), 'g · no lands before vgen 25');
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
