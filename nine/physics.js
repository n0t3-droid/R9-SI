(() => {
  'use strict';
  if (window.NinePhysics) return;
  let value = 1, previous = 1, pending = null;
  let undoPending = false;
  function apply(next, undo = false) {
    if (!Number.isFinite(next) || next < 0.8 || next > 1.2) return 'rejected';
    if (next !== value && typeof VR !== 'undefined' && VR.Autos?.driverOwner) {
      pending = next;
      undoPending = undo;
      return 'deferred';
    }
    pending = null;
    if (next !== value) {
      previous = undo ? next : value;
      value = next;
    }
    return 'applied';
  }
  window.NinePhysics = Object.freeze({
    apply,
    flush() { if (pending !== null) return apply(pending, undoPending); },
    rollback() {
      if (pending !== null && !undoPending) return apply(value);
      return apply(previous, true);
    },
    get value() { return value; },
    get pending() { return pending; }
  });
})();

