'use strict';
// node nine/cli-test.js — real inputs and in-memory mutations only
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { main, compare, validate } = require('./cli');
const catalog = require('./catalog.json');
const brain = require('./brain/index.json');
const art = require('./art/manifest.json');

function run(args, status = 0, launcher = false) {
  // Start outside the repo root. Caller-supplied paths must still resolve here.
  const exe = launcher ? process.env.ComSpec : process.execPath;
  const argv = launcher ? ['/d', '/c', '..\\9show.cmd', ...args] : ['cli.js', ...args];
  const result = spawnSync(exe, argv, { cwd: __dirname, windowsHide: true, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.stderr, '');
  assert.equal(result.status, status, result.stdout.slice(0, 300));
  const parsed = JSON.parse(result.stdout);
  assert.equal(parsed.ok, status === 0);
  return parsed;
}

assert.equal(Object.keys(run(['--help']).commands).length, 7);
const page = run(['list', '--kind', 'block', '--offset', '1', '--limit', '2', '--json']);
assert.equal(page.total, catalog.coverage.byKind.block);
assert.deepEqual(page.assets, catalog.assets.filter(a => a.kind === 'block').slice(1, 3));
assert.equal(main(['list', '--search', 'OAK_LOG']).assets.some(a => a.id === 'b:0'), true);
assert.equal(main(['list', '--limit', '0']).count, 0);
assert.deepEqual(main(['list']).coverage, catalog.coverage);
const inspected = run(['inspect', 'b:0']);
assert.deepEqual(inspected.asset, catalog.assets.find(a => a.id === 'b:0'));
assert.deepEqual(inspected.brain.topics, brain.bySource[inspected.asset.source]);
const unlinked = catalog.assets.find(a => !brain.bySource[a.source]);
if (unlinked) assert.deepEqual(main(['inspect', unlinked.id]).brain.topics, []);
const texture = 'tex:log%3Aoak';
const url = new URL(run(['preview', '--id', texture]).url);
assert.equal(url.origin + url.pathname, 'http://127.0.0.1:9349/studio.html');
assert.ok(url.searchParams.has('assets'));
assert.equal(url.searchParams.get('id'), texture);

const equal = run(['compare', '--revision', 'catalog.json']);
assert.equal(equal.unchanged, catalog.assets.length);
assert.deepEqual(equal.changed, []);
const old = { assets: [{ id: 'a', flag: true }, { id: 'gone' }, { id: 'b', n: 1 }] };
const current = [{ n: 1, id: 'b' }, { id: 'a', flag: false }, { id: 'new' }];
assert.deepEqual(compare(current, old), {
  ok: true, added: ['new'], removed: ['gone'], changed: [{ id: 'a', fields: ['flag'] }], unchanged: 1
});
assert.equal(compare(current, old, 'gone').after, null);
assert.equal(compare(current, old, 'new').before, null);
assert.equal(compare(catalog.assets, inspected, 'b:0').unchanged, 1);
assert.throws(() => compare(current, page), /vollständige/);
assert.throws(() => compare(current, { assets: [...current, current[0]] }), /doppelte/);

const valid = run(['validate']);
assert.deepEqual(valid.missingSources, []);
assert.deepEqual(valid.brain.missing, brain.missing);
assert.equal(valid.manifest.meshes, art.meshes.length);
assert.equal(valid.total, catalog.assets.length);
assert.equal(valid.sources, new Set(catalog.assets.map(a => a.source)).size);
const bad = structuredClone(catalog);
const absent = 'src/main/does_not_exist_9show.js';
Object.assign(bad.assets[0], { id: bad.assets[1].id, refs: ['x:missing'], source: absent, name: '' });
bad.assets[1].source = '../outside';
bad.coverage.total++;
bad.coverage.byKind.block++;
bad.coverage.classes.block.expected++;
bad.coverage.gaps = [];
const invalid = validate(bad, brain, { version: 1, meshes: [{ ...art.meshes[0], faces: [-1, 1, 2] }] });
assert.equal(invalid.ok, false);
assert.deepEqual(invalid.missingSources, [absent]);
for (const part of ['Doppelte ID', 'x:missing', '.name fehlt', 'Quellpfad', 'coverage.total', 'coverage.byKind',
  'coverage.classes.block', 'coverage.classes.villager', 'Blender-Mesh'])
  assert.ok(invalid.errors.some(e => e.includes(part)), part);

const bench = run(['benchmark', 'history']);
const file = 'v075-reference.json';
const measured = require('./lab/bench/' + file);
const ref = bench.history.find(d => d.file === 'nine/lab/bench/' + file);
assert.equal(ref.sha256, measured.sha256);
assert.equal(ref.runs.length, measured.runs.length);
for (const [i, row] of ref.runs.entries())
  for (const [key, value] of Object.entries(row)) assert.equal(value, measured.runs[i][key]);
for (const args of [['other'], ['inspect'], ['preview', 'absent:9'], ['list', '--limit=-2'],
  ['list', '--kind'], ['compare'], ['compare', '--revision', 'cli.js'], ['compare', '--revision', 'absent.json'],
  ['validate', '--manifest', 'brain/index.json'], ['benchmark', 'run']]) run(args, 1);
if (process.platform === 'win32') {
  assert.equal(run(['inspect', 'b:0'], 0, true).asset.id, 'b:0');
  run(['preview', 'absent:9'], 1, true);
}
console.log('9show CLI OK |', valid.total, 'assets |', valid.sources, 'sources |', valid.manifest.meshes,
  'meshes |', ref.runs.length, 'reference runs |', process.platform);
