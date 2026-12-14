/* A ruled strip bent along a circular centreline. Geometry demo, not an elastic solver. */
(function (root) {
  function point(u, v, bend, twist) {
    // Angle across the ribbon stays tied to material coordinate u throughout closure.
    const a = (u - .5) * 2 * Math.PI * bend, b = Math.PI * u * twist;
    const lateral = .34 * v * Math.sin(b);
    const x = bend ? Math.sin(a) / bend : (u - .5) * 2 * Math.PI;
    const z = bend ? (1 - Math.cos(a)) / bend - bend : 0;
    return [x + lateral*Math.sin(a), .34*v*Math.cos(b), z - lateral*Math.cos(a)];
  }
  function boundary(distance, twisted) {
    const lap = Math.floor(distance);
    return point(distance - lap, twisted && lap%2 ? -1 : 1, 1, Number(twisted));
  }
  // Seconds from the first frame. An exact hold is important at the seam:
  // at one lap the two kinds of bands have different endpoints.
  const stops = Object.freeze({joined: 5.4, start: 6, first: 10, resume: 12, second: 16, end: 18});
  function comparison(t) {
    if (!Number.isFinite(t)) throw new TypeError('Expected finite time');
    const smooth = (a, b) => {
      const u = Math.min(1, Math.max(0, (t-a)/(b-a)));
      return u*u*(3-2*u);
    };
    const first = smooth(stops.start, stops.first);
    const second = smooth(stops.resume, stops.second);
    return {
      twist: smooth(.6, 2.35), bend: smooth(2.55, stops.joined),
      plain: first, other: second, twisted: first + second
    };
  }
  root.ShuyuBand = {point, boundary, stops, comparison};
})(globalThis);
