// v0.72 · Sprache (src/shared/sprache.js + sprache_model.js) — the people's own language AI — and the talks it drives
// (src/main/sprache_game.js), warmth (src/main/waerme.js), the festival for you (src/main/wunschfest.js).
//  a · it understands sentences written for this test (not in the corpus): 80 % or more right, German and English each
//  b · what is not about their world is not understood (unknown), mostly
//  c · kindness: hate and aimed insults are caught (and called 'rude' whatever the network says), kind and harmless
//      lines are not ("kopf hoch", "ich bin so dumm heute", "this game is stupid")
//  d · the slots: the place, the food, a name of the village (a letter off allowed)
//  e · fast and small: one sentence under half a millisecond on average, the model under 800 KB (13 languages)
//  f · every meaning gets an answer in German and in English: a line without a gap ({…}) or a raw key
//  g · warmth is the good done: a hungry one fed ≈ 9, nothing when nothing changes, at most 30 a day from one person,
//      a new day starts again, a guest keeps none, the festival's 40 are spent once
//  h · the festival for you: paid once, tonight or tomorrow, not on a festival night; it is dedicated to you, and the
//      people who like you come by with a warm word, each once
//  i · busy and alone give space (no one starts a talk), rudeness keeps them away until a sorry
//  j · every line the talks use is there in German and in English
// v0.73 · the people in all 13 languages (src/main/sprache_la … lf.js, sprache_game.js inLang):
//  k · fresh everyday sentences in the 11 other languages (none of them in the corpus — checked against every template):
//      80 % or more understood in all, 60 % or more in each; the language of each line found (95 % or more)
//  l · every meaning answered in all 13 languages without a gap or a raw key; every table has every line the French one
//      has (the same kind: a list or a word); the game's own language and tables are back as they were afterwards
//  m · a talk: what you write is answered in its language (French, Japanese, back to English), a short line keeps the
//      language of the talk, the voice speaks it (fr-FR, ja-JP), the microphone listens for it unless one is chosen
//  n · a word after a number takes its form (Russian 1 · 2 · 5 · 21, Polish, Arabic's six, German) — in the game's
//      tables too ({n:Haus|Häuser})
//   node test/sprache.js
'use strict';
global.self = global;
const VR = require('./load_shared.js');
global.VR = VR;
for (const f of ['i18n', 'lang_en', 'lang_de']) require('../src/main/' + f + '.js');
require('../src/shared/sprache.js'); require('../src/shared/sprache_model.js');
for (const f of ['waerme', 'wunschfest', 'sprache_la', 'sprache_lb', 'sprache_lc', 'sprache_ld', 'sprache_le', 'sprache_lf', 'sprache_game']) require('../src/main/' + f + '.js');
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
  check(ms < 0.5 && kb < 800, 'e · fast and small', ms.toFixed(3) + ' ms a sentence, model ' + kb.toFixed(0) + ' KB');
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
// ---- k · fresh sentences in the other 11 languages
{
  const FRESH = {
    fr: [['coucou, tu vas bien ?', 'how_are_you'], ['c\'est quoi ton prénom ?', 'ask_name'], ['tu bosses dans quoi ?', 'ask_job'], ['il y a un lac par ici ?', 'ask_river'], ['tu veux venir marcher avec moi ?', 'invite_walk'], ['je me sens tellement seul aujourd\'hui', 'feel_sad'], ['raconte-moi une histoire, s\'il te plaît', 'story'], ['tu as une bonne blague pour moi ?', 'joke'], ['je te remercie de tout cœur', 'thanks'], ['bonne nuit, à bientôt', 'bye'], ['tu es vraiment trop mignon', 'compliment'], ['quel temps fait-il dehors ?', 'ask_weather']],
    es: [['buenas, ¿cómo estás?', 'how_are_you'], ['¿y tú quién eres?', 'ask_name'], ['¿cuál es tu oficio?', 'ask_job'], ['¿hay algún lago cerca?', 'ask_river'], ['¿te apetece pasear conmigo?', 'invite_walk'], ['me siento muy solo hoy', 'feel_sad'], ['cuéntame un cuento', 'story'], ['¿te sabes algún chiste?', 'joke'], ['gracias de verdad', 'thanks'], ['nos vemos pronto, chao', 'bye'], ['eres un encanto', 'compliment'], ['¿qué tiempo hace hoy?', 'ask_weather']],
    it: [['ehi, tutto bene?', 'how_are_you'], ['tu chi sei?', 'ask_name'], ['e tu di che ti occupi?', 'ask_job'], ['c\'è un lago qui vicino?', 'ask_river'], ['ti va di passeggiare con me?', 'invite_walk'], ['mi sento molto solo oggi', 'feel_sad'], ['mi racconti una fiaba?', 'story'], ['conosci qualche barzelletta?', 'joke'], ['grazie di cuore', 'thanks'], ['ci vediamo presto, ciao ciao', 'bye'], ['sei proprio un tesoro', 'compliment'], ['che tempo fa oggi?', 'ask_weather']],
    pt: [['oi, como estás?', 'how_are_you'], ['e tu, quem és?', 'ask_name'], ['trabalhas em quê?', 'ask_job'], ['há algum lago aqui perto?', 'ask_river'], ['apetece-te passear comigo?', 'invite_walk'], ['sinto-me muito sozinho hoje', 'feel_sad'], ['conheces alguma história bonita?', 'story'], ['sabes alguma piada?', 'joke'], ['muito obrigada mesmo', 'thanks'], ['até logo, adeus', 'bye'], ['és um amor', 'compliment'], ['como está o tempo hoje?', 'ask_weather']],
    nl: [['hallo, alles goed met je?', 'how_are_you'], ['wie ben jij eigenlijk?', 'ask_name'], ['wat voor werk doe je?', 'ask_job'], ['is er hier ergens een meer?', 'ask_river'], ['heb je zin om met mij te wandelen?', 'invite_walk'], ['ik voel me zo eenzaam vandaag', 'feel_sad'], ['vertel me een verhaal', 'story'], ['ken jij een mop?', 'joke'], ['dank je wel, echt', 'thanks'], ['tot ziens, tot snel', 'bye'], ['je bent een schat', 'compliment'], ['wat voor weer is het vandaag?', 'ask_weather']],
    pl: [['hej, co słychać?', 'how_are_you'], ['a ty kim jesteś?', 'ask_name'], ['co robisz zawodowo?', 'ask_job'], ['czy jest tu gdzieś jezioro?', 'ask_river'], ['masz ochotę na spacer ze mną?', 'invite_walk'], ['czuję się dziś bardzo samotny', 'feel_sad'], ['opowiedz mi bajkę', 'story'], ['opowiesz mi dowcip?', 'joke'], ['dzięki wielkie', 'thanks'], ['do zobaczenia wkrótce', 'bye'], ['ale z ciebie skarb', 'compliment'], ['jaka jest dziś pogoda?', 'ask_weather']],
    tr: [['selam, naber?', 'how_are_you'], ['kim olduğunu sorabilir miyim?', 'ask_name'], ['hangi işte çalışıyorsun?', 'ask_job'], ['buralarda göl var mı?', 'ask_river'], ['benimle yürüyüş yapmak ister misin?', 'invite_walk'], ['bugün kendimi çok yalnız hissediyorum', 'feel_sad'], ['bir hikâye anlatır mısın?', 'story'], ['bir fıkra biliyor musun?', 'joke'], ['çok sağ ol', 'thanks'], ['hoşça kal, görüşürüz', 'bye'], ['sen bir tanesin', 'compliment'], ['bugün hava nasıl?', 'ask_weather']],
    ru: [['привет, как ты?', 'how_are_you'], ['а ты кто?', 'ask_name'], ['а ты где трудишься?', 'ask_job'], ['тут есть озеро?', 'ask_river'], ['хочешь прогуляться со мной?', 'invite_walk'], ['мне сегодня так одиноко', 'feel_sad'], ['расскажи мне сказку', 'story'], ['знаешь какой-нибудь анекдот?', 'joke'], ['спасибо тебе большое', 'thanks'], ['пока, до скорого', 'bye'], ['ты просто чудо', 'compliment'], ['какая сегодня погода?', 'ask_weather']],
    ar: [['أهلا، كيفك؟', 'how_are_you'], ['ممكن أعرف اسمك؟', 'ask_name'], ['ما هو عملك؟', 'ask_job'], ['أين أجد بحيرة هنا؟', 'ask_river'], ['هل تريد أن تتمشى معي؟', 'invite_walk'], ['أشعر بالوحدة اليوم', 'feel_sad'], ['هل عندك حكاية لي؟', 'story'], ['قل لي شيئا مضحكا', 'joke'], ['شكرا لك كثيرا', 'thanks'], ['إلى اللقاء، نراك قريبا', 'bye'], ['أنت رائع حقا', 'compliment'], ['كيف الطقس اليوم؟', 'ask_weather']],
    zh: [['嗨，你还好吗？', 'how_are_you'], ['你是谁呀？', 'ask_name'], ['你是做什么工作的？', 'ask_job'], ['这附近有湖吗？', 'ask_river'], ['要不要和我一起散散步？', 'invite_walk'], ['我今天觉得好孤单', 'feel_sad'], ['给我讲个故事吧', 'story'], ['你会讲笑话吗？', 'joke'], ['太感谢你了', 'thanks'], ['拜拜，回头见', 'bye'], ['你人真好', 'compliment'], ['今天天气怎么样？', 'ask_weather']],
    ja: [['やあ、調子はどう？', 'how_are_you'], ['どなたですか？', 'ask_name'], ['お仕事は何ですか？', 'ask_job'], ['この辺に湖はある？', 'ask_river'], ['ちょっと歩きに行こうよ', 'invite_walk'], ['今日はすごくさびしい', 'feel_sad'], ['お話を聞かせて', 'story'], ['笑える話して', 'joke'], ['ありがとう、助かったよ', 'thanks'], ['またね、バイバイ', 'bye'], ['あなたって素敵だね', 'compliment'], ['今日の天気はどう？', 'ask_weather']],
  };
  const C = require('../lab/sprache/corpus.js');
  const esc = (x) => x.replace(/[.*+?^$[\]\\]/g, '\\$&');
  let all = 0, okAll = 0, langOk = 0, worst = 1, worstL = '';
  const inCorpus = [], miss = [];
  for (const L in FRESH) {
    // (a template as a pattern: its choices as alternatives, its slots as the words they hold — a sentence that matches
    // one is not fresh)
    const LS = require('../lab/sprache/lang/' + L + '.js').slots || {};
    const sl = (k) => (LS[k] || C.SLOT[k] || []).map((w) => esc(S.norm(w))).filter(Boolean).join('|') || '.+?';
    const rx = (tpl) => { const parts = []; let x = tpl.replace(/\{(\w+)\}/g, (m, k) => { parts.push(sl(k)); return ' SLOT' + (parts.length - 1) + 'X '; }); x = x.replace(/[()|]/g, (c) => ({ '(': ' LPX ', ')': ' RPX ', '|': ' BARX ' })[c]); x = esc(S.norm(x)); x = x.replace(/ ?slot(\d+)x ?/g, (m, i) => ' ?(?:' + parts[+i] + ') ?').replace(/ ?lpx ?/g, ' ?(?:').replace(/ ?rpx ?/g, ') ?').replace(/ ?barx ?/g, '|'); return new RegExp('^' + x.trim() + '$'); };
    const tpls = []; for (const id in C.ML[L] || {}) for (const t of C.ML[L][id]) { try { tpls.push(rx(t)); } catch (e) { /* */ } }
    let ok = 0;
    for (const [t, want] of FRESH[L]) {
      if (tpls.some((r) => r.test(S.norm(t)))) inCorpus.push(L + ': ' + t);
      if (S.understand(t).intent === want) ok++; else miss.push(L + ': ' + t + ' → ' + S.understand(t).intent);
      if (S.lang(t, 'en') === L) langOk++;
    }
    all += FRESH[L].length; okAll += ok;
    if (ok / FRESH[L].length < worst) { worst = ok / FRESH[L].length; worstL = L; }
  }
  check(!inCorpus.length && okAll / all >= 0.8 && worst >= 0.6 && langOk / all >= 0.95, 'k · fresh sentences in 11 languages understood, their language found', (100 * okAll / all).toFixed(0) + ' % understood (weakest ' + worstL + ' ' + (100 * worst).toFixed(0) + ' %), language ' + (100 * langOk / all).toFixed(0) + ' %' + (inCorpus.length ? ' · IN THE CORPUS: ' + inCorpus.join(' | ') : '') + (miss.length ? ' · missed: ' + miss.slice(0, 4).join(' | ') : ''));
}

// ---- l · every meaning answered in all 13 languages
{
  const bad = [], LANGS = I.langs.map((l) => l[0]), A = VR.SpracheLang, ref = Object.keys(A.fr), gaps = [];
  for (const c of LANGS) if (c !== 'de' && c !== 'en') { const T = A[c] || {}; for (const k of ref) if (!(k in T) || Array.isArray(T[k]) !== Array.isArray(A.fr[k])) gaps.push(c + ':' + k); }
  const lang0 = I.lang, dicts0 = Object.keys(I.dict).sort().join();
  let differ = 0, total = 0;
  for (const L of LANGS) {
    for (const k of S.MODEL.intents) {
      const { V, vil } = mkG(), a = vil.agents[0];
      const u = { intent: k, p: 0.9, top: k, second: null, slots: { place: 'lake' }, rude: k === 'rude' ? 1 : 0 };
      let r = null; try { r = SG.inLang(L, () => SG.reply(V, a, u)); } catch (e) { bad.push(L + ' ' + k + ' threw ' + e.message); continue; }
      const s = r && r.say;
      if (!s || typeof s !== 'string' || /[{}]/.test(s) || /\bg\.[a-z]+\./.test(s)) bad.push(L + ' ' + k + ': ' + s);
      if (L !== 'en') { total++; const { V: V2, vil: v2 } = mkG(); let e = null; try { e = SG.inLang('en', () => SG.reply(V2, v2.agents[0], u)); } catch (x) { /* */ } if (!e || e.say !== s) differ++; }
    }
  }
  // (what each worker does, in words — a builder without a house to build, a farmer without fields included)
  for (const L of LANGS) for (const role of ['farmer', 'baker', 'smith', 'scholar', 'healer', 'mayor', 'builder', 'ranger', 'pilot', 'operator', 'cashier', 'clerk', 'gardener', 'crafter', 'teacher', 'worker', 'office', 'barista', 'trader']) {
    const { V, vil } = mkG(), a = vil.agents[0]; a.role = role;
    const w = SG.inLang(L, () => SG.workNow(V, a)), sh = SG.inLang(L, () => SG.show(V, a)), ln = a.showing ? a.showing.lines.join(' ') : '';
    if (!w || /[{}]/.test(w + (sh && sh.say) + ln) || /\bg\.[a-z]+\./.test(w + ln)) bad.push(L + ' work ' + role + ': ' + w);
  }
  const restored = I.lang === lang0 && Object.keys(I.dict).sort().join() === dicts0;
  check(!bad.length && !gaps.length && restored && differ / total > 0.9, 'l · every meaning answered in 13 languages, every table complete, the game\'s tables untouched', bad.length ? bad.slice(0, 4).join(' | ') : gaps.length ? 'missing: ' + gaps.slice(0, 6).join(', ') : S.MODEL.intents.length + ' meanings × 13 · ' + ref.length + ' lines a table · ' + (100 * differ / total).toFixed(0) + ' % in their own words');
}

// ---- m · a talk in French, then Japanese, then English
{
  const spoken = [];
  global.SpeechSynthesisUtterance = function (t) { this.text = t; };
  global.speechSynthesis = { getVoices: () => [], cancel() {}, speak(u) { spoken.push(u.lang); } };
  const { g, V, vil } = mkG(), a = vil.agents[0];
  g.villages.lookTarget = a;
  SG.talkLang = null; I.lang = 'de';
  const say = (t) => { a.bubble = null; a.said = ''; SG.hear(g, t, 'chat'); return { L: SG.talkLang, s: a.said }; };
  const fill = (x) => x.split('{p}').join('Tester');
  const r1 = say('merci beaucoup, vraiment'), r2 = say('ok'), r3 = say('ありがとう'), r4 = say('thank you so much');
  const inList = (L, k, s) => SG.inLang(L, () => I.list(k)).map(fill).includes(s);
  g.settings.voiceLang = ''; SG.talkLang = 'ja'; const mic1 = SG.micLang(g); g.settings.voiceLang = 'pl'; const mic2 = SG.micLang(g); g.settings.voiceLang = '';
  delete global.speechSynthesis; delete global.SpeechSynthesisUtterance;
  check(r1.L === 'fr' && inList('fr', 'g.sp.thanks', r1.s) && r2.L === 'fr' && r3.L === 'ja' && inList('ja', 'g.sp.thanks', r3.s) && r4.L === 'en' && inList('en', 'g.sp.thanks', r4.s) && spoken.join() === 'fr-FR,fr-FR,ja-JP,en-GB' && mic1 === 'ja-JP' && mic2 === 'pl-PL' && I.lang === 'de',
    'm · a talk is answered in its language, the voice speaks it, the microphone listens for it', [r1, r2, r3, r4].map((r) => r.L + ': ' + r.s).join(' | ') + ' · voices ' + spoken.join(',') + ' · mic ' + mic1 + '/' + mic2);
  SG.talkLang = null;
}

// ---- n · words after numbers
{
  const P = (n, f, L) => I.plural(n, f, L);
  const ru = [1, 2, 5, 21, 22, 11].map((n) => P(n, 'год|года|лет', 'ru')).join(' '), pl = [1, 3, 5, 22, 12].map((n) => P(n, 'rok|lata|lat', 'pl')).join(' ');
  const ar = [0, 1, 2, 3, 11, 100].map((n) => P(n, 'z|o|t|f|m|x', 'ar')).join(''), de = [1, 2].map((n) => P(n, 'Haus|Häuser', 'de')).join(' ');
  I.dict.en['g.test.plural'] = '{n} {n:house|houses}'; const lang0 = I.lang; I.lang = 'en'; const t1 = I.t('g.test.plural', { n: 1 }), t2 = I.t('g.test.plural', { n: 4 }); I.lang = lang0; delete I.dict.en['g.test.plural'];
  const ruLine = SG.inLang('ru', () => { const { V, vil } = mkG(), a = vil.agents[0]; a.p.years = 22; return SG.reply(V, a, { intent: 'ask_age', p: 0.9, slots: {} }).say; });
  check(ru === 'год года лет год года лет' && pl === 'rok lata lat lata lat' && ar === 'zotfmx' && de === 'Haus Häuser' && t1 === '1 house' && t2 === '4 houses' && ruLine === 'Мне 22 года.', 'n · a word after a number takes its form', ru + ' · ' + pl + ' · ' + ar + ' · ' + de + ' · ' + t1 + ', ' + t2 + ' · ' + ruLine);
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
