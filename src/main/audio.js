// ============================================================================
// Procedural audio (F4 · Klang): footsteps, placing, breaking and crackle by material family (klang.js); the UI voices;
// positional voices (pan and distance, occlusion by the light field); one room reverb for indoors and caves; the
// lowpass under water; the ambience loops (ambience.js); and the generative pentatonic music, seeded by the day.
// Everything is synthesized when the audio starts. No files, no requests.
// ============================================================================
(function (VR) {
  'use strict';
  const R = VR.R, K = VR.Klang;
  const MAX_VOICES = 24;          // world voices alive at once: the next one is dropped
  const HEAR = 48;                // a positional voice beyond this many blocks is silent (no nodes)
  const ROOM_SEND = 0.55, CAVE_SEND = 0.8;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  // the noise hits of the construction site (baustelle.js: hammer, clang, thud, clatter, the start): band, Q, length, level
  // and body of planks, stone and metal (noiseHit)
  const PROFILE = {
    stone: { f: 1400, q: 1.2, d: 0.09, g: 0.5, thump: 110 },
    planks: { f: 700, q: 2.5, d: 0.08, g: 0.6, thump: 200, knock: 1 },
    metal: { f: 2400, q: 8, d: 0.25, g: 0.35, clang: 1 },
  };

  // the room's impulse, synthesized: a noise tail that darkens as it decays, with a few early reflections. The room is
  // 1.3 s; a cave is 2.6 s and darker. Made once; seeded, so every start sounds the same.
  function impulse(c, secs, t60, cave, pre, seed, dark) {
    const sr = c.sampleRate, n = Math.floor(sr * secs), buf = c.createBuffer(2, n, sr);
    const p0 = Math.floor(pre * sr), decay = Math.pow(10, -3 / (t60 * sr));
    const taps = cave ? [[0.021, 0.5], [0.048, 0.36], [0.083, 0.24], [0.127, 0.16]] : [[0.007, 0.5], [0.013, 0.4], [0.019, 0.32], [0.027, 0.26], [0.035, 0.18], [0.046, 0.12]];
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let s = (seed + ch * 7919) >>> 0, y = 0, env = 1;
      for (let i = p0; i < n; i++) {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        const x = s / 2147483648 - 1, a = (cave ? 0.22 - 0.1 * (i / n) : 0.6 - 0.35 * (i / n)) * (dark ? 0.45 : 1);
        y += a * (x - y);
        d[i] = y * env; env *= decay;
      }
      for (const [tt, g] of taps) { const i = Math.floor(tt * sr) + (ch ? 37 : 0); if (i < n) d[i] += ch ? -0.8 * g : g; }
    }
    return buf;
  }

  const SCORE2_KEYS = ['aware', 'place', 'people', 'season', 'festId', 'journey', 'storm', 'rain', 'snowing', 'dusk'];   // e-score2
  class Audio {
    constructor() {
      this.ctx = null; this.enabled = true;
      this.vol = { master: 0.8, sfx: 0.9, music: 0.45, ambient: 0.6, voice: 0.8 };
      // e-music: the adaptive score (score.js's director on the audio clock, scoresynth.js's voices); Very Low: fewer voices,
      // no reverb on the music (setLowEnd)
      this.score = VR.Score ? new VR.Score.Director({ seed: 1 }) : null; this.scoreDay = -1; this.run = null; this.lowEnd = false; this.tier = 1;   // (e-music2: tier 0 Very Low … 3 High: setTier)
      this.mvEnd = []; this.mvN = []; this.sc = {}; this.wanders = 0; this.tickNext = 0;
      this.loops = {};
      this.music = { next: 0, bar: 0, chord: 0, mood: 'day', intensity: 0, scan: 0, hostile: false, village: false, duckT: 1, planDay: -1, plan: null, rng: null };
      this.L = { x: 0, y: 0, z: 0, yaw: 0, sky: 15, underwater: false, w: null };
      this.cave = false; this.irAt = 0; this.roomT = -1; this.muT = -1;
      this.live = [];                       // the end times of the world voices alive
      this.counts = {};                     // how many of each sound were played (the tests and the F3 overlay read it)
      this.noteLog = new Int16Array(512); this.noteCount = 0;   // the MIDI notes the music scheduled
    }
    // builds the graph once for a context: an external one (the tests) or the browser's
    init(ext) {
      if (this.ctx || (!this.enabled && !ext)) return;
      if (ext) this.ctx = ext;
      else { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.enabled = false; return; } }
      const c = this.ctx;
      this.master = c.createGain(); this.master.gain.value = this.vol.master;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      this.master.connect(comp);
      this.monoNode = c.createGain(); comp.connect(this.monoNode); this.monoNode.connect(c.destination);   // e-access: the mono switch (VR.A11y.applyMono)
      // the world's sound: dry (sfx) through a lowpass that muffles it under water, and wet (the room) into the convolver
      this.sfx = c.createGain(); this.sfx.gain.value = this.vol.sfx;
      this.sfxMuffle = c.createBiquadFilter(); this.sfxMuffle.type = 'lowpass'; this.sfxMuffle.frequency.value = 20000; this.sfxMuffle.Q.value = 0.5;
      this.sfx.connect(this.sfxMuffle); this.sfxMuffle.connect(this.master);
      this.worldIn = c.createGain(); this.worldIn.connect(this.sfx);
      this.room = c.createGain(); this.room.gain.value = 0;                 // the room send: 0 outdoors, on indoors and in caves
      this.worldIn.connect(this.room);
      this.amb = c.createGain(); this.amb.gain.value = this.vol.ambient;
      this.ambLift = c.createGain(); this.ambLift.gain.value = 1; this.amb.connect(this.ambLift); this.ambLift.connect(this.master);   // e-score2: nature a little louder while the music rests
      this.mus = c.createGain(); this.mus.gain.value = this.vol.music; this.mus.connect(this.master);
      this.musTalk = c.createGain(); this.musTalk.gain.value = 1; this.musTalk.connect(this.mus);   // e-music: dialogue ducks all the music
      this.musDuck = c.createGain(); this.musDuck.gain.value = 1; this.musDuck.connect(this.musTalk);   // a hostile mob ducks the calm layers
      this.musAct = c.createGain(); this.musAct.gain.value = 1; this.musAct.connect(this.musTalk);   // e-music: the fight's music (not ducked by the mob)
      this.vox = c.createGain(); this.vox.gain.value = this.vol.voice; this.vox.connect(this.master);   // e-music: Stimmen (Funke, the villagers)
      // one convolver at a time: the room's impulse, or the cave's while the send is muted (swapped in listen)
      this.irRoom = impulse(c, 1.3, 0.9, false, 0.004, 0x51ed1);
      this.irCave = impulse(c, 2.6, 2.4, true, 0.03, 0xca7e);
      this.revGain = c.createGain(); this.revGain.gain.value = 0.35; this.revGain.connect(this.master);
      this.musRev = c.createGain(); this.musRev.gain.value = 0.6; this.mus.connect(this.musRev);
      this.rev = null; this.setRev(this.irRoom);
      // noise buffer (the source of every hit, step and crackle)
      const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      this.noise = nb;
      this.buildTier();   // e-music2: the music's room (Balanced+) and chorus (High)
      if (c.state === 'suspended') c.resume();
    }
    resume() { if (!this.ctx) this.init(); else if (this.ctx.state === 'suspended') this.ctx.resume(); }
    setVolumes(v) {
      Object.assign(this.vol, v); if (v && v.calm !== undefined && this.score) this.score.calm = !!v.calm;   // e-music: Ruhige Musik
      if (v && v.less !== undefined && this.score) this.score.less = !!v.less;   // e-score2: Musik seltener
      if (this.vol.music <= 0 && this.run) { this.run.stopAt = 0; this.run = null; if (this.score) this.score.cue = null; }   // e-score2: muted — the cue stops (nothing more is scheduled)
      if (!this.ctx) return; this.master.gain.value = this.vol.master; this.sfx.gain.value = this.vol.sfx; this.mus.gain.value = this.vol.music; this.amb.gain.value = this.vol.ambient;
      if (this.vox) this.vox.gain.value = this.vol.voice === undefined ? 0.8 : this.vol.voice;
    }
    // e-music · Very Low: the music sends nothing into the convolver, and plays fewer voices (musCap)
    setLowEnd(on) { this.lowEnd = !!on; if (!this.ctx || !this.musRev) return; this.musRev.disconnect(); if (!this.lowEnd && this.rev) this.musRev.connect(this.rev); }
    // e-music2 · the music's cost tier (game.js: Very Low 0, Low 1, Balanced 2, High / Ultra 3). Balanced+: a soft room —
    // four feedback combs (delays of 31 … 47 ms, the feedback lowpassed so the tail darkens), not a convolver; High: a
    // chorus (one delay swept by a slow LFO) on strings and pads, and each cue's shared vibrato LFO (startCue)
    setTier(n) { n = Math.max(0, Math.min(3, n | 0)); const was = this.tier; this.tier = n; this.setLowEnd(n === 0); if (this.ctx && was !== n) this.buildTier(); }
    buildTier() {
      const c = this.ctx; if (!c || !c.createDelay) return;
      if (this.tier >= 2 && !this.roomIn) {
        this.roomIn = c.createGain(); this.roomIn.gain.value = 1;
        this.roomOut = c.createGain(); this.roomOut.gain.value = 0.2; this.roomOut.connect(this.musTalk);
        this.combs = [];
        for (const [dt, fb] of [[0.0311, 0.76], [0.0367, 0.74], [0.0413, 0.72], [0.0471, 0.7]]) {
          const dl = c.createDelay(0.1); dl.delayTime.value = dt;
          const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3400; lp.Q.value = 0.3;
          const g = c.createGain(); g.gain.value = fb;
          this.roomIn.connect(dl); dl.connect(lp); lp.connect(g); g.connect(dl); dl.connect(this.roomOut);
          this.combs.push(dl, lp, g);
        }
      } else if (this.tier < 2 && this.roomIn) {
        this.roomIn.disconnect(); this.roomOut.disconnect(); for (const x of this.combs) x.disconnect(); this.roomIn = this.roomOut = null; this.combs = null;
      }
      if (this.tier >= 3 && !this.choIn) {
        this.choIn = c.createGain(); this.choIn.gain.value = 1;
        const dl = c.createDelay(0.05); dl.delayTime.value = 0.017;
        const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.63;
        const dep = c.createGain(); dep.gain.value = 0.0035; lfo.connect(dep); dep.connect(dl.delayTime); lfo.start();
        const out = c.createGain(); out.gain.value = 0.45; this.choIn.connect(dl); dl.connect(out); out.connect(this.musTalk);
        this.cho = [dl, lfo, dep, out];
      } else if (this.tier < 3 && this.choIn) {
        this.choIn.disconnect(); for (const x of this.cho) { x.disconnect(); if (x.stop) x.stop(); } this.choIn = null; this.cho = null;
      }
    }
    count(name) { this.counts[name] = (this.counts[name] | 0) + 1; }
    prune() { const live = this.live, now = this.ctx ? this.ctx.currentTime : 0; let k = 0; for (let i = 0; i < live.length; i++) if (live[i] > now) live[k++] = live[i]; live.length = k; return k; }
    stats() { return { voices: this.prune(), counts: this.counts, notes: this.noteCount }; }
    // the state the tests and the overlay read: the targets the ear has set (the audio params follow them over a few
    // tenths of a second of audio time, so these read at once, also before the audio clock has moved)
    state() { return { indoors: this.L.sky < 4 || this.L.underwater, cave: !!this.cave, underwater: this.L.underwater, muffle: this.muT < 0 ? 20000 : this.muT, room: this.roomT < 0 ? 0 : this.roomT, duck: this.music.duckT, t60: this.room3 ? Math.round(this.room3.t60 * 100) / 100 : 0, roomClass: this.raB === undefined ? null : this.raB }; }

    // the room's convolver. A ConvolverNode takes its buffer once, so the cave's impulse is played by a new node; the old
    // one is cut off (listen mutes the room send for 90 ms before the swap, so its tail has gone by then)
    // v0.56: the impulse of a measured room class (RA.bucket: T60 step × 2 + dark), made once and kept
    irOf(b) {
      this.irs = this.irs || new Map();
      let ir = this.irs.get(b);
      if (!ir) {
        const T = VR.RoomAcoustics.BUCKETS[b >> 1], long = T >= 1.8;
        ir = impulse(this.ctx, Math.min(4.2, T * 1.15 + 0.15), T, long, long ? 0.02 : 0.005, 0x51ed1 + b * 977, (b & 1) === 1);
        this.irs.set(b, ir);
      }
      return ir;
    }
    // v0.56 · a plucked string (VR.KS, Karplus–Strong): one rendered buffer per pitch and brightness, cached
    ksNote(f, t, dur, gain, dest, bright) {
      const c = this.ctx; if (!c || !VR.KS) return this.tone(f, gain, dur, 'triangle', false, t, dest);
      this.ksCache = this.ksCache || new Map();
      const br = bright === undefined ? 0.55 : bright, key = Math.round(f * 4) * 8 + Math.round(br * 7);
      let buf = this.ksCache.get(key);
      if (!buf) {
        const len = Math.min(2.6, Math.max(0.7, 2.2 - Math.log2(f / 110) * 0.35));
        const x = VR.KS.render(f, c.sampleRate, { dur: len, t60: len * 0.75, bright: br, pick: 0.13, seed: key });
        buf = c.createBuffer(1, x.length, c.sampleRate); buf.getChannelData(0).set(x);
        if (this.ksCache.size > 96) this.ksCache.delete(this.ksCache.keys().next().value);
        this.ksCache.set(key, buf);
      }
      const src = c.createBufferSource(), g = c.createGain(), end = t + Math.min(buf.duration, Math.max(dur * 1.6, 0.35));
      src.buffer = buf; g.gain.setValueAtTime(gain * 1.6, t); g.gain.setValueAtTime(gain * 1.6, end - 0.06); g.gain.linearRampToValueAtTime(0, end);
      src.connect(g); g.connect(dest || this.sfx); src.start(t); src.stop(end + 0.01);
      return src;
    }
    setRev(buf) {
      const c = this.ctx;
      if (this.rev) { this.room.disconnect(); this.musRev.disconnect(); this.rev.disconnect(); }
      this.rev = c.createConvolver(); this.rev.buffer = buf;
      this.room.connect(this.rev); if (!this.lowEnd) this.musRev.connect(this.rev); this.rev.connect(this.revGain);
    }
    brass(f, t, dur, gain) {
      const c = this.ctx; if (!c) return;
      const o = c.createOscillator(), o2 = c.createOscillator(), flt = c.createBiquadFilter(), g = c.createGain(), g2 = c.createGain();
      o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = f; o2.frequency.value = f * 1.004; g2.gain.value = 0.3;
      flt.type = 'lowpass'; flt.Q.value = 1.1; flt.frequency.setValueAtTime(f * 1.4, t); flt.frequency.linearRampToValueAtTime(f * 5, t + 0.06); flt.frequency.exponentialRampToValueAtTime(f * 2.2, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.035); g.gain.setValueAtTime(gain * 0.85, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      o.connect(flt); o2.connect(g2); g2.connect(flt); flt.connect(g); g.connect(this.sfx); g.connect(this.rev);
      o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
    }
    // a short burst of filtered noise on the sfx bus, with the body a profile asks for (thump, knock, clang): the ship's
    // switches and buttons (p = {f, q, g, knock?}) and the construction site's planks, stone and metal (PROFILE)
    noiseHit(p, gain, dur, pitchMul) {
      const c = this.ctx; if (!c || !p) return;
      const t = c.currentTime, pm = pitchMul || 1;
      const src = c.createBufferSource(); src.buffer = this.noise; src.playbackRate.value = 0.8 + Math.random() * 0.4;
      const f = c.createBiquadFilter(); f.type = p.hp ? 'highpass' : 'bandpass'; f.frequency.value = p.f * pm * (0.85 + Math.random() * 0.3); f.Q.value = p.q;
      const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * p.g, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(f); f.connect(g); g.connect(this.sfx);
      src.start(t, Math.random() * 1.5, dur + 0.05); src.stop(t + dur + 0.06);
      if (p.thump) this.tone(p.thump * pm, gain * 0.5, dur * 0.8, 'sine');
      if (p.knock) this.tone(p.f * 0.35, gain * 0.35, 0.06, 'triangle');
      if (p.clang) for (const k of [1, 2.76, 5.4]) this.tone(p.f * 0.4 * k, gain * 0.12, p.d * 1.5, 'sine', true);
    }

    // ---------------- the listener: where the ear is, which way it faces, and the place's flags (per frame, numbers only)
    listen(eye, yaw, w, underwater) {
      if (!this.ctx || !eye) return;
      const L = this.L, c = this.ctx, t = c.currentTime;
      L.x = eye[0]; L.y = eye[1]; L.z = eye[2]; L.yaw = +yaw || 0; L.w = w || null; L.underwater = !!underwater;
      L.sky = w ? (w.getLight(Math.floor(eye[0]), Math.floor(eye[1]), Math.floor(eye[2])) >>> 12) : 15;
      const indoors = L.sky < 4 || L.underwater, cave = indoors && eye[1] < 60;
      // the room: when the cave changes, the send is muted, the impulse is swapped 90 ms later, then the send returns
      // v0.56 · Klangphysik: twice a second the room is measured from the blocks round the ear (VR.RoomAcoustics: 48 rays,
      // Kuttruff's mean free path, Eyring's T60) and its impulse class picked; the open air keeps the old two impulses
      const RA = VR.RoomAcoustics;
      if (RA && w && t - (this.raAt || 0) > 0.5) {
        this.raAt = t;
        const m = RA.measure((x, y, z) => w.getBlock(x, y, z), eye[0], eye[1], eye[2]);
        this.room3 = m; const b = RA.bucket(m);
        if (b !== this.raB) { this.raB = b; this.room.gain.setTargetAtTime(0, t, 0.02); this.irAt = t + 0.09; this.roomT = -1; }
      }
      if (cave !== this.cave) { this.cave = cave; this.room.gain.setTargetAtTime(0, t, 0.02); this.irAt = t + 0.09; this.roomT = -1; }
      if (this.irAt && t >= this.irAt) { this.setRev(this.raB !== undefined && this.raB !== null ? this.irOf(this.raB) : this.cave ? this.irCave : this.irRoom); this.irAt = 0; }
      if (!this.irAt) {                                   // automation is sent only when a target changes (Very Low: no per-frame cost)
        let want = this.cave ? CAVE_SEND : indoors ? ROOM_SEND : 0;
        // f-klang: between walls under the open sky (a lane, a courtyard) a little of the room's echo, by how shut the
        // place is (the light worked out in the background knows; steps of a tenth: no automation every frame)
        if (!indoors && w && VR.ClockVol && VR.ClockVol.skyAt && VR.Ambience && VR.Ambience.openK) {
          const sk = VR.ClockVol.skyAt(w, eye[0], eye[1], eye[2]);
          if (sk !== null) want = Math.round(ROOM_SEND * (1 - VR.Ambience.openK(sk)) * 0.6 * 10) / 10;
        }
        if (want !== this.roomT) { this.roomT = want; this.room.gain.setTargetAtTime(want, t, 0.25); }
      }
      const mu = L.underwater ? 900 : VR.BodyLife && VR.BodyLife.vacuum ? (VR.BodyLife.thin ? 2500 : 700) : 20000;   // (u-moons2: thin)   // u-moons1: in vacuum the world is heard only through the suit (bodylife.js)
      if (mu !== this.muT) { this.muT = mu; this.sfxMuffle.frequency.setTargetAtTime(mu, t, 0.2); }
    }
    // where a sound is heard from: the pan (90 % of the side), the distance gain (half at 6 blocks, silent past HEAR)
    // and the occlusion (a source darker than the ear sits behind a wall: 0 open … 1 shut)
    spatial(at) {
      const L = this.L, dx = at[0] - L.x, dy = at[1] - L.y, dz = at[2] - L.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const thin = VR.BodyLife && VR.BodyLife.thin;   // u-moons2: Ocker's 6 mbar — heard to 24 blocks, the high tones gone within 8 (R§2.3)
      if (d > (thin ? 24 : VR.BodyLife && VR.BodyLife.vacuum ? 4 : HEAR)) return null;   // u-moons1: no air carries a sound — only what touches you
      const rx = Math.cos(L.yaw), rz = -Math.sin(L.yaw), hl = Math.sqrt(dx * dx + dz * dz) || 1;
      const pan = clamp((dx * rx + dz * rz) / hl, -1, 1) * 0.9;
      let occ = 0;
      if (L.w) occ = clamp((L.sky - ((L.w.getLight(Math.floor(at[0]), Math.floor(at[1]), Math.floor(at[2])) >>> 12))) / 10, 0, 1);
      if (thin) occ = Math.max(occ, Math.min(1, d / 8));   // u-moons2
      return { pan, gain: 1 / (1 + d / 6), occ };
    }
    // a slot for a world voice until it ends; past MAX_VOICES the new one is dropped
    slot(end) { if (this.prune() >= MAX_VOICES) return false; this.live.push(end); return true; }
    // the input of a world voice: the world bus, or at a place: gain → occlusion lowpass → StereoPanner → the bus.
    // null when the place is beyond earshot or the voices are full (then nothing is built)
    inlet(at, end) {
      if (!at) return this.slot(end) ? this.worldIn : null;
      const sp = this.spatial(at);
      if (!sp || !this.slot(end)) return null;
      const c = this.ctx;
      const vg = c.createGain(); vg.gain.value = sp.gain;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000 * (1 - sp.occ) + 1200 * sp.occ; lp.Q.value = 0.7;
      const pn = c.createStereoPanner(); pn.pan.value = sp.pan;
      vg.connect(lp); lp.connect(pn); pn.connect(this.worldIn);
      return vg;
    }

    // ---------------- a recipe (klang.js) played into dest at time t; returns the time it ends
    // k: the voice's level; pitch: ±6 % variation; band: the timbre (heel or toe); mode: 'hit' | 'step' | 'crackle' | 'break'
    recipe(R0, k, pitch, band, t, dest, mode) {
      const c = this.ctx, crackle = mode === 'crackle';
      let end = t;
      if (R0.dur) {
        const dur = R0.dur, peak = R0.g * k;
        const src = c.createBufferSource(); src.buffer = this.noise; src.playbackRate.value = 0.9 + Math.random() * 0.2;
        const f = c.createBiquadFilter();
        f.type = R0.kind === 'hp' ? 'highpass' : R0.kind === 'lp' ? 'lowpass' : 'bandpass';
        f.frequency.value = clamp(R0.f * pitch * band, 40, 16000); f.Q.value = R0.q;
        const g = c.createGain();
        const n = crackle ? 4 : (R0.clicks | 0);
        if (n) {                                     // micro-clicks: the crackle of breaking progress, the gravel's grains
          const step = crackle ? 0.03 : dur / n, tail = crackle ? 0.012 : step * 0.8;
          g.gain.setValueAtTime(0.0001, t);
          for (let i = 0; i < n; i++) { const u = t + i * step; g.gain.setValueAtTime(peak, u); g.gain.exponentialRampToValueAtTime(0.0008, u + tail); }
        } else {
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
        }
        src.connect(f); f.connect(g); g.connect(dest);
        const span = crackle ? 0.13 : dur;
        src.start(t, Math.random() * 1.2, span + 0.01); src.stop(t + span + 0.01);
        end = Math.max(end, t + span);
      }
      if (R0.body && !crackle) {
        const [f0, f1, d, bg] = R0.body;
        const o = c.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(f0 * pitch, t); o.frequency.exponentialRampToValueAtTime(f1 * pitch, t + d);
        const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(bg * k, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
        o.connect(g); g.connect(dest); o.start(t); o.stop(t + d + 0.01);
        end = Math.max(end, t + d);
      }
      if (R0.ring && !crackle) for (const [hz, rg, rd] of R0.ring) {
        const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = hz * pitch;
        const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(rg * k, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0008, t + rd);
        o.connect(g); g.connect(dest); o.start(t); o.stop(t + rd + 0.01);
        end = Math.max(end, t + rd);
      }
      if (mode === 'break') {                        // the last hit pops, with a pitch rise
        const o = c.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(320 * pitch, t); o.frequency.exponentialRampToValueAtTime(980 * pitch, t + 0.07);
        const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18 * k, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.09);
        o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.1);
        end = Math.max(end, t + 0.09);
      }
      return end;
    }
    // a family's voice ('hit' or 'step') for a block family, at a place (at) or at the player's own body
    famVoice(fam, which, k, at, mode) {
      if (!this.ctx) return null;
      const t = this.ctx.currentTime, end = t + 0.3;
      const dest = this.inlet(at, end);
      if (!dest) return null;
      const R0 = K.RECIPES[fam][which];
      return this.recipe(R0, k, K.pitchFactor(Math.random()) * (this.pitchMul || 1), K.timbre(Math.random()) ? 1.12 : 0.9, t, dest, mode);   // (a-builder: pitchMul — a quick run of placements climbs, buildfx.js)
    }
    familyOf(state) { const t = R.types[R.T.type[state]]; return t ? K.familyOf(t.name, t.o && t.o.sound) : 'stone'; }
    // footsteps: o = {speed, crouch, sprint}. The player's own steps, so no place (they are heard from the body)
    step(state, o) {
      if (!this.ctx || !state) return;
      const fam = this.familyOf(state), sp = o || {};
      this.count('step:' + fam);
      this.famVoice(fam, 'step', 0.6 * K.stepGain(sp.speed, sp.crouch, sp.sprint), null, 'step');
    }
    // place (hit), breaking progress (crackle), the last hit (break, with the pop). at: optional position
    place(state, at) { this.blockSound(state, 'hit', 0.7, at); }
    dig(state, broken, at) { if (broken) this.blockSound(state, 'break', 0.95, at); else this.blockSound(state, 'crackle', 0.35, at); }
    blockSound(state, kind, k, at) {
      if (!this.ctx || !state) return;
      const fam = this.familyOf(state);
      this.count(kind + ':' + fam);
      this.famVoice(fam, 'hit', k, at || null, kind === 'crackle' ? 'crackle' : kind === 'break' ? 'break' : 'hit');
    }

    // the UI voices: never positional, never in the room, never longer than 60 ms, at −18 dBFS
    uiTone(f, peak, dur, type, t, dest, bend) {
      const c = this.ctx, o = c.createOscillator(); o.type = type; o.frequency.value = f;
      if (bend) o.frequency.exponentialRampToValueAtTime(bend, t + dur);
      const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.004);
    }
    // e-music · the UI clicks made consistent: every button of the game's panels clicks the same (one listener on the
    // document, in the capture phase); a click within 40 ms of another is dropped (code that clicks on its own stays one)
    attachUi(doc) {
      if (this.uiOn || !doc || !doc.addEventListener) return; this.uiOn = true;
      doc.addEventListener('pointerdown', (e) => {
        const el = e.target && e.target.closest ? e.target.closest('button, [role="button"], .btn, input[type="checkbox"], input[type="range"], select') : null;
        if (el && this.ctx && !el.disabled) this.play('click');
      }, true);
    }
    ui(name, t) {
      const U = K.UI[name], p = U.peak, out = this.sfx;
      if (name === 'click') { const now = this.ctx.currentTime; if (now - (this.lastClick === undefined ? -1 : this.lastClick) < 0.04) return; this.lastClick = now; }
      if (name === 'click') this.uiTone(1560, p, U.dur, 'sine', t, out);
      else if (name === 'pling') { this.uiTone(1760, p, U.dur, 'sine', t, out); this.uiTone(2637, p * 0.4, 0.05, 'sine', t, out); }
      else if (name === 'bonk') this.uiTone(196, p, U.dur, 'triangle', t, out, 150);
      else if (name === 'rustle') {
        const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noise;
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3800; f.Q.value = 0.9;
        const g = c.createGain(); g.gain.setValueAtTime(0, t);
        for (const u of [0, 0.012, 0.026, 0.041]) { g.gain.setValueAtTime(0.0001, t + u); g.gain.linearRampToValueAtTime(p * 0.8, t + u + 0.002); g.gain.exponentialRampToValueAtTime(0.0008, t + u + 0.012); }
        src.connect(f); f.connect(g); g.connect(out); src.start(t, Math.random() * 0.5, U.dur); src.stop(t + U.dur + 0.004);
      }
    }
    // a sound with a place: opts.at = [x, y, z] (a mob, a villager, a door, a machine) is positional; without it, the body
    play(name, opts) {
      if (!this.ctx) return;
      const c = this.ctx, t = c.currentTime, o = opts || {}, at = o.at || null;
      this.count(name);
      if (K.UI[name]) { this.ui(name, t); return; }
      switch (name) {
        case 'pop': this.uiTone(600 + Math.random() * 300, 0.18, 0.08, 'sine', t, this.sfx); this.uiTone(1200, 0.08, 0.05, 'sine', t, this.sfx); break;
        case 'hurt': { const dest = this.inlet(at, t + 0.3); if (!dest) break; this.recipe(K.RECIPES.carpet.hit, 0.8, K.pitchFactor(Math.random()), 1, t, dest, 'hit'); this.tone(220, 0.35 * (o.vol || 1), 0.18, 'sawtooth', false, t, dest); break; }
        case 'eat': { const dest = this.inlet(at, t + 0.5); if (!dest) break; for (let i = 0; i < 3; i++) this.recipe(K.RECIPES.gravel.hit, 0.4, 1.3, 1, t + i * 0.11, dest, 'hit'); break; }
        case 'levelup': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.18, 0.4, 'triangle', true, t + i * 0.08)); break;
        case 'achievement': [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.16, 0.7, 'sine', true, t + i * 0.09)); break;
        case 'explode': {
          const src = c.createBufferSource(); src.buffer = this.noise;
          const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(80, t + 1.6);
          const g = c.createGain(); g.gain.setValueAtTime(1.4 * (o.vol || 1), t); g.gain.exponentialRampToValueAtTime(0.001, t + 2.0);
          src.connect(f); f.connect(g); g.connect(this.sfx); g.connect(this.rev); src.start(t, 0, 2.1);
          this.tone(55, 0.9, 0.9, 'sine'); break;
        }
        case 'laser': { const oo = this.tone(1800, 0.2, 0.18, 'sawtooth', true); if (oo) oo.frequency.exponentialRampToValueAtTime(220, t + 0.18); break; }
        case 'zap': { const dest = at ? this.inlet(at, t + 0.1) : this.sfx; if (!dest) break; const oo = this.tone(3200, 0.12, 0.08, 'square', false, t, dest); if (oo) oo.frequency.exponentialRampToValueAtTime(600, t + 0.08); break; }
        case 'thunder': { const src = c.createBufferSource(); src.buffer = this.noise; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400; const g = c.createGain(); g.gain.setValueAtTime(0.0, t); g.gain.linearRampToValueAtTime(1.2, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + 4); src.connect(f); f.connect(g); g.connect(this.sfx); g.connect(this.rev); src.start(t, 0, 4); break; }
        case 'splash': { const dest = this.inlet(at, t + 0.6); if (dest) this.recipe(K.RECIPES.water.hit, 1.2, K.pitchFactor(Math.random()), 0.8, t, dest, 'hit'); break; }
        case 'door': {
          // a wooden thock and a creak, at the door when it has a place
          const dest = this.inlet(at, t + 0.4); if (!dest) break;
          this.recipe(K.RECIPES.wood.hit, 0.7, K.pitchFactor(Math.random()), 0.9, t, dest, 'hit');
          this.tone(150, 0.25, 0.12, 'triangle', false, t, dest);
          break;
        }
        case 'chest': { const dest = this.inlet(at, t + 0.3); if (dest) this.recipe(K.RECIPES.wood.hit, 0.6, K.pitchFactor(Math.random()), 0.8, t, dest, 'hit'); break; }
        case 'portal': [220, 277, 330, 440].forEach((f, i) => this.tone(f, 0.12, 2.5, 'sine', true, t + i * 0.15)); break;
        case 'break_tool': this.recipe(K.RECIPES.metal.hit, 1, 1, 1, t, this.sfx, 'hit'); break;
        case 'warp': { const oo = this.tone(80, 0.4, 2.2, 'sawtooth', true); if (oo) oo.frequency.exponentialRampToValueAtTime(1600, t + 2); break; }
        case 'meteor': { const src = c.createBufferSource(); src.buffer = this.noise; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(200, t + 2.5); const g = c.createGain(); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 2.6); src.connect(f); f.connect(g); g.connect(this.sfx); src.start(t, 0, 2.7); break; }
        case 'pet': this.tone(1318, 0.08, 0.1, 'sine', false, t); this.tone(1760, 0.07, 0.16, 'sine', true, t + 0.09); break;
        case 'toast': this.tone(988, 0.1, 0.25, 'sine', true); this.tone(1319, 0.08, 0.35, 'sine', true, t + 0.08); break;
        // ---- ships (flight.js / cockpit.js)
        case 'thump': { const v = (opts && opts.vol) || 0.6; this.tone(62, 0.7 * v, 0.32, 'sine'); this.tone(118, 0.25 * v, 0.12, 'triangle'); this.noiseHit({ f: 260, q: 0.9, g: 0.9 }, v, 0.16, 1); break; }
        case 'boost': {
          const src = c.createBufferSource(); src.buffer = this.noise;
          const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(2400, t + 0.45);
          const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.55, t + 0.06); g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
          src.connect(f); f.connect(g); g.connect(this.sfx); g.connect(this.rev); src.start(t, Math.random(), 1.2);
          const oo = this.tone(48, 0.5, 0.9, 'sawtooth'); if (oo) oo.frequency.exponentialRampToValueAtTime(96, t + 0.6); break;
        }
        case 'servo': { const v = (opts && opts.vol) || 1; const oo = this.tone(170, 0.07 * v, 0.75, 'sawtooth'); if (oo) { oo.frequency.setValueAtTime(170, t); oo.frequency.linearRampToValueAtTime(320, t + 0.6); } this.tone(1900, 0.015 * v, 0.6, 'sine'); break; }
        case 'clunk': { const v = (opts && opts.vol) || 1; this.tone(95, 0.45 * v, 0.14, 'triangle'); this.noiseHit({ f: 900, q: 2, g: 0.6, knock: 1 }, 0.6 * v, 0.06, 1); break; }
        case 'switch': { const v = (opts && opts.vol) || 1; this.noiseHit({ f: 3600, q: 3, g: 0.6 }, 0.55 * v, 0.025, 1); this.tone(2400, 0.05 * v, 0.02, 'square'); break; }
        case 'button': { const v = (opts && opts.vol) || 1; this.noiseHit({ f: 1500, q: 2.5, g: 0.6 }, 0.5 * v, 0.03, 1); this.tone(880, 0.06 * v, 0.06, 'sine'); break; }
        case 'lever': { const v = (opts && opts.vol) || 1; const src = c.createBufferSource(); src.buffer = this.noise; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 1.2; const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.18 * v, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28); src.connect(f); f.connect(g); g.connect(this.sfx); src.start(t, Math.random(), 0.3); this.tone(140, 0.2 * v, 0.1, 'triangle', false, t + 0.22); break; }
        case 'deny': this.tone(220, 0.12, 0.12, 'square'); this.tone(165, 0.12, 0.16, 'square', false, t + 0.12); break;
        case 'static': { const src = c.createBufferSource(); src.buffer = this.noise; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 1.5; const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45); src.connect(f); f.connect(g); g.connect(this.sfx); src.start(t, Math.random(), 0.5); this.tone(1320, 0.04, 0.09, 'sine', false, t + 0.35); break; }
        case 'spool': { const oo = this.tone(90, 0.12, 3.2, 'sawtooth', true); if (oo) oo.frequency.exponentialRampToValueAtTime(520, t + 3); const o2 = this.tone(400, 0.03, 3.2, 'sine'); if (o2) o2.frequency.exponentialRampToValueAtTime(2200, t + 3); break; }
        // ✨ a wonder rises: a slow, soft rising chime (a pentatonic arpeggio, bells with a long tail)
        case 'wonder': [523, 659, 784, 988, 1175, 1319, 1568].forEach((f, i) => { this.tone(f, 0.07, 2.4, 'sine', true, t + i * 0.32); this.tone(f * 2.01, 0.02, 1.6, 'sine', true, t + i * 0.32 + 0.01); }); break;
        // ✨ a wonder found: a bright little fanfare (a rising triad, then the chord held)
        case 'fanfare': [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.42]].forEach(([f, d]) => { this.tone(f, 0.16, d < 0.4 ? 0.3 : 1.6, 'triangle', true, t + d); this.tone(f * 0.5, 0.06, d < 0.4 ? 0.3 : 1.6, 'sawtooth', false, t + d); }); [1047, 1319, 1568].forEach((f) => this.tone(f, 0.08, 1.8, 'sine', true, t + 0.42)); break;
        // 🏗 the construction site (baustelle.js): opts.vol is how near it is (0 … 1)
        case 'bau_start': { const v = (opts && opts.vol) || 1; [784, 1047].forEach((f, i) => this.tone(f, 0.13 * v, 0.55, 'triangle', true, t + i * 0.16)); this.noiseHit(PROFILE.metal, 0.3 * v, 0.2, 0.9); break; }
        case 'hammer': { const v = (opts && opts.vol) || 1; this.noiseHit(PROFILE.planks, 0.55 * v, 0.07, 1.05 + Math.random() * 0.35); this.tone(290 + Math.random() * 170, 0.09 * v, 0.06, 'triangle'); break; }
        case 'clang': { const v = (opts && opts.vol) || 1; this.noiseHit(PROFILE.metal, 0.42 * v, 0.22, 0.7 + Math.random() * 0.2); break; }
        case 'thud': { const v = (opts && opts.vol) || 1; this.noiseHit(PROFILE.stone, 0.4 * v, 0.12, 0.6 + Math.random() * 0.2); break; }
        case 'clatter': { const v = (opts && opts.vol) || 1; for (let i = 0; i < 6; i++) this.noiseHit(PROFILE.metal, 0.26 * v, 0.14, 0.8 + Math.random() * 0.5); [0.09, 0.2, 0.33, 0.45].forEach((d) => this.tone(600 + Math.random() * 900, 0.05 * v, 0.12, 'triangle', false, t + d)); break; }
        case 'twinkle': { const v = (opts && opts.vol) || 1; [1319, 1568, 2093, 2637].forEach((f, i) => this.tone(f, 0.07 * v, 0.6, 'sine', true, t + i * 0.07)); break; }
        case 'bau_fanfare': {   // 🏗 the Richtfest (the ✨ wonders' 'fanfare' is the short bright one)
          const v = (opts && opts.vol) || 1;
          for (const [f, d, l] of [[392, 0, 0.13], [523, 0.13, 0.13], [659, 0.26, 0.13], [784, 0.4, 0.95]]) this.brass(f, t + d, l, 0.11 * v);
          for (const f of [523, 659, 1047]) this.brass(f, t + 0.4, 1.15, 0.055 * v);
          const src = c.createBufferSource(); src.buffer = this.noise; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 5200;
          const g = c.createGain(); g.gain.setValueAtTime(0.0001, t + 0.4); g.gain.linearRampToValueAtTime(0.2 * v, t + 0.42); g.gain.exponentialRampToValueAtTime(0.001, t + 1.9);
          src.connect(hp); hp.connect(g); g.connect(this.sfx); g.connect(this.rev); src.start(t + 0.4, Math.random(), 1.6);
          const o = this.tone(110, 0.4 * v, 0.5, 'sine', false, t + 0.4); if (o) o.frequency.exponentialRampToValueAtTime(55, t + 0.85);
          break;
        }
      }
    }
    // turbine whine of a ship's engines: two oscillators through a band-pass, the pitch follows the spool (0…1.45)
    turbine(level, spool) {
      if (!this.ctx) return;
      const c = this.ctx, t = c.currentTime;
      let L = this.turb;
      if (!L) {
        if (level <= 0.001) return;
        const g = c.createGain(); g.gain.value = 0;
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.5; f.frequency.value = 900;
        const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 260;
        const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 523;
        const g2 = c.createGain(); g2.gain.value = 0.7;
        o1.connect(f); o2.connect(g2); g2.connect(f); f.connect(g); g.connect(this.sfx);
        o1.start(); o2.start();
        L = this.turb = { g, f, o1, o2 };
      }
      const sp = Math.max(0, spool || 0), f0 = 240 + sp * 760;
      L.g.gain.setTargetAtTime(Math.max(0, level), t, 0.2);
      L.o1.frequency.setTargetAtTime(f0, t, 0.3); L.o2.frequency.setTargetAtTime(f0 * 2.013, t, 0.3);
      L.f.frequency.setTargetAtTime(f0 * 1.7, t, 0.3);
    }
    // continuous loops: name → {gain, filter}; level 0..1
    loop(name, level, pitch) {
      if (!this.ctx) return;
      const c = this.ctx;
      let L = this.loops[name];
      if (!L) {
        if (level <= 0.001) return;
        const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
        const f = c.createBiquadFilter();
        const g = c.createGain(); g.gain.value = 0;
        const cfg = { rain: ['highpass', 1200, 0.2], wind: ['bandpass', 400, 0.8], jet: ['bandpass', 900, 1.2], engine: ['lowpass', 300, 4], flyby: ['lowpass', 420, 2.5], water: ['bandpass', 600, 0.6], fire: ['bandpass', 1500, 0.5], cave: ['lowpass', 180, 1], hum: ['bandpass', 180, 2.5], crane: ['bandpass', 380, 2.4], radio: ['bandpass', 1700, 2.2] }[name] || ['lowpass', 500, 1];
        f.type = cfg[0]; f.frequency.value = cfg[1]; f.Q.value = cfg[2];
        src.connect(f); f.connect(g); g.connect(name === 'jet' || name === 'engine' || name === 'flyby' || name === 'crane' ? this.sfx : this.amb);
        src.start();
        let osc = null;
        if (name === 'engine' || name === 'jet' || name === 'flyby' || name === 'hum' || name === 'crane') { osc = c.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 55; const og = c.createGain(); og.gain.value = 0.25; osc.connect(og); og.connect(f); osc.start(); }
        L = this.loops[name] = { src, f, g, osc, base: cfg[1] };
      }
      L.g.gain.setTargetAtTime(level, c.currentTime, 0.25);
      if (pitch && L.osc) L.osc.frequency.setTargetAtTime(40 + pitch * 90, c.currentTime, 0.1);
      if (pitch) L.f.frequency.setTargetAtTime(L.base * (0.7 + pitch * 0.9), c.currentTime, 0.1);
    }
    // a tone (oscillator and envelope). dest: the node to feed (default the sfx bus); rev: a send into the convolver
    tone(freq, gain, dur, type, rev, when, dest) {
      const c = this.ctx; if (!c) return;
      const t = (when || c.currentTime);
      const o = c.createOscillator(); o.type = type || 'sine'; o.frequency.value = freq;
      const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      o.connect(g); g.connect(dest || this.sfx); if (rev) g.connect(this.rev);
      o.start(t); o.stop(t + dur + 0.05);
      return o;
    }

    // ---------------- adaptive generative music: pentatonic, seeded by the day, ducked by a hostile mob
    // s: {night, cave, danger, space, festival, enabled, day, mobs (the entities' list), agents (the villagers)}
    hostileNear(mobs) {
      if (!mobs) return false;
      const L = this.L;
      for (let i = 0; i < mobs.length; i++) {
        const m = mobs[i];
        if (!m || m.dead || !m.def || !m.def.hostile) continue;
        const dx = m.pos[0] - L.x, dy = m.pos[1] - L.y, dz = m.pos[2] - L.z;
        if (dx * dx + dy * dy + dz * dz < 24 * 24) return true;
      }
      return false;
    }
    villageNear(agents) {
      if (!agents) return false;
      const L = this.L;
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        if (!a || !a.pos) continue;
        const dx = a.pos[0] - L.x, dz = a.pos[2] - L.z;
        if (dx * dx + dz * dz < 30 * 30) return true;
      }
      return false;
    }
    updateMusic(dt, s) {
      if (!this.ctx || this.vol.music <= 0 || s.enabled === false) return;
      if (this.score) return this.scoreMusic(dt, s);   // e-music: the adaptive score
      const c = this.ctx, now = c.currentTime, M = this.music;
      // four times a second: is a hostile mob near (the music ducks), is a villager near (the tick)
      M.scan -= dt;
      if (M.scan <= 0) { M.scan = 0.25; M.hostile = this.hostileNear(s.mobs); M.village = this.villageNear(s.agents); }
      const duck = (M.hostile || s.danger) ? 0.25 : 1;
      if (duck !== M.duckT) { M.duckT = duck; this.musDuck.gain.setTargetAtTime(duck, now, duck < 1 ? 0.6 : 2.5); }
      if (now + 0.2 < M.next) return;
      const mood = s.danger ? 'danger' : s.festival ? 'festival' : s.cave ? 'cave' : s.space ? 'space' : s.night > 0.5 ? 'night' : 'day';
      M.mood = mood;
      if (mood === 'festival') { this.festivalBar(now); return; }
      const day = s.day | 0;
      if (M.planDay !== day) { M.planDay = day; M.plan = K.musicPlan(day); M.rng = K.rng(K.seedOf(day) ^ 0x51ed); }
      const plan = M.plan, r = M.rng, beat = mood === 'night' ? 0.7 : mood === 'danger' ? 0.45 : 0.56;
      const barLen = beat * 4, t0 = Math.max(now + 0.05, M.next);
      const density = { day: 0.6, night: 0.4, cave: 0.25, space: 0.5, danger: 0.3 }[mood] || 0.5;
      const ch = plan.prog[M.bar % plan.prog.length];                 // this bar's chord degree
      // pad: the chord (three pentatonic degrees), soft and an octave down
      for (const d of [ch, ch + 2, ch + 4]) this.calmNote(K.degreeMidi(plan, d) - 12, 'pad', barLen * 1.05, t0, mood === 'cave' ? 0.03 : 0.045);
      // bass: the root on the first and third beats
      this.calmNote(K.degreeMidi(plan, ch) - 24, 'bass', beat * 2, t0, 0.07);
      this.calmNote(K.degreeMidi(plan, ch) - 24, 'bass', beat * 2, t0 + beat * 2, 0.05);
      // pluck: the motif, four slots a bar, varied by the day's seed (never the same twice)
      for (let i = 0; i < 4; i++) {
        if (r() > density) continue;
        let d = plan.motif[(M.bar * 2 + i) % plan.motif.length];
        if (r() < 0.2) d += 1;
        this.calmNote(K.degreeMidi(plan, d) + 12, 'pluck', beat * 1.6, t0 + i * beat, 0.05);
      }
      // a village: a soft tick on every beat, the gentle rhythm of the street
      if (M.village) for (let i = 0; i < 4; i++) { this.tick(t0 + i * beat, 0.035); this.count('tick'); }
      M.bar++;
      M.next = t0 + barLen;
    }
    // ✨ a wow moment (t-vista, wowmoment.js): the four-bar rise of klang.js's swellPlan over the day's music plan, in the
    // music bus (bells with a reverb tail); the calm layer waits until it has sounded. Returns the notes scheduled
    swell(day, bar) {
      if (!this.ctx || this.vol.music <= 0 || !K.swellPlan) return 0;
      const c = this.ctx, t0 = c.currentTime + 0.05, M = this.music, L = bar > 0 ? bar : 1, notes = K.swellPlan(K.musicPlan(day | 0), 4, L);
      for (const n of notes) {
        if (n.kind === 'bell') { const i = this.noteCount & 511; this.noteLog[i] = n.midi; this.noteCount++; const f = 440 * Math.pow(2, (n.midi - 69) / 12); this.tone(f, n.gain, n.dur, 'sine', true, t0 + n.t, this.musDuck); this.tone(f * 2.01, n.gain * 0.3, n.dur * 0.7, 'sine', false, t0 + n.t + 0.01, this.musDuck); }
        else this.calmNote(n.midi, n.kind, n.dur, t0 + n.t, n.gain);
      }
      M.next = Math.max(M.next || 0, t0 + 4 * L + 0.4);
      if (this.score) this.score.event('hold', c.currentTime, t0 + 4 * L + 0.4);   // e-music: the score waits for the swell
      return notes.length;
    }
    // one scheduled note of the calm layer: logged (for the tests), then played into the ducked music bus
    calmNote(midi, kind, dur, t, gain) {
      const i = this.noteCount & 511;
      this.noteLog[i] = midi; this.noteCount++;
      const f = 440 * Math.pow(2, (midi - 69) / 12);
      if (kind === 'pad') this.padNote(f, dur, t, gain);
      else if (kind === 'bass') this.tone(f, gain, dur, 'sine', false, t, this.musDuck);
      else this.ksNote(f, t, dur, gain, this.musDuck, 0.5);   // (v0.56: a plucked string, Karplus–Strong)
    }
    // a village tick: a band of noise a few milliseconds long, in the ducked music bus
    tick(t, gain) {
      const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noise;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 6000; f.Q.value = 1.2;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.02);
      src.connect(f); f.connect(g); g.connect(this.musDuck); src.start(t, Math.random() * 0.5, 0.03); src.stop(t + 0.03);
    }
    // a jaunty village band: fiddle-ish melody, plucked bass, drum & claps (I–V–vi–IV in D major)
    festivalBar(now) {
      const M = this.music, beat = 0.27, barLen = beat * 8, t0 = Math.max(now + 0.05, M.next);
      const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
      const root = 62, scale = [0, 2, 4, 5, 7, 9, 11];
      const deg = (d) => root + scale[((d % 7) + 7) % 7] + Math.floor(d / 7) * 12;
      const prog = [0, 4, 5, 3], ch = prog[M.bar % 4];
      const TUNES = [[0, 2, 4, 2, 4, 5, 4, 2], [4, 4, 5, 7, 5, 4, 2, 0], [2, 4, 2, 0, -1, 0, 2, 4], [7, 5, 4, 2, 4, 2, 0, -1]];
      const tune = TUNES[(M.bar >> 1) % 4];
      for (let i = 0; i < 8; i++) {
        if (i % 2 === 1 && Math.random() < 0.18) continue;
        this.pluck(midi(deg(ch + tune[i]) + 12), t0 + i * beat, 0.32, 0.055, i % 4 === 0 ? 'sawtooth' : 'triangle');
      }
      for (let i = 0; i < 8; i += 2) this.pluck(midi(deg(ch + (i % 4 ? 4 : 0)) - 12), t0 + i * beat, 0.4, 0.09, 'triangle');
      this.padNote(midi(deg(ch) - 12), barLen, t0, 0.028);
      for (let i = 0; i < 8; i++) {
        if (i % 4 === 0) this.kick(t0 + i * beat, 0.28);
        if (i % 4 === 2) this.clap(t0 + i * beat);
      }
      M.bar++;
      M.next = t0 + barLen;
    }
    clap(t) {
      const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noise;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.8;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      src.connect(f); f.connect(g); g.connect(this.musDuck); src.start(t, Math.random() * 0.5, 0.15);
    }
    padNote(f, dur, t, gain) {
      const c = this.ctx;
      const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur);
      const flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 900; flt.Q.value = 0.5;
      for (const det of [-6, 6]) { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = det; o.connect(flt); o.start(t); o.stop(t + dur + 0.1); }
      flt.connect(g); g.connect(this.musDuck);
    }
    pluck(f, t, dur, gain, type) { this.ksNote(f, t, dur, gain, this.musDuck, type === 'sawtooth' ? 0.8 : 0.45); }   // (v0.56: Karplus–Strong; the band's downbeats brighter)

    // ---------------- e-music · the adaptive score: the director looks four times a second (score.js), the cue's notes are
    // scheduled half a second ahead on the audio clock (scoresynth.js), within the voice cap; per frame only a compare
    musCap() { return this.lowEnd ? 10 : this.tier >= 3 ? 36 : 28; }   // (e-music2: High 36 — the warm third layer)
    musVoices(at) {
      const now = at !== undefined ? at : this.ctx ? this.ctx.currentTime : 0, E = this.mvEnd, N = this.mvN; let k = 0, sum = 0;
      for (let i = 0; i < E.length; i++) if (E[i] > now) { E[k] = E[i]; N[k] = N[i]; sum += N[i]; k++; }
      E.length = k; N.length = k; return sum;
    }
    // a moment from the game: 'wonder' (a vista, a first visit), 'funke' (he arrives), 'freeing' (an outpost freed)
    cue(name) { if (!this.ctx || !this.score || this.vol.music <= 0) return false; return this.score.event(name, this.ctx.currentTime, this.ctx.currentTime + 4.2); }
    scoreMusic(dt, s) {
      const c = this.ctx, now = c.currentTime, M = this.music, D = this.score, SC = VR.Score;
      M.scan -= dt;
      if (M.scan <= 0) {
        M.scan = 0.25; M.hostile = this.hostileNear(s.mobs); M.village = this.villageNear(s.agents);
        const day = s.day | 0;
        if (this.scoreDay !== day) { this.scoreDay = day; M.plan = K.musicPlan(day); if (D.log.length === 0) D.reseed(K.seedOf(day) ^ 0x5c0e); }
        const x = SC.gather(s.g || VR.game, s, this.sc);
        x.hostile = M.hostile; if (s.colour !== undefined) x.colour = s.colour; if (s.dialogue) x.dialogue = true; if (s.boss) x.boss = s.boss; if (s.outpost) x.outpost = true;
        for (let i = 0; i < SCORE2_KEYS.length; i++) { const k = SCORE2_KEYS[i]; if (s[k] !== undefined) x[k] = s[k]; }   // e-score2: a caller's place context (the tests, the renders)
        const act = D.step(now, x);
        M.mood = x.festival ? 'festival' : D.cue ? D.cue.id : 'quiet';
        if (act && act.type === 'start') this.startCue(act);
        else if (act && act.type === 'fade' && this.run) { const r = this.run; r.bus.gain.setTargetAtTime(0.0001, now, act.len / 4); if (r.wet) r.wet.gain.setTargetAtTime(0.0001, now, act.len / 4); r.stopAt = now + act.len; }
        const duck = (M.hostile || s.danger) ? 0.25 : 1;
        if (duck !== M.duckT) { M.duckT = duck; this.musDuck.gain.setTargetAtTime(duck, now, duck < 1 ? 0.6 : 2.5); }
        const talk = x.dialogue ? 0.35 : 1;
        if (talk !== M.talkT) { M.talkT = talk; this.musTalk.gain.setTargetAtTime(talk, now, talk < 1 ? 0.15 : 0.8); }
        if (x.festival && !x.aware && now + 0.2 >= M.next) this.festivalBar(now);   // (e-score2: the director dances when it knows the place)
        const lift = D.cue ? 1 : 1.25; if (lift !== M.ambQ && this.ambLift) { M.ambQ = lift; this.ambLift.gain.setTargetAtTime(lift, now, 3); }   // e-score2: the nature sounds between the phrases
      }
      const r = this.run; if (!r) return;
      this.pump(r, now, now + 0.5);   // the notes due in the next half second (usually none: one compare)
      // a village: the soft tick on the beat while a calm cue plays
      if (M.village && r.id !== 'adventure' && now < r.stopAt && now >= r.t0 && now + 0.1 >= this.tickNext) { const tt = Math.max(now + 0.05, this.tickNext); this.tick(tt, 0.03); this.count('tick'); this.tickNext = tt + 0.56; }
      if (r.i >= r.evs.length && now > r.stopAt + 2) this.run = null;
    }
    // schedules the run's notes that start before `until` (Infinity: the whole cue at once — test/music.mjs's offline render)
    pump(r, now, until) {
      const evs = r.evs, cap = this.musCap(), SY = VR.ScoreSynth, c = this.ctx;
      while (r.i < evs.length && r.t0 + evs[r.i].t < until) {
        const e = evs[r.i++], t = Math.max(now + 0.01, r.t0 + e.t);
        if (t >= r.stopAt) { r.i = evs.length; break; }
        const v = SY.voicesOf(e.inst, this.lowEnd, this.tier), live = this.musVoices(t);
        if (live + v > cap || (e.pri < 2 && live + v > cap * 0.75)) continue;   // full: the ornaments go first
        if (e.midi) { const i = this.noteCount & 511; this.noteLog[i] = e.midi; this.noteCount++; }
        const out = SY.note(c, r.bus, e, t, { lowEnd: this.lowEnd, rev: this.lowEnd ? null : this.musRev, tier: this.tier, lfo: r.lfo, chorus: r.cho, room: r.wet });
        this.mvEnd.push(out.end); this.mvN.push(v);
      }
    }
    startCue(a) {
      const c = this.ctx, SC = VR.Score, D = this.score;
      // (e-score2: the old cue ends where the new one starts — a stinger on its beat, up to half a second ahead)
      const cut = Math.max(c.currentTime, a.at - 0.06);
      if (this.run) { this.run.bus.gain.setTargetAtTime(0.0001, cut, 0.12); if (this.run.wet) this.run.wet.gain.setTargetAtTime(0.0001, cut, 0.3); this.run.stopAt = Math.min(this.run.stopAt, Math.max(c.currentTime, a.at)); }
      const bus = c.createGain(); bus.gain.value = 1; bus.connect(a.id === 'adventure' ? this.musAct : this.musDuck);
      if (a.fadeIn > 0) { bus.gain.setValueAtTime(0.0001, a.at); bus.gain.linearRampToValueAtTime(1, a.at + a.fadeIn); }   // e-score2: a place's theme fades in
      // e-music2: the director's seed (the form, the variation) and the place's colour; the cue's sends (the room, the
      // chorus) and its vibrato LFO by tier; a moon is airless: the room dry
      const seed = a.seed !== undefined ? a.seed >>> 0 : (K.seedOf(this.scoreDay) ^ (0x51ed + 977 * this.wanders++)) >>> 0;
      const evs = SC.events(a.id, { plan: this.music.plan || K.musicPlan(0), lv: a.lv, variant: a.variant, calm: D.calm, lowEnd: this.lowEnd, seed, colour: a.colour || '', season: a.season === undefined ? -1 : a.season });
      let wet = null, lfo = null;
      if (this.roomIn) { wet = c.createGain(); wet.gain.value = 1; wet.connect(this.roomIn); this.roomOut.gain.setTargetAtTime(a.colour === 'moon' ? 0.0001 : 0.2, c.currentTime, 0.4); }
      if (this.tier >= 3 && !this.lowEnd) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 5.1; lfo = c.createGain(); lfo.gain.value = 7; o.connect(lfo); o.start(a.at); o.stop(a.at + a.dur + 6); }   // ±7 cents
      this.run = { id: a.id, evs, i: 0, t0: a.at, stopAt: a.at + a.dur + 0.01, bus, wet, lfo, cho: this.choIn || null };
      this.count('cue_' + a.id);
    }
    kick(t, gain) { const c = this.ctx; const o = c.createOscillator(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15); const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25); o.connect(g); g.connect(this.musDuck); o.start(t); o.stop(t + 0.3); }
  }
  VR.Audio = Audio;
})(VR);
