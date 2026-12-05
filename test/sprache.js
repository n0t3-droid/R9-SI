// v0.72 · Sprache (src/shared/sprache.js + sprache_model.js) — the people's own language AI — and the talks it drives
// (src/main/sprache_game.js), warmth (src/main/waerme.js), the festival for you (src/main/wunschfest.js).
//  a · it understands sentences written for this test (not in the corpus): 80 % or more right, German and English each
//  b · what is not about their world is not understood (unknown), mostly
//  c · kindness: hate and aimed insults are caught (and called 'rude' whatever the network says), kind and harmless
//      lines are not ("kopf hoch", "ich bin so dumm heute", "this game is stupid")
//  d · the slots: the place, the food, a name of the village (a letter off allowed)
//  e · fast and small: one sentence under half a millisecond on average, the model under 300 KB
//  f · every meaning gets an answer in German and in English: a line without a gap ({…}) or a raw key
//  g · warmth is the good done: a hungry one fed ≈ 9, nothing when nothing changes, at most 30 a day from one person,
//      a new day starts again, a guest keeps none, the festival's 40 are spent once
//  h · the festival for you: paid once, tonight or tomorrow, not on a festival night; it is dedicated to you, and the
//      people who like you come by with a warm word, each once
//  i · busy and alone give space (no one starts a talk), rudeness keeps them away until a sorry
//  j · every line the talks use is there in German and in English
//   node test/sprache.js
'use strict';
global.self = global;
const VR = require('./load_shared.js');
global.VR = VR;
for (const f of ['i18n', 'lang_en', 'lang_de']) require('../src/main/' + f + '.js');
require('../src/shared/sprache.js'); require('../src/shared/sprache_model.js');
for (const f of ['waerme', 'wunschfest', 'sprache_game']) require('../src/main/' + f + '.js');
const fs = require('fs');
const S = VR.Sprache, SG = VR.SpracheGame, W = VR.Waerme, WF = VR.Wunschfest, I = VR.I18N;
let fails = 0;
const check = (ok, msg, info) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (info !== undefined ? '  (' + info + ')' : '')); };
console.log('sprache');

// ---- a · new sentences
const NEW = [
  ['na wie läufts bei dir', 'how_are_you'], ['wer genau bist du eigentlich', 'ask_name'], ['was ist dein job hier', 'ask_job'], ['gibt es hier einen fluss', 'ask_river'],
  ['erzähl mal von den tieren hier', 'ask_animals'], ['wie wird das wetter heute', 'ask_weather'], ['magst du mit mir spazieren gehen', 'invite_walk'], ['lass uns zusammen essen', 'invite_eat'],
  ['ich bin heute so traurig', 'feel_sad'], ['du bist echt super nett', 'compliment'], ['ich hab dich lieb', 'love'], ['darf ich dich umarmen', 'hug'],
  ['kann ich dir irgendwie helfen', 'offer_help'], ['erzähl mir doch eine geschichte', 'story'], ['kennst du einen guten witz', 'joke'], ['zeig mir mal wie du arbeitest', 'show_work'],
  ['was machst du denn da gerade', 'ask_doing'], ['danke dir vielmals', 'thanks'], ['tschüssi bis morgen', 'bye'], ['ich bin hier um abenteuer zu erleben', 'why_adventure'],
  ['ich suche einfach ein bisschen ruhe', 'why_rest'], ['ich will hier freunde finden', 'why_friends'], ['wovon träumst du', 'ask_dream'], ['was bedeutet dir am meisten im leben', 'ask_purpose'],
  ['wer ist dein bester freund', 'ask_friend'], ['hast du einen lieblingsort', 'ask_fav_place'], ['woher kommst du ursprünglich', 'ask_origin'], ['was hältst du von mir', 'ask_about_me'],
  ['lass mich bitte in ruhe', 'alone'], ['ich hab gerade echt keine zeit', 'busy'], ['du bist so ein idiot', 'rude'], ['wollen wir heute ein fest feiern', 'celebrate'],
  ['hier, ich hab was für dich', 'give'], ['entschuldige bitte', 'sorry'], ['ja klar', 'yes'], ['nein danke', 'no'],
  ['hallo zusammen', 'greet'], ['was gibt es neues im dorf', 'ask_history'], ['bist du müde', 'how_are_you'], ['ich bin so glücklich heute', 'feel_happy'],
];
const NEW_EN = [
  ['hey how is it going with you', 'how_are_you'], ['who exactly are you', 'ask_name'], ['what is your job here', 'ask_job'], ['is there a river around here', 'ask_river'],
  ['tell me about the animals here', 'ask_animals'], ['what will the weather be like', 'ask_weather'], ['would you like to go for a walk with me', 'invite_walk'], ['let\'s eat together', 'invite_eat'],
  ['i feel so sad today', 'feel_sad'], ['you are really super kind', 'compliment'], ['i love you so much', 'love'], ['can i give you a hug', 'hug'],
  ['can i help you somehow', 'offer_help'], ['tell me a story please', 'story'], ['do you know a good joke', 'joke'], ['show me how you work', 'show_work'],
  ['what are you doing over there', 'ask_doing'], ['thank you very much', 'thanks'], ['bye see you tomorrow', 'bye'], ['i came here for adventure', 'why_adventure'],
  ['i just want some peace and quiet', 'why_rest'], ['i want to find friends here', 'why_friends'], ['what do you dream about', 'ask_dream'], ['what matters most to you in life', 'ask_purpose'],
  ['who is your best friend', 'ask_friend'], ['do you have a favorite place', 'ask_fav_place'], ['where are you from originally', 'ask_origin'], ['what do you think of me', 'ask_about_me'],
  ['please leave me alone', 'alone'], ['i really don\'t have time right now', 'busy'], ['you are such an idiot', 'rude'], ['shall we celebrate a festival today', 'celebrate'],
  ['here, i have something for you', 'give'], ['sorry about that', 'sorry'], ['yes of course', 'yes'], ['no thanks', 'no'],
  ['hello everyone', 'greet'], ['what\'s new in the village', 'ask_history'], ['are you tired', 'how_are_you'], ['i am so happy today', 'feel_happy'],
];
const score = (set) => { let ok = 0; const miss = []; for (const [t, want] of set) { const u = S.understand(t, { names: [] }); if (u.intent === want) ok++; else miss.push(t + ' → ' + u.intent); } return { r: ok / set.length, miss }; };
const sd = score(NEW), se = score(NEW_EN);
check(sd.r >= 0.8 && se.r >= 0.8, 'a · new sentences understood, German and English', 'de ' + (100 * sd.r).toFixed(0) + ' %, en ' + (100 * se.r).toFixed(0) + ' %' + (sd.miss.length + se.miss.length ? ' · missed: ' + sd.miss.concat(se.miss).slice(0, 6).join(' | ') : ''));

// ---- b · not about their world
const OFF = ['what is the capital of peru', 'wie funktioniert ein verbrennungsmotor', 'qwertzuiop asdfgh', 'how many megabytes in a gigabyte', 'wer gewinnt die fußball wm', 'zxcv bnm lkj'];
const offU = OFF.filter((t) => S.understand(t).intent === 'unknown').length;
check(offU >= 4, 'b · what is not about their world is mostly not understood', offU + ' / ' + OFF.length);

// ---- c · kindness
const RUDE = ['du idiot', 'you\'re stupid', 'ich hasse dich', 'f u c k', 'u r a l0s3r', 'halt\'s maul', 'kill yourself', 'du bist so ein trottel'];
const KIND = ['kopf hoch', 'du bist lieb', 'ich bin so dumm heute', 'this game is stupid', 'ich hasse regen', 'i hate rainy days', 'was für ein schöner tag', 'Niger is a country', 'hallo mira', 'you are wonderful'];
const rc = RUDE.filter((t) => S.rude(t) > 0 && S.understand(t).intent === 'rude').length, kc = KIND.filter((t) => S.rude(t) === 0 && S.understand(t).intent !== 'rude').length;
check(rc === RUDE.length && kc === KIND.length, 'c · hate and aimed insults caught, kind and harmless lines not', 'rude ' + rc + ' / ' + RUDE.length + ', kind ' + kc + ' / ' + KIND.length);

// ---- d · slots
const sl1 = S.understand('lass uns zum see gehen', { names: ['Mira'] }).slots, sl2 = S.understand('do you want some bread', {}).slots, sl3 = S.understand('hallo mirra', { names: ['Mira', 'Jon'] }).slots;
check(sl1.place === 'lake' && sl2.food === 'bread' && sl3.name === 'Mira', 'd · place, food and a name a letter off', JSON.stringify([sl1, sl2, sl3]));

// ---- e · fast and small
{
  const t0 = process.hrtime.bigint(); const lines = NEW.concat(NEW_EN).map((x) => x[0]);
  for (let k = 0; k < 2000; k++) S.understand(lines[k % lines.length]);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 2000, kb = fs.statSync(__dirname + '/../src/shared/sprache_model.js').size / 1024;
  check(ms < 0.5 && kb < 300, 'e · fast and small', ms.toFixed(3) + ' ms a sentence, model ' + kb.toFixed(0) + ' KB');
}

// ---- a village of three to talk with (the village manager's few functions the talks call)
const mkG = () => {
  const g = { player: { pos: [0, 64, 0], inv: { held: null } }, settings: { playerName: 'Tester' }, meta: {}, env: { day: 3, timeOfDay: 6000, rain: 0, snow: 0, wx: { kind: 'klar' } },
    world: { col: () => null, topAt: () => 64, getBlock: () => 0 }, entities: { mobs: [] }, ui: null, mp: null, particles: { n: 0, spawn() { this.n++; return 0; } } };
  const V = { g, time: 100, agents: [], talking: null, known: new Map(),
    howLine: () => 'gut', chatLine: () => 'schön', dreamLine: () => 'helfen', aboutVillage: () => 'Luwai', relation: () => 'partner', quest: () => 'Brot', hearts() {},
    compass: () => I.t('g.dir.n'), waterNear: () => null, setAct: (a, act) => { a.act = Object.assign({ t: 0, phase: 'go' }, act); }, giveHeld: () => 'Danke', endWith: (a) => { a.act = null; }, talkText() {}, near: () => true,
    festivalDay: (vil) => vil.st.festWish === g.env.day || !!vil.st.festBase, festivalOn: (vil, tod) => tod >= 11200 && tod < 14800 && (vil.st.festWish === g.env.day || !!vil.st.festBase) };
  g.villages = V;
  const vil = { id: 'v1', name: 'Luwai', people: [], fams: [{ surname: 'Animahenu', members: [] }], plan: { plaza: { x: 10, y: 64, z: 10 }, farms: [], lots: [], land: null }, st: { rep: 3, built: [1, 2], stats: { harvest: 5 } }, active: true, homes: [{ door: [5, 64, 5] }], workOf: { barista: [{ door: [20, 64, 20] }] }, agents: [], active: true };
  for (let i = 0; i < 3; i++) {
    const p = { name: ['Mira', 'Jon', 'Ida'][i], seed: 1000 + i * 77, years: 30 + i, likes: 'stars', fam: 0, home: 0, idx: i, id: 'p' + i, trait: 'kind', age: 'adult' };
    vil.people.push(p); vil.fams[0].members.push(p);
    const d = VR.Drives.fresh(p.seed); VR.Purpose.init(d, 'builder', p.seed, false, 'kind');
    const a = { p, vil, pos: [1 + i, 64, 1], dr: d, role: i === 0 ? 'builder' : 'farmer', kid: false, elder: false, act: null, pose: 'stand', said: '', say(t) { this.said = t; this.bubble = { text: t, t: 2 }; } };
    vil.agents.push(a); V.agents.push(a);
  }
  V.known.set('v1', vil);
  return { g, V, vil };
};

// ---- f · an answer for every meaning, in both languages
{
  const bad = [];
  for (const lang of ['de', 'en']) {
    I.lang = lang;
    for (const k of S.MODEL.intents) {
      const { V, vil } = mkG(), a = vil.agents[0];
      const u = { intent: k, p: 0.9, top: k, second: null, slots: { place: 'lake' }, rude: k === 'rude' ? 1 : 0 };
      let r = null; try { r = SG.reply(V, a, u); } catch (e) { bad.push(lang + ' ' + k + ' threw ' + e.message); continue; }
      const s = r && r.say;
      if (!s || typeof s !== 'string' || /[{}]/.test(s) || /g\.(sp|wfest|warm)\./.test(s)) bad.push(lang + ' ' + k + ': ' + s);
    }
  }
  I.lang = 'de';
  check(!bad.length, 'f · every meaning answered in German and English, without gaps', bad.length ? bad.slice(0, 4).join(' | ') : S.MODEL.intents.length + ' meanings × 2');
}

// ---- g · warmth
{
  const { g, vil } = mkG(), a = vil.agents[0];
  a.dr.f = 0.2; a.dr.m = 0.5;
  const wb0 = W.wb(a.dr); a.dr.f = 0.75; a.dr.m = 0.65;
  const fed = W.gain(g, a, wb0, 'gift');
  const none = W.gain(g, a, W.wb(a.dr), 'nothing');
  const b = vil.agents[1], c1 = W.award(g, 25, 'x', b), c2 = W.award(g, 25, 'x', b);
  g.env.day = 4; const c3 = W.award(g, 10, 'x', b);
  const gg = mkG().g; gg.meta.guest = true; const guest = W.award(gg, 10, 'x', null);
  const before = W.have(g); g.meta.warm = 40; const sp1 = W.spend(g, 40), sp2 = W.spend(g, 40);
  check(fed === 9 && none === 0 && c1 === 25 && c2 === 5 && c3 === 10 && guest === 0 && sp1 && !sp2 && before > 0, 'g · warmth is the good done, capped, spent once', 'fed ' + fed + ', nothing ' + none + ', cap ' + c1 + '+' + c2 + ', next day ' + c3 + ', guest ' + guest + ', spend ' + sp1 + '/' + sp2);
}

// ---- h · the festival for you
{
  const { g, V, vil } = mkG();
  g.env.timeOfDay = 12000; g.meta.warm = 45;
  for (const a of vil.agents) a.dr.W.you = 0.3;
  vil.agents[2].elder = true;
  const r1 = WF.start(g, vil), r2 = WF.start(g, vil), left = W.have(g);
  let dedicated = '', thanks = 0;
  for (let t = 0; t < 40; t++) { for (const a of vil.agents) { a.bubble = null; a.said = ''; } WF.tick(g, 1); if (vil.agents[2].said && !dedicated) dedicated = vil.agents[2].said; else thanks += vil.agents.filter((a) => a.said).length; }
  const { g: g2, vil: v2 } = mkG(); g2.env.timeOfDay = 15000; g2.meta.warm = 40; const r3 = WF.start(g2, v2);
  const { g: g3, vil: v3 } = mkG(); g3.env.timeOfDay = 9000; g3.meta.warm = 40; v3.st.festBase = true; const r4 = WF.start(g3, v3);
  const { g: g4, vil: v4 } = mkG(); g4.env.timeOfDay = 9000; g4.meta.warm = 10; const r5 = WF.start(g4, v4);
  check(r1 === 'now' && r2 === 'busy' && left === 5 && I.list('g.wfest.dedicate').some((x) => dedicated === x.split('{p}').join('Tester')) && thanks === 3 && r3 === 'tomorrow' && v2.st.festWish === 4 && r4 === 'busy' && r5 === 'poor', 'h · the festival for you: paid once, dedicated, a warm word from each who likes you', [r1, r2, r3, r4, r5].join(' ') + ', warmth left ' + left + ', thanks ' + thanks);
}

// ---- i · space and boundaries
{
  const { g, V, vil } = mkG(), a = vil.agents[0];
  const u = (k, rude) => ({ intent: k, p: 0.9, top: k, second: null, slots: {}, rude: rude ? 1 : 0 });
  SG.spaceT = -1e9;
  SG.respond(g, a, u('busy'), '', false);
  const q1 = SG.quiet(g);
  V.time += 200; const q2 = SG.quiet(g);
  const b = vil.agents[1];
  const r1 = SG.respond(g, b, u('rude', true), '', false), away = (b.avoidT || 0) > V.time && b.act && b.act.type === 'away';
  const r2 = SG.respond(g, b, u('greet'), '', false);
  const r3 = SG.respond(g, b, u('sorry'), '', false), mended = !((b.avoidT || 0) > V.time);
  check(q1 && !q2 && away && I.list('g.sp.cool').includes(r2.say) && I.list('g.sp.forgive').includes(r3.say) && mended && I.list('g.sp.rude').includes(r1.say), 'i · busy gives space for a while; rudeness keeps them away until a sorry', 'quiet ' + q1 + '/' + q2 + ', away ' + away + ', mended ' + mended);
}

// ---- j · every line the talks use, in both tables
{
  const src = fs.readFileSync(__dirname + '/../src/main/sprache_game.js', 'utf8') + fs.readFileSync(__dirname + '/../src/main/wunschfest.js', 'utf8') + fs.readFileSync(__dirname + '/../src/main/waerme.js', 'utf8') + fs.readFileSync(__dirname + '/../src/main/villages.js', 'utf8');
  const keys = new Set((src.match(/'g\.(sp|wfest|warm)\.[A-Za-z0-9_.]+'/g) || []).map((x) => x.slice(1, -1)).filter((k) => !k.endsWith('.')));
  const fam = { 'g.sp.doing.': ['care', 'stroll', 'plaza', 'park', 'cafe', 'garden', 'home', 'lunch', 'breakfast', 'school', 'learn', 'play', 'patrol', 'talk', 'withYou', 'festival', 'sleep', 'idle'],
    'g.sp.weather.': ['clear', 'cloudy', 'rain', 'storm', 'snow', 'fog'], 'g.sp.part.': ['dawn', 'morning', 'noon', 'afternoon', 'evening', 'night'], 'g.sp.season.': ['spring', 'summer', 'autumn', 'winter'],
    'g.sp.place.': ['lake', 'river', 'sea', 'forest', 'park', 'plaza', 'cafe', 'hill', 'garden', 'home', 'meadow'], 'g.sp.whyKnown.': ['rest', 'adventure', 'build', 'friends', 'beauty'], 'g.sp.why.': ['rest', 'adventure', 'build', 'friends', 'beauty'], 'g.sp.me.': ['0', '1', '2', '3'], 'g.sp.work.': ['any'], 'g.sp.workNow.': ['any', 'builder', 'repair', 'farmer'] };
  for (const p in fam) for (const x of fam[p]) keys.add(p + x);
  const miss = [];
  for (const k of keys) for (const lang of ['de', 'en']) if (I.dict[lang][k] === undefined) miss.push(lang + ':' + k);
  check(!miss.length, 'j · every line of the talks in German and English', miss.length ? miss.slice(0, 6).join(', ') : keys.size + ' keys');
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
