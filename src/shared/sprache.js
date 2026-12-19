// ============================================================================
// Sprache · the people's own language AI (v0.72): what a player writes or says, understood as a meaning (an intent) and
// its slots — no service, no model from elsewhere: a small network trained on our own sentences (lab/sprache/corpus.js,
// lab/sprache/train.js → sprache_model.js), German and English.
//   features   the words (weight 2), the pairs of words (1) and the 3- and 4-letter pieces of every word (0.5: a typo or a
//              compound still matches), hashed into D buckets, the whole normalised to length 1
//   network    h = relu(W1ᵀ x + b1) (H neurons), p = softmax(W2 h + b2) over the intents; the weights 8-bit with a scale per row
//   unknown    below a confidence of S.MIN the meaning is 'unknown' (they say kindly that they do not understand)
//   slots      places (lake, river, forest …), food, the names of the people round (ctx.names, a letter off allowed)
// understand(text, ctx) → {intent, p, second, slots: {place, food, name}}. Pure; the game's replies: sprache_game.js.
// ============================================================================
(function (VR) {
  'use strict';
  const S = VR.Sprache = VR.Sprache || {};
  S.D = 4096; S.MIN = 0.42;
  // ---- the text, plain: lower case, umlauts both kept and folded, no punctuation
  // (every script's letters stay — Latin, Cyrillic, Arabic, Han, Kana; v0.73 teaches the people the game's other languages)
  S.norm = function (t) {
    return String(t || '').toLowerCase().replace(/ß/g, 'ss').replace(/[’'`´]/g, '').normalize('NFC').replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  };
  // (German umlauts as one types them without: ä → ae; other marks dropped: é → e, ç → c, ñ → n)
  const fold = (w) => w.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC')
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي');   // (Arabic: the vowel marks and the stretch dropped, the alef forms one)
  // (Chinese and Japanese write without spaces: their single and paired signs are the pieces)
  const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
  const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; };
  // the sparse input: {idx: Int32Array, val: Float32Array}
  S.feats = function (text) {
    const words = fold(S.norm(text)).split(' ').filter(Boolean), F = new Map();
    // (a whole word weighs most, a pair of words next, a piece of a word least: the pieces catch typos and compounds)
    const put = (k, wt) => { const i = fnv(k) % S.D; F.set(i, (F.get(i) || 0) + wt); };
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      put('w:' + w, 2);
      if (i + 1 < words.length) put('b:' + w + '_' + words[i + 1], 1);
      const W = '^' + w + '$';
      for (let n = 3; n <= 4; n++) for (let j = 0; j + n <= W.length; j++) put('c' + n + ':' + W.substr(j, n), 0.5);
      if (CJK.test(w)) { const A = Array.from(w); for (let j = 0; j < A.length; j++) { put('k1:' + A[j], 1); if (j + 1 < A.length) put('k2:' + A[j] + A[j + 1], 1.5); } }
    }
    const idx = new Int32Array(F.size), val = new Float32Array(F.size);
    let k = 0, ss = 0; for (const [i, v] of F) { idx[k] = i; val[k] = v; ss += v * v; k++; }
    const nrm = ss > 0 ? 1 / Math.sqrt(ss) : 0;
    for (let j = 0; j < val.length; j++) val[j] *= nrm;
    return { idx, val, words };
  };
  // ---- the network (loaded from sprache_model.js: S.MODEL = {D, H, intents, w1, s1, b1, w2, s2, b2} as base64)
  let NET = null;
  const b64 = (s) => { if (typeof atob === 'function') { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; } return new Uint8Array(Buffer.from(s, 'base64')); };
  const f32 = (s) => { const u = b64(s); return new Float32Array(u.buffer, u.byteOffset, u.byteLength / 4); };
  const i8 = (s) => { const u = b64(s); return new Int8Array(u.buffer, u.byteOffset, u.byteLength); };
  S.load = function (M) {
    M = M || S.MODEL; if (!M) return null;
    NET = { D: M.D, H: M.H, N: M.intents.length, intents: M.intents, w1: i8(M.w1), s1: f32(M.s1), b1: f32(M.b1), w2: i8(M.w2), s2: f32(M.s2), b2: f32(M.b2), langs: M.langs || ['de', 'en'] };
    if (M.lang) NET.lang = { codes: M.lang.codes, n: M.lang.codes.length, w: i8(M.lang.w), s: f32(M.lang.s), b: f32(M.lang.b) };
    S.D = M.D;
    return NET;
  };
  S.ready = () => !!(NET || (S.MODEL && S.load()));
  // the probabilities of every intent for a text
  S.probs = function (text) {
    if (!S.ready()) return null;
    const N = NET, x = S.feats(text), H = N.H, h = new Float32Array(H);
    for (let j = 0; j < H; j++) h[j] = N.b1[j];
    for (let k = 0; k < x.idx.length; k++) { const i = x.idx[k], v = x.val[k] * N.s1[i], o = i * H; for (let j = 0; j < H; j++) h[j] += v * N.w1[o + j]; }
    for (let j = 0; j < H; j++) if (h[j] < 0) h[j] = 0;
    const out = new Float32Array(N.N);
    let mx = -1e9;
    for (let c = 0; c < N.N; c++) { let s = N.b2[c]; const o = c * H, sc = N.s2[c]; for (let j = 0; j < H; j++) s += N.w2[o + j] * sc * h[j]; out[c] = s; if (s > mx) mx = s; }
    let sum = 0; for (let c = 0; c < N.N; c++) { out[c] = Math.exp(out[c] - mx); sum += out[c]; }
    for (let c = 0; c < N.N; c++) out[c] /= sum;
    return { p: out, words: x.words };
  };
  // ---- slots
  const PLACE = {
    lake: ['see', 'lake', 'teich', 'pond', 'lac', 'lago', 'meer', 'jezioro', 'jeziora', 'goel', 'goele', 'goelue', 'озеро', 'озера', 'озере', 'بحيره', 'البحيره', 'بحيرة', 'البحيرة'],
    river: ['fluss', 'river', 'bach', 'stream', 'ufer', 'bank', 'riviere', 'fleuve', 'rio', 'fiume', 'rivier', 'rzeka', 'rzeki', 'rzeke', 'nehir', 'nehre', 'nehri', 'река', 'реку', 'реки', 'реке', 'нехир', 'نهر', 'النهر'],
    sea: ['meer', 'sea', 'strand', 'beach', 'ocean', 'kueste', 'küste', 'coast', 'mer', 'plage', 'mar', 'playa', 'mare', 'spiaggia', 'praia', 'zee', 'morze', 'morza', 'plaza', 'deniz', 'denize', 'plaj', 'море', 'пляж', 'بحر', 'البحر', 'الشاطئ'],
    forest: ['wald', 'forest', 'woods', 'baeume', 'bäume', 'trees', 'foret', 'bois', 'bosque', 'bosco', 'foresta', 'floresta', 'bos', 'las', 'lasu', 'orman', 'ormana', 'лес', 'лесу', 'غابه', 'الغابه', 'غابة', 'الغابة'],
    park: ['park', 'parc', 'parque', 'parco', 'parku', 'parka', 'парк'],
    plaza: ['platz', 'plaza', 'square', 'markt', 'market', 'brunnen', 'well', 'place', 'piazza', 'praca', 'plein', 'plac', 'placu', 'meydan', 'meydana', 'площадь', 'ساحه', 'الساحه', 'ساحة', 'الساحة', 'marche', 'mercado', 'mercato', 'targ', 'pazar', 'рынок', 'سوق', 'السوق'],
    cafe: ['cafe', 'café', 'kaffee', 'coffee', 'caffe', 'kawiarnia', 'kawiarni', 'kafe', 'kafeye', 'кафе', 'مقهي', 'المقهي'],
    hill: ['berg', 'mountain', 'huegel', 'hügel', 'hill', 'gipfel', 'peak', 'montagne', 'colline', 'montana', 'colina', 'montagna', 'collina', 'montanha', 'heuvel', 'gora', 'gory', 'wzgorze', 'dag', 'tepe', 'гора', 'горы', 'холм', 'جبل', 'الجبل', 'تل'],
    garden: ['garten', 'garden', 'jardin', 'giardino', 'jardim', 'tuin', 'ogrod', 'ogrodu', 'bahce', 'bahceye', 'сад', 'حديقه', 'الحديقه', 'حديقة', 'الحديقة'],
    home: ['zuhause', 'home', 'haus', 'house', 'heim', 'maison', 'casa', 'huis', 'thuis', 'dom', 'domu', 'ev', 'eve', 'дом', 'домой', 'بيت', 'البيت'],
    meadow: ['wiese', 'meadow', 'feld', 'field', 'prairie', 'pradera', 'prato', 'prado', 'weide', 'laka', 'łaka', 'cayir', 'cayır', 'луг', 'مرج', 'المرج'],
  };
  // (Chinese and Japanese: the place's signs anywhere in the line — the longer first)
  const PLACE_CJK = [['咖啡馆', 'cafe'], ['咖啡', 'cafe'], ['カフェ', 'cafe'], ['海滩', 'sea'], ['浜辺', 'sea'], ['森林', 'forest'], ['树林', 'forest'], ['公园', 'park'], ['公園', 'park'], ['广场', 'plaza'], ['広場', 'plaza'], ['市场', 'plaza'], ['市場', 'plaza'], ['花园', 'garden'], ['草地', 'meadow'], ['草原', 'meadow'], ['湖', 'lake'], ['河', 'river'], ['川', 'river'], ['海', 'sea'], ['森', 'forest'], ['庭', 'garden'], ['山', 'hill'], ['丘', 'hill'], ['家', 'home']];
  const FOOD = ['brot', 'bread', 'apfel', 'apple', 'kuchen', 'cake', 'suppe', 'soup', 'fisch', 'fish', 'essen', 'food', 'karotte', 'carrot', 'beeren', 'berries'];
  const lev1 = (a, b) => { if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, e = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++e > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } } return e + (a.length - i) + (b.length - j) <= 1; };
  S.slots = function (words, ctx) {
    const o = {};
    for (const w of words) if (CJK.test(w)) { for (const [k, v] of PLACE_CJK) if (w.indexOf(k) >= 0) { o.place = v; break; } if (o.place) break; }
    for (const w of words) {
      if (!o.place) for (const k in PLACE) if (PLACE[k].indexOf(w) >= 0 || PLACE[k].indexOf(fold(w)) >= 0) { o.place = k; break; }
      if (!o.food && FOOD.indexOf(w) >= 0) o.food = w;
      if (!o.name && ctx && ctx.names) for (const n of ctx.names) { const l = String(n).toLowerCase(); if (l === w || (w.length >= 4 && lev1(l, w))) { o.name = n; break; } }
    }
    return o;
  };
  // ---- kindness (v0.72): a hateful or insulting line, by its words. 2: hate, a slur, a wish of death; 1: an insult aimed
  // at someone ("du idiot", "you're stupid"); 0: nothing of the kind ("ich bin so dumm" insults nobody). A shared game
  // never sends 1 or 2 (mp.js), the people answer them with a calm boundary (sprache_game.js). The lists are ROT13, so
  // the source does not read like them; the words are compared with doubled letters made single, digits read as the
  // letters they stand for (1d10t → idiot) and s p a c e d letters joined
  const rot = (s) => s.replace(/[a-z]/g, (c) => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97));
  const A_EXACT = new Set(rot('avtn avtnf avtnm sntbg sntbgf snt sntf ergneq ergneqf ergneqrq genal xvxr fcvp puvax jrgonpx cnxv phag phagf gjng juber juberf fyhg fyhgf ovgpu ovgpurf shpx shpxvat shpxre shpxref shx spx nffubyr nffubyrf xlf artre xnanxr xnanxra xnanpxr fpujhpugry whqrafnh fcnfg fcnfgv zbatb zvftroheg uherafbua uherafbruar sbgmr fpuynzcr ahgr jvpufre nefpuybpu svpx svpxra svpxqvpu ireerpx ireerpxr').split(' '));
  const A_PREFIX = rot('zbgureshp fpujhpugry uherafb nefpuybp zvftrohe whqrafnh sntbg ergneq jvpufre sbgmr avtref shpxvat').split(' ');
  const A_PHRASE = rot('xvy lbhefrys|xvy hefrys|xvy lbhe frys|tb qvr|ubcr lbh qvr|arpx lbhefrys|oevat qvpu hz|tru fgreora|fgveo qbpu|vpu ubsr qh fgveofg|ubsragyvpu fgveofg qh').split('|');
  const B_WORDS = new Set(rot('vqvbg vqvbgf zbeba zbebaf fghcvq qhzo ybfre ybfref htyl sng wrex qhzonf cngurgvp jbeguyrf genfu tneontr pybja sernx perrc qvfthfgvat vqvbgra qhz qhzr qhzre oybrq oybrqr qbbs gebgry qrc ibyvqvbg unrfyvpu srg irefntre bcsre crare yncra zvfgxrey nefpu rxryunsg ahgmybf').split(' '));
  // (hostile lines, plain, with their doubled letters single: ich hasse dich, verpiss dich, halt's maul …)
  const B_PHRASE = ['ich hase dich', 'ich hase euch', 'i hate you', 'i hate u', 'i hate ya', 'verpis dich', 'pis of', 'keiner mag dich', 'niemand mag dich', 'nobody likes you', 'no one likes you', 'halt die frese', 'halts maul', 'halt dein maul', 'stfu'];
  const AT = new Set(['du', 'dich', 'dir', 'ihr', 'euch', 'you', 'u', 'ur', 'youre', 'ya', 'your',
    // (v0.73: the game's other languages — folded as the words are)
    'tu', 'toi', 'te', 'vous', 'eres', 'usted', 'sei', 'ti', 'voce', 'jij', 'jou', 'ty', 'cie', 'ciebie', 'jestes', 'sen', 'seni', 'sana', 'sensin', 'ты', 'тебя', 'тебе', 'вы', 'انت', 'يا']);
  // (insults in the other languages, plain: the network learns them too — these make it sure, also in a shared game's chat)
  for (const w of ['idiot', 'imbecile', 'cretin', 'abruti', 'debile', 'minable', 'connard', 'salaud', 'idiota', 'imbecil', 'tonto', 'estupido', 'inutil', 'payaso', 'perdedor', 'gilipollas', 'imbecille', 'scemo', 'stupido', 'cretino', 'deficiente', 'parvo', 'burro', 'otario', 'idioot', 'sukkel', 'eikel', 'mafkees', 'klojo', 'domkop', 'debiel', 'debil', 'idioto', 'glupek', 'kretyn', 'frajer', 'nieudacznik', 'matol', 'aptal', 'salak', 'gerizekalı', 'gerizekali', 'ezik', 'dangalak', 'идиот', 'дурак', 'придурок', 'кретин', 'тупица', 'неудачник', 'болван', 'тупой', 'урод', 'غبي', 'احمق', 'حمار', 'تافه', 'فاشل', 'ابله']) B_WORDS.add(w.replace(/(.)\1+/g, '$1'));
  const A_PHRASE_X = ['va mourir', 'creve', 'tue toi', 'suicide toi', 'muerete', 'matate', 'muori', 'amazati', 'crepa', 'vai morer', 'mata te', 'ga dod', 'kanker op', 'krijg de kanker', 'zdychaj', 'zabij sie', 'geber', 'kendini oeldur', 'сдохни', 'убей себя', 'умри', 'اقتل نفسك', 'روح موت'];
  // (Chinese and Japanese, by their signs anywhere in the line: a wish of death; an insult)
  const CJK_2 = ['去死', '死吧', '自杀吧', '死ね', 'しね', '殺すぞ', 'ころすぞ'], CJK_1 = ['白痴', '笨蛋', '傻瓜', '蠢货', '废物', '混蛋', '滚开', 'バカ', 'ばか', 'アホ', 'あほ', 'クズ', 'まぬけ', '消えろ', 'うざい', '黙れ'];
  const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' };
  const squeeze = (w) => w.replace(/(.)\1+/g, '$1');
  S.rude = function (text) {
    const ws = fold(S.norm(String(text || '').toLowerCase().replace(/[013457@$]/g, (c) => LEET[c]))).split(' ').filter(Boolean);
    const W = []; let run = '';
    for (const w of ws) { if (w.length === 1 && /[a-z]/.test(w)) { run += w; continue; } if (run) { W.push(run); run = ''; } W.push(w); }
    if (run) W.push(run);
    const Q = W.map(squeeze), line = ' ' + Q.join(' ') + ' ';
    for (const ph of A_PHRASE) if (line.indexOf(' ' + ph + ' ') >= 0) return 2;
    for (const ph of A_PHRASE_X) if (line.indexOf(' ' + ph + ' ') >= 0) return 2;
    if (CJK.test(line)) { for (const w of CJK_2) if (line.indexOf(w) >= 0) return 2; for (const w of CJK_1) if (line.indexOf(w) >= 0) return 1; }
    for (const w of Q) {
      if (A_EXACT.has(w)) return 2;
      for (const p of A_PREFIX) if (w.length > p.length && w.indexOf(p) === 0) return 2;
    }
    for (const ph of B_PHRASE) if (line.indexOf(' ' + ph + ' ') >= 0) return 1;
    // (Turkish puts "you are" on the end of the word: aptalsın — the stem is enough when sen/seni/sana is there)
    const TRS = ['aptal', 'salak', 'gerizekal', 'dangalak', 'ezik'];
    for (let i = 0; i < ws.length; i++) if (TRS.some((st) => ws[i].indexOf(st) === 0) && (ws.some((w) => w === 'sen' || w === 'seni' || w === 'sana') || /s[ıi]n$/.test(ws[i]))) return 1;
    // (the insult aimed: the word within four words after du, you, ihr … — counted on the words as written, "u r a loser")
    const R = ws.map(squeeze);
    for (let i = 0; i < R.length; i++) if (B_WORDS.has(R[i])) for (let j = Math.max(0, i - 4); j < i; j++) if (AT.has(R[j])) return 1;
    return 0;
  };
  // ---- v0.73 · which language a line is in: the script tells Arabic, Russian, Japanese (kana) and Chinese (Han without
  // kana — Japanese when that was the language before); the Latin-script languages by the language head (a softmax on
  // the features, trained on the corpus), the language before (prior: the talk's, else the game's) weighted up by S.PRIOR
  S.PRIOR = 1.5;
  S.SCRIPT = [[/[\u0600-\u06ff\u0750-\u077f]/, 'ar'], [/[\u0400-\u04ff]/, 'ru'], [/[\u3040-\u30ff]/, 'ja'], [/[\u4e00-\u9fff]/, 'zh']];
  S.lang = function (text, prior) {
    const t = String(text || '');
    for (const [re, c] of S.SCRIPT) if (re.test(t)) return c === 'zh' && prior === 'ja' ? 'ja' : c;
    if (!S.ready() || !NET.lang) return prior || 'en';
    const L = NET.lang, x = S.feats(t), D = S.D;
    if (!x.idx.length) return prior || 'en';
    let best = -1, bz = -1e9;
    for (let c = 0; c < L.n; c++) {
      let z = L.b[c]; const off = c * D, sc = L.s[c];
      for (let k = 0; k < x.idx.length; k++) z += L.w[off + x.idx[k]] * sc * x.val[k];
      if (L.codes[c] === prior) z += S.PRIOR;
      if (z > bz) { bz = z; best = c; }
    }
    return L.codes[best];
  };
  // what a text means: the most likely intent (or 'unknown' below S.MIN), the second best, the slots; a line the word
  // lists call rude is 'rude' whatever the network thinks (S.rude)
  S.understand = function (text, ctx) {
    const r = S.probs(text);
    if (!r) return { intent: 'unknown', p: 0, second: null, slots: {} };
    const P = r.p, N = NET;
    let b = 0, b2 = -1;
    for (let c = 1; c < P.length; c++) { if (P[c] > P[b]) { b2 = b; b = c; } else if (b2 < 0 || P[c] > P[b2]) b2 = c; }
    let intent = P[b] >= S.MIN ? N.intents[b] : 'unknown';
    const rd = S.rude(text);
    if (rd && N.intents.indexOf('rude') >= 0) intent = 'rude';
    // (the network alone calls a line rude only when it is sure and the line is aimed at someone — du, you, ihr …;
    // "ich hasse regen" is no rudeness to anyone: the second meaning, or not understood)
    else if (intent === 'rude' && (P[b] < 0.7 || !r.words.some((w) => AT.has(w) || /[你您]|お前|おまえ|あなた|てめえ|貴様/.test(w)))) intent = b2 >= 0 && P[b2] >= S.MIN / 2 && N.intents[b2] !== 'rude' ? N.intents[b2] : 'unknown';
    return { intent, p: P[b], top: N.intents[b], second: b2 >= 0 ? N.intents[b2] : null, slots: S.slots(r.words, ctx), rude: rd };
  };
})(typeof VR !== 'undefined' ? VR : (typeof self !== 'undefined' ? (self.VR = self.VR || {}) : (global.VR = global.VR || {})));
