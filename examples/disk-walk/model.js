// The film and offline checks sample the same clock, projection and pose.
globalThis.diskWalk = (() => {
  'use strict';
  const cx = 310, cy = 748, radius = 1420;
  const camera = ShuyuCamera.track({x: cx, y: cy, z: .33},
    [{at: .55, dur: 1.55, to: ShuyuCamera.HOME}]);
  const walk = ShuyuFootsteps.track({
    count: 16, stride: Math.log(3)/4,
    project(distance) {
      const r = Math.tanh(distance/2);
      return {x: radius*r, scale: 1 - r*r};
    }
  });
  const stations = walk.marks.filter((_, i) => i%4 === 0).map(({x, scale}, i) => ({
    x, scale, label: ['0', '1/2', '4/5', '13/14', '40/41'][i],
    labelX: x + [0,0,-50,-44,-102][i], labelY: i===4 ? 206 : 112
  }));
  const ramp = (t,a,b) => ShuyuCamera.eases.smooth(Math.max(0, Math.min(1,(t-a)/(b-a))));
  function at(t) {
    const steps = Math.max(0, (t-3.5)*2);
    const walker = walk.at(steps);
    const pose = ShuyuSurveyor.pose(walker, {
      gaze: ramp(t,2.15,2.4),
      blink: 1 - Math.min(1, Math.abs(t-2.22)/.09),
      point: ramp(t,2.4,2.84)-ramp(t,3.04,3.47)
    });
    return {cam: camera(t), steps, walker, pose};
  }
  return {cx, cy, radius, walk, stations, ramp, at, legendY: -590};
})();
