/* Layered diagrams. Times are seconds on the same clock as the supplied anchors.
   The progress of each step may drive a model, a stroke, or both. No playback loop. */
(function (root) {
  'use strict';

  function sequence(steps, anchors = {}) {
    const time = key => {
      const t = typeof key === 'string' && Object.hasOwn(anchors, key) ? anchors[key] : key;
      if (!Number.isFinite(t)) throw new Error('Invalid time or missing anchor: ' + key);
      return t;
    };
    const interval = (range, id) => {
      if (!Array.isArray(range) || range.length !== 2) throw new Error('Expected a time pair: ' + id);
      const [a, b] = range.map(time);
      if (a >= b) throw new Error('Expected increasing times: ' + id);
      return [a, b];
    };
    const ids = new Map();
    for (const {id, draw, dim, rest = .22, after = []} of steps) {
      if (typeof id !== 'string' || !id.trim() || ids.has(id)) throw new Error('Invalid or duplicate step: ' + id);
      const [start, end] = interval(draw, id);
      const fade = dim === undefined ? null : interval(dim, id);
      if (fade && fade[0] < end) throw new Error('Dimming before completion: ' + id);
      if (!Number.isFinite(rest) || rest < 0 || rest > 1) throw new Error('Invalid resting opacity: ' + id);
      if (!Array.isArray(after)) throw new Error('Expected dependency list: ' + id);
      ids.set(id, {start, end, fade, rest, after});
    }
    // A mark that asserts a relation must wait for the construction it cites.
    for (const [id, step] of ids) {
      for (const ref of step.after) {
        if (!ids.has(ref)) throw new Error('Unknown step: ' + ref);
        if (ids.get(ref).end > step.start) throw new Error(id + ' starts before ' + ref + ' finishes');
      }
    }
    function progress(t, start, end) {
      const u = Math.min(1, Math.max(0, (t - start) / (end - start)));
      return u * u * (3 - 2 * u);
    }
    return function at(t) {
      if (!Number.isFinite(t)) throw new TypeError('Expected finite time');
      const state = Object.create(null);
      for (const [id, {start, end, fade, rest}] of ids) {
        state[id] = {
          progress: progress(t, start, end),
          opacity: t <= start ? 0 : fade ? 1 - (1 - rest) * progress(t, ...fade) : 1,
          drawing: t > start && t < end,
          complete: t >= end
        };
      }
      return state;
    };
  }

  // One continuous, unfilled stroke. Pen is an optional sibling circle in
  // the same local coordinates. Re-read length if the model changes the path.
  function stroke(path, state, pen) {
    const length = path.getTotalLength();
    // A valid construction can degenerate to a point. Suppress round caps
    // and the pen at that instant, then restore both on the next sample.
    if (length === 0) {
      path.style.opacity = '0';
      if (pen) pen.style.opacity = '0';
      return;
    }
    const units = path.hasAttribute('pathLength') ? Number(path.getAttribute('pathLength')) : length;
    if (!(length > 0 && units > 0 && Number.isFinite(length) && Number.isFinite(units))) {
      throw new Error('Expected a nonempty SVG stroke and positive path length');
    }
    path.style.strokeDasharray = units + ' ' + units;
    path.style.strokeDashoffset = String((1 - state.progress) * units);
    path.style.opacity = String(state.opacity);
    if (pen) {
      const tip = path.getPointAtLength(state.progress * length);
      pen.setAttribute('cx', tip.x);
      pen.setAttribute('cy', tip.y);
      pen.style.opacity = state.drawing ? '1' : '0';
    }
  }

  // Marks use the same unrounded 2D coordinates as the figure. The schedule
  // determines when to assert a relation. These checks only veto stale marks.
  const tolerance = 1e-9;
  const blank = 'M0 0';  // a move with zero arc length, safe for stroke()
  function segment(a, b) {
    for (const p of [a, b]) {
      if (!Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite)) {
        throw new TypeError('Expected finite [x, y] coordinates');
      }
    }
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const length = Math.hypot(dx, dy);
    if (!Number.isFinite(length)) throw new RangeError('Invalid segment length');
    return {x: dx / (length || 1), y: dy / (length || 1), length};
  }

  function markSize(size, length) {
    if (!Number.isFinite(size) || size <= 0) throw new RangeError('Expected positive mark size');
    return Math.min(size, .4 * length);
  }

  function rightAngle(a, vertex, b, size = 12) {
    const u = segment(vertex, a), v = segment(vertex, b);
    const s = markSize(size, Math.min(u.length, v.length));
    if (!s || Math.abs(u.x * v.x + u.y * v.y) > tolerance) return blank;
    const [x, y] = vertex;
    const at = (i, j) => [x + s * (i * u.x + j * v.x), y + s * (i * u.y + j * v.y)];
    return 'M' + at(1, 0) + 'L' + at(1, 1) + 'L' + at(0, 1);
  }

  function equalTicks(segments, size = 12) {
    if (!Array.isArray(segments) || segments.length < 2) throw new Error('Expected at least two segments');
    const edges = segments.map(([a, b]) => segment(a, b));
    const lengths = edges.map(e => e.length);
    const min = Math.min(...lengths), max = Math.max(...lengths);
    const s = markSize(size, min) / 2;
    if (!s || max - min > tolerance * max) {
      return edges.map(() => blank);
    }
    return edges.map(({x, y}, i) => {
      const [a, b] = segments[i];
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      return 'M' + [mx + s * y, my - s * x] + 'L' + [mx - s * y, my + s * x];
    });
  }

  root.ShuyuConstruction = { sequence, stroke, rightAngle, equalTicks };
})(globalThis);
