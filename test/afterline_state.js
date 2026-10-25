'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = { window: { VR: {} } };
vm.runInNewContext(fs.readFileSync('src/main/afterline_state.js', 'utf8'), context, { filename: 'afterline_state.js' });
const A = context.window.VR.AfterlineState;
assert.ok(A, 'AFTERLINE campaign state module is loaded');

const seedState = A.create(4815);
assert.equal(seedState.v, 1);
assert.equal(seedState.chapter, 'wrong-signal');
assert.equal(seedState.stage, 'take-car');
assert.equal(seedState.heat, 0);
assert.deepEqual({ ...seedState.trust }, { neighborhood: 0, crew: 0, watch: 0 });

let s = A.reduce(seedState, { type: 'packageSecured', id: 'early' });
assert.equal(s.stage, 'take-car', 'out-of-order mission events do not skip steps');
s = A.reduce(s, { type: 'carEntered', id: 'car-1' });
assert.equal(s.stage, 'find-ivo');
s = A.reduce(s, { type: 'packageSecured', id: 'package-1' });
assert.equal(s.stage, 'escape');
assert.equal(s.heat, 1);
s = A.reduce(s, { type: 'delivered', id: 'delivery-1' });
assert.equal(s.stage, 'choose');
s = A.reduce(s, { type: 'choice', choice: 'neighborhood', id: 'choice-1' });
assert.equal(s.stage, 'complete');
assert.equal(s.outcome, 'neighborhood');
assert.equal(s.trust.neighborhood, 1);
assert.equal(s.world.tramOpen, true);

const duplicate = A.reduce(s, { type: 'choice', choice: 'keep', id: 'choice-1' });
assert.equal(duplicate.outcome, 'neighborhood', 'a replayed event cannot replace the saved outcome');
const raised = A.reduce(s, { type: 'heatRaised', reason: 'property-damage', id: 'heat-1' });
assert.equal(raised.heat, 1);
const raisedTwice = A.reduce(raised, { type: 'heatRaised', reason: 'property-damage', id: 'heat-2' });
assert.equal(raisedTwice.heat, 2);
assert.equal(A.reduce(raisedTwice, { type: 'heatRaised', reason: 'property-damage', id: 'heat-3' }).heat, 3);
assert.equal(A.reduce(A.reduce(raisedTwice, { type: 'heatRaised', reason: 'property-damage', id: 'heat-4' }), { type: 'heatRaised', reason: 'property-damage', id: 'heat-5' }).heat, 3);
assert.equal(A.reduce(raisedTwice, { type: 'heatDecayed', id: 'cool-1' }).heat, 1);
assert.equal(A.reduce(seedState, { type: 'heatRaised', reason: 'unknown', id: 'bad-heat' }).heat, 0);

const watch = A.reduce(A.reduce(A.reduce(A.create(7), { type: 'carEntered' }), { type: 'packageSecured' }), { type: 'delivered' });
const watched = A.reduce(watch, { type: 'choice', choice: 'city-watch' });
assert.equal(watched.trust.watch, 1);
assert.equal(watched.heat, 0);
assert.equal(watched.world.tramOpen, true);

const keep = A.reduce(A.reduce(A.reduce(A.create(8), { type: 'carEntered' }), { type: 'packageSecured' }), { type: 'delivered' });
const kept = A.reduce(keep, { type: 'choice', choice: 'keep' });
assert.equal(kept.trust.crew, 1);
assert.equal(kept.heat, 2);
assert.equal(kept.world.tramOpen, false);

const saved = JSON.parse(JSON.stringify(s));
assert.deepEqual(JSON.parse(JSON.stringify(A.normalize(saved, 4815))), saved);
const malformed = A.normalize({ v: 1, heat: 99, stage: 'teleport', trust: { crew: 1000 }, outcome: 'invalid' }, 12);
assert.equal(malformed.stage, 'take-car');
assert.equal(malformed.heat, 0);
assert.equal(malformed.trust.crew, 0);
assert.equal(malformed.outcome, null);
const future = A.normalize({ v: 99, stage: 'complete', heat: 3 }, 12);
assert.equal(future.v, 1);
assert.equal(future.stage, 'take-car');
assert.deepEqual(JSON.parse(JSON.stringify(A.reduce(seedState, { type: 'unknown' }))), JSON.parse(JSON.stringify(seedState)));

console.log('ALL OK');
