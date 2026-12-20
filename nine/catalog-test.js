'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const V = require('../test/load_shared');
require('../src/shared/groceries');
const { buildCatalog, serialize } = require('./catalog');
const result = buildCatalog();
const { version, assets, coverage } = result;
assert.equal(version, 1);
const index = new Map(assets.map(a => [a.id, a]));
assert.equal(index.size, assets.length);
const counts = {};
const sources = new Set();
for (const a of assets) {
  for (const field of ['id', 'name', 'kind', 'source', 'description'])
    assert.ok(typeof a[field] === 'string' && a[field].trim() && !a[field].includes('undefined'), a.id + ' ' + field);
  assert.match(a.source, /^src\/(main|shared)\/[\w]+\.js$/);
  sources.add(a.source);
  counts[a.kind] = (counts[a.kind] || 0) + 1;
  for (const id of a.refs || []) assert.ok(index.has(id), a.id + ' -> ' + id);
}
for (const src of sources) assert.ok(fs.existsSync(path.join(__dirname, '..', src)), src);
assert.equal(coverage.total, assets.length);
assert.deepEqual(coverage.byKind, counts);
assert.deepEqual(Object.keys(coverage.classes).sort(), Object.keys(counts).sort());
for (const [kind, c] of Object.entries(coverage.classes)) {
  assert.equal(c.count, counts[kind]);
  assert.ok(c.scope);
  if (c.status === 'registry') assert.equal(c.expected, c.count);
  else assert.ok(coverage.gaps.some(g => g.kind === kind && g.detail), kind);
}
function check(kind, pairs) {
  assert.equal(counts[kind], pairs.length, kind);
  for (const [id, key] of pairs) {
    assert.equal(index.get(id)?.kind, kind, id);
    assert.equal(index.get(id).key, key, id);
  }
}
check('block', V.R.types.map(b => ['b:' + b.id, b.name]));
check('model', Object.keys(V.VM.MODELS).map(k => ['m:' + k, k]));
check('house', V.VillageGen.plan2.CATALOGUE.map((h, i) => ['h:' + i, i]));
check('item', V.ITEM_LIST.map(i => ['i:' + i.id, i.id]));
check('texture', V.R.texNames.map(k => ['tex:' + encodeURIComponent(k), k]));
check('animation', Object.keys(V.FolkAnim.clips).map(k => ['anim:' + k, k]));
for (const b of V.R.types) assert.equal(index.get('b:' + b.id).defaultState, b.defaultState);
for (const id of ['mob:foe_wisp', 'mob:rpg_boss', 'vox:tram_car', 'vox:jy_cabin', 'i:banana',
  'effect:caustic', 'effect:rainbowAt', 'forge:station', 'h:11', 'wild:wwhale', 'music:home'])
  assert.ok(index.has(id), id);
// A Windows checkout may convert the generated LF separators to CRLF.
const catalogText = fs.readFileSync(path.join(__dirname, 'catalog.json'), 'utf8').replace(/\r\n/g, '\n');
assert.equal(catalogText, serialize(result), 'Regenerate with node nine/catalog.js');
console.log(assets.length, 'assets,', Object.keys(counts).length, 'classes,', sources.size, 'source files. ALL OK');
