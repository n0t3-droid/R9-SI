// ============================================================================
// Ambience (A1 Atmosphäre): the sound of the place and the weather — wind, rain and thunder, birds by day among the
// trees, crickets at night in warm places, water near water. All of it is synthesized when the audio starts (no audio
// files). The layers ride one bus; indoors (sky light under 4) and under water the bus is muffled: lowpass 800 Hz and
// −9 dB. Twenty layer nodes and the bus make twenty-two persistent Web Audio nodes (v0.60: a river's stream and rush; v0.66: frogs); a thunder adds three for a few seconds.
// e-music2: surf at open water, the cabin's hum in space (where every air layer is silent), birds weighted by the biome.
// ============================================================================
(function (VR) {
  'use strict';
  const R = VR.R, F = VR.F;
  const RATE = 22050;                  // the loops are synthesized at this rate; the audio graph resamples them
  const EVERY = 0.5;                   // seconds between samples of the place (the world is read about twice a second)
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

  // ---- synthesis: plain sample arrays, seeded, so every visit sounds the same
  function rng(seed) { let s = (seed ^ 0x6d2b79f5) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const white = (n, r) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = r() * 2 - 1; return x; };
  // one-pole filters, in place: lowpass and highpass at a cutoff in Hz
  function lowpass(x, fc) { const a = 1 - Math.exp(-2 * Math.PI * fc / RATE); let y = 0; for (let i = 0; i < x.length; i++) { y += a * (x[i] - y); x[i] = y; } return x; }
  function highpass(x, fc) { const lo = lowpass(x.slice(), fc); for (let i = 0; i < x.length; i++) x[i] -= lo[i]; return x; }
  function normalize(x, peak) { let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); if (m > 0) for (let i = 0; i < x.length; i++) x[i] *= peak / m; return x; }

  // wind: a band of air from 90 to 900 Hz, swelling in gusts that close exactly on the loop
  function genWind(r) {
    const n = RATE * 4, x = highpass(lowpass(white(n, r), 900), 90);
    for (let i = 0; i < n; i++) { const p = i / n; x[i] *= 0.55 + 0.25 * Math.sin(2 * Math.PI * p) + 0.2 * Math.sin(2 * Math.PI * 3 * p + 1.3); }
    return normalize(x, 0.9);
  }
  // rain: hissing noise above 1.5 kHz with drops (short clicks, a few hundred a second)
  function genRain(r) {
    const n = RATE * 3, x = highpass(white(n, r), 1500);
    const rate = 300 / RATE;
    for (let i = 0; i < n; i++) if (r() < rate) { const a = 0.3 + 0.5 * r(); for (let k = 0; k < 40 && i + k < n; k++) x[i + k] += a * Math.exp(-k / 6) * (r() * 2 - 1) * 0.6; }
    return normalize(x, 0.8);
  }
  // water: a band from 300 to 900 Hz, with slow swells
  function genWater(r) {
    const n = RATE * 4, x = highpass(lowpass(white(n, r), 900), 300);
    for (let i = 0; i < n; i++) { const p = i / n; x[i] *= 0.6 + 0.25 * Math.sin(2 * Math.PI * 2 * p) + 0.15 * Math.sin(2 * Math.PI * 5 * p + 0.7); }
    return normalize(x, 0.8);
  }
  // birds: FM chirps and short notes, each panned to its own place in the stereo field (two channels, one loop)
  function genBirds(r) {
    const T = 8, n = RATE * T, L = new Float32Array(n), Rc = new Float32Array(n);
    for (let v = 0; v < 14; v++) {
      const t0 = r() * (T - 0.6), notes = 1 + Math.floor(r() * 4), pan = r();
      const f0 = 2100 + r() * 2200, glide = (r() < 0.5 ? -1 : 1) * (300 + r() * 1100), len = 0.07 + r() * 0.12, amp = 0.12 + r() * 0.12, vib = 30 + r() * 40;
      for (let k = 0; k < notes; k++) {
        const s0 = Math.floor((t0 + k * (len + 0.04 + r() * 0.06)) * RATE), sl = Math.floor(len * RATE);
        let ph = 0;
        for (let i = 0; i < sl; i++) {
          const p = i / sl, f = f0 + glide * p + 80 * Math.sin(2 * Math.PI * vib * i / RATE);
          ph += 2 * Math.PI * f / RATE;
          const env = Math.min(1, p * 40) * Math.pow(1 - p, 1.5), s = Math.sin(ph) * env * amp, j = (s0 + i) % n;
          L[j] += s * (1 - pan); Rc[j] += s * pan;
        }
      }
    }
    let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(L[i]), Math.abs(Rc[i]));
    if (m > 0) for (let i = 0; i < n; i++) { L[i] *= 0.8 / m; Rc[i] *= 0.8 / m; }
    return [L, Rc];
  }
  // crickets: four bursts of pulses (35 Hz) ringing a 4.2 kHz carrier, a little different each time, in a 3 s loop
  function genCrickets(r) {
    const T = 3, n = RATE * T, x = new Float32Array(n);
    for (let b = 0; b < 4; b++) {
      const t0 = b * 0.72 + r() * 0.06, dur = 0.42 + r() * 0.12;
      for (let i = Math.floor(t0 * RATE); i < Math.floor((t0 + dur) * RATE) && i < n; i++) {
        const t = i / RATE - t0, ph = (t * 35) % 1;
        const env = ph < 0.35 ? Math.sin(Math.PI * ph / 0.35) : 0;
        x[i] += env * Math.sin(2 * Math.PI * 4200 * t) * 0.6;
      }
    }
    return normalize(x, 0.7);
  }

  // v0.60 · a river (gen_rivers.js RV.flow): its babble — bubbles that ring and rise in pitch as they burst (a few hundred a
  // second, 350–1500 Hz, each 8–30 ms) over a soft band of moving water; two channels a little apart, so it is around the ear
  function genStream(r) {
    const T = 5, n = RATE * T, L = highpass(lowpass(white(n, r), 1400), 250), Rc = highpass(lowpass(white(n, r), 1400), 250);
    for (let i = 0; i < n; i++) { L[i] *= 0.25; Rc[i] *= 0.25; }
    const per = 260 * T;
    for (let b = 0; b < per; b++) {
      const s0 = Math.floor(r() * n), f0 = 350 + Math.pow(r(), 1.6) * 1150, len = Math.floor((0.008 + r() * 0.022) * RATE), amp = 0.12 + r() * 0.3, pan = r();
      let ph = 0;
      for (let i = 0; i < len; i++) {
        const p = i / len, f = f0 * (1 + 0.9 * p * p);
        ph += 2 * Math.PI * f / RATE;
        const v = Math.sin(ph) * Math.exp(-p * 4) * Math.min(1, p * 25) * amp, j = (s0 + i) % n;
        L[j] += v * (1.2 - pan); Rc[j] += v * (0.2 + pan);
      }
    }
    let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(L[i]), Math.abs(Rc[i]));
    if (m > 0) for (let i = 0; i < n; i++) { L[i] *= 0.8 / m; Rc[i] *= 0.8 / m; }
    return [L, Rc];
  }
  // v0.66 · frogs on a warm night by the water: a few voices, each a croak of rapid pulses (a 220–420 Hz voice, 30–60 pulses a
  // second) repeated a few times, then a pause; panned apart, in a 7 s loop
  function genFrogs(r) {
    const T = 7, n = RATE * T, L = new Float32Array(n), Rc = new Float32Array(n);
    for (let v = 0; v < 5; v++) {
      const f0 = 220 + r() * 200, pr = 30 + r() * 30, pan = r(), amp = 0.25 + r() * 0.2, reps = 2 + Math.floor(r() * 3);
      let t0 = r() * T;
      for (let k = 0; k < reps; k++) {
        const len = 0.18 + r() * 0.14, s0 = Math.floor(t0 * RATE), sl = Math.floor(len * RATE);
        for (let i = 0; i < sl; i++) {
          const t = i / RATE, p = i / sl, pulse = Math.max(0, Math.sin(2 * Math.PI * pr * t));
          const sv = Math.sin(2 * Math.PI * f0 * (1 + 0.08 * p) * t) * pulse * pulse * Math.sin(Math.PI * p) * amp, j = (s0 + i) % n;
          L[j] += sv * (1 - pan); Rc[j] += sv * pan;
        }
        t0 += len + 0.12 + r() * 0.2;
      }
    }
    let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(L[i]), Math.abs(Rc[i]));
    if (m > 0) for (let i = 0; i < n; i++) { L[i] *= 0.8 / m; Rc[i] *= 0.8 / m; }
    return [L, Rc];
  }
  // … and where it falls over a step: a full rush of white water, 150 Hz to 4 kHz, churning (a slow beat in the loop)
  function genRush(r) {
    const n = RATE * 4, x = highpass(lowpass(white(n, r), 4000), 150), lo = lowpass(lowpass(white(n, r), 300), 300);
    for (let i = 0; i < n; i++) { const p = i / n; x[i] = x[i] * (0.8 + 0.12 * Math.sin(2 * Math.PI * 3 * p) + 0.08 * Math.sin(2 * Math.PI * 7 * p + 2.1)) + lo[i] * 3; }
    return normalize(x, 0.8);
  }

  // e-music2 · surf: two waves in a 9 s loop — the swell rises (dark, under 500 Hz), breaks (a broad burst) and washes
  // up the sand (a hiss above 1.5 kHz that fades); the envelope wraps, so the loop closes
  function genSurf(r) {
    const T = 9, n = RATE * T, lo = lowpass(white(n, r), 500), hi = highpass(white(n, r), 1500), mid = highpass(lowpass(white(n, r), 2500), 200), x = new Float32Array(n);
    for (const [t0, a] of [[0, 1], [4.4 + r() * 0.5, 0.8]]) {
      for (let i = 0; i < n; i++) {
        let t = i / RATE - t0; if (t < 0) t += T;
        const swell = t < 1.8 ? Math.pow(t / 1.8, 2) : Math.exp(-(t - 1.8) / 0.9);
        const crash = t < 1.8 ? 0 : Math.exp(-(t - 1.8) / 0.6) * Math.min(1, (t - 1.8) * 30);
        const wash = t < 2.1 ? 0 : Math.exp(-(t - 2.1) / 1.4) * Math.min(1, (t - 2.1) * 4);
        x[i] += a * (0.8 * swell * lo[i] + 0.6 * crash * mid[i] + 0.35 * wash * hi[i]);
      }
    }
    for (let i = 0; i < n; i++) x[i] += 0.12 * lo[i];   // the sea is never quite still
    return normalize(x, 0.8);
  }
  // e-music2 · the cabin: in space the air outside is gone; what remains is the cockpit's (or the suit's) own sound —
  // the fans' hum (60 and 90 Hz with their overtones, whole cycles in the loop) and the air moving through the vents
  function genCabin(r) {
    const T = 4, n = RATE * T, air = lowpass(lowpass(white(n, r), 700), 700), x = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / RATE, p = i / n;
      x[i] = 0.32 * Math.sin(2 * Math.PI * 60 * t) + 0.12 * Math.sin(2 * Math.PI * 120 * t) + 0.16 * Math.sin(2 * Math.PI * 90 * t) + 0.05 * Math.sin(2 * Math.PI * 240 * t)
        + air[i] * 2.2 * (0.8 + 0.2 * Math.sin(2 * Math.PI * p));
    }
    return normalize(x, 0.7);
  }
  // e-music2 · the beds by biome: how much a land sings by day (birds) — a desert little, the snow little, a jungle much
  function birdK(b) { if (!b) return 1; if (b.temp >= 1.5 && b.down <= 0.05) return 0.25; if (b.temp < 0.15) return 0.4; if (/jungle/.test(b.key || '')) return 1.3; return 1; }

  // the leaves of the registry (for "near trees"), built once: one flag per block state
  let LEAF = null;
  const isLeaf = (s) => { if (!LEAF) { LEAF = new Uint8Array(R.stateCount); for (let k = 0; k < R.stateCount; k++) { const t = R.types[R.T.type[k]]; LEAF[k] = t && /leaves|leaf/.test(t.name) ? 1 : 0; } } return LEAF[s] === 1; };

  // f-klang: the open sky's share → how open the sound is (0 shut … 1 open): a wall's foot (half the sky) already sounds
  // nearly open, a narrow lane (a quarter) half, under a roof shut
  const AMB = { openK: (v) => { const x = clamp01((v - 0.04) / 0.5); return Math.pow(x, 0.75); } };
  class Ambience {
    constructor(audio) {
      this.audio = audio; this.ctx = null; this.L = null;
      this.opt = { nature: true, weather: true };          // Natur-Klänge (birds, crickets, water, wind) · Wetter (rain, thunder)
      this.timer = 0; this.S = { lowK: 0, water: 0, trees: 0, valley: 0, indoors: false, river: 0, rapids: 0 };
      this.thunders = 0;
    }
    get lowK() { return this.S.lowK; }
    setOptions(o) { if (o) Object.assign(this.opt, o); }
    // builds the synthesized loops and the graph once for an audio context
    init(ctx) {
      if (this.ctx === ctx || !ctx || !this.audio || !this.audio.amb) return;
      this.ctx = ctx;
      const mkBuf = (chans) => { const b = ctx.createBuffer(chans.length, chans[0].length, RATE); chans.forEach((d, c) => b.getChannelData(c).set(d)); return b; };
      const r = rng(0x5eed1);
      this.noise = mkBuf([normalize(white(RATE * 2, r), 1)]);
      // the bus: everything outside goes through the muffle (indoors, under water) and into the ambient volume
      this.muffle = ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 20000; this.muffle.Q.value = 0.5;
      this.busGain = ctx.createGain(); this.busGain.gain.value = 1;
      this.muffle.connect(this.busGain); this.busGain.connect(this.audio.amb);
      const birds = genBirds(r);
      const bufs = { wind: mkBuf([genWind(r)]), rain: mkBuf([genRain(r)]), water: mkBuf([genWater(r)]), birds: mkBuf(birds), crickets: mkBuf([genCrickets(r)]), surf: mkBuf([genSurf(r)]), cabin: mkBuf([genCabin(r)]), stream: mkBuf(genStream(r)), rush: mkBuf([genRush(r)]), frogs: mkBuf(genFrogs(r)) };   // (e-music2: surf, cabin) (v0.60: a river's stream and rush)
      this.L = {};
      for (const k of Object.keys(bufs)) {
        const src = ctx.createBufferSource(); src.buffer = bufs[k]; src.loop = true;
        const g = ctx.createGain(); g.gain.value = 0;
        src.connect(g); g.connect(this.muffle); src.start(0);
        this.L[k] = { src, g };
      }
    }
    // o: {w (world), eye [x,y,z], E (the environment), biome, speed, underwater}. Samples the place twice a second.
    update(dt, o) {
      const a = this.audio;
      if (!a || !a.ctx || !o) return;
      if (!this.ctx) this.init(a.ctx);
      if (!this.L) return;
      this.timer -= dt;
      if (this.timer > 0) return;
      this.timer = EVERY;
      if ((this.opt.nature || this.opt.weather) && !o.space) this.sample(o);   // (e-music2: in space there is no place to read)   // both switches off: nothing to read, the gains just fall silent
      this.mix(o);
    }
    sample(o) {
      const w = o.w, e = o.eye, S = this.S;
      if (!w || !e) return;
      const x = Math.floor(e[0]), y = Math.floor(e[1]), z = Math.floor(e[2]);
      S.indoors = (w.getLight(x, y, z) >>> 12) < 4 || !!o.underwater;
      // f-klang · Klangbild: how open the place really is (the share of the sky the ear's cell sees, from the light
      // worked out in the background — clockvol.js) — a lane half muffled, a porch a little, the meadow wide open;
      // without it the old rule (indoors or not)
      const sk = VR.ClockVol && VR.ClockVol.skyAt ? VR.ClockVol.skyAt(w, e[0], e[1], e[2]) : null;
      S.open = o.underwater ? 0 : sk === null ? (S.indoors ? 0 : 1) : sk;
      // water and leaves in a 25 × 25 block square (a grid every 4 blocks around the ear)
      let water = 0, trees = 0;
      for (let dz = -12; dz <= 12; dz += 4) for (let dx = -12; dx <= 12; dx += 4) {
        const X = x + dx, Z = z + dz;
        for (let yy = y - 3; yy <= y + 1; yy++) { const st = w.getBlock(X, yy, Z); if (st && (R.T.flags[st] & F.WATER)) { water++; break; } }
        for (let yy = y - 1; yy <= y + 5; yy += 2) { const st = w.getBlock(X, yy, Z); if (st && isLeaf(st)) { trees++; break; } }
      }
      // v0.60 · a river near: its current in the columns round the ear (the flow bytes, gen_rivers.js RV.flow), nearer counts
      // more — in a 33 × 33 square, a point every 4 blocks; fast water (by a step) apart, it rushes
      let river = 0, rapids = 0;
      for (let dz = -16; dz <= 16; dz += 4) for (let dx = -16; dx <= 16; dx += 4) {
        const X = x + dx, Z = z + dz, c = w.col ? w.col(X >> 4, Z >> 4) : null;
        if (!c || !c.flow) continue;
        const f = c.flow[((Z & 15) << 4) | (X & 15)];
        if (!(f & 0x80)) continue;
        const wgt = 1 / (1 + (dx * dx + dz * dz) / 64);
        river += wgt; if (f & 8) rapids += wgt;
      }
      S.river = river; S.rapids = rapids;
      // the lay of the land: lower than the ground around (8 points 20 blocks out) is a valley
      const top = w.topAt(x, z), ring = [[20, 0], [-20, 0], [0, 20], [0, -20], [14, 14], [-14, 14], [14, -14], [-14, -14]];
      let sum = 0; for (const [dx, dz] of ring) sum += w.topAt(x + dx, z + dz);
      S.water = water; S.trees = trees;
      S.valley = clamp01((sum / ring.length - top) / 10);
      S.lowK = Math.max(S.valley, water > 0 ? 1 : 0);   // Nebel lies in valleys and near water (weather.js)
    }
    mix(o) {
      const c = this.ctx, t = c.currentTime, S = this.S, E = o.E || {}, L = this.L, opt = this.opt, b = o.biome || {};
      const rain = clamp01(E.rain || 0), snow = clamp01(E.snow || 0), night = clamp01(E.night || 0), day = 1 - night;
      const windK = clamp01(((E.wind || 1) - 0.6) / 2.4);             // 0 in clear weather, 1 in a storm
      const high = clamp01(((o.eye ? o.eye[1] : 66) - 80) / 140);     // the wind is stronger up high
      const speed = clamp01((o.speed || 0) / 40);                      // and when flying fast
      const dryAir = rain < 0.2 && snow < 0.2;
      const warm = (b.temp === undefined ? 0.6 : b.temp) >= 0.45 && b.precip !== 'snow';
      const nat = opt.nature, wx = opt.weather;
      const g = {
        wind: nat ? (0.06 + 0.16 * windK + 0.12 * high + 0.1 * speed) * (1 - 0.5 * snow) : 0,
        water: nat ? clamp01(S.water / 8) * 0.35 * (1 - 0.6 * clamp01(S.river / 3)) : 0,
        birds: nat && dryAir ? Math.min(0.5, day * clamp01(S.trees / 5) * 0.45 * birdK(b)) : 0,
        // e-music2: surf where the water is open (a coast: much water around, or the sea's biome)
        surf: nat ? clamp01((S.water - (b.ocean || /beach|shore/.test(b.key || '') ? 6 : 18)) / 16) * 0.4 : 0,
        cabin: 0,
        // v0.60: a river babbles, a step rushes (the river's water then takes the place of the still water's swell)
        stream: nat ? clamp01(S.river / 3) * 0.38 : 0,
        rush: nat ? clamp01(S.rapids / 1.5) * 0.42 : 0,
        // v0.66: frogs at night by the water where it is warm (still water most: a lake's bank, a calm river)
        frogs: nat && night > 0.5 && warm && dryAir ? night * clamp01(S.water / 5) * (1 - 0.5 * clamp01(S.rapids / 1.5)) * 0.32 : 0,
        crickets: nat && night > 0.4 && warm && dryAir ? night * clamp01(0.3 + S.trees / 6) * 0.3 : 0,
        rain: wx && !(b.down <= 0) ? rain * 0.5 : 0,                     // no rain sound in a desert
      };
      if (b.moon || o.space) for (const k in g) g[k] = 0;
      if (o.space) g.cabin = 0.2;   // e-music2: space is silent — only the cockpit's hum and air (or the suit's: bodylife.js)   // u-moons1: no air on a moon — no wind, no birds, nothing carries (the suit's own sound: bodylife.js)
      for (const k in g) L[k].g.gain.setTargetAtTime(g[k], t, 0.4);
      // f-klang: the muffle follows the openness — 800 Hz and −9 dB shut in, 20 kHz and 0 dB under the open sky, in
      // between on a log scale (the open part of the sky is what carries the outside's sound in)
      const op = o.space ? 1 : AMB.openK(S.open === undefined ? (S.indoors ? 0 : 1) : S.open);
      this.muffle.frequency.setTargetAtTime(800 * Math.pow(25, op), t, 0.3);
      this.busGain.gain.setTargetAtTime(0.355 + 0.645 * op, t, 0.3);
      // the birds and the wind come from the sky: a lane hears less of them than the meadow
      for (const k of ['wind', 'birds']) L[k].g.gain.setTargetAtTime(g[k] * (0.45 + 0.55 * op), t, 0.4);
    }
    // one line for the F3 overlay: the layer levels and what the place reads as
    info() {
      const S = this.S, g = (k) => (this.L && this.L[k] ? this.L[k].g.gain.value.toFixed(2) : '–');
      return `wind ${g('wind')} rain ${g('rain')} birds ${g('birds')} crickets ${g('crickets')} water ${g('water')} stream ${g('stream')} rush ${g('rush')} frogs ${g('frogs')} · trees ${S.trees} water ${S.water} valley ${S.valley.toFixed(2)}${S.indoors ? ' · indoors' : ''}`;
    }
    // a bolt's thunder, delay seconds after the flash: far away it is quieter and duller
    thunder(delay) {
      const c = this.ctx;
      if (!c || !this.noise || !this.opt.weather) return;
      const t = c.currentTime, far = (clamp01(((+delay || 2) - 0.5) / 3.5));
      const src = c.createBufferSource(); src.buffer = this.noise;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900 - 600 * far; f.Q.value = 0.7;
      const g = c.createGain(), peak = 1.1 * (1 - 0.65 * far);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.06); g.gain.exponentialRampToValueAtTime(0.001, t + 3.2 + far);
      src.connect(f); f.connect(g); g.connect(this.muffle);
      src.start(t, Math.random() * 1.5, 4.6);
      this.thunders++;
    }
  }
  VR.Ambience = Ambience; Ambience.openK = AMB.openK;
})(VR);
