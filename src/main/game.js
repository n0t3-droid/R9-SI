// ============================================================================
// Game: boot, title panorama, world lifecycle, main loop, interactions,
// commands, settings & presets, photo mode.
// ============================================================================
(function (VR) {
  'use strict';
  const R = VR.R, F = VR.F;
  // the player's language (lang_de.js / lang_en.js)
  const T = (k, v, fb) => (VR.I18N ? VR.I18N.t(k, v, fb) : (fb !== undefined ? fb : k));
  const PRESETS = {
    // far: F-Far's ring 1 (the forms out to that many chunks, ~1 km on High and Ultra; 0 = none) · rdMax: the top of the
    // render-distance slider (32 on Ultra, 24 elsewhere as before)
    // F9 · Ultra für schwache PCs: Ultra runs Smart Quality too (dynRes on): it steps down only when the frame rate asks, and never lowers a ring or the view distance
    potato: { far: 0, rdMax: 24, upload: 1.5, renderDist: 4, scale: 0.55, shadows: 0, clouds: 1, particles: 0, bloom: false, rays: false, fxaa: false, fancyLeaves: false, dynRes: true, magic: 0.8, horizon: 2, sunShadows: false, tsr: true, fadeIn: false, vxLod: 12, lite: true, sharpen: true, folk: 32, slow: true, wetGround: false, anim: false , matTier: 0, dropShadow: 0, lampGlow: 0, water: 0, bau: 'instant', smoothPlants: 0, smoothFurn: 0 },
    low: { far: 0, rdMax: 24, upload: 2, renderDist: 6, scale: 0.75, shadows: 0, clouds: 1, particles: 1, bloom: true, rays: false, fxaa: false, fancyLeaves: false, dynRes: true, magic: 0.6, horizon: 4, sunShadows: true, tsr: true, fadeIn: true, vxLod: 28, lite: false, folk: 64, slow: false, wetGround: true, anim: true , matTier: 1, dropShadow: 1, lampGlow: 0, water: 1, bau: 'site', smoothPlants: 1, smoothFurn: 1 },
    balanced: { far: 0, rdMax: 24, upload: 2.5, renderDist: 10, scale: 0.9, shadows: 1, clouds: 2, particles: 2, bloom: true, rays: false, fxaa: true, fancyLeaves: true, dynRes: true, magic: 0.8, horizon: 4, sunShadows: true, tsr: true, fadeIn: true, vxLod: 44, lite: false, folk: 100, slow: false, wetGround: true, anim: true , matTier: 2, dropShadow: 1, lampGlow: 1, water: 1, bau: 'site', smoothPlants: 2, smoothFurn: 1 },
    high: { far: 64, rdMax: 24, upload: 3, renderDist: 14, scale: 1, shadows: 2, clouds: 2, particles: 2, bloom: true, rays: true, fxaa: true, fancyLeaves: true, dynRes: true, magic: 0.85, horizon: 4, sunShadows: true, tsr: true, fadeIn: true, vxLod: 64, lite: false, folk: 100, slow: false, wetGround: true, anim: true , matTier: 3, dropShadow: 1, lampGlow: 1, water: 2, bau: 'site', smoothPlants: 2, smoothFurn: 1 },
    ultra: { far: 64, rdMax: 32, upload: 3, renderDist: 16, scale: 1, shadows: 3, clouds: 2, particles: 2, bloom: true, rays: true, fxaa: true, fancyLeaves: true, dynRes: true, magic: 0.9, horizon: 4, sunShadows: true, tsr: true, fadeIn: true, vxLod: 96, lite: false, folk: 120, slow: false, wetGround: true, anim: true , matTier: 3, dropShadow: 1, lampGlow: 1, water: 2, bau: 'site', smoothPlants: 2, smoothFurn: 1 },
  };
  // F9 · Ultra für schwache PCs: „Ultra · Leicht" — Ultra's picture with the four switches that spend the GPU where the eye
  // looks and reuse what did not change (Fern-Cache, Schatten-Takt, Weltgenerierung im Takt, Spiegelung leicht). Every other
  // preset has them off, so a preset change sets them all; ⚡ Automatik starts an integrated GPU on it (bench.js).
  const F9_SW = ['farCache', 'shadowTakt', 'streamTakt', 'reflLite'];
  for (const p in PRESETS) for (const k of F9_SW) PRESETS[p][k] = false;
  PRESETS.ultraLite = Object.assign({}, PRESETS.ultra, { farCache: true, shadowTakt: true, streamTakt: true, reflLite: true });
  // t-light2 · WOW I · Das Licht (light2.js): the light's five switches by preset — Licht-Modell, Kontaktschatten (0–3),
  // Lichtstrahlen im Raum, Luft & Dunst, Farbstimmung; Very Low none of them (its programs and passes as before)
  const L2_SW = VR.Light2 ? VR.Light2.SW : [];
  if (VR.Light2) for (const p in PRESETS) Object.assign(PRESETS[p], VR.Light2.defaults(p));
  // t-sky3 · WOW V · Der Himmel (sky3.js): Himmel (0 · 1 · 2) and Wolken mit Volumen by preset; Very Low none of them
  const S3_SW = VR.Sky3 ? VR.Sky3.SW : [];
  if (VR.Sky3) for (const p in PRESETS) Object.assign(PRESETS[p], VR.Sky3.defaults(p));
  // v-look · Filmblick (look.js): Sonnendunst, Filmpalette (Balanced up), Weite Ferne, Lichtsaum (High up); Very Low and
  // Low none of them (their programs and passes as before)
  const LV_SW = VR.Look ? VR.Look.SW : [];
  if (VR.Look) for (const p in PRESETS) Object.assign(PRESETS[p], VR.Look.defaults(p));
  // x-top · Spitzenbild (xtop.js): Tiefe, Klarheit, Filmkamera — High and up; Very Low, Low and Balanced none of them
  const XT_SW = VR.XTop ? VR.XTop.SW : [];
  if (VR.XTop) for (const p in PRESETS) Object.assign(PRESETS[p], VR.XTop.defaults(p));
  // q-art · Bildregie (qart.js): Laubkronen, Farbdrehbuch, Platzbelag — Balanced and up; Very Low and Low none of them
  const QA_SW = VR.QArt ? VR.QArt.SW : [];
  const Q2_SW = VR.QArt2 ? VR.QArt2.SW : [];   // q-art2: Wiese, Schwebeinseln, Fernkronen
  if (VR.QArt2) for (const p in PRESETS) Object.assign(PRESETS[p], VR.QArt2.defaults(p));
  if (VR.QArt) for (const p in PRESETS) Object.assign(PRESETS[p], VR.QArt.defaults(p));
  const Q3_SW = VR.QArt3 ? VR.QArt3.SW : [];   // q-art3: Runde Kronen (a mesh switch: the job's leaf mode)
  if (VR.QArt3) for (const p in PRESETS) Object.assign(PRESETS[p], VR.QArt3.defaults(p));
  const Q4_SW = VR.QArt4 ? VR.QArt4.SW : [];   // q-art4: Runde Inseln (the far land's isle forms, the near isles' blob)
  if (VR.QArt4) for (const p in PRESETS) Object.assign(PRESETS[p], VR.QArt4.defaults(p));
  // v-light · Lichtpfützen (lightfield.js): the light field round the eye — High and up; Very Low, Low and Balanced off
  const LF_SW = VR.LField ? VR.LField.SW : [];
  if (VR.LField) for (const p in PRESETS) Object.assign(PRESETS[p], VR.LField.defaults(p));
  // t-folk: Echte Menschen (folkgpu.js) — the villagers smooth within 24 blocks from Balanced up; Very Low and Low keep the
  // voxel people (with the same real proportions)
  // F10 · Bandbreite (ipu.js): five switches for the GPUs that share the system's memory — off on every preset but Ultra ·
  // Leicht; on an integrated GPU every preset turns them on (ipuDefaults: a preset change, and once at the first start there).
  // texLite on no preset (it softens far slopes: the player's choice)
  const F10_SW = ['hdrLite', 'postLite', 'zPre', 'texLite', 'dprLite'];
  for (const p in PRESETS) for (const k of F10_SW) PRESETS[p][k] = p === 'ultraLite' && k !== 'texLite' && k !== 'zPre';   // (v0.55.87: zPre on no preset — ipu.js OPT_IN)
  PRESETS.potato.smoothFolk = 0; PRESETS.low.smoothFolk = 0; PRESETS.balanced.smoothFolk = 1; PRESETS.high.smoothFolk = 1; PRESETS.ultra.smoothFolk = 1; PRESETS.ultraLite.smoothFolk = 1;
  // t-folk2: the people in the shadow map (folkgpu.js castShadows) where there is one — Balanced and up
  for (const p in PRESETS) PRESETS[p].folkShadow = PRESETS[p].shadows > 0 ? 1 : 0;
  // t-motion (WOW III · Alles bewegt sich): motion = the wind in everything (the MOTION shaders, the hung pieces' sway
  // levels in the mesh, the new air), cloudShadow = the clouds' shadows on the land (where the clouds are sprites),
  // wxDrama = the storm's front, the bolts, the rainbow, the valley fog. Very Low none (it stays as fast as before), Low the
  // wind and the weather, Balanced and up all three
  const MO_SW = ['motion', 'cloudShadow', 'wxDrama'];
  for (const p in PRESETS) { PRESETS[p].motion = p === 'potato' ? 0 : 1; PRESETS[p].cloudShadow = p === 'potato' || p === 'low' ? 0 : 1; PRESETS[p].wxDrama = p === 'potato' ? 0 : 1; }
  // t-wild (WOW VI · die Tierwelt, wildlife.js): the five switches — Vogelschwärme, Fischschwärme, Falter & Libellen,
  // Himmelsrochen, Herden ziehen — off on Very Low (nothing new drawn), on elsewhere: the caps by tier decide the rest
  // (wildsim.js Wild.CAPS: Low the small things, Balanced and up all)
  const WILD_SW = VR.Wild && VR.Wild.KEYS ? VR.Wild.KEYS : [];
  for (const p in PRESETS) for (const k of WILD_SW) PRESETS[p][k] = p !== 'potato';
  // t-material · Glanz & Spiegelungen (tex_pbr.js, shaders.js PBR): 0 the old highlight · 1 the gloss of the materials with
  // the sky's reflection · 2 and the screen-space mirror (High and up); Very Low none (its lite programs never carry it)
  const PBR_TIER = { potato: 0, low: 1, balanced: 1, high: 2, ultra: 2, ultraLite: 2 };
  for (const p in PRESETS) PRESETS[p].pbr = PBR_TIER[p] | 0;
  // t-material · hero textures (tex_hi.js): the most-seen materials at 64 × 64 from Balanced up (~0.7 MB on the GPU, forged
  // once in a worker and kept in the texture cache); Very Low and Low: none, nothing forged
  for (const p in PRESETS) PRESETS[p].texHi = !(p === 'potato' || p === 'low');
  const MAT_SW = ['pbr', 'water', 'texHi'];   // (water: F7's tier, now a row in the settings too)
  // look: the block look (v0.39) — 'seamless' (Nahtlos: smooth hills, joined glass, no block borders — the default since
  // v0.43, the trailer's look, also for players whose saved settings never chose one) or 'classic' (Klassisch, every
  // block on its own like the original game)
  // atmosphere (A1): wx = Wetter (normal · calm = Ruhig, clear and cloudy only · off), natSound = Natur-Klänge
  // (synth · off), wetGround = the ground darkens in the rain (off on Very Low)
  const DEFAULTS = Object.assign({ preset: 'balanced', fov: 75, sens: 1, invertY: false, viewBob: true, airLife: true, turnInertia: false, mouseSteer: false, camShake: true, volMaster: 0.8, volSfx: 0.9, volMusic: 0.45, volAmbient: 0.6, volVoice: 0.8, calmMusic: false, musicLess: false, showFps: false, showCoords: false, minimap: true, toasts: true, look: 'seamless', wx: 'normal', natSound: 'synth', wetGround: true }, PRESETS.balanced);
  // the governor's rungs in the order they are taken, named for the ⚙ line (g = picture, c = main thread)
  const AQ_G = ['g.aq.g1', 'g.aq.g2', 'g.aq.g3', 'g.aq.g4', 'g.aq.g5', 'g.aq.g6', 'g.aq.g7', 'g.aq.g8', 'g.aq.g9', 'g.aq.g10'];
  const AQ_C = ['g.aq.c1', 'g.aq.c2', 'g.aq.c3', 'g.aq.c4', 'g.aq.c5'];
  const AQ_MEM = 'r9si.aqmem';   // F9: the smart-quality steps that held, per GPU and preset (aqRemember), this browser only
  const SHADOW_RES = [0, 1024, 2048, 3072];
  const SHADOW_DIST = [0, 40, 64, 96];

  class Game {
    constructor() {
      this.state = 'boot';
      this.canvas = document.getElementById('gl');
      this.settings = this.loadSettings();
      this.time = 0; this.frame = 0;
      this.zenFreezeTime = false; this.zenFreezeWeather = false;
      this.damageFlash = 0; this.skyBright = 1;
      this.hideHud = false; this.debugOn = false; this.camMode = 0;
    }
    loadSettings() {
      let s = {};
      try { s = JSON.parse(localStorage.getItem('r9si.settings') || '{}'); } catch (e) { s = {}; }
      // the registry's defaults (F5 · Steuerung & Einstellungen) fill the keys the older table does not have
      const out = Object.assign({}, VR.Settings ? VR.Settings.defaults() : {}, DEFAULTS, s);
      // 🏗 Bauen (Sofort / Baustelle): settings saved before it follow their preset (Very Low builds at once)
      if (s.bau === undefined && s.preset) out.bau = (PRESETS[s.preset] || PRESETS.balanced).bau;
      // F-Far: settings saved before the rings follow their preset; a custom one gets ring 1 when it sees at least as far
      // as High (renderDist 14) and is not the lite look of a weak PC
      if (s.far === undefined && s.preset) out.far = PRESETS[s.preset] ? PRESETS[s.preset].far : ((s.renderDist || 0) >= 14 && !s.lite ? 64 : 0);
      if (s.rdMax === undefined && s.preset) out.rdMax = PRESETS[s.preset] ? PRESETS[s.preset].rdMax : 24;
      // t-light2: settings saved before the light's switches follow their preset (a custom one: Balanced's, none when lite)
      for (const k of L2_SW) if (s[k] === undefined && s.preset) out[k] = PRESETS[s.preset] ? PRESETS[s.preset][k] : (s.lite ? VR.Light2.off()[k] : PRESETS.balanced[k]);
      // t-sky3: the same for the sky's two switches (a custom one: Balanced's, none when lite)
      for (const k of S3_SW) if (s[k] === undefined && s.preset) out[k] = PRESETS[s.preset] ? PRESETS[s.preset][k] : (s.lite ? VR.Sky3.off()[k] : PRESETS.balanced[k]);
      // v-look: the same for the film look's switches (a custom one: Balanced's, none when lite)
      for (const k of LV_SW) if (s[k] === undefined && s.preset) out[k] = PRESETS[s.preset] ? PRESETS[s.preset][k] : (s.lite ? VR.Look.off()[k] : PRESETS.balanced[k]);
      for (const k of XT_SW) if (s[k] === undefined && s.preset) out[k] = PRESETS[s.preset] ? PRESETS[s.preset][k] : VR.XTop.off()[k];   // (x-top: a custom one: off)
      for (const k of QA_SW) if (s[k] === undefined && s.preset) out[k] = PRESETS[s.preset] ? PRESETS[s.preset][k] : (s.lite ? VR.QArt.off()[k] : PRESETS.balanced[k]);   // (q-art: a custom one: Balanced's, none when lite)
      for (const k of Q2_SW) if (s[k] === undefined && s.preset) out[k] = PRESETS[s.preset] ? PRESETS[s.preset][k] : (s.lite ? VR.QArt2.off()[k] : PRESETS.balanced[k]);   // (q-art2: as q-art)
      for (const k of Q3_SW) if (s[k] === undefined && s.preset) out[k] = PRESETS[s.preset] ? PRESETS[s.preset][k] : (s.lite ? VR.QArt3.off()[k] : PRESETS.balanced[k]);   // (q-art3: as q-art)
      for (const k of Q4_SW) if (s[k] === undefined && s.preset) out[k] = PRESETS[s.preset] ? PRESETS[s.preset][k] : (s.lite ? VR.QArt4.off()[k] : PRESETS.balanced[k]);   // (q-art4: as q-art)
      for (const k of LF_SW) if (s[k] === undefined && s.preset) out[k] = PRESETS[s.preset] ? PRESETS[s.preset][k] : false;   // (v-light: a custom one: off)
      // t-folk: Echte Menschen follows the saved preset (a custom one: on when it keeps Balanced's detail ring and is not lite)
      if (s.smoothFolk === undefined && s.preset) out.smoothFolk = PRESETS[s.preset] ? PRESETS[s.preset].smoothFolk : ((s.vxLod | 0) >= 44 && !s.lite ? 1 : 0);
      // t-material: settings saved before the gloss tiers follow their preset (a custom one: the gloss without the mirror, none when lite)
      for (const k of MAT_SW) if (s[k] === undefined && s.preset) out[k] = PRESETS[s.preset] ? PRESETS[s.preset][k] : (s.lite ? 0 : 1);
      for (const k of WILD_SW) if (s[k] === undefined && s.preset) out[k] = PRESETS[s.preset] ? PRESETS[s.preset][k] : !s.lite;   // (t-wild: settings saved before the animals follow their preset — Very Low's stay off)
      if (!s.preset) { // auto-pick a preset by cores & memory now, refined by the GPU name once the context exists (see boot)
        const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8;
        out.preset = (cores <= 2 || mem <= 2) ? 'potato' : cores <= 4 ? 'low' : 'balanced';
        out.autoPreset = true;
        Object.assign(out, PRESETS[out.preset]);
      }
      return out;
    }
    saveSettings() { try { localStorage.setItem('r9si.settings', JSON.stringify(this.settings)); } catch (e) { /* ignore */ } }
    applyPreset(p) {
      const keep = this.settings.bauSet ? this.settings.bau : null;   // (a „Bauen" chosen in the settings stays)
      this.settings.preset = p; Object.assign(this.settings, PRESETS[p]); if (keep) this.settings.bau = keep;
      if (this.ipuDefaults) this.ipuDefaults(true);   // (F10: on an integrated GPU the five switches come on with any preset)
      this.applySettings('*'); this.saveSettings();
    }
    // F10 · Bandbreite: the switches' defaults on this GPU (ipu.js): an integrated one turns them on whatever the preset.
    // force: a preset change; else once per GPU (the first start on it) — a switch changed by hand stays until the next preset
    ipuDefaults(force) {
      const S = this.settings, gpu = VR.GL && VR.GL.rendererName, IPU = VR.IPU;
      if (!IPU || !gpu || (!force && S.ipuGpu === gpu)) return false;
      S.ipuGpu = gpu;
      if (!IPU.integrated(gpu)) return false;
      Object.assign(S, IPU.defaults(S.preset, gpu));
      return true;
    }
      // F7 · water: bubbles from the mouth while diving, mist at the foot of the falls near the player (the falling
    // columns are looked up every 2 s), a splash when the eye crosses the surface (its ripple comes from crossT)
    waterFx(dt, p, eye, underwater, inLava, E) {
      const R = VR.R, F = VR.F, w = this.world;
      if (!this.particles || !w) return;
      if (underwater && !inLava && Math.random() < dt * 3.5) {
        const r = () => Math.random() - 0.5;
        this.particles.spawn(eye[0] + r() * 0.3, eye[1] - 0.3, eye[2] + r() * 0.3, r() * 0.2, 0.7 + Math.random() * 0.5, r() * 0.2, { life: 1.8, size: 0.05 + Math.random() * 0.04, grav: -1.1, drag: 0.4, col: [0.86, 0.95, 1], emis: 0.6, collide: false });
      }
      this.waterScan = (this.waterScan || 0) - dt;
      if (this.waterScan <= 0) {
        this.waterScan = 2;
        const falls = [], px = Math.floor(p.pos[0]), pz = Math.floor(p.pos[2]), FR = this.settings.motion ? 40 : 24;   // (t-motion: the falls' mist from further off)
        for (let dz = -FR; dz <= FR; dz += 2) for (let dx = -FR; dx <= FR; dx += 2) {
          const x = px + dx, z = pz + dz;
          if (!w.isLoaded(x, z)) continue;
          const y = w.topAt(x, z), s = w.getBlock(x, y, z);
          if (!s || !(R.T.flags[s] & F.WATER) || R.types[R.T.type[s]].get(s, 'level') < 8) continue;   // falling water only
          const b = w.getBlock(x, y - 1, z);
          if (!(R.T.flags[b] & (F.OPAQUE | F.WATER))) falls.push([x + 0.5, y - 1, z + 0.5]);
        }
        this.waterFalls = falls;
      }
      const falls = this.waterFalls || [];
      // t-motion: with the wind in everything on, the foot of a fall throws up a billowing column of mist (turbulent puffs that
      // grow as they rise and drift with the wind) and a fine spray of droplets
      const mo = !!this.settings.motion, rate = mo ? 16 : 5;
      for (const f of falls) {
        if (Math.random() > dt * rate / Math.max(1, falls.length)) continue;
        const r = () => Math.random() - 0.5;
        if (!mo) { this.particles.spawn(f[0] + r() * 1.2, f[1] + 0.2, f[2] + r() * 1.2, r() * 0.8, 0.4 + Math.random() * 0.6, r() * 0.8, { life: 2.4, size: 0.6 + Math.random() * 0.4, grav: -0.25, drag: 1.4, col: [0.93, 0.96, 1], emis: 0.12, collide: false }); continue; }
        this.particles.spawn(f[0] + r() * 1.6, f[1] + 0.3, f[2] + r() * 1.6, r() * 1.2, 0.8 + Math.random() * 0.9, r() * 1.2, { life: 3.6 + Math.random() * 1.6, size: 1.1 + Math.random() * 0.8, grav: -0.12, drag: 1.1, col: [0.93, 0.96, 1], emis: 0.12, collide: false, grow: 0.7, alpha: 0.5, turb: 1.6, wind: 0.15 });
        if (Math.random() < 0.6) { const a = Math.random() * 6.283, sp = 1.8 + Math.random() * 1.6; this.particles.spawn(f[0] + r(), f[1] + 0.6, f[2] + r(), Math.cos(a) * sp, 1.5 + Math.random() * 1.5, Math.sin(a) * sp, { life: 0.9 + Math.random() * 0.4, size: 0.05 + Math.random() * 0.04, grav: 7, drag: 0.4, col: [0.86, 0.93, 1], emis: 0.3, collide: false }); }
      }
    }
    // F7: a swimmer's eye rides the swell (the surface's own waves, water_wave.js); nothing when the feet are dry
    swimBob(p, underwater, E) {
      const R = VR.R, F = VR.F, w = this.world;
      if (underwater || !w || !E.windDir) return 0;
      const feet = w.getBlock(Math.floor(p.pos[0]), Math.floor(p.pos[1] + 0.2), Math.floor(p.pos[2]));
      if (!(R.T.flags[feet] & F.WATER)) return 0;
      return VR.WaterWave.sample(p.pos[0], p.pos[2], E.time, E.windDir[0], E.windDir[1], VR.WaterWave.ampK(4, E.wind)).h * 0.7;
    }

    // t-smooth: the prop groups the mesher hands to the prop pass (mesher.js PROP_GROUP: 1 the palms, 2 the furniture)
    propMask() { const S = this.settings; return ((S.smoothPlants | 0) > 0 ? 1 : 0) | (S.smoothFurn ? 2 : 0); }
    applySettings(key) {
      const S = this.settings, r = this.renderer;
      if (key === 'bau') S.bauSet = true;   // 🏗 a „Bauen" chosen in the settings survives a preset change (applyPreset)
      if (key !== '*' && ['renderDist', 'scale', 'shadows', 'clouds', 'particles', 'bloom', 'rays', 'fxaa', 'magic', 'dynRes', 'fancyLeaves', 'horizon', 'sunShadows', 'sharpen', 'tsr', 'fadeIn', 'vxLod', 'lite', 'wetGround', 'matTier', 'anim', 'smoothPlants', 'smoothFurn'].includes(key)) S.preset = 'custom';
      if (key !== '*' && F9_SW.includes(key)) S.preset = 'custom';   // (F9: a switch of Ultra · Leicht changed by hand)
      if (key !== '*' && L2_SW.includes(key)) S.preset = 'custom';   // (t-light2: a light switch changed by hand)
      if (key !== '*' && S3_SW.includes(key)) S.preset = 'custom';   // (t-sky3: the same for the sky's)
      if (key !== '*' && LV_SW.includes(key)) S.preset = 'custom';   // (v-look: a film-look switch changed by hand)
      if (key !== '*' && XT_SW.includes(key)) S.preset = 'custom';   // (x-top: the same)
      if (key !== '*' && QA_SW.includes(key)) S.preset = 'custom';   // (q-art: the same)
      if (key !== '*' && Q2_SW.includes(key)) S.preset = 'custom';   // (q-art2: the same)
      if (key !== '*' && Q3_SW.includes(key)) S.preset = 'custom';   // (q-art3: the same)
      if (key !== '*' && Q4_SW.includes(key)) S.preset = 'custom';   // (q-art4: the same)
      if (key !== '*' && LF_SW.includes(key)) S.preset = 'custom';   // (v-light: Lichtpfützen changed by hand)
      if (key !== '*' && F10_SW.includes(key)) S.preset = 'custom';   // (F10 · Bandbreite: the same)
      if (key !== '*' && MO_SW.includes(key)) S.preset = 'custom';   // (t-motion: the same)
      for (const k of MO_SW) if (S[k] === undefined) S[k] = PRESETS[S.preset] ? PRESETS[S.preset][k] : (k === 'cloudShadow' ? +((S.clouds | 0) >= 2) : 1);   // (settings saved before t-motion follow their preset)
      if (key !== '*' && MAT_SW.includes(key)) S.preset = 'custom';   // (t-material: the gloss tier)
      if (S.horizon === undefined) S.horizon = PRESETS[S.preset] ? PRESETS[S.preset].horizon : 2;
      if (S.sunShadows === undefined) S.sunShadows = true;
      if (S.sharpen === undefined) S.sharpen = true;
      if (S.tsr === undefined) S.tsr = true;
      // F6: the item shadows and the lamp halos (Very Low: none, so it is never slower than before)
      if (S.dropShadow === undefined) S.dropShadow = PRESETS[S.preset] ? PRESETS[S.preset].dropShadow : 1;
      if (S.lampGlow === undefined) S.lampGlow = PRESETS[S.preset] ? PRESETS[S.preset].lampGlow : 1;
      if (S.smoothPlants === undefined) S.smoothPlants = PRESETS[S.preset] ? PRESETS[S.preset].smoothPlants : 2;   // t-smooth: Glatte Pflanzen (0 off · 1 simple · 2 full)
      if (S.smoothFurn === undefined) S.smoothFurn = PRESETS[S.preset] ? PRESETS[S.preset].smoothFurn : 1;   // t-smooth: Echte Möbel (0 the voxel pieces · 1 smooth)
      // sun rays through the heightmap reach as far as the loaded land (shadow maps only cover the near field)
      const hDist = Math.min(160, Math.max(56, S.renderDist * 16 * 0.75));
      if (r && VR.Light2) { const qb = r.qBase || (r.qBase = {}), d = VR.Light2.off(); for (const k of L2_SW) qb[k] = S[k] === undefined ? d[k] : (typeof d[k] === 'number' ? Math.max(0, Math.min(VR.Light2.MAX[k] || 3, S[k] | 0)) : !!S[k]); }   // t-light2: the light's switches (renderer: their defines and passes)
      if (r && VR.Sky3) { const qb = r.qBase || (r.qBase = {}), d = VR.Sky3.off(); for (const k of S3_SW) qb[k] = S[k] === undefined ? d[k] : (typeof d[k] === 'number' ? Math.max(0, Math.min(VR.Sky3.MAX[k] || 2, S[k] | 0)) : !!S[k]); }   // t-sky3: the sky's switches (renderer: their defines, sky3.js S3.definesFor)
      if (r && VR.LField) { const qb = r.qBase || (r.qBase = {}); for (const k of LF_SW) qb[k] = !!S[k]; }   // v-light: Lichtpfützen (renderer: the LFIELD define, lightfield_gl.js the field)
      if (r && VR.Look) { const qb = r.qBase || (r.qBase = {}); for (const k of LV_SW) qb[k] = !!S[k]; }   // v-look: the film look's switches (renderer: the composite's defines, look_gl.js its soft copy)
      if (r && VR.XTop) { const qb = r.qBase || (r.qBase = {}); for (const k of XT_SW) qb[k] = k === 'xDepth' ? Math.max(0, Math.min(2, S[k] | 0)) : !!S[k]; }   // x-top: Tiefe, Klarheit, Filmkamera (renderer: their defines, xtop_gl.js)
      if (r && VR.QArt) { const qb = r.qBase || (r.qBase = {}); for (const k of QA_SW) qb[k] = S[k] === undefined ? (PRESETS[S.preset] ? !!PRESETS[S.preset][k] : false) : !!S[k]; }   // q-art: Laubkronen, Farbdrehbuch, Platzbelag (renderer: their defines, qart_gl.js; env.js the sky)
      if (r && VR.QArt2) { const qb = r.qBase || (r.qBase = {}); for (const k of Q2_SW) qb[k] = S[k] === undefined ? (PRESETS[S.preset] ? !!PRESETS[S.preset][k] : false) : !!S[k]; }   // q-art2: Wiese, Schwebeinseln, Fernkronen (renderer: their defines, qart2_gl.js)
      if (r && VR.QArt4) { const qb = r.qBase || (r.qBase = {}); for (const k of Q4_SW) qb[k] = S[k] === undefined ? (PRESETS[S.preset] ? !!PRESETS[S.preset][k] : false) : !!S[k]; const lm = this.leafMode(); qb.qRoundTop = typeof lm === 'number' && (lm & 32) !== 0; }   // q-art4: Runde Inseln (renderer: Q_ISLEFORM, qart4_gl.js; the horizon's jobs), the round crowns' top (Q_RTOP)
      if (r && VR.IPU) { const qb = r.qBase || (r.qBase = {}); for (const k of F10_SW) qb[k] = !!S[k]; qb.dprCap = !!S.dprLite && S.preset === 'ultraLite'; }   // F10 · Bandbreite (ipu.js): the five switches; dprCap: 1920 × 1080 on Ultra · Leicht
      if (r) { const qb = r.qBase || (r.qBase = {}); qb.pbr = S.pbr === undefined ? (S.lite ? 0 : 1) : Math.max(0, Math.min(2, S.pbr | 0)); qb.texHi = !!S.texHi && !S.lite; }   // t-material: the gloss tier (renderer: the PBR / SSR defines), the hero textures (TEXHI)
      if (r) r.setQuality({ upload: S.upload || 2.5, scale: S.scale, shadows: SHADOW_RES[S.shadows], shadowDist: SHADOW_DIST[S.shadows], shadowEvery: 1, bloom: S.bloom, rays: S.rays, fxaa: S.fxaa, clouds: S.clouds, magic: S.magic, horizon: S.horizon, hshadow: !!S.sunShadows, hshadowDist: hDist, sharpen: S.sharpen ? (S.lite ? 0.5 : 0.35) : 0, tsr: !!S.tsr, fadeIn: S.fadeIn !== false, vxLod: S.vxLod || 48, smoothProps: S.smoothPlants | 0, smoothFurn: S.smoothFurn ? 1 : 0, lite: !!S.lite , matTier: S.matTier || 0, dropShadow: !!S.dropShadow, lampGlow: !!S.lampGlow, water: S.water === undefined ? 1 : S.water, anim: S.anim !== false, shadowTakt: !!S.shadowTakt, farCache: !!S.farCache, reflLite: !!S.reflLite, motion: !!S.motion, cloudShadow: !!S.cloudShadow, wxDrama: !!S.wxDrama });   // (t-motion: motion · cloudShadow · wxDrama) (F9 · Schatten-Takt, Fern-Cache, Spiegelung leicht: off unless Ultra · Leicht or the player turns them on)
      if (this.world) { const wp = this.propMask(); if (this.world.smoothProps !== wp) { this.world.smoothProps = wp; this.remeshAll(); } }   // the anchors come with the mesh: a change remeshes
      if (this.world && (this.world.motion | 0) !== (S.motion ? 1 : 0)) { this.world.motion = S.motion ? 1 : 0; this.remeshAll(); }   // (t-motion: the hung pieces' sway levels come with the mesh)
      this.folkBase = S.folk || 100; this.slowBase = !!S.slow;
      if (this.horizon) this.horizon.setLevel(S.horizon);
      if (this.horizon && this.horizon.setIsleForm && VR.QArt4) this.horizon.setIsleForm(S.qIsleForm === undefined ? !!(PRESETS[S.preset] && PRESETS[S.preset].qIsleForm) : !!S.qIsleForm);   // q-art4: Runde Inseln (the tiles' isle forms)
      // F-Far: ring 1 as the preset asked (the governor never lowers it: no rung touches it); the render distance stays
      // within the slider's top (32 on Ultra, 24 elsewhere)
      S.renderDist = Math.max(3, Math.min(S.rdMax || 24, S.renderDist));
      if (this.horizon && this.horizon.setFar) this.horizon.setFar(S.far || 0);
      if (this.aq && this.aq.stack.length) this.aqApply(this.aq, S, this.world);   // re-lay the smart-quality overrides over the new settings
      if (this.world) { this.world.farMesh = S.farPlain !== false; this.world.lightGreedy = S.farPlain !== false; }   // Ferne schlicht (world.js farCheck switches the columns over a few at a time)
      if (this.world) { this.world.renderDist = Math.max(5, S.renderDist - (this.aq && this.aq.over && this.aq.over.rd || 0)); if (key === 'fancyLeaves' || key === '*' || ((Q3_SW.includes(key) || Q4_SW.includes(key)) && this.world.fancyLeaves !== this.leafMode())) { this.world.fancyLeaves = this.leafMode(); this.remeshAll(); } }   // (q-art3: the leaf mode; its switches remesh only when the mode changes)
      if (this.input) { this.input.sensitivity = 0.0024 * S.sens; this.input.invertY = S.invertY; this.input.raw = S.rawInput !== false; this.input.smooth = !!S.mouseSmooth; }
      if (this.audio) { this.audio.setVolumes({ master: S.volMaster, sfx: S.volSfx, music: S.volMusic, ambient: S.volAmbient, voice: S.volVoice === undefined ? 0.8 : S.volVoice, calm: !!S.calmMusic, less: !!S.musicLess }); { const vl = S.preset === 'potato' || (S.preset === 'custom' && !S.shadows && !S.particles); if (this.audio.setTier) this.audio.setTier(vl ? 0 : S.preset === 'low' ? 1 : S.preset === 'balanced' ? 2 : S.preset === 'custom' ? ((S.shadows | 0) >= 2 ? 3 : (S.shadows | 0) >= 1 ? 2 : 1) : 3); else if (this.audio.setLowEnd) this.audio.setLowEnd(vl); } }   // (e-music2: the music's tier — the room on Balanced+, chorus and vibrato on High)   // (e-music: Stimmen, Ruhige Musik, Very Low)
      // atmosphere switches: Wetter (the sky's weather, its sound and bolts) and Natur-Klänge (birds, crickets, water, wind)
      if (this.env && this.env.wx) this.env.wx.setMode(S.wx);
      if (this.ambience) this.ambience.setOptions({ nature: S.natSound !== 'off', weather: S.wx !== 'off' });
      if (this.particles) this.particles.budget = [0.25, 0.6, 1][S.particles];
      if (this.riverLife) this.riverLife.setOn(S.airLife !== false && VR.AirLife.tierOf(S) > 0);   // (v0.66: the spray rides the living air)
      if (this.airLife) { this.airLife.setOn(S.airLife !== false, VR.AirLife.tierOf(S)); this.airLife.ffReach = S.motion ? 24 : 14; }   // (t-motion: the fireflies rise over the lawns beyond a plaza too)
      if (this.motionAir) this.motionAir.setOn(S.airLife !== false, VR.AirLife.tierOf(S));   // (t-motion: the new air rides the living air's switch and tiers)
      if (this.ui) { this.ui.fps(S.showFps ? '' : null); }
      if (key === 'mpHost' && this.mp) this.mp.setLobby();   // 👥 „Friends can join" off: the lobby stops showing your name
      this.applyLook();
      if (this.loadTexHi) this.loadTexHi();   // t-material · hero textures: switched on (or the first start with them): the set is fetched once
    }
    // t-material · hero textures (tex_hi.js): the 64 × 64 set of the most-seen materials, from the texture cache or forged in
    // a worker (in the background: the game plays on with the 32 × 32 set meanwhile), then uploaded; once a session
    loadTexHi() {
      const r = this.renderer, HI = VR.TexHi;
      if (!r || !r.texHiMap || !HI || !r.q.texHi || r.q.lite || this.texHiBusy || r.texHiN || !this.pool) return;
      this.texHiBusy = true;
      const t0 = performance.now(), key = VR.TexCache ? VR.TexCache.key({ hi: 1, bevel: 1 }) : null;
      const done = (tex, cached) => {
        this.texHiBusy = false;
        if (!tex || tex.type !== 'texhi') { this.texHiErr = (tex && (tex.err || tex.msg)) || 'none'; return; }
        const fin = () => { this.texHiBusy = false; this.texHiMs = Math.round(performance.now() - t0); this.texHiFromCache = cached; this.texHiForgeMs = tex.ms || 0; };
        const Q = this.world && this.world.uploadQ;   // (e-engine: in parts through the world's upload queue, as the block textures)
        if (r.queueTexHi && Q && Q.drain && r.queueTexHi(tex, Q, fin)) { this.texHiBusy = true; return; }   // (busy until it is up)
        if (r.uploadTexHi(tex)) fin();
      };
      (key ? VR.TexCache.get(key) : Promise.resolve(null)).then((tex) => {
        if (tex) { done(tex, true); return; }
        const wi = this.pool.workers.length > 1 ? 1 : 0;
        this.pool.direct(wi, { type: 'texhi', bevel: 1 }, null, (t) => { if (t && t.type === 'texhi' && key) VR.TexCache.put(key, t); done(t, false); });
      });
    }
    // ---------------------------------------------------------------- the block look (v0.39)
    // Klassisch / Nahtlos (Settings → Graphics → Blöcke, /look): the registry flags here and in every worker, a re-mesh,
    // and the cube textures with or without the rim on the seamless materials. A guest sees the host's look.
    // q-art3 · Runde Kronen: the mesh job's leaf mode (2 = the crowns as rounded blobs, qart3.js)
    leafMode() { const m = VR.QArt3 ? VR.QArt3.leafMode(this.settings) : this.settings.fancyLeaves; return VR.QArt4 ? VR.QArt4.leafMode(m, this.settings) : m; }   // (q-art4: the isles' bit 16)
    lookMode() { const m = (this.meta && this.meta.guest && this.hostLook) || this.settings.look; return m === 'seamless' ? 'seamless' : 'classic'; }
    applyLook() {
      const mode = this.lookMode();
      if (!VR.setLook || this.lookSent === mode) return false;
      VR.setLook(mode); this.lookSent = mode;
      if (this.pool) this.pool.broadcast({ type: 'look', mode });
      this.remeshAll();
      if (this.gadgets && this.gadgets.blue) this.gadgets.blue.reset();   // the ghosts of blueprints in hand follow the look
      if (this.tex && this.texRim !== VR.LOOK.rim) this.reloadTextures();
      return true;
    }
    // the block textures of the current look, uploaded into the existing texture arrays; the icons follow. The look's
    // textures come from the texture cache when they are there (tex_cache.js), else from a worker, and are kept for next time
    reloadTextures() {
      const rim = VR.LOOK.rim, req = this.texReq = (this.texReq || 0) + 1, t0 = performance.now();
      const tkey = VR.TexCache ? VR.TexCache.key({ bevel: 1, bevelAll: rim }) : null;
      const upload = (tex, fromCache) => {
        const r = this.renderer, gl = r && r.gl;
        if (req !== this.texReq || tex.type !== 'textures' || !gl || !r.texAlbedo || tex.layers !== r.layers) return;
        // F10: ~20 MB in one frame was a hitch on a GPU that shares the system memory: the set goes through the world's
        // upload queue into new arrays, swapped in when complete (renderer.queueTextures); without a world, at once as before
        const Q = this.world && this.world.uploadQ;
        if (r.queueTextures && Q && Q.drain) { r.queueTextures(tex, Q, () => applied(tex, fromCache)); return; }
        for (const [t, lv] of [[r.texAlbedo, tex.albedo], [r.texMaterial, tex.material]]) {
          gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
          for (let i = 0; i < tex.levels; i++) { const n = tex.size >> i; gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, i, 0, 0, 0, n, n, tex.layers, gl.RGBA, gl.UNSIGNED_BYTE, lv[i]); }
        }
        applied(tex, fromCache);
      };
      // the textures are on the GPU: the icons, the recolour table and the bookkeeping follow
      const applied = (tex, fromCache) => {
        Object.assign(this.tex, { albedo: tex.albedo, material: tex.material, avgColor: tex.avgColor }); this.texRim = rim;
        if (VR.LiveLoop) VR.LiveLoop.updateLum(this);   // the recolour table follows the textures of the look
        this.texFromCache = fromCache; this.texMs = Math.round(performance.now() - t0);
        if (VR.LOOK.rim !== rim) { this.reloadTextures(); return; }   // switched again while these were built: once more
        if (this.icons) { this.icons.alb = tex.albedo[0]; this.icons.cache.clear(); this.icons.faceCache.clear(); }
        if (this.player && this.player.inv) this.player.inv.changed = true;
        if (this.ui && this.ui.updateHUD && this.state === 'play') this.ui.updateHUD(true);
      };
      const forge = () => this.pool.direct(0, { type: 'textures', bevel: 1, bevelAll: rim, classic: rim }, null, (tex) => {   // classic: Klassisch v2 (chunky natural recipes, the outline on every cube)
        if (tkey) VR.TexCache.put(tkey, tex);   // kept for the next look switch and the next start
        upload(tex, false);
      });
      (tkey ? VR.TexCache.get(tkey) : Promise.resolve(null)).then((tex) => {
        if (req !== this.texReq) return;   // another look was asked for meanwhile
        if (tex) upload(tex, true); else forge();
      });
    }
    lookCommand(arg) {
      const say = (m, c) => this.ui.chatLine(m, c || '#cfe6ff');
      const m = { classic: 'classic', klassisch: 'classic', seamless: 'seamless', nahtlos: 'seamless' }[String(arg || '').toLowerCase()];
      if (!m) { say(this.lookText('label') + ': ' + this.lookText(this.settings.look === 'seamless' ? 'seamless' : 'classic') + ' · /look classic | seamless'); return; }
      this.settings.look = m; this.applySettings('look'); this.saveSettings();
      say(this.lookText(m + 'Say'), '#9affd8');
      if (this.meta && this.meta.guest && this.hostLook && this.hostLook !== m) say(this.lookText('host'), '#ffd27a');
    }
    // the look's words in the player's language (German or English; the other languages read the English). Without
    // the language module (i18n.js) German players are told by the Studio's language choice, else by the browser's.
    lookText(k) {
      const L = {
        label: ['Blöcke', 'Blocks'], classic: ['Klassisch', 'Classic'], seamless: ['Nahtlos', 'Seamless'],
        classicTip: ['Wie im Original: jeder Block mit eigenen Kanten, Hügel in Blockstufen, Glas und Muster pro Block', 'Like the original: every block with its own edges, hills in one-block steps, glass and patterns per block'],
        seamlessTip: ['Sanfte Hänge, verbundene Panoramafenster und Wandteile, nahtlose Putz- und Volltonflächen', 'Smooth slopes, joined panorama windows and wall pieces, seamless plaster and Vollton surfaces'],
        classicSay: ['Blöcke: Klassisch — jeder Block mit eigenen Kanten, Hügel in Stufen.', 'Blocks: Classic — every block with its own edges, hills in steps.'],
        seamlessSay: ['Blöcke: Nahtlos — sanfte Hänge, verbundenes Glas, nahtlose Materialien.', 'Blocks: Seamless — smooth slopes, joined glass, seamless materials.'],
        host: ['In dieser Welt gilt der Look des Hosts.', "In this world the host's look applies."],
      }[k] || [k, k];
      if (VR.I18N) return VR.I18N.tx('g.look.' + k, null, L[0], L[1]);   // (lang_de.js / lang_en.js hold the same words)
      let de = false; try { const s = localStorage.getItem('r9si.lang'); de = s ? s === 'de' : /^de\b/i.test(navigator.language || ''); } catch (e) { /* storage blocked */ }
      return de ? L[0] : L[1];
    }
    // the player's hero look (Settings → Character); a random one is rolled on first start
    heroOpts() {
      const S = this.settings;
      if (!S.hero || typeof S.hero !== 'object') { S.hero = VR.Folk && VR.Folk.randomHero ? VR.Folk.randomHero((Math.random() * 1e9) | 0) : { suit: 0, hair: 0, hs: 0, skin: 0 }; this.saveSettings(); }
      return S.hero;
    }
    remeshAll() { if (!this.world) return; for (const c of this.world.cols.values()) for (const s of c.sec) { s.dirty = true; s.ver++; } }
    // the Studio saved new designs (another tab of the same page): workers and icons pick them up, models re-mesh;
    // houses appear in towns generated from now on (unchanged towns rebuild themselves when the world is reloaded)
    reloadCustom(data) {
      if (!VR.Custom) return;
      if (data) VR.Custom.save(data);
      // only furniture / facade designs change what already stands (every piece is re-meshed); a house design is for
      // the towns built from now on — saving one must not re-mesh the whole world
      const sig = (d) => { const m = (d && d.models) || {}; return JSON.stringify(Object.keys(m).sort().map(k => [k, m[k] && m[k].t, m[k] && m[k].rle ? m[k].rle.length : 0])); };
      const before = this.customSig !== undefined ? this.customSig : sig(VR.CUSTOM);
      VR.Custom.apply(data || VR.Custom.load());
      const after = this.customSig = sig(VR.CUSTOM);
      if (this.pool) this.pool.broadcast({ type: 'custom', custom: VR.CUSTOM });
      if (after !== before) { if (this.icons) this.icons.cache.clear(); this.remeshAll(); }
      if (this.gadgets && this.gadgets.blue) this.gadgets.blue.reset();
      if (this.mp && this.mp.isHost && this.mp.sendPack) this.mp.sendPack(null);   // friends see the new model looks too (B1)
      const n = VR.Custom.count();
      if (this.ui && this.ui.toast && this.state === 'play') this.ui.toast('R9 Studio', T('g.studio.designs', { h: n.houses, m: n.models }));
      if (this.ui && this.ui.studioNote) this.ui.studioNote();
    }

    // ---------------------------------------------------------------- boot
    async boot() {
      this.bootT0 = performance.now();   // (t-first: the start screen's first paint is measured from here)
      // e-engine: the workers first — each parses the shared code (≈ 2 MB) on its own thread while this one builds the
      // renderer and its programs and opens the store; the first job (the textures, the title's land) then finds them ready
      this.pool = this.makePool();
      try { this.renderer = new VR.Renderer(this.canvas); }
      catch (e) { this.fatal(T('g.fatal.webgl', { msg: e.message })); return; }
      // the graphics context can be taken away (a driver reset, the GPU out of memory on a small machine, a tab
      // in the background too long): everything on the GPU is gone. The world is saved and the page starts again —
      // seconds, and nothing lost — instead of a black view that never comes back.
      VR.GL.onFail = (e) => this.frameError(e);   // a program that failed to compile: named in the chat, not only in the console
      this.canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        if (this.glLost) return;
        this.glLost = true;
        console.warn('WebGL context lost — saving and reloading');
        try { this.ui && this.ui.loading && this.ui.loading(T('g.gfx.lost'), 0.5); } catch (err) { /* the page may be half gone */ }
        const save = this.state === 'play' && this.meta && !this.meta.guest && this.world ? Promise.all([this.saveMeta(), this.world.saveAll()]) : Promise.resolve();
        Promise.race([save.catch(() => {}), new Promise((r) => setTimeout(r, 4000))]).then(() => { try { location.reload(); } catch (err) { /* nothing more to do */ } });
      }, false);
      this.input = new VR.Input(this.canvas);
      this.audio = new VR.Audio();
      if (this.audio.attachUi && typeof document !== 'undefined') this.audio.attachUi(document);   // e-music: one click voice for every button
      this.env = new VR.Env();
      this.ambience = VR.Ambience ? new VR.Ambience(this.audio) : null;
      this.env.wx.onThunder = (d) => { if (this.ambience) this.ambience.thunder(d); this.thunderN = (this.thunderN | 0) + 1; };   // (v0.60: thunderN — every eye in the villages goes up, attention.js)
      this.store = new VR.Store();
      this.ui = new VR.UI(this);
      if (VR.Touch) VR.Touch.mount(this);   // the touch layer (F5): shown only on a touch screen, in a game with no menu
      this.mp = VR.MP ? new VR.MP(this) : null;
      if (this.mp) this.mp.init();
      // t-first: the start screen at once — its tiles in the first paint, the sky behind them when the textures are in
      // (titlescene.js); a ▶ before that waits for bootReady (start.js). The Studio's ▶ (#play=) keeps the loading screen
      this.bootReady = new Promise((res) => { this.bootDone = res; });
      // Sofort spielen (v0.56.9): a first visit (nothing played in this browser yet) shows no start screen — the loading
      // screen, then „Meine Welt" (bootStart). A browser driven by automation (the tests, the lab) keeps the start screen
      // unless the page sets window.R9_AUTOSTART
      this.instant = Game.instantFirst();
      if (this.instant) this.ui.loading(T('g.load.textures'), 0.05);
      else if (VR.TitleScene && !/[#&]play=/.test(location.hash || '')) { this.ui.show('title'); requestAnimationFrame(() => { this.titleShownMs = performance.now() - this.bootT0; setTimeout(() => { this.titlePaintMs = performance.now() - this.bootT0; }, 0); }); }
      else this.ui.loading(T('g.load.textures'), 0.05);
      const unlockAudio = () => { this.audio.resume(); };
      window.addEventListener('pointerdown', unlockAudio); window.addEventListener('keydown', unlockAudio);
      await this.store.open();
      this.storeOpened = true; if (this.ui.screen === 'title' && VR.Start && VR.Start.render) VR.Start.render();   // (t-first: the worlds, now that they can be read)
      // the player's R9 Studio designs (houses re-built in the Crafter, repainted furniture) — same-origin storage
      if (VR.Custom) { try { VR.Custom.apply(VR.Custom.load()); } catch (e) { console.warn('studio designs', e); } }
      window.addEventListener('storage', (e) => {
        if (VR.Custom && e.key === VR.Custom.KEY) this.reloadCustom();
        if (e.key && e.key.startsWith('r9si.plans.') && this.gadgets && this.gadgets.blue && e.key === this.gadgets.blue.plansKey()) this.gadgets.blue.loadPlans();
        // the Studio's Werkbank sent block changes for this world: build them now
        if (e.key && VR.Edits && this.meta && !this.meta.guest && e.key === VR.Edits.listKey(this.meta.id) && this.gadgets && this.gadgets.blue) this.gadgets.blue.editT = 0;
        // the Studio changed this world's style (another tab of the same page)
        if (e.key && VR.WorldStyle && this.meta && !this.meta.guest && e.key === VR.WorldStyle.key(this.meta.id)) this.applyStyle();
        // B1 „🎨 Aussehen": a block's look or a variant changed in the Studio (also the one over the game) — live, no reload
        if (VR.LiveLoop) VR.LiveLoop.onStorage(this, e);
      });
      if (!this.pool) this.pool = this.makePool();   // (e-engine: made at the start of boot)
      this.titleSeed = 0x7a3c21 ^ (Math.floor(Math.random() * 6) * 0x1111);
      this.pool.broadcast({ type: 'init', seed: this.titleSeed, opts: {}, custom: VR.CUSTOM });
      // the block look before the first texture and the first mesh
      if (VR.setLook) { VR.setLook(this.lookMode()); this.lookSent = VR.LOOK.mode; this.pool.broadcast({ type: 'look', mode: VR.LOOK.mode }); }
      // the looks and variants of this browser (B1, looks.js): here and in every worker before the first mesh
      if (VR.LiveLoop) VR.LiveLoop.boot(this);
      // the block textures: the last start with this build and look kept them (tex_cache.js; a read slower than 500 ms is
      // a miss), else they are forged in a worker and kept for the next start. A worker that fails (out of memory on a very
      // small machine) is tried once more on another, then the game says so instead of waiting forever behind the loading screen
      const rim0 = !!(VR.LOOK && VR.LOOK.rim), tkey = VR.TexCache ? VR.TexCache.key({ bevel: 1, bevelAll: rim0 }) : null, tTex0 = performance.now();
      let tex = tkey ? await VR.TexCache.get(tkey) : null;
      this.texFromCache = !!tex;
      if (!tex) {
        const forge = (wi) => new Promise((res) => this.pool.direct(wi, { type: 'textures', bevel: 1, bevelAll: rim0, classic: rim0 }, null, res));
        tex = await forge(0);
        if (tex.type !== 'textures') { console.warn('textures failed once:', tex.msg); tex = await forge(this.pool.workers.length > 1 ? 1 : 0); }
        if (tex.type !== 'textures') { this.fatal(T('g.tex.failed', { why: tex.msg || T('g.tex.worker') })); return; }
        if (tkey) VR.TexCache.put(tkey, tex);
      }
      this.texMs = Math.round(performance.now() - tTex0);
      if (tex.missing && tex.missing.length) console.warn('Missing textures:', tex.missing);
      this.tex = tex; this.texRim = rim0;
      tex.noise = tex.noise;
      this.renderer.init(tex);
      if (VR.LiveLoop) VR.LiveLoop.updateLum(this);
      this.icons = new VR.Icons(tex);
      this.particles = new VR.Particles(this);
      this.airLife = new VR.AirLife(this);
      if (VR.RiverLife) this.riverLife = new VR.RiverLife(this);   // v0.66: the spray at a river's steps (riverlife.js)   // the living air (F3 · Da-Sein): caps per tier, see airlife.js
      this.motionAir = VR.MotionAir ? new VR.MotionAir(this) : null;   // t-motion: steam, motes under the trees, sparkle on water, storm leaves, rain splashes (motion.js)
      this.trails = VR.Trails ? new VR.Trails(this) : null;
      this.vents = VR.Vents ? new VR.Vents(this) : null;
      this.director = VR.Director ? new VR.Director(this) : null;
      this.cockpit = VR.Cockpit ? new VR.Cockpit(this) : null;
      this.horizon = VR.Horizon ? new VR.Horizon(this) : null;
      // first run: weak or old GPUs (integrated / mobile / software renderers) start on Very Low or Low
      if (this.settings.autoPreset) {
        const gpu = String(VR.GL.rendererName || ''), cur = this.settings.preset;
        const weak = /SwiftShader|llvmpipe|Mesa|Mali-[4T]|Mali-G[0-6]\d\b|Adreno \(TM\) [3-5]|PowerVR|Intel\(R\) HD Graphics( [2-5]\d{3})?\b|Intel\(R\) HD Graphics [2-5]\d{2}\b|GMA|Apple A[0-9]\b/i.test(gpu);
        const mid = /Intel\(R\) (UHD|Iris)|Intel\(R\) HD Graphics 6|Adreno \(TM\) 6|Mali-G7|Radeon\(TM\) (Vega|Graphics)|GeForce (9|GT |MX)/i.test(gpu);
        const want = weak ? 'potato' : mid && cur !== 'potato' ? 'low' : cur;
        if (want !== cur) { this.settings.preset = want; Object.assign(this.settings, PRESETS[want]); }
        this.settings.autoPreset = false; this.saveSettings();
      }
      if (this.ipuDefaults && this.ipuDefaults(false)) this.saveSettings();
      if (!this.settings.trees18) { this.settings.trees18 = true; this.settings.qRound = false; this.saveSettings(); }   // (t-trees2: Runde Kronen off once — the clearer crowns; the player may turn it on again)
      if (!this.settings.zpre87) { this.settings.zpre87 = true; this.settings.zPre = false; this.saveSettings(); }   // (v0.55.87: the integrated GPUs' saved zPre off once — measured −18.5 ms on a Radeon Vega; the player may turn it on again)   // (F10: the first start on an integrated GPU turns the five switches on)
      this.applySettings('*');
      this.aqRestoreStart();   // F9: this GPU's remembered smart-quality steps (aqRestoreSteps, at the first frame of play)
      document.getElementById('gpuinfo').textContent = (VR.GL.rendererName || 'WebGL2') + (this.renderer.multi ? ' · multi-draw' : '');
      window.addEventListener('resize', () => this.renderer.resize(false));
      this.last = performance.now();
      requestAnimationFrame((t) => this.loop(t));
      // ▶ Spielen in the R9 Studio comes here as index.html#play=<world>: that world opens directly, no title
      const playId = (/[#&]play=([^&]+)/.exec(location.hash || '') || [])[1];
      if (playId) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* */ } this.playWorldId(decodeURIComponent(playId)); }
      else if (this.instant) this.bootStart();
      else this.startTitle();
      if (this.bootDone) this.bootDone();   // (t-first: a ▶ pressed meanwhile goes on now)
    }
    // e-engine: the worker pool (sized by the cores and the preset); its answers keep the loading screen's streaming going
    // between the frames (loadPump)
    makePool() {
      const n = VR.poolSize(navigator.hardwareConcurrency || 4, this.settings.preset);
      // (f-slim: the shared code is the page's own script r9-shared, once — the worker's text goes after it; build.js)
      const sh = document.getElementById('r9-shared');
      const src = (sh ? sh.textContent + '\n' : '') + document.getElementById('worker-src').textContent;
      const pool = new VR.WorkerPool(src, n);
      pool.maxInflight = 2;
      pool.onAnswer = () => this.loadPump();
      return pool;
    }
    fatal(msg) {
      document.getElementById('ui').innerHTML = `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:12px;color:#e8f0ff;font-family:sans-serif;text-align:center;padding:20px"><h2>${T('g.fatal.title')}</h2><div>${msg}</div><div style="color:#93a4c4">${T('g.fatal.hint')}</div></div>`;
    }

    // ---------------------------------------------------------------- Sofort spielen (v0.56.9)
    // a first visit goes straight into „Meine Welt" on its finest vista: no start screen, no click (Esc → „Speichern & zum
    // Start" brings the start screen); a browser that has worlds after all (the flag lost) gets the start screen
    async bootStart() {
      let ws = null;
      try { ws = await this.store.listWorlds(); } catch (e) { ws = null; }
      if (this.state !== 'boot') return;
      if (ws && !ws.length) {
        const tx = VR.I18N && VR.I18N.tx;
        this.instantStart = true;
        this.createWorld({ name: tx ? tx('start.myWorld', null, 'Meine Welt', 'My World') : 'Meine Welt', mode: 'zen', difficulty: 'peaceful', type: 'default', seed: '', cheats: true, kit: true, first: true });
        return;
      }
      this.startTitle();
    }
    // ---------------------------------------------------------------- title panorama
    startTitle() {
      this.state = 'title';
      this.teardownWorld();
      // (the panorama is a vgen-5 world without crystals: GEN.noCry — no crystal on the start screen either)
      this.pool.broadcast({ type: 'init', seed: this.titleSeed, opts: { vgen: 5, noCrystal: true }, custom: VR.CUSTOM });
      this.world = new VR.World(this, { dim: 'overworld', seed: this.titleSeed, genOpts: { vgen: 5, noCrystal: true }, pool: this.pool, renderer: this.renderer, renderDist: Math.min(this.settings.renderDist, 8) });
      this.world.fancyLeaves = this.leafMode(); this.world.smoothProps = this.propMask(); this.world.motion = this.settings.motion ? 1 : 0;
      this.titleCam = { x: 0.5, y: 110, z: 0.5, yaw: 0, pitch: -0.12, fov: 70 * Math.PI / 180 };
      this.env.wx.setSeed(null);                       // the title has no weather: the panorama stays as it was
      this.env.setTime(12800 + Math.random() * 1200); // golden hour → dusk: planets rising
      this.pool.direct(0, { type: 'spawn', dim: 'overworld' }, null, (m) => {
        const p = m.pos || [0.5, 100, 0.5];
        this.titleCam.x = p[0]; this.titleCam.z = p[2]; this.titleCam.y = p[1] + 22; this.titleBase = p;
      });
      this.ui.show('title');
      if (this.ui.studioNote) this.ui.studioNote();
      this.starships = VR.Starships ? new VR.Starships(this, { title: true }) : null;
      this.traffic = VR.Traffic ? new VR.Traffic(this) : null;
      if (this.traffic) this.traffic.t = 2.5;
    }
    // t-life (padlife.js, lifedirector.js): the pads' visiting craft and the Regisseur des Lebens of this world
    lifeStart() {
      if (this.padLife) this.padLife.destroy(); this.padLife = VR.PadLife ? new VR.PadLife.Actor(this) : null;
      if (this.lifeDirector) this.lifeDirector.destroy(); this.lifeDirector = VR.LifeDirector ? new VR.LifeDirector.Actor(this) : null;
      if (this.wild) this.wild.destroy(); this.wild = VR.Wild && VR.Wild.Actor ? new VR.Wild.Actor(this) : null;   // (t-wild: the animal world)
    }
    teardownWorld() {
      if (VR.NewLife) VR.NewLife.beforeTeardown(this);   // u-home: a trip keeps the 5 × 5 round the way home (meshes and all) for Heimkehr; anything else frees what was kept
      if (VR.Baustelle && VR.Baustelle.reset) VR.Baustelle.reset(this.gadgets && this.gadgets.blue);   // (a construction site's bar and meshes go with the world)
      if (this.world) { this.world.destroy(); this.world = null; }
      this.pool && this.pool.clear();
      this.entities = null; this.player = null; this.sim = null; this.gadgets = null; this.vehicleCam = null; this.raidActive = false; this.flight = null; this.flightWind = 0;
      if (this.wonders) { this.wonders.destroy(); this.wonders = null; }
      if (this.companions) { this.companions.destroy(); this.companions = null; }
      if (this.traffic) { this.traffic.destroy(); this.traffic = null; }
      if (this.starships) { this.starships.destroy(); this.starships = null; }
      if (this.villages) { this.villages.destroy(); this.villages = null; } if (VR.Crowd && VR.Crowd.attach) VR.Crowd.attach(null);
      if (this.hall) { this.hall.destroy(); this.hall = null; }
      if (this.trams) { this.trams.destroy(); this.trams = null; }
      if (this.autos) { this.autos.destroy(); this.autos = null; }
      if (this.padLife) { this.padLife.destroy(); this.padLife = null; } if (this.lifeDirector) { this.lifeDirector.destroy(); this.lifeDirector = null; }   // (t-life: the pads' visitors, the Regisseur des Lebens)
      if (this.wild) { this.wild.destroy(); this.wild = null; }   // (t-wild)
      if (this.wow) { this.wow.destroy(); this.wow = null; }   // (t-vista)
      if (this.horizon) { if (VR.Travel && VR.Travel.busy(this) && this.horizon.keepReady) this.horizon.keepReady(); else this.horizon.reset(); }   // u-dims: a trip keeps Herzwelt's horizon for the way home (Heimkehr: the coarse ring is there on the first frame)
      if (this.furnaces) this.furnaces.clear();
      this.dim = 'overworld'; if (VR.Travel) VR.Travel.onTeardown(this);   // u-dims: the title and the next start begin at Herzwelt (a trip left this.dim elsewhere); a gate's charge ends
      this.renderer && (this.renderer.visDirty = true);
    }

    // ---------------------------------------------------------------- world lifecycle
    async createWorld(o) {
      const seedStr = o.seed;
      let seed = seedStr ? (/^-?\d+$/.test(seedStr) ? (parseInt(seedStr, 10) >>> 0) : VR.seedFromString(seedStr)) : (Math.floor(Math.random() * 4294967295) >>> 0);
      const meta = { id: 'w' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), name: o.name, seed, mode: o.mode, difficulty: o.difficulty || (VR.Peace ? VR.Peace.DEFAULT : 'peaceful'), type: o.type, cheats: o.cheats !== false, keep: !!o.keep, kit: o.kit !== false, created: Date.now(), lastPlayed: Date.now(), player: null, time: 1000, dim: 'overworld', vgen: o.vgen ? +o.vgen : 26 };   // vgen 26 (v0.75, src/shared/gen_roads.js): country roads between the villages — two lanes of asphalt with white lines, curves and gentle grades, cuttings, embankments and bridges, and every village lays a street out to its roads · vgen 25 (v0.71, src/shared/lands.js): the lands and their peoples — every land's villages named in its people's tongue, its people's names in their sound, skin tones by the sunlight of the homeland, travellers everywhere · vgen 24 (v0.59, src/shared/gen_rivers.js): rivers that run downhill from the hills to the sea — a drainage network over the land (Priority-Flood: every hollow fills to its lowest way out), levels that never rise downstream, steps of rock where a river falls, lakes held by their rims, the valleys cut round them; towns, trees and ruins keep out of the water · vgen 23 (v0.58, docs/craft/welten.md): underground water without walls (aquifer levels per small jittered cell, rock between cells that disagree, caves and water decided together), the towns' roads never below the waterline, the houses on the ground · vgen 22 (v0.56.6, the lab's finds): the villages' roads claimed before the lots — no yard fills dirt over a street, no gap in a lane, no lamp, palm or hedge in a road — and the sky rails' stations outside each place's own radius · vgen 21 (v0.56.5): a modern town's streets straight along the axes, the sky islands' trees on a grid, one kind per island · vgen 20 (v0.56.2): lone trees clear of the woods, sakura as the blossom · vgen 19 (v0.55.94): the stony peaks' strata in grey tones, no zebra bands · vgen 18 (t-trees2): every tree a new design grown from VR.Flora's grammars, palms on the beaches · vgen 17 (v-flora): the land between in bloom — L-system blossom trees and shrubs, colour fields, clover on the ways, the wonder spots · vgen 16 (f-polish9): the Sky Isles calmer from below, shorter sparser curtains — // vgen 15 (o-wander3): the Sky Isles as floating gardens — // vgen 14 (t-hangar): the Gate Temple's dark stone, gatehouse and gate glow, the Hangar Hall's bay, coffer, navy lining, round-icon screens, console desks and hero craft · vgen 13 (f-arrival): the trees' tops on their crowns, the vistas' views cleared as cones, the frame trees out of the eye's face · vgen 12 (t-polish2): the hall city's polished nave floor · vgen 11: the vistas (t-vista: eye-catchers, sight windows, vista spurs, the landmarks' silhouettes; vgen 10, t-land's land between, shipped with v0.46) · vgen 9: no crystals of any kind (f-nocrystal: GEN.noCry; t-town's villages too) · vgen 2: bigger villages with farmsteads & a supermarket · 3: the Heartland (TRAILER.md) · 4: modern towns · 5: villa-scale towns in 640-block cells · 7: the trailer's plants (VR.Plants, the default of v0.42) · 8: the trailer's Nova Haven — Villa Nova lots on curved roads with light lines, the terraced hills (gen_city.js, gen_hills.js; the default since t-city2; o.vgen picks an older generator) · 6: the citadel viaducts carry a track and trams (t-infra), the Gate Temple's landing lights, the hex corridor and the Hangar Hall (TRAILER.md D, E)
      if (o.first && VR.First) VR.First.mark(this, meta);   // (t-first: made from the start screen — it may open on its finest vista)
      await this.store.saveWorld(meta);
      this.startWorld(meta, true);
    }
    async loadWorld(meta) { meta.lastPlayed = Date.now(); await this.store.saveWorld(meta); this.startWorld(meta, false); }
    async startWorld(meta, fresh) {
      try { localStorage.setItem('r9si.played', '1'); } catch (e) { /* (a browser without storage starts on the start screen next time too) */ }
      this.ui.loading(T('g.load.prepare'), 0.02);
      this.teardownWorld();
      this.meta = meta;
      this.store.bind(meta.id);
      this.difficulty = meta.difficulty;
      this.keepInventory = meta.keep;
      const genOpts = { worldType: meta.type === 'flat' ? 'flat' : meta.type, vgen: meta.vgen || 1 };
      if (VR.Bodies) genOpts.bgen = VR.Bodies.bgenOf(VR.Bodies.stamp(meta));   // u-moons1: the moons' generator version in the save (old worlds keep their moons)
      this.style = this.styleNow(); this.styleKey = this.styleSig(this.style);
      this.pool.broadcast({ type: 'init', seed: meta.seed, opts: genOpts, custom: VR.CUSTOM, style: this.style, townWords: VR.Town && VR.Town.table ? VR.Town.table() : null, keep: !!(VR.Travel && VR.Travel.busy(this)) });   // (townWords: the shop signs' words in the player's language, voxtown.js) (u-dims · keep: a trip keeps the workers' generators warm)
      // the variants this world contains, back when this browser lost them (B1: the world keeps a copy, meta.vars)
      if (VR.LiveLoop) VR.LiveLoop.openWorld(this, meta);
      const dim = VR.Travel ? VR.Travel.openDim(this, meta) : (meta.type === 'flat' ? 'flat' : (meta.dim || 'overworld'));   // u-dims: the world the save was left in (VR.DimReg.dimOf: old saves as before; an unknown one → home)
      this.dim = dim;
      const savedKeys = await this.store.savedKeys(dim);
      this.world = new VR.World(this, { dim, seed: meta.seed, genOpts, pool: this.pool, renderer: this.renderer, store: this.store, savedKeys, renderDist: this.settings.renderDist });
      this.world.fancyLeaves = this.leafMode(); this.world.smoothProps = this.propMask(); this.world.motion = this.settings.motion ? 1 : 0;
      if (VR.NewLife) VR.NewLife.adopt(this);   // u-home: the columns kept for this world come back at once (Heimkehr in a moment)
      this.player = new VR.Player(this);
      this.player.mode = meta.mode;
      this.env.setTime(meta.time || 1000);
      this.env.day = meta.day || 0;
      this.env.wx.setSeed(meta.seed);                   // the world's weather: the same for the host and every guest
      if (VR.First) VR.First.onLoad(this, meta);       // (t-first: a new world's first day stays clear)
      this.zenFreezeTime = !!meta.zenFreezeTime; this.zenFreezeWeather = !!meta.zenFreezeWeather;
      const entry = this.pendingEntry || 'title'; this.pendingEntry = null;
      if (meta.player) this.player.load(meta.player);
      else {
        // t-first: a new world from the start screen opens on its finest vista at the golden hour (first.js); else the
        // generator's spawn
        const fs = VR.First ? await VR.First.spawnFor(this, meta, dim) : null;
        const pos = fs ? fs.pos : await new Promise((res) => this.pool.direct(0, { type: 'spawn', dim }, null, (m) => res(m.pos || [0.5, 100, 0.5])));
        const up = fs ? 0 : 0.2;
        this.player.teleport(pos[0], pos[1] + up, pos[2]);
        this.player.spawn = [pos[0], pos[1] + up, pos[2]];
        this.player.yaw = fs ? fs.yaw : pos[3] !== undefined ? pos[3] : Math.random() * Math.PI * 2;
        if (fs) { this.player.pitch = fs.pitch; this.player.viewYaw = fs.yaw; }
        if (!meta.guest) { meta.spawnYaw = +this.player.yaw.toFixed(3); meta.spawnPitch = +(this.player.pitch || 0).toFixed(3); }   // (f-arrival: the world's own view from its spawn — Heimkehr faces it, travel.js faceHome)
        this.giveKit(meta);
      }
      this.landOnEntry(entry, !meta.player);
      this.sim = VR.Sim ? new VR.Sim(this) : null;
      this.entities = VR.Entities ? new VR.Entities(this) : null;
      this.companions = VR.Companions && this.entities ? new VR.Companions(this, meta) : null;   // 🐾 yours, from the saved world
      this.codex = VR.Codex ? new VR.Codex(this, meta) : { onCraft() {}, list() { return []; }, update() {} };
      if (VR.installCraftingHooks) VR.installCraftingHooks(this);
      this.gadgets = VR.Gadgets ? new VR.Gadgets(this) : null;
      this.mirror = VR.MirrorBuild ? new VR.MirrorBuild(this) : null;   // 🪞 Spiegel-Bauen (off in every new session)
      if (this.wonders) this.wonders.destroy();
      this.wonders = VR.WondersGame ? new VR.WondersGame(this, meta) : null;   // ✨ wonders_game.js
      this.map = VR.MapView ? (this.map || new VR.MapView(this)) : null;
      if (this.traffic) this.traffic.destroy();
      if (this.starships) this.starships.destroy();
      this.starships = VR.Starships ? new VR.Starships(this) : null;
      this.traffic = VR.Traffic ? new VR.Traffic(this) : null;
      this.villages = VR.Villages ? new VR.Villages(this, meta) : null; if (VR.Crowd && VR.Crowd.attach) VR.Crowd.attach(this);
      this.hall = VR.Hall ? new VR.Hall(this) : null;   // the Hangar Hall's heroes and console lights (hall.js)
      if (this.trams) this.trams.destroy();
      this.trams = VR.Trams ? new VR.Trams(this) : null;
      if (this.autos) this.autos.destroy();
      this.autos = VR.Autos ? new VR.Autos(this) : null;   // (v0.75: the cars and the traffic of the country roads)
      this.lifeStart();   // (t-life: ships that stay on their pads, the Regisseur des Lebens)
      this.wow = VR.WowMoment ? new VR.WowMoment.Actor(this) : null;   // (t-vista: the wow moments at the vista points, wowmoment.js)
      this.world.listeners.push(this);
      if (this.mp) this.world.listeners.push(this.mp);
      // the columns that loaded during the start (the await above, before the game listened) get their spawns now: the
      // hangar shuttle and the Hangar Hall's crew of the start area are not lost
      for (const c of this.world.cols.values()) this.onColumnLoaded(c);
      this.state = 'loading';
      this.loadStart = performance.now(); this.nearReadyAt = 0;
      if (this.renderer && this.renderer.warmPrograms) this.renderer.warmPrograms();   // (e-engine: the first frame's programs compile while the world loads)
    }
    // ---------------------------------------------------------------- the world's style (v0.34)
    // rules "this block → that block" and a water colour for everything the game generates, set in the R9 Studio
    // (◍ Welt → 🎨 Stil); with friends in the world only the rules multiplayer allows (buildings, furniture, trees)
    styleNow() {
      const WS = VR.WorldStyle; if (!WS || !this.meta) return null;
      if (this.meta.guest) return this.guestStyle ? WS.effective(this.guestStyle, false) : null;
      const raw = WS.load(this.meta.id); if (!raw) return null;
      const mpOn = !!(this.mp && this.mp.isHost && this.mp.remote && this.mp.remote.size > 0);
      return WS.effective(raw, mpOn);
    }
    styleSig(st) { return st ? JSON.stringify([st.sv, st.rules, st.water]) : ''; }
    applyStyle(quiet) {
      const st = this.styleNow(), sig = this.styleSig(st);
      if (sig === this.styleKey) return false;
      this.styleKey = sig; this.style = st;
      this.pool.broadcast({ type: 'style', style: st });
      if (this.world && (this.state === 'play' || this.state === 'loading')) this.world.restyle();
      if (!quiet && this.ui && this.ui.toast && this.state === 'play') this.ui.toast(VR.I18N ? VR.I18N.tx('g.style.title', null, 'Welt-Stil', 'World style') : 'World style', st && st.rules && st.rules.length ? (VR.I18N ? VR.I18N.tx('g.style.on', { n: st.rules.length }, '{n} Ersetzungen aktiv', '{n} replacements active') : st.rules.length + ' replacements active') : (VR.I18N ? VR.I18N.tx('g.style.off', null, 'Original', 'Original') : 'Original'));
      return true;
    }
    // ---------------------------------------------------------------- R9 Studio over the running game (v0.35)
    // The pause menu opens the Studio on this world (its Werkbank) in a layer above the game: the world is saved first
    // (the Studio reads it from the save), the game stops drawing meanwhile, and everything the Studio changed — Werkbank
    // edits, plans, the world's style, designs — is in the world the moment you come back. A host that does not allow
    // frames gets the Studio in this window instead.
    openStudio(tab) {
      if (this.state !== 'play' || !this.meta || this.meta.guest || this.studioOpen) return false;
      this.studioOpen = true;
      this.ui.show(null);
      try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* */ }
      // (W1: 🏗 Bauen opens the Karte view; a hash of its own — '#ding/<id>' — opens that thing)
      const url = 'studio.html' + (location.search || '') + (tab && tab[0] === '#' ? tab : '#world/' + encodeURIComponent(this.meta.id) + '/' + (tab || 'bench'));
      const go = (fr) => {
        fr.src = url; fr.classList.add('on');
        const t0 = Date.now();
        const probe = () => {
          if (!this.studioOpen) return;
          let ok = false, broken = false;
          try { const d = fr.contentWindow && fr.contentWindow.document; ok = !!(d && d.getElementById('studio')); broken = !d || /^chrome-error|^about:neterror/.test(String(fr.contentWindow.location.href)); } catch (e) { broken = true; }
          if (ok) { try { fr.contentWindow.focus(); } catch (e) { /* */ } return; }
          if (broken || Date.now() - t0 > 15000) { this.closeStudio(true); location.href = url; return; }
          setTimeout(probe, 300);
        };
        setTimeout(probe, 500);
      };
      Promise.resolve().then(() => this.saveMeta()).then(() => this.world.saveAll()).catch(() => { /* the Studio reads what is saved */ }).then(() => {
        if (!this.studioOpen) return;
        let fr = document.getElementById('studioFrame');
        if (!fr) { fr = document.createElement('iframe'); fr.id = 'studioFrame'; fr.title = 'R9 Studio'; fr.setAttribute('allow', 'pointer-lock; fullscreen; clipboard-read; clipboard-write'); document.getElementById('app').appendChild(fr); }
        go(fr);
      });
      return true;
    }
    closeStudio(silent, o) {
      if (!this.studioOpen) return;
      const fr = document.getElementById('studioFrame');
      if (fr) { fr.classList.remove('on'); setTimeout(() => { if (!this.studioOpen && fr) fr.src = 'about:blank'; }, 60); }
      // the keys belong to the game again: the Studio's frame kept the focus, so B, Esc and the hotbar did nothing until a click
      if (fr && document.activeElement === fr) { try { fr.blur(); window.focus(); } catch (e) { /* no focus here */ } }
      this.studioOpen = false;
      this.last = performance.now();
      // what the Studio did, in the world now (a look missed by the storage event too)
      if (VR.LiveLoop) VR.LiveLoop.apply(this);
      const b = this.gadgets && this.gadgets.blue;
      if (b) { b.loadPlans(); for (let i = 0; i < 10; i++) { b.editT = 0; b.tickEdits(0); } b.planT = 0; }
      this.applyStyle(true);
      // 📍 the newest thing the Studio set into this world: you stand in front of it (else you play on where you were)
      if (!silent && this.state === 'play' && this.landOnEntry('overlay', false) !== 'none') this.saveMeta();
      if (!silent && this.state === 'play') { if (o && o.play) this.ui.resume(); else this.ui.pause(); }
    }
    // ---------------------------------------------------------------- 📍 where you come in (v0.38)
    // from the Studio's ▶: in front of the newest thing you set into this world (looking at it), or at your spawn point
    // when there is nothing new · over the open game (the Studio's overlay): the new thing, or on where you were · from
    // the title: where you were. Always on a free spot — a house the Studio set onto it meanwhile never traps you.
    landOnEntry(entry, isNew) {
      const p = this.player, m = this.meta; if (!p || !m || m.guest) return 'none';
      const LD = VR.Landing, o = LD ? LD.read(m.id) : {};
      if (LD && LD.freshSpawn(o, m)) { p.spawn = o.spawn.pos.slice(0, 3); p.spawnBed = null; m.spawnAt = o.spawn.at; }
      const fresh = !!(LD && LD.fresh(o, m));
      if (o.landing) m.seenLanding = Math.max(m.seenLanding || 0, o.landing.at || 0);
      const toNew = () => { const L = o.landing; p.flying = false; p.safeTeleport(L.pos[0], L.pos[1], L.pos[2], { keep: true, yaw: L.yaw, pitch: L.pitch }); this.revealPending = Array.isArray(L.box) ? { box: L.box, label: L.label || '' } : null; if (!this.revealPending && this.ui.toast) this.ui.toast('R9 Studio', '✨ ' + (L.label || T('g.studio.new'))); return 'new'; };
      let r = 'here';
      if (entry === 'studio') {
        if (fresh) r = toNew();
        else { const sp = Array.isArray(p.spawn) && p.spawn.every(Number.isFinite) ? p.spawn : this.worldSpawn(); p.flying = false; p.safeTeleport(sp[0], sp[1], sp[2], { keep: true, bed: p.spawnBed || null }); r = 'spawn'; }
      } else if (entry === 'overlay') {
        if (fresh) r = toNew(); else { p.unstick(); r = 'stay'; }
      } else if (!isNew) p.safeTeleport(p.pos[0], p.pos[1], p.pos[2], { keep: true, fly: p.flying, yaw: p.yaw, pitch: p.pitch });
      this.landedBy = r;
      return r;
    }
    // ✨ the arrival: a short flight from high up and a little to the side down to your own eyes, looking at the new
    // thing — then the view is yours (any key or click skips it). Starts once you stand there.
    reveal() {
      const R0 = this.revealPending; this.revealPending = null;
      const p = this.player, b = R0 && R0.box; if (!b || !p || !this.director) return false;
      const eye = [p.pos[0], p.pos[1] + p.eye, p.pos[2]];
      const c = [(b[0] + b[3] + 1) / 2, b[1] + (b[4] - b[1] + 1) * 0.5, (b[2] + b[5] + 1) / 2];
      const size = Math.max(b[3] - b[0] + 1, b[4] - b[1] + 1, b[5] - b[2] + 1);
      let hx = eye[0] - c[0], hz = eye[2] - c[2]; const hl = Math.hypot(hx, hz) || 1; hx /= hl; hz /= hl;
      const a = 0.55, rx = hx * Math.cos(a) - hz * Math.sin(a), rz = hx * Math.sin(a) + hz * Math.cos(a);
      const back = hl + size * 1.1 + 8, start = [c[0] + rx * back, Math.min((VR.MAXY || 250) - 4, c[1] + size * 0.8 + 10), c[2] + rz * back];
      const ld = p.lookDir(), end = [eye[0] + ld[0] * 12, eye[1] + ld[1] * 12, eye[2] + ld[2] * 12];
      const fov = this.settings && this.settings.fov ? this.settings.fov : 72;
      this.lastReveal = { label: R0.label, at: Date.now() };
      return this.director.play([{ name: 'reveal', dur: 2.6, fov, keys: [[0, start, c], [2.6, eye, end]], caption: '✨ ' + (R0.label || ''), capSmall: true }], { quick: true, skipAny: true, noFadeOut: true });
    }
    // a world by its id (the Studio's ▶): this one is saved first
    async playWorldId(id) {
      try { if (this.meta && !this.meta.guest && this.world && this.state === 'play') { await this.saveMeta(); await this.world.saveAll(); } } catch (e) { console.warn(e); }
      let meta = null; try { meta = (await this.store.listWorlds()).find(w => w && w.id === id); } catch (e) { meta = null; }
      if (!meta) { if (this.state !== 'title') this.startTitle(); this.ui.hint(T('g.chat.noWorld'), 3200); return false; }
      this.pendingEntry = 'studio';
      await this.loadWorld(meta);
      return true;
    }
    // ▶ Spielen in the Studio over the game: this world → close the Studio, land, play on; another world → open that one
    studioPlay(id) {
      if (id && this.meta && id !== this.meta.id) { this.closeStudio(true); this.playWorldId(id); return true; }
      this.closeStudio(false, { play: true });
      return true;
    }
    // 📍 in the pause menu: your spawn point is where you stand
    setSpawnHere() {
      const p = this.player; if (!p || p.dead || !this.meta || this.meta.guest) return false;
      if (VR.NewLife) { const r = VR.NewLife.pin(this); if (r) return r; }   // u-home: 📍 makes this world your home — 'spot' (the same world) or 'moved' (a new life here)
      if (VR.Travel && VR.Travel.awaySpawn(this, [Math.floor(p.pos[0]) + 0.5, Math.floor(p.pos[1] + 0.01), Math.floor(p.pos[2]) + 0.5], null)) { this.saveMeta(); return true; }   // u-dims: on another world 📍 marks that world's place; Herzwelt's spawn stays
      p.spawn = [Math.floor(p.pos[0]) + 0.5, Math.floor(p.pos[1] + 0.01), Math.floor(p.pos[2]) + 0.5]; p.spawnBed = null;
      this.saveMeta();
      return true;
    }
    // the world's own spawn (where it started), used when a bed is gone or you are lost
    worldSpawn() {
      const m = this.meta || {};
      if (Array.isArray(m.worldSpawn) && m.worldSpawn.length >= 3) return m.worldSpawn.slice(0, 3);
      if (this.player && Array.isArray(this.player.spawn)) return this.player.spawn.slice(0, 3);
      return [0.5, 100, 0.5];
    }
    goHome() {
      if (VR.SpaceFlight && VR.SpaceFlight.goHome && VR.SpaceFlight.goHome(this)) return;   // u-ascent: in the sky the six-second home jump (spaceflight.js)
      if (VR.NewLife && VR.NewLife.goHome(this)) return;   // u-home: to the home on whatever world it is — there, or the trip there; the ships left elsewhere come too (newlife.js)
      if (VR.Travel && VR.Travel.goHome(this)) return;   // u-dims: from another world the trip home — Herzwelt's spawn or bed, the ship you fly along (travel.js)
      const p = this.player; if (!p || p.dead) return;
      if (this.gadgets && this.gadgets.riding) { this.ui.chatLine(T('g.chat.landFirst'), '#ff8a8a'); return; }
      const sp = p.spawn && p.spawn.every(v => isFinite(v)) ? p.spawn : this.worldSpawn();
      p.safeTeleport(sp[0], sp[1], sp[2], { bed: p.spawnBed || null });
      this.ui.chatLine(T(p.spawnBed ? 'g.chat.homeBed' : 'g.chat.homeSpawn'), '#9affd8');
    }
    // join a friend's world: same seed, their edits streamed in, nothing saved here
    startGuestWorld(wel, mp) {
      this.ui.loading(T('g.load.joining', { name: mp.hostName || T('g.mp.friend') }), 0.05);
      this.teardownWorld();
      const W = wel.w || {};
      const meta = { id: 'guest-' + String(W.id || 'x').replace(/[^a-z0-9]/gi, '').slice(0, 30), guest: true, name: T('g.mp.withName', { world: W.name || 'World', name: mp.hostName || T('g.talk.friend') }), seed: (W.seed >>> 0), mode: ['survival', 'creative', 'zen'].includes(W.mode) ? W.mode : 'creative', difficulty: W.difficulty || (VR.Peace ? VR.Peace.DEFAULT : 'peaceful'), type: W.type || 'default', cheats: !!W.cheats, keep: !!W.keep, kit: true, time: +wel.time || 1000, day: +wel.day || 0, dim: 'overworld', worldSpawn: Array.isArray(wel.home) ? wel.home : null, vgen: +W.vgen || 1 };
      this.meta = meta;
      this.hostLook = wel.look === 'seamless' || wel.look === 'classic' ? wel.look : null; this.applyLook();   // the host's block look
      this.difficulty = meta.difficulty; this.keepInventory = meta.keep;
      const genOpts = { worldType: meta.type === 'flat' ? 'flat' : meta.type, vgen: meta.vgen || 1 };
      // the host's world style, as multiplayer allows it (buildings, furniture, trees — the land stays shared)
      this.guestStyle = wel.style && typeof wel.style === 'object' ? wel.style : null;
      this.style = this.styleNow(); this.styleKey = this.styleSig(this.style);
      this.pool.broadcast({ type: 'init', seed: meta.seed, opts: genOpts, custom: VR.CUSTOM, style: this.style, townWords: VR.Town && VR.Town.table ? VR.Town.table() : null });   // (townWords: the shop signs' words in the player's language, voxtown.js)
      const dim = wel.dim && wel.dim !== 'overworld' && VR.Konvoi && VR.Konvoi.dimOk && VR.Konvoi.dimOk(wel.dim) ? wel.dim : meta.type === 'flat' ? 'flat' : 'overworld';   // a-konvoi: the host's world (Mitreisen)
      meta.dim = dim; this.dim = dim;
      this.world = new VR.World(this, { dim, seed: meta.seed, genOpts, pool: this.pool, renderer: this.renderer, store: null, savedKeys: new Set(), renderDist: this.settings.renderDist });
      this.world.fancyLeaves = this.leafMode(); this.world.smoothProps = this.propMask(); this.world.motion = this.settings.motion ? 1 : 0;
      this.player = new VR.Player(this);
      this.player.mode = meta.mode;
      this.env.setTime(meta.time); this.env.day = meta.day;
      this.env.wx.setSeed(meta.seed); this.env.wx.force(VR.WX.KINDS.includes(wel.wx) ? wel.wx : null);   // the host's forced weather, if any
      this.zenFreezeTime = false; this.zenFreezeWeather = false;
      const sp = Array.isArray(wel.spawn) ? wel.spawn : [0.5, 100, 0.5, 0, 0];
      this.player.teleport(sp[0] + 1.2, sp[1], sp[2] + 0.6);
      this.player.safeTeleport(sp[0] + 1.2, sp[1], sp[2] + 0.6, { fly: !!sp[4] });
      this.player.yaw = +sp[3] || 0;
      this.player.spawn = meta.worldSpawn ? meta.worldSpawn.slice(0, 3) : [sp[0], sp[1], sp[2]];
      this.giveKit(meta);
      this.sim = VR.Sim ? new VR.Sim(this) : null;
      this.entities = VR.Entities ? new VR.Entities(this) : null;
      this.companions = VR.Companions && this.entities ? new VR.Companions(this, null) : null;   // a guest: the host's world keeps the host's companions
      this.codex = VR.Codex ? new VR.Codex(this, meta) : { onCraft() {}, list() { return []; }, update() {} };
      if (VR.installCraftingHooks) VR.installCraftingHooks(this);
      this.gadgets = VR.Gadgets ? new VR.Gadgets(this) : null;
      this.mirror = VR.MirrorBuild ? new VR.MirrorBuild(this) : null;   // 🪞 Spiegel-Bauen (off in every new session)
      if (this.wonders) this.wonders.destroy();
      this.wonders = VR.WondersGame ? new VR.WondersGame(this, meta) : null;   // ✨ wonders_game.js
      this.map = VR.MapView ? (this.map || new VR.MapView(this)) : null;
      if (this.traffic) this.traffic.destroy();
      if (this.starships) this.starships.destroy();
      this.starships = VR.Starships ? new VR.Starships(this) : null;
      this.traffic = VR.Traffic ? new VR.Traffic(this) : null;
      this.villages = VR.Villages ? new VR.Villages(this, meta) : null; if (VR.Crowd && VR.Crowd.attach) VR.Crowd.attach(this);
      this.hall = VR.Hall ? new VR.Hall(this) : null;   // the Hangar Hall's heroes and console lights (hall.js)
      if (this.trams) this.trams.destroy();
      this.trams = VR.Trams ? new VR.Trams(this) : null;
      if (this.autos) this.autos.destroy();
      this.autos = VR.Autos ? new VR.Autos(this) : null;   // (v0.75: the cars and the traffic of the country roads)
      this.lifeStart();   // (t-life: ships that stay on their pads, the Regisseur des Lebens)
      this.world.listeners.push(this);
      this.world.listeners.push(mp);
      this.state = 'loading';
      this.loadStart = performance.now(); this.nearReadyAt = 0;
    }
    leaveGuestWorld(msg) {
      if (this.mp) this.mp.clearSession();
      this.hostLook = null; this.applyLook();   // back to my own block look
      if (VR.LiveLoop) VR.LiveLoop.endSession(this);   // and my own looks and variants (B1)
      try { if (this.starships) this.starships.shutdown(); if (this.gadgets) this.gadgets.shutdown(); } catch (e) { console.warn(e); }
      this.input.releaseLock();
      this.startTitle();
      if (msg) this.ui.titleNote(msg);
    }
    giveKit(meta) {
      const inv = this.player.inv;
      if (meta.mode !== 'survival') {
        const noCry = (meta.vgen | 0) >= 9;   // (a vgen-9 world has no crystals: none in the kit either)
        const kit = ['grass_block', 'oak_planks', 'stone_bricks', 'glass', noCry ? ((VR.First2 && VR.First2.KIT5) || 'neon_magenta') : 'violet_crystal_block', 'hull_plating', 'neon_cyan', 'lantern', 'oak_log'];
        kit.forEach((id, i) => { if (R.byName[id] || VR.ITEMS[id]) inv.slots[i] = { id, n: 64 }; });
        const extra = ['builder_wand', 'laser_blaster', 'jetpack', 'hoverbike', 'car', 'shuttle_beacon', 'torch', noCry ? 'vx_lamppost' : 'azure_crystal_cluster', 'water_bucket', 'tech_panel', 'landing_pad', 'cherry_leaves', 'quartz_block'];
        extra.forEach((id, i) => { if (R.byName[id] || VR.ITEMS[id]) inv.slots[9 + i] = { id, n: VR.maxStack(id) }; });
      } else if (meta.kit) {
        inv.add('wooden_pickaxe', 1); inv.add('wooden_axe', 1); inv.add('bread', 6); inv.add('torch', 12); inv.add('apple', 3);
      }
      inv.changed = true;
    }
    saveMeta() {
      if (!this.meta || !this.player) return Promise.resolve();
      if (this.meta.guest) { if (this.mp) this.mp.sendPdata(); return Promise.resolve(); }
      if (this.mp && this.mp.isHost) this.mp.savePending();
      const m = this.meta;
      m.player = this.player.toJSON(); m.time = this.env.ticks; m.day = this.env.day; m.lastPlayed = Date.now(); m.dim = this.dim;
      m.zenFreezeTime = this.zenFreezeTime; m.zenFreezeWeather = this.zenFreezeWeather;
      if (this.codex && this.codex.toJSON) m.codex = this.codex.toJSON();
      if (VR.LiveLoop) VR.LiveLoop.metaVars(this, m);   // the variants its saved columns contain (B1)
      if (this.gadgets) this.gadgets.beforeSave(m);
      if (this.starships) this.starships.beforeSave(m);
      if (VR.Intent && VR.Intent.beforeSave) VR.Intent.beforeSave(this, m);   // e-ctx: a called ship still in the air is saved standing on its pad
      if (this.companions) this.companions.beforeSave(m);
      if (this.villages) this.villages.beforeSave(m);
      if (this.wonders) this.wonders.beforeSave(m);
      if (VR.Travel) VR.Travel.beforeSave(this, m);   // u-dims: meta.pos[dim] = the place in this world
      return this.store.saveWorld(m);
    }
    async quitToTitle() {
      if (this.meta && this.meta.guest) { if (this.mp) this.mp.leave(); this.leaveGuestWorld(); return; }
      if (this.mp && this.mp.isHost) this.mp.stopHosting();
      this.ui.loading(T('g.load.saving'), 0.5);
      try { if (this.starships) this.starships.shutdown(); if (this.gadgets) this.gadgets.shutdown(); } catch (e) { console.warn(e); }
      try { await this.saveMeta(); await this.world.saveAll(); } catch (e) { console.warn(e); }
      this.input.releaseLock();
      this.startTitle();
    }

    // world listener hooks
    onBlockChanged(x, y, z, old, s) { if (this.sim && !(this.mp && this.mp.isClient)) this.sim.onBlockChanged(x, y, z, old, s); if (this.gadgets) this.gadgets.onBlockChanged(x, y, z, old, s); if (this.villages) this.villages.onBlockChanged(x, y, z, old, s); }
    // the hall reads its crew before gadgets clears the column's spawns (gadgets sets c.spawns = null)
    onColumnLoaded(c) { if (this.sim && this.sim.onColumnLoaded) this.sim.onColumnLoaded(c); if (this.entities && this.entities.onColumnLoaded) this.entities.onColumnLoaded(c); if (this.villages) this.villages.onColumnLoaded(c); if (this.starships) this.starships.onColumnLoaded(c); if (this.hall) this.hall.onColumnLoaded(c); if (this.wow && c.spawns) this.wow.absorb(c.spawns); if (this.gadgets) this.gadgets.onColumnLoaded(c); }

    // a frame that throws: the message in the chat (each different one once, up to five, with where it came from — the
    // first line of the stack: a player's report then names the place), kept in this.lastErrors for the F3 overlay
    frameError(e) {
      console.error(e);
      const msg = String((e && e.message) || e).slice(0, 160);
      const at = ((e && e.stack) || '').split('\n').map(l => l.trim()).find(l => /^at /.test(l)) || '';
      const seen = this.errSeen || (this.errSeen = new Set());
      if (seen.has(msg) || seen.size >= 5) return;
      seen.add(msg); this.errShown = true;
      (this.lastErrors || (this.lastErrors = [])).push(msg + (at ? ' · ' + at.slice(0, 120) : ''));
      if (this.ui && this.ui.chatLine) this.ui.chatLine(T('g.chat.error', { msg: msg + (at ? ' (' + at.replace(/^at /, '').slice(0, 90) + ')' : '') }), '#ff8a8a');
    }
    // ---------------------------------------------------------------- main loop
    loop(t) {
      if (this.glLost) return;   // the context is gone: no more frames (the page reloads)
      requestAnimationFrame((tt) => this.loop(tt));
      let dt = (t - this.last) / 1000; this.last = t;
      if (!(dt > 0)) dt = 0.016;
      // (frameDt: the frame's real interval, up to 2 s — a tab away longer is no frame rate. The simulation steps at most
      // 0.1 s, but the frame rate and Smart Quality's clocks count real seconds: on a PC at one frame a second they read
      // 10 fps and waited 25 s for the first step — sq_slow.js, found with the lab's PC emulator)
      this.frameDt = Math.min(dt, 2);
      this.sqDt = (this.sqDt || 0) + this.frameDt;   // (the governor's time since its last call: Bildwarp's frames between)
      dt = Math.min(dt, 0.1);
      this.frame++;
      // main-thread time per frame vs. the frame interval: when the CPU is the bottleneck, lowering the
      // resolution only blurs the picture — the sim budget shrinks instead
      const tj0 = performance.now();
      if (this.jsMs === undefined) this.jsMs = 8;
      this.cpuBound = this.jsMs > Math.max(9, dt * 1000 * 0.72) && dt > 1 / 55;
      this.fpsAcc = (this.fpsAcc || 0) + this.frameDt; this.fpsN = (this.fpsN || 0) + 1;
      if (this.fpsAcc > 0.5) { this.fps = this.fpsN / this.fpsAcc; this.fpsAcc = 0; this.fpsN = 0; }
      try {
        // F5 · Steuerung: menus and the chat take the pad as focus, not as game keys; the pad and the touch layer are
        // read once per frame, then the menu focus and the touch buttons follow
        this.input.menuOpen = this.state !== 'play' || !!(this.ui && (this.ui.screen || this.ui.typing || this.ui.blocking)) || !!this.studioOpen;
        this.input.beginFrame(dt);
        if (VR.PadNav) VR.PadNav.frame(this);
        if (VR.Touch) VR.Touch.frame(this);
        if (this.cockpit && this.state !== 'play') this.cockpit.updateHud(0, true);
        if (this.state === 'title') this.titleFrame(dt);
        else if (this.state === 'loading') this.loadingFrame(dt);
        else if (this.state === 'play') { if (!this.studioOpen) this.playFrame(dt); }
        if (this.mp) this.mp.update(dt);
        if (this.bench) this.benchTick();
        if (this.sweep) this.sweep.tick();   // 📊 Stufentest
        if (VR.Pruefstand && VR.Pruefstand.on) VR.Pruefstand.frame(this);   // (/prüfstand: its loads and its record, inside the timed frame)
        this.capturePreview();   // the settings' live preview: the frame just drawn, if one was asked for
      } catch (e) { this.frameError(e); }
      this.input.endFrame();
      this.jsMs += (performance.now() - tj0 - this.jsMs) * 0.08;
    }
    // ---------------------------------------------------------------- F5 · Steuerung & Einstellungen
    // the settings' preview thumbnail: the frame two frames after a graphics change (the new setting has taken effect)
    requestPreview() { this.previewAt = this.frame + 2; }
    capturePreview() {
      if (!this.previewAt || this.frame < this.previewAt) return;
      this.previewAt = 0;
      const c = this.ui && this.ui.previewCtx;
      if (!c || !this.canvas || !this.canvas.width) return;
      try { c.drawImage(this.canvas, 0, 0, c.canvas.width, c.canvas.height); } catch (e) { /* no picture this frame */ }
    }
    // ⚡ Automatik: 3 s of frame times on the scene the player stands in (the first half second is warm-up), then the
    // table in bench.js picks the preset and the view distance for 60 fps (30 on a weak machine)
    benchStart() {
      if (this.bench) return false;
      this.bench = { t: 0, last: 0, dts: [], was: { preset: this.settings.preset, renderDist: this.settings.renderDist } };
      // F9: an integrated GPU (bench.js integrated: a Ryzen's Radeon Graphics, Intel, Apple M, phones) starts on Ultra · Leicht
      // and measures there; a dedicated one measures what it has, as before
      if (VR.Bench && VR.Bench.integrated && VR.Bench.integrated(VR.GL && VR.GL.rendererName)) { this.bench.igpu = true; if (this.settings.preset !== 'ultraLite') this.applyPreset('ultraLite'); }
      if (this.ui && this.ui.benchBegin) this.ui.benchBegin();
      return true;
    }
    // wall-clock time between two frames (the loop's dt is clamped for the physics; a slow machine must still finish in 3 s)
    benchTick() {
      const b = this.bench; if (!b) return;
      const now = performance.now();
      if (b.last) { const d = now - b.last; b.t += d; if (b.t > 500 && d > 0) b.dts.push(d); }
      b.last = now;
      if (b.t >= 3000) this.benchFinish();
    }
    benchFinish() {
      const b = this.bench; if (!b || !VR.Bench) return null;
      this.bench = null;
      const S = this.settings, sum = VR.Bench.summarize(b.dts);
      const d = VR.Bench.decide({ ms: sum.median, step: VR.Bench.stepOf(S.preset, S.renderDist, b.igpu), target: 60, igpu: b.igpu });
      if (d.action !== 'none') {
        Object.assign(S, PRESETS[d.preset]); S.preset = d.preset; S.renderDist = d.renderDist; if (this.ipuDefaults) this.ipuDefaults(true);   // (F10)
        this.applySettings('*'); this.saveSettings();
      }
      this.benchResult = Object.assign({}, d, { n: sum.n, median: sum.median, p90: sum.p90, measured: sum.fps, before: b.was, when: Date.now() });
      if (this.ui && this.ui.benchDone) this.ui.benchDone(this.benchResult);
      return this.benchResult;
    }
    // 📊 Stufentest (sweep.js): every step measured in turn; false when one runs, the Automatik runs, or no world is up
    sweepStart() {
      if (this.sweep || this.bench || !VR.Sweep) return false;
      const sw = new VR.Sweep(this);
      if (!sw.start({ bare: !!(this.settings && this.settings.sunclock !== false) })) return false;   // (e-uhr: Very Low once more without the Schattenuhr — its price on this GPU)
      this.sweep = sw;
      return true;
    }
    // the quality governor made visible: the ⚙ line lists the steps it has taken (GPU ladder, then CPU ladder)
    aqWhat() {
      const aq = this.aq; if (!aq) return '';
      const out = [];
      const gL = this.settings ? this.aqGpuRungs(this.settings) : [];   // (F9: each rung carries its name; Ultra's ladder starts with its own)
      for (let i = 0; i < Math.min(Math.max(AQ_G.length, gL.length), aq.g | 0); i++) out.push(T((gL[i] && gL[i].lab) || AQ_G[i]));
      for (let i = 0; i < Math.min(AQ_C.length, aq.c | 0); i++) out.push(T(AQ_C[i]));
      return out.join(' · ');
    }
    aqChanged() {
      if (typeof document === 'undefined') return;
      const aq = this.aq, on = !!(aq && aq.stack && aq.stack.length) && this.state === 'play';
      let h = document.getElementById('aqhint');
      if (!h) { h = document.createElement('div'); h.id = 'aqhint'; h.setAttribute('role', 'status'); h.hidden = true; (document.getElementById('ui') || document.body).appendChild(h); }
      h.hidden = !on;
      if (on) { h.textContent = T('g.aq.hint'); h.title = T('g.aq.tip', { what: this.aqWhat() }); }
      // v0.55.96: the chip shows for five seconds when the governor takes or gives back a step, then fades (it stood over the
      // picture the whole time on a slow PC); the settings keep the full line
      const depth = on ? aq.stack.length : 0;
      if (depth !== this.aqShown) {
        this.aqShown = depth; h.classList.remove('quiet');
        clearTimeout(this.aqQuietT);
        if (on) this.aqQuietT = setTimeout(() => h.classList.add('quiet'), 5000);
      }
      if (this.ui && this.ui.screen === 'settings' && VR.SettingsPanel) VR.SettingsPanel.aqLine(this.ui);
    }
    // ---------------------------------------------------------------- R9 Smart Quality
    // The old "dynamic resolution" blurred the picture whenever the frame rate dropped — and near villages
    // that often did not even help, because the main thread (villagers, meshing) was the bottleneck, not
    // the GPU. This controller measures both sides (GPU time from the timer-query extension, main-thread
    // time from the loop) and climbs two ladders instead:
    //   GPU ladder: shadow map every other frame → god rays off → shorter furniture-detail radius →
    //               smaller shadow map → simple clouds → (only then) a small resolution step, sharpened →
    //               shorter far horizon → one chunk less
    //   CPU ladder: sim/mesh budgets → villagers drawn closer only → fewer mesh jobs per frame → chunks
    // Every step is probed: if it does not buy frame rate it is undone and the other ladder is tried.
    // Everything is undone again when the frame rate has been fine for a while. The user's settings never change.
    smartQuality(dt, S, w) {
      // its clocks run on real seconds since its last call: the simulation's dt is clamped at 0.1 s, so below 10 fps they
      // fell behind the wall clock, and with Bildwarp it is called on the whole frames only — the warps' time between was
      // left out and the whole frames read faster than they came (sq_slow.js). At 10 fps and faster, without warps, the
      // two are the same
      const since = this.sqDt !== undefined ? this.sqDt : this.frameDt; this.sqDt = 0;
      if (this.bench || this.sweep) return;   // the Automatik run (or the Stufentest) measures the scene as it is: the governor waits
      const r = this.renderer, hz = this.horizon;
      const aq = this.aqState();
      const rdt = since > dt ? Math.min(2, since) : dt;
      aq.clock = (aq.clock || 0) + rdt;
      if (!S.dynRes || !this.fps) {
        if (aq.stack.length) this.aqReset(aq, S, w);
        this.cpuBound = (this.jsMs > Math.max(9, dt * 1000 * 0.72) && dt > 1 / 55) || !!this.slowBase;
        this.folkDist = this.folkBase || 100;
        return;
      }
      // F9: the steps this GPU held last time (aqRestoreStart) go on again once the world runs
      if (aq.pending && this.world) { const s = aq.pending; aq.pending = ''; this.aqRestoreSteps(aq, S, this.world, s); }
      // (Bildwarp: whole frames at 38 a second are enough — the warps between them keep the look and the mouse at the screen's
      // rate — so Smart Quality keeps the picture's resolution and effects where it lowered them for 55 before)
      const target = VR.Warp && VR.Warp.sqTarget ? VR.Warp.sqTarget(S) : 55, budget = 1000 / target;
      const gpuMs = r.gpuMs, jsMs = this.jsMs;
      // who is the bottleneck? measured when the browser exposes GPU timing, estimated otherwise
      let gpuBound, cpuBound;
      if (gpuMs !== undefined) { gpuBound = gpuMs > budget * 0.85 && gpuMs >= jsMs * 0.9; cpuBound = jsMs > budget * 0.7 && jsMs > gpuMs * 0.8; }
      else { cpuBound = jsMs > Math.max(9, rdt * 1000 * 0.6) && rdt > 1 / 55; gpuBound = !cpuBound; }
      this.cpuBound = cpuBound || aq.c > 0 || !!this.slowBase;
      aq.gpuBound = gpuBound; aq.cpuBound = cpuBound;
      // a smoothed 2 s frame-rate window for decisions (the HUD fps is a 0.5 s window)
      aq.winT += rdt; aq.winN++;
      if (aq.winT >= 2) { aq.fpsWin = aq.winN / aq.winT; aq.winT = 0; aq.winN = 0; }
      const fps = aq.fpsWin || this.fps;
      aq.hold = Math.max(0, aq.hold - rdt);
      const now = aq.clock;
      // v0.56.3 · Vorausschauend (aqpredict.js): the frame's cost line read half a second ahead, the surprise of a jump, what
      // each rung bought on this machine. measured: the GPU's own timing (a frame time alone cannot tell a cap from a load)
      const AP = VR.AQPredict, measured = gpuMs !== undefined, pp = AP ? (aq.pp || (aq.pp = AP.make())) : null;
      const msNow = measured ? Math.max(gpuMs, jsMs) : rdt * 1000;
      if (pp) AP.push(pp, rdt, msNow);
      // probe result: did the last step help?
      if (aq.probe && aq.hold <= 0) {
        const pr = aq.probe; aq.probe = null;
        // (timed by the GPU: the probe judges the cost of the last 0.6 s against the cost before the step — the 2 s frame-rate
        //  window still held the slow frames from before it, so a step that helped was judged useless and taken back)
        const msAfter = pp && measured && pr.ms0 > 0 ? AP.trend(pp).mean : 0;
        const gain = msAfter > 0 ? pr.ms0 / msAfter : fps / Math.max(1, pr.fps0), fpsNow = msAfter > 0 ? 1000 / msAfter : fps;
        // (dearer than before the step: the scene got heavier meanwhile — a step never makes a frame dearer — so the probe
        //  says nothing: the step stays, nothing is learnt, and the next one may follow at once)
        const rose = msAfter > 0 && gain < 0.94;
        if (msAfter > 0 && !rose) AP.learn(pp, pr.kind, pr.i, pr.ms0, msAfter, pr.k);
        if (rose) aq.hold = 0;
        else if (gain < 1.06 && fpsNow < target - 4) {
          // no gain: undo it (all the rungs taken together), remember that this ladder does not help right now
          aq.bad[pr.kind] = now;
          for (let j = 0; j < (pr.k || 1); j++) this.aqPop(aq, S, w);
          aq.hold = 1.5;
        }
      }
      const gLadder = this.aqGpuRungs(S), cLadder = this.aqCpuRungs(S);
      // a frame-rate cap (vsync at 30 Hz, battery saver, a background tab) is not a bottleneck: both sides idle
      const capped = gpuMs !== undefined && fps > 0 && (gpuMs + jsMs) < (1000 / fps) * 0.55;
      const struggling = fps < target - 8 && !capped && now > 4, fine = fps > target + 3 || capped;
      // (a jump the line sees coming — a quarter over the budget half a second ahead, and a surprise, not noise — is met now,
      //  not after the 2 s window has fallen)
      const msAhead = pp ? AP.predict(pp) : 0;
      const early = !!pp && !struggling && !capped && now > 4 && aq.hold <= 0 && !aq.probe && msAhead > budget * 1.25 && AP.surprise(pp) > 3;
      if (early) aq.earlyN = (aq.earlyN || 0) + 1;
      if ((struggling || early) && aq.hold <= 0 && !aq.probe) {
        aq.good = 0;
        // preferred ladder: the measured bottleneck, unless that ladder just proved useless
        const gOk = aq.g < gLadder.length && !(aq.bad.g && now - aq.bad.g < 30);
        const cOk = aq.c < cLadder.length && !(aq.bad.c && now - aq.bad.c < 30);
        let kind = null;
        // v0.55.91: a GPU-bound frame never takes the CPU ladder — its first rungs slow the streaming, which buys a GPU-bound
        // machine no frame rate but left the land, the trees and the mountains coming in late (grey forms, late crowns)
        const measured = gpuMs !== undefined;
        if (gpuBound && gOk) kind = 'g'; else if (cpuBound && cOk) kind = 'c'; else if (gOk) kind = 'g'; else if (cOk && !(measured && gpuBound)) kind = 'c';
        if (kind) {
          const len = kind === 'g' ? gLadder.length : cLadder.length, i0 = kind === 'g' ? aq.g : aq.c;
          // (as many rungs as the predicted cost needs, by what each bought here — one, unless it is a big jump; measured only)
          const k = pp && measured ? AP.plan(pp, kind, i0, len, Math.max(msAhead, AP.trend(pp).mean), budget) : 1;
          for (let j = 0; j < k; j++) this.aqPush(aq, kind, S, w);
          aq.probe = { kind, fps0: fps, i: i0, k, ms0: pp ? AP.trend(pp).mean : 0 }; aq.hold = 2.5;
        }
      } else if (fine && aq.stack.length) {
        aq.good += rdt;
        // (a give-back that would not fit — this rung bought more than the headroom — waits: it would only be taken again)
        const topK = aq.stack[aq.stack.length - 1], topI = topK === 'g' ? aq.g - 1 : aq.c - 1;
        const safe = !(pp && measured && !capped) || AP.popSafe(pp, topK, topI, AP.trend(pp).mean, budget);
        if (!safe) aq.heldN = (aq.heldN || 0) + 1;
        if (aq.good > aq.backoff && aq.hold <= 0 && safe) {
          this.aqPop(aq, S, w); aq.good = 0; aq.hold = 3; aq.upT = now;
        }
      } else if (!fine) aq.good = 0;
      // F9: ten seconds of fine frames at this depth are remembered for this GPU (a struggling frame restarts the count)
      if (struggling) aq.steady = 0; else if (fine) aq.steady += rdt;
      aq.memT -= rdt;
      if (aq.steady >= 10 && aq.memT <= 0) { aq.memT = 2; this.aqRemember(aq, S); }
      // fell back within 8 s of a step up: wait longer next time (up to a minute)
      if (aq.upT && struggling && now - aq.upT < 8) { aq.backoff = Math.min(60, aq.backoff * 2); aq.upT = 0; }
      else if (aq.upT && now - aq.upT > 20) { aq.backoff = Math.max(6, aq.backoff * 0.7); aq.upT = 0; }
    }
    aqGpuRungs(S) {
      const R = SHADOW_RES[S.shadows] || 0, D = SHADOW_DIST[S.shadows] || 0;
      const floor = S.tsr ? 0.78 : 0.85;
      const list = [
        (o) => { o.shadowEvery = 2; },
        (o) => { o.rays = false; },
        (o) => { o.vxLod = Math.max(16, Math.round((S.vxLod || 48) * 0.6)); },
        (o) => { if (R) { o.shadows = Math.max(512, R / 2); o.shadowDist = Math.max(24, D * 0.7); } },
        (o) => { o.clouds = Math.min(S.clouds, 1); o.vxLod = Math.max(16, Math.round((S.vxLod || 48) * 0.4)); },
        (o) => { o.scale = Math.max(floor, S.scale - 0.1); o.sharpen = Math.max(S.sharpen ? 0.35 : 0, 0.45); },
        (o) => { o.scale = Math.max(floor - 0.08, S.scale - 0.2); o.sharpen = 0.55; },
      ];
      list.forEach((f, i) => { f.lab = AQ_G[i]; });
      // F9 · Ultra and Ultra · Leicht: the cheap rungs first — the far cache twice as patient, the shadows' tiles half as
      // often, the water's mirror lighter (Ultra: a quarter size; Ultra · Leicht: drawn every other frame), people drawn to
      // 72 blocks — then rays, detail, the shadow map, clouds, and only then the resolution. Only rungs that change
      // something with these settings (a rung that buys nothing fails its probe and blocks the ladder for 30 s).
      if (S.preset === 'ultra' || S.preset === 'ultraLite') {
        const lab = (f, n) => { f.lab = n; return f; }, cheap = [];
        if (S.farCache) cheap.push(lab((o) => { o.farSlow = 2; }, 'g.aq.ul.far'));
        if (R) cheap.push(lab((o) => { o.shadowEvery = 2; }, 'g.aq.ul.shadow'));
        if ((S.water | 0) >= 2) cheap.push(lab(S.reflLite ? (o) => { o.reflEvery = 2; } : (o) => { o.reflLite = true; }, 'g.aq.ul.refl'));
        if ((S.folk || 100) > 72) cheap.push(lab((o) => { o.folkDist = 72; }, 'g.aq.ul.folk'));
        return cheap.concat(list.slice(1));   // (the old first rung, the shadow cadence, is among them)
      }
      return list;
    }
    aqCpuRungs(S) {
      return [
        // F8: the streaming rate goes first (uploads per frame), the view distance never (no rd / hz rungs)
        (o) => { o.stream = 1; },
        (o) => { o.stream = 2; },
        (o) => { o.sim = 1; },
        (o) => { o.folkDist = 56; },
        (o) => { o.mesh = 3; o.folkDist = 44; },
      ];
    }
    aqPush(aq, kind, S, w) { if (kind === 'g') aq.g++; else aq.c++; aq.stack.push(kind); this.aqApply(aq, S, w); if (VR.AQ_TRACE) console.log('aq push', kind, aq.stack.join(''), 'fps', (aq.fpsWin || this.fps || 0).toFixed(0), 't', this.time.toFixed(1)); }
    aqPop(aq, S, w) { const k = aq.stack.pop(); if (!k) return; if (k === 'g') aq.g--; else aq.c--; this.aqApply(aq, S, w); if (VR.AQ_TRACE) console.log('aq pop', k, aq.stack.join(''), 'fps', (aq.fpsWin || this.fps || 0).toFixed(0), 't', this.time.toFixed(1)); }
    aqReset(aq, S, w) { aq.g = 0; aq.c = 0; aq.stack.length = 0; aq.probe = null; this.aqApply(aq, S, w); }
    // the governor's state, made on first use
    aqState() {
      return this.aq || (this.aq = { g: 0, c: 0, hold: 0, good: 0, stack: [], bad: {}, backoff: 6, hzBase: -1, winT: 0, winN: 0, probe: null, over: null, steady: 0, memT: 0, memS: null, memK: '', pending: '' });
    }
    // F9 · Gedächtnis pro Grafikkarte: the steps that held for ten seconds are remembered per GPU and preset, in this
    // browser only (localStorage 'r9si.aqmem', at most 24 entries). The next start takes them at once, so the first
    // minute does not stutter while the governor climbs down to what this machine can hold. An empty entry is removed.
    aqMemKey(name, preset) { return String(name || 'gpu').slice(0, 96) + '|' + (preset || 'custom'); }
    aqMemRead(key) {
      try { const m = JSON.parse(localStorage.getItem(AQ_MEM) || '{}') || {}; const e = m[key]; return e && typeof e.s === 'string' ? e.s.replace(/[^gc]/g, '').slice(0, 24) : ''; }
      catch (err) { return ''; }
    }
    aqMemWrite(key, s) {
      try {
        let m = {};
        try { m = JSON.parse(localStorage.getItem(AQ_MEM) || '{}'); } catch (err) { m = {}; }   // a damaged store is replaced
        if (!m || typeof m !== 'object' || Array.isArray(m)) m = {};
        if (s) m[key] = { s: String(s).slice(0, 24), t: Date.now() }; else delete m[key];
        const ks = Object.keys(m), age = (k) => (m[k] && m[k].t) || 0;
        if (ks.length > 24) { ks.sort((a, b) => age(a) - age(b)); for (const k of ks.slice(0, ks.length - 24)) delete m[k]; }
        localStorage.setItem(AQ_MEM, JSON.stringify(m));
      } catch (err) { /* the memory is optional: a full or blocked store changes nothing */ }
    }
    // at the start: this GPU's remembered steps wait for the first frame of play (smartQuality → aqRestoreSteps)
    aqRestoreStart() {
      const S = this.settings, aq = this.aqState();
      if (!S.dynRes) return;
      aq.memK = this.aqMemKey(VR.GL && VR.GL.rendererName, S.preset);
      aq.memS = this.aqMemRead(aq.memK);
      aq.pending = aq.memS;
    }
    aqRemember(aq, S) {
      const s = aq.stack.join(''), key = this.aqMemKey(VR.GL && VR.GL.rendererName, S.preset);
      if (s === aq.memS && key === aq.memK) return;
      aq.memS = s; aq.memK = key;
      this.aqMemWrite(key, s);
    }
    // the remembered steps go on again without a probe; the governor waits before it takes any of them back
    aqRestoreSteps(aq, S, w, s) {
      const gN = this.aqGpuRungs(S).length, cN = this.aqCpuRungs(S).length;
      for (const k of String(s || '')) {
        if (k === 'g' && aq.g < gN) this.aqPush(aq, 'g', S, w);
        else if (k === 'c' && aq.c < cN) this.aqPush(aq, 'c', S, w);
      }
      aq.backoff = Math.max(aq.backoff, 30); aq.hold = Math.max(aq.hold, 3); aq.good = 0; aq.upT = 0;
    }
    aqApply(aq, S, w) {
      const o = {}, gL = this.aqGpuRungs(S), cL = this.aqCpuRungs(S);
      for (let i = 0; i < aq.g; i++) gL[i](o);
      for (let i = 0; i < aq.c; i++) cL[i](o);
      // renderer overrides
      const ro = {};
      for (const k of ['shadowEvery', 'rays', 'vxLod', 'shadows', 'shadowDist', 'clouds', 'scale', 'sharpen']) if (o[k] !== undefined) ro[k] = o[k];
      for (const k of ['farSlow', 'reflLite', 'reflEvery']) if (o[k] !== undefined) ro[k] = o[k];   // (F9's cheap rungs)
      this.renderer.setOverride(Object.keys(ro).length ? ro : null);
      // world / sim overrides
      const rdBase = S.renderDist;
      const rd = Math.max(5, rdBase - (o.rd || 0));
      if (w && w.renderDist !== rd) w.renderDist = rd;
      if (w) w.meshBudget = o.mesh || 6;
      if (w) w.streamRung = o.stream || 0;   // F8: the upload rate (world.uploadBudget)
      this.folkDist = Math.min(this.folkBase || 100, o.folkDist || 100);
      this.simSlow = !!o.sim || !!this.slowBase;
      const hz = this.horizon;
      if (hz) {
        if (o.hz) { if (aq.hzBase < 0) { aq.hzBase = hz.level; if (hz.level > 1) hz.setLevel(hz.level - 1); } }
        else if (aq.hzBase >= 0) { hz.setLevel(aq.hzBase); aq.hzBase = -1; }
      }
      aq.over = o;
      this.aqChanged();
    }
    farFor(w, extra) { const hf = this.horizon ? this.horizon.farPlane() : 0; return Math.max(w.renderDist * 16 + (extra || 200), hf); }
    envFor(pos, dt, extra) {
      const w = this.world;
      const b = w ? VR.BIOMES[w.biomeAt(Math.floor(pos[0]), Math.floor(pos[2]))] : null;
      const eye = w ? w.getLight(Math.floor(pos[0]), Math.floor(pos[1]), Math.floor(pos[2])) : 0xf000;
      const hz = this.horizon && this.horizon.enabled() ? this.horizon.radius : 0;
      return this.env.update(dt, Object.assign({ pos, dim: this.dim || 'overworld', biome: b, eyeSky: (eye >>> 12) / 15, renderDist: w ? w.renderDist : 8, horizon: hz, lowK: this.ambience ? this.ambience.lowK : 0, wetOn: !!this.settings.wetGround, freezeTime: this.zenFreezeTime, freezeWeather: this.zenFreezeWeather, drama: !!this.settings.wxDrama, motion: !!this.settings.motion }, extra || {}));   // (t-motion: drama, motion) (u-ascent: pos — the local time, the climb's sky)
    }
    titleFrame(dt) {
      const c = this.titleCam, w = this.world;
      if (!w) return;
      c.yaw += dt * 0.035;
      if (this.titleBase) {
        const r = 6;
        c.x = this.titleBase[0] + Math.sin(this.time * 0.02) * r; c.z = this.titleBase[2] + Math.cos(this.time * 0.02) * r;
      }
      this.time += dt;
      this.env.ticks += dt * 12; // slow time-lapse for the panorama
      w.update(c.x, c.y, c.z, performance.now());
      const E = this.envFor([c.x, c.y, c.z], dt, { freezeTime: true });
      this.particles.update(dt, [c.x, c.y, c.z]);
      if (this.traffic && this.pool) this.traffic.update(dt);
      if (this.trails) this.trails.update(dt);
      const tr = this.traffic;
      if (this.horizon) this.horizon.update(c);
      this.renderer.render({ cam: Object.assign({ far: this.farFor(w) }, c), world: w, env: E, horizon: this.horizon, particles: this.particles, drawOpaque: tr ? (r, E2) => tr.draw(r, E2, 'opaque') : null, drawTranslucent: tr ? (r, E2) => { tr.draw(r, E2, 'trans'); if (this.trails) this.trails.draw(r, E2); } : null });
    }
    loadingFrame(dt) {
      const p = this.player, w = this.world;
      if (VR.Folk && VR.Folk.warm && !VR.Folk.warmed()) VR.Folk.warm(3);   // (e-engine: the villagers' path tables while the world loads)
      w.update(p.pos[0], p.pos[1], p.pos[2], performance.now());
      // t-first: the phases of the needed sections (first.js: generated → meshed → uploaded → the far land, a sentence
      // each and the counts under the bar; it ends when they are up — never longer than the world needs); else as before
      const LS = VR.First ? VR.First.loadStep(this) : null;
      let near = 1, frac = 1;
      if (LS) this.ui.loading(LS.text, LS.frac, LS.counts);
      else {
      // progress: columns within radius 3 loaded + meshed near player
      const pcx = Math.floor(p.pos[0]) >> 4, pcz = Math.floor(p.pos[2]) >> 4;
      let need = 0, have = 0;
      const R0 = 2;
      for (let dz = -R0; dz <= R0; dz++) for (let dx = -R0; dx <= R0; dx++) {
        need += 2;
        const c = w.col(pcx + dx, pcz + dz);
        if (c) { have++; let meshed = true; for (const s of c.sec) if (s.dirty || s.pending) { meshed = false; break; } if (meshed) have++; }
      }
      // … and the coarse far-horizon ring (the whole radius in big tiles) so the world is complete to the horizon on the first frame
      const hz = this.horizon && this.horizon.enabled() ? this.horizon : null;
      const coarse = hz ? (hz.stats.coarse === undefined ? 0 : hz.stats.coarse) : 1;
      near = have / need; frac = near * 0.8 + coarse * 0.2;
      if (near >= 1 && !this.nearReadyAt) this.nearReadyAt = performance.now();
      this.ui.loading(T(near < 0.5 ? 'g.load.terrain' : near < 1 ? 'g.load.meshes' : 'g.load.horizon'), 0.05 + frac * 0.95);
      }
      // t-first: behind the loading screen only the sky (the half-built world showed its holes through it — first.mjs run 1),
      // from the camera the arrival's veil opens on, the time held for it (first.js loadCam); the far tiles are still asked for
      const E = this.envFor(p.eyePos(), dt, LS && this.arrivalPending ? { freezeTime: true } : null);
      const lcam = LS ? Object.assign(VR.First.loadCam(this), { far: this.farFor(w) }) : { x: p.pos[0], y: p.pos[1] + p.eye, z: p.pos[2], yaw: p.yaw, pitch: p.pitch, fov: this.settings.fov * Math.PI / 180, far: this.farFor(w) };
      if (this.horizon) this.horizon.update(lcam);
      this.loadCam = lcam;   // (e-engine: loadPump asks for the far tiles from it)
      // e-engine: behind the loading screen the sky alone stands still (the clock held; an arrival's white is a page layer
      // over it): drawn ~7 times a second, not every frame, and never more than a quarter of the time when one drawing
      // costs more (a weak GPU, a software renderer: seconds a sky) — the GPU and the CPU are left to the streaming
      const tnow = performance.now();
      if (!LS || !this.loadDrawAt || tnow - this.loadDrawAt >= (this.loadDrawGap || 140) || tnow < this.loadDrawAt) {
        this.loadDrawAt = tnow; this.loadDrawCost = tnow;
        this.renderer.render({ cam: lcam, world: LS ? null : w, env: E, horizon: LS ? null : this.horizon });
      } else if (this.loadDrawCost) {
        // (the first frame after a drawing comes when the GPU has finished it: its cost)
        this.loadDrawGap = Math.min(20000, Math.max(140, (tnow - this.loadDrawCost) * 3)); this.loadDrawCost = 0;
      }
      // the coarse horizon is worth a few seconds of waiting, not more (slow machines fill it in while playing); an arrival's
      // white rises over the loading screen before the world opens under it (first.js holdLoading)
      const early = !!(VR.NewLife && VR.NewLife.loading(this));   // u-home: a trip arrives as soon as the 5 × 5 round the arrival are in (the far ring fills in while you play)
      if (early || (LS ? LS.done && !VR.First.holdLoading(this, true, dt) : (frac >= 1 || (near >= 1 && performance.now() - this.nearReadyAt > 6000) || performance.now() - this.loadStart > 25000))) {   // u-home: early ||
        this.nearReadyAt = 0;
        // settle the player on the ground if spawn height was approximate
        if (!this.meta.player && !this.meta.guest) { let y = Math.floor(p.pos[1]); while (y < 250 && VR.PHYS.overlaps((x, yy, z) => w.getBlock(x, yy, z), p.pos[0] - 0.3, y, p.pos[2] - 0.3, p.pos[0] + 0.3, y + 1.8, p.pos[2] + 0.3)) y++; p.pos[1] = y; p.spawn = p.pos.slice(); }
        if (!this.meta.guest && !Array.isArray(this.meta.worldSpawn)) this.meta.worldSpawn = (this.meta.player && Array.isArray(this.meta.player.spawn) && !this.meta.player.spawnBed ? this.meta.player.spawn : p.spawn).slice(0, 3);
        this.state = 'play';
        if (this.mp && !this.meta.guest) this.mp.startHosting();
        this.ui.show(null);
        if (VR.First) VR.First.arrive(this);   // (t-first: a vista start's arrival — the white veil, the sun's flare, the wow moment)
        this.input.captured = true;
        this.ui.updateHUD(true);
        if (this.meta.guest) this.ui.chatLine(T('g.chat.joined', { name: this.mp && this.mp.hostName ? this.mp.hostName : T('g.mp.friend') }), '#9affd8');
        else if (!(VR.Travel && VR.Travel.busy(this))) this.ui.chatLine(T('g.chat.welcome', { name: this.meta.name }), '#9ad8ff');   // u-dims: a trip's arrival says where you are instead (travel.js)
        if (this.player.mode === 'zen' && !this.instantStart) this.ui.chatLine(T('g.chat.zen'), '#b8ffcf');   // (Sofort spielen: the first world says no more than its welcome line)
        this.autosaveAt = performance.now() + 60000;
        this.startPrewarm();
      }
    }
    // e-engine: the loading screen's streaming between the frames — a worker's answer (WorkerPool.onAnswer) asks for the
    // next columns, meshes and far tiles at once (World.update off), so a slow frame (a weak GPU drawing the sky, a software
    // renderer) no longer paces the start: before, the column requests were topped up every other frame only
    loadPump() {
      if (this.state !== 'loading' || this.pumpT || !this.world) return;
      this.pumpT = setTimeout(() => {
        this.pumpT = 0;
        const w = this.world, p = this.player, now = performance.now();
        if (this.state !== 'loading' || !w || !p || now - (this.pumpAt || 0) < 4 || now - (w.lastUpd || 0) < 4) return;
        this.pumpAt = now;
        w.update(p.pos[0], p.pos[1], p.pos[2], now, true);
        if (this.horizon && this.loadCam) this.horizon.update(this.loadCam);
      }, 0);
    }
    // the lazy models (the Modern Living pack and the other generated blocks) are built in idle time, never in the first
    // 10 s of play (VM.prewarm: one per idle slice, largest first); hidden tabs stop it, and it resumes when shown again
    startPrewarm() {
      if (!VR.VM || !VR.VM.prewarm) return;
      if (this.prewarm) this.prewarm.stop();
      this.prewarm = VR.VM.prewarm({ notBefore: performance.now() + 10000 });
      this.prewarm.start();
      // (iconperf) the Modern Living pictures are made the same way (VR.iconWarm): the tab then opens without a build
      if (this.iconWarm) this.iconWarm.stop();
      if (VR.iconWarm && this.icons) this.iconWarm = VR.iconWarm(this.icons, this.creativeItems('vmodern'), { notBefore: performance.now() + 10000 });
      if (!this.prewarmVisible) { this.prewarmVisible = true; document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (this.prewarm) this.prewarm.start(); if (this.iconWarm) this.iconWarm.start(); } }); }
    }
    playFrame(dt) {
      const g = this, p = this.player, w = this.world, input = this.input;
      this.time += dt;
      if (VR.LiveLoop) VR.LiveLoop.tick(this);   // a look changed: the sections that show it are meshed again, a few a frame
      this.handleKeys();
      if (VR.Intent) VR.Intent.pre(this, dt);   // e-ctx: a trip by intent — any movement key takes over; the walk's stick (intent.js)
      const gad = this.gadgets, driving = gad && gad.controlling;
      if (this.entities && !this.ui.blocking && !driving) this.entities.playerAttack();
      if (driving) gad.drive(dt, input, this.ui.blocking);
      else if (this.director && this.director.active) { /* the director moves the player */ }
      else if (VR.StoryPlay && VR.StoryPlay.holds(this)) { /* a-story: a scene of the story holds the view: the player stands (story.js) */ }
      else if (this.wow && this.wow.active) { /* a wow moment holds the view: the player stands (t-vista) */ }
      else if (this.arrival && this.arrival.holds()) { /* t-first: the arrival's veil holds the view (first.js) */ }
      else if (VR.Portal && VR.Portal.holds(this)) { /* e-portal: the journey's film and reveal hold the player (portal.js) */ }
      else if (this.photoCam && this.photoCam.on) this.photoCam.update(dt, input);   // (t-first: 📷 the free camera glides, the player stands — photomode.js)
      else if (!this.ui.blocking || this.ui.screen === null) {
        // ✨ arrived in front of something new: the flight starts a moment later (the Studio's blocks are built by then)
        if (this.revealPending && !p.hold && !this.studioOpen && !this.ui.screen && (this.revealWait = (this.revealWait || 0) + dt) > 0.4) { this.revealWait = 0; this.reveal(); }
        else { if (gad) gad.preUpdate(dt, input, p); p.update(dt, input); }
      }
      if (VR.Intent) VR.Intent.post(this, dt);   // e-ctx: the input as the player gave it
      if (this.sim) this.sim.update(dt, !!(this.mp && this.mp.isClient));   // a guest: only the sliding doors (the host runs the world)
      if (this.companions) this.companions.update(dt);
      if (this.entities) this.entities.update(dt);
      if (this.villages) this.villages.update(dt);
      if (VR.Crowd && VR.Crowd.update) VR.Crowd.update(dt);   // the heroes and the crowd's budget (src/shared/folkcrowd.js)
      if (this.hall) this.hall.update(dt);
      if (gad) gad.tick(dt);
      if (this.mirror) this.mirror.update(dt);
      if (this.starships) this.starships.update(dt);
      if (this.traffic) this.traffic.update(dt);
      if (this.padLife) this.padLife.update(dt); if (this.lifeDirector) this.lifeDirector.update(dt);   // (t-life)
      if (this.wild) this.wild.update(dt);   // (t-wild: the animal world; Very Low: returns at once)
      if (this.funke) this.funke.update(dt);   // e-funke: the companion drone (funke.js)
      if (this.director) this.director.update(dt);
      if (this.wow) this.wow.update(dt);   // (t-vista: four times a second a look at the vistas loaded)
      if (this.arrival) this.arrival.update(dt);   // (t-first: the veil, then the wow moment, then the HUD fades in)
      if (this.trams) this.trams.update(dt);
      if (this.autos) this.autos.update(dt);
      if (VR.Travel) VR.Travel.update(this, dt);   // u-dims: a gate's two seconds, a trip's arrival, the ship that came along
      if (VR.Intent) VR.Intent.tick(this, dt);   // e-ctx: the targets, the aim, a trip's phases and its called ship (intent.js)
      if (this.tickFurnaces) this.tickFurnaces(dt);
      const vd = w.viewDir || (w.viewDir = [0, 0]); vd[0] = -Math.sin(p.yaw); vd[1] = -Math.cos(p.yaw);   // the way the player looks (flat): uploads in the view first (F10: no new array a frame)
      { const r0 = this.renderer, asp = r0 && r0.H ? r0.W / r0.H : 16 / 9; w.viewCos = Math.cos(Math.atan(Math.tan((this.settings.fov || 75) * Math.PI / 360) * asp)); }   // (F10: the horizontal half field of view)
      // F9 · Weltgenerierung im Takt (Ultra · Leicht or the switch): the world streams within the frame's headroom
      w.streamTakt = !!this.settings.streamTakt && !!VR.UL;
      w.streamPlan = this.settings.streamPlan !== false && !!VR.StreamPlan;   // p-stream: the streaming plan in fast flight (stream.js VR.StreamPlan)
      if (w.streamTakt) w.streamMs = VR.UL.Stream.budget(this.renderer.gpuMs, this.jsMs);
      w.frameDt = dt;   // (e-perf2: the seam light's share of the frame — World.seamBudget)
      w.update(p.pos[0], p.pos[1], p.pos[2], performance.now());
      const eye = p.eyePos();
      const headState = w.getBlock(Math.floor(eye[0]), Math.floor(eye[1]), Math.floor(eye[2]));
      const underwater = !!(R.T.flags[headState] & F.WATER) || p.aetherAt(headState);
      // F7: crossing the surface sends a splash and a short ripple across the picture (the composite pass)
      if (!!underwater !== !!this.wasUnder && this.particles) this.particles.splash(eye[0], eye[1], eye[2], [0.72, 0.86, 1]);
      if (!!underwater !== !!this.wasUnder) this.crossT = 0.9;
      this.wasUnder = !!underwater;
      this.crossT = Math.max(0, (this.crossT || 0) - dt);
      let waterColor = null;
      if (underwater) { const c = w.col(Math.floor(eye[0]) >> 4, Math.floor(eye[2]) >> 4); if (c) { const v = c.water[((Math.floor(eye[2]) & 15) << 4) | (Math.floor(eye[0]) & 15)]; waterColor = [((v >> 11) & 31) / 31 * 0.5, ((v >> 5) & 63) / 63 * 0.6, (v & 31) / 31 * 0.7]; } }
      const inLava = !!(R.T.flags[headState] & F.LAVA);
      const E = this.envFor(eye, dt, { underwater: underwater || inLava, waterColor: inLava ? [0.9, 0.3, 0.05] : waterColor, freezeTime: this.zenFreezeTime && p.mode !== 'survival', freezeWeather: this.zenFreezeWeather && p.mode !== 'survival' });
      this.skyBright = Math.max(0.12, Math.min(1, E.ambSky[1] * 1.6));
      if (VR.BodyLife) VR.BodyLife.update(this, dt, eye, E);   // u-moons1: the moons' life — geysers, dust in vacuum arcs, impacts, the suit's sound, the codex finds (bodylife.js; returns at once elsewhere)
      if (VR.Liberate && VR.Liberate.frame) VR.Liberate.frame(this, dt, eye, E);   // a-foes2: the land's tint round a disturbed outpost and its heal, the moment's camera (liberate.js)
      if (VR.Dusk && VR.Dusk.frame) VR.Dusk.frame(this, dt, eye, E);   // v-dusk: the Flausellichter (dusk.js; Very Low: returns at its first test)
      if (VR.Fairy && VR.Fairy.frame) VR.Fairy.frame(this, dt, eye, E);   // a-fairy: the enchanted places, their folk and adventures (fairy.js)
      if (VR.StoryPlay) VR.StoryPlay.frame(this, dt);   // a-story: the story's offer and scene, the Regie (story.js, regie.js)
      if (this.wonders) this.wonders.update(dt, E);   // ✨ sites, the rise, discovery, the Wunderkompass
      if (this.airLife) { const pl = this.player, vy = pl.viewYaw !== undefined ? pl.viewYaw : pl.yaw, rr = this.renderer, asp = rr && rr.W > 0 && rr.H > 0 ? rr.W / rr.H : 16 / 9, fv = (this.settings.fov || 70) * Math.PI / 180; this.airLife.update(dt, { w, eye, E, underwater: underwater || inLava, particles: this.particles, fwd: [-Math.sin(vy), 0, -Math.cos(vy)], half: Math.atan(Math.tan(fv / 2) * asp) }); }
      if (this.riverLife) this.riverLife.update(dt, { eye, underwater: underwater || inLava, particles: this.particles });   // v0.66: the spray at a river's steps   // the living air is spawned before the particles move (F3)
      if (this.motionAir) this.motionAir.update(dt, { w, eye, E, underwater: underwater || inLava, particles: this.particles, drama: !!this.settings.wxDrama });   // (t-motion)
      if (this.particles.setWind) this.particles.setWind(E, dt);   // (t-motion: smoke and mist take up the world's wind)
      // t-motion · Wetter-Drama: the morning's fog banks in the valleys round the eye (where the clouds are sprites), every 3 s
      if ((this.valleyT = (this.valleyT || 0) - dt) <= 0) {
        this.valleyT = 3;
        const r = this.renderer, C = VR.Clouds, on = !!this.settings.wxDrama && r && r.q && r.q.clouds >= 2 && this.dim === 'overworld' && C && C.valleyFog;
        const list = on ? C.valleyFog({ x: eye[0], z: eye[2] }, (x, z) => (w.isLoaded(x, z) ? w.topAt(x, z) : -1), this.env.timeOfDay, this.env.wx.kind === 'nebel' ? 1 : 0, VR.C.SEA) : [];
        if (r && (list.length || (r.valleyFog && r.valleyFog.length))) { r.valleyFog = list; r.valleyFogV = (r.valleyFogV | 0) + 1; }
        // f-golden (R53-11): the isles' banks only over the void — the loaded land under them (clouds.js fogBanks' ground:
        // the highest solid block at or under y, −1 not loaded); the sprites rebuilt when the set kept changes
        if (r && r.q && r.q.clouds >= 2 && this.dim === 'overworld' && C && C.fogBanks) {
          const gr = r.bankGround || (r.bankGround = (x, z, y) => {
            x = Math.floor(x); z = Math.floor(z);
            if (!w.isLoaded(x, z)) return -1;
            const t = w.topAt(x, z);
            if (t <= y) return t;
            for (let yy = Math.floor(y); yy > y - 30; yy--) if (w.getBlock(x, yy, z)) return yy;   // (under an island: the floor below the bank)
            return Math.floor(y) - 30;
          });
          let sig = 0; for (const b of C.fogBanks({ x: eye[0], z: eye[2] }, gr)) sig += b[0] * 7 + b[2];
          if (sig !== r.bankSig) { r.bankSig = sig; r.valleyFogV = (r.valleyFogV | 0) + 1; }
        }
      }
      this.particles.update(dt, eye);
      if (this.renderer && this.renderer.q && this.renderer.q.lampGlow) this.particles.lampGlows(dt, eye, E.night || 0);
      this.waterFx(dt, p, eye, underwater, inLava, E);
      if (VR.Wet && VR.Wet.drips) VR.Wet.drips(this, dt);   // t-material: drops from the eaves while the roofs are wet (wet.js)
      if (this.trails) this.trails.update(dt);
      if (this.vents) this.vents.update(dt, eye);
      // camera
      // (F3 · Da-Sein, presence.js: the head bob, the landing dip, the optional turn inertia, the view nudge of a block set
      // or taken, the sprint FOV — every curve is bounded and eased; the raycast and the crosshair keep the true look)
      const S = this.settings, PR = VR.Presence;
      const bob = S.viewBob && !p.flying && !(VR.A11y && VR.A11y.less(S)) ? p.bobAmt : 0;   // (e-access: Weniger Bewegung, no bob)
      const swim = this.swimBob(p, underwater, E);
      const bb = PR.bobAt(p.bob * 2, bob), dip = PR.dipAt(p.dipT, p.dipAmp);
      p.viewYaw = PR.turnFollow(p.viewYaw, p.yaw, dt, !!S.turnInertia);
      let cam = { x: eye[0] + Math.cos(p.viewYaw) * bb.x, y: eye[1] + bb.y - dip + (p.stepSmooth || 0) + swim, z: eye[2] - Math.sin(p.viewYaw) * bb.x, yaw: p.viewYaw, pitch: p.pitch + PR.nudgeAt(p.nudgeT, p.nudgeAmp), roll: PR.rollAt(p.bob * 2, bob), fov: PR.fovDeg(S.fov, p.fovKick) * Math.PI / 180 * (this.zoom ? 0.3 : 1), far: this.farFor(w, 220) };
      if (this.vehicleCam) { const vc = this.vehicleCam(cam); if (vc) cam = vc; }
      if (VR.Intent) { const ic = VR.Intent.cam(this, cam); if (ic) cam = ic; }   // e-ctx: the travel camera on foot (directorcam.js)
      if (this.director && this.director.active) { const dc = this.director.cam(cam); if (dc) cam = dc; }
      if (this.wow && this.wow.active) { const wc = this.wow.cam(cam); if (wc) cam = wc; }   // (t-vista: the swing to the vista's picture and back)
      if (VR.MoveIn && VR.MoveIn.cam) { const mc = VR.MoveIn.cam(this, cam); if (mc) cam = mc; }   // f-polish5: the arrival's short gentle framing (movein.js; ⚙ moveinCam)
      if (VR.TaleEnd && VR.TaleEnd.cur) { const te = VR.TaleEnd.cam(this, cam); if (te) cam = te; }   // f-quiet2: a tale's ending, staged (tale_end.js)
      if (VR.Liberate && VR.Liberate.mcam) { const lc = VR.Liberate.cam(this, cam); if (lc) cam = lc; }
      if (VR.Ferries && VR.Ferries.camOn) { const fc = VR.Ferries.cam(this, cam); if (fc) cam = fc; }   // a-life: the ferry ride's chase view (ferries.js)   // a-foes2: the freeing's swing over the land and back (any key: back now)
      if (VR.WunderGame && VR.WunderGame.camOn) { const wc = VR.WunderGame.cam(this, cam); if (wc) cam = wc; }   // r-wunder: the ride on the whale's back (wunder_game.js)
      if (VR.StoryPlay && VR.StoryPlay.holds(this)) { const sc = VR.StoryPlay.cam(this, cam); if (sc) cam = sc; }   // a-story: the scene's shots (story.js)
      if (this.photoCam && this.photoCam.on) { const pc = this.photoCam.cam(cam); if (pc) cam = pc; }   // (t-first: 📷 the free camera)
      if (VR.Natives && VR.Natives.cam) { const nc = VR.Natives.cam(this, cam, dt); if (nc) cam = nc; }   // u-worlds4: the portrait — talking to a native (or 📷 near one) the view frames the head (natives.js)
      if (this.funke && this.funke.shot) { const fc = this.funke.cam(cam); if (fc) cam = fc; }
      if (VR.Portal) { const pc = VR.Portal.cam(this, cam); if (pc) cam = pc; }   // e-portal: the journey's reveal, fast flight's wider view (portal.js)   // e-funke: the photo from Funke's spot
      if (!cam.fixed && (this.camMode === 1 || this.camMode === 2)) {
        const d = this.camMode === 1 ? 4 : -4, dir = p.lookDir();
        const ray = VR.PHYS.raycast((x, y, z) => w.getBlock(x, y, z), eye[0], eye[1], eye[2], -dir[0] * Math.sign(d), -dir[1] * Math.sign(d), -dir[2] * Math.sign(d), Math.abs(d));
        const dist = ray ? Math.max(0.5, ray.dist - 0.3) : Math.abs(d);
        cam.x = eye[0] - dir[0] * dist * Math.sign(d); cam.y = eye[1] - dir[1] * dist * Math.sign(d); cam.z = eye[2] - dir[2] * dist * Math.sign(d);
        if (this.camMode === 2) { cam.yaw += Math.PI; cam.pitch = -cam.pitch; }
      }
      if (this.hf && VR.HitFeel) VR.HitFeel.cam(this, cam, dt);   // f-hud: the hit's jolt (the switch Bildschirmwackeln, off by default)
      this.cam = cam;
      if (VR.EventLog) VR.EventLog.frame(this, dt);   // e-log: the event log's clock, input and 1-Hz sample (eventlog.js)
      if (VR.Ctx) VR.Ctx.tick(this, dt); if (VR.Zauber) VR.Zauber.frame(this, dt); if (VR.Intent) VR.Intent.ui(this); if (VR.HudFade) VR.HudFade.tick(this, dt);   // e-ctx: the Aktion key and its prompt, the aimed target's marker, the fading HUD
      // selection / crack
      const t = p.target;
      const outline = t && !this.hideHud ? { x: t.x, y: t.y, z: t.z, boxes: t.boxes || VR.PHYS.selection(t.state) } : null;
      const crack = p.breaking && t ? { x: t.x, y: t.y, z: t.z, boxes: t.boxes || VR.PHYS.selection(t.state), layer: R.texIndex['destroy#' + Math.min(9, Math.floor(p.breaking.p * 10))] } : null;
      // precipitation (heights around camera)
      let precip = null, rainMap = null;
      // (t-polish2: the rain's height map also while the ground is wet — the PBR terrain reads it so a floor under a glass
      // roof stays dry: wet.js faceOpen, renderer.bindRainMap; never on Very Low, which has no wet ground)
      const rq = this.renderer && this.renderer.q, wetMap = (E.wet > 0.001 || E.puddle > 0.001) && !!rq && (rq.pbr | 0) >= 1 && !rq.lite;
      if ((E.rain > 0.01 || E.snow > 0.01 || wetMap) && (this.dim === 'overworld' || this.dim === 'drift')) {
        // height field for rain occlusion: refreshed when the camera moved a few blocks or every ~20 frames
        if (!this.hmap) { this.hmap = new Uint8Array(128 * 128); this.hmapAt = null; }
        const hx = Math.floor(cam.x) - 64, hz = Math.floor(cam.z) - 64;
        if (!this.hmapAt || Math.abs(this.hmapAt[0] - hx) > 6 || Math.abs(this.hmapAt[1] - hz) > 6 || this.frame % 20 === 0) {
          if (VR.Wet && VR.Wet.fillMap) VR.Wet.fillMap(w, hx, hz, this.hmap);   // (t-polish2: a chunk column at a time, the tops clamped to 255)
          else for (let z = 0; z < 128; z++) for (let x = 0; x < 128; x++) this.hmap[z * 128 + x] = w.topAt(hx + x, hz + z);
          this.hmapAt = [hx, hz]; this.hmapVer = (this.hmapVer | 0) + 1;
        }
        if (wetMap) rainMap = { heights: this.hmap, hx: this.hmapAt[0], hz: this.hmapAt[1], ver: this.hmapVer | 0 };
      }
      if ((E.rain > 0.01 || E.snow > 0.01) && (this.dim === 'overworld' || this.dim === 'drift')) {
        const dirty = this.hmapVer !== this.hmapSent; this.hmapSent = this.hmapVer;
        const b = VR.BIOMES[w.biomeAt(Math.floor(cam.x), Math.floor(cam.z))];
        // snow where the weather says snow, and where it is cold enough for rain to fall as snow
        const coldHere = b && (b.precip === 'snow' || (b.temp - Math.max(0, cam.y - 90) * 0.0025) < 0.15);
        const dry = b && b.precip === 'none';
        const snow = E.snow > E.rain || (coldHere && E.rain > 0.01);
        // the particle budget follows the Particles setting: Very Low draws about a third of the drops
        precip = { amount: dry ? 0 : Math.max(E.rain, E.snow), snow, budget: [0.3, 0.6, 1][S.particles | 0] || 1, heights: this.hmap, hx: this.hmapAt[0], hz: this.hmapAt[1], hox: this.hmapAt[0], hoz: this.hmapAt[1], dirty };
      }
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);
      // R9 Smart Quality: keeps the picture sharp when the frame rate drops
      if (!this.renderer.lastWasWarp) this.smartQuality(dt, S, w);   // (Bildwarp: Smart Quality measures the whole frames only)
      if (this.horizon) this.horizon.update(cam);
      this.renderer.render({
        warpOk: true,   // (Bildwarp, warp.js: the play view may be a warp frame)
        cam, world: w, env: E, horizon: this.horizon, underwater: underwater || inLava, crossing: (this.crossT || 0) / 0.9, particles: this.particles, motes: VR.Dusk && VR.Dusk.out && VR.Dusk.out.count ? VR.Dusk.out : null, outline, crack, precip, rainMap,
        damage: this.damageFlash * 0.8 + (p.mode === 'survival' && p.health <= 4 ? 0.25 + Math.sin(this.time * 4) * 0.1 : 0),
        photo: this.photo,
        outlines: gad && !this.hideHud ? gad.outlines() : null,
        guide: this.mirror ? this.mirror.guide() : null,   // 🪞 the mirror's axis (renderer.drawGuide)
        funke: this.funke || null,   // e-funke: the drone, its light line and the scan (renderer: after the models, after the translucent)
        drawOpaque: (r, E2) => { if (this.entities) this.entities.draw(r, E2, cam); if (this.villages) this.villages.draw(r, E2, cam); if (this.hall) this.hall.draw(r, E2, cam); if (VR.Crowd && VR.Crowd.draw) VR.Crowd.draw(r, E2, cam); if (this.mp) this.mp.draw(r, E2, cam); if (this.gadgets) this.gadgets.drawShip(r, E2, 'opaque'); if (this.gadgets && this.gadgets.blue && this.gadgets.blue.drawSites) this.gadgets.blue.drawSites(r, E2, cam); if (this.starships) this.starships.draw(r, E2, 'opaque'); if (this.traffic) this.traffic.draw(r, E2, 'opaque'); if (this.padLife) this.padLife.draw(r, E2, 'opaque', cam); if (this.lifeDirector) this.lifeDirector.draw(r, E2, 'opaque', cam); if (this.wild) this.wild.draw(r, E2, 'opaque', cam); if (VR.Fairy && VR.Fairy.draw) VR.Fairy.draw(this, r, E2, cam); /* a-fairy */ },
        drawTranslucent: (r, E2) => { if (this.entities && this.entities.drawTranslucent) this.entities.drawTranslucent(r, E2, cam); if (this.gadgets) this.gadgets.drawShip(r, E2, 'trans'); if (this.starships) this.starships.draw(r, E2, 'trans'); if (this.traffic) this.traffic.draw(r, E2, 'trans'); if (this.padLife) this.padLife.draw(r, E2, 'trans', cam); if (this.lifeDirector) this.lifeDirector.draw(r, E2, 'trans', cam); if (this.hall) this.hall.drawTrans(r, E2); if (this.trails) this.trails.draw(r, E2); if (this.wild) this.wild.draw(r, E2, 'trans', cam); },
        drawHand: this.camMode === 0 && !this.hideHud && this.entities && this.entities.drawHand ? (r, E2) => this.entities.drawHand(r, E2, cam) : null,
      });
      if (this.cockpit) this.cockpit.updateHud(dt);
      // audio
      // ambience (ambience.js): the wind, the rain and thunder, the birds, crickets and water of this place
      if (this.ambience) this.ambience.update(dt, { w, eye, E, biome: VR.BIOMES[w.biomeAt(Math.floor(eye[0]), Math.floor(eye[2]))], speed: (p.flying ? Math.hypot(p.vel[0], p.vel[2]) : 0) + (this.flightWind || 0) * 40, underwater: underwater || inLava, space: !!(this.flight && this.flight.regime === 'space') });   // (e-music2: above the air, the cabin's hum)
      this.audio.listen(eye, p.yaw, w, underwater || inLava);   // the ear: where it is and which way it faces (F4 · Klang)
      const skyAtEye = (w.getLight(Math.floor(eye[0]), Math.floor(eye[1]), Math.floor(eye[2])) >>> 12);
      this.audio.updateMusic(dt, { night: E.night, cave: skyAtEye < 4 && eye[1] < 60, danger: this.raidActive, space: this.dim === 'drift' || cam.y > 180, festival: !!(this.villages && this.villages.festivalNear && this.villages.festivalNear()), enabled: true, day: this.env.day, mobs: this.entities ? this.entities.mobs : null, agents: this.villages ? this.villages.agents : null });
      // HUD
      this.ui.updateHUD();
      if (this.debugOn) this.ui.debug(this.debugText(cam, E));
      if (S.showFps) this.ui.fps(T('g.hud.fps', { n: Math.round(this.fps || 0) }));
      if (this.codex && this.codex.update) this.codex.update(dt);
      if (this.map) this.map.update(dt);
      // (the autosave waits while a construction site builds — a save would finish it at once; ≤ 20 s)
      if (performance.now() > this.autosaveAt && !(gad && gad.blue && gad.blue.siteBusy && gad.blue.siteBusy())) { this.autosaveAt = performance.now() + 60000; this.saveMeta(); this.world.saveAll(); }
    }
    debugText(cam, E) {
      const p = this.player, w = this.world, r = this.renderer;
      const x = Math.floor(p.pos[0]), y = Math.floor(p.pos[1]), z = Math.floor(p.pos[2]);
      const b = VR.BIOMES[w.biomeAt(x, z)];
      const l = w.getLight(x, y, z);
      const t = p.target, ts = t ? R.types[R.T.type[t.state]] : null;
      const aq = this.aq || {};
      return `R9-SI  ${Math.round(this.fps || 0)} fps  scale ${Math.round(r.q.scale * 100)}%  js ${(this.jsMs || 0).toFixed(1)} ms${r.gpuMs !== undefined ? '  gpu ' + r.gpuMs.toFixed(1) + ' ms' : ''}  smart ${aq.stack ? 'G' + aq.g + ' C' + aq.c + (aq.gpuBound ? ' gpu-bound' : aq.cpuBound ? ' cpu-bound' : '') : 'off'}\n` +
        (r.prof && r.prof.line() ? r.prof.line() + (r.prof.peaks() ? '  ·  max ' + r.prof.peaks() : '') + '\n' : '') +
        `XYZ ${p.pos[0].toFixed(2)} / ${p.pos[1].toFixed(2)} / ${p.pos[2].toFixed(2)}\nChunk ${x >> 4} ${z >> 4}  Facing ${['N', 'E', 'S', 'W'][VR.Place.playerFacing(p.yaw)]}\n` +
        `Biome ${b ? b.name : '?'}  Light sky ${l >>> 12} rgb ${(l >> 8) & 15},${(l >> 4) & 15},${l & 15}\n` +
        `Time ${Math.floor(this.env.timeOfDay)} day ${this.env.day}  rain ${E.rain.toFixed(2)}  snow ${E.snow.toFixed(2)}  wind ${E.wind.toFixed(1)}\n` +
        `Weather ${this.env.wx.info()}  fog ${this.env.wx.v.fog.toFixed(2)}  bolts ${this.env.wx.strikes}  slot ends in ${Math.max(0, Math.round((this.env.wx.slotEnd - this.env.wx.ticks) / 1200))} min` + (this.ambience ? `\nAmbience ${this.ambience.info()}` : '') + '\n' +
        `Sections ${r.stats.sections} draws ${r.stats.draws} tris ${(r.stats.tris / 1000).toFixed(0)}k  GPU ${r.gpuMemoryMB().toFixed(0)} MB\n` +
        `Columns ${w.cols.size} pending ${w.pending.size} jobs ${this.pool.busy}` + (this.horizon && this.horizon.enabled() ? `  Horizon ${this.horizon.stats.tiles} tiles ${this.horizon.stats.drawn} drawn ${(this.horizon.stats.tris / 1000).toFixed(0)}k tris ${this.horizon.stats.mb.toFixed(0)} MB` : '') + '\n' +
        this.upLine(r) + '\n' +
        (ts ? `Target ${ts.name} ${JSON.stringify(ts.decode(t.state))}` : '');
    }
    // F10 · the streaming's line on the ⚙ screen (F3): what went up this frame against the frame's budget, the cost the
    // machine was measured at, what waits, and the hitches (frames over twice the usual one) of the last 10 s
    upLine(r) {
      const s = r.stats, v = { ms: (s.uploadMs || 0).toFixed(1), kb: Math.round(s.uploadKB || 0), budget: Math.round(s.upBudgetKB || 0), mbs: Math.round(s.upMBs || 0), q: s.upQueue || 0, h: s.hitches || 0 };
      return VR.I18N ? VR.I18N.tx('g.f3.stream', v, 'Hochladen {ms} ms · {kb}/{budget} KB · {mbs} MB/s · wartet {q} · Ruckler {h} (10 s)', 'Upload {ms} ms · {kb}/{budget} KB · {mbs} MB/s · waiting {q} · hitches {h} (10 s)')
        : `Upload ${v.ms} ms · ${v.kb}/${v.budget} KB · ${v.mbs} MB/s · waiting ${v.q} · hitches ${v.h} (10 s)`;
    }
    handleKeys() {
      const i = this.input, ui = this.ui;
      if (ui.typing) return;
      if (i.hit('Escape')) {
        if (this.director && this.director.active) { this.director.stop(); return; }
        if (this.wow && this.wow.active) { this.wow.skip(); return; }   // (t-vista: Escape ends a wow moment, not the game)
        if (this.arrival && this.arrival.holds()) { this.arrival.skip(); return; }   // (t-first: Escape ends the arrival)
        if (this.photo) { this.photoMode(false); return; }
        if (ui.screen === 'inventory') ui.closeInventory();
        else if (ui.screen === 'pause') ui.resume();
        else if (ui.screen === 'settings' || ui.screen === 'codex') ui.show('pause');
        else if (ui.screen === 'mapscreen' || ui.screen === 'shipyard') ui.resume();
        else if (ui.screen === 'talk') { if (this.villages) this.villages.closeTalk(); else ui.resume(); }
        else if (!ui.screen) ui.pause();
        return;
      }
      if ((this.arrival && this.arrival.holds()) || (this.photoCam && this.photoCam.on)) return;   // (t-first: the arrival reads any key itself; the 📷 photo mode has keys of its own)
      if (i.hit('KeyE') && this.player && !this.player.dead) { if (ui.screen === 'inventory') ui.closeInventory(); else if (!ui.screen) ui.openInventory(); return; }
      // ⇧M: 🪞 Spiegel-Bauen (aus → X → Z → 4-fach → 8-fach → aus); M alone stays the Weltkarte
      if (i.hit('KeyM') && (i.down('ShiftLeft') || i.down('ShiftRight'))) { if (!ui.screen && this.mirror) this.mirror.key(); return; }
      if (i.hit('KeyM') && this.map) { if (ui.screen === 'mapscreen') { ui.resume(); return; } if (!ui.screen) { this.map.openBig(); return; } }
      // F over an item in the inventory: ★ favourite (shared with the R9 Studio)
      if (ui.screen === 'inventory' && i.hit('KeyF') && ui.hoverId && ui.toggleFav) { ui.toggleFav(ui.hoverId); return; }
      if (ui.screen) return;
      if (i.hit('KeyN') && this.gadgets && !this.gadgets.controlling) { const p = this.player; this.gadgets.addWaypoint(Math.floor(p.pos[0]), Math.floor(p.pos[1]), Math.floor(p.pos[2])); }
      if (i.hit('KeyT') || i.hit('Enter')) { ui.openChat(''); return; }
      if (i.hit('Slash')) { ui.openChat('/'); return; }
      if (i.hit('F1')) { this.hideHud = !this.hideHud; document.getElementById('hud').style.visibility = this.hideHud ? 'hidden' : 'visible'; }
      if (i.hit('F2')) this.screenshot();
      if (i.hit('F3')) { this.debugOn = !this.debugOn; this.renderer.profDetail = this.debugOn; if (!this.debugOn) ui.debug(null); }
      // piloting a ship: F5 / C cycle the ship's own views and Q looks back (flight.js) — nothing gets dropped
      const piloting = !!this.flight;
      if (i.hit('F5') && !piloting) this.camMode = (this.camMode + 1) % 3;
      if (i.hit('KeyP')) this.photoMode(true);
      if (i.hit('KeyQ') && this.player.inv.held && !piloting) this.dropHeld(i.down('ControlLeft'));
      this.zoom = !piloting && i.down('KeyC') && this.player.inv.held && this.player.inv.held.id === 'spyglass';
    }
    screenshot() {
      // grab the next rendered frame; show it in an overlay (downloads are blocked inside embedded viewers)
      this.shotPending = true;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        this.shotPending = false;
        let url = null;
        try { url = this.canvas.toDataURL('image/png'); } catch (e) { url = null; }
        if (!url) { this.ui.chatLine(T('g.chat.noShot'), '#ff8a8a'); return; }
        this.ui.showShot(url);
        this.audio.play('click');
        if (this.codex && this.codex.event) this.codex.event('shot');
        /*DL*/let embedded = true; try { embedded = window.self !== window.top; } catch (e) { embedded = true; }
        if (!embedded) { try { const a = document.createElement('a'); a.href = url; a.download = 'r9si-' + Date.now() + '.png'; a.click(); } catch (e) { /* overlay only */ } }/*/DL*/
      }));
    }
    photoMode(on) {
      if (on) { this.photo = { vignette: 0.35, saturation: 1.18 }; document.getElementById('app').classList.add('photo-hide'); this.ui.show(null); this.input.captured = true; this.ui.hint(T('g.chat.photo'), 3500); }
      else { this.photo = null; document.getElementById('app').classList.remove('photo-hide'); }
    }
    dropHeld(all) {
      const p = this.player, h = p.inv.held; if (!h) return;
      const n = all ? h.n : 1;
      if (this.dropStack) this.dropStack({ id: h.id, n, dmg: h.dmg }, true);
      if (!p.creative || true) { h.n -= n; if (h.n <= 0) p.inv.slots[p.inv.sel] = null; p.inv.changed = true; }
    }

    // ---------------------------------------------------------------- creative palette
    creativeItems(tab, search) {
      if (!this._cat) {
        const cats = {};
        const push = (c, id) => { (cats[c] || (cats[c] = [])).push(id); };
        for (const t of R.types) {
          if (!t.cat || t.o.noItem) continue;
          let c = t.cat;
          if (t.group && /Sternglut|Realm/.test(t.group)) c = t.group.indexOf('Sternglut') >= 0 ? 'tech' : c;
          if (c === 'creative') c = 'func';
          push(c, t.name);
        }
        for (const it of VR.ITEM_LIST) push(it.cat === 'tech' ? 'tech' : it.cat, it.id);
        this._cat = cats;
      }
      // ★ the favourites from here and from the R9 Studio (only what exists as an item)
      if (tab === 'fav') return VR.Favs ? VR.Favs.list().filter(id => (R.byName[id] && !R.byName[id].o.noItem && R.byName[id].cat) || (VR.ITEMS && VR.ITEMS[id])) : [];
      if (tab === 'search') {
        const q = (search || '').toLowerCase().trim();
        const all = [];
        for (const c in this._cat) for (const id of this._cat[c]) { if (!q || id.indexOf(q.replace(/ /g, '_')) >= 0 || VR.itemName(id).toLowerCase().indexOf(q) >= 0) all.push(id); }
        return all.slice(0, 600);
      }
      return this._cat[tab] || [];
    }
    craftResult(grid, n) { return VR.Crafting ? VR.Crafting.match(grid, n) : null; }
    consumeCraft(grid, n) { const r = this.craftResult(grid, n); if (VR.Crafting) VR.Crafting.consume(grid, n); if (r && this.codex && this.codex.onCraft) this.codex.onCraft(r.id); }

    // ---------------------------------------------------------------- interactions
    interactBlock(x, y, z, s, p) {
      const w = this.world, t = R.types[R.T.type[s]];
      if (!t) return false;
      const k = t.o.kind;
      if (k === 'door' || k === 'trapdoor' || k === 'gate') {
        if (t.o.ironDoor) return false;
        const ns = t.with(s, 'open', t.get(s, 'open') ? 0 : 1);
        w.setBlock(x, y, z, ns, 4);
        if (k === 'door') { const oy = t.get(s, 'half') ? -1 : 1; const o2 = w.getBlock(x, y + oy, z); if (R.T.type[o2] === t.id) w.setBlock(x, y + oy, z, t.with(o2, 'open', t.get(ns, 'open')), 4); }
        this.audio.play('door');
        if (this.sim) this.sim.onBlockChanged(x, y, z, s, ns);
        return true;
      }
      // the sliding glass doors of modern houses and shops: a right click opens the whole door (it closes by itself)
      if (t.o.vx && t.o.vx.kind === 'mdoor' && this.sim && this.sim.slideOpen(x, y, z, s)) return true;
      if (k === 'lever') { const ns = t.with(s, 'powered', t.get(s, 'powered') ? 0 : 1); w.setBlock(x, y, z, ns, 4); this.audio.play('click'); return true; }
      if (k === 'button') { if (t.get(s, 'powered')) return true; w.setBlock(x, y, z, t.with(s, 'powered', 1), 4); this.audio.play('click'); if (this.sim) this.sim.schedule(x, y, z, t.o.pulse || 20, 'unpress'); return true; }
      // Modern Living (voxmodern.js): a lamp switches on / off — every part of the model at once; a cupboard opens one
      // container for the whole model, kept at its anchor part
      if ((t.o.toggle || t.o.ui === 'chest') && t.o.vxModel && t.has('part') && VR.VM && VR.VM.MODELS[t.name]) {
        const cells = VR.VM.partCells(VR.VM.MODELS[t.name], t.get(s, 'facing'), t.get(s, 'part'), x, y, z);
        if (t.o.toggle && t.has('lit')) {
          const lit = t.get(s, 'lit') ? 0 : 1;
          const facing = t.get(s, 'facing');
          cells.forEach(([bx, by, bz], i) => { const bs = w.getBlock(bx, by, bz); if (R.T.type[bs] === t.id && t.get(bs, 'facing') === facing && t.get(bs, 'part') === i) w.setBlock(bx, by, bz, t.with(bs, 'lit', lit), 4); });
          this.audio.play('click');
          if (t.o.bed && this.sleep) this.sleep(x, y, z);   // an LED bed is a bed as well: spawn point, sleep at night
          return true;
        }
        if (t.o.ui === 'chest' && this.openContainer) { this.openContainer(cells[0][0], cells[0][1], cells[0][2], t); return true; }
      }
      if (this.sim && this.sim.interact && this.sim.interact(x, y, z, s, t, p)) return true;
      if (t.o.ui === 'craft' || t.name === 'crafting_table') { this.ui.openInventory('craft'); return true; }
      return false;
    }
    useItem(def, stack, t, p) {
      if (this.gadgets && this.gadgets.use && this.gadgets.use(def, stack, t, p)) return true;
      if (def.use === 'bucket' && t) {
        const w = this.world;
        if (def.fluid) {
          let x = t.x, y = t.y, z = t.z;
          if (!(R.T.flags[t.state] & F.REPLACE)) { x += VR.DX[t.face]; y += VR.DY[t.face]; z += VR.DZ[t.face]; }
          const fl = R.byName[def.fluid]; if (!fl) return false;
          w.setBlock(x, y, z, fl.defaultState, 4 | VR.SB_EDIT);
          this.audio.play('splash');
          if (!p.creative) { stack.id = 'bucket'; p.inv.changed = true; }
          return true;
        }
        return false;
      }
      return false;
    }
    dropsFor(x, y, z, s, hdef) {
      const t = R.types[R.T.type[s]];
      if (!t || t.o.dropsNothing) return;
      const d = t.o.drops;
      let id = t.name, n = 1;
      if (d === 'seeds_chance') { if (Math.random() < 0.125) { id = 'wheat_seeds'; } else return; }
      else if (typeof d === 'string') id = d;
      else if (Array.isArray(d)) { id = d[0]; n = d[1] + Math.floor(Math.random() * ((d[2] || d[1]) - d[1] + 1)); }
      if (R.T.flags[s] & F.LEAVES) { if (!(hdef && hdef.tool === 'shears')) { if (Math.random() < 0.05) { id = /cherry|azalea|mangrove|jungle|spruce|birch|acacia|dark_oak|pale|poplar/.test(t.name) ? 'stick' : 'apple'; } else return; } }
      if (t.o.kind === 'slab' && t.get(s, 'type') === 2) n = 2;
      if (!VR.itemDef(id)) return;
      if (this.dropStack) this.dropStack({ id, n }, false, [x + 0.5, y + 0.5, z + 0.5]);
      else this.player.inv.add(id, n);
    }
    breakMulti(x, y, z, s) {
      const w = this.world, t = R.types[R.T.type[s]];
      if (t.o.kind === 'door' || t.o.tall) { const oy = t.get(s, 'half') ? -1 : 1; if (R.T.type[w.getBlock(x, y + oy, z)] === t.id) w.setBlock(x, y + oy, z, 0, 4 | VR.SB_EDIT); }
      if ((t.o.kind === 'model' || t.o.vxModel) && VR.VM && VR.VM.MODELS[t.name]) {
        // a VX16 model: find its anchor from the broken part's offset, then clear every part
        const f = t.get(s, 'facing'), pi = t.get(s, 'part'), m = VR.VM.MODELS[t.name], fp = VR.VM.footprint(m, f);
        const me = fp.find(o => o[3] === pi) || [0, 0, 0, 0];
        const ax = x - me[0], ay = y - me[1], az = z - me[2];
        for (const [dx, dy, dz] of fp) { const bx = ax + dx, by = ay + dy, bz = az + dz; if (bx === x && by === y && bz === z) continue; if (R.T.type[w.getBlock(bx, by, bz)] === t.id) w.setBlock(bx, by, bz, 0, 4 | VR.SB_EDIT); }
      }
      if (t.o.kind === 'bed') { const f = t.get(s, 'facing'), head = t.get(s, 'part'); const d = head ? -1 : 1; const ox = x + VR.HF_DX[f] * d, oz = z + VR.HF_DZ[f] * d; if (R.T.type[w.getBlock(ox, y, oz)] === t.id) w.setBlock(ox, y, oz, 0, 4 | VR.SB_EDIT); }
    }

    // ---------------------------------------------------------------- chat & commands
    // /lang de|en: the language, live (also Settings → 🌐); the other languages of the module are "soon"
    langCommand(arg) {
      const I = VR.I18N, say = (m, c) => this.ui.chatLine(m, c || '#cfe6ff');
      if (!I) return;
      const code = String(arg || '').toLowerCase().slice(0, 2);
      if (!code) { say(T('g.cmd.lang', { name: T('g.lang.name') })); return; }
      if (I.ready(code)) { I.set(code); say(T('g.cmd.langSet', { name: T('g.lang.name') }), '#9affd8'); return; }
      const info = I.langs.find(l => l[0] === code);
      say(info ? T('g.cmd.langSoon', { name: info[1] }) : T('g.cmd.lang', { name: T('g.lang.name') }), '#ffd27a');
    }
    // /wetter <klar|bewölkt|nebel|regen|gewitter|schnee|auto> (/weather <clear|cloudy|fog|rain|storm|snow|auto>): the sky now, or auto = the world's own schedule again
    wetterCommand(a) {
      const say = (m, c) => this.ui.chatLine(m, c || '#cfe6ff'), wx = this.env.wx;
      if (this.mp && this.mp.isClient) { say(T('g.wx.host'), '#ffcf8a'); return; }
      const word = (a || []).join(' ').trim();
      if (!word) { say(T('g.wx.now', { w: wx.info() })); return; }
      const kind = VR.WX.parse(word);
      if (kind === null) { say(T('g.wx.unknown'), '#ff8a8a'); return; }
      if (kind === 'auto') { wx.force(null); say(T('g.wx.auto')); return; }
      wx.force(kind);
      const shown = wx.clamp(kind);     // the Wetter setting (Ton › Atmosphäre) wins over the command
      say(T('g.cmd.weather', { w: VR.WX.label(shown) }));
      if (shown !== kind) say(T('g.wx.limited', { w: VR.WX.label(shown), tab: T('g.set.audio') }), '#ffcf8a');
    }
    chat(text) {
      // (v0.72: a line to the person you look at, name or stand by is theirs to answer — sprache_game.js; else your friends')
      if (!text.startsWith('/')) { if (VR.SpracheGame && VR.SpracheGame.hear(this, text, 'chat')) return; if (this.mp && this.mp.active) this.mp.chat(text); else this.ui.chatLine('<' + T('g.chat.you') + '> ' + text); return; }
      { // commands everyone may use, cheats or not
        const [c0, ...a0] = text.slice(1).split(/\s+/);
        const say0 = (m, c) => this.ui.chatLine(m, c || '#cfe6ff');
        if (c0 === 'home') { this.goHome(); return; }
        if (c0 === 'kosten' || c0 === 'costs') { if (VR.Kosten) VR.Kosten.run(this, a0[0]); return; }   // (kosten.js: what each part costs on this GPU)
        if (c0 === 'prüfstand' || c0 === 'pruefstand' || c0 === 'teststand' || c0 === 'testbench') { if (VR.Pruefstand) VR.Pruefstand.run(this, a0); return; }   // (pruefstand.js: load steps, Smart Quality's answer on this machine)
        // /diag: what a player's report needs when the picture is wrong — the renderer's numbers in the chat (no secrets)
        if (c0 === 'diag') { try { const r = this.renderer, w = this.world, q = r.q || {}, st = r.stats || {}; say0('diag ' + this.state + ' gfx ' + (this.settings.preset || '?') + ' rd ' + this.settings.renderDist + ' scale ' + q.scale + ' far ' + (q.far || '') + ' · sec ' + st.sections + ' draws ' + st.draws + ' tris ' + st.tris + ' · cols ' + w.cols.size + ' pend ' + w.pending.size + ' · dbg ' + !!this.debugOn + ' hide ' + !!this.hideHud + ' · progs ' + (VR.GL.pending ? VR.GL.pending.size : '-') + ' · cv ' + (VR.ClockVol ? VR.ClockVol.short + (VR.ClockVol.on(this.settings) ? ' on' : ' off') : '-') + ' · ' + (VR.GL.rendererName || '')); for (const e of (this.lastErrors || [])) say0('err ' + e, '#ff8a8a'); const P = r.P || {}; const bad = Object.keys(P).filter(k => P[k] && P[k].deferred && !P[k].isReady); say0('notReady ' + bad.slice(0, 12).join(',')); } catch (e) { say0('diag ' + e.message); } return; }
        if (c0 === 'look') { this.lookCommand(a0[0]); return; }
        if (c0 === 'lang' || c0 === 'sprache') { this.langCommand(a0[0]); return; }
        if (c0 === 'spawn' && VR.Travel && VR.Travel.goHome(this, 'spawn')) return;   // u-dims: from another world /spawn leads home to the world's spawn
        if (c0 === 'spawn') { const ws = this.worldSpawn(); this.player.safeTeleport(ws[0], ws[1], ws[2]); say0(T('g.cmd.spawn')); return; }
        if (c0 === 'help' && this.meta && !this.meta.cheats && this.player.mode === 'survival') { say0(T('g.cmd.helpHome')); return; }
        if (c0 === 'pfeifen') { if (this.companions) this.companions.call(); else say0(T('g.pet.none')); return; }
        if (c0 === 'sethome') { const p = this.player; if (!(VR.NewLife && VR.NewLife.pin(this, p.pos, true)) && !(VR.Travel && VR.Travel.awaySpawn(this, p.pos, null))) { p.spawn = p.pos.slice(); p.spawnBed = null; } say0(T('g.cmd.sethome')); return; }   // u-dims: on another world that world's place, Herzwelt's spawn stays · u-home: this world becomes your home (newlife.js)
        if (c0 === 'spiegel' || c0 === 'mirror') { if (this.mirror) this.mirror.command(a0); return; }   // 🪞 x|z|4|8|aus (Überleben: a kind hint)
        if (c0 === 'players' || c0 === 'list') { const L = this.mp && this.mp.active ? this.mp.players() : []; say0(L.length ? T('g.cmd.players', { list: L.map(q => q.name + (q.host ? ' ' + T('g.mp.hostTag') : '') + ' ' + Math.round(q.dist) + 'm').join(', ') }) : T('g.cmd.onlyYou')); return; }
        if (c0 === 'tphost' && this.mp && this.mp.isClient) { this.mp.teleportToHost(); return; }
        if (c0 === 'call' && this.mp && this.mp.isHost) { const n = (a0.join(' ') || '').toLowerCase(); const q = this.mp.players().find(x => !n || x.name.toLowerCase().startsWith(n)); if (q) this.mp.summon(q.peer); else say0(T('g.cmd.noPlayer', { name: n }), '#ff8a8a'); return; }
      }
      if (this.meta && !this.meta.cheats && this.player.mode === 'survival') { this.ui.chatLine(T('g.cmd.disabled'), '#ff8a8a'); return; }
      const [cmd, ...a] = text.slice(1).split(/\s+/);
      const p = this.player, say = (m, c) => this.ui.chatLine(m, c || '#cfe6ff');
      const TIMES = { day: 1000, noon: 6000, sunset: 12000, dusk: 12500, night: 13000, midnight: 18000, sunrise: 23000, dawn: 23500 };
      switch (cmd) {
        case 'help': say(T('g.cmd.help1')); say(T('g.cmd.help2')); say(T('g.cmd.help3')); say(T('g.cmd.help4')); say(T('g.cmd.help5')); say(T('g.cmd.helpHome')); break;
        case 'time': { const v = a[0] === 'set' ? a[1] : a[0]; const n = TIMES[v] !== undefined ? TIMES[v] : parseInt(v, 10); if (!isNaN(n)) { this.env.setTime(n); say(T('g.cmd.time', { n })); } break; }
        case 'wetter': case 'weather': this.wetterCommand(a); break;
        case 'gamemode': case 'gm': { const m = { s: 'survival', c: 'creative', z: 'zen', 0: 'survival', 1: 'creative', survival: 'survival', creative: 'creative', zen: 'zen' }[a[0]]; if (m) { p.setMode(m); say(T('g.cmd.gamemode', { m: T('g.mode.' + m) })); } break; }
        case 'tp': if (a.length >= 3) { const v = a.map((s, i) => s.startsWith('~') ? p.pos[i] + (parseFloat(s.slice(1)) || 0) : parseFloat(s)); if (p.teleport(v[0], v[1], v[2])) { if (a.length >= 5 && isFinite(parseFloat(a[3])) && isFinite(parseFloat(a[4]))) { p.yaw = p.viewYaw = parseFloat(a[3]) * Math.PI / 180; p.pitch = Math.max(-1.55, Math.min(1.55, parseFloat(a[4]) * Math.PI / 180)); } say(T('g.cmd.tp')); } else say(T('g.cmd.tpBad'), '#ff8a8a'); } break;
        case 'give': { const id = a[0], n = parseInt(a[1] || '1', 10) || 1; if (VR.itemDef(id)) { p.inv.add(id, n); say(T('g.cmd.gave', { n, item: VR.itemName(id) })); } else say(T('g.cmd.noItem', { id }), '#ff8a8a'); break; }
        case 'seed': say(T('g.cmd.seed', { seed: this.meta.seed })); break;
        case 'dim': if (VR.Travel) VR.Travel.command(this, a); break;   // u-dims: /dim — the worlds of this save; /dim <Welt> travels there
        case 'kill': p.damage(1000, 'void'); break;
        case 'fly': p.flySpeed = Math.max(0.2, Math.min(8, parseFloat(a[0]) || 1)); say(T('g.cmd.fly', { v: p.flySpeed })); break;
        case 'trailer': case 'cinema': if (a[0] === 'welt' && VR.TrailerWelt) { if (VR.TrailerWelt.ok(this) && this.director && this.director.play('welt')) say(T('g.film.cmd')); else say(T('g.film.no')); break; } if (this.director && this.director.play('trailer')) say(T('g.cmd.trailer')); else say(T('g.cmd.noTrailer')); break;   // (t-film: /trailer welt — the second trailer, trailer_welt.js)
        case 'render': this.settings.renderDist = Math.max(3, Math.min(this.settings.rdMax || 24, parseInt(a[0], 10) || 8)); this.applySettings('renderDist'); say(T('g.cmd.render', { n: this.settings.renderDist })); break;
        case 'freeze': this.zenFreezeTime = !this.zenFreezeTime; say(T(this.zenFreezeTime ? 'g.cmd.freezeOn' : 'g.cmd.freezeOff')); break;
        case 'raum': case 'space': if (this.raumCommand) this.raumCommand(a[0]); break;   // u-space0: /raum <herz|amarant|zinn|aqua> — the space view (spacescene.js)
        case 'locate': this.pool.direct(0, { type: 'locate', dim: this.dim, biome: a[0], x: Math.floor(p.pos[0]), z: Math.floor(p.pos[2]) }, null, (m) => { if (m.pos) say(T('g.cmd.located', { what: a[0], x: m.pos[0], y: m.pos[1], z: m.pos[2], y2: m.pos[1] + 2 })); else say(T('g.cmd.notFound'), '#ff8a8a'); }); break;
        case 'summon': if (this.entities && this.entities.summon) { if (!this.entities.summon(a[0], p.pos[0] + Math.sin(-p.yaw) * 3, p.pos[1], p.pos[2] - Math.cos(p.yaw) * 3)) say(T('g.cmd.noMob'), '#ff8a8a'); } break;
        default: if (this.extraCommand && this.extraCommand(cmd, a)) break; say(T('g.cmd.unknown'), '#ff8a8a');
      }
    }
  }
  VR.Game = Game;
  // Sofort spielen (v0.56.9): nothing played in this browser yet ('r9si.played'), no world asked for in the address, and a
  // person at the keys (an automated browser — navigator.webdriver — keeps the start screen unless window.R9_AUTOSTART)
  Game.instantFirst = function () {
    try {
      if (typeof window === 'undefined' || typeof location === 'undefined') return false;
      if (location.hash && location.hash.length > 1) return false;
      if (!window.R9_AUTOSTART && typeof navigator !== 'undefined' && navigator.webdriver) return false;
      return !localStorage.getItem('r9si.played');
    } catch (e) { return false; }
  };
  Game.PRESETS = PRESETS;   // (the quality presets, read by the tests: test/far_presets.js)
})(VR);
