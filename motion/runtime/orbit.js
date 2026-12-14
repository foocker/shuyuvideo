/* Screen coordinates: clockwise radians, stable object order, absolute seconds. */
(function (root) {
  'use strict';
  function orbit(ids, { radius, angle = 0, x = 0, y = 0, turns = [] }) {
    if (!ids.length || new Set(ids).size !== ids.length || ![x,y,radius,angle].every(Number.isFinite)
        || radius <= 0) throw new Error('Expected unique points and finite circle geometry');
    let end = -Infinity;
    for (const step of turns) {
      if (![step.start, step.end, step.by].every(Number.isFinite) ||
          step.start < end || step.end <= step.start) throw new Error('Invalid or overlapping turn');
      end = step.end;
    }
    return function at(t) {
      if (!Number.isFinite(t)) throw new Error('Expected finite time');
      let theta = angle;
      for (const step of turns) {
        const u = Math.min(1, Math.max(0, (t - step.start) / (step.end - step.start)));
        theta += step.by * u*u*u * (10 + u * (6*u - 15));
      }
      return ids.map((id, i) => {
        const a = theta + i * 2 * Math.PI / ids.length;
        return { id, angle: a, x: x + Math.cos(a)*radius, y: y + Math.sin(a)*radius };
      });
    };
  }
  // Keep the unwrapped angle for drawing a continuous trail. The orbit's
  // screen radius is in pixels; modulus is in mathematical units.
  function power({angle}, modulus, degree) {
    if (!Number.isFinite(angle) || !Number.isFinite(modulus) || modulus < 0 ||
        !Number.isSafeInteger(degree) || degree < 1) {
      throw new RangeError('Expected a finite angle, nonnegative modulus and positive integral degree');
    }
    const a = degree * angle, r = modulus ** degree;
    if (!Number.isFinite(a) || !Number.isFinite(r)) throw new RangeError('Power out of range');
    return {angle:a, modulus:r, re:r*Math.cos(a), im:-r*Math.sin(a)};
  }
  root.ShuyuOrbit = { orbit, power };
})(globalThis);
