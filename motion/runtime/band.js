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
  root.ShuyuBand = {point, boundary};
})(globalThis);
