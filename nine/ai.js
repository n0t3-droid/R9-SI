(function (root) {
  'use strict';
  if (root.NineAI) return;
  let value = 1, previous = null;
  root.NineAI = Object.freeze({
    get value() { return value; },
    apply(next) {
      if (!Number.isFinite(next) || next < 0.75 || next > 1.5) return false;
      if (next !== value) {
        previous = value;
        value = next;
      }
      return true;
    },
    rollback() {
      if (previous === null) return false;
      value = previous;
      previous = null;
      return true;
    }
  });
})(globalThis);
