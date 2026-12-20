'use strict';
// node nine/brain/build.js <Ordner mit den drei Gehirn-JSON-Dateien> [--check]
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

function collectFiles(dir, prefix = 'src/', files = new Set()) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const key = prefix + entry.name;
    if (entry.isDirectory()) collectFiles(path.join(dir, entry.name), key + '/', files);
    else if (entry.isFile()) files.add(key);
  }
  return files;
}

function sourcePath(value) {
  assert.equal(typeof value, 'string', 'Ungültiger Pfad');
  const p = value.replace(/\\/g, '/').replace(/^src\//, '');
  assert(!p.includes(':') && !p.split('/').some(s => !s || s === '.' || s === '..'),
    'Ungültiger Pfad: ' + value);
  return 'src/' + p;
}

function buildIndex(meta, catalog, rows, files) {
  assert(typeof meta.made === 'string' && meta.made.trim(), 'Version fehlt');
  const expected = new Set(catalog.map(row => sourcePath(row.p)));
  const ids = new Set();
  const links = new Map();
  const topics = rows.map(({ id, de, lv, f }) => {
    assert(typeof id === 'string' && id.trim() && !ids.has(id), 'Ungültige oder doppelte ID: ' + id);
    ids.add(id);
    assert(typeof de === 'string' && de.trim() && Number.isInteger(lv) && lv >= 0 && lv <= 4 &&
      Array.isArray(f), 'Ungültiges Thema: ' + id);
    const topic = { id, name: de, level: lv };
    // Only explicit topic references count as evidence. The code catalog is broader.
    for (const key of new Set(f.map(sourcePath))) {
      expected.add(key);
      if (!files.has(key)) continue;
      if (!links.has(key)) links.set(key, []);
      links.get(key).push(topic);
    }
    return topic;
  });
  const bySource = Object.fromEntries([...links.keys()].sort().map(key => [key, links.get(key)]));
  const missing = [...expected].filter(key => !files.has(key)).sort();
  return { version: meta.made, bySource, topics, missing };
}

if (require.main === module) {
  const [dir, flag, extra] = process.argv.slice(2);
  assert(dir && dir !== '--check' && (!flag || flag === '--check') && !extra,
    'Aufruf: node nine/brain/build.js <Gehirn-Ordner> [--check]');
  const read = name => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8').replace(/^\uFEFF/, ''));
  const files = collectFiles(path.resolve(__dirname, '../../src'));
  const index = buildIndex(read('meta.json'), read('code.json'), read('themen.json'), files);
  const target = path.join(__dirname, 'index.json');
  if (flag === '--check') {
    const saved = JSON.parse(fs.readFileSync(target, 'utf8'));
    assert.equal(JSON.stringify(saved) === JSON.stringify(index), true, 'index.json ist veraltet');
  } else {
    fs.writeFileSync(target, JSON.stringify(index, null, 2) + '\n', 'utf8');
  }
  const sources = Object.keys(index.bySource);
  const js = [...files].filter(key => key.endsWith('.js'));
  const links = Object.values(index.bySource).flat();
  console.log(index.version, '|', index.topics.length, 'Themen |', new Set(links.map(t => t.id)).size,
    'mit Beleg |', links.length, 'Zuordnungen |', sources.filter(key => key.endsWith('.js')).length,
    'von', js.length, 'JS-Dateien |', index.missing.length, 'fehlende Pfade');
}

module.exports = { buildIndex };
