const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { gsap } = require('gsap');

// Exercise the published scripts copied into standalone film bundles.
const assets = process.argv[2];
for (const name of ['camera.js', 'transitions.js', 'travel.js', 'construction.js']) {
  vm.runInThisContext(readFileSync(path.join(assets, 'lib', name), 'utf8'));
}
const camera = globalThis.ShuyuCamera;
const transitions = globalThis.ShuyuTransitions;
const checks = globalThis.ShuyuMotionChecks;
assert.equal(typeof globalThis.ShuyuTravel.path, 'function');
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test('construction retimes marks and supporting lines with the narration', () => {
  const { sequence, stroke } = globalThis.ShuyuConstruction;
  const steps = [
    { id: 'mark', draw: ['meet', 'explain'], after: ['arc'] },
    { id: 'arc', draw: [0, 'meet'], dim: ['explain', 5], rest: .2 }
  ];
  const clock = {meet: 2, explain: 3};
  const at = sequence(steps, clock);
  const before = at(1);
  assert.equal(before.arc.progress, .5);
  assert.equal(before.mark.opacity, 0);
  assert.ok(at(2).arc.complete);
  assert.ok(at(2.5).mark.drawing);
  assert.equal(at(3).arc.opacity, 1);
  close(at(4).arc.opacity, .6);
  close(at(6).arc.opacity, .2);
  assert.deepEqual(at(1), before);
  const retimed = sequence(steps, {...clock, meet: 1});
  assert.ok(retimed(1).arc.complete && !at(1).arc.complete);
  const path = {style:{}, getTotalLength:()=>200, hasAttribute:()=>true,
    getAttribute:()=>'1', getPointAtLength:x=>({x,y:42})};
  const pen = {style:{}, setAttribute(k,v){ this[k]=v; }};
  for (const t of [1, 4, 0, 1]) {
    const state = at(t).arc;
    stroke(path, state, pen);
    close(pen.cx, state.progress * 200);
    close(Number(path.style.strokeDashoffset), 1 - state.progress);
    assert.equal(pen.style.opacity, t === 1 ? '1' : '0');
  }
  path.getTotalLength = () => 0;
  stroke(path, before.arc, pen);
  assert.equal(path.style.opacity, '0');
  assert.equal(pen.style.opacity, '0');
  path.getTotalLength = () => 140;
  stroke(path, before.arc, pen);
  assert.equal(path.style.opacity, '1');
  assert.equal(pen.style.opacity, '1');
  close(pen.cx, 70);
  assert.throws(()=>sequence(steps, {}), /anchor/);
  assert.throws(()=>sequence([...steps, steps[0]], clock), /duplicate/);
  assert.throws(()=>sequence([{id:'x', draw:[0, 1], after:['y']}]), /Unknown/);
  assert.throws(()=>sequence([{id:'x', draw:[2, 1]}]), /increasing/);
  assert.throws(()=>sequence([{id:'x', draw:[1, 3], dim:[2, 4]}]), /Dimming/);
  assert.throws(()=>sequence([steps[1], {id:'early', draw:[1, 2], after:['arc']}], clock), /before arc/);
  assert.throws(()=>at(NaN), TypeError);
});

test('construction marks track the figure and disappear when a relation fails', () => {
  const { rightAngle, equalTicks } = globalThis.ShuyuConstruction;
  const a = [40, 80], h = [120, 80], c = [120, 0];
  const mark = rightAngle(a, h, c, 10);
  assert.equal(mark, 'M110,80L110,70L120,70');
  assert.equal(rightAngle(a, h, [120.001, 0]), 'M0 0');
  assert.equal(rightAngle(h, h, c), 'M0 0');
  const rotated = rightAngle([30, 40], [0, 0], [-40, 30], 10).slice(1).split(/[L,]/).map(Number);
  assert.equal(rotated.length, 6);
  [6, 8, -2, 14, -8, 6].forEach((value, i) => close(rotated[i], value));
  assert.equal(rightAngle(a, h, c, 10), mark);
  const ticks = equalTicks([[a, h], [h, c]], 10);
  assert.deepEqual(ticks, ['M80,75L80,85', 'M115,40L125,40']);
  assert.deepEqual(equalTicks([[a, h], [h, [120, .001]]]), ['M0 0', 'M0 0']);
  assert.deepEqual(equalTicks([[a, a], [c, c]]), ['M0 0', 'M0 0']);
  assert.deepEqual(equalTicks([[a, h], [h, c]], 10), ticks);
  assert.throws(()=>equalTicks([[a, h]]), /two segments/);
  assert.throws(()=>rightAngle([NaN, 0], h, c), /coordinates/);
  assert.throws(()=>rightAngle(a, h, c, -1), /positive/);
});

test('camera reaches its framing target and returns home regardless of seek order', () => {
  const box = [600, 250, 400, 300];
  const at = camera.track(camera.HOME, [
    { at: 2, dur: 1, box, pad: 0.15 },
    { at: 5, dur: 1, to: camera.HOME }
  ]);
  assert.deepEqual(at(0), camera.HOME);
  assert.deepEqual(at(3), camera.frame(box, 0.15));
  assert.deepEqual(at(6), camera.HOME);
  const samples = [0, 2, 2.5, 3, 4, 5, 5.5, 6].map(t => [t, at(t)]);
  for (const [t, expected] of samples.reverse()) assert.deepEqual(at(t), expected);
  const cam = at(2.5);
  const [sx, sy] = camera.toScreen(cam, 720, 310);
  const [x, y] = camera.toWorld(cam, sx, sy);
  close(x, 720);
  close(y, 310);
});

test('the prepared transition bundle preserves the old check API and its thresholds', () => {
  const a = { x: 960, y: 540, size: 300 };
  assert.deepEqual(transitions.check(a, a), { offsetPx: 0, sizeChange: 0, ok: true });
  for (const b of [a, { ...a, x: 961.9 }, { ...a, x: 962 }, { ...a, size: 297 }]) {
    assert.deepEqual(transitions.check(a, b), checks.continuity(a, b));
  }
  assert.equal(checks.continuity(a, { ...a, x: 961.9 }).ok, true);
  assert.equal(checks.continuity(a, { ...a, x: 962 }).ok, false);
  assert.equal(checks.continuity(a, { ...a, size: 297 }).ok, false);
});

test('the continuity checker also runs independently of GSAP and transitions', () => {
  const context = vm.createContext({});
  vm.runInContext(readFileSync(path.join(__dirname, '../motion/checks/continuity.js'), 'utf8'), context);
  assert.equal(context.ShuyuMotionChecks.continuity(
    { x: 0, y: 0, size: 10 }, { x: 0, y: 0, size: 10 }).ok, true);
});

test('all transitions preserve their endpoints and values after reverse seeking', () => {
  const cases = [
    { add: (tl, el) => transitions.crossIn(tl, el, 1), start: 0, end: 1 },
    { add: (tl, el) => transitions.fadeOut(tl, el, 1, 1), start: 1, end: 0 },
    { add: (tl, el) => transitions.pushArrive(tl, el, 1), start: 0, end: 1, scale: true }
  ];
  for (const item of cases) {
    const el = { opacity: 1, scale: 1 };
    const tl = gsap.timeline({ paused: true });
    item.add(tl, el);
    const samples = [0, 0.25, 0.5, 0.75, 1].map(t => {
      tl.seek(t);
      return { t, opacity: el.opacity, scale: el.scale };
    });
    close(samples[0].opacity, item.start);
    close(samples[4].opacity, item.end);
    if (item.scale) {
      close(samples[0].scale, 1.04);
      close(samples[4].scale, 1);
    }
    for (const sample of samples.reverse()) {
      tl.seek(sample.t);
      close(el.opacity, sample.opacity);
      close(el.scale, sample.scale);
    }
    tl.kill();
  }
  gsap.ticker.sleep();
});
