// ============================================================================
// Gehirn · a person's little brain (v0.68): a small network of neurons that learns, by itself, what a free hour is worth in
// which moment — instead of one number per choice. Each person has their own, grown from their seed:
//   input x (9): rested e, fed f, company s, novelty n, mood m (drives.js), the hour (sin, cos of the day), the rain, 1
//   hidden h = tanh(W1 · x)          (H = 6 neurons)
//   output q_k = W2_k · [h, 1]       (one per choice of drives.js EFF: what the person expects it to bring)
// After a choice is over the person sees what it brought (the mood it left, as drives.js learn) and the network moves
// toward it — backpropagation on that one output, a small step (LR): over the days a person learns that the park is lovely
// on a dry evening but not in the rain, that the café helps when they are lonely, … each in their own way, because each
// starts from other weights and lives other days. Plain numbers (9·6 + 7·K ≈ 120), kept in the soul (seelen.js mind.dr.B,
// rounded to 3 places) and so through a save. Pure; drives.js asks it when it weighs a choice.
// ============================================================================
(function (VR) {
  'use strict';
  const B = VR.Brain = {};
  B.NI = 9; B.NH = 6; B.LR = 0.08;
  B.ACTS = ['lunch', 'cafe', 'plaza', 'stroll', 'park', 'garden', 'home', 'play', 'learn'];
  const NI = B.NI, NH = B.NH, NO = B.ACTS.length, N1 = NI * NH, N2 = (NH + 1) * NO;
  const rnd = (seed) => { let s = (seed ^ 0x2545f491) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  // a new brain: small random weights from the seed (each person different), the outputs start near 0 (no opinion)
  B.fresh = function (seed) {
    const r = rnd(seed | 0), w = new Array(N1 + N2);
    for (let i = 0; i < N1; i++) w[i] = (r() * 2 - 1) * 0.6;
    for (let i = N1; i < N1 + N2; i++) w[i] = (r() * 2 - 1) * 0.05;
    return w;
  };
  // the moment as the network sees it: d (drives.js levels), tod (0…24 000 ticks), rain (0…1)
  B.input = function (d, tod, rain, out) {
    const x = out || new Array(NI), a = (tod / 24000) * Math.PI * 2;
    x[0] = d.e * 2 - 1; x[1] = d.f * 2 - 1; x[2] = d.s * 2 - 1; x[3] = d.n * 2 - 1; x[4] = d.m * 2 - 1;
    x[5] = Math.sin(a); x[6] = Math.cos(a); x[7] = (rain || 0) * 2 - 1; x[8] = 1;
    return x;
  };
  const H = new Array(NH);
  function hidden(w, x) { for (let j = 0; j < NH; j++) { let s = 0; for (let i = 0; i < NI; i++) s += w[j * NI + i] * x[i]; H[j] = Math.tanh(s); } return H; }
  // what the person expects choice act to bring now (0 for a choice the brain does not know)
  B.q = function (w, x, act) {
    const k = B.ACTS.indexOf(act); if (k < 0 || !w) return 0;
    const h = hidden(w, x), o = N1 + k * (NH + 1);
    let s = w[o + NH]; for (let j = 0; j < NH; j++) s += w[o + j] * h[j];
    return s;
  };
  // learn: in moment x, choice act brought target — one step of backpropagation on that output (squared error)
  B.learn = function (w, x, act, target) {
    const k = B.ACTS.indexOf(act); if (k < 0 || !w) return;
    const h = hidden(w, x).slice(), o = N1 + k * (NH + 1);
    let q = w[o + NH]; for (let j = 0; j < NH; j++) q += w[o + j] * h[j];
    const err = Math.max(-1, Math.min(1, q - target)), lr = B.LR;
    for (let j = 0; j < NH; j++) {
      const g = err * w[o + j] * (1 - h[j] * h[j]);
      w[o + j] -= lr * err * h[j];
      for (let i = 0; i < NI; i++) w[j * NI + i] -= lr * 0.5 * g * x[i];
    }
    w[o + NH] -= lr * err;
  };
  // rounded for the save (3 places)
  B.pack = (w) => w.map((v) => Math.round(v * 1000) / 1000);
  B.SIZE = N1 + N2;
})(typeof VR !== 'undefined' ? VR : (self.VR = self.VR || {}));
