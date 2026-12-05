// v0.63 · Gespräche (src/shared/dialog.js): what two people say from how they are.
//  a · two hungry people agree to eat together (and the plan is kept: plan 'eat'); a hungry one and a full stranger don't
//  b · the answer follows the other's state: a low one answers a glad one so; a fond one comforts a low one
//  c · a lonely one and a fond friend go to the square together
//  d · the turns alternate, every talk has 3 or 4 lines, every key is in both languages with a text for each slot
//  e · fond ones greet and part warmer than strangers
//  f · one fond of the player speaks of them by name, and the other answers by their own liking
//  g · one whose days are full of meaning speaks of what they live for; one who lives for the same knows the feeling
//   node test/dialog.js
'use strict';
const VR = require('./load_shared.js');
const G = VR.Dialog;
require('../src/main/i18n.js'); require('../src/main/lang_de.js'); require('../src/main/lang_en.js');
let fails = 0;
const check = (ok, msg, info) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (info !== undefined ? '  (' + info + ')' : '')); };
let rs = 7; const r = () => { rs = (rs * 1103515245 + 12345) >>> 0; return rs / 4294967296; };
const P = (o) => Object.assign({ name: 'X', lack: '', m: 0.55, last: '', w: 0 }, o);
const keys = (t) => t.lines.map((l) => l.k.replace('g.dl.', ''));
console.log('dialogue');
{
  const t = G.talk(P({ name: 'Mira', lack: 'f' }), P({ name: 'Jon', lack: 'f' }), r), u = G.talk(P({ lack: 'f' }), P({ lack: '', w: 0 }), r);
  check(t.plan === 'eat' && keys(t).includes('fToo') && u.plan === '' && keys(u).includes('fFull'), 'a · two hungry go to eat; a full stranger wishes a good meal', keys(t).join(' ') + ' | ' + keys(u).join(' '));
}
{
  const t = G.talk(P({ m: 0.85 }), P({ m: 0.3 }), r), u = G.talk(P({ m: 0.3 }), P({ m: 0.5, w: 0.6 }), r);
  check(keys(t).includes('goodLow') && keys(u).includes('lowFond'), 'b · the answer follows the other: low to glad, fond comfort to low', keys(t).join(' ') + ' | ' + keys(u).join(' '));
}
{
  const t = G.talk(P({ lack: 's' }), P({ w: 0.5 }), r);
  check(t.plan === 'plaza', 'c · a lonely one and a fond friend go to the square', keys(t).join(' '));
}
{
  let ok = true, n = 0;
  const lacks = ['', 'e', 'f', 's', 'n'], ms = [0.2, 0.5, 0.9], lasts = ['', 'lunch', 'cafe', 'plaza', 'stroll', 'park', 'garden', 'home', 'play', 'learn'];
  for (const la of lacks) for (const lb of lacks) for (const ma of ms) for (const last of lasts) for (const w of [0, 0.6]) {
    const t = G.talk(P({ lack: la, m: ma, last, w }), P({ lack: lb, m: 0.5, last, w }), r); n++;
    if (t.lines.length < 3 || t.lines.length > 4) ok = false;
    for (let i = 1; i < t.lines.length - 1; i++) if (t.lines[i].who === t.lines[i - 1].who && t.lines[i].who === t.lines[i + 1].who) ok = false;
  }
  check(ok, 'd · 3 or 4 lines a talk, never three in a row from one', n + ' talks');
  const miss = [], D = VR.I18N.dict;
  for (const k of G.KEYS) for (const L of ['de', 'en']) { const v = D[L] && D[L][k]; if (!Array.isArray(v) || !v.length || v.some((x) => typeof x !== 'string' || !x)) miss.push(L + ':' + k); }
  check(miss.length === 0, 'd · every key in both languages', miss.slice(0, 5).join(' ') || G.KEYS.length + ' keys');
}
{
  const f = G.talk(P({ w: 0.7 }), P({ w: 0.7 }), r), s = G.talk(P({ w: 0 }), P({ w: 0 }), r);
  check(keys(f)[0] === 'hiFond' && keys(s)[0] === 'hi', 'e · fond ones greet warmer', keys(f)[0] + ' vs ' + keys(s)[0]);
}
{
  let found = null;
  for (let i = 0; i < 40 && !found; i++) { const t = G.talk(P({ you: 0.8, pname: 'R9' }), P({ you: 0.6 }), r); if (t.lines.some((l) => l.k === 'g.dl.you')) found = t; }
  check(found && found.lines.some((l) => l.k === 'g.dl.youToo' && l.v.p === 'R9'), 'f · one fond of you speaks of you by name', found ? keys(found).join(' ') : 'never');
}
{
  let found = null;
  for (let i = 0; i < 60 && !found; i++) { const t = G.talk(P({ p: 'care', u: 0.9 }), P({ p: 'care' }), r); if (t.lines.some((l) => l.k === 'g.dl.pp.care')) found = t; }
  check(found && found.lines.some((l) => l.k === 'g.dl.ppSame'), 'g · a full life speaks of its purpose, a kindred one knows it', found ? keys(found).join(' ') : 'never');
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
