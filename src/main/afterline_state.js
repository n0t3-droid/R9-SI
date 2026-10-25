// ============================================================================
// AFTERLINE: bounded, deterministic world-scoped campaign state.
// Kept independent of the DOM, renderer and frame loop for save safety and tests.
// ============================================================================
(function (VR) {
  'use strict';
  const STAGES = ['take-car', 'find-ivo', 'escape', 'choose', 'complete'];
  const OUTCOMES = ['neighborhood', 'city-watch', 'keep'];
  const HEAT_REASONS = ['vehicle-theft', 'property-damage', 'ignored-stop'];
  const MAX_EVENTS = 128;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n | 0));
  const int = (n, d) => Number.isFinite(+n) ? (+n | 0) : d;
  const trustValue = (n) => clamp(n, -5, 5);

  function create(seed) {
    return {
      v: 1,
      seed: (Number.isFinite(+seed) ? (+seed >>> 0) : 0),
      chapter: 'wrong-signal',
      stage: 'take-car',
      heat: 0,
      trust: { neighborhood: 0, crew: 0, watch: 0 },
      outcome: null,
      world: { tramOpen: false, patrolAlert: false },
      applied: []
    };
  }

  function normalize(raw, seed) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.v !== 1 || raw.chapter !== 'wrong-signal') return create(seed);
    if (!STAGES.includes(raw.stage)) return create(seed);
    const outcome = OUTCOMES.includes(raw.outcome) ? raw.outcome : null;
    const stage = raw.stage === 'complete' && !outcome ? 'choose' : raw.stage;
    const trust = raw.trust && typeof raw.trust === 'object' ? raw.trust : {};
    const world = raw.world && typeof raw.world === 'object' ? raw.world : {};
    const applied = Array.isArray(raw.applied) ? raw.applied.filter(x => typeof x === 'string' && x.length > 0 && x.length <= 96).slice(-MAX_EVENTS) : [];
    const uniqueApplied = [...new Set(applied)];
    return {
      v: 1,
      seed: (Number.isFinite(+raw.seed) ? (+raw.seed >>> 0) : (Number.isFinite(+seed) ? (+seed >>> 0) : 0)),
      chapter: 'wrong-signal',
      stage,
      heat: clamp(raw.heat, 0, 3),
      trust: {
        neighborhood: trustValue(trust.neighborhood),
        crew: trustValue(trust.crew),
        watch: trustValue(trust.watch)
      },
      outcome: stage === 'complete' ? outcome : null,
      world: {
        tramOpen: !!world.tramOpen,
        patrolAlert: !!world.patrolAlert
      },
      applied: uniqueApplied
    };
  }

  function reduce(raw, event) {
    const s = normalize(raw, raw && raw.seed);
    if (!event || typeof event !== 'object' || typeof event.type !== 'string') return s;
    const id = typeof event.id === 'string' && event.id.length <= 96 ? event.id : '';
    if (id && s.applied.includes(id)) return s;
    let changed = false;

    if (event.type === 'carEntered' && s.stage === 'take-car') {
      s.stage = 'find-ivo'; changed = true;
    } else if (event.type === 'packageSecured' && s.stage === 'find-ivo') {
      s.stage = 'escape'; s.heat = Math.min(3, s.heat + 1); s.world.patrolAlert = s.heat > 0; changed = true;
    } else if (event.type === 'delivered' && s.stage === 'escape') {
      s.stage = 'choose'; changed = true;
    } else if (event.type === 'choice' && s.stage === 'choose' && OUTCOMES.includes(event.choice)) {
      s.stage = 'complete'; s.outcome = event.choice;
      if (event.choice === 'neighborhood') {
        s.trust.neighborhood = trustValue(s.trust.neighborhood + 1);
        s.heat = Math.max(0, s.heat - 1);
        s.world.tramOpen = true;
      } else if (event.choice === 'city-watch') {
        s.trust.watch = trustValue(s.trust.watch + 1);
        s.heat = 0;
        s.world.tramOpen = true;
      } else {
        s.trust.crew = trustValue(s.trust.crew + 1);
        s.heat = Math.min(3, s.heat + 1);
      }
      s.world.patrolAlert = s.heat > 0;
      changed = true;
    } else if (event.type === 'heatRaised' && HEAT_REASONS.includes(event.reason) && s.heat < 3) {
      s.heat++; s.world.patrolAlert = true; changed = true;
    } else if (event.type === 'heatDecayed' && s.heat > 0) {
      s.heat--; s.world.patrolAlert = s.heat > 0; changed = true;
    }

    if (changed && id) {
      s.applied.push(id);
      if (s.applied.length > MAX_EVENTS) s.applied.splice(0, s.applied.length - MAX_EVENTS);
    }
    return s;
  }

  VR.AfterlineState = { create, normalize, reduce };
})(window.VR || (window.VR = {}));
