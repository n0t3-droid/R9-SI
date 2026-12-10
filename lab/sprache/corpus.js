// ============================================================================
// R9-SI Sprache · the corpus: every sentence the people's own language AI learns from, written for this game (German and
// English), nothing taken from elsewhere. A template is expanded: (a|b|) picks one of the parts (an empty part: nothing),
// {slot} a word of the slot's list. Every intent has its templates; the trainer holds a fifth of the templates back (by a
// hash of each), so the test measures phrasings the network never saw.
//   const C = require('./corpus.js'); C.INTENTS; C.examples({ split: 'train' | 'test', per: 40, seed })
// ============================================================================
'use strict';
const SLOT = {
  name: ['mira', 'jon', 'ida', 'henrik', 'frida', 'karl', 'tilda', 'ole', 'emma', 'maemea', 'inerid', 'paula', 'konrad', 'zetu', 'kaiwena'],
  place_de: ['see', 'fluss', 'meer', 'strand', 'wald', 'park', 'platz', 'markt', 'café', 'berg', 'hügel', 'garten', 'brunnen', 'ufer', 'wiese'],
  place_en: ['lake', 'river', 'sea', 'beach', 'forest', 'woods', 'park', 'square', 'market', 'cafe', 'mountain', 'hill', 'garden', 'well', 'meadow'],
  food_de: ['brot', 'apfel', 'kuchen', 'suppe', 'fisch', 'etwas', 'was'],
  food_en: ['bread', 'an apple', 'cake', 'soup', 'fish', 'something', 'food'],
  dir_de: ['nach norden', 'nach süden', 'da drüben', 'hier'],
  topic_de: ['politik', 'aktien', 'mathe', 'fußball', 'computer', 'handys', 'autos', 'steuern', 'chemie', 'das internet', 'videospiele', 'filme', 'wahlen', 'kryptowährung', 'programmieren'],
  topic_en: ['politics', 'stocks', 'math', 'football', 'computers', 'phones', 'cars', 'taxes', 'chemistry', 'the internet', 'video games', 'movies', 'elections', 'crypto', 'coding'],
};
// (keyboard mash and made-up words: never a meaning — the network learns to say it does not understand)
{
  let s0 = 977; const r = () => { s0 = (s0 * 1103515245 + 12345) & 0x7fffffff; return s0 / 0x7fffffff; };
  const C = 'bcdfghjklmnpqrstvwxz', V = 'aeiouy', K = ['qwert', 'asdf', 'zxcv', 'yxcv', 'hjkl', 'uiop', 'ghjk', 'poiu', 'lkjh', 'mnbv', 'wasd', 'qwertz', 'jklö', 'xyz', 'fghj'];
  SLOT.gib = [];
  for (let i = 0; i < 90; i++) {
    if (i % 3 === 0) { SLOT.gib.push(K[Math.floor(r() * K.length)] + (r() < 0.5 ? K[Math.floor(r() * K.length)].slice(0, 2) : '')); continue; }
    let w = ''; const n = 2 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) w += C[Math.floor(r() * C.length)] + (r() < 0.75 ? V[Math.floor(r() * V.length)] : C[Math.floor(r() * C.length)]);
    SLOT.gib.push(w);
  }
}
// the intents: [id, German templates, English templates]
const I = [];
const add = (id, de, en) => I.push([id, de, en]);
add('greet',
  ['hallo', 'hallo {name}', 'hi', 'hey', 'hey {name}', 'guten (morgen|tag|abend)', 'servus', 'moin', 'grüß dich', 'na du', 'hallo, schön dich zu sehen', 'guten tag {name}', 'hallöchen', 'tag auch', 'hey du', 'na, alles klar', 'huhu', 'hallo (zusammen|alle|ihr)', 'hi (zusammen|ihr)', 'guten morgen (zusammen|alle)'],
  ['hello', 'hello {name}', 'hi', 'hey', 'hey {name}', 'good (morning|afternoon|evening)', 'hi there', 'howdy', 'greetings', 'hey you', 'hello, nice to see you', 'good day {name}', 'hiya', 'yo', 'hey hey', 'heya', 'hi (all|everyone)', 'hello (all|everyone|folks)', 'good morning (all|everyone)'],
);
add('bye',
  ['tschüss', 'tschüss {name}', 'bis (bald|später|morgen|dann)', 'ich muss (los|weiter|gehen)', 'auf wiedersehen', 'mach\'s gut', 'ciao', 'gute nacht', 'wir sehen uns', 'ich geh dann mal', 'schönen tag noch', 'pass auf dich auf', 'bis zum nächsten mal'],
  ['bye', 'bye {name}', 'see you (soon|later|tomorrow)', 'i (have|need) to go', 'goodbye', 'take care', 'later', 'good night', 'see you around', 'i\'m off', 'have a nice day', 'farewell', 'until next time'],
);
add('thanks',
  ['danke', 'danke dir', 'vielen dank', 'danke {name}', 'dankeschön', 'das ist lieb von dir, danke', 'tausend dank', 'danke für (alles|deine hilfe)', 'ich danke dir', 'merci'],
  ['thanks', 'thank you', 'thanks a lot', 'thank you {name}', 'many thanks', 'that\'s kind of you, thanks', 'thanks for (everything|your help)', 'i appreciate it', 'cheers', 'thank you so much'],
);
add('sorry',
  ['entschuldigung', 'tut mir leid', 'es tut mir (so|wirklich|) leid', 'verzeih mir', 'sorry', 'das wollte ich nicht', 'bist du mir böse', 'ich entschuldige mich', 'kannst du mir verzeihen', 'mein fehler', 'das war gemein von mir', 'das war nicht nett von mir', '(entschuldigung|sorry), das war (gemein|blöd|nicht nett) von mir', 'das hätte ich nicht sagen sollen', 'ich nehme es zurück'],
  ['sorry', 'i\'m sorry', 'i\'m (so|really|) sorry', 'forgive me', 'my apologies', 'i didn\'t mean it', 'are you angry with me', 'i apologize', 'can you forgive me', 'my fault', 'that was mean of me', "that wasn't nice of me", 'sorry, that was (mean|rude|not nice) of me', "i shouldn't have said that", 'i take it back'],
);
add('how_are_you',
  ['wie geht\'s', 'wie geht es dir', 'wie geht\'s dir {name}', 'alles gut bei dir', 'wie fühlst du dich', 'wie ist dein tag', 'was macht das leben', 'na, wie geht\'s', 'wie war dein tag', 'geht\'s dir gut', 'wie läuft\'s', 'bist du glücklich', 'bist du traurig', 'bist du müde', 'hast du hunger', 'bist du einsam', 'geht es dir wirklich gut', 'was bedrückt dich', 'warum bist du so traurig', 'du siehst müde aus'],
  ['how are you', 'how are you doing', 'how are you {name}', 'are you ok', 'how do you feel', 'how is your day', 'how\'s life', 'how\'s it going', 'how was your day', 'are you doing well', 'what\'s up', 'are you happy', 'are you sad', 'are you tired', 'are you hungry', 'are you lonely', 'are you really ok', 'what\'s bothering you', 'why are you so sad', 'you look tired'],
);
add('ask_name',
  ['wie heißt du', 'wer bist du', 'wie ist dein name', 'verrätst du mir deinen namen', 'sag mal, wie heißt du eigentlich', 'und du bist', 'wie darf ich dich nennen'],
  ['what\'s your name', 'who are you', 'what is your name', 'tell me your name', 'and you are', 'what should i call you', 'may i ask your name'],
);
add('ask_age',
  ['wie alt bist du', 'wie alt bist du denn', 'darf ich fragen, wie alt du bist', 'wann hast du geburtstag', 'bist du schon alt'],
  ['how old are you', 'what\'s your age', 'may i ask how old you are', 'when is your birthday', 'are you old'],
);
add('ask_job',
  ['was arbeitest du', 'was machst du (beruflich|so)', 'was ist deine arbeit', 'wo arbeitest du', 'was ist dein beruf', 'was machst du den ganzen tag', 'arbeitest du hier'],
  ['what do you do', 'what\'s your job', 'what is your work', 'where do you work', 'what do you do all day', 'do you work here', 'what\'s your profession'],
);
add('ask_family',
  ['hast du familie', 'wer ist deine familie', 'hast du kinder', 'bist du verheiratet', 'hast du einen partner', 'erzähl mir von deiner familie', 'wohnst du allein', 'wer wohnt bei dir', 'hast du geschwister'],
  ['do you have a family', 'who is your family', 'do you have kids', 'are you married', 'do you have a partner', 'tell me about your family', 'do you live alone', 'who lives with you', 'do you have siblings'],
);
add('ask_purpose',
  ['wofür lebst du', 'was gibt deinem leben sinn', 'was ist dir wichtig', 'was macht dich glücklich', 'was liebst du am meisten', 'wofür schlägt dein herz', 'was erfüllt dich', 'warum stehst du morgens auf', 'was bedeutet dir am meisten (im leben|)', 'was ist dir am wichtigsten (im leben|)'],
  ['what do you live for', 'what gives your life meaning', 'what matters to you', 'what makes you happy', 'what do you love most', 'what fills you', 'what is your purpose', 'why do you get up in the morning', 'what means the most to you', 'what is most important to you (in life|)'],
);
add('ask_dream',
  ['was willst du mal werden', 'was möchtest du werden, wenn du groß bist', 'was ist dein traum', 'wovon träumst du', 'hast du einen traum', 'was wünschst du dir'],
  ['what do you want to be', 'what do you want to be when you grow up', 'what is your dream', 'what do you dream of', 'do you have a dream', 'what do you wish for'],
);
add('ask_friend',
  ['wer ist dein bester freund', 'wer ist deine beste freundin', 'hast du freunde', 'mit wem verbringst du (am meisten|gern) zeit', 'wen magst du am liebsten', 'wer ist dir am nächsten'],
  ['who is your best friend', 'do you have friends', 'who do you spend (most|) time with', 'who do you like most', 'who is closest to you'],
);
add('ask_fav_place',
  ['wo bist du am liebsten', 'was ist dein lieblingsort', 'wo gefällt es dir am besten', 'wohin gehst du gern', 'hast du einen lieblingsplatz', 'wo fühlst du dich wohl'],
  ['where do you like to be', 'what is your favourite place', 'where do you like it best', 'where do you like to go', 'do you have a favorite spot', 'where do you feel at home'],
);
add('ask_likes',
  ['was magst du', 'was machst du gern', 'was ist dein hobby', 'was isst du am liebsten', 'was ist deine lieblingsbeschäftigung', 'was magst du am liebsten', 'was interessiert dich'],
  ['what do you like', 'what do you like to do', 'what\'s your hobby', 'what\'s your favourite food', 'what interests you', 'what do you enjoy'],
);
add('ask_village',
  ['erzähl mir von (eurem|deinem) dorf', 'wie ist es hier', 'was gibt es hier', 'wie viele leute wohnen hier', 'wie lange gibt es das dorf schon', 'was ist das für ein ort', 'wie heißt dieses dorf'],
  ['tell me about (your|the) village', 'what\'s it like here', 'what is there here', 'how many people live here', 'how old is the village', 'what is this place', 'what\'s this village called'],
);
add('ask_origin',
  ['woher kommst du', 'wo kommst du her', 'zu welchem volk gehörst du', 'welches land ist das hier', 'wo bist du geboren', 'bist du von hier', 'wie heißt euer land', 'woher kommst du (ursprünglich|eigentlich|)', 'wo bist du geboren', 'wo kommst du her'],
  ['where are you from', 'where do you come from', 'what people are you', 'what land is this', 'where were you born', 'are you from here', 'what is your land called', 'where are you from (originally|)', 'where were you born', 'where do you come from'],
);
add('ask_weather',
  ['wie ist das wetter', 'wird es regnen', 'regnet es heute noch', 'was für ein wetter', 'schönes wetter heute, oder', 'welche jahreszeit ist', 'ist es kalt', 'wie spät ist es', 'wie wird das wetter (heute|morgen|)', 'wie ist das wetter (heute|gerade|)', 'regnet es heute noch'],
  ['how is the weather', 'will it rain', 'is it going to rain today', 'what weather is it', 'nice weather today, isn\'t it', 'what season is it', 'is it cold', 'what time is it', 'what will the weather be like', 'how is the weather (today|now|)', 'will it rain today'],
);
add('ask_river',
  ['wohin fließt der fluss', 'wo ist der fluss', 'gibt es hier einen fluss', 'gibt es einen see in der nähe', 'wo kann man schwimmen', 'wo ist das wasser', 'woher kommt das wasser'],
  ['where does the river go', 'where is the river', 'is there a river here', 'is there a lake nearby', 'where can i swim', 'where is the water', 'where does the water come from'],
);
add('ask_where',
  ['wo ist der {place_de}', 'wie komme ich zum {place_de}', 'wo finde ich den {place_de}', 'wo geht es zum {place_de}', 'wo ist das café', 'wo ist der markt', 'kannst du mir den weg zeigen', 'wo bin ich hier'],
  ['where is the {place_en}', 'how do i get to the {place_en}', 'where can i find the {place_en}', 'which way to the {place_en}', 'where is the cafe', 'can you show me the way', 'where am i'],
);
add('ask_history',
  ['was ist hier passiert', 'gibt es neuigkeiten', 'was gibt\'s neues', 'erzähl mir was vom dorf', 'was war los', 'gab es einen sturm', 'was ist neulich passiert'],
  ['what happened here', 'any news', 'what\'s new', 'tell me something about the village', 'what was going on', 'was there a storm', 'what happened lately'],
);
add('ask_animals',
  ['gibt es hier tiere', 'welche tiere leben hier', 'hast du ein haustier', 'magst du tiere', 'wo sind die rehe', 'gibt es füchse hier'],
  ['are there animals here', 'what animals live here', 'do you have a pet', 'do you like animals', 'where are the deer', 'are there foxes here'],
);
add('ask_stars',
  ['magst du die sterne', 'siehst du gern in den himmel', 'was ist da oben am himmel', 'kennst du die sterne', 'gibt es andere welten'],
  ['do you like the stars', 'do you like looking at the sky', 'what is up there in the sky', 'do you know the stars', 'are there other worlds'],
);
add('ask_world',
  ['was ist das für eine welt', 'wie ist eure welt', 'was weißt du über diese welt', 'wer hat die welt gemacht', 'wie groß ist die welt', 'gibt es noch andere völker'],
  ['what kind of world is this', 'what is your world like', 'what do you know about this world', 'who made the world', 'how big is the world', 'are there other peoples'],
);
add('ask_travelers',
  ['warum kommen reisende hierher', 'weißt du, wer ich bin', 'was bin ich für dich', 'woher kommen reisende wie ich', 'was denkt ihr über reisende', 'weißt du, woher ich komme'],
  ['why do travellers come here', 'do you know who i am', 'what am i to you', 'where do travelers like me come from', 'what do you think of travelers', 'do you know where i come from'],
);
add('ask_about_me',
  ['magst du mich', 'was hältst du von mir', 'wie findest du mich', 'bin ich dein freund', 'sind wir freunde', 'was denkst du über mich', 'hast du mich gern'],
  ['do you like me', 'what do you think of me', 'are we friends', 'am i your friend', 'how do you see me', 'do you care about me'],
);
add('why_rest',
  ['ich bin hier, um mich auszuruhen', 'ich brauche ruhe', 'ich will einfach entspannen', 'ich suche frieden', 'ich spiele, um abzuschalten', 'hier kann ich durchatmen', 'ich will mal runterkommen'],
  ['i\'m here to rest', 'i need peace', 'i just want to relax', 'i\'m looking for peace', 'i play to switch off', 'here i can breathe', 'i want to calm down'],
);
add('why_adventure',
  ['ich suche abenteuer', 'ich will die welt entdecken', 'ich will ferne länder sehen', 'ich bin auf reisen', 'ich will alles erkunden', 'ich liebe abenteuer'],
  ['i\'m looking for adventure', 'i want to discover the world', 'i want to see far lands', 'i\'m travelling', 'i want to explore everything', 'i love adventure'],
);
add('why_build',
  ['ich baue gern', 'ich will ein haus bauen', 'ich möchte etwas erschaffen', 'ich bin hier, um zu bauen', 'ich will ein dorf bauen', 'ich gestalte gern'],
  ['i like to build', 'i want to build a house', 'i want to create something', 'i\'m here to build', 'i want to build a village', 'i love making things'],
);
add('why_friends',
  ['ich suche freunde', 'ich will dazugehören', 'ich bin allein und suche menschen', 'ich möchte euch kennenlernen', 'ich will nicht mehr allein sein', 'ich suche ein zuhause'],
  ['i\'m looking for friends', 'i want to belong', 'i\'m alone and looking for people', 'i want to get to know you', 'i don\'t want to be alone anymore', 'i\'m looking for a home'],
);
add('why_beauty',
  ['ich mag die schöne landschaft', 'die welt ist so schön', 'ich schaue mir gern die natur an', 'ich liebe die sonnenuntergänge hier', 'ich bin wegen der schönheit hier'],
  ['i love the beautiful landscape', 'the world is so beautiful', 'i like looking at nature', 'i love the sunsets here', 'i\'m here for the beauty'],
);
add('feel_sad',
  ['ich bin traurig', 'mir geht es nicht gut', 'ich hatte einen schweren tag', 'ich fühle mich (einsam|allein)', 'alles ist gerade schwer', 'ich bin müde vom leben', 'mir ist zum weinen', 'es war ein schlechter tag'],
  ['i\'m sad', 'i\'m not feeling well', 'i had a hard day', 'i feel (lonely|alone)', 'everything is hard right now', 'i\'m tired of everything', 'i feel like crying', 'it was a bad day'],
);
add('feel_happy',
  ['ich bin glücklich', 'mir geht es super', 'ich hatte einen tollen tag', 'heute ist ein schöner tag', 'ich freue mich so', 'mir geht\'s gut'],
  ['i\'m happy', 'i feel great', 'i had a great day', 'today is a beautiful day', 'i\'m so glad', 'i\'m doing well'],
);
add('compliment',
  ['du bist (so|sehr|) (nett|lieb|freundlich|klug|schön)', 'ich mag dein lachen', 'du hast ein schönes zuhause', 'du bist toll', 'dein garten ist wunderschön', 'du machst das super', 'du bist ein guter mensch'],
  ['you are (so|very|) (kind|nice|sweet|clever|beautiful)', 'i like your smile', 'you have a lovely home', 'you\'re great', 'your garden is beautiful', 'you do that really well', 'you\'re a good person'],
);
add('love',
  ['ich hab dich lieb', 'ich mag dich (sehr|so|)', 'ich liebe dich', 'du bist mir wichtig', 'ich hab dich gern', 'du bedeutest mir viel'],
  ['i love you', 'i like you (a lot|so much|)', 'you mean a lot to me', 'you\'re important to me', 'i care about you', 'i\'m fond of you'],
);
add('hug',
  ['willst du eine umarmung', 'darf ich dich umarmen', 'komm her, lass dich drücken', 'umarmung', 'brauchst du eine umarmung'],
  ['do you want a hug', 'can i hug you', 'come here, let me hug you', 'hug', 'do you need a hug'],
);
add('comfort',
  ['alles wird gut', 'ich bin für dich da', 'kopf hoch', 'du schaffst das', 'mach dir keine sorgen', 'ich helfe dir', 'du bist nicht allein'],
  ['everything will be ok', 'i\'m here for you', 'chin up', 'you can do it', 'don\'t worry', 'i\'ll help you', 'you\'re not alone'],
);
add('invite_walk',
  ['willst du mit mir spazieren gehen', 'kommst du mit', 'lass uns ein stück gehen', 'gehst du mit mir', 'begleitest du mich', 'komm mit mir', 'lass uns zusammen gehen'],
  ['do you want to go for a walk with me', 'are you coming with me', 'let\'s walk a bit', 'will you walk with me', 'will you come with me', 'come with me', 'let\'s go together'],
);
add('invite_place',
  ['willst du mit mir zum {place_de}', 'lass uns zum {place_de} gehen', 'kommst du mit an den {place_de}', 'hast du lust auf den {place_de}', 'gehen wir zum {place_de}', 'komm, wir gehen an den {place_de}', 'wollen wir zum {place_de} gehen'],
  ['do you want to go to the {place_en} with me', 'let\'s go to the {place_en}', 'come with me to the {place_en}', 'shall we go to the {place_en}', 'want to see the {place_en}', 'let\'s visit the {place_en}', 'how about the {place_en}'],
);
add('invite_eat',
  ['willst du mit mir essen', 'lass uns zusammen essen', 'hast du hunger, wollen wir essen gehen', 'essen wir zusammen', 'kommst du mit ins café', 'wollen wir zusammen kochen', 'ich lade dich zum essen ein'],
  ['do you want to eat with me', 'let\'s eat together', 'are you hungry, shall we eat', 'shall we have lunch together', 'come to the cafe with me', 'shall we cook together', 'let me treat you to a meal'],
);
add('invite_play',
  ['willst du spielen', 'spielst du mit mir', 'lass uns fangen spielen', 'wollen wir verstecken spielen', 'spielen wir was'],
  ['do you want to play', 'will you play with me', 'let\'s play tag', 'shall we play hide and seek', 'let\'s play something'],
);
add('offer_help',
  ['kann ich dir helfen', 'brauchst du hilfe', 'kann ich was für dich tun', 'soll ich dir helfen', 'wie kann ich helfen', 'brauchst du etwas'],
  ['can i help you', 'do you need help', 'can i do something for you', 'shall i help you', 'how can i help', 'do you need anything'],
);
add('give',
  ['willst du {food_de} essen', 'möchtest du {food_de}', 'ich hab {food_de} für dich', 'hast du hunger, ich hab {food_de}', 'magst du {food_de}', 'ich hab (was|etwas|ein geschenk) für dich', 'das ist für dich', 'hier, für dich', 'ein geschenk für dich', 'nimm das', 'das schenk ich dir', 'möchtest du das haben', 'hier, nimm', 'für dich', 'ich möchte dir was schenken'],
  ['do you want {food_en}', 'would you like {food_en}', 'i have {food_en} for you', 'are you hungry, i have {food_en}', 'do you like {food_en}', 'i have (something|a present|a gift) for you', 'this is for you', 'here, for you', 'a gift for you', 'take this', 'i\'m giving you this', 'do you want this', 'here, take it', 'for you', 'i want to give you something'],
);
add('ask_help',
  ['kannst du mir helfen', 'ich brauche hilfe', 'ich habe mich verlaufen', 'weißt du, wo ich schlafen kann', 'wo kann ich hier essen', 'ich bin neu hier, was soll ich tun'],
  ['can you help me', 'i need help', 'i\'m lost', 'do you know where i can sleep', 'where can i eat here', 'i\'m new here, what should i do'],
);
add('joke',
  ['erzähl mir einen witz', 'kennst du einen witz', 'bring mich zum lachen', 'sag was lustiges', 'hast du einen witz für mich'],
  ['tell me a joke', 'do you know a joke', 'make me laugh', 'say something funny', 'got a joke for me'],
);
add('story',
  ['erzähl mir eine geschichte', 'kennst du eine geschichte', 'erzähl mir was', 'wie war es früher hier', 'erzähl mir eine sage'],
  ['tell me a story', 'do you know a story', 'tell me something', 'what was it like here long ago', 'tell me a legend'],
);
add('ask_doing',
  ['was machst du (da|gerade|grad|jetzt|)', 'was baust du (da|gerade|)', 'woran arbeitest du (gerade|)', 'was tust du (da|gerade)', 'was ist das, woran du arbeitest', 'was hast du vor', 'wohin gehst du', 'wo willst du hin', 'was machst du hier', 'bist du beschäftigt', 'was treibst du so'],
  ['what are you doing (there|right now|now|)', 'what are you building (there|)', 'what are you working on', 'what\'s that you\'re working on', 'what are you up to', 'where are you going', 'what are you making', 'what are you doing here', 'are you busy', 'what keeps you busy'],
);
add('show_work',
  ['zeig mir, was du machst', 'erklär mir deine arbeit', 'wie machst du das', 'kannst du mir das zeigen', 'zeig mir deine arbeit', 'wie funktioniert das', 'bring mir das bei', 'darf ich zusehen', 'erzähl mir mehr über deine arbeit', 'zeig mal', 'zeig mir wie das geht', 'ich will sehen wie du arbeitest', 'ja (bitte|gern|) zeig (es|) mir', 'ja zeig mal', 'oh ja, zeig mal', 'ja, das will ich sehen'],
  ['show me what you do', 'explain your work to me', 'how do you do that', 'can you show me', 'show me your work', 'how does that work', 'teach me that', 'can i watch', 'tell me more about your work', 'show me', 'show me how it\'s done', 'i want to see how you work', 'yes (please|) show me', 'yes show it to me', 'oh yes, show me', 'yes, i want to see that'],
);
add('more',
  ['erzähl mir mehr', 'und dann', 'wie ging es weiter', 'mehr bitte', 'was noch', 'erzähl weiter', 'echt, und weiter', 'das ist spannend, erzähl mehr'],
  ['tell me more', 'and then', 'what happened next', 'more please', 'what else', 'go on', 'really, and then', 'that\'s exciting, tell me more'],
);
add('yes',
  ['ja', 'ja gern', 'na klar', 'okay', 'sicher', 'gern', 'auf jeden fall', 'ja, bitte', 'gute idee', 'jup'],
  ['yes', 'yes please', 'sure', 'okay', 'of course', 'gladly', 'definitely', 'yeah', 'good idea', 'yep'],
);
add('no',
  ['nein', 'nein danke', 'lieber nicht', 'heute nicht', 'nö', 'ich glaube nicht', 'auf keinen fall', 'jetzt nicht'],
  ['no', 'no thanks', 'rather not', 'not today', 'nope', 'i don\'t think so', 'no way', 'not now'],
);
// what the people do not know: the real world's things, nonsense — they answer kindly that they don't understand
// v0.72 · kindness: busy and alone are wishes they respect (they give you space); rude is answered calmly, with a
// boundary (sprache_game.js); a feast leads to a deed (a gift is 'give', with food offered)
add('busy',
  ['ich hab (gerade|grad|jetzt|heute|) keine zeit', 'heute (nicht|geht es nicht|passt es nicht)', 'ich hab zu tun', 'nicht jetzt', 'später (vielleicht|)', 'jetzt nicht', 'ich bin (gerade|grad|) beschäftigt', 'ich muss (erst|noch) was erledigen', 'lass uns später reden', 'ein andermal', 'vielleicht später', 'gerade ist schlecht', 'ich hab grad den kopf voll', 'moment, ich bin beschäftigt', 'warte, ich mach gerade was', 'ich komm später wieder'],
  ['i don\'t have time (right now|now|today|)', 'not today', 'i\'m busy', 'not now', 'later (maybe|)', 'maybe later', 'i\'m (a bit|really|) busy (right now|)', 'i have (things|stuff) to do', 'let\'s talk later', 'another time', 'not right now', 'now is not a good time', 'hold on, i\'m busy', 'wait, i\'m doing something', 'i\'ll come back later'],
);
add('alone',
  ['lass mich (bitte|) in ruhe', 'ich will (gerade|grad|) allein sein', 'ich brauche (etwas|ein bisschen|) abstand', 'ich brauch (etwas|) zeit für mich', 'ich möchte (lieber|) allein sein', 'geh (bitte|) weg', 'ich will nicht reden', 'mir ist nicht nach reden', 'lass mich (einfach|) mal', 'bitte nicht stören', 'ich will gerade niemanden sehen', 'ich bin lieber für mich'],
  ['leave me alone (please|)', 'i (want|need) to be alone', 'i need (some|a little|) space', 'i need (some|) time for myself', 'i\'d rather be alone', 'go away (please|)', 'i don\'t want to talk', 'i\'m not in the mood to talk', 'give me some space', 'just let me be', 'please don\'t disturb me', 'i don\'t want to see anyone right now'],
);
add('rude',
  ['du bist (so|echt|total|) (dumm|blöd|doof|hässlich|nervig|langweilig|nutzlos)', 'halt die klappe', 'halt\'s maul', 'du nervst', 'ich hasse dich', 'verpiss dich', 'du bist ein idiot', 'keiner mag dich', 'du bist mir egal', 'hau ab du', 'was für ein dummer mensch', 'du stinkst', 'du kannst gar nichts', 'du bist peinlich', 'deine arbeit ist mist', 'blödes dorf', 'ihr seid alle dumm', 'ich hasse euch alle'],
  ['you are (so|really|totally|) (stupid|dumb|ugly|annoying|boring|useless)', 'shut up', 'shut your mouth', 'you\'re annoying', 'i hate you', 'piss off', 'you\'re an idiot', 'nobody likes you', 'i don\'t care about you', 'get lost you', 'what a stupid person', 'you stink', 'you can\'t do anything', 'you\'re pathetic', 'your work is garbage', 'stupid village', 'you\'re all stupid', 'i hate you all'],
);
add('celebrate',
  ['lass uns (ein fest|) feiern', 'wollen wir (ein fest|) feiern', 'machen wir ein fest', 'ein laternenfest', 'lass uns ein laternenfest machen', 'feiern wir zusammen', 'wie wär\'s mit einem fest', 'ich möchte ein fest für euch', 'lasst uns laternen steigen lassen', 'eine party', 'lass uns eine party machen', 'heute wird gefeiert', 'ich lade alle zum fest ein'],
  ['let\'s (have a party|celebrate|have a celebration|have a festival)', 'shall we celebrate', 'a lantern festival', 'let\'s make a lantern festival', 'let\'s celebrate together', 'how about a festival', 'i want a festival for you all', 'let\'s release lanterns', 'a party', 'let\'s throw a party', 'tonight we celebrate', 'i invite everyone to a festival'],
);
add('unknown',
  ['{gib}', '{gib} {gib}', '{gib} {gib} {gib}', 'äh {gib}', '{gib} {gib}?', 'was weißt du über {topic_de}', 'erklär mir {topic_de}', 'was hältst du von {topic_de}', 'wie viel ist sieben mal acht', 'wie viele megabyte hat ein gigabyte', 'wer gewinnt das spiel heute abend', 'was ist die beste grafikkarte',
   'ich hasse (regen|montage|hausaufgaben|kälte|spinnen)', 'ich mag (keinen winter|kein gemüse|keinen regen)', 'das spiel ist (schwer|blöd|langweilig|zu einfach)', 'mein bruder nervt', 'die schule ist doof', 'meine hausaufgaben sind schwer', 'ich hab heute mathe geschrieben',
   'was ist die hauptstadt von frankreich', 'erklär mir quantenphysik', 'wer hat die wahl gewonnen', 'was ist bitcoin', 'kennst du das internet', 'wie funktioniert ein computer', 'asdf jklö', 'blub blub', 'wie lautet die wurzel aus zwei', 'welches handy soll ich kaufen', 'was läuft im fernsehen', 'wer ist der präsident', 'rechne mir das aus'],
  ['{gib}', '{gib} {gib}', '{gib} {gib} {gib}', 'um {gib}', '{gib} {gib}?', 'what do you know about {topic_en}', 'explain {topic_en} to me', 'what do you think about {topic_en}', 'what is seven times eight', 'how many megabytes are in a gigabyte', 'who wins the game tonight', 'what is the best graphics card',
   'i hate (rain|mondays|homework|the cold|spiders)', 'i don\'t like (winter|vegetables|rain)', 'this game is (hard|stupid|boring|too easy)', 'my brother is annoying', 'school is dumb', 'my homework is hard', 'i had a math test today','what is the capital of france', 'explain quantum physics', 'who won the election', 'what is bitcoin', 'do you know the internet', 'how does a computer work', 'asdf qwer', 'blah blah', 'what is the square root of two', 'which phone should i buy', 'what\'s on tv', 'who is the president', 'calculate this for me'],
);

// v0.74 · Wohnen: their houses, the materials, how one builds, the world's ways of building — and a house to buy
add('ask_house',
  ['erzähl mir von deinem haus', 'wie ist dein haus gebaut', 'woraus ist dein haus', 'woraus ist euer haus gebaut', 'wer hat dein haus gebaut', 'schönes haus, wie habt ihr das gebaut', 'was für ein haus ist das', 'in welchem stil ist dein haus', 'warum sehen eure häuser so aus', 'woraus baut ihr eure häuser', 'warum habt ihr so ein dach', 'wie wohnst du', 'wie ist es in deinem haus', 'ist dein haus warm im winter', 'wie baut ihr hier eure häuser', 'ist euer haus aus (holz|stein|lehm)', 'woraus ist euer dach', 'warum habt ihr so dicke wände'],
  ['tell me about your house', 'how is your house built', 'what is your house made of', 'what are your houses made of', 'who built your house', 'nice house, how did you build it', 'what kind of house is this', 'what style is your house', 'why do your houses look like this', 'what do you build your houses from', 'why is your roof like that', 'how do you live', 'what is it like in your house', 'is your house warm in winter', 'how do you build your houses here', 'is your house made of (wood|stone|clay)', 'what is your roof made of', 'why are your walls so thick'],
);
add('ask_material',
  ['wofür ist holz gut', 'was ist besser, holz oder stein', 'welches material nimmt man für ein dach', 'womit baut man am besten', 'was taugt lehm', 'ist stein besser als holz', 'welches baumaterial hält am längsten', 'was ist das beste material für wände', 'warum baut ihr mit (holz|stein|lehm|ziegeln)', 'woraus macht man ziegel', 'hält glas warm', 'brennt holz leicht', 'was ist gut an (holz|stein|lehm|glas|beton|stroh|schiefer|bambus)', 'ist (beton|stahl|marmor|kupfer) teuer', 'was hältst du von (holz|stein|lehm|schiefer|kupfer) als (dach|wand|boden)', 'ist (stroh|schiefer|kupfer|holz) gut fürs dach', 'taugt (marmor|glas|bambus) für wände', 'ist (holz|stein) ein gutes material', 'welches holz nimmt man zum bauen'],
  ['what is wood good for', 'which is better, wood or stone', 'what material is best for a roof', 'what is the best thing to build with', 'is clay any good', 'is stone better than wood', 'which building material lasts longest', 'what is the best material for walls', 'why do you build with (wood|stone|clay|bricks)', 'what are bricks made of', 'does glass keep warm', 'does wood burn easily', 'what is good about (wood|stone|clay|glass|concrete|thatch|slate|bamboo)', 'is (concrete|steel|marble|copper) expensive', 'what do you think of (wood|stone|clay|slate|copper) for a (roof|wall|floor)', 'is (thatch|slate|copper|wood) good for a roof', 'is (marble|glass|bamboo) good for walls', 'is (wood|stone) a good material', 'which wood is best for building'],
);
add('ask_how_build',
  ['wie baut man ein haus', 'wie baue ich ein haus', 'was kommt beim bauen zuerst', 'bring mir das bauen bei', 'wie macht man ein dach', 'wie baut man ein fundament', 'wie entsteht ein haus', 'was brauche ich für ein haus', 'erklär mir, wie man baut', 'wie fange ich mit dem bauen an', 'wie baut man stabile wände', 'worauf muss man beim hausbau achten', 'wie kann ich selbst ein haus bauen', 'wie baue ich mir ein eigenes haus', 'wie geht hausbau', 'was muss ich zuerst bauen'],
  ['how do you build a house', 'how do i build a house', 'what comes first when building', 'teach me how to build', 'how do you make a roof', 'how do you build a foundation', 'how is a house made', 'what do i need for a house', 'explain to me how to build', 'how do i start building', 'how do you build strong walls', 'what matters when you build a house', 'how can i build a house of my own', 'how do i make my own house', 'how does building a house work', 'what should i build first'],
);
add('want_buy_house',
  ['ich möchte ein haus kaufen', 'kann ich hier ein haus kaufen', 'gibt es häuser zu kaufen', 'was kostet ein haus', 'ich will hier wohnen', 'ich suche ein zuhause', 'verkauft jemand ein haus', 'wo kann ich mein haus bauen', 'ich hätte gern ein eigenes haus', 'gibt es noch einen freien bauplatz', 'kann ich ein grundstück kaufen', 'ich möchte hier leben', 'zeig mir die häuser zum verkauf', 'ich will ein haus', 'wie viel kostet ein grundstück'],
  ['i want to buy a house', 'can i buy a house here', 'are there houses for sale', 'how much does a house cost', 'i want to live here', 'i am looking for a home', 'is anyone selling a house', 'where can i build my house', 'i would like a house of my own', 'is there a free plot', 'can i buy some land', 'i would like to live here', 'show me the houses for sale', 'i want a house', 'how much is a plot of land'],
);
// v0.75 · a car of your own (wohnen.js: the dealer's cards)
add('want_buy_car',
  ['ich möchte ein auto kaufen', 'kann ich hier ein auto kaufen', 'wo bekomme ich ein auto', 'verkaufst du autos', 'gibt es hier autos zu kaufen', 'was kostet ein auto', 'wie viel kostet ein auto', 'ich brauche ein auto', 'ich hätte gern ein auto', 'ich will ein auto', 'ich suche einen wagen', 'kann ich einen wagen kaufen', 'wo gibt es ein autohaus', 'ich will fahren, hast du ein auto', 'ich möchte ein eigenes auto', 'zeig mir die autos', 'ich will mit dem auto fahren', 'habt ihr ein auto für mich', 'ich suche ein auto zum kaufen', 'wo kann ich ein auto kaufen', 'wo kann man hier autos kaufen', 'wo bekommt man einen wagen', 'wo gibt es hier autos', 'wo kriege ich ein auto her'],
  ['i want to buy a car', 'can i buy a car here', 'where can i get a car', 'do you sell cars', 'are there cars for sale here', 'what does a car cost', 'how much does a car cost', 'i need a car', 'i would like a car', 'i want a car', 'i am looking for a car', 'can i buy a vehicle', 'where is a car dealer', 'i want to drive, do you have a car', 'i would like my own car', 'show me the cars', 'i want to go by car', 'do you have a car for me', 'i am looking for a car to buy', 'where can i buy a car', 'where do they sell cars here', 'where do i get a car around here'],
);
add('ask_architecture',
  ['welche baustile kennst du', 'erzähl mir von architektur', 'was ist fachwerk', 'was ist bauhaus', 'wie bauen andere völker', 'welche häuser findest du am schönsten', 'kennst du berühmte häuser', 'wie baut man in anderen ländern', 'was ist ein riad', 'wie baut man im schnee', 'wie baut man in der wüste', 'was für häuser gibt es auf der welt', 'was ist ein passivhaus', 'wie bauen die menschen in (japan|china|marokko|afrika|norwegen|amerika)', 'wie wohnt man in anderen ländern', 'was sind die schönsten gebäude der welt', 'welche gebäude sind berühmt', 'was ist gotik'],
  ['what building styles do you know', 'tell me about architecture', 'what is timber framing', 'what is bauhaus', 'how do other peoples build', 'which houses do you find most beautiful', 'do you know famous houses', 'how do people build in other countries', 'what is a riad', 'how do you build in the snow', 'how do you build in the desert', 'what kinds of houses are there in the world', 'what is a passive house', 'how do people build in (japan|china|morocco|africa|norway|america)', 'how do people live in other countries', 'which are the most beautiful buildings', 'which buildings are famous', 'what is gothic architecture'],
);

// ---- the vocabulary of every topic: frames × words, so the network learns the words of a topic and not only the
// sentences above (a new phrasing with a known word still finds its meaning)
const LEX = {
  ask_animals: [['tiere', 'tieren', 'den tieren', 'den tieren hier', 'tier', 'reh', 'rehe', 'hirsch', 'fuchs', 'füchse', 'hasen', 'hase', 'vögel', 'vogel', 'schafe', 'katze', 'hund', 'haustier', 'pferde', 'eichhörnchen', 'wildschwein'],
    ['animals', 'the animals', 'the animals here', 'wildlife', 'animal', 'deer', 'fox', 'foxes', 'rabbits', 'rabbit', 'birds', 'bird', 'sheep', 'cat', 'dog', 'pet', 'horses', 'squirrel', 'boar']],
  ask_stars: [['sterne', 'stern', 'himmel', 'mond', 'planeten', 'sternschnuppe', 'galaxie', 'weltraum', 'nachthimmel', 'sternbilder'],
    ['stars', 'star', 'sky', 'moon', 'planets', 'shooting star', 'galaxy', 'space', 'night sky', 'constellations']],
  ask_origin: [['herkunft', 'heimat', 'geburtsort', 'deinem volk', 'deinem land', 'deinen wurzeln', 'wo du aufgewachsen bist', 'deiner heimat'],
    ['origin', 'homeland', 'birthplace', 'your people', 'your land', 'your roots', 'where you grew up', 'your home country']],
  ask_weather: [['wetter', 'regen', 'sonne', 'schnee', 'wind', 'gewitter', 'wolken', 'jahreszeit', 'sommer', 'winter', 'frühling', 'herbst', 'uhrzeit', 'kälte', 'hitze'],
    ['weather', 'rain', 'sunshine', 'snow', 'wind', 'storm', 'clouds', 'season', 'summer', 'winter', 'spring', 'autumn', 'time', 'cold', 'heat']],
  ask_river: [['fluss', 'see', 'wasser', 'bach', 'ufer', 'schwimmen', 'baden', 'angeln', 'wasserfall', 'teich'],
    ['river', 'lake', 'water', 'stream', 'shore', 'swimming', 'bathing', 'fishing', 'waterfall', 'pond']],
  ask_history: [['neuigkeiten', 'neues', 'ereignisse', 'gerüchte', 'klatsch', 'dem sturm', 'dem fest', 'dem letzten tag', 'dem dorfleben'],
    ['news', 'new things', 'events', 'rumours', 'gossip', 'the storm', 'the festival', 'yesterday', 'village life']],
  story: [['einer geschichte', 'einem märchen', 'einer sage', 'einer legende', 'früher', 'alten zeiten', 'den alten tagen', 'deiner kindheit'],
    ['a story', 'a fairy tale', 'a legend', 'a tale', 'the old days', 'long ago', 'your childhood', 'old times']],
  joke: [['einem witz', 'etwas lustigem', 'einem scherz', 'was zum lachen', 'einem rätsel'],
    ['a joke', 'something funny', 'a pun', 'something to laugh about', 'a riddle']],
  ask_family: [['familie', 'kindern', 'kind', 'sohn', 'tochter', 'mann', 'frau', 'partner', 'partnerin', 'eltern', 'mutter', 'vater', 'geschwistern', 'bruder', 'schwester', 'enkeln'],
    ['family', 'kids', 'children', 'son', 'daughter', 'husband', 'wife', 'partner', 'parents', 'mother', 'father', 'siblings', 'brother', 'sister', 'grandchildren']],
  ask_job: [['arbeit', 'beruf', 'job', 'werkstatt', 'handwerk', 'aufgabe', 'tagwerk', 'baustelle', 'feld', 'laden'],
    ['work', 'job', 'profession', 'workshop', 'craft', 'task', 'daily work', 'building site', 'field', 'shop']],
  ask_purpose: [['sinn', 'lebenssinn', 'glück', 'erfüllung', 'deinem leben', 'deinem herzen', 'deinem ziel', 'dem was dir wichtig ist'],
    ['meaning', 'purpose', 'happiness', 'fulfilment', 'your life', 'your heart', 'your goal', 'what matters to you']],
  ask_likes: [['hobbys', 'hobby', 'lieblingsessen', 'lieblingsfarbe', 'lieblingssachen', 'deinen interessen', 'deiner freizeit', 'dem was du gern machst'],
    ['hobbies', 'hobby', 'favourite food', 'favorite colour', 'favourite things', 'your interests', 'your free time', 'what you enjoy']],
  ask_friend: [['freunden', 'freund', 'freundin', 'besten freund', 'besten freundin', 'freundschaft', 'den menschen die du magst'],
    ['friends', 'friend', 'best friend', 'friendship', 'the people you like', 'your buddies']],
  ask_fav_place: [['lieblingsort', 'lieblingsplatz', 'deinem lieblingsort', 'schönen orten', 'deinem stillen platz'],
    ['favourite place', 'favorite spot', 'your favourite place', 'beautiful places', 'your quiet spot']],
  ask_world: [['dieser welt', 'eurer welt', 'den ländern', 'den völkern', 'der herzwelt', 'der ganzen welt'],
    ['this world', 'your world', 'the lands', 'the peoples', 'the heartworld', 'the whole world']],
  ask_travelers: [['reisenden', 'reisenden wie mir', 'mir', 'den fremden', 'leuten von woanders'],
    ['travellers', 'travelers like me', 'me', 'strangers', 'people from elsewhere']],
  ask_material: [['holz', 'stein', 'ziegeln', 'lehm', 'stroh', 'reet', 'schiefer', 'dachziegeln', 'glas', 'beton', 'stahl', 'bambus', 'marmor', 'kupfer', 'baustoffen', 'baumaterial'],
    ['wood', 'stone', 'bricks', 'clay', 'straw', 'thatch', 'slate', 'roof tiles', 'glass', 'concrete', 'steel', 'bamboo', 'marble', 'copper', 'building materials', 'materials']],
  ask_architecture: [['architektur', 'baustilen', 'fachwerk', 'bauhaus', 'jugendstil', 'gotik', 'kathedralen', 'iglus', 'pfahlbauten', 'passivhäusern', 'baukunst'],
    ['architecture', 'building styles', 'timber framing', 'bauhaus', 'art nouveau', 'gothic', 'cathedrals', 'igloos', 'stilt houses', 'passive houses']],
  want_buy_house: [['dem hauskauf', 'einem eigenen haus', 'grundstücken', 'bauplätzen', 'häusern zum verkauf', 'den hauspreisen'],
    ['buying a house', 'a house of my own', 'plots of land', 'building plots', 'houses for sale', 'house prices']],
  want_buy_car: [['einem auto', 'autos', 'dem autokauf', 'einem wagen', 'einem eigenen auto', 'den autopreisen', 'einem autohaus'],
    ['a car', 'cars', 'buying a car', 'a vehicle', 'a car of my own', 'car prices', 'a car dealer']],
  ask_house: [['deinem haus', 'eurem haus', 'deinem zuhause', 'eurem dach', 'euren häusern', 'deinen wänden'],
    ['your house', 'your home', 'your roof', 'your houses', 'your walls']],
};
// frames for the topics (German, English); {k} a word of the topic
const QF = [['erzähl mir von {k}', 'erzähl mir was über {k}', 'was weißt du über {k}', 'wie ist das mit {k}', 'was ist mit {k}', 'ich will mehr über {k} wissen', 'sag mal was zu {k}', 'ich hab eine frage zu {k}', 'reden wir über {k}', 'kannst du mir was zu {k} sagen', '{k}'],
  ['tell me about {k}', 'tell me something about {k}', 'what do you know about {k}', 'what about {k}', 'i want to know more about {k}', 'say something about {k}', 'i have a question about {k}', 'let\'s talk about {k}', 'can you tell me about {k}', '{k}']];
for (const id in LEX) {
  const e = I.find((x) => x[0] === id); if (!e) continue;
  for (let L = 0; L < 2; L++) for (const f of QF[L]) for (const k of LEX[id][L]) (L ? e[2] : e[1]).push(f.replace('{k}', k));
}
// statements: the player's feelings and reasons, frames × words
const ST = {
  feel_sad: [['traurig', 'niedergeschlagen', 'einsam', 'allein', 'erschöpft', 'kaputt', 'gestresst', 'ängstlich', 'besorgt', 'schlecht drauf', 'unglücklich', 'deprimiert'],
    ['sad', 'down', 'lonely', 'alone', 'exhausted', 'worn out', 'stressed', 'anxious', 'worried', 'in a bad mood', 'unhappy', 'depressed']],
  feel_happy: [['glücklich', 'froh', 'fröhlich', 'super drauf', 'zufrieden', 'gut gelaunt', 'begeistert', 'dankbar'],
    ['happy', 'glad', 'cheerful', 'in a great mood', 'content', 'excited', 'grateful', 'joyful']],
  compliment: [['nett', 'lieb', 'freundlich', 'klug', 'schlau', 'schön', 'hübsch', 'toll', 'wunderbar', 'witzig', 'stark', 'fleißig', 'mutig', 'herzlich'],
    ['kind', 'nice', 'sweet', 'clever', 'smart', 'beautiful', 'pretty', 'great', 'wonderful', 'funny', 'strong', 'hardworking', 'brave', 'warm']],
  why_rest: [['ruhe', 'frieden', 'stille', 'entspannung', 'erholung', 'eine pause', 'zeit zum durchatmen', 'einen ruhigen ort'],
    ['rest', 'peace', 'quiet', 'relaxation', 'a break', 'calm', 'time to breathe', 'a quiet place']],
  why_adventure: [['abenteuer', 'neue orte', 'ferne länder', 'entdeckungen', 'reisen', 'das unbekannte', 'geheimnisse', 'die weite welt'],
    ['adventure', 'new places', 'far lands', 'discoveries', 'journeys', 'the unknown', 'secrets', 'the wide world']],
  why_build: [['bauen', 'ein haus', 'eine burg', 'eine stadt', 'etwas eigenes', 'kreativität', 'gestalten', 'werken'],
    ['building', 'a house', 'a castle', 'a city', 'something of my own', 'creativity', 'designing', 'making things']],
  why_friends: [['freunde', 'gemeinschaft', 'menschen', 'ein zuhause', 'eine familie', 'zugehörigkeit', 'gesellschaft', 'nähe'],
    ['friends', 'community', 'people', 'a home', 'a family', 'belonging', 'company', 'closeness']],
  why_beauty: [['schönheit', 'die natur', 'die landschaft', 'sonnenuntergänge', 'die aussicht', 'blumen', 'farben', 'den himmel'],
    ['beauty', 'nature', 'the landscape', 'sunsets', 'the view', 'flowers', 'colours', 'the sky']],
  rude: [['idiot', 'trottel', 'depp', 'vollidiot', 'blödmann', 'dummkopf', 'loser', 'versager', 'schwachkopf', 'nervensäge', 'witzfigur'],
    ['idiot', 'moron', 'fool', 'loser', 'jerk', 'dummy', 'clown', 'failure', 'creep', 'pest', 'joke']],
};
const SF = {
  feel: [['ich bin {k}', 'ich fühle mich {k}', 'mir geht es {k}', 'heute bin ich {k}', 'ich bin so {k}', 'ich bin gerade {k}', 'irgendwie bin ich {k}'],
    ['i am {k}', 'i feel {k}', 'i\'m feeling {k}', 'today i\'m {k}', 'i\'m so {k}', 'i\'m {k} right now', 'somehow i\'m {k}']],
  comp: [['du bist {k}', 'du bist so {k}', 'du bist wirklich {k}', 'ich finde dich {k}', 'wie {k} du bist', 'du bist echt {k}'],
    ['you are {k}', 'you\'re so {k}', 'you\'re really {k}', 'i think you\'re {k}', 'how {k} you are', 'you are truly {k}']],
  why: [['ich suche {k}', 'ich bin hier wegen {k}', 'mir geht es um {k}', 'ich spiele für {k}', 'ich komme für {k}', 'ich brauche {k}', 'was ich will ist {k}', 'ich wünsche mir {k}'],
    ['i\'m looking for {k}', 'i\'m here for {k}', 'it\'s all about {k}', 'i play for {k}', 'i come for {k}', 'i need {k}', 'what i want is {k}', 'i wish for {k}']],
  insult: [['du {k}', 'du bist ein {k}', 'du bist so ein {k}', 'was für ein {k}', 'du bist echt ein {k}', '{k}'],
    ['you {k}', 'you\'re a {k}', 'you\'re such a {k}', 'what a {k}', 'you are a real {k}', '{k}']],
};
for (const id in ST) {
  const e = I.find((x) => x[0] === id); if (!e) continue;
  const F = id === 'compliment' ? SF.comp : id === 'rude' ? SF.insult : /^feel_/.test(id) ? SF.feel : SF.why;
  for (let L = 0; L < 2; L++) for (const f of F[L]) for (const k of ST[id][L]) (L ? e[2] : e[1]).push(f.replace('{k}', k));
}
const INTENTS = I.map((x) => x[0]);
// ---- v0.73: the game's other languages (lab/sprache/lang/<code>.js — the same meanings, written in each language): their
// templates (' ; ' between them), the topic words with their question frames, the statements with their frames, their own
// slot words and fillers. ML[lang][intent] = the templates of that language.
const LANGS = ['de', 'en'];
const ML = { de: {}, en: {} }, LSLOT = { de: {}, en: {} }, FILL = {
  de: ['hey', 'sag mal', 'du', 'bitte', 'mal', 'doch', 'eigentlich', 'ähm', 'hallo', 'hi'], en: ['hey', 'so', 'tell me', 'please', 'um', 'well', 'just', 'hello', 'hi'],
};
for (const [id, de, en] of I) { ML.de[id] = de; ML.en[id] = en; }
{
  const fs = require('fs'), path = require('path'), dir = path.join(__dirname, 'lang');
  const split = (x) => (Array.isArray(x) ? x : String(x || '').split(' ; ')).map((t) => t.trim()).filter(Boolean);
  const order = ['fr', 'es', 'it', 'pt', 'nl', 'pl', 'tr', 'ru', 'ar', 'zh', 'ja'];
  for (const code of order) {
    const f = path.join(dir, code + '.js'); if (!fs.existsSync(f)) continue;
    const L = require(f), T = ML[code] = {};
    LANGS.push(code); LSLOT[code] = L.slots || {}; FILL[code] = (L.fill || []).concat(split(L.intents && L.intents.greet).filter((t) => !/[{(]/.test(t)).slice(0, 3));
    for (const id of INTENTS) T[id] = split(L.intents && L.intents[id]);
    const qf = split(L.qf);
    for (const id in L.lex || {}) { if (!T[id]) continue; for (const fr of qf) for (const k of split(L.lex[id])) T[id].push(fr.replace('{k}', k)); }
    const sf = L.sf || {};
    for (const id in L.st || {}) {
      if (!T[id]) continue;
      const F = split(id === 'compliment' ? sf.comp : id === 'rude' ? sf.insult : /^feel_/.test(id) ? sf.feel : sf.why);
      for (const fr of F) for (const k of split(L.st[id])) T[id].push(fr.replace('{k}', k));
    }
    // (the keyboard mash is no language: every language has the made-up words as 'unknown' too)
    T.unknown = T.unknown.concat(['{gib}', '{gib} {gib}', '{gib} {gib} {gib}']);
  }
}
// ---- expansion
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function expand(tpl, r, lang) {
  let s = tpl;
  // (a|b|) — innermost first
  for (let k = 0; k < 20 && /\([^()]*\)/.test(s); k++) s = s.replace(/\(([^()]*)\)/, (m, inner) => { const p = inner.split('|'); return p[Math.floor(r() * p.length)]; });
  s = s.replace(/\{(\w+)\}/g, (m, k) => { const L = (lang && LSLOT[lang] && LSLOT[lang][k]) || SLOT[k]; return L ? L[Math.floor(r() * L.length)] : ''; });
  return s.replace(/\s+/g, ' ').trim();
}
// noise: a typo, a dropped word, a filler, a name, punctuation — the ways people really type (a script without spaces:
// no word dropped, no filler — a sign doubled or dropped instead)
const CJK = /[぀-ヿ㐀-鿿]/;
function noisy(s, r, lang) {
  if (CJK.test(s)) {
    const A = Array.from(s), x = r();
    if (x < 0.15 && A.length > 3) A.splice(1 + Math.floor(r() * (A.length - 2)), 1);
    else if (x < 0.3) { const E = lang === 'ja' ? ['ね', 'よ', 'か', '？', '！'] : ['吗', '呢', '啊', '？', '！']; A.push(E[Math.floor(r() * E.length)]); }
    else if (x < 0.4) A.unshift(SLOT.name[Math.floor(r() * SLOT.name.length)] + (r() < 0.5 ? '，' : ' '));
    return A.join('');
  }
  let w = s.split(' ');
  const x = r();
  if (x < 0.15 && w.length > 2) w.splice(Math.floor(r() * w.length), 1);
  else if (x < 0.32) { const F = FILL[lang] && FILL[lang].length ? FILL[lang] : FILL.en; if (r() < 0.5) w.unshift(F[Math.floor(r() * F.length)]); else w.push(F[Math.floor(r() * F.length)]); }
  else if (x < 0.42) { if (r() < 0.5) w.unshift(SLOT.name[Math.floor(r() * SLOT.name.length)]); else w.push(SLOT.name[Math.floor(r() * SLOT.name.length)]); }
  s = w.join(' ');
  if (r() < 0.2 && s.length > 4) { const i = 1 + Math.floor(r() * (s.length - 2)); const op = r(); s = op < 0.4 ? s.slice(0, i) + s.slice(i + 1) : op < 0.7 ? s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2) : s.slice(0, i) + s[i] + s.slice(i); }
  if (r() < 0.3) s += ['?', '!', '.', ' :)', '?!'][Math.floor(r() * 5)];
  if (r() < 0.25) s = s.charAt(0).toUpperCase() + s.slice(1);
  return s;
}
function examples(o) {
  o = o || {};
  const split = o.split || 'train', per = o.per || 40, r = rng(o.seed || 1234), langs = o.langs || LANGS;
  const out = [];
  for (const id of INTENTS) {
    for (const lang of langs) {
      const L = ML[lang] && ML[lang][id]; if (!L || !L.length) continue;
      L.forEach((tpl) => {
        // (held back by a hash of the template and its language, not its place in the list: a list of frames × words must
        // not hold every frame of one word back — the word would then be unknown, and the test would measure the word,
        // not the phrasing)
        const key = (lang === 'de' || lang === 'en' ? '' : lang + ':') + tpl;
        let hh = 0x811c9dc5; for (let q = 0; q < key.length; q++) { hh ^= key.charCodeAt(q); hh = Math.imul(hh, 0x01000193); }
        const held = ((hh >>> 0) % 5) === 4;
        if ((split === 'test') !== held) return;
        const n = Math.max(3, Math.round(per * (split === 'test' ? 0.5 : 1) / Math.max(1, L.length / 8)));
        for (let k = 0; k < n; k++) { const s = expand(tpl, r, lang); out.push({ text: split === 'test' && k === 0 ? s : noisy(s, r, lang), intent: id, lang, de: lang === 'de' }); }
      });
    }
  }
  return out;
}
module.exports = { INTENTS, SLOT, examples, TEMPLATES: I, LANGS, ML };
