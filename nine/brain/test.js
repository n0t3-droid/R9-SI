'use strict';
const assert = require('node:assert/strict');
const { buildIndex } = require('./build.js');

const meta = { made: 'v1' };
const files = new Set(['src/main/a.js', 'src/main/other.js']);
const catalog = [{ p: 'main/a.js' }, { p: 'main/old.js' }];
const rows = [
  { id: 'one', de: 'Größe', lv: 3, f: ['src/main/a.js', 'src/main/a.js', 'src/main/gone.js'] },
  { id: 'two', de: 'Zwei', lv: 1, f: ['src/main/a.js'] },
  { id: 'zero', de: 'Offen', lv: 0, f: [] }
];
const topics = [
  { id: 'one', name: 'Größe', level: 3 },
  { id: 'two', name: 'Zwei', level: 1 },
  { id: 'zero', name: 'Offen', level: 0 }
];
assert.deepEqual(buildIndex(meta, catalog, rows, files), {
  version: 'v1',
  bySource: { 'src/main/a.js': topics.slice(0, 2) },
  topics,
  missing: ['src/main/gone.js', 'src/main/old.js']
});
assert.throws(() => buildIndex(meta, catalog, [...rows, rows[0]], files), /one/);
assert.throws(() => buildIndex(meta, catalog, [{ ...rows[0], lv: 5 }], files), /one/);
assert.throws(() => buildIndex(meta, catalog, [{ ...rows[0], f: ['src/../other.js'] }], files), /Pfad/);
// Check the shipped index even when the external snapshot is unavailable.
const fs = require('node:fs');
const path = require('node:path');
const index = require('./index.json');
const byId = new Map(index.topics.map(topic => [topic.id, topic]));
assert(byId.size > 0 && byId.size === index.topics.length);
function exists(key) {
  assert(key.startsWith('src/') && !key.includes('\\') && path.posix.normalize(key) === key);
  return fs.statSync(path.join(__dirname, '../..', key), { throwIfNoEntry: false })?.isFile() === true;
}
assert(Object.keys(index.bySource).length > 0);
for (const [key, refs] of Object.entries(index.bySource)) {
  assert(exists(key), key);
  assert(refs.length && new Set(refs.map(t => t.id)).size === refs.length, key);
  for (const topic of refs) assert.deepEqual(topic, byId.get(topic.id), key);
}
for (const key of index.missing) assert(!exists(key), key);
console.log('ALL OK');
