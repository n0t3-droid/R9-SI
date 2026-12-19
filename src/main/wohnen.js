// ============================================================================
// Wohnen · a house of your own, like in real life (v0.74). Ask anyone for a house — in any of the 13 languages: they show
// you three houses of the catalogue (blueprints.js) as cards in the talk: the name, the plot, the price. The price is in
// Heliataler in an Abenteuer world, in emeralds in a world without it, a gift in Kreativ; the neighbours help — the
// better the village knows you (its friendship, the hearts of the talk), the less it costs, up to 30 %. Bought, you hold
// its plan: choose the spot anywhere (the plan's preview), R turns it, F the façade, right click — the builders build it
// (baustelle.js). When it stands it is your home: a waypoint on the map, and the neighbours come to welcome you.
//   offers(g, vil)        three [{ i, name, lot, base, disc, price }] — the same in a village all day
//   currency(g)           'free' · 'taler' · 'emerald'         have(g)  what you have of it
//   buy(g, vil, offer)    → { ok, why, n } paid, a deed for house i, its plan in your hands
//   deedOf(g, i)          a bought house waiting for its spot (blueprints.js lets you build it in any mode)
//   placed(g, i, at, name, site)   the deed used, the home kept; the welcome when its site is done
//   undone(g, site) · refund(g, home)  a build stopped or taken back: the deed (and the plan) come back
//   talk(g, a)            the answer to "I want to buy a house" (sprache_game.js): the line and the cards
//   carOffers · buyCar · carTalk   v0.75: a car the same way — three cards, bought it stands in front of you (autos.js)
// ============================================================================
(function (VR) {
  'use strict';
  const T = (k, v, fb) => (VR.I18N ? VR.I18N.t(k, v, fb) : (fb !== undefined ? fb : k)), TL = (k) => (VR.I18N && VR.I18N.list ? VR.I18N.list(k) : []);
  const W = VR.Wohnen = {};
  W.DISC_MAX = 30; W.EMERALD = 8;   // (a price in emeralds: a Heliataler price ÷ 8)
  const pick = (k, v) => { const L = TL(k); let s = L.length ? L[Math.floor(Math.random() * L.length)] : T(k, null, ''); for (const q in v || {}) s = s.split('{' + q + '}').join(v[q]); return s; };
  const SGL = () => VR.SpracheGame;
  const inL = (fn) => { const S = SGL(); return S && S.inLang ? S.inLang(S.myLang(), fn) : fn(); };
  const cat = () => { const VG = VR.VillageGen; return VG && VG.plan2 ? VG.plan2.CATALOGUE : []; };
  const hash = (a, b) => { let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; return (h ^ (h >>> 12)) >>> 0; };
  const pname = (g) => { const n = g.settings && g.settings.playerName; return n && String(n).trim() ? String(n).trim().slice(0, 24) : T('g.talk.traveler'); };

  // ---------------------------------------------------------------- money
  W.currency = function (g) {
    if (g.player && g.player.creative) return 'free';
    const A = VR.Adventure; if (A && A.on && A.on() && A.rec && A.rec.me) return 'taler';
    return 'emerald';
  };
  W.have = function (g) {
    const c = W.currency(g);
    if (c === 'taler') return VR.Adventure.rec.me.taler | 0;
    if (c === 'emerald') return g.player && g.player.inv ? g.player.inv.count('emerald') : 0;
    return Infinity;
  };
  const amount = (g, price) => (W.currency(g) === 'emerald' ? Math.max(1, Math.ceil(price / W.EMERALD)) : W.currency(g) === 'free' ? 0 : price);
  const pay = function (g, n) {
    const c = W.currency(g);
    if (c === 'free') return true;
    if (c === 'taler') return !!(VR.Adv && VR.Adv.pay && VR.Adv.pay(VR.Adventure.rec.me, n));
    const inv = g.player && g.player.inv; if (!inv || inv.count('emerald') < n) return false;
    inv.remove('emerald', n); return true;
  };

  // ---------------------------------------------------------------- the offers
  // the plot's size makes the price (40 + 0.6 a block of plot); the neighbours' help: 1.5 % a heart of the village's
  // friendship (its rep), up to 30 %
  W.priceOf = function (c, vil) {
    const area = c.lot[0] * c.lot[1], base = Math.round((40 + 0.6 * area) * (c.special ? 1.5 : 1));
    const disc = Math.max(0, Math.min(W.DISC_MAX, Math.round(1.5 * ((vil && vil.st && vil.st.rep) || 0))));
    return { base, disc, price: Math.round(base * (1 - disc / 100)) };
  };
  // three houses: one from each third of the catalogue by size (small, middle, large), chosen by the village and the day
  W.offers = function (g, vil) {
    const C = cat(); if (!C.length) return [];
    const idx = C.map((c, i) => i).sort((x, y) => C[x].lot[0] * C[x].lot[1] - C[y].lot[0] * C[y].lot[1]);
    const day = g.env ? g.env.day | 0 : 0, seed = vil && vil.plan ? vil.plan.seed | 0 : 7, out = [];
    for (let k = 0; k < 3; k++) {
      const a = Math.floor(k * idx.length / 3), b = Math.max(a + 1, Math.floor((k + 1) * idx.length / 3));
      const i = idx[a + hash(seed + k * 31, day) % (b - a)], c = C[i];
      out.push(Object.assign({ i, name: c.name, lot: c.lot.slice(0, 2) }, W.priceOf(c, vil)));
    }
    return out;
  };

  // ---------------------------------------------------------------- buying
  const meta = (g) => g.meta || (g.meta = {});
  W.deedOf = (g, i) => ((meta(g).deeds || {})[i] | 0) > 0;
  W.buy = function (g, vil, o) {
    const n = amount(g, o.price);
    if (W.have(g) < n) return { ok: false, why: 'poor', n: n - W.have(g) };
    if (!pay(g, n)) return { ok: false, why: 'poor', n };
    const M = meta(g), D = M.deeds || (M.deeds = {});
    D[o.i] = (D[o.i] | 0) + 1;
    (M.bought || (M.bought = [])).push({ i: o.i, price: n, cur: W.currency(g), vil: vil ? vil.id : null, day: g.env ? g.env.day | 0 : 0 });
    const inv = g.player && g.player.inv, id = 'blueprint_' + o.i;
    if (inv && VR.ITEMS && VR.ITEMS[id] && !inv.count(id)) inv.add(id, 1);
    if (g.audio && g.audio.play) g.audio.play('levelup');
    if (g.ui && g.ui.hint) g.ui.hint(T('g.wohnen.how'), 6000);
    return { ok: true, n };
  };
  // the plan was put down (blueprints.js build): the deed is used, the home kept; the welcome when it stands
  W.wait = [];
  W.placed = function (g, i, at, name, site) {
    const M = meta(g), D = M.deeds || (M.deeds = {});
    D[i] = Math.max(0, (D[i] | 0) - 1);
    // the plan is used up with the last deed (outside creative it builds nothing more; a refund gives it back)
    const inv = g.player && g.player.inv, pid = 'blueprint_' + i;
    if (!D[i] && inv && !g.player.creative && inv.count && inv.count(pid) > 0 && inv.remove) inv.remove(pid, 1);
    const x = Math.round((at.x0 + at.x1) / 2), z = Math.round((at.z0 + at.z1) / 2), home = { i, name, x, y: at.F, z, day: g.env ? g.env.day | 0 : 0 };
    (M.homes || (M.homes = [])).push(home);
    if (site) BY.set(site, home);
    if (site && (site.phase === 'earth' || site.phase === 'build')) W.wait.push({ site, home }); else W.welcome(g, home);
  };
  // the site of each home (only while this session knows it): Z takes a standing house back → the deed returns
  const BY = new WeakMap();
  const doneSite = (s) => s.phase === 'done' || (s.phase === 'gone' && !!s.list && s.at >= s.list.length);
  // a build stopped or taken back: the deed is yours again (and the plan in hand), the home no longer kept
  W.refund = function (g, home) {
    const M = meta(g), D = M.deeds || (M.deeds = {}), H = M.homes || [];
    const k = H.indexOf(home); if (k < 0) return false;
    H.splice(k, 1); D[home.i] = (D[home.i] | 0) + 1;
    const inv = g.player && g.player.inv, id = 'blueprint_' + home.i;
    if (inv && VR.ITEMS && VR.ITEMS[id] && !inv.count(id)) inv.add(id, 1);
    if (g.ui && g.ui.hint) g.ui.hint(T('g.wohnen.back', { name: home.name }), 5000);
    return true;
  };
  // baustelle.js onUndone: Z / undo took a site back (running or standing)
  W.undone = function (g, site) {
    const home = BY.get(site); if (!home) return;
    BY.delete(site);
    for (let k = W.wait.length - 1; k >= 0; k--) if (W.wait[k].site === site) W.wait.splice(k, 1);
    W.refund(g, home);
  };
  W.welcome = function (g, home) {
    if (home.welcomed) return; home.welcomed = 1;
    const wp = T('g.wohnen.wp');
    if (g.gadgets && g.gadgets.addWaypoint) { try { g.gadgets.addWaypoint(home.x, home.y + 1, home.z, wp); } catch (e) { /* no map */ } }
    if (g.ui && g.ui.hint) g.ui.hint(T('g.wohnen.homeHint', { name: home.name, wp }), 7000);
    // the neighbours: everyone near feels it (a little closer to you); the nearest awake one comes and says so
    const V = g.villages; if (!V || !V.agents) return;
    let best = null, bd = 40 * 40;
    for (const a of V.agents) {
      const d2 = (a.pos[0] - home.x) ** 2 + (a.pos[2] - home.z) ** 2; if (d2 > 90 * 90) continue;
      if (a.dr) a.dr.W.you = Math.min(1, (a.dr.W.you || 0) + 0.04);
      if (a.pose !== 'sleep' && !a.kid && d2 < bd) { bd = d2; best = a; }
    }
    if (best) {
      const S = SGL(), L = S ? S.myLang() : null, line = inL(() => pick('g.wohnen.neighbour', { p: pname(g) }));
      best.lookAt = [g.player.pos[0], g.player.pos[1] + 1.5, g.player.pos[2]]; best.waveT = 1.4;
      if (S) S.say(g, best, line, false, L); else best.say(line, 4);
      if (V.hearts) V.hearts(best);
    }
  };
  W.tick = function (g) {
    // (after a reload the site is no longer known here: a home not yet welcomed is welcomed once the world has been up a while)
    if (!W.wait.length) { const H = g.meta && g.meta.homes; if (H && H.length && (W.up = (W.up || 0) + 1) === 600) for (const h of H) if (!h.welcomed) W.welcome(g, h); return; }
    for (let k = W.wait.length - 1; k >= 0; k--) {
      const w = W.wait[k], ph = w.site.phase; if (ph === 'earth' || ph === 'build') continue;
      W.wait.splice(k, 1);
      if (doneSite(w.site)) W.welcome(g, w.home); else { BY.delete(w.site); W.refund(g, w.home); }   // (cancel / lost: stopped before it stood)
    }
  };

  // ---------------------------------------------------------------- in the talk: the line and the cards
  W.price = function (g, o) {
    const c = W.currency(g);
    if (c === 'free') return T('g.wohnen.free');
    return T('g.wohnen.price', { n: amount(g, o.price).toLocaleString(), cur: T(c === 'taler' ? 'g.wohnen.taler' : 'g.wohnen.emerald') });
  };
  // a card in the talk window (villages.js chatCard): the house, its plot, its price, a button to buy it
  W.card = function (g, a, o) {
    if (typeof document === 'undefined') return null;
    const d = document.createElement('div'); d.className = 'msg them card'; d.dir = 'auto';
    const b = document.createElement('b'); b.textContent = '🏠 ' + o.name; d.appendChild(b);
    const m = document.createElement('div'); m.className = 'cmeta';
    m.textContent = T('g.wohnen.plot', { w: o.lot[0], d: o.lot[1] }) + ' · ' + W.price(g, o) + (o.disc > 0 && W.currency(g) !== 'free' ? ' · ' + T('g.wohnen.discount', { d: o.disc }) : '');
    d.appendChild(m);
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn small cbuy'; btn.textContent = T('g.wohnen.buy');
    btn.onclick = () => {
      if (btn.disabled) return;
      const r = W.buy(g, a.vil, o), V = g.villages, S = SGL(), L = S ? S.myLang() : null;
      const line = inL(() => (r.ok ? pick('g.wohnen.bought') : pick('g.wohnen.poor', { n: r.n.toLocaleString(), cur: T(W.currency(g) === 'taler' ? 'g.wohnen.taler' : 'g.wohnen.emerald') })));
      if (r.ok) { btn.disabled = true; btn.textContent = inL(() => T('g.wohnen.boughtTag')); d.classList.add('sold'); }
      if (S) S.say(g, a, line, true, L); else if (V && V.talkText) V.talkText(line);
    };
    d.appendChild(btn);
    return d;
  };
  // ---------------------------------------------------------------- a car of your own (v0.75, autos.js)
  // Ask for a car like for a house: three cars as cards — a Kompakt, a Kombi, a Geländewagen, each in the paint of the day
  // — priced like a house (the neighbours help up to 30 %), paid the same way. Bought, it stands in front of you.
  W.CARS = [{ style: 'kompakt', base: 180, seats: 4, top: 100 }, { style: 'kombi', base: 240, seats: 5, top: 108 }, { style: 'gelaende', base: 320, seats: 5, top: 108 }];
  const PAINTS = ['red', 'blue', 'white', 'silver', 'black', 'green', 'yellow', 'orange'];
  W.carOffers = function (g, vil) {
    const day = g.env ? g.env.day | 0 : 0, seed = vil && vil.plan ? vil.plan.seed | 0 : 7, P = VR.CAR_PAINTS || PAINTS;
    const disc = Math.max(0, Math.min(W.DISC_MAX, Math.round(1.5 * ((vil && vil.st && vil.st.rep) || 0))));
    return W.CARS.map((c, k) => ({ car: true, style: c.style, seats: c.seats, top: c.top, paint: P[hash(seed + k * 17 + 5, day) % P.length], base: c.base, disc, price: Math.round(c.base * (1 - disc / 100)) }));
  };
  // where a bought car appears: on the ground in front of you (else beside you, else behind), facing your way
  W.placeCar = function (g, o) {
    const A = g.autos, p = g.player, AU = VR.Autos;
    if (!A || !p || !AU) return null;
    const kind = AU.kindOf(o.style, o.paint), w = g.world;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    for (const [f, r] of [[4.5, 0], [4.5, 2.6], [4.5, -2.6], [0, 3.6], [0, -3.6], [-4.5, 0], [7, 0]]) {
      const x = p.pos[0] + fx * f + rx * r, z = p.pos[2] + fz * f + rz * r, q = AU.ground(w, x, p.pos[1] + 1.2, z, {});
      if (q.h === null || q.water || Math.abs(q.h - p.pos[1]) > 2.5) continue;
      const c = A.spawn(x, q.h + 0.02, z, p.yaw, kind);
      if (A.probe(c, x, z, p.yaw, q.h).room) return c;
      A.cars.splice(A.cars.indexOf(c), 1);
    }
    return A.spawn(p.pos[0] + fx * 4.5, p.pos[1], p.pos[2] + fz * 4.5, p.yaw, kind);   // (somewhere near, at least)
  };
  W.buyCar = function (g, vil, o) {
    const n = amount(g, o.price);
    if (W.have(g) < n) return { ok: false, why: 'poor', n: n - W.have(g) };
    if (!pay(g, n)) return { ok: false, why: 'poor', n };
    (meta(g).cars || (meta(g).cars = [])).push({ style: o.style, paint: o.paint, price: n, cur: W.currency(g), vil: vil ? vil.id : null, day: g.env ? g.env.day | 0 : 0 });
    const car = W.placeCar(g, o);
    if (g.audio && g.audio.play) g.audio.play('levelup');
    if (g.ui && g.ui.hint) g.ui.hint(T('g.wohnen.carHere'), 6500);
    return { ok: true, n, car };
  };
  W.carCard = function (g, a, o) {
    if (typeof document === 'undefined') return null;
    const d = document.createElement('div'); d.className = 'msg them card'; d.dir = 'auto';
    const b = document.createElement('b'); b.textContent = '🚗 ' + T('g.wohnen.car.' + o.style); d.appendChild(b);
    const sw = document.createElement('span'); sw.className = 'cpaint'; const hx = (VR.CAR_PAINT_HEX || {})[o.paint];
    if (hx !== undefined) sw.style.background = '#' + hx.toString(16).padStart(6, '0'); b.appendChild(sw);   // (the paint beside the name)
    const m = document.createElement('div'); m.className = 'cmeta';
    m.textContent = T('g.wohnen.carMeta', { n: o.seats, v: o.top }) + ' · ' + W.price(g, o) + (o.disc > 0 && W.currency(g) !== 'free' ? ' · ' + T('g.wohnen.discount', { d: o.disc }) : '');
    d.appendChild(m);
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn small cbuy'; btn.textContent = T('g.wohnen.buy');
    btn.onclick = () => {
      if (btn.disabled) return;
      const r = W.buyCar(g, a.vil, o), V = g.villages, S = SGL(), L = S ? S.myLang() : null;
      const line = inL(() => (r.ok ? pick('g.wohnen.carBought') : pick('g.wohnen.poor', { n: r.n.toLocaleString(), cur: T(W.currency(g) === 'taler' ? 'g.wohnen.taler' : 'g.wohnen.emerald') })));
      if (r.ok) { btn.disabled = true; btn.textContent = inL(() => T('g.wohnen.boughtTag')); d.classList.add('sold'); }
      if (S) S.say(g, a, line, true, L); else if (V && V.talkText) V.talkText(line);
    };
    d.appendChild(btn);
    return d;
  };
  // "I want to buy a car": the line and three cards, as for a house
  W.carTalk = function (g, a) {
    const V = g.villages, offers = W.carOffers(g, a.vil);
    const line = pick(W.currency(g) === 'free' ? 'g.wohnen.carOffersFree' : 'g.wohnen.carOffers');
    const cards = offers.map((o) => W.carCard(g, a, o)).filter(Boolean);
    const post = () => { if (V && V.chatCard) for (const c of cards) V.chatCard(c); };
    if (V && V.talking === a) return { say: line, after: post };
    if (V && V.openTalk && typeof document !== 'undefined') { V.openTalk(a); V.talkText(line); post(); }
    return { say: line };
  };

  // "I want to buy a house": in the talk window the line and three cards; in the world the talk window opens for it
  W.talk = function (g, a) {
    const V = g.villages, offers = W.offers(g, a.vil);
    const line = pick(W.currency(g) === 'free' ? 'g.wohnen.offersFree' : 'g.wohnen.offers');
    if (!offers.length) return { say: pick('g.sp.unsure') };
    // (the cards in the talk's language, like the line: made now, posted after the line)
    const cards = offers.map((o) => W.card(g, a, o)).filter(Boolean);
    const post = () => { if (V && V.chatCard) for (const c of cards) V.chatCard(c); };
    if (V && V.talking === a) return { say: line, after: post };
    if (V && V.openTalk && typeof document !== 'undefined') { V.openTalk(a); V.talkText(line); post(); }
    return { say: line };
  };
})(VR);
