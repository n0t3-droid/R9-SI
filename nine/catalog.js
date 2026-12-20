'use strict';
// node nine/catalog.js — deterministic metadata only. No DOM, game loop or world save.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const shared = file => 'src/shared/' + file + '.js';
const main = file => 'src/main/' + file + '.js';
const own = o => Object.getOwnPropertyNames(o || {});
const label = key => String(key).replace(/[_:]+/g, ' ').replace(/^./, c => c.toUpperCase());

// Run the repository's loader with an isolated VR namespace and record when
// entries appear. Some definitions register late, notably through blocks4.
function registries() {
  const ctx = vm.createContext({ console });
  const origin = {};
  const loaded = new Set();
  function load(file) {
    if (loaded.has(file)) return;
    loaded.add(file);
    vm.runInContext(read(file), ctx, { filename: file });
    const v = ctx.VR;
    function remember(group, keys) {
      const map = origin[group] ||= new Map();
      for (const key of keys) if (!map.has(key)) map.set(key, file);
    }
    if (file.startsWith('src/shared/')) {
      remember('block', (v.R?.types || []).map(b => b.name));
      remember('texture', v.R?.texNames || []);
      remember('model', (v.VM?.DEFS || []).map(m => m.name));
      remember('item', own(v.ITEMS));
      remember('forge', own(v.Forge?.TYPES));
    } else {
      remember('vox', own(v.VOXMODELS));
      remember('mob', own(v.MOBS)); // includes non-enumerable foes
      remember('wild', own(v.WildGPU?.KINDS));
      remember('music', own(v.Score?.THEMES));
      remember('prop', own(v.Props?.FURN));
    }
  }
  const loader = 'test/load_shared.js';
  const run = vm.compileFunction(read(loader), ['require', '__dirname', 'process', 'module', 'globalThis'], { filename: loader });
  run(file => {
    if (file === 'fs') return fs;
    const rel = path.relative(root, file).split(path.sep).join('/');
    if (!/^src\/shared\/\w+\.js$/.test(rel)) throw Error('Unexpected shared module ' + rel);
    load(rel);
    // build.js includes these directly after items. Keep texture order consistent.
    if (rel === shared('items')) ['pets', 'wildbond', 'groceries'].forEach(k => load(shared(k)));
  }, path.join(root, 'test'), { env: {} }, {}, ctx);
  const V = ctx.VR;
  // load_shared exports globalThis.VR. Only the script modules live in ctx.
  for (const file of ['names_de', 'folksmooth', 'smoothvox', 'rpg']) load(shared(file));
  for (const file of [
    'voxmodels', 'entities', 'landlife', 'lifekit', 'villagers', 'villages', 'folkmodel',
    'folkrobo', 'folklife', 'folk3', 'folk4', 'folk5', 'wildsim', 'wildgpu', 'wildlife',
    'wildheart', 'foemodels', 'foes', 'rpg_boss', 'rpg_boss2', 'fairy_models', 'wunder_models',
    'story_art', 'quests', 'wander', 'a11y', 'props', 'props2', 'particles', 'motion',
    'weather', 'water_fx', 'photofx', 'shaders', 'klang', 'audio', 'score', 'scoresynth', 'score2'
  ]) load(main(file));
  return { V, origin };
}

function buildCatalog() {
  const { V, origin } = registries();
  const assets = [], ids = new Set();
  const coverage = { total: 0, byKind: {}, classes: {}, gaps: [] };
  // A finite registry has a denominator. For open-ended families and selections
  // report what was indexed and describe the missing scope without a percentage.
  function group(kind, prefix, scope, keys, source, describe, gap, status = 'family') {
    if (!keys.length || coverage.classes[kind]) throw Error('Invalid class ' + kind);
    const start = assets.length;
    for (const key of keys) {
      const id = prefix + ':' + (kind === 'texture' ? encodeURIComponent(key) : key);
      const file = typeof source === 'function' ? source(key) : source;
      const { name = label(key), description, ...extra } = describe(key);
      if (ids.has(id) || !file || !name || !description) throw Error('Invalid entry ' + id);
      ids.add(id);
      assets.push({ id, name, kind, source: file, description, key, ...extra });
    }
    const count = assets.length - start;
    coverage.byKind[kind] = count;
    coverage.classes[kind] = { count, scope, status: gap ? status : 'registry', expected: gap ? null : keys.length };
    if (gap) coverage.gaps.push({ kind, detail: gap });
  }
  const from = kind => k => origin[kind].get(k);
  const R = V.R, plan = V.VillageGen.plan2;
  group('block', 'b', 'VR.R.types', R.types.map(b => b.id), id => origin.block.get(R.types[id].name), id => {
    const b = R.types[id], shape = b.o.shape || 'cube';
    return { name: V.NamesDE.translate(b.display), nameEn: b.display, key: b.name, blockId: id,
      description: [b.group || b.cat, shape, b.nstates === 1 ? '1 Zustand' : b.nstates + ' Zustände'].join(' · '),
      shape, category: b.cat, group: b.group, stateCount: b.nstates, baseState: b.base,
      defaultState: b.defaultState, refs: V.VM.MODELS[b.name] ? ['m:' + b.name] : undefined };
  });
  group('model', 'm', 'VR.VM.MODELS', own(V.VM.MODELS), from('model'), key => {
    const m = V.VM.MODELS[key], b = R.byName[key], size = [m.W, m.H, m.D];
    return { name: V.NamesDE.translate(b.display), nameEn: b.display, size, resolution: m.res,
      description: b.group + ' · ' + size.join(' × ') + ' Blöcke · ' + m.parts.length + ' Teile',
      refs: ['b:' + b.id] };
  });
  group('house', 'h', 'VR.VillageGen.plan2.CATALOGUE', plan.CATALOGUE.map((_, i) => i), shared('gen_plan'), i => {
    const h = plan.CATALOGUE[i], skins = [...new Set(h.skins)];
    return { name: h.name, index: i, lot: h.lot, skins,
      description: 'Grundstück ' + h.lot.join(' × ') + (h.garage ? ' · Garage' : h.carport ? ' · Carport' : '') + ' · ' + skins.join(', '),
      refs: ['i:blueprint_' + i, ...skins.map(k => 'skin:' + k)] };
  });
  group('skin', 'skin', 'VR.VillageGen.plan2.SKINS', own(plan.SKINS), shared('gen_plan'), k => ({
    description: 'Hausfassade · ' + [plan.SKINS[k].wall, plan.SKINS[k].accent, plan.SKINS[k].trim].filter(Boolean).join(' · ')
  }));
  group('item', 'i', 'VR.ITEMS inkl. groceries, Baupläne und Wunder', own(V.ITEMS), from('item'), key => {
    const item = V.ITEMS[key];
    return { name: item.name, category: item.cat, description: [item.cat, 'Stapel bis ' + item.stack, item.use].filter(Boolean).join(' · '),
      refs: ['tex:' + encodeURIComponent(R.texNames[item.tex])] };
  });
  group('texture', 'tex', 'VR.R.texNames', R.texNames, from('texture'), (key) => {
    const meta = R.texMeta[R.texIndex[key]];
    return { name: key, description: meta?.anim ? 'Texturfolge mit ' + meta.anim + ' Bildern' :
      meta?.animFrame != null ? 'Einzelbild einer Texturfolge' : 'Atlastextur · ' + key.split(':')[0] };
  });
  group('animation', 'anim', 'VR.FolkAnim.clips', own(V.FolkAnim.clips), shared('folkanim'), k => {
    const c = V.FolkAnim.clips[k];
    return { duration: c.len, loop: !!c.loop, description: 'Figur · ' + c.len + ' s · ' + own(c.tracks).length + ' Spuren' + (c.loop ? ' · Schleife' : '') };
  });

  // Three browser-only initializers guard their model tables behind window/document.
  // Read only literal names and their bounded loops, never execute page code.
  const browser = new Map();
  for (const file of ['journey', 'tales', 'seasons_fest']) {
    const source = main(file), code = read(source);
    for (const [, key] of code.matchAll(/\bV?M\.((?:jy|tl|ss)_\w+)\s*=(?!=)/g)) browser.set(key, source);
    if (file === 'tales') {
      const [, last] = code.match(/k <= (\d+); k\+\+\) M\['tl_beacon_s'/);
      for (let i = 0; i <= Number(last); i++) browser.set('tl_beacon_s' + i, source);
    }
    if (file === 'seasons_fest') {
      const [, count] = code.match(/SF\.KC = (\d+)/);
      for (let i = 0; i < Number(count); i++) browser.set('ss_kite_' + i, source);
      const [, bowls] = code.match(/const NB = \{([^}]+)\}/);
      for (const [, k] of bowls.matchAll(/(\w+):\s*\[/g)) browser.set('ss_bowl_' + k, source);
    }
  }
  group('voxel', 'vox', 'VR.VOXMODELS + journey, tales, seasons_fest',
    [...own(V.VOXMODELS), ...browser.keys()], k => browser.get(k) || origin.vox.get(k), k => ({
      registration: browser.has(k) ? 'source' : 'runtime',
      description: 'Voxelmodell · ' + (browser.get(k) || origin.vox.get(k)).split('/').pop()
    }), 'Individuelle Figuren entstehen beim Spielen. Modelle mit Browserbindung sind aus ihren Definitionen erfasst und nicht gerendert.', 'partial');
  group('mob', 'mob', 'VR.MOBS inkl. nicht aufzählbarer Eigenschaften', own(V.MOBS), from('mob'), k => {
    const m = V.MOBS[k];
    return { description: 'Figur · ' + m.hp + ' LP · Modell ' + m.model,
      refs: V.VOXMODELS[m.model] ? ['vox:' + m.model] : undefined };
  });
  group('wildlife', 'wild', 'VR.WildGPU.KINDS', own(V.WildGPU.KINDS), from('wild'), k => ({
    description: 'Wildnis · GPU-Modell · Modus ' + V.WildGPU.KINDS[k].mode
  }));
  group('prop', 'prop', 'VR.Props.FURN', own(V.Props.FURN), from('prop'), k => ({
    description: 'Geglättetes Einrichtungsmodell · ' + V.Props.FURN[k].size.join(' × ')
  }));
  group('villager', 'folk', 'VR.Folk.ROLES', own(V.Folk.ROLES), main('villagers'), k => {
    const role = V.Folk.ROLES[k];
    return { name: role.title, description: ['Dorfrolle', role.job, role.hat, role.acc].filter(Boolean).join(' · ') };
  }, 'Rollen sind erfasst. Namen, Alter und Kombinationen des Aussehens entstehen aus dem jeweiligen Spielstand.');
  for (const [prefix, values, file] of [['hair', V.Folk.HAIR_STYLES, 'villagers'], ['outfit', V.Folk.FAMILIES, 'folkmodel']])
    group(prefix, prefix, 'VR.Folk.' + (prefix === 'hair' ? 'HAIR_STYLES' : 'FAMILIES'), values, main(file),
      k => ({ description: (prefix === 'hair' ? 'Frisur' : 'Kleidungsfamilie') + ' · ' + label(k) }));
  group('hero', 'hero', 'VR.Folk.HERO_SUITS', V.Folk.HERO_SUITS.map((_, i) => i), main('villagers'), i => {
    const h = V.Folk.HERO_SUITS[i];
    return { name: h.name, description: 'Heldenanzug · ' + (h.helm ? 'mit Helm' : 'ohne Helm') };
  });

  group('biome', 'bio', 'VR.BIOMES', V.BIOMES.map(b => b.key), shared('biomes'), k => {
    const b = V.biomeByKey(k);
    return { name: b.name, description: 'Biom · Temperatur ' + b.temp + ' · Niederschlag ' + b.precip };
  });
  group('dimension', 'dim', 'VR.DimReg.list()', V.DimReg.list(), shared('dimreg'), k => {
    const d = V.DimReg.get(k);
    return { name: d.name[1], nameEn: d.name[2], description: 'Dimension · ' + k + ' · Schwerkraft ' + d.g + ' m/s²' };
  }, 'Registrierte Dimensionen sind enthalten. Aus einem Seed erzeugte Exoplaneten und lokal gespeicherte Welten sind offen.');
  group('tree', 'tree', 'VR.GEN.TREES', own(V.GEN.TREES), shared('gen_common'), k => ({
    description: 'Vegetationsgenerator · ' + label(k)
  }));
  group('flora', 'flora', 'VR.Flora.SPECIES', own(V.Flora.SPECIES), shared('flora'), k => {
    const f = V.Flora.SPECIES[k];
    return { description: ['L-System', f.kind, f.wood, f.leaf].filter(Boolean).join(' · ') };
  });
  const eco = new Map();
  for (const [world, spec] of Object.entries(V.WorldEco.KINDS)) {
    for (const type of ['biomes', 'flora', 'fauna', 'landmarks', 'species']) {
      for (const a of type === 'species' ? [spec.species] : spec[type]) {
        const id = a.id || a.key || world;
        eco.set([world, type, id].join(':'), { name: a.de, nameEn: a.en, description: [world, type, a.shape || a.does].filter(Boolean).join(' · '),
          refs: type === 'fauna' && V.VOXMODELS[id] ? ['vox:' + id] : undefined });
      }
    }
  }
  group('ecosystem', 'eco', 'VR.WorldEco.KINDS · biomes, flora, fauna, landmarks, species', [...eco.keys()], shared('worldeco'), k => eco.get(k));
  group('village', 'village', 'VR.VillageGen.STYLES', own(V.VillageGen.STYLES), shared('gen_village'), k => ({
    description: ['Dorfstil', V.VillageGen.STYLES[k].floor, V.VillageGen.STYLES[k].base].filter(Boolean).join(' · ')
  }));
  group('nova', 'nova', 'VR.VillageGen.plan2.NOVA_FAMILY', own(plan.NOVA_FAMILY), shared('gen_nova'), k => ({
    description: 'Villa Nova · Grundform ' + label(k), refs: ['h:' + plan.TRAILER]
  }));
  group('forge', 'forge', 'VR.Forge.TYPES', own(V.Forge.TYPES), from('forge'), k => {
    const t = V.Forge.TYPES[k];
    return { name: t.name, nameEn: t.en, styles: t.styles.map(s => s.id),
      description: 'Baugenerator · ' + t.styles.map(s => s.name).join(', ') };
  }, 'Alle registrierten Bautypen inklusive interner Typen. Maße, Baustile und Seeds sind nicht als Kombinationen aufgelistet.');
  group('wonder', 'wonder', 'VR.Wonders.TYPES', V.Wonders.TYPES.map(t => t.id), shared('wonders'), k => {
    const t = V.Wonders.TYPES.find(t => t.id === k);
    return { name: t.de, nameEn: t.en, description: 'Wunder · Grundstück ' + t.lot.join(' × '), refs: ['forge:wonder'] };
  });
  for (const [kind, pack, file, colors] of [['ship', V.ShipGen, 'shipgen', V.ShipGen.PALETTES], ['starship', V.Starship, 'starship', V.Starship.PAL]]) {
    group(kind, kind, 'VR.' + (kind === 'ship' ? 'ShipGen' : 'Starship') + '.ARCH', own(pack.ARCH), shared(file), k => ({
      name: pack.ARCH[k].label, description: (kind === 'ship' ? 'Blockschiff' : 'Sternenschiff') + ' · ' + pack.ARCH[k].code,
      palettes: colors.map(p => p.key)
    }), 'Grundformen und Paletten sind erfasst. Individuelle Rümpfe, Kabinen und Lackierungen entstehen aus Seeds.');
  }
  const generators = fs.readdirSync(path.join(root, 'src/shared')).filter(f => /^gen_\w+\.js$/.test(f)).sort().map(f => f.slice(4, -3));
  group('generator', 'gen', 'src/shared/gen_*.js', generators, k => shared('gen_' + k), k => ({
    description: 'Weltbau · Generatormodul gen_' + k + '.js'
  }), 'Modulübersicht. Lokale Hilfsfunktionen, einzelne Räume und jede mögliche Weltposition haben keine eigene ID.');

  group('weather', 'weather', 'VR.WX.KINDS', V.WX.KINDS, main('weather'), k => ({ description: 'Wetterlage · ' + label(k) }));
  group('photo', 'photo', 'VR.PhotoFx.STYLES', V.PhotoFx.STYLES, main('photofx'), k => ({ description: 'Fotostil · ' + label(k) }));
  group('particle', 'air', 'VR.Motion.AIR_KINDS', V.Motion.AIR_KINDS, main('motion'), k => ({ description: 'Luftpartikel · ' + label(k) }));
  group('shader', 'shader', 'VR.SHADERS', own(V.SHADERS), main('shaders'), k => ({
    name: k, description: (k.endsWith('_VS') ? 'Vertex-Shader' : k.endsWith('_FS') ? 'Fragment-Shader' : 'Shader-Baustein') + ' · ' + k
  }), 'Das zentrale Shaderregister ist erfasst. Separat zusammengesetzte Programme für Weltraum, Himmel und Qualitätsstufen fehlen.', 'partial');
  const effects = new Map();
  function methods(file, obj, title, names) {
    for (const key of names.split(' ')) {
      if (typeof obj[key] !== 'function' || effects.has(key)) throw Error('Check effect ' + key);
      effects.set(key, { file, title });
    }
  }
  methods(main('particles'), V.Particles.prototype, 'Partikel', 'breakBlock hitBlock spark smoke explosion splash glow lampGlows');
  methods(main('water_fx'), V.WaterFx, 'Wasser', 'absorb tint shore crest caustic');
  methods(main('motion'), V.Motion, 'Licht und Bewegung', 'flicker rainbowAt stormSky stormFog beamPulse ringLight veilRipple holoMode flowLight steamLook glitter');
  methods(shared('wind'), V.Wind, 'Wind', 'gust lean hang clothRip cloth frond sheen groundSheen');
  methods(shared('folkanim'), V.FolkAnim, 'Prozedurale Bewegung', 'walk walkPerson armIK holdItems handOnHip embrace gesture sitPose weightShift');
  group('effect', 'effect', 'Geprüfte Methoden für Partikel, Wasser, Licht, Wind und Bewegungen',
    [...effects.keys()], k => effects.get(k).file, k => ({ description: effects.get(k).title + ' · ' + k + '()' }),
    'Auswahl benannter Methoden. Eingebettete Übergänge, Kameraeffekte, Storysequenzen und zeitabhängige Mischungen bleiben offen.', 'partial');
  group('materialSound', 'sound', 'VR.Klang.RECIPES', own(V.Klang.RECIPES), main('klang'), k => ({
    description: 'Materialklang · ' + own(V.Klang.RECIPES[k]).join(', ')
  }));
  group('uiSound', 'ui', 'VR.Klang.UI', own(V.Klang.UI), main('klang'), k => ({ description: 'Bedienklang · ' + label(k) }));
  const soundKeys = [...V.Audio.prototype.play.toString().matchAll(/case\s+['"]([^'"]+)['"]\s*:/g)].map(m => m[1]);
  group('sound', 'sfx', 'VR.Audio.prototype.play', soundKeys, main('audio'), k => ({ description: 'Synthetischer Spieleffekt · ' + label(k) }),
    'Benannte Fälle in Audio.play. Umgebungsschleifen, dynamische Klangmischungen und Erweiterungen außerhalb der Methode sind offen.', 'partial');
  group('music', 'music', 'VR.Score.THEMES', own(V.Score.THEMES), from('music'), k => {
    const t = V.Score.THEMES[k];
    return { description: ['Musikthema', t.mode, t.bpm && t.bpm + ' BPM'].filter(Boolean).join(' · ') };
  });
  group('voice', 'voice', 'VR.ScoreSynth.VOICES', own(V.ScoreSynth.VOICES), main('scoresynth'), k => ({
    description: 'Instrument · ' + label(k)
  }));
  coverage.total = assets.length;
  for (const a of assets) for (const ref of a.refs || []) if (!ids.has(ref)) throw Error(a.id + ' -> ' + ref);
  return { version: 1, assets, coverage };
}

// Keep one record per line for source control, with no machine-specific fields.
function serialize({ version, assets, coverage }) {
  return '{"version":' + version + ',"assets":[\n' + assets.map(a => JSON.stringify(a)).join(',\n') +
    '\n],"coverage":' + JSON.stringify(coverage, null, 2) + '}\n';
}
module.exports = { buildCatalog, serialize };
if (require.main === module) {
  const result = buildCatalog();
  fs.writeFileSync(path.join(__dirname, 'catalog.json'), serialize(result), 'utf8');
  console.log(result.coverage.total, 'assets', result.coverage.byKind);
}
