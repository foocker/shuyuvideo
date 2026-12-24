/* Walking on a horizontal ground line. Distances are in the model, x in
   world pixels, scale in world pixels per unit of the character drawing. */
(function (root) {
  'use strict';
  function track({project, stride, count, lift = 42}) {
    if (!Number.isInteger(count) || count < 1 || !Number.isFinite(stride) || stride <= 0 ||
        !Number.isFinite(lift) || lift < 0 || typeof project !== 'function') {
      throw new TypeError('Expected a projection, positive stride and step count, nonnegative lift');
    }
    function place(step) {
      const {x, scale} = project(step * stride);
      if (!Number.isFinite(x) || !Number.isFinite(scale) || scale <= 0)
        throw new RangeError('Invalid ground projection');
      return {x, scale};
    }
    // Sample exact endpoints. Multiplying a finite stride by a local scale
    // would accumulate error, especially towards the edge of a disk.
    const marks = Array.from({length: count + 1}, (_, i) => Object.freeze(place(i)));
    function at(phase) {
      if (!Number.isFinite(phase)) throw new TypeError('Expected a finite step phase');
      const p = Math.max(0, Math.min(count + 1, phase));
      const i = Math.min(count, Math.floor(p)), u = p - i;
      const from = Math.max(0, i - 1), to = Math.min(count, i + 1);
      const s = u * u * (3 - 2 * u);
      // Ease the centre of mass into walking speed, then bring the trailing
      // foot alongside the leader in the final beat, without an extra step.
      const centre = i === 0 ? u*u/2 : i === count ? count - (1-u)**2/2 : p - .5;
      const body = place(centre);
      const support = i % 2;
      const feet = [];
      feet[support] = {x: marks[i].x, y: 0};
      feet[1-support] = {x: place(from + (to - from)*s).x,
                         y: -lift * body.scale * 16*u*u*(1-u)*(1-u)};
      return {...body, feet, support, landed: i};
    }
    return {marks: Object.freeze(marks), at};
  }
  root.ShuyuFootsteps = {track};
})(globalThis);
