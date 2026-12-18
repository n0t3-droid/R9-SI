// ============================================================================
// Bauwissen · what the people know of building (v0.74). As data: sixteen materials and what each is good for (seven
// qualities, 0–3), how each people builds and why (its land), how a house is made step by step, ten ways of building
// from the wide world. Said in all 13 languages from small translated pieces — a material's name, a quality, a reason, a
// style's line — put into each language's own sentences (no line is stitched across languages).
//   B.material(lang, id)        "Wood keeps warm and is light – but it burns easily. Good for walls and roofs."
//   B.house(lang, landKey, pp)  "Our house is built the way the Wellari build: walls of plaster, a roof of tiles. …"
//   B.steps(lang)               five lines, foundation to home
//   B.world(lang, i)            "Riad (Morocco): a courtyard with a fountain …"
//   B.matIn(lang, text)         the material named in a line (that language's words, English and German too)
//   B.priceWord(lang)           the word the market's cards use
// Pure: src/main (the talks) and node tests use it.
// ============================================================================
(function (VR) {
  'use strict';
  const B = VR.Bauwissen = {};
  // the qualities: strong (carries weight), warm (keeps warm), lasting, cheap, light, fire (does not burn), wet (bears rain)
  B.Q = ['strong', 'warm', 'lasting', 'cheap', 'light', 'fire', 'wet'];
  B.USE = ['wall', 'frame', 'floor', 'roof', 'foundation', 'window'];
  // [qualities, uses]
  B.MAT = {
    wood: [[2, 3, 2, 2, 3, 0, 1], ['wall', 'frame', 'floor', 'roof']],
    stone: [[3, 1, 3, 1, 0, 3, 3], ['wall', 'foundation', 'floor']],
    brick: [[3, 2, 3, 2, 1, 3, 2], ['wall', 'floor']],
    clay: [[1, 2, 1, 3, 1, 3, 0], ['wall']],
    straw: [[0, 3, 1, 3, 3, 0, 1], ['roof']],
    slate: [[2, 0, 3, 1, 1, 3, 3], ['roof']],
    tiles: [[2, 1, 3, 2, 1, 3, 3], ['roof']],
    glass: [[1, 0, 2, 1, 2, 3, 3], ['window', 'wall']],
    concrete: [[3, 1, 3, 2, 0, 3, 3], ['foundation', 'wall', 'floor']],
    steel: [[3, 0, 3, 1, 1, 2, 1], ['frame']],
    bamboo: [[2, 1, 1, 3, 3, 0, 1], ['frame', 'wall']],
    turf: [[1, 3, 1, 3, 0, 2, 1], ['roof']],
    plaster: [[1, 1, 2, 2, 2, 2, 1], ['wall']],
    marble: [[3, 0, 3, 0, 0, 3, 3], ['floor', 'wall']],
    snow: [[1, 2, 0, 3, 1, 3, 0], ['wall']],
    copper: [[2, 0, 3, 0, 2, 3, 3], ['roof']],
  };
  B.MATS = Object.keys(B.MAT);
  // how each people builds (lands.js / names.js PEOPLES keys): [walls, roof, why]
  B.PEOPLE = {
    herz: ['wood', 'tiles', 'winter'], aqua: ['plaster', 'tiles', 'heat'], ocker: ['clay', 'clay', 'thick'], zinn: ['stone', 'slate', 'fire'],
    basalt: ['stone', 'stone', 'centuries'], opal: ['wood', 'slate', 'snow'], sonne: ['clay', 'straw', 'heat'], regen: ['bamboo', 'straw', 'flood'],
    frost: ['wood', 'turf', 'winter'], hoch: ['stone', 'turf', 'wind'], kuste: ['brick', 'slate', 'storm'], flausel: ['wood', 'turf', 'cosy'],
  };
  B.WHY = ['winter', 'heat', 'thick', 'fire', 'centuries', 'snow', 'flood', 'wind', 'storm', 'cosy'];
  B.WORLD = ['fachwerk', 'bauhaus', 'nouveau', 'gothic', 'riad', 'machiya', 'siheyuan', 'stilts', 'igloo', 'passive'];

  // ---------------------------------------------------------------- the pieces, language by language
  // m: a material at the start of a sentence · o: "of / made of" it (with its preposition or case) · qp / qn: a quality
  // and its lack (in the language's sentence) · qp2 (Japanese): a quality closing the sentence · u: the uses · why ·
  // st: the five steps · w: the world's ways [name, line] · f: the sentences
  const L = B.L = {};
  L.de = {
    m: { wood: 'Holz', stone: 'Stein', brick: 'Backstein', clay: 'Lehm', straw: 'Stroh', slate: 'Schiefer', tiles: 'Ein Ziegeldach', glass: 'Glas', concrete: 'Beton', steel: 'Stahl', bamboo: 'Bambus', turf: 'Ein Grasdach', plaster: 'Kalkputz', marble: 'Marmor', snow: 'Schnee', copper: 'Kupfer' },
    o: { wood: 'aus Holz', stone: 'aus Stein', brick: 'aus Ziegeln', clay: 'aus Lehm', straw: 'aus Stroh', slate: 'aus Schiefer', tiles: 'aus Dachziegeln', glass: 'aus Glas', concrete: 'aus Beton', steel: 'aus Stahl', bamboo: 'aus Bambus', turf: 'aus Grassoden', plaster: 'aus Kalkputz', marble: 'aus Marmor', snow: 'aus Schnee', copper: 'aus Kupfer' },
    qp: ['trägt viel', 'hält warm', 'hält Jahrhunderte', 'kostet wenig', 'ist leicht', 'brennt nicht', 'verträgt Regen'],
    qn: ['trägt aber wenig', 'hält aber kaum warm', 'hält aber nicht lange', 'ist aber teuer', 'ist aber schwer', 'fängt aber schnell Feuer', 'verträgt aber keinen Regen'],   // (no pronoun: der Lehm, das Holz — one subject goes on)
    u: { wall: 'Wände', frame: 'das Gerüst', floor: 'Böden', roof: 'Dächer', foundation: 'Fundamente', window: 'Fenster' },
    why: { winter: 'Das hält im Winter warm.', heat: 'So bleibt es in der Hitze kühl.', thick: 'Die dicken Wände halten am Tag kühl und in der Nacht warm.', fire: 'Feuer kann ihm nichts anhaben.', centuries: 'So steht es Jahrhunderte.', snow: 'Auf dem steilen Dach rutscht der Schnee ab.', flood: 'Auf Pfählen bleibt es trocken, wenn das Wasser steigt.', wind: 'Niedrig und schwer trotzt es dem Wind.', storm: 'Es verträgt Sturm und Salz.', cosy: 'Klein, versteckt und gemütlich.' },
    st: ['Zuerst das Fundament: Stein oder Beton, waagerecht und tief genug, dass nichts sinkt.', 'Dann die Wände – aus dem, was das Land gibt: Holz, Ziegel, Lehm oder Stein.', 'Darauf das Dach: steil, wo viel Schnee fällt, flach, wo es heiß und trocken ist.', 'Fenster nach Süden fangen die Sonne, eine gute Tür hält den Wind draußen.', 'Und zuletzt das Wichtigste: Menschen, die darin wohnen. Dann wird ein Haus ein Zuhause.'],
    w: { fachwerk: ['Fachwerk', 'Balken, die man sieht, dazwischen Lehm – solche Häuser stehen 500 Jahre.'], bauhaus: ['Bauhaus', 'klare Formen, flache Dächer, große Fenster: Die Form folgt dem Zweck.'], nouveau: ['Jugendstil', 'geschwungene Linien wie Ranken, an Fassaden, Türen und Geländern.'], gothic: ['Gotik', 'spitze Bögen und riesige Fenster, die das Licht bunt machen.'], riad: ['Riad', 'außen schlicht, innen ein Hof mit Brunnen und Bäumen – ein Garten im Haus.'], machiya: ['Machiya', 'schmale Holzhäuser mit Schiebetüren aus Papier und einem winzigen Garten.'], siheyuan: ['Siheyuan', 'vier Häuser um einen Hof, offen zum Himmel, für die ganze Familie.'], stilts: ['Pfahlbau', 'Häuser auf Stelzen, über Wasser und Fluten, mit Luft darunter.'], igloo: ['Iglu', 'eine Kuppel aus Schneeblöcken – innen warm, selbst wenn draußen vierzig Grad Frost sind.'], passive: ['Passivhaus', 'so gut gedämmt, dass Sonne und Menschen es fast allein wärmen.'] },
    f: { mat: '{M} {p1} und {p2}, {n}. Gut für {u1} und {u2}.', mat1: '{M} {p1} und {p2}. Gut für {u1}.', house: 'Unser Haus ist gebaut, wie die {pp} bauen: Wände {wall}, ein Dach {roof}. {why}', houseHerz: 'Unser Haus ist gebaut, wie man in der Herzwelt baut: Wände {wall}, ein Dach {roof}. {why}', world: '{name}: {line}', price: 'Preis', size: 'Grundstück', buy: 'Kaufen' },
  };
  L.en = {
    m: { wood: 'Wood', stone: 'Stone', brick: 'Brick', clay: 'Clay', straw: 'Thatch', slate: 'Slate', tiles: 'A tiled roof', glass: 'Glass', concrete: 'Concrete', steel: 'Steel', bamboo: 'Bamboo', turf: 'A turf roof', plaster: 'Lime plaster', marble: 'Marble', snow: 'Snow', copper: 'Copper' },
    o: { wood: 'of wood', stone: 'of stone', brick: 'of brick', clay: 'of clay', straw: 'of thatch', slate: 'of slate', tiles: 'of roof tiles', glass: 'of glass', concrete: 'of concrete', steel: 'of steel', bamboo: 'of bamboo', turf: 'of turf', plaster: 'of lime plaster', marble: 'of marble', snow: 'of snow', copper: 'of copper' },
    qp: ['carries a lot', 'keeps warm', 'lasts for centuries', 'costs little', 'is light', 'does not burn', 'stands up to rain'],
    qn: ['it carries little', 'it hardly keeps warm', 'it does not last long', 'it is costly', 'it is heavy', 'it burns easily', 'it does not like rain'],
    u: { wall: 'walls', frame: 'frames', floor: 'floors', roof: 'roofs', foundation: 'foundations', window: 'windows' },
    why: { winter: 'That keeps it warm in winter.', heat: 'That keeps it cool in the heat.', thick: 'The thick walls stay cool by day and warm at night.', fire: 'Fire can do it no harm.', centuries: 'So it stands for centuries.', snow: 'The snow slides off the steep roof.', flood: 'On stilts it stays dry when the water rises.', wind: 'Low and heavy, it stands up to the wind.', storm: 'It weathers storm and salt.', cosy: 'Small, hidden and cosy.' },
    st: ['First the foundation: stone or concrete, level and deep enough that nothing sinks.', 'Then the walls – of whatever the land gives: wood, brick, clay or stone.', 'On top the roof: steep where much snow falls, flat where it is hot and dry.', 'Windows to the south catch the sun, a good door keeps the wind out.', 'And last the most important thing: people who live in it. Then a house becomes a home.'],
    w: { fachwerk: ['Timber framing', 'beams you can see with clay between them – such houses stand for 500 years.'], bauhaus: ['Bauhaus', 'clear shapes, flat roofs, large windows: form follows function.'], nouveau: ['Art Nouveau', 'curving lines like vines, on façades, doors and railings.'], gothic: ['Gothic', 'pointed arches and huge windows that colour the light.'], riad: ['Riad', 'plain outside, inside a courtyard with a fountain and trees – a garden in the house.'], machiya: ['Machiya', 'narrow wooden houses with paper sliding doors and a tiny garden.'], siheyuan: ['Siheyuan', 'four houses around a courtyard open to the sky, for the whole family.'], stilts: ['Stilt houses', 'houses on stilts above water and floods, with air beneath them.'], igloo: ['Igloo', 'a dome of snow blocks – warm inside even at forty degrees of frost.'], passive: ['Passive house', 'so well insulated that the sun and the people almost warm it alone.'] },
    f: { mat: '{M} {p1} and {p2} – but {n}. Good for {u1} and {u2}.', mat1: '{M} {p1} and {p2}. Good for {u1}.', house: 'Our house is built the way the {pp} build: walls {wall}, a roof {roof}. {why}', houseHerz: 'Our house is built the way people build in the Heartworld: walls {wall}, a roof {roof}. {why}', world: '{name}: {line}', price: 'Price', size: 'Plot', buy: 'Buy' },
  };
  L.fr = {
    m: { wood: 'Le bois', stone: 'La pierre', brick: 'La brique', clay: 'La terre crue', straw: 'Le chaume', slate: 'L\'ardoise', tiles: 'La tuile', glass: 'Le verre', concrete: 'Le béton', steel: 'L\'acier', bamboo: 'Le bambou', turf: 'Le gazon', plaster: 'L\'enduit à la chaux', marble: 'Le marbre', snow: 'La neige', copper: 'Le cuivre' },
    o: { wood: 'en bois', stone: 'en pierre', brick: 'en brique', clay: 'en terre crue', straw: 'en chaume', slate: 'en ardoise', tiles: 'en tuiles', glass: 'en verre', concrete: 'en béton', steel: 'en acier', bamboo: 'en bambou', turf: 'en gazon', plaster: 'enduits à la chaux', marble: 'en marbre', snow: 'en neige', copper: 'en cuivre' },
    qp: ['porte beaucoup', 'garde la chaleur', 'tient des siècles', 'coûte peu', 'pèse peu', 'ne brûle pas', 'résiste à la pluie'],
    qn: ['ça porte peu', 'ça garde mal la chaleur', 'ça ne tient pas longtemps', 'ça coûte cher', 'ça pèse lourd', 'ça brûle facilement', 'ça n\'aime pas la pluie'],
    u: { wall: 'les murs', frame: 'les charpentes', floor: 'les sols', roof: 'les toits', foundation: 'les fondations', window: 'les fenêtres' },
    why: { winter: 'Ça garde la chaleur en hiver.', heat: 'Ainsi, elle reste fraîche dans la chaleur.', thick: 'Les murs épais gardent la fraîcheur le jour et la chaleur la nuit.', fire: 'Le feu ne peut rien contre elle.', centuries: 'Ainsi, elle tient des siècles.', snow: 'La neige glisse du toit pentu.', flood: 'Sur pilotis, elle reste au sec quand l\'eau monte.', wind: 'Basse et lourde, elle résiste au vent.', storm: 'Elle supporte la tempête et le sel.', cosy: 'Petite, cachée et douillette.' },
    st: ['D\'abord les fondations : pierre ou béton, de niveau et assez profondes pour que rien ne s\'enfonce.', 'Puis les murs – avec ce que le pays donne : bois, brique, terre ou pierre.', 'Par-dessus, le toit : pentu là où il neige beaucoup, plat là où il fait chaud et sec.', 'Des fenêtres au sud attrapent le soleil, une bonne porte garde le vent dehors.', 'Et enfin le plus important : des gens qui y vivent. Alors une maison devient un foyer.'],
    w: { fachwerk: ['Les colombages', 'des poutres apparentes avec de la terre entre elles – ces maisons tiennent 500 ans.'], bauhaus: ['Le Bauhaus', 'des formes claires, des toits plats, de grandes fenêtres : la forme suit la fonction.'], nouveau: ['L\'Art nouveau', 'des lignes courbes comme des lianes, sur les façades, les portes et les rampes.'], gothic: ['Le gothique', 'des arcs brisés et d\'immenses vitraux qui colorent la lumière.'], riad: ['Le riad', 'sobre dehors, dedans une cour avec une fontaine et des arbres – un jardin dans la maison.'], machiya: ['La machiya', 'd\'étroites maisons de bois aux portes coulissantes en papier, avec un minuscule jardin.'], siheyuan: ['Le siheyuan', 'quatre maisons autour d\'une cour ouverte sur le ciel, pour toute la famille.'], stilts: ['Les maisons sur pilotis', 'au-dessus de l\'eau et des crues, avec de l\'air dessous.'], igloo: ['L\'igloo', 'une coupole de blocs de neige – chaude dedans même par quarante degrés de gel.'], passive: ['La maison passive', 'si bien isolée que le soleil et ses habitants la chauffent presque seuls.'] },
    f: { mat: '{M} {p1} et {p2} – mais {n}. Bien pour {u1} et {u2}.', mat1: '{M} {p1} et {p2}. Bien pour {u1}.', house: 'Notre maison est bâtie comme bâtissent les {pp} : des murs {wall}, un toit {roof}. {why}', houseHerz: 'Notre maison est bâtie comme on bâtit dans le Herzwelt : des murs {wall}, un toit {roof}. {why}', world: '{name} : {line}', price: 'Prix', size: 'Terrain', buy: 'Acheter' },
  };
  L.es = {
    m: { wood: 'La madera', stone: 'La piedra', brick: 'El ladrillo', clay: 'El adobe', straw: 'La paja', slate: 'La pizarra', tiles: 'La teja', glass: 'El vidrio', concrete: 'El hormigón', steel: 'El acero', bamboo: 'El bambú', turf: 'El tepe', plaster: 'El revoque de cal', marble: 'El mármol', snow: 'La nieve', copper: 'El cobre' },
    o: { wood: 'de madera', stone: 'de piedra', brick: 'de ladrillo', clay: 'de adobe', straw: 'de paja', slate: 'de pizarra', tiles: 'de tejas', glass: 'de vidrio', concrete: 'de hormigón', steel: 'de acero', bamboo: 'de bambú', turf: 'de tepe', plaster: 'de cal', marble: 'de mármol', snow: 'de nieve', copper: 'de cobre' },
    qp: ['aguanta mucho peso', 'guarda el calor', 'dura siglos', 'cuesta poco', 'pesa poco', 'no arde', 'aguanta la lluvia'],
    qn: ['aguanta poco peso', 'apenas guarda el calor', 'no dura mucho', 'cuesta mucho', 'pesa mucho', 'arde con facilidad', 'no aguanta la lluvia'],
    u: { wall: 'paredes', frame: 'estructuras', floor: 'suelos', roof: 'tejados', foundation: 'cimientos', window: 'ventanas' },
    why: { winter: 'Así guarda el calor en invierno.', heat: 'Así se mantiene fresca con el calor.', thick: 'Los muros gruesos guardan el fresco de día y el calor de noche.', fire: 'El fuego no puede con ella.', centuries: 'Así aguanta siglos.', snow: 'La nieve resbala del tejado empinado.', flood: 'Sobre pilotes sigue seca cuando sube el agua.', wind: 'Baja y pesada, aguanta el viento.', storm: 'Resiste la tormenta y la sal.', cosy: 'Pequeña, escondida y acogedora.' },
    st: ['Primero los cimientos: piedra u hormigón, a nivel y bastante hondos para que nada se hunda.', 'Luego las paredes, con lo que da la tierra: madera, ladrillo, adobe o piedra.', 'Encima el tejado: empinado donde nieva mucho, plano donde hace calor y está seco.', 'Las ventanas al sur atrapan el sol, una buena puerta deja fuera el viento.', 'Y por último lo más importante: gente que viva dentro. Así una casa se vuelve un hogar.'],
    w: { fachwerk: ['El entramado de madera', 'vigas a la vista con barro entre ellas: esas casas aguantan 500 años.'], bauhaus: ['La Bauhaus', 'formas claras, tejados planos, ventanas grandes: la forma sigue a la función.'], nouveau: ['El modernismo', 'líneas curvas como enredaderas, en fachadas, puertas y barandillas.'], gothic: ['El gótico', 'arcos apuntados y ventanales enormes que tiñen la luz de colores.'], riad: ['El riad', 'sencillo por fuera, por dentro un patio con fuente y árboles: un jardín en la casa.'], machiya: ['La machiya', 'casas estrechas de madera con puertas correderas de papel y un jardín diminuto.'], siheyuan: ['El siheyuan', 'cuatro casas alrededor de un patio abierto al cielo, para toda la familia.'], stilts: ['Los palafitos', 'casas sobre pilotes, por encima del agua y las crecidas, con aire debajo.'], igloo: ['El iglú', 'una cúpula de bloques de nieve: cálida por dentro aunque fuera haga cuarenta bajo cero.'], passive: ['La casa pasiva', 'tan bien aislada que el sol y la gente casi la calientan solos.'] },
    f: { mat: '{M} {p1} y {p2}, pero {n}. Sirve para {u1} y {u2}.', mat1: '{M} {p1} y {p2}. Sirve para {u1}.', house: 'Nuestra casa está hecha como construyen los {pp}: paredes {wall}, un tejado {roof}. {why}', houseHerz: 'Nuestra casa está hecha como se construye en el Herzwelt: paredes {wall}, un tejado {roof}. {why}', world: '{name}: {line}', price: 'Precio', size: 'Terreno', buy: 'Comprar' },
  };
  L.it = {
    m: { wood: 'Il legno', stone: 'La pietra', brick: 'Il mattone', clay: 'L\'argilla', straw: 'La paglia', slate: 'L\'ardesia', tiles: 'La tegola', glass: 'Il vetro', concrete: 'Il cemento', steel: 'L\'acciaio', bamboo: 'Il bambù', turf: 'La zolla erbosa', plaster: 'L\'intonaco a calce', marble: 'Il marmo', snow: 'La neve', copper: 'Il rame' },
    o: { wood: 'di legno', stone: 'di pietra', brick: 'di mattoni', clay: 'di argilla', straw: 'di paglia', slate: 'di ardesia', tiles: 'di tegole', glass: 'di vetro', concrete: 'di cemento', steel: 'd\'acciaio', bamboo: 'di bambù', turf: 'di zolle erbose', plaster: 'intonacati a calce', marble: 'di marmo', snow: 'di neve', copper: 'di rame' },
    qp: ['regge molto peso', 'tiene caldo', 'dura secoli', 'costa poco', 'pesa poco', 'non brucia', 'resiste alla pioggia'],
    qn: ['regge poco peso', 'tiene poco caldo', 'non dura molto', 'costa caro', 'pesa molto', 'brucia facilmente', 'teme la pioggia'],
    u: { wall: 'i muri', frame: 'le strutture', floor: 'i pavimenti', roof: 'i tetti', foundation: 'le fondamenta', window: 'le finestre' },
    why: { winter: 'Così d\'inverno tiene caldo.', heat: 'Così resta fresca col caldo.', thick: 'I muri spessi tengono fresco di giorno e caldo di notte.', fire: 'Il fuoco non le fa niente.', centuries: 'Così resta in piedi per secoli.', snow: 'La neve scivola giù dal tetto ripido.', flood: 'Sulle palafitte resta asciutta quando l\'acqua sale.', wind: 'Bassa e pesante, resiste al vento.', storm: 'Sopporta la tempesta e il sale.', cosy: 'Piccola, nascosta e accogliente.' },
    st: ['Prima le fondamenta: pietra o cemento, in piano e abbastanza profonde perché niente sprofondi.', 'Poi i muri, con quello che dà la terra: legno, mattoni, argilla o pietra.', 'Sopra il tetto: ripido dove nevica tanto, piatto dove fa caldo ed è secco.', 'Finestre a sud prendono il sole, una buona porta tiene fuori il vento.', 'E per ultima la cosa più importante: persone che ci vivono. Allora una casa diventa una casa vera.'],
    w: { fachwerk: ['Il graticcio', 'travi a vista con argilla in mezzo: queste case restano in piedi 500 anni.'], bauhaus: ['Il Bauhaus', 'forme chiare, tetti piatti, grandi finestre: la forma segue la funzione.'], nouveau: ['Il Liberty', 'linee curve come rampicanti, su facciate, porte e ringhiere.'], gothic: ['Il gotico', 'archi a sesto acuto e vetrate enormi che colorano la luce.'], riad: ['Il riad', 'semplice fuori, dentro un cortile con fontana e alberi: un giardino nella casa.'], machiya: ['La machiya', 'strette case di legno con porte scorrevoli di carta e un giardino minuscolo.'], siheyuan: ['Il siheyuan', 'quattro case intorno a un cortile aperto al cielo, per tutta la famiglia.'], stilts: ['Le palafitte', 'case su pali, sopra l\'acqua e le piene, con l\'aria sotto.'], igloo: ['L\'igloo', 'una cupola di blocchi di neve: calda dentro anche con quaranta gradi sotto zero.'], passive: ['La casa passiva', 'così ben isolata che il sole e le persone la scaldano quasi da soli.'] },
    f: { mat: '{M} {p1} e {p2}, ma {n}. Va bene per {u1} e {u2}.', mat1: '{M} {p1} e {p2}. Va bene per {u1}.', house: 'La nostra casa è fatta come costruiscono i {pp}: muri {wall}, un tetto {roof}. {why}', houseHerz: 'La nostra casa è fatta come si costruisce nello Herzwelt: muri {wall}, un tetto {roof}. {why}', world: '{name}: {line}', price: 'Prezzo', size: 'Terreno', buy: 'Compra' },
  };
  L.pt = {
    m: { wood: 'A madeira', stone: 'A pedra', brick: 'O tijolo', clay: 'O adobe', straw: 'A palha', slate: 'A ardósia', tiles: 'A telha', glass: 'O vidro', concrete: 'O betão', steel: 'O aço', bamboo: 'O bambu', turf: 'A relva', plaster: 'O reboco de cal', marble: 'O mármore', snow: 'A neve', copper: 'O cobre' },
    o: { wood: 'de madeira', stone: 'de pedra', brick: 'de tijolo', clay: 'de adobe', straw: 'de palha', slate: 'de ardósia', tiles: 'de telha', glass: 'de vidro', concrete: 'de betão', steel: 'de aço', bamboo: 'de bambu', turf: 'de relva', plaster: 'de cal', marble: 'de mármore', snow: 'de neve', copper: 'de cobre' },
    qp: ['aguenta muito peso', 'guarda o calor', 'dura séculos', 'custa pouco', 'pesa pouco', 'não arde', 'aguenta a chuva'],
    qn: ['aguenta pouco peso', 'guarda pouco calor', 'não dura muito', 'custa caro', 'pesa muito', 'arde facilmente', 'não gosta da chuva'],
    u: { wall: 'paredes', frame: 'estruturas', floor: 'pisos', roof: 'telhados', foundation: 'fundações', window: 'janelas' },
    why: { winter: 'Assim guarda o calor no inverno.', heat: 'Assim fica fresca no calor.', thick: 'As paredes grossas guardam o fresco de dia e o calor de noite.', fire: 'O fogo não lhe faz mal.', centuries: 'Assim fica de pé durante séculos.', snow: 'A neve escorrega do telhado inclinado.', flood: 'Sobre estacas fica seca quando a água sobe.', wind: 'Baixa e pesada, aguenta o vento.', storm: 'Aguenta tempestades e sal.', cosy: 'Pequena, escondida e aconchegante.' },
    st: ['Primeiro as fundações: pedra ou betão, niveladas e fundas o bastante para que nada afunde.', 'Depois as paredes, com o que a terra dá: madeira, tijolo, adobe ou pedra.', 'Por cima o telhado: inclinado onde neva muito, plano onde é quente e seco.', 'Janelas a sul apanham o sol, uma boa porta deixa o vento lá fora.', 'E por fim o mais importante: pessoas que lá vivam. Então uma casa torna-se um lar.'],
    w: { fachwerk: ['O enxaimel', 'vigas à vista com barro entre elas: essas casas aguentam 500 anos.'], bauhaus: ['A Bauhaus', 'formas claras, telhados planos, janelas grandes: a forma segue a função.'], nouveau: ['A Arte Nova', 'linhas curvas como trepadeiras, em fachadas, portas e varandas.'], gothic: ['O gótico', 'arcos ogivais e vitrais enormes que dão cor à luz.'], riad: ['O riad', 'simples por fora, por dentro um pátio com fonte e árvores: um jardim na casa.'], machiya: ['A machiya', 'casas estreitas de madeira com portas de correr em papel e um jardim minúsculo.'], siheyuan: ['O siheyuan', 'quatro casas à volta de um pátio aberto ao céu, para a família toda.'], stilts: ['As palafitas', 'casas sobre estacas, acima da água e das cheias, com ar por baixo.'], igloo: ['O iglu', 'uma cúpula de blocos de neve: quente por dentro mesmo com quarenta graus negativos.'], passive: ['A casa passiva', 'tão bem isolada que o sol e as pessoas quase a aquecem sozinhos.'] },
    f: { mat: '{M} {p1} e {p2}, mas {n}. Serve para {u1} e {u2}.', mat1: '{M} {p1} e {p2}. Serve para {u1}.', house: 'A nossa casa é feita como constroem os {pp}: paredes {wall}, um telhado {roof}. {why}', houseHerz: 'A nossa casa é feita como se constrói no Herzwelt: paredes {wall}, um telhado {roof}. {why}', world: '{name}: {line}', price: 'Preço', size: 'Terreno', buy: 'Comprar' },
  };
  L.nl = {
    m: { wood: 'Hout', stone: 'Steen', brick: 'Baksteen', clay: 'Leem', straw: 'Riet', slate: 'Leisteen', tiles: 'Een pannendak', glass: 'Glas', concrete: 'Beton', steel: 'Staal', bamboo: 'Bamboe', turf: 'Een grasdak', plaster: 'Kalkpleister', marble: 'Marmer', snow: 'Sneeuw', copper: 'Koper' },
    o: { wood: 'van hout', stone: 'van steen', brick: 'van baksteen', clay: 'van leem', straw: 'van riet', slate: 'van leisteen', tiles: 'van dakpannen', glass: 'van glas', concrete: 'van beton', steel: 'van staal', bamboo: 'van bamboe', turf: 'van graszoden', plaster: 'van kalkpleister', marble: 'van marmer', snow: 'van sneeuw', copper: 'van koper' },
    qp: ['draagt veel', 'houdt warm', 'gaat eeuwen mee', 'kost weinig', 'is licht', 'brandt niet', 'kan tegen regen'],
    qn: ['draagt weinig', 'houdt nauwelijks warm', 'gaat niet lang mee', 'is duur', 'is zwaar', 'brandt snel', 'houdt niet van regen'],   // (no het/hij: de steen, het hout)
    u: { wall: 'muren', frame: 'het geraamte', floor: 'vloeren', roof: 'daken', foundation: 'funderingen', window: 'ramen' },
    why: { winter: 'Dat houdt het in de winter warm.', heat: 'Zo blijft het koel in de hitte.', thick: 'De dikke muren houden het overdag koel en \'s nachts warm.', fire: 'Vuur kan het niets doen.', centuries: 'Zo staat het eeuwen.', snow: 'De sneeuw glijdt van het steile dak.', flood: 'Op palen blijft het droog als het water stijgt.', wind: 'Laag en zwaar trotseert het de wind.', storm: 'Het kan tegen storm en zout.', cosy: 'Klein, verstopt en knus.' },
    st: ['Eerst de fundering: steen of beton, waterpas en diep genoeg dat niets zakt.', 'Dan de muren – van wat het land geeft: hout, baksteen, leem of steen.', 'Daarop het dak: steil waar veel sneeuw valt, plat waar het heet en droog is.', 'Ramen op het zuiden vangen de zon, een goede deur houdt de wind buiten.', 'En als laatste het belangrijkste: mensen die erin wonen. Dan wordt een huis een thuis.'],
    w: { fachwerk: ['Vakwerk', 'balken die je ziet, met leem ertussen – zulke huizen staan 500 jaar.'], bauhaus: ['Bauhaus', 'heldere vormen, platte daken, grote ramen: de vorm volgt de functie.'], nouveau: ['Art nouveau', 'gebogen lijnen als ranken, op gevels, deuren en hekken.'], gothic: ['Gotiek', 'spitse bogen en reusachtige ramen die het licht kleuren.'], riad: ['Riad', 'eenvoudig van buiten, binnen een binnenplaats met fontein en bomen – een tuin in huis.'], machiya: ['Machiya', 'smalle houten huizen met papieren schuifdeuren en een piepklein tuintje.'], siheyuan: ['Siheyuan', 'vier huizen rond een binnenplaats, open naar de hemel, voor de hele familie.'], stilts: ['Paalwoningen', 'huizen op palen, boven water en overstromingen, met lucht eronder.'], igloo: ['Iglo', 'een koepel van sneeuwblokken – binnen warm, zelfs bij veertig graden vorst.'], passive: ['Passiefhuis', 'zo goed geïsoleerd dat de zon en de mensen het bijna alleen verwarmen.'] },
    f: { mat: '{M} {p1} en {p2}, maar {n}. Goed voor {u1} en {u2}.', mat1: '{M} {p1} en {p2}. Goed voor {u1}.', house: 'Ons huis is gebouwd zoals de {pp} bouwen: muren {wall}, een dak {roof}. {why}', houseHerz: 'Ons huis is gebouwd zoals men in de Herzwelt bouwt: muren {wall}, een dak {roof}. {why}', world: '{name}: {line}', price: 'Prijs', size: 'Kavel', buy: 'Kopen' },
  };
  L.pl = {
    m: { wood: 'Drewno', stone: 'Kamień', brick: 'Cegła', clay: 'Glina', straw: 'Strzecha', slate: 'Łupek', tiles: 'Dachówka', glass: 'Szkło', concrete: 'Beton', steel: 'Stal', bamboo: 'Bambus', turf: 'Darń', plaster: 'Tynk wapienny', marble: 'Marmur', snow: 'Śnieg', copper: 'Miedź' },
    o: { wood: 'z drewna', stone: 'z kamienia', brick: 'z cegły', clay: 'z gliny', straw: 'ze strzechy', slate: 'z łupka', tiles: 'z dachówki', glass: 'ze szkła', concrete: 'z betonu', steel: 'ze stali', bamboo: 'z bambusa', turf: 'z darni', plaster: 'z tynku wapiennego', marble: 'z marmuru', snow: 'ze śniegu', copper: 'z miedzi' },
    qp: ['dużo uniesie', 'trzyma ciepło', 'przetrwa wieki', 'mało kosztuje', 'mało waży', 'nie pali się', 'znosi deszcz'],
    qn: ['mało uniesie', 'słabo trzyma ciepło', 'nie wytrzyma długo', 'dużo kosztuje', 'dużo waży', 'łatwo się pali', 'nie lubi deszczu'],
    u: { wall: 'ściany', frame: 'konstrukcje', floor: 'podłogi', roof: 'dachy', foundation: 'fundamenty', window: 'okna' },
    why: { winter: 'Tak zimą trzyma ciepło.', heat: 'Tak w upale zostaje chłodno.', thick: 'Grube ściany trzymają chłód w dzień i ciepło w nocy.', fire: 'Ogień nic mu nie zrobi.', centuries: 'Tak przetrwa wieki.', snow: 'Śnieg zsuwa się ze stromego dachu.', flood: 'Na palach zostaje suchy, gdy woda rośnie.', wind: 'Niski i ciężki, opiera się wiatrowi.', storm: 'Znosi burze i sól.', cosy: 'Mały, ukryty i przytulny.' },
    st: ['Najpierw fundament: kamień albo beton, równo i na tyle głęboko, żeby nic nie osiadło.', 'Potem ściany – z tego, co daje ziemia: drewno, cegła, glina albo kamień.', 'Na to dach: stromy tam, gdzie pada dużo śniegu, płaski tam, gdzie gorąco i sucho.', 'Okna na południe łapią słońce, dobre drzwi trzymają wiatr na zewnątrz.', 'A na końcu najważniejsze: ludzie, którzy w nim mieszkają. Wtedy dom staje się domem.'],
    w: { fachwerk: ['Mur pruski', 'widoczne belki, a między nimi glina – takie domy stoją 500 lat.'], bauhaus: ['Bauhaus', 'jasne formy, płaskie dachy, duże okna: forma podąża za funkcją.'], nouveau: ['Secesja', 'faliste linie jak pnącza, na fasadach, drzwiach i balustradach.'], gothic: ['Gotyk', 'ostre łuki i ogromne witraże, które barwią światło.'], riad: ['Riad', 'skromny z zewnątrz, w środku dziedziniec z fontanną i drzewami – ogród w domu.'], machiya: ['Machiya', 'wąskie drewniane domy z papierowymi drzwiami przesuwnymi i maleńkim ogrodem.'], siheyuan: ['Siheyuan', 'cztery domy wokół dziedzińca otwartego na niebo, dla całej rodziny.'], stilts: ['Domy na palach', 'nad wodą i powodziami, z powietrzem pod spodem.'], igloo: ['Igloo', 'kopuła z bloków śniegu – w środku ciepło, nawet przy czterdziestu stopniach mrozu.'], passive: ['Dom pasywny', 'tak dobrze ocieplony, że słońce i ludzie ogrzewają go prawie sami.'] },
    f: { mat: '{M} {p1} i {p2}, ale {n}. Nadaje się na {u1} i {u2}.', mat1: '{M} {p1} i {p2}. Nadaje się na {u1}.', house: 'Nasz dom jest zbudowany tak, jak budują {pp}: ściany {wall}, dach {roof}. {why}', houseHerz: 'Nasz dom jest zbudowany tak, jak buduje się w Herzwelcie: ściany {wall}, dach {roof}. {why}', world: '{name}: {line}', price: 'Cena', size: 'Działka', buy: 'Kup' },
  };
  L.tr = {
    m: { wood: 'Ahşap', stone: 'Taş', brick: 'Tuğla', clay: 'Kerpiç', straw: 'Saman', slate: 'Arduvaz', tiles: 'Kiremit', glass: 'Cam', concrete: 'Beton', steel: 'Çelik', bamboo: 'Bambu', turf: 'Çim', plaster: 'Kireç sıva', marble: 'Mermer', snow: 'Kar', copper: 'Bakır' },
    o: { wood: 'ahşaptan', stone: 'taştan', brick: 'tuğladan', clay: 'kerpiçten', straw: 'samandan', slate: 'arduvazdan', tiles: 'kiremitten', glass: 'camdan', concrete: 'betondan', steel: 'çelikten', bamboo: 'bambudan', turf: 'çimden', plaster: 'kireç sıvadan', marble: 'mermerden', snow: 'kardan', copper: 'bakırdan' },
    qp: ['çok yük taşır', 'sıcak tutar', 'yüzyıllarca dayanır', 'ucuzdur', 'hafiftir', 'yanmaz', 'yağmura dayanır'],
    qn: ['az yük taşır', 'pek sıcak tutmaz', 'uzun dayanmaz', 'pahalıdır', 'ağırdır', 'kolay yanar', 'yağmuru sevmez'],
    u: { wall: 'duvarlar', frame: 'iskeletler', floor: 'zeminler', roof: 'çatılar', foundation: 'temeller', window: 'pencereler' },
    why: { winter: 'Böylece kışın sıcak tutar.', heat: 'Böylece sıcakta serin kalır.', thick: 'Kalın duvarlar gündüz serin, gece sıcak tutar.', fire: 'Ateş ona bir şey yapamaz.', centuries: 'Böylece yüzyıllarca ayakta kalır.', snow: 'Kar dik çatıdan kayıp gider.', flood: 'Kazıklar üstünde su yükselince bile kuru kalır.', wind: 'Alçak ve ağır, rüzgâra direnir.', storm: 'Fırtınaya ve tuza dayanır.', cosy: 'Küçük, saklı ve sıcacık.' },
    st: ['Önce temel: taş ya da beton, düz ve hiçbir şey çökmeyecek kadar derin.', 'Sonra duvarlar – toprağın verdiğiyle: ahşap, tuğla, kerpiç ya da taş.', 'Üstüne çatı: çok kar yağan yerde dik, sıcak ve kuru yerde düz.', 'Güneye bakan pencereler güneşi yakalar, iyi bir kapı rüzgârı dışarıda tutar.', 'Ve en son en önemlisi: içinde yaşayan insanlar. İşte o zaman bir ev yuva olur.'],
    w: { fachwerk: ['Yarı ahşap yapı', 'görünen kirişler, araları kerpiç – böyle evler 500 yıl ayakta kalır.'], bauhaus: ['Bauhaus', 'net biçimler, düz çatılar, büyük pencereler: biçim işlevi izler.'], nouveau: ['Art Nouveau', 'cephelerde, kapılarda ve korkuluklarda sarmaşık gibi kıvrımlı çizgiler.'], gothic: ['Gotik', 'sivri kemerler ve ışığı renklendiren dev pencereler.'], riad: ['Riad', 'dışı sade, içi çeşmeli ve ağaçlı bir avlu – evin içinde bir bahçe.'], machiya: ['Machiya', 'kâğıt sürgülü kapıları ve minicik bahçesi olan dar ahşap evler.'], siheyuan: ['Siheyuan', 'gökyüzüne açık bir avlunun etrafında dört ev, bütün aile için.'], stilts: ['Kazık evler', 'suyun ve selin üstünde, altında hava olan evler.'], igloo: ['İglo', 'kar bloklarından bir kubbe – dışarısı kırk derece soğuk olsa bile içi sıcak.'], passive: ['Pasif ev', 'öyle iyi yalıtılmış ki onu neredeyse güneş ve insanlar tek başına ısıtır.'] },
    f: { mat: '{M} {p1} ve {p2}, ama {n}. {u1} ve {u2} için iyidir.', mat1: '{M} {p1} ve {p2}. {u1} için iyidir.', house: 'Evimiz {pp} halkının yaptığı gibi yapıldı: duvarlar {wall}, çatı {roof}. {why}', houseHerz: 'Evimiz Herzwelt\'te yapıldığı gibi yapıldı: duvarlar {wall}, çatı {roof}. {why}', world: '{name}: {line}', price: 'Fiyat', size: 'Arsa', buy: 'Satın al' },
  };
  L.ru = {
    m: { wood: 'Дерево', stone: 'Камень', brick: 'Кирпич', clay: 'Глина', straw: 'Солома', slate: 'Сланец', tiles: 'Черепица', glass: 'Стекло', concrete: 'Бетон', steel: 'Сталь', bamboo: 'Бамбук', turf: 'Дёрн', plaster: 'Известковая штукатурка', marble: 'Мрамор', snow: 'Снег', copper: 'Медь' },
    o: { wood: 'из дерева', stone: 'из камня', brick: 'из кирпича', clay: 'из глины', straw: 'из соломы', slate: 'из сланца', tiles: 'из черепицы', glass: 'из стекла', concrete: 'из бетона', steel: 'из стали', bamboo: 'из бамбука', turf: 'из дёрна', plaster: 'из штукатурки', marble: 'из мрамора', snow: 'из снега', copper: 'из меди' },
    qp: ['выдерживает большой вес', 'держит тепло', 'стоит веками', 'стоит недорого', 'весит мало', 'не горит', 'не боится дождя'],
    qn: ['выдерживает мало', 'плохо держит тепло', 'служит недолго', 'стоит дорого', 'весит много', 'легко горит', 'боится дождя'],
    u: { wall: 'стен', frame: 'каркаса', floor: 'полов', roof: 'крыш', foundation: 'фундамента', window: 'окон' },
    why: { winter: 'Так зимой держится тепло.', heat: 'Так в жару остаётся прохладно.', thick: 'Толстые стены днём хранят прохладу, а ночью тепло.', fire: 'Огонь ему не страшен.', centuries: 'Так он стоит веками.', snow: 'Снег соскальзывает с крутой крыши.', flood: 'На сваях он остаётся сухим, когда поднимается вода.', wind: 'Низкий и тяжёлый, он не боится ветра.', storm: 'Он выдерживает бурю и соль.', cosy: 'Маленький, укромный и уютный.' },
    st: ['Сначала фундамент: камень или бетон, ровно и так глубоко, чтобы ничего не просело.', 'Потом стены – из того, что даёт земля: дерево, кирпич, глина или камень.', 'Сверху крыша: крутая там, где много снега, плоская там, где жарко и сухо.', 'Окна на юг ловят солнце, хорошая дверь не пускает ветер.', 'И напоследок самое главное: люди, которые в нём живут. Тогда дом становится родным.'],
    w: { fachwerk: ['Фахверк', 'видимые балки, а между ними глина – такие дома стоят по 500 лет.'], bauhaus: ['Баухаус', 'ясные формы, плоские крыши, большие окна: форма следует за функцией.'], nouveau: ['Модерн', 'изогнутые линии, как лианы, на фасадах, дверях и перилах.'], gothic: ['Готика', 'стрельчатые арки и огромные витражи, окрашивающие свет.'], riad: ['Риад', 'снаружи просто, внутри двор с фонтаном и деревьями – сад в доме.'], machiya: ['Мачия', 'узкие деревянные дома с бумажными раздвижными дверями и крошечным садом.'], siheyuan: ['Сыхэюань', 'четыре дома вокруг двора, открытого небу, для всей семьи.'], stilts: ['Дома на сваях', 'над водой и паводками, с воздухом внизу.'], igloo: ['Иглу', 'купол из снежных блоков – внутри тепло, даже когда снаружи сорок градусов мороза.'], passive: ['Пассивный дом', 'так хорошо утеплён, что его почти сами греют солнце и люди.'] },
    f: { mat: '{M} {p1} и {p2}, но {n}. Подходит для {u1} и {u2}.', mat1: '{M} {p1} и {p2}. Подходит для {u1}.', house: 'Наш дом построен так, как строят {pp}: стены {wall}, крыша {roof}. {why}', houseHerz: 'Наш дом построен так, как строят в Херцвельте: стены {wall}, крыша {roof}. {why}', world: '{name}: {line}', price: 'Цена', size: 'Участок', buy: 'Купить' },
  };
  L.ar = {
    m: { wood: 'الخشب', stone: 'الحجر', brick: 'الطوب', clay: 'الطين', straw: 'القش', slate: 'الأردواز', tiles: 'القرميد', glass: 'الزجاج', concrete: 'الإسمنت', steel: 'الفولاذ', bamboo: 'الخيزران', turf: 'العشب', plaster: 'الجص', marble: 'الرخام', snow: 'الثلج', copper: 'النحاس' },
    o: { wood: 'من الخشب', stone: 'من الحجر', brick: 'من الطوب', clay: 'من الطين', straw: 'من القش', slate: 'من الأردواز', tiles: 'من القرميد', glass: 'من الزجاج', concrete: 'من الإسمنت', steel: 'من الفولاذ', bamboo: 'من الخيزران', turf: 'من العشب', plaster: 'من الجص', marble: 'من الرخام', snow: 'من الثلج', copper: 'من النحاس' },
    qp: ['يحمل وزنًا كبيرًا', 'يحفظ الدفء', 'يدوم قرونًا', 'رخيص', 'خفيف', 'لا يحترق', 'يتحمل المطر'],
    qn: ['يحمل وزنًا قليلًا', 'لا يحفظ الدفء كثيرًا', 'لا يدوم طويلًا', 'غالٍ', 'ثقيل', 'يحترق بسهولة', 'لا يحب المطر'],
    u: { wall: 'الجدران', frame: 'الهياكل', floor: 'الأرضيات', roof: 'الأسقف', foundation: 'الأساسات', window: 'النوافذ' },
    why: { winter: 'وهذا يحفظ الدفء في الشتاء.', heat: 'وهكذا يبقى باردًا في الحر.', thick: 'الجدران السميكة تحفظ البرودة نهارًا والدفء ليلًا.', fire: 'النار لا تضره.', centuries: 'وهكذا يبقى قائمًا قرونًا.', snow: 'الثلج ينزلق عن السقف المائل.', flood: 'فوق الركائز يبقى جافًا حين يرتفع الماء.', wind: 'منخفض وثقيل، يصمد أمام الريح.', storm: 'يتحمل العواصف والملح.', cosy: 'صغير ومخفي ودافئ.' },
    st: ['أولًا الأساس: حجر أو إسمنت، مستوٍ وعميق بما يكفي كي لا يغوص شيء.', 'ثم الجدران – مما تعطيه الأرض: خشب أو طوب أو طين أو حجر.', 'وفوقها السقف: مائل حيث يكثر الثلج، ومسطح حيث الجو حار وجاف.', 'النوافذ نحو الجنوب تلتقط الشمس، والباب الجيد يبقي الريح في الخارج.', 'وأخيرًا الأهم: ناس يسكنونه. عندها يصبح البيت وطنًا.'],
    w: { fachwerk: ['البناء الخشبي المكشوف', 'عوارض ظاهرة وبينها طين – بيوت كهذه تبقى خمسمئة عام.'], bauhaus: ['الباوهاوس', 'أشكال واضحة وأسقف مسطحة ونوافذ كبيرة: الشكل يتبع الوظيفة.'], nouveau: ['الفن الجديد', 'خطوط منحنية كالكروم على الواجهات والأبواب والدرابزين.'], gothic: ['القوطي', 'أقواس مدببة ونوافذ هائلة تلوّن الضوء.'], riad: ['الرياض', 'بسيط من الخارج، وفي الداخل فناء بنافورة وأشجار – حديقة في البيت.'], machiya: ['الماتشيا', 'بيوت خشبية ضيقة بأبواب منزلقة من الورق وحديقة صغيرة جدًا.'], siheyuan: ['السيهيوان', 'أربعة بيوت حول فناء مفتوح على السماء، للعائلة كلها.'], stilts: ['البيوت على الركائز', 'فوق الماء والفيضانات، والهواء من تحتها.'], igloo: ['الإغلو', 'قبة من كتل الثلج – دافئة من الداخل حتى في أربعين درجة تحت الصفر.'], passive: ['البيت السلبي', 'معزول جيدًا لدرجة أن الشمس والناس يدفئونه تقريبًا وحدهم.'] },
    f: { mat: '{M} {p1} و{p2}، لكنه {n}. يُستعمل في بناء {u1} و{u2}.', mat1: '{M} {p1} و{p2}. يُستعمل في بناء {u1}.', house: 'بيتنا مبني كما يبني شعب {pp}: جدران {wall}، وسقف {roof}. {why}', houseHerz: 'بيتنا مبني كما يُبنى في هيرتسفلت: جدران {wall}، وسقف {roof}. {why}', world: '{name}: {line}', price: 'السعر', size: 'الأرض', buy: 'شراء' },
  };
  L.zh = {
    m: { wood: '木头', stone: '石头', brick: '砖', clay: '黏土', straw: '稻草', slate: '石板', tiles: '瓦', glass: '玻璃', concrete: '混凝土', steel: '钢', bamboo: '竹子', turf: '草皮', plaster: '石灰泥', marble: '大理石', snow: '雪', copper: '铜' },
    o: { wood: '木头', stone: '石头', brick: '砖', clay: '黏土', straw: '稻草', slate: '石板', tiles: '瓦', glass: '玻璃', concrete: '混凝土', steel: '钢', bamboo: '竹子', turf: '草皮', plaster: '石灰泥', marble: '大理石', snow: '雪', copper: '铜' },
    qp: ['能承重', '保暖', '经久耐用', '便宜', '轻', '不怕火', '不怕雨'],
    qn: ['承重差', '不太保暖', '不耐用', '很贵', '很重', '容易着火', '怕雨'],
    u: { wall: '墙', frame: '骨架', floor: '地板', roof: '屋顶', foundation: '地基', window: '窗户' },
    why: { winter: '这样冬天很暖和。', heat: '这样天热时也凉快。', thick: '厚厚的墙白天凉快，晚上暖和。', fire: '火奈何不了它。', centuries: '这样能屹立几百年。', snow: '雪会从陡峭的屋顶滑下去。', flood: '建在木桩上，水涨了也不会湿。', wind: '又低又重，不怕风吹。', storm: '经得起风暴和海盐。', cosy: '小小的，藏起来，很温馨。' },
    st: ['先打地基：石头或混凝土，要平，要深，免得下沉。', '再砌墙——用这片土地给的东西：木头、砖、黏土或石头。', '然后盖屋顶：雪多的地方要陡，又热又干的地方要平。', '朝南的窗户迎来阳光，一扇好门把风挡在外面。', '最后是最重要的：住在里面的人。这样，房子才成了家。'],
    w: { fachwerk: ['木筋墙', '看得见的木梁，中间填上黏土——这样的房子能立五百年。'], bauhaus: ['包豪斯', '简洁的造型、平屋顶、大窗户：形式追随功能。'], nouveau: ['新艺术运动', '像藤蔓一样弯曲的线条，出现在立面、门和栏杆上。'], gothic: ['哥特式', '尖拱和巨大的彩窗，把光染成五颜六色。'], riad: ['里亚德', '外面朴素，里面是有喷泉和树的庭院——房子里的花园。'], machiya: ['町屋', '窄窄的木房子，纸做的推拉门，还有一个小小的庭院。'], siheyuan: ['四合院', '四座房子围着一个向天空敞开的院子，住着一大家人。'], stilts: ['吊脚楼', '建在木桩上的房子，高出水面和洪水，下面通风。'], igloo: ['冰屋', '用雪块砌成的圆顶——外面零下四十度，里面也很暖和。'], passive: ['被动房', '保温好到几乎只靠阳光和人就能取暖。'] },
    f: { mat: '{M}{p1}，也{p2}，但是{n}。适合做{u1}和{u2}。', mat1: '{M}{p1}，也{p2}。适合做{u1}。', house: '我们的房子是照{pp}族的方式盖的：墙是{wall}的，屋顶是{roof}的。{why}', houseHerz: '我们的房子是照Herzwelt的方式盖的：墙是{wall}的，屋顶是{roof}的。{why}', world: '{name}：{line}', price: '价格', size: '地块', buy: '购买' },
  };
  L.ja = {
    m: { wood: '木', stone: '石', brick: 'レンガ', clay: '土壁', straw: 'わら', slate: 'スレート', tiles: '瓦', glass: 'ガラス', concrete: 'コンクリート', steel: '鉄骨', bamboo: '竹', turf: '芝', plaster: '漆喰', marble: '大理石', snow: '雪', copper: '銅' },
    o: { wood: '木', stone: '石', brick: 'レンガ', clay: '土', straw: 'わら', slate: 'スレート', tiles: '瓦', glass: 'ガラス', concrete: 'コンクリート', steel: '鉄骨', bamboo: '竹', turf: '芝', plaster: '漆喰', marble: '大理石', snow: '雪', copper: '銅' },
    qp: ['重さに強く', '暖かく', '長持ちし', '安く', '軽く', '燃えにくく', '雨に強く'],
    qp2: ['重さに強いです', '暖かいです', '長持ちします', '安いです', '軽いです', '燃えにくいです', '雨に強いです'],
    qn: ['重さに弱いです', 'あまり暖かくありません', '長持ちしません', '高いです', '重いです', '燃えやすいです', '雨に弱いです'],
    u: { wall: '壁', frame: '骨組み', floor: '床', roof: '屋根', foundation: '基礎', window: '窓' },
    why: { winter: 'だから冬も暖かいんです。', heat: 'だから暑い日も涼しいんです。', thick: '厚い壁が昼は涼しさを、夜は暖かさを守ります。', fire: '火にも負けません。', centuries: 'だから何百年も建っています。', snow: '急な屋根から雪がすべり落ちます。', flood: '高床なので、水が増えてもぬれません。', wind: '低くて重いので、風に負けません。', storm: '嵐にも潮風にも強いんです。', cosy: '小さくて、隠れていて、居心地がいいんです。' },
    st: ['まずは基礎です。石かコンクリートで、平らに、沈まないくらい深く。', '次に壁です。その土地にあるもので――木、レンガ、土、石。', 'その上に屋根。雪の多いところは急に、暑くて乾いたところは平らに。', '南向きの窓は日の光を集め、いい扉は風を外にとどめます。', 'そして最後に一番大切なもの。そこに住む人です。そうして家は「わが家」になります。'],
    w: { fachwerk: ['木組みの家', '見える梁の間に土を詰めた家――五百年も建ち続けます。'], bauhaus: ['バウハウス', 'すっきりした形、平らな屋根、大きな窓。形は機能に従う。'], nouveau: ['アール・ヌーヴォー', '壁や扉や手すりに、つるのような曲線。'], gothic: ['ゴシック', 'とがったアーチと、光を色に染める大きな窓。'], riad: ['リヤド', '外は素朴、中は噴水と木のある中庭――家の中の庭です。'], machiya: ['町家', '紙の引き戸と小さな庭のある、細長い木の家。'], siheyuan: ['四合院', '空に開いた中庭を四つの家が囲む、大家族の家。'], stilts: ['高床の家', '水や洪水の上に建ち、下を風が通る家。'], igloo: ['イグルー', '雪のブロックでできたドーム。外が氷点下四十度でも中は暖かい。'], passive: ['パッシブハウス', '断熱がとても良く、日の光と人の温もりだけでほぼ暖まる家。'] },
    f: { mat: '{M}は{p1}、{p2}。ただ、{n}。{u1}や{u2}に向いています。', mat1: '{M}は{p1}、{p2}。{u1}に向いています。', house: '私たちの家は{pp}の建て方です。壁は{wall}、屋根は{roof}。{why}', houseHerz: '私たちの家はHerzweltの建て方です。壁は{wall}、屋根は{roof}。{why}', world: '{name}：{line}', price: '価格', size: '土地', buy: '買う' },
  };

  // ---------------------------------------------------------------- the sentences
  const lang = (code) => L[code] || L.en;
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined ? v[k] : m));
  B.lang = lang;
  // a material: its two best qualities, its weakness (if it has one), what it is good for. The sentences are cut where
  // the language's own frame ends a sentence: the qualities (with or without the weakness), then the uses (one or two)
  const cut = (s, key) => { const j = s.indexOf(key) + key.length, k = s.slice(j).search(/[.。!！]/); return [s.slice(0, j + k + 1), s.slice(j + k + 1).trim()]; };
  B.material = function (code, id) {
    const T = lang(code), M = B.MAT[id]; if (!M) return '';
    const q = M[0], order = q.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    const weak = order.find((x) => x[0] === 0), uses = M[1], P2 = T.qp2 || T.qp;
    const v = { M: T.m[id], p1: T.qp[order[0][1]], p2: P2[order[1][1]], n: weak ? T.qn[weak[1]] : '', u1: T.u[uses[0]], u2: T.u[uses[1] || uses[0]] };
    const [hN, u2] = cut(T.f.mat, '{n}'), [h1, u1] = cut(T.f.mat1, '{p2}');
    const head = fill(weak ? hN : h1, v); let tail = fill(uses.length > 1 ? u2 : u1, v);
    tail = (code === 'tr' ? tail.charAt(0).toLocaleUpperCase('tr') : tail.charAt(0).toUpperCase()) + tail.slice(1);
    return head + (/[。]$/.test(head) ? '' : ' ') + tail;
  };
  // how this people builds, and why (the land's key; pp: the people's name in the line's language)
  B.house = function (code, key, pp) {
    const T = lang(code), P = B.PEOPLE[key] || B.PEOPLE.herz;
    return fill(key === 'herz' || !pp ? T.f.houseHerz : T.f.house, { pp: pp || '', wall: T.o[P[0]], roof: T.o[P[1]], why: T.why[P[2]] });
  };
  B.steps = (code) => lang(code).st.slice();
  B.world = function (code, i) { const T = lang(code), id = B.WORLD[((i | 0) % B.WORLD.length + B.WORLD.length) % B.WORLD.length], w = T.w[id]; return fill(T.f.world, { name: w[0], line: w[1] }); };
  // the material a line names: that language's words (with or without the article), and German and English (people
  // mix them); the longest match wins ("roof tiles" over "tiles")
  const NORM = (s) => String(s || '').toLowerCase().normalize('NFC').replace(/^(le |la |l'|el |il |lo |o |a |der |die |das |the |ein |an )/, '');
  const EXTRA = { de: { brick: ['ziegel', 'ziegeln', 'backstein'], tiles: ['dachziegel', 'ziegeldach'], straw: ['reet', 'stroh'], clay: ['lehm', 'ton'], turf: ['grassoden', 'grasdach'] }, en: { brick: ['bricks'], straw: ['straw', 'thatch'], tiles: ['tiles', 'roof tiles'], clay: ['adobe', 'mud'], steel: ['iron'], turf: ['turf', 'sod'] }, nl: { tiles: ['dakpan', 'dakpannen'] } };
  B.matIn = function (code, text) {
    const t = ' ' + String(text || '').toLowerCase().normalize('NFC') + ' ';
    let best = null, bl = 0;
    for (const c of [code, 'de', 'en']) {
      const T = L[c]; if (!T) continue;
      for (const id of B.MATS) {
        const words = [NORM(T.m[id])].concat((EXTRA[c] && EXTRA[c][id]) || []);
        for (const w of words) { const cjk = /[぀-鿿]/.test(w); if (!w || (w.length < 2 && !cjk)) continue; if ((cjk ? t.indexOf(w) >= 0 : new RegExp('[^\\p{L}]' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^\\p{L}]', 'u').test(t)) && w.length > bl) { bl = w.length; best = id; } }
      }
    }
    return best;
  };
  B.word = (code, k) => lang(code).f[k] || L.en.f[k];
})(typeof VR !== 'undefined' ? VR : (typeof self !== 'undefined' ? (self.VR = self.VR || {}) : (global.VR = global.VR || {})));
