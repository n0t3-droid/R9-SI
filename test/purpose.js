// v0.70 · Sinn (src/shared/purpose.js): every person lives for something — caring, making, teaching, exploring, bringing joy,
// looking after the place — and finds meaning in living it; they see who needs help and go to them; kindness grows.
//  a · everyone has a purpose, from their work and their seed (a village has all six, none of them for everyone)
//  b · living one's purpose gives meaning, a day without it lets it fade; meaning lifts the mood
//  c · a choice that serves one's purpose weighs more, the more so the less meaning the day had
//  d · who needs help: the hungry, the lonely, the sad — the strongest need first; nobody when all is well
//  e · who helps: only one who can (a starving person shares no bread), friends first, strangers too
//  f · helping: the need is eased, the helper finds meaning and grows kinder, the helped grows fond and a little kinder too
//  g · evolution: a village of 24 that helps grows kinder over 30 days, spends fewer hours in need and is happier than one
//      that does not
//  h · children dream of the purpose of the grown-ups they love
//  i · the night's thought: a day without meaning becomes an intention for the next, a full day lets it rest
//  j · the save brings it all back
//  k · who they are: the shy are reserved, the energetic outgoing, the curious open, the kind kinder and most often carers
//   node test/purpose.js
'use strict';
const VR = require('./load_shared.js');
const P = VR.Purpose, D = VR.Drives;
let fails = 0;
const check = (ok, msg, info) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (info !== undefined ? '  (' + info + ')' : '')); };
let rs = 4242; const rnd = () => { rs = (rs * 1103515245 + 12345) >>> 0; return rs / 4294967296; };
const mk = (seed, role, o) => { const d = D.fresh(seed); P.init(d, role || 'farmer', seed, false); return Object.assign(d, o || {}); };
console.log('purpose');
{
  const roles = ['farmer', 'crafter', 'trader', 'teacher', 'ranger', 'gardener', 'barista', 'pilot', 'operator', 'cashier'];
  const count = {}; let all = true;
  for (let i = 0; i < 120; i++) { const d = mk(i * 7919 + 3, roles[i % roles.length]); if (P.KINDS.indexOf(d.p) < 0) all = false; count[d.p] = (count[d.p] || 0) + 1; }
  const kinds = Object.keys(count).length, mx = Math.max(...Object.values(count));
  check(all && kinds === 6 && mx < 60, 'a · everyone a purpose, all six in a village, none for everyone', JSON.stringify(count));
  const r1 = mk(5, 'ranger'), t1 = mk(5, 'teacher');
  check(P.KINDS.indexOf(r1.p) >= 0 && P.KINDS.indexOf(t1.p) >= 0, 'a · from work and seed', 'ranger → ' + r1.p + ', teacher → ' + t1.p);
}
{
  const d = mk(9, 'teacher', { p: 'teach', u: 0.4 }), e = mk(9, 'teacher', { p: 'teach', u: 0.4 });
  for (let k = 0; k < 6; k++) { P.tick(d, 30, 'learn'); P.tick(e, 30, 'home'); }
  check(d.u > 0.55 && e.u < 0.4, 'b · living one\'s purpose gives meaning, a day without it fades', d.u.toFixed(2) + ' vs ' + e.u.toFixed(2));
  const hi = mk(9, 'teacher', { u: 0.95 }), lo = mk(9, 'teacher', { u: 0.05 });
  for (const x of [hi, lo]) { x.e = x.f = x.s = x.n = 0.7; x.m = 0.6; D.tick(x, 120, 'home', 2, 0); }
  check(hi.m > lo.m + 0.1, 'b · meaning lifts the mood', hi.m.toFixed(2) + ' vs ' + lo.m.toFixed(2));
}
{
  const want = mk(3, 'farmer', { p: 'explore', u: 0.1 }), full = mk(3, 'farmer', { p: 'explore', u: 0.95 });
  const fw = P.fit(want, 'stroll'), ff = P.fit(full, 'stroll'), fo = P.fit(want, 'plaza');
  check(fw > ff && ff >= 0 && fo === 0 && fw > 0.05, 'c · a purposeful choice weighs more, more after an empty day', fw.toFixed(3) + ' / ' + ff.toFixed(3) + ' / other ' + fo);
}
{
  const n1 = P.need(mk(1, 'farmer', { f: 0.1, s: 0.15 })), n2 = P.need(mk(1, 'farmer', { m: 0.2 })), n3 = P.need(mk(1, 'farmer', { f: 0.8, s: 0.8, m: 0.7, e: 0.8 }));
  check(n1 && n1.k === 'f' && n2 && n2.k === 'm' && n3 === null, 'd · the hungry, the lonely, the sad — strongest first; nobody when all is well', JSON.stringify([n1, n2, n3]));
}
{
  const b = mk(2, 'farmer', { f: 0.1 });
  const fed = mk(7, 'farmer', { f: 0.8 }), starving = mk(8, 'farmer', { f: 0.2 });
  const sF = P.score(fed, b, 0.7), sS = P.score(fed, b, 0), sN = P.score(starving, b, 0.7);
  check(sF > sS && sS > 0 && sN === 0, 'e · friends first, strangers too, no bread from the starving', sF.toFixed(2) + ' / ' + sS.toFixed(2) + ' / ' + sN);
}
{
  const a = mk(11, 'farmer', { f: 0.8, u: 0.3 }), b = mk(12, 'farmer', { f: 0.1 });
  const u0 = a.u, e0 = a.emp, eb0 = b.emp, f0 = b.f;
  P.give(a, b, 'f', 'A', 'B');
  check(b.f > f0 + 0.25 && a.u > u0 + 0.1 && a.emp > e0 && b.emp > eb0 && (b.W.A || 0) > 0.1, 'f · eased, meaning, kinder, fond', 'f ' + f0.toFixed(2) + '→' + b.f.toFixed(2) + ', u +' + (a.u - u0).toFixed(2) + ', emp ' + e0.toFixed(3) + '→' + a.emp.toFixed(3) + ', W ' + (b.W.A || 0).toFixed(2));
}
// g · a village lives 30 days: needs fall with time, people meet at random; with helping on or off
function village(help) {
  rs = 777;
  const V = []; for (let i = 0; i < 24; i++) V.push(mk(i * 104729 + 1, ['farmer', 'crafter', 'teacher', 'ranger', 'gardener', 'barista'][i % 6]));
  let moodSum = 0, n = 0, needH = 0, helps = 0;
  for (let day = 0; day < 30; day++) {
    for (let hour = 0; hour < 16; hour++) {
      for (const d of V) { const act = ['stroll', 'plaza', 'garden', 'work', 'home', 'learn', 'park', 'cafe'][Math.floor(rnd() * 8)]; d.f = Math.max(0, d.f - rnd() * 0.12); d.s = Math.max(0, d.s - rnd() * 0.1); P.tick(d, 60, act); D.tick(d, 60, act, rnd() < 0.5 ? 1 : 0, 0); if (act === 'cafe' || act === 'home') d.f = Math.min(1, d.f + 0.3); }
      // (everyone in need is near one other person this hour, at random — the neighbour may come over)
      for (let j = 0; j < 24; j++) {
        const b = V[j], nd = P.need(b); if (!nd) continue;
        needH++;
        if (!help) continue;
        let i = Math.floor(rnd() * 23); if (i >= j) i++;
        const a = V[i];
        if (rnd() < P.score(a, b, a.W[j] || 0)) { P.give(a, b, nd.k, String(i), String(j)); helps++; }
      }
      for (const d of V) { moodSum += d.m; n++; }
    }
    for (const d of V) P.reflect(d);
  }
  return { emp: V.reduce((s, d) => s + d.emp, 0) / V.length, mood: moodSum / n, needH, helps };
}
{
  const start = (() => { const V = []; for (let i = 0; i < 24; i++) V.push(mk(i * 104729 + 1, ['farmer', 'crafter', 'teacher', 'ranger', 'gardener', 'barista'][i % 6])); return V.reduce((s, d) => s + d.emp, 0) / 24; })();
  const H = village(true), N = village(false);
  check(H.emp > start + 0.08 && H.emp < 0.9 && H.mood > N.mood + 0.02 && H.needH < N.needH, 'g · a helping village grows kinder, suffers less and is happier', 'kindness ' + start.toFixed(2) + ' → ' + H.emp.toFixed(2) + ' (without helping ' + N.emp.toFixed(2) + '), hours in need ' + H.needH + ' vs ' + N.needH + ', mood ' + H.mood.toFixed(3) + ' vs ' + N.mood.toFixed(3));
  console.log('    (g) ' + JSON.stringify({ start: +start.toFixed(3), helped: +H.emp.toFixed(3), alone: +N.emp.toFixed(3), needHelp: H.needH, needAlone: N.needH, helps: H.helps, moodHelp: +H.mood.toFixed(3), moodAlone: +N.mood.toFixed(3) }));
}
{
  const kid = D.fresh(31); P.init(kid, 'child', 31, true);
  for (let k = 0; k < 40; k++) { P.learnFrom(kid, 'care', 30, 0.8); P.learnFrom(kid, 'make', 30, 0.05); }
  check(P.dream(kid) === 'care', 'h · a child dreams of the purpose of the grown-up they love', P.dream(kid));
}
{
  const empty = mk(41, 'farmer', { u: 0.15, intent: 0 }), full = mk(41, 'farmer', { u: 0.9, intent: 0.8 });
  P.reflect(empty); P.reflect(full);
  check(empty.intent > 0.3 && full.intent < 0.5 && P.fit(empty, P.ACTS[empty.p][0]) > P.fit(mk(41, 'farmer', { u: 0.15, intent: 0 }), P.ACTS[empty.p][0]), 'i · an empty day becomes an intention, a full one lets it rest', empty.intent.toFixed(2) + ' / ' + full.intent.toFixed(2));
}
{
  const d = mk(51, 'teacher', { u: 0.73, emp: 0.61, intent: 0.4 }); d.lean = { care: 0.3, teach: 0.1 };
  const u = D.unpack(JSON.parse(JSON.stringify(D.pack(d))));
  check(u && u.p === d.p && Math.abs(u.u - 0.73) < 0.01 && Math.abs(u.emp - 0.61) < 0.01 && Math.abs(u.intent - 0.4) < 0.01 && Math.abs((u.lean.care || 0) - 0.3) < 0.002, 'j · the save brings purpose, meaning, kindness, intention and dreams back', JSON.stringify({ p: u && u.p, u: u && u.u, emp: u && u.emp }));
}
{
  const many = (trait) => { const L = []; for (let i = 0; i < 80; i++) { const sd = i * 7919 + 5, d = D.fresh(sd); P.init(d, 'farmer', sd, false, trait); L.push(d); } return L; };
  const avg = (L, k) => L.reduce((s, d) => s + d[k], 0) / L.length;
  const shy = many('shy'), en = many('energetic'), cu = many('curious'), ki = many('kind'), no = many(null);
  const care = ki.filter((d) => d.p === 'care').length / ki.length;
  check(avg(shy, 'ext') < 0.9 && avg(en, 'ext') > 1.25 && avg(cu, 'open') > 1.25 && avg(ki, 'emp') > avg(no, 'emp') + 0.12 && care > 0.5, 'k · their trait is who they are', 'ext shy ' + avg(shy, 'ext').toFixed(2) + ' / energetic ' + avg(en, 'ext').toFixed(2) + ', open curious ' + avg(cu, 'open').toFixed(2) + ', kindness kind ' + avg(ki, 'emp').toFixed(2) + ' vs ' + avg(no, 'emp').toFixed(2) + ', carers among the kind ' + (100 * care).toFixed(0) + ' %');
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
