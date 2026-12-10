// ============================================================================
// R9-SI Sprache · the trainer: teaches the people's language network from our own sentences (corpus.js) and writes
// src/shared/sprache_model.js (the weights, 8-bit with a scale per row, as base64). Plain JavaScript, no libraries:
// SGD on the cross-entropy, the input's rows updated sparsely, a tenth of the input features dropped while training (so a
// missing word does not throw it), held-out templates measured after each epoch.
//   node lab/sprache/train.js [--hidden 40] [--epochs 24] [--per 40] [--seed 7] [--all 1] [--out src/shared/sprache_model.js]
// ============================================================================
'use strict';
const fs = require('fs'), path = require('path');
global.self = global;
require('../../src/shared/sprache.js');
const S = global.VR.Sprache, C = require('./corpus.js');
const A = {}; for (let i = 2; i < process.argv.length; i += 2) A[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
if (A.d) S.D = +A.d; else S.D = 8192;   // (v0.73: thirteen languages — more pieces of words, more buckets)
const H = +(A.hidden || 48), EPOCHS = +(A.epochs || 20), D = S.D, NI = C.INTENTS.length;
const OUT = A.out || path.join(__dirname, '../../src/shared/sprache_model.js');
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const r = rng(+(A.seed || 7));
const train = C.examples({ split: 'train', per: +(A.per || 40), seed: 11 }).map((e) => ({ x: S.feats(e.text), y: C.INTENTS.indexOf(e.intent), t: e.text, lang: e.lang }));
const test = C.examples({ split: 'test', per: 24, seed: 99 }).map((e) => ({ x: S.feats(e.text), y: C.INTENTS.indexOf(e.intent), t: e.text, de: e.de, lang: e.lang }));
console.log('train', train.length, 'test (unseen templates)', test.length, 'intents', NI, 'D', D, 'H', H);
// the weights
const W1 = new Float32Array(D * H), B1 = new Float32Array(H), W2 = new Float32Array(NI * H), B2 = new Float32Array(NI);
for (let i = 0; i < W1.length; i++) W1[i] = (r() * 2 - 1) * 0.1;
for (let i = 0; i < W2.length; i++) W2[i] = (r() * 2 - 1) * Math.sqrt(2 / H);
const h = new Float32Array(H), hp = new Float32Array(H), o = new Float32Array(NI), dh = new Float32Array(H);
function forward(x, drop) {
  for (let j = 0; j < H; j++) hp[j] = B1[j];
  for (let k = 0; k < x.idx.length; k++) { if (drop && r() < 0.1) continue; const i = x.idx[k], v = x.val[k], off = i * H; for (let j = 0; j < H; j++) hp[j] += v * W1[off + j]; }
  for (let j = 0; j < H; j++) h[j] = hp[j] > 0 ? hp[j] : 0;
  let mx = -1e9;
  for (let c = 0; c < NI; c++) { let s = B2[c]; const off = c * H; for (let j = 0; j < H; j++) s += W2[off + j] * h[j]; o[c] = s; if (s > mx) mx = s; }
  let sum = 0; for (let c = 0; c < NI; c++) { o[c] = Math.exp(o[c] - mx); sum += o[c]; }
  for (let c = 0; c < NI; c++) o[c] /= sum;
}
function step(x, y, lr) {
  forward(x, true);
  dh.fill(0);
  for (let c = 0; c < NI; c++) {
    const g = o[c] - (c === y ? 1 : 0), off = c * H;
    for (let j = 0; j < H; j++) { dh[j] += g * W2[off + j]; W2[off + j] -= lr * (g * h[j] + 1e-5 * W2[off + j]); }
    B2[c] -= lr * g;
  }
  for (let j = 0; j < H; j++) if (hp[j] <= 0) dh[j] = 0;
  for (let k = 0; k < x.idx.length; k++) { const i = x.idx[k], v = x.val[k], off = i * H; for (let j = 0; j < H; j++) W1[off + j] -= lr * v * dh[j]; }
  for (let j = 0; j < H; j++) B1[j] -= lr * dh[j];
}
function acc(set) { let ok = 0; const by = {}; for (const e of set) { forward(e.x, false); let b = 0; for (let c = 1; c < NI; c++) if (o[c] > o[b]) b = c; const q = by[e.lang] || (by[e.lang] = [0, 0]); q[1]++; if (b === e.y) { ok++; q[0]++; } } const r = { all: ok / set.length, by: {} }; for (const l in by) r.by[l] = by[l][0] / by[l][1]; return r; }
const fmtBy = (a) => Object.keys(a.by).map((l) => l + ' ' + (100 * a.by[l]).toFixed(0)).join(', ');
const t0 = Date.now();
for (let ep = 0; ep < EPOCHS; ep++) {
  const lr = 0.25 * Math.pow(0.88, ep);
  for (let i = train.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = train[i]; train[i] = train[j]; train[j] = t; }
  for (const e of train) step(e.x, e.y, lr);
  if (ep % 4 === 3 || ep === EPOCHS - 1) { const a = acc(test), b = acc(train.slice(0, 3000)); console.log('epoch', ep + 1, 'train', (100 * b.all).toFixed(1) + ' %', 'unseen', (100 * a.all).toFixed(1) + ' % (' + fmtBy(a) + ')', ((Date.now() - t0) / 1000).toFixed(1) + ' s'); }
}
// the misses on unseen phrasings (the corpus's gaps)
const miss = {};
for (const e of test) { forward(e.x, false); let b = 0; for (let c = 1; c < NI; c++) if (o[c] > o[b]) b = c; if (b !== e.y) { const k = C.INTENTS[e.y] + ' → ' + C.INTENTS[b]; (miss[k] || (miss[k] = [])).push(e.t); } }
const ms = Object.entries(miss).sort((a, b) => b[1].length - a[1].length).slice(0, 14);
for (const [k, L] of ms) console.log('  miss', k, L.length, '·', L.slice(0, 2).join(' | '));
// the model the game ships: measured above on phrasings it never saw, then (--all 1, the default) taught again from the
// start on every template, the held-back ones too — the measure stays the honest one, the people know every phrasing
const unseenA = acc(test), unseenAcc = unseenA.all;
if (+(A.all === undefined ? 1 : A.all)) {
  const more = C.examples({ split: 'test', per: +(A.per || 40), seed: 13 }).map((e) => ({ x: S.feats(e.text), y: C.INTENTS.indexOf(e.intent), t: e.text }));
  const all = train.concat(more);
  const r2 = rng(+(A.seed || 7));
  for (let i = 0; i < W1.length; i++) W1[i] = (r2() * 2 - 1) * 0.1;
  for (let i = 0; i < W2.length; i++) W2[i] = (r2() * 2 - 1) * Math.sqrt(2 / H);
  B1.fill(0); B2.fill(0);
  for (let ep = 0; ep < EPOCHS; ep++) {
    const lr = 0.25 * Math.pow(0.88, ep);
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(r2() * (i + 1)); const t = all[i]; all[i] = all[j]; all[j] = t; }
    for (const e of all) step(e.x, e.y, lr);
  }
  console.log('taught again on all', all.length, 'examples · all templates now', (100 * acc(test).all).toFixed(1) + ' % of the held-back ones');
}
// ---- v0.73 · which language: a softmax over the Latin-script languages, straight on the features (Arabic, Cyrillic, Han
// and Kana are known by their script — sprache.js S.lang)
const LCODES = C.LANGS.filter((l) => ['ar', 'ru', 'zh', 'ja'].indexOf(l) < 0), NL = LCODES.length;
const WL = new Float32Array(NL * D), BL = new Float32Array(NL), zl = new Float32Array(NL);
function langZ(x) { let mx = -1e9; for (let c = 0; c < NL; c++) { let s0 = BL[c]; const off = c * D; for (let k = 0; k < x.idx.length; k++) s0 += WL[off + x.idx[k]] * x.val[k]; zl[c] = s0; if (s0 > mx) mx = s0; } let sum = 0; for (let c = 0; c < NL; c++) { zl[c] = Math.exp(zl[c] - mx); sum += zl[c]; } for (let c = 0; c < NL; c++) zl[c] /= sum; }
{
  const L0 = train.filter((e) => LCODES.indexOf(e.lang) >= 0), LT = test.filter((e) => LCODES.indexOf(e.lang) >= 0);
  const r3 = rng(5);
  for (let ep = 0; ep < 6; ep++) {
    const lr = 0.5 * Math.pow(0.7, ep);
    for (let i = L0.length - 1; i > 0; i--) { const j = Math.floor(r3() * (i + 1)); const t = L0[i]; L0[i] = L0[j]; L0[j] = t; }
    for (const e of L0) { langZ(e.x); const y = LCODES.indexOf(e.lang); for (let c = 0; c < NL; c++) { const g = zl[c] - (c === y ? 1 : 0); if (Math.abs(g) < 1e-4) continue; const off = c * D; for (let k = 0; k < e.x.idx.length; k++) WL[off + e.x.idx[k]] -= lr * g * e.x.val[k]; BL[c] -= lr * g; } }
  }
  let ok = 0, okS = 0, nS = 0; for (const e of LT) { langZ(e.x); let b = 0; for (let c = 1; c < NL; c++) if (zl[c] > zl[b]) b = c; const hit = LCODES[b] === e.lang; if (hit) ok++; if (e.t.split(' ').length <= 3) { nS++; if (hit) okS++; } }
  console.log('language of a line (Latin script, held-back):', (100 * ok / LT.length).toFixed(1) + ' %', '· lines of 1–3 words', (100 * okS / Math.max(1, nS)).toFixed(1) + ' %');
}
// 8-bit with a scale per row
function q8(W, rows, cols) { const q = new Int8Array(rows * cols), sc = new Float32Array(rows); for (let i = 0; i < rows; i++) { let m = 0; for (let j = 0; j < cols; j++) m = Math.max(m, Math.abs(W[i * cols + j])); const s = m > 0 ? m / 127 : 1; sc[i] = s; for (let j = 0; j < cols; j++) q[i * cols + j] = Math.round(W[i * cols + j] / s); } return { q, sc }; }
const a1 = q8(W1, D, H), a2 = q8(W2, NI, H);
const b64 = (ta) => Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength).toString('base64');
const a3 = q8(WL, NL, D);
const M = { D, H, intents: C.INTENTS, w1: b64(a1.q), s1: b64(a1.sc), b1: b64(B1), w2: b64(a2.q), s2: b64(a2.sc), b2: b64(B2), langs: C.LANGS, lang: { codes: LCODES, w: b64(a3.q), s: b64(a3.sc), b: b64(BL) } };
const js = '// ============================================================================\n' +
  '// Sprache · the trained network of the people\'s own language AI (written by lab/sprache/train.js from lab/sprache/corpus.js —\n' +
  '// our own sentences; do not edit by hand). ' + C.LANGS.length + ' languages, ' + NI + ' meanings, ' + D + ' features, ' + H + ' neurons, 8-bit weights;\n' +
  '// on phrasings it never saw (a fifth of the templates, held back) ' + (100 * unseenAcc).toFixed(1) + ' % right before it was taught them too\n' +
  '// (' + fmtBy(unseenA) + ').\n' +
  '// ============================================================================\n' +
  '(function (VR) {\n  \'use strict\';\n  VR.Sprache = VR.Sprache || {};\n  VR.Sprache.MODEL = ' + JSON.stringify(M) + ';\n' +
  '})(typeof VR !== \'undefined\' ? VR : (typeof self !== \'undefined\' ? (self.VR = self.VR || {}) : (global.VR = global.VR || {})));\n';
fs.writeFileSync(OUT, js);
// the quantised network measured again, as the game will run it
S.load(M);
let okq = 0; for (const e of test) { const u = S.probs(e.t); let b = 0; for (let c = 1; c < NI; c++) if (u.p[c] > u.p[b]) b = c; if (b === e.y) okq++; }
console.log('written', path.relative(process.cwd(), OUT), (js.length / 1024).toFixed(0) + ' KB', '· unseen accuracy (measured before)', (100 * unseenAcc).toFixed(1) + ' %', '· 8-bit on the held-back set now', (100 * okq / test.length).toFixed(1) + ' %');
