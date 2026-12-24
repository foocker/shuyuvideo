/* Original side-view surveyor. Foot targets are relative to ground y = 0.
   Pose geometry is public so the same contacts can drive props and tests. */
(function (root) {
  'use strict';
  const ink = '#143745', coat = '#087f80', light = '#28a597', skin = '#f5ae70';
  const scarf = '#de4a28', gold = '#ffbc39', cream = '#fff4d4';
  const leg = 110, sole = 26;

  function pose({x, scale, feet}, {point = 0, gaze = 0, blink = 0} = {}) {
    const boots = feet.map(f => ({x: (f.x-x)/scale, y: f.y/scale}));
    // Keep both legs within reach. The stance leg straightens at mid-step.
    const hip = Math.max(...boots.map(b => {
      if (Math.abs(b.x) >= 2*leg) throw new RangeError('Stride too long for surveyor');
      return b.y - sole - Math.sqrt((2*leg)**2 - b.x*b.x);
    })) + 1;
    if (hip > -145) throw new RangeError('Shorten stride or enlarge surveyor');
    const legs = boots.map(b => {
      const dx = b.x, dy = b.y - sole - hip;
      const d = Math.hypot(dx, dy);
      const bend = Math.sqrt(Math.max(0, leg*leg - d*d/4)) / d;
      return {knee: {x: dx/2 + dy*bend, y: dy/2 - dx*bend}, ankle: {x: dx, y: dy}};
    });
    const swing = (boots[0].x - boots[1].x) / 210;
    const shoulder = {x: -9, y: -134};
    const angle = .19 + .055*swing;
    const along = d => ({x: shoulder.x + d*Math.cos(angle), y: shoulder.y + d*Math.sin(angle)});
    const ruler = {start: along(-177), end: along(190), grip: along(113), shoulder, angle};
    return {x, scale, hip, legs, swing, ruler, point, gaze, blink};
  }

  function draw(c, p) {
    const {ruler, swing, point, gaze, blink} = p;
    c.save();
    c.translate(p.x, 0);
    c.scale(p.scale, p.scale);
    c.translate(0, p.hip);
    c.lineJoin = c.lineCap = 'round';
    function shape(d, color, stroke = ink, width = 5) {
      const path = new Path2D(d);
      if (color) { c.fillStyle = color; c.fill(path); }
      if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(path); }
    }
    function dot(x, y, r, color) {
      c.fillStyle = color;
      c.beginPath(); c.arc(x, y, r, 0, 2*Math.PI); c.fill();
    }
    function limb(x, y, a, b, w, color) {
      c.beginPath(); c.moveTo(x, y); c.lineTo(a, b);
      c.lineWidth = w; c.strokeStyle = color; c.stroke();
    }
    function legAndBoot({knee: k, ankle: a}, color) {
      limb(0, 0, k.x, k.y, 53, ink);
      limb(k.x, k.y, a.x, a.y, 43, ink);
      limb(0, 0, k.x, k.y, 43, color);
      limb(k.x, k.y, a.x, a.y, 33, color);
      c.save(); c.translate(a.x, a.y);
      shape('M-21 -17 H19 L26 -1 Q59 1 56 23 H-23 Z', '#833c30', ink, 6);
      limb(-18, 15, 50, 15, 5, '#ee9551');
      limb(17, -10, 28, -10, 5, cream);
      c.restore();
    }
    legAndBoot(p.legs[0], '#204558');
    legAndBoot(p.legs[1], '#346681');

    // The free arm swings opposite its leg. It can also point ahead.
    c.save(); c.translate(32, -116);
    c.rotate((.38*swing - .17)*(1-point) - .97*point);
    limb(0, 0, 0, 85, 48, ink);
    limb(0, 0, 0, 85, 38, '#0d646e');
    c.translate(0, 84); c.rotate(-.4 + .15*point);
    limb(0, 0, 0, 61, 37, ink); limb(0, 0, 0, 61, 28, '#0d646e');
    dot(0, 77, 22, ink); dot(0, 77, 17, skin);
    limb(10, 79, 10, 90+32*point, 18, ink);
    limb(10, 79, 10, 90+32*point, 10, skin);
    c.restore();

    // Coat panels and a line of stitched triangles stay on the moving body.
    shape('M-29 -151 Q26 -173 48 -128 L69 14 Q21 37 -80 17 L-56 -67 Q-60 -125 -29 -151Z', coat);
    shape('M19 -138 Q43 -127 43 -91 L57 9 L21 18 Z', light, null);
    shape('M-68 -10 Q-8 5 61 -8 M13 -132 L21 17', null, ink, 4);
    for (let j = 0; j < 5; j++) {
      const x = -62 + 24*j;
      shape(`M${x} -15 l10 -16 10 16 Z`, '#94d6b7', null);
    }
    dot(34,-59,5,gold); dot(38,-33,5,gold);
    // Hair, profile, spectacles and a soft beret.
    shape('M-27 -168 L-18 -198 H25 L28 -148Z', skin);
    dot(-52,-204,38,ink);
    shape('M-31 -227 Q-21 -288 42 -258 Q66 -244 62 -211 L78 -193 L62 -189 Q65 -148 27 -160 L-13 -176Z', skin);
    shape('M-30 -182 Q-80 -256 1 -281 L48 -259 L42 -235 L18 -245 Q12 -213 -9 -210 L-14 -181 Z', ink);
    dot(-7,-203,15,skin); dot(-7,-199,5,'#bb603d');
    dot(-8,-187,5,gold);
    shape('M-57 -240 Q-78 -272 -35 -291 Q17 -320 63 -270 L70 -255 Q10 -273 -57 -240Z', scarf);
    shape('M-53 -248 Q-7 -279 88 -259 Q80 -245 42 -247 Q-13 -249 -48 -232Z', '#ef7b28');
    dot(4,-302,8,ink);
    limb(6,-217,28,-214,5,ink);
    dot(48,-214,25,ink); dot(48,-214,20,cream);
    c.save(); c.translate(52 + 5*gaze,-213 + 4*gaze);
    c.scale(1,Math.max(.085,1-blink)); dot(0,0,9,ink); dot(3,-3,2.7,cream); c.restore();
    limb(32,-240-4*gaze,52,-244-3*gaze,6,ink);
    shape('M42 -177 Q51 -174 57 -179', null, ink, 4);
    shape('M-35 -169 Q-66 -166 -115 -126 L-96 -122 L-106 -105 Q-59 -122 -15 -149Z', scarf);
    shape('M-26 -173 Q-2 -156 39 -161 L47 -136 Q17 -126 -37 -149 Z', scarf);

    // Graduations share the shoulder-to-grip axis. Paint the near sleeve
    // and the closed hand last so the ruler is visibly held.
    c.save(); c.translate(ruler.shoulder.x, ruler.shoulder.y); c.rotate(ruler.angle);
    shape('M-177 -12 H190 V12 H-177Z', gold, ink, 5);
    for (let i = -16; i <= 18; i++) limb(10*i,-9,10*i,i%5 ? -4 : 4,2.5,ink);
    c.restore();
    const g = ruler.grip;
    limb(-25,-110,4,-40,56,ink); limb(4,-40,g.x-11,g.y+9,47,ink);
    limb(-25,-110,4,-40,46,light); limb(4,-40,g.x-11,g.y+9,37,light);
    limb(58,-94,80,-64,8,cream);
    dot(g.x,g.y,24,ink); dot(g.x,g.y,19,skin);
    for (const dx of [-7,2,11]) limb(g.x+dx,g.y-10,g.x+dx-3,g.y,3,'#b85b37');
    c.restore();
  }
  root.ShuyuSurveyor = {pose, draw};
})(globalThis);
