// ============================================================================
// Sprache im Spiel · talking with the people (v0.72). You write in the chat line (T) — or speak, when you switch the
// microphone on — and the person you look at (or name, or the nearest within 6 blocks) understands it with the people's
// own language AI (src/shared/sprache.js) and answers in their speech bubble, out loud when voices are on (the browser's
// own speech, on your computer). The view stays free: no window opens. Who wants more opens the talk window (V), where a
// line to write sits under the person's words — the long talk.
// Their answers come from who they are: their needs and mood, what they live for, their friends, their favourite places,
// their land and people, the village, the weather, the rivers, the chronicle — and what they know of you: how close you
// are, and why you came (a traveller from another world: they ask once, and remember). Words lead to deeds: they walk with
// you, take you to a place they love, eat with you, hug you, show you their work and tell you about it, hold a festival
// for you (wunschfest.js).
// Kindness (the player's wish): who does not answer or walks away is busy or wants to be alone — never rude; they give
// space. Who is rude or hits is answered calmly: "not like this here", they step back and keep away a while (sorry mends
// it). The good you do is warmth (waerme.js). Nothing here asks a service: it all runs in the game.
// ============================================================================
(function (VR) {
  'use strict';
  const T = (k, v, fb) => (VR.I18N ? VR.I18N.t(k, v, fb) : (fb !== undefined ? fb : k)), TL = (k) => (VR.I18N && VR.I18N.list ? VR.I18N.list(k) : []);
  const SG = VR.SpracheGame = {};
  if (VR.Settings && VR.Settings.add) {
    try {
      VR.Settings.add({ key: 'voiceOut', g: 'snd', sec: 'vol', t: 'switch', lab: 'g.set.voiceOut', tip: 'g.set.voiceOut.tip', def: true });
      VR.Settings.add({ key: 'voiceIn', g: 'play', sec: 'play', t: 'switch', lab: 'g.set.voiceIn', tip: 'g.set.voiceIn.tip', def: false });
      // v0.73: the language the microphone listens for (the browser must be told): by itself = the language of the talk
      // so far, else the game's; or one of the 13 (their own names)
      const LS = VR.I18N && VR.I18N.langs ? VR.I18N.langs : [];
      VR.Settings.add({ key: 'voiceLang', g: 'play', sec: 'play', t: 'select', lab: 'g.set.voiceLang', tip: 'g.set.voiceLang.tip', def: '', opts: [['', 'g.set.voiceLang.auto']].concat(LS.map((l) => [l[0], l[1], true])) });
    } catch (e) { /* the panel's */ }
  }
  SG.spaceT = -1e9; SG.last = null; SG.lastT = -1e9;
  const pickOf = (L) => (L.length ? L[Math.floor(Math.random() * L.length)] : '');
  // {q} → the value; {q:Haus|Häuser} → the form for the number q (i18n.js plural, in the language of the moment)
  const fill = (s, v) => String(s).replace(/\{(\w+)(?::([^{}]*))?\}/g, (m, q, f) => {
    if (!v || !(q in v)) return m;
    const x = v[q] === undefined || v[q] === null ? '' : v[q];
    return f !== undefined ? (VR.I18N && VR.I18N.plural ? VR.I18N.plural(x, f) : f.split('|').pop()) : String(x);
  });
  const one = (k, v) => fill(pickOf(TL(k)) || T(k, null, ''), v);
  const pname = (g) => { const n = g.settings && g.settings.playerName; return n && String(n).trim() ? String(n).trim().slice(0, 24) : T('g.talk.traveler'); };
  const now = (g) => (g.villages ? g.villages.time : 0);
  const d2 = (a, p) => (a.pos[0] - p[0]) ** 2 + (a.pos[2] - p[2]) ** 2;
  const bond = (a) => (a.dr ? a.dr.W.you || 0 : 0);
  const up = (d, k, v) => { if (d) d[k] = Math.max(0, Math.min(1, (d[k] || 0) + v)); };
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  // the player asked for space (busy, alone): no one starts a talk with them until then (the greetings only wave)
  SG.quiet = (g) => !!(g && g.villages && SG.spaceT > g.villages.time);

  // ---------------------------------------------------------------- the talk's language (v0.73)
  // What you write or say is recognised (sprache.js lang: the script, else the language head, leaning to the language of
  // the talk so far) and they answer in it: their words from the people's tables (sprache_la … lf.js) laid over the
  // game's own for the moment of the answer — the rest of the game stays in the language you chose.
  SG.talkLang = null;
  SG.hasLang = (L) => L === 'de' || L === 'en' || !!(L && VR.SpracheLang && VR.SpracheLang[L]);
  SG.myLang = () => { const I = VR.I18N, L = SG.talkLang || (I && I.lang); return SG.hasLang(L) ? L : 'en'; };
  SG.langOf = function (text) {
    const S = VR.Sprache, prior = SG.myLang();
    const L = S && S.lang ? S.lang(text, prior) : prior;
    return SG.hasLang(L) ? L : prior;
  };
  // fn() with the game's words in language L (de and en are the game's own tables; another language's table holds the
  // people's words, everything else falls back to English as it always does)
  SG.inLang = function (L, fn) {
    const I = VR.I18N;
    if (!I || !L || !SG.hasLang(L)) return fn();
    const own = L !== 'de' && L !== 'en', tab = own ? VR.SpracheLang[L] : null;
    if (L === I.lang && !own) return fn();
    const lang0 = I.lang, had = Object.prototype.hasOwnProperty.call(I.dict, L), d0 = I.dict[L];
    if (own) I.dict[L] = d0 ? Object.assign({}, d0, tab) : tab;
    I.lang = L;
    try { return fn(); } finally { I.lang = lang0; if (own) { if (had) I.dict[L] = d0; else delete I.dict[L]; } }
  };

  // ---------------------------------------------------------------- who is spoken to
  SG.target = function (g, text) {
    const V = g.villages; if (!V || !V.agents || !V.agents.length) return null;
    if (V.talking) return V.talking;
    const p = g.player.pos, words = VR.Sprache ? VR.Sprache.norm(text).split(' ') : [], awake = (a) => a.p && a.pose !== 'sleep';
    let named = null, nd = 24 * 24;
    for (const a of V.agents) { if (!awake(a)) continue; const dd = d2(a, p); if (dd < nd && words.indexOf(String(a.p.name).toLowerCase()) >= 0) { nd = dd; named = a; } }
    if (named) return named;
    const lt = V.lookTarget;
    if (lt && awake(lt) && d2(lt, p) < 10 * 10) return lt;
    if (SG.last && awake(SG.last) && d2(SG.last, p) < 10 * 10 && now(g) - SG.lastT < 60) return SG.last;
    if (g.mp && g.mp.active) return null;   // (in a shared game a line goes to your friends unless you look at someone)
    let best = null, bd = 6 * 6;
    for (const a of V.agents) { if (!awake(a)) continue; const dd = d2(a, p); if (dd < bd) { bd = dd; best = a; } }
    return best;
  };

  // ---------------------------------------------------------------- hearing: the chat line, the talk window, the microphone
  // → true when someone was spoken to (then the line goes to nobody else)
  SG.hear = function (g, text, src) {
    if (!VR.Sprache || !VR.Sprache.ready() || !g.villages) return false;
    const a = SG.target(g, text); if (!a) return false;
    const V = g.villages, panel = src === 'panel' || V.talking === a;
    SG.last = a; SG.lastT = now(g);
    if (!panel && g.ui && g.ui.chatLine) g.ui.chatLine('<' + T('g.chat.you') + ' → ' + a.p.name + '> ' + text, '#e8f0ff');
    if (panel) SG.log(g, T('g.chat.you'), text, true);
    const names = a.vil && a.vil.people ? a.vil.people.map((q) => q.name) : [];
    const u = VR.Sprache.understand(text, { names });
    const L = SG.talkLang = u.lang = SG.langOf(text);
    if (VR.Bauwissen) u.slots.mat = VR.Bauwissen.matIn(L, text);   // (v0.74: the material a line names)
    SG.u = u;
    let r = null;
    SG.inLang(L, () => { try { r = SG.respond(g, a, u, text, panel); } catch (e) { console.warn('sprache', e); r = { say: one('g.sp.unknown') }; } });
    if (r && r.say) SG.say(g, a, r.say, panel, L);
    if (r && r.after) SG.inLang(L, r.after);   // (what follows the line: the house market's cards)
    return true;
  };
  SG.respond = function (g, a, u, text, panel) {
    const V = g.villages, k = u.intent;
    a.heardT = now(g);
    if (a.asked && a.asked !== 'why' && k !== 'yes' && k !== 'no') a.asked = null;
    // (they keep away after rudeness: a sorry mends it, anything else gets a short word)
    if ((a.avoidT || 0) > now(g)) {
      if (k === 'sorry' || /entschuldig|tut mir leid|verzeih|sorry|apolog|forgive/.test(VR.Sprache.norm(text))) { a.avoidT = 0; for (const q of a.vil.agents || []) if (q.avoidBy === a) q.avoidT = 0; up(a.dr, 'm', 0.02); if (a.dr) up(a.dr.W, 'you', 0.02); return { say: one('g.sp.forgive') }; }
      return { say: one('g.sp.cool') };
    }
    // they stop and turn to you while you talk (sitting ones stay seated; a walk with you, a showing, a festival go on)
    const busyAct = a.act && /^(withYou|festival|away|care)$/.test(a.act.type);
    if (!busyAct && !a.showing && a.pose !== 'sit' && a.pose !== 'sitground') {
      if (a.act && a.act.type === 'talk' && a.act.with === g.player) a.act.len = a.act.t + 14;
      else V.setAct(a, { type: 'talk', with: g.player, len: 14, prev: a.act ? (a.act.type === 'talk' ? a.act.prev : a.act.type) : null });   // (prev: what they were doing — "what are you doing?")
    }
    a.lookAt = [g.player.pos[0], g.player.pos[1] + 1.5, g.player.pos[2]];
    if (a.dr && VR.Drives) VR.Drives.near(a.dr, ['you'], 2);   // (a word with you is time together)
    void panel;
    return SG.reply(V, a, u);
  };
  // they say it: the speech bubble (longer for a longer line) and the voice — in the world nothing more, the view stays
  // free (the chat line shows only what you said); in the talk window also its conversation (villages.js talkText)
  SG.say = function (g, a, text, panel, L) {
    a.say(text, Math.min(10, 2.4 + text.length / 15));
    if (panel && g.villages && g.villages.talkText) g.villages.talkText(text);
    SG.speak(g, a, text, L);
  };
  // your line in the talk window's conversation (villages.js chatAdd)
  SG.log = function (g, who, text, mine) { const V = g && g.villages; if (V && V.chatAdd) V.chatAdd(!!mine, text); };
  // the voice: the browser's speech on your computer; the pitch by age and person, the voice by person, the language of
  // the line (the talk's, else the game's)
  SG.voiceLang = (L) => { const I = VR.I18N, c = L || SG.myLang(); return I && I.info ? I.info(c)[2] : (c === 'de' ? 'de-DE' : 'en-GB'); };
  // the microphone's language: the one chosen in ⚙ Spiel, else the talk's so far, else the game's
  SG.micLang = (g) => SG.voiceLang(g && g.settings && g.settings.voiceLang && SG.hasLang(g.settings.voiceLang) ? g.settings.voiceLang : null);
  SG.speak = function (g, a, text, L) {
    try {
      if (!g.settings || g.settings.voiceOut === false || typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') return;
      const lang = SG.voiceLang(L), pre = lang.slice(0, 2).toLowerCase();
      const u = new SpeechSynthesisUtterance(String(text).replace(/[*_~]/g, ''));
      u.lang = lang;
      const vs = speechSynthesis.getVoices().filter((v) => v.lang && v.lang.toLowerCase().indexOf(pre) === 0);
      if (vs.length) u.voice = vs[(((a.p.seed >>> 3) % vs.length) + vs.length) % vs.length];
      const age = a.kid ? 1.3 : a.elder ? 0.85 : 1;
      u.pitch = Math.max(0.5, Math.min(1.8, age * (0.9 + ((a.p.seed >>> 7) % 21) / 100)));
      u.rate = a.kid ? 1.06 : a.elder ? 0.9 : 1;
      u.volume = 0.9;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) { /* no voice here */ }
  };
  // the microphone: only when switched on (⚙ Spiel), never in the child-safe mode. It is the browser's recognition —
  // Chrome and Edge send the sound to their makers' servers to turn it into text — so it is off until the player chooses it
  SG.micAPI = () => (typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null);
  SG.micOK = (g) => !!(g && g.settings && g.settings.voiceIn && !g.settings.kids && SG.micAPI());
  SG.listen = function (g, onText, onEnd) {
    if (!SG.micOK(g)) return false;
    try {
      if (SG.rec) { try { SG.rec.stop(); } catch (e) { /* */ } SG.rec = null; return false; }
      const R = SG.micAPI(), rec = new R();
      rec.lang = SG.micLang(g); rec.interimResults = false; rec.maxAlternatives = 1;
      rec.onresult = (e) => { const t = e.results && e.results[0] && e.results[0][0] ? e.results[0][0].transcript : ''; if (t) onText(t); };
      rec.onerror = () => { SG.rec = null; if (onEnd) onEnd(); };
      rec.onend = () => { SG.rec = null; if (onEnd) onEnd(); };
      rec.start(); SG.rec = rec;
      return true;
    } catch (e) { SG.rec = null; return false; }
  };

  // ---------------------------------------------------------------- kindness
  // a calm boundary (rude words — the word lists sure of it — or a blow): one line, a step back, a while at a distance;
  // the ones near keep a little distance too. They are not broken by it: the mood dips a little, the liking for you a bit
  SG.boundary = function (g, a, why) {
    const V = g.villages, t = now(g);
    a.avoidT = t + (why === 'hit' ? 150 : 100); a.avoidBy = null;
    if (a.dr) { up(a.dr, 'm', -0.02); a.dr.W.you = Math.max(0, (a.dr.W.you || 0) - (why === 'hit' ? 0.08 : 0.04)); }
    if (why !== 'hit' && a.vil && a.vil.st) a.vil.st.rep = Math.max(-20, (a.vil.st.rep || 0) - 1);
    for (const q of a.vil.agents || []) if (q !== a && d2(q, a.pos) < 100 && (q.avoidT || 0) < t + 45) { q.avoidT = t + 45; q.avoidBy = a; }
    a.showing = null;
    if (V.talking === a && V.closeTalk) { V.talking = null; if (g.ui && g.ui.resume) g.ui.resume(); }
    V.setAct(a, { type: 'away', len: 6 });
    return SG.inLang(SG.myLang(), () => one(why === 'hit' ? 'g.sp.hit' : 'g.sp.rude'));
  };
  // every frame (villages.js update): an unanswered question is dropped without a word, the person asks why you came
  // (once a game day, when you stand with them), the festival for you
  SG.tick = function (g, dt) {
    const V = g.villages; if (!V) return;
    if (VR.Wunschfest) VR.Wunschfest.tick(g, dt);
    if (VR.Wohnen) VR.Wohnen.tick(g);   // (v0.74: a bought house that stands — its welcome)
    SG.hook();
    const t = V.time, p = g.player && g.player.pos; if (!p) return;
    SG.acc = (SG.acc || 0) + dt; if (SG.acc < 0.5) return;
    const step = SG.acc; SG.acc = 0;
    for (const a of V.agents) {
      if (a.showing) SG.showStep(V, a, step);
      if (!a.asked) continue;
      if (t - (a.askedT || t) > 30 || d2(a, p) > 14 * 14) { if (a.asked === 'why') a.spaceT = t + 120; a.asked = null; }   // (no answer: busy, or wants to be alone — so be it)
    }
    // the question of why you are here: one who is free, awake, near you and knows you a little, a game day after the
    // last time — not when you asked for space
    const M = g.meta, day = g.env ? g.env.day | 0 : 0;
    if (!M || M.guest || M.why || M.whyDay === day || SG.quiet(g) || V.talking || (g.ui && g.ui.blocking)) return;
    if (t - SG.lastT < 20) return;
    for (const a of V.agents) {
      if (a.kid || a.pose === 'sleep' || a.bubble || a.asked || (a.avoidT || 0) > t || (a.spaceT || 0) > t || !a.dr || bond(a) < 0.1) continue;
      if (!a.act || !/^(stroll|plaza|park|cafe|garden|talk)$/.test(a.act.type) || d2(a, p) > 5 * 5) continue;
      M.whyDay = day;
      a.asked = 'why'; a.askedT = t;
      a.lookAt = [p[0], p[1] + 1.5, p[2]]; a.waveT = 1.2;
      { const L = SG.myLang(); SG.say(g, a, SG.inLang(L, () => one('g.sp.askWhy', { p: pname(g) })), false, L); }
      if (g.ui && g.ui.chatLine && !SG.hinted) { SG.hinted = true; g.ui.chatLine(T('g.sp.hint'), '#9fb4c8'); }
      SG.last = a; SG.lastT = t;
      break;
    }
  };
  // once: the gossip that speaks to you unasked keeps quiet while you asked for space
  SG.hook = function () {
    if (SG.hooked) return; SG.hooked = true;
    const G = VR.Gossip;
    if (G && G.lookVillage && !G.lookVillage.__sp) { const ol = G.lookVillage; G.lookVillage = function (V) { if (SG.quiet(V && V.g)) return false; return ol.apply(this, arguments); }; G.lookVillage.__sp = true; }
  };

  // ---------------------------------------------------------------- what they know
  // the water nearest a person: the columns' flow bytes round them (every 6 blocks out to 90) — a river, where and which
  // way it runs — else a lake or the sea (water at the top); null: none near
  SG.water = function (g, a) {
    const w = g.world, x0 = Math.floor(a.pos[0]), z0 = Math.floor(a.pos[2]);
    let best = null, bd = 1e9;
    for (let dz = -90; dz <= 90; dz += 6) for (let dx = -90; dx <= 90; dx += 6) {
      const dd = dx * dx + dz * dz; if (dd >= bd || dd > 8100) continue;
      const x = x0 + dx, z = z0 + dz, c = w.col(x >> 4, z >> 4); if (!c) continue;
      const f = c.flow ? c.flow[((z & 15) << 4) | (x & 15)] : 0;
      if (f & 0x80) { bd = dd; best = { x, z, river: true, d8: f & 7 }; continue; }
      const y = w.topAt(x, z), b = w.getBlock(x, y, z);
      if (b && (VR.R.T.flags[b] & VR.F.WATER)) { bd = dd; best = { x, z, river: false }; }
    }
    if (best) best.d = Math.round(Math.sqrt(bd));
    return best;
  };
  const FLOW = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];   // (the flow byte's eighths: 0 is +x, 2 is +z)
  const weatherOf = (g) => { const E = g.env || {}, k = E.wx && E.wx.kind; return k === 'gewitter' ? 'storm' : k === 'schnee' || E.snow > 0.3 ? 'snow' : k === 'regen' || E.rain > 0.4 ? 'rain' : k === 'nebel' ? 'fog' : k === 'bewoelkt' ? 'cloudy' : 'clear'; };
  const partOf = (g) => { const t = (g.env ? g.env.timeOfDay : 6000) % 24000; return t >= 23000 || t < 1000 ? 'dawn' : t < 5000 ? 'morning' : t < 7000 ? 'noon' : t < 10600 ? 'afternoon' : t < 13000 ? 'evening' : 'night'; };
  const seasonOf = (g) => { const S = VR.Seasons; try { if (!S || !S.at) return ''; const lock = S.lockOf ? S.lockOf(g.settings, g.meta) : -1; return T('g.sp.season.' + S.NAMES[S.at(g.env.day, g.env.timeOfDay, lock).idx], null, ''); } catch (e) { return ''; } };
  const doingOf = (a) => { const t = a.act ? (a.act.type === 'talk' && a.act.prev ? a.act.prev : a.act.type) : ''; return /^(work|care|stroll|plaza|park|cafe|garden|home|lunch|breakfast|school|learn|play|patrol|talk|withYou|festival|sleep)$/.test(t) ? t : 'idle'; };

  // ---------------------------------------------------------------- the answers
  SG.reply = function (V, a, u) {
    const g = V.g, d = a.dr, P = a.vil ? a.vil.plan : null, k = u.intent, pn = pname(g), W = VR.Waerme;
    const LD = P && P.land, PE = LD && VR.Names && VR.Names.PEOPLES ? VR.Names.PEOPLES[LD.k] : null, de = VR.I18N && VR.I18N.lang === 'de';
    const shown = (x) => (VR.Names && VR.Names.shown ? VR.Names.shown(x) : x);   // (a village's name as the game shows it in this language)
    const base = { n: a.p.name, p: pn, v: a.vil ? shown(a.vil.name) : '', l: LD && LD.name ? shown(LD.name) : '', pp: PE ? (de ? PE.de : PE.en) : '' };
    const S = (key, extra) => one(key, Object.assign({}, base, extra || {}));
    const wb0 = W ? W.wb(d) : 0, warm = (why) => { if (W) W.gain(g, a, wb0, why); };
    const bestPlace = () => (d && d.P && d.P.length ? d.P.slice().sort((x, y) => y[3] - x[3])[0] : null);
    SG.topic = k;
    // an answer to their question (yes / no — or the words of what they offered: "show me", "let's go")
    if (a.asked === 'show' && (k === 'show_work' || (k !== 'no' && u.second === 'show_work'))) { a.asked = null; return SG.show(V, a); }
    if ((a.asked === 'place' || a.asked === 'walk') && (k === 'invite_walk' || k === 'invite_place')) { const q = a.asked; a.asked = null; SG.startWith(V, a, q === 'place' ? a.askedPlace : null); return { say: S('g.sp.walkYes') }; }
    if ((k === 'yes' || k === 'no') && a.asked) {
      const q = a.asked; a.asked = null;
      if (q === 'walk' || q === 'place') { if (k === 'yes') { SG.startWith(V, a, q === 'place' ? a.askedPlace : null); return { say: S('g.sp.walkYes') }; } return { say: S('g.sp.okNo') }; }
      if (q === 'show') { if (k === 'yes') return SG.show(V, a); return { say: S('g.sp.okNo') }; }
      if (q === 'why') return { say: S('g.sp.whyVague') };
    }
    switch (k) {
      case 'greet': return { say: S(bond(a) > 0.4 ? 'g.sp.greetFond' : 'g.sp.greet') };
      case 'bye': if (a.act && a.act.type === 'withYou' && V.endWith) V.endWith(a, false); else if (a.act && a.act.type === 'talk') a.act = null; return { say: S(bond(a) > 0.4 ? 'g.sp.byeFond' : 'g.sp.bye') };
      case 'thanks': return { say: S('g.sp.thanks') };
      case 'sorry': return { say: S('g.sp.sorry') };
      case 'how_are_you': return { say: d ? V.howLine(a) : V.chatLine(a) };
      case 'ask_name': { const fam = a.vil && a.vil.fams ? a.vil.fams[a.p.fam] : null; return { say: S('g.sp.name', { full: a.p.name + (fam ? ' ' + fam.surname : '') }) }; }
      case 'ask_age': return { say: S(a.kid ? 'g.sp.ageKid' : 'g.sp.age', { y: a.p.years || '?' }) };
      case 'ask_job': {
        if (a.kid) return { say: S('g.sp.jobKid') };
        const job0 = VR.Folk && VR.Folk.roleTitle ? VR.Folk.roleTitle(a.role) : a.role, job = de ? job0 : String(job0).toLowerCase();
        const fits = d && d.p && VR.Purpose && VR.Purpose.ROLE && (VR.Purpose.ROLE[a.role] || []).indexOf(d.p) >= 0;
        return { say: S('g.sp.job', { job }) + (fits ? ' ' + S('g.sp.jobFits') : '') };
      }
      case 'ask_doing': {
        const what = doingOf(a);
        if ((what === 'work' || a.showing) && !a.kid) { a.asked = 'show'; a.askedT = V.time; return { say: SG.workNow(V, a) + (a.showing ? '' : ' ' + S('g.sp.showAsk')) }; }
        if (what === 'care' && a.act.who) return { say: S('g.sp.doing.care', { w: a.act.who.p.name }) };
        return { say: S('g.sp.doing.' + what) };
      }
      case 'ask_family': {
        const fam = a.vil && a.vil.fams ? a.vil.fams[a.p.fam] : null, others = fam ? fam.members.filter((m) => m !== a.p) : [];
        if (!others.length) return { say: S('g.sp.familyNone') };
        return { say: S('g.sp.family', { list: others.map((m) => m.name + ' (' + T('g.rel.' + V.relation(a.p, m)) + ')').join(', ') }) };
      }
      case 'ask_purpose':
        if (!d || !d.p) return { say: S('g.sp.unsure') };
        return { say: a.kid ? V.dreamLine(a) : S('g.sp.purpose', { pu: cap(T('g.pp.' + d.p)) }) + (d.u > 0.65 ? ' ' + one('g.pp.glad.' + d.p) : d.u < 0.35 ? ' ' + one('g.pp.want.' + d.p) : '') };
      case 'ask_dream': return { say: a.kid && d ? V.dreamLine(a) : d && d.p ? S('g.sp.dreamAdult', { pu: cap(T('g.pp.do.' + d.p)) }) : S('g.sp.unsure') };
      case 'ask_friend': {
        let best = null, bw = 0.25;
        if (d) for (const id in d.W) { if (id === 'you') continue; if (d.W[id] > bw) { bw = d.W[id]; best = id; } }
        const q = best && a.vil ? a.vil.people.find((x) => x.home + ':' + x.idx === best) : null;
        if (bond(a) > 0.6 && (!q || bond(a) > bw)) return { say: S('g.sp.friendYou') };
        return { say: q ? S('g.sp.friend', { fr: q.name }) : S('g.sp.friendNone') };
      }
      case 'ask_fav_place': {
        const fp = bestPlace();
        if (!fp || fp[3] <= 0.01) return { say: S('g.sp.favNone') };
        const wet = V.waterNear(fp), dist = Math.round(Math.hypot(fp[0] - a.pos[0], fp[2] - a.pos[2]));
        a.asked = 'place'; a.askedT = V.time; a.askedPlace = fp;
        return { say: S(wet ? 'g.sp.favWater' : 'g.sp.fav', { dir: V.compass(fp[0] - a.pos[0], fp[2] - a.pos[2]), d: dist }) + ' ' + S('g.sp.favAsk') };
      }
      case 'ask_likes': return { say: S('g.sp.likes', { x: T('g.likes.' + a.p.likes, null, a.p.likes) }) };
      case 'ask_village': return { say: V.aboutVillage(a) };
      case 'ask_origin': return { say: PE && LD.k !== 'herz' ? S(LD.name ? 'g.sp.origin' : 'g.sp.originNoLand') : S('g.sp.originHerz') };
      case 'ask_weather': { const sn = seasonOf(g); return { say: S('g.sp.weather.' + weatherOf(g), { part: T('g.sp.part.' + partOf(g)) }) + (sn && Math.random() < 0.5 ? ' ' + S('g.sp.seasonIs', { season: sn }) : '') }; }
      case 'ask_river': {
        const wv = SG.water(g, a);
        if (!wv) return { say: S('g.sp.riverNone') };
        if (wv.river) return { say: S('g.sp.river', { dir: V.compass(wv.x - a.pos[0], wv.z - a.pos[2]), d: wv.d, flow: T('g.dir.' + FLOW[wv.d8]) }) };
        return { say: S('g.sp.lake', { dir: V.compass(wv.x - a.pos[0], wv.z - a.pos[2]), d: wv.d }) };
      }
      case 'ask_where': {
        const pl = u.slots.place, p0 = g.player.pos;
        let at = null;
        if (pl === 'plaza' && P && P.plaza) at = [P.plaza.x, P.plaza.z];
        else if (pl === 'cafe' && a.vil.workOf && a.vil.workOf.barista && a.vil.workOf.barista[0]) { const c = a.vil.workOf.barista[0], q = c.door || c.inside || (c.work && c.work[0] ? c.work[0].slice(1) : null); if (q) at = [q[0], q[2]]; }
        else if (pl === 'lake' || pl === 'river' || pl === 'sea') { const wv = SG.water(g, a); if (wv) at = [wv.x, wv.z]; }
        else if (pl === 'home' && a.vil.homes && a.vil.homes[a.p.home]) { const h = a.vil.homes[a.p.home], q = h.door || h.outside || h.inside; if (q) at = [q[0], q[2]]; }
        if (!at && !pl && P && P.plaza) return { say: S('g.sp.whereHere') };
        if (!at || !isFinite(at[0])) return { say: S('g.sp.whereUnknown') };
        return { say: S('g.sp.where', { dir: V.compass(at[0] - p0[0], at[1] - p0[2]), d: Math.round(Math.hypot(at[0] - p0[0], at[1] - p0[2])) }) };
      }
      case 'ask_history': {
        const CG = VR.ChronikGame, C = VR.Chronik, view = g._chr && g._chr.view, I = VR.I18N;
        // (the chronicle writes German and English: in another language they tell what they built)
        if (CG && CG.newsFor && C && C.text && view && I && (I.lang === 'de' || I.lang === 'en')) { try { const e = CG.newsFor(g, a.vil, () => false); if (e) return { say: S('g.sp.history', { ev: C.text(e, view) }) }; } catch (e) { /* no news */ } }
        const built = a.vil && a.vil.st && a.vil.st.built ? a.vil.st.built.length : 0;
        return { say: built ? S('g.sp.historyBuilt', { k: built }) : S('g.sp.historyQuiet') };
      }
      case 'ask_animals': {
        const E = g.entities, near = {};
        if (E && E.mobs) for (const m of E.mobs) { if (m.dead || !m.def || m.def.hostile) continue; if (d2(m, a.pos) < 100 * 100) near[m.kind] = (near[m.kind] || 0) + 1; }
        const ks = Object.keys(near).sort((x, y) => near[y] - near[x]).slice(0, 3);
        return { say: ks.length ? S('g.sp.animals', { list: ks.map((x) => T('g.mob.' + x, null, x)).join(', ') }) : S('g.sp.animalsNone') };
      }
      case 'ask_stars': return { say: S(a.p.likes === 'stars' ? 'g.sp.starsLove' : 'g.sp.stars') };
      case 'ask_world': return { say: S(PE && LD.name && LD.k !== 'herz' ? 'g.sp.worldLand' : 'g.sp.world') };
      case 'ask_travelers': { const w = g.meta && g.meta.why; if (!w && g.meta) { a.asked = 'why'; a.askedT = V.time; } return { say: S('g.sp.travelers') + ' ' + (w ? S('g.sp.whyKnown.' + w) : S('g.sp.askWhyShort')) }; }
      case 'ask_about_me': {
        const b = bond(a), lvl = b > 0.6 ? 3 : b > 0.35 ? 2 : b > 0.12 ? 1 : 0, w = g.meta && g.meta.why;
        return { say: S('g.sp.me.' + lvl) + (w && lvl >= 1 ? ' ' + S('g.sp.whyKnown.' + w) : '') };
      }
      case 'why_rest': case 'why_adventure': case 'why_build': case 'why_friends': case 'why_beauty': {
        const w = k.slice(4);
        if (g.meta && !g.meta.guest) g.meta.why = w;
        a.asked = null;
        if (d) up(d.W, 'you', 0.05);   // (you told them something of yourself)
        if (w === 'rest' || w === 'beauty') { const fp = bestPlace(); if (fp && fp[3] > 0.01) { a.asked = 'place'; a.askedT = V.time; a.askedPlace = fp; return { say: S('g.sp.why.' + w) + ' ' + S('g.sp.whyOfferPlace') }; } }
        if (w === 'build' && !a.kid) { a.asked = 'show'; a.askedT = V.time; }
        return { say: S('g.sp.why.' + w) };
      }
      case 'feel_sad': {
        if (d) up(d.W, 'you', 0.03);
        if (bond(a) > 0.4 || a.kid) { SG.hugAct(V, a); V.hearts(a); }
        return { say: S(bond(a) > 0.4 ? 'g.sp.sadFond' : 'g.sp.sad') };
      }
      case 'feel_happy': up(d, 'm', 0.04); warm('happy'); a.expr = 'joy'; a.exprT = 2; return { say: S('g.sp.happy') };
      case 'compliment': up(d, 'm', 0.05); if (d) up(d.W, 'you', 0.03); warm('compliment'); a.expr = 'joy'; a.exprT = 2.2; return { say: S('g.sp.compliment') };
      case 'love': {
        const b = bond(a);
        if (d) up(d.W, 'you', 0.02);
        a.expr = 'joy'; a.exprT = 2;
        return { say: S(a.kid ? 'g.sp.loveKid' : b > 0.55 ? 'g.sp.loveHigh' : b > 0.25 ? 'g.sp.loveMid' : 'g.sp.loveLow') };
      }
      case 'hug': {
        if (bond(a) > 0.45 || (a.kid && bond(a) > 0.3) || (d && d.m < 0.35 && bond(a) > 0.2)) {
          SG.hugAct(V, a); V.hearts(a);
          if (d) { up(d, 'm', d.m < 0.45 ? 0.1 : 0.04); up(d, 's', 0.08); up(d.W, 'you', 0.03); }
          warm('hug');
          return { say: S('g.sp.hugYes') };
        }
        a.waveT = 1.2;
        return { say: S('g.sp.hugNo') };
      }
      case 'comfort':
        if (d && d.m < 0.5) { up(d, 'm', 0.12); up(d.W, 'you', 0.05); warm('comfort'); return { say: S('g.sp.comforted') }; }
        return { say: S('g.sp.comfortFine') };
      case 'invite_walk': case 'invite_place': {
        if (d && d.e < 0.25) return { say: S('g.sp.walkTired') };
        if (d && d.m < 0.3 && bond(a) < 0.3) return { say: S('g.sp.walkLow') };
        if (d && bond(a) < 0.12 && (d.ext || 1) < 0.9) return { say: S('g.sp.walkShy') };
        if (a.role === 'ranger' && a.act && a.act.type === 'patrol') return { say: S('g.sp.walkDuty') };
        const pl = u.slots.place || null;
        SG.startWith(V, a, null, pl);
        return { say: pl ? S('g.sp.placeYes', { place: T('g.sp.place.' + pl) }) : S('g.sp.walkYes') };
      }
      case 'invite_eat': {
        if (d && d.f > 0.8) return { say: S('g.sp.eatFull') };
        if (d) { up(d, 'f', 0.3); up(d, 'm', 0.05); up(d, 's', 0.1); up(d.W, 'you', 0.06); }
        warm('eat');
        return { say: S('g.sp.eatYes') };
      }
      case 'invite_play': if (a.kid && d) { up(d, 'm', 0.06); up(d, 'n', 0.1); warm('play'); } return { say: S(a.kid ? 'g.sp.playYes' : 'g.sp.playAdult') };
      case 'offer_help': return { say: V.quest(a) };
      case 'give': {
        const h = g.player.inv && g.player.inv.held;
        if (!h) return { say: S('g.sp.giveNone') };
        const s = V.giveHeld ? V.giveHeld(a) : null;
        return { say: s || S('g.sp.thanks') };
      }
      case 'ask_help': return { say: S('g.sp.helpYou') };
      case 'joke': return { say: S('g.sp.joke') };
      case 'story': { SG.story = { a, i: 0, parts: S('g.sp.story').split('|').map((x) => x.trim()).filter(Boolean) }; return { say: SG.story.parts[0] || S('g.sp.unsure') }; }
      case 'more': {
        if (SG.story && SG.story.a === a && SG.story.i + 1 < SG.story.parts.length) { SG.story.i++; return { say: SG.story.parts[SG.story.i] }; }
        if (a.showing || (a.act && a.act.type === 'work')) return { say: SG.workNow(V, a) };
        return { say: S('g.sp.more') };
      }
      case 'show_work': return SG.show(V, a);
      case 'celebrate': return { say: SG.fest(g, a) };
      case 'busy': SG.spaceT = Math.max(SG.spaceT, V.time + 180); if (a.act && a.act.type === 'talk') a.act.len = a.act.t + 2; return { say: S('g.sp.busy') };
      case 'alone': SG.spaceT = Math.max(SG.spaceT, V.time + 300); V.setAct(a, { type: 'away', len: 4 }); return { say: S('g.sp.alone') };
      case 'rude': if (u.rude) return { say: SG.boundary(g, a, 'rude') }; return { say: S('g.sp.rudeSoft') };
      // v0.74 · what they know of building (src/shared/bauwissen.js) and a house of your own (wohnen.js)
      case 'ask_house': case 'ask_material': case 'ask_how_build': case 'ask_architecture': {
        const B = VR.Bauwissen, lang = (VR.I18N && VR.I18N.lang) || 'en'; if (!B) return { say: S('g.sp.unsure') };
        const key = LD && LD.k && B.PEOPLE[LD.k] ? LD.k : 'herz';
        if (k === 'ask_house') return { say: B.house(lang, key, PE && key !== 'herz' ? (de ? PE.de : PE.en) : '') };
        if (k === 'ask_material') return { say: B.material(lang, u.slots.mat || B.PEOPLE[key][Math.random() < 0.5 ? 0 : 1]) };
        if (k === 'ask_how_build') { SG.story = { a, i: 0, parts: B.steps(lang) }; return { say: SG.story.parts[0] }; }
        a.archI = ((a.archI === undefined ? Math.floor(Math.random() * B.WORLD.length) : a.archI) + 1) % B.WORLD.length;   // (asked again: another way of building)
        return { say: B.world(lang, a.archI) };
      }
      case 'want_buy_house': return VR.Wohnen ? VR.Wohnen.talk(g, a) : { say: S('g.sp.unsure') };
      case 'want_buy_car': return VR.Wohnen ? VR.Wohnen.carTalk(g, a) : { say: S('g.sp.unsure') };   // (v0.75: the dealer's cards)
      case 'yes': return { say: S('g.sp.yes') };
      case 'no': return { say: S('g.sp.no') };
      default: return { say: S(u.p > 0.3 && u.top ? 'g.sp.unsure' : 'g.sp.unknown') };
    }
  };
  // a hug (the talk act's hug pose, villages.js)
  SG.hugAct = function (V, a) { V.setAct(a, { type: 'talk', with: V.g.player, len: 6, hug: true }); };
  // they come with you (villages.js 'withYou': near you while you walk, leading to a place first when there is one)
  SG.startWith = function (V, a, spot, place) {
    let to = spot || null;
    if (!to && place) {
      const g = V.g, P = a.vil.plan;
      if (place === 'plaza' && P.plaza) to = [P.plaza.x, P.plaza.y, P.plaza.z];
      else if (place === 'lake' || place === 'river' || place === 'sea') { const wv = SG.water(g, a); if (wv) to = [wv.x, g.world.topAt(wv.x, wv.z) + 1, wv.z]; }
      else if (place === 'home' && a.vil.homes[a.p.home]) { const h = a.vil.homes[a.p.home]; to = h.outside || h.door || null; }
      else if (place === 'cafe' && a.vil.workOf.barista && a.vil.workOf.barista[0]) { const c = a.vil.workOf.barista[0]; to = c.door || c.inside || null; }
    }
    a.showing = null;
    V.setAct(a, { type: 'withYou', len: 600, to: to ? to.slice(0, 3) : null, wb0: VR.Waerme ? VR.Waerme.wb(a.dr) : 0 });
  };
  // what a worker does right now, in words (the builder: how far the house is)
  SG.workNow = function (V, a) {
    const st = a.vil.st, P = a.vil.plan;
    if (a.role === 'builder' && st.proj && P.lots[st.proj.lot]) { const lot = P.lots[st.proj.lot], pct = Math.round(100 * st.proj.i / Math.max(1, lot.ops.length)); return one('g.sp.workNow.builder', { pct }); }
    if (a.role === 'builder' && st.repairs && st.repairs.length) return one('g.sp.workNow.repair', { k: st.repairs.length });
    if (a.role === 'farmer' && P.farms && P.farms.length) return one('g.sp.workNow.farmer', { k: st.stats ? st.stats.harvest | 0 : 0 });
    // (a builder without a house to build, a farmer without fields: their lines need the numbers — the plain one then)
    const L = a.role === 'builder' || a.role === 'farmer' ? [] : TL('g.sp.workNow.' + a.role), job0 = VR.Folk && VR.Folk.roleTitle ? VR.Folk.roleTitle(a.role) : a.role;
    return L.length ? one('g.sp.workNow.' + a.role) : one('g.sp.workNow.any', { job: VR.I18N && VR.I18N.lang === 'de' ? job0 : String(job0).toLowerCase() });
  };
  // "show me": they go to their work and do it while you watch, telling you about it a line at a time (villages.js keeps
  // them at it while the showing lasts — act 'work' with a.showing)
  SG.show = function (V, a) {
    if (a.kid) return { say: one('g.sp.showKid', { n: a.p.name }) };
    const L = TL('g.sp.work.' + a.role).length ? TL('g.sp.work.' + a.role) : TL('g.sp.work.any');
    a.showing = { lines: L.slice(), i: 0, next: 6, until: V.time + 75 };
    if (!a.act || a.act.type !== 'work') V.setAct(a, { type: 'work' });
    return { say: one('g.sp.showStart', { n: a.p.name }) };
  };
  // the showing's next line, every 8 s while you watch (within 20 blocks); then a last word
  SG.showStep = function (V, a, dt) {
    const s = a.showing; if (!s) return;
    const g = V.g, near = d2(a, g.player.pos) < 20 * 20, L = SG.myLang();
    if (V.time > s.until || !near) { a.showing = null; if (near) SG.say(g, a, SG.inLang(L, () => one('g.sp.showEnd', { p: pname(g) })), V.talking === a, L); return; }
    s.next -= dt;
    if (s.next > 0 || a.bubble) return;
    s.next = 8;
    const line = s.i === 1 ? SG.inLang(L, () => SG.workNow(V, a)) : s.lines[s.i % Math.max(1, s.lines.length)];
    s.i++;
    if (line) SG.say(g, a, line, V.talking === a, L);
    if (s.i > Math.max(3, s.lines.length + 1)) s.until = Math.min(s.until, V.time + 6);
  };
  // the festival asked for in words (or the talk window's button): wunschfest.js, paid in warmth — in the talk's language
  SG.fest = function (g, a) {
    return SG.inLang(SG.myLang(), () => {
      const WF = VR.Wunschfest; if (!WF) return one('g.sp.unsure');
      const r = WF.start(g, a.vil);
      if (r === 'poor') return one('g.wfest.need', { c: WF.COST, n: VR.Waerme ? VR.Waerme.have(g) : 0 });
      if (r === 'busy' || r === 'none') return one(r === 'busy' ? 'g.wfest.busy' : 'g.wfest.noPlaza');
      a.expr = 'joy'; a.exprT = 2.5;
      return one('g.wfest.' + r, { p: pname(g) });
    });
  };
})(VR);
