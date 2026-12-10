// v0.74 · Wohnen: what the people know of building (src/shared/bauwissen.js) and a house of your own (src/main/wohnen.js)
//  a · the knowledge in all 13 languages: every material, every people's way of building, the five steps, the ten ways of
//      the world — whole sentences, no gap ({…}), no "undefined", the material's own name in it
//  b · the material a line names is found, in every language (and German or English words in another language's line)
//  c · the language AI knows the five new meanings: fresh sentences in German and English (90 % or more), and a few in
//      the other languages
//  d · the market: three offers, small · middle · large, the same all day in a village; the price from the plot, the
//      neighbours' help up to 30 %; Kreativ a gift, Abenteuer Heliataler, otherwise emeralds (a price ÷ 8)
//  e · buying: paid once, a deed and the plan in your hands; too little is refused and costs nothing; the plan put down
//      uses the deed and keeps the home, its welcome when the site stands (the neighbours closer, one says so)
//  f · the talks answer the five meanings in all 13 languages, without a gap or a raw key
//  g · a build stopped or taken back: the deed comes back, no home kept, nobody welcomes you
//  h · v0.75 · a car of your own: the language AI knows "I want to buy a car" in all 13 languages; three cars
//      (Kompakt · Kombi · Geländewagen) priced like a house, the same all day; bought, it stands in front of you
//   node test/wohnen.js
'use strict';
global.self = global;
const VR = require('./load_shared.js');
global.VR = VR;
for (const f of ['i18n', 'lang_en', 'lang_de']) require('../src/main/' + f + '.js');
require('../src/shared/sprache.js'); require('../src/shared/sprache_model.js'); require('../src/shared/bauwissen.js');
for (const f of ['waerme', 'wunschfest', 'sprache_la', 'sprache_lb', 'sprache_lc', 'sprache_ld', 'sprache_le', 'sprache_lf', 'sprache_game', 'wohnen']) require('../src/main/' + f + '.js');
const S = VR.Sprache, SG = VR.SpracheGame, B = VR.Bauwissen, WO = VR.Wohnen, I = VR.I18N;
let fails = 0;
const check = (ok, msg, info) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (info !== undefined ? '  (' + info + ')' : '')); };
const LANGS = I.langs.map((l) => l[0]);
console.log('wohnen');

// ---- a · the knowledge
{
  const bad = []; let n = 0;
  const ok = (s) => typeof s === 'string' && s.length > 8 && !/[{}]|undefined|null/.test(s);
  for (const L of LANGS) {
    const T = B.L[L]; if (!T) { bad.push(L + ' missing'); continue; }
    for (const k of ['m', 'o', 'qp', 'qn', 'u', 'why', 'st', 'w', 'f']) if (!T[k]) bad.push(L + ' ' + k);
    for (const id of B.MATS) { const s = B.material(L, id); n++; if (!ok(s) || s.indexOf(T.m[id]) < 0) bad.push(L + ' material ' + id + ': ' + s); }
    for (const key in B.PEOPLE) { const s = B.house(L, key, key === 'herz' ? '' : 'Wellari'); n++; if (!ok(s)) bad.push(L + ' house ' + key + ': ' + s); }
    const st = B.steps(L); n += st.length; if (st.length !== 5 || !st.every(ok)) bad.push(L + ' steps');
    for (let i = 0; i < B.WORLD.length; i++) { const s = B.world(L, i); n++; if (!ok(s)) bad.push(L + ' world ' + i + ': ' + s); }
    for (const q of [T.qp, T.qn]) if (q.length !== B.Q.length) bad.push(L + ' qualities');
  }
  check(!bad.length, 'a · building knowledge in 13 languages, whole sentences', bad.length ? bad.slice(0, 4).join(' | ') : n + ' sentences · e.g. ' + B.material('de', 'wood'));
}

// ---- b · the material a line names
{
  const tries = [['de', 'wofür ist lehm gut', 'clay'], ['en', 'what about roof tiles', 'tiles'], ['fr', 'à quoi sert la pierre', 'stone'], ['es', '¿para qué sirve el bambú?', 'bamboo'], ['it', 'il vetro tiene caldo?', 'glass'],
    ['pt', 'o betão é caro', 'concrete'], ['nl', 'is leisteen goed', 'slate'], ['pl', 'czy stal jest droga', 'steel'], ['tr', 'mermer pahalı mı', 'marble'], ['ru', 'для чего хорошо дерево', 'wood'],
    ['ar', 'ما فائدة الخشب', 'wood'], ['zh', '石头有什么好处', 'stone'], ['ja', '竹は何に向いてるの', 'bamboo'], ['fr', 'et le wood alors', 'wood'], ['de', 'wie gut ist kupfer', 'copper']];
  const miss = tries.filter(([L, t, id]) => B.matIn(L, t) !== id).map(([L, t, id]) => L + ': ' + t + ' → ' + B.matIn(L, t) + ' (' + id + ')');
  check(!miss.length, 'b · the material a line names is found in every language', miss.length ? miss.join(' | ') : tries.length + ' lines');
}

// ---- c · the five meanings
{
  const FRESH = [['sag mal, woraus ist euer dach', 'ask_house'], ['was hältst du von stroh als dach', 'ask_material'], ['wie fängt man an, ein haus zu bauen', 'ask_how_build'], ['ich würde gern hier ein häuschen kaufen', 'want_buy_house'],
    ['wie bauen die leute in japan', 'ask_architecture'], ['who made your house', 'ask_house'], ['is marble a good material', 'ask_material'], ['how would i build my own house', 'ask_how_build'], ['i would love to buy a home here', 'want_buy_house'],
    ['what are the most beautiful buildings in the world', 'ask_architecture'], ['ist euer haus aus holz', 'ask_house'], ['what is better for walls, brick or clay', 'ask_material']];
  const OTHER = [['je cherche une maison à acheter', 'want_buy_house'], ['¿cuánto cuesta una casa aquí?', 'want_buy_house'], ['как вы строите дома', 'ask_house'], ['家の建て方を知りたい', 'ask_how_build'], ['你们的房子是用什么盖的', 'ask_house'], ['ahşap ev iyi midir', 'ask_material']];
  const sc = (set) => set.filter(([t, w]) => S.understand(t).intent === w).length;
  const f = sc(FRESH), o = sc(OTHER), miss = FRESH.concat(OTHER).filter(([t, w]) => S.understand(t).intent !== w).map(([t]) => t + ' → ' + S.understand(t).intent);
  check(f / FRESH.length >= 0.9 && o / OTHER.length >= 0.66, 'c · the language AI knows the five new meanings', 'German/English ' + f + ' / ' + FRESH.length + ', other languages ' + o + ' / ' + OTHER.length + (miss.length ? ' · missed: ' + miss.slice(0, 4).join(' | ') : ''));
}

// ---- a village and a game for the market and the talks
const mkG = (opts) => {
  opts = opts || {};
  const slots = [{ id: 'emerald', n: opts.emeralds || 0 }];
  const inv = { slots, held: null, count(id) { let c = 0; for (const s of slots) if (s && s.id === id) c += s.n; return c; }, remove(id, n) { for (const s of slots) if (s.id === id) { const k = Math.min(s.n, n); s.n -= k; n -= k; } }, add(id, n) { slots.push({ id, n }); } };
  const g = { player: { pos: [0, 64, 0], inv, creative: !!opts.creative }, settings: { playerName: 'Tester' }, meta: {}, env: { day: 3, timeOfDay: 6000 }, audio: { play() {} }, ui: { hint(t) { g.hinted = t; } },
    gadgets: { addWaypoint(x, y, z, name) { g.wp = [x, y, z, name]; } }, world: { col: () => null, topAt: () => 64, getBlock: () => 0 }, entities: { mobs: [] } };
  const V = { g, time: 100, agents: [], talking: null, known: new Map(), howLine: () => 'gut', chatLine: () => 'schön', dreamLine: () => 'helfen', aboutVillage: () => 'Luwai', relation: () => 'partner', quest: () => 'Brot', hearts() { V.h = (V.h || 0) + 1; },
    compass: () => I.t('g.dir.n'), waterNear: () => null, setAct: (a, act) => { a.act = act; }, giveHeld: () => 'Danke', endWith: () => {}, talkText(s) { V.said = s; }, near: () => true };
  g.villages = V;
  const vil = { id: 'v1', name: 'Luwai', people: [], fams: [{ surname: 'Animahenu', members: [] }], plan: { seed: 4242, plaza: { x: 10, y: 64, z: 10 }, farms: [], lots: [], land: opts.land ? { k: opts.land, name: 'Ostwind' } : null }, st: { rep: opts.rep || 0, built: [] }, homes: [{ door: [5, 64, 5] }], workOf: {}, agents: [] };
  for (let i = 0; i < 3; i++) {
    const p = { name: ['Mira', 'Jon', 'Ida'][i], seed: 1000 + i * 77, years: 30 + i, likes: 'stars', fam: 0, home: 0, idx: i, id: 'p' + i, trait: 'kind', age: 'adult' };
    vil.people.push(p); vil.fams[0].members.push(p);
    const d = VR.Drives.fresh(p.seed); VR.Purpose.init(d, 'builder', p.seed, false, 'kind');
    const a = { p, vil, pos: [4 + i, 64, 4], dr: d, role: 'builder', kid: false, elder: false, act: null, pose: 'stand', say(t) { this.said = t; this.bubble = { text: t, t: 2 }; } };
    vil.agents.push(a); V.agents.push(a);
  }
  V.known.set('v1', vil);
  return { g, V, vil };
};

// ---- d · the market
{
  const { g, vil } = mkG(), C = VR.VillageGen.plan2.CATALOGUE;
  const o1 = WO.offers(g, vil), o2 = WO.offers(g, vil), area = (o) => o.lot[0] * o.lot[1];
  g.env.day = 4; const o3 = WO.offers(g, vil);
  const p0 = WO.priceOf({ lot: [20, 30] }, { st: { rep: 0 } }), p1 = WO.priceOf({ lot: [20, 30] }, { st: { rep: 10 } }), p2 = WO.priceOf({ lot: [20, 30] }, { st: { rep: 99 } });
  const cur = [mkG({ creative: true }).g, mkG().g].map(WO.currency);
  VR.Adventure = { on: () => true, rec: { me: { taler: 500 } } }; const curA = WO.currency(mkG().g); delete VR.Adventure;
  check(o1.length === 3 && JSON.stringify(o1) === JSON.stringify(o2) && area(o1[0]) <= area(o1[1]) && area(o1[1]) <= area(o1[2]) && o1.every((o) => C[o.i] && o.price > 0) && Array.isArray(o3) && p0.price === 400 && p1.disc === 15 && p1.price === 340 && p2.disc === 30 && cur.join() === 'free,emerald' && curA === 'taler',
    'd · three offers by size, the same all day; the price from the plot, the neighbours help up to 30 %; gift · emeralds · Heliataler', o1.map((o) => o.name + ' ' + o.lot.join('×') + ' ' + o.price).join(' · ') + ' · 20×30: ' + p0.price + ' / ' + p1.price + ' (−15 %) / −' + p2.disc + ' % max');
}

// ---- e · buying, placing, the welcome
{
  const { g, V, vil } = mkG({ emeralds: 100 }), o = WO.offers(g, vil)[0], need = Math.ceil(o.price / WO.EMERALD);
  const poorG = mkG({ emeralds: 1 }), rp = WO.buy(poorG.g, poorG.vil, o);
  const r = WO.buy(g, vil, o), left = g.player.inv.count('emerald'), deed = WO.deedOf(g, o.i), plan = g.player.inv.count('blueprint_' + o.i);
  const site = { phase: 'build' }, at = { x0: 20, x1: 30, z0: 40, z1: 50, F: 64 };
  vil.agents[0].pos = [26, 64, 46];
  const w0 = vil.agents[0].dr.W.you || 0;
  WO.placed(g, o.i, at, o.name, site);
  const used = !WO.deedOf(g, o.i) && g.player.inv.count('blueprint_' + o.i) === 0, waiting = WO.wait.length === 1 && !g.wp;   // (the plan is used up with the deed)
  site.phase = 'done'; WO.tick(g);
  const welcomed = !!g.wp && g.wp[0] === 25 && g.wp[2] === 45 && (vil.agents[0].dr.W.you || 0) > w0 && !!vil.agents[0].said && g.meta.homes.length === 1;
  check(!rp.ok && rp.why === 'poor' && poorG.g.player.inv.count('emerald') === 1 && r.ok && left === 100 - need && deed && plan === 1 && used && waiting && welcomed,
    'e · bought once (a deed, the plan in hand), too little refused; placed: the deed used, the welcome when it stands', 'paid ' + need + ' emeralds, left ' + left + ' · welcome: ' + vil.agents[0].said + ' · waypoint ' + (g.wp || []).join(','));
}

// ---- g · a build that is stopped (cancelled while it rises) or taken back (Z after it stands): the deed comes back,
// the home is no longer kept, nobody welcomes you to a house that is not there
{
  const { g, vil } = mkG({ emeralds: 200 }), o = WO.offers(g, vil)[0];
  WO.buy(g, vil, o); WO.wait.length = 0;
  const at = { x0: 20, x1: 30, z0: 40, z1: 50, F: 64 };
  // cancelled while building: phase 'cancel', then 'gone' (baustelle.js onUndone / lost)
  const s1 = { phase: 'build', at: 10, list: new Array(100) };
  WO.placed(g, o.i, at, o.name, s1);
  s1.phase = 'cancel'; WO.tick(g); s1.phase = 'gone'; WO.tick(g);
  const back1 = !!WO.deedOf(g, o.i) && g.player.inv.count('blueprint_' + o.i) === 1 && !(g.meta.homes || []).length && !g.wp && !WO.wait.length;
  // built, welcomed, then taken back (baustelle.js onUndone calls the siteUndone hook)
  const s2 = { phase: 'build', at: 0, list: new Array(100) };
  WO.placed(g, o.i, at, o.name, s2);
  s2.at = 100; s2.phase = 'done'; WO.tick(g);
  const welcomed = !!g.wp && (g.meta.homes || []).length === 1 && !WO.deedOf(g, o.i);
  WO.undone(g, s2);
  const back2 = !!WO.deedOf(g, o.i) && !(g.meta.homes || []).length;
  // a finished site that moves on to 'gone' before the tick (no celebration) still counts as done
  const s3 = { phase: 'build', at: 0, list: new Array(50) };
  WO.placed(g, o.i, at, o.name, s3); g.wp = null;
  s3.at = 50; s3.phase = 'gone'; WO.tick(g);
  const done3 = !!g.wp && (g.meta.homes || []).length === 1;
  check(back1 && welcomed && back2 && done3, 'g · stopped or taken back: the deed back, no home, no welcome; done-then-gone still welcomed', 'cancel ' + back1 + ' · welcome ' + welcomed + ' · undo ' + back2 + ' · gone ' + done3);
}

// ---- h · a car of your own (v0.75)
{
  const SAY = [['ich möchte ein auto kaufen', 'de'], ['wo kann ich hier einen wagen kaufen', 'de'], ['i would love to buy a car', 'en'], ['do you sell cars here', 'en'], ['je voudrais acheter une voiture', 'fr'], ['¿dónde puedo comprar un coche?', 'es'],
    ['vorrei comprare una macchina', 'it'], ['quero comprar um carro', 'pt'], ['ik wil een auto kopen', 'nl'], ['chcę kupić samochód', 'pl'], ['bir araba almak istiyorum', 'tr'], ['я хочу купить машину', 'ru'],
    ['أريد أن أشتري سيارة', 'ar'], ['我想买一辆车', 'zh'], ['車を買いたい', 'ja']];
  const miss = SAY.filter(([t]) => S.understand(t).intent !== 'want_buy_car').map(([t]) => t + ' → ' + S.understand(t).intent);
  const { g, vil } = mkG({ emeralds: 100 });
  vil.st.rep = 10;
  const o1 = WO.carOffers ? WO.carOffers(g, vil) : [], o2 = WO.carOffers ? WO.carOffers(g, vil) : [];
  const shape = o1.length === 3 && o1.map((o) => o.style).join() === 'kompakt,kombi,gelaende' && JSON.stringify(o1) === JSON.stringify(o2) && o1[0].disc === 15 && o1[0].price === 153;
  // buying: the car appears where you stand, facing your way; too little is refused and costs nothing
  const spawned = [];
  g.autos = { cars: spawned, spawn(x, y, z, yaw, kind) { const c = { pos: [x, y, z], yaw, kind }; spawned.push(c); return c; }, probe: () => ({ room: true }) };
  VR.Autos = VR.Autos || { kindOf: (st, pa) => 'car_' + st + '_' + pa, ground: () => ({ h: 64, water: false }) };
  g.player.yaw = 0;
  const poor = mkG({ emeralds: 1 }), rp = WO.buyCar ? WO.buyCar(poor.g, poor.vil, o1[2]) : { ok: true };
  const r = WO.buyCar ? WO.buyCar(g, vil, o1[1]) : { ok: false }, c = spawned[0];
  const placed = r.ok && c && c.kind === 'car_kombi_' + o1[1].paint && Math.abs(c.pos[2] - (g.player.pos[2] - 4.5)) < 0.01 && g.player.inv.count('emerald') === 100 - Math.ceil(o1[1].price / WO.EMERALD) && (g.meta.cars || []).length === 1;
  // the dealer answers in all 13 languages
  const bad = [];
  for (const L of LANGS) { const G2 = mkG({}); let rr = null; try { rr = SG.inLang(L, () => SG.reply(G2.V, G2.vil.agents[0], { intent: 'want_buy_car', p: 0.9, slots: {} })); } catch (e) { bad.push(L + ' threw ' + e.message); continue; } if (!rr || !rr.say || /[{}]|undefined/.test(rr.say) || /\bg\.[a-z]+\./.test(rr.say)) bad.push(L + ': ' + (rr && rr.say)); }
  for (const L of LANGS) for (const k of ['g.wohnen.carMeta', 'g.wohnen.car.kompakt', 'g.wohnen.car.kombi', 'g.wohnen.car.gelaende', 'g.wohnen.carBought']) { const t = SG.inLang(L, () => I.t(k, { n: 5, v: 108 })); if (!t || t === k || /[{}]/.test(t)) bad.push(L + ' ' + k + ': ' + t); }
  check(!miss.length && shape && !rp.ok && poor.g.player.inv.count('emerald') === 1 && placed && !bad.length, 'h · a car of your own: understood in 13 languages, three cars like a house, bought it stands in front of you',
    (miss.length ? 'not understood: ' + miss.slice(0, 3).join(' | ') + ' · ' : '') + o1.map((o) => o.style + ' ' + o.price + ' (' + o.paint + ')').join(' · ') + ' · ' + (r.ok ? 'paid ' + r.n + ' emeralds' : 'not bought') + (bad.length ? ' · ' + bad.slice(0, 3).join(' | ') : ''));
}

// ---- f · the talks answer the five meanings in 13 languages
{
  const bad = [];
  for (const L of LANGS) for (const k of ['ask_house', 'ask_material', 'ask_how_build', 'ask_architecture', 'want_buy_house']) {
    const { V, vil } = mkG({ land: 'aqua' }), a = vil.agents[0];
    const u = { intent: k, p: 0.9, top: k, second: null, slots: { mat: k === 'ask_material' ? 'stone' : null }, rude: 0 };
    let r = null; try { r = SG.inLang(L, () => SG.reply(V, a, u)); } catch (e) { bad.push(L + ' ' + k + ' threw ' + e.message); continue; }
    const s = r && r.say;
    if (!s || /[{}]|undefined/.test(s) || /\bg\.[a-z]+\./.test(s)) bad.push(L + ' ' + k + ': ' + s);
  }
  check(!bad.length, 'f · the five meanings answered in 13 languages', bad.length ? bad.slice(0, 4).join(' | ') : '5 × 13 · e.g. ' + SG.inLang('fr', () => SG.reply(mkG({ land: 'aqua' }).V, mkG({ land: 'aqua' }).vil.agents[0], { intent: 'ask_house', slots: {} }).say));
}
console.log(fails ? 'FAILED ' + fails : 'ALL OK');
process.exit(fails ? 1 : 0);
