/* Pose and gait for engraved figures. Supply head, hand and coat artwork locally.
   Front view: neck at (0,0), raised hands and hips use a 220-unit shoulder span. */
(function(root) {
  'use strict';
  const poses = {
    // near elbow, wrist, rotation, far elbow, wrist, rotation, head tilt and bounce
    hips:    [-226,133,-147,231,1.55, 236,101,166,199,-2.05, -.11,0],
    point:   [-211,134,-143,196,1.55, 188,126,253,84,Math.PI/2, -.04,0],
    protest: [-209,125,-196,  4, .22, 209,104,183,  4,-.22,  .04,12],
    listen:  [-232, 62,-110,-64, .63, 230, 32, 88,-68,-.56,  .02, 9],
    insist:  [-122,203, -26,140, .11, 214,-56,245,-174,.23,  .03,-6],
    raise:   [-221,109,-152,218,1.89, 223,-47,288,-157,.59, -.12,-8],
    recover: [-215, 40,-115,112,1.96, 226, 37,210,139,-2.1,  .05,15]
  };
  function gestures(keys) {
    const rows=keys.map(([t,name])=>{
      if (!Object.hasOwn(poses,name)) throw new Error('Unknown gesture: '+name);
      return [t,...poses[name]];
    });
    const sample=root.ShuyuLineArt.track(rows);
    return t=>{
      const r=sample(t);
      return {near:{elbow:r.slice(0,2),wrist:r.slice(2,4),angle:r[4]},
              far:{elbow:r.slice(5,7),wrist:r.slice(7,9),angle:r[9]},tilt:r[10],bounce:r[11]};
    };
  }
  function arm(art, shoulder, {elbow,wrist,angle}, hand, pattern='triangles') {
    art.sleeve(shoulder,elbow,48,42,pattern);
    art.sleeve(elbow,wrist,43,35,pattern);
    art.layer(...wrist,1,angle,hand);
  }
  // Solve two equal-length segments in the figure's local coordinates.
  function gait(state) {
    const {x,scale}=state, leg=127, sole=19;
    if (!Number.isFinite(x) || !Number.isFinite(scale) || scale<=0 || state.feet?.length!==2 ||
        state.feet.some(f=>!Number.isFinite(f.x) || !Number.isFinite(f.y)))
      throw new TypeError('Expected two feet, a centre and positive scale');
    const feet=state.feet.map(f=>[(f.x-x)/scale,f.y/scale]);
    if (feet.some(([dx])=>Math.abs(dx)>210)) throw new Error('Step exceeds leg reach');
    const hip=Math.max(...feet.map(([dx,y])=>y-sole-Math.sqrt(4*leg*leg-dx*dx)))+2;
    const legs=feet.map(([dx,y])=>{
      const dy=y-sole-hip,d=Math.hypot(dx,dy);
      if (!(dy>0) || d>2*leg) throw new Error('Check ground scale and stride');
      const h=Math.sqrt(leg*leg-d*d/4)/d;
      return {knee:[dx/2+h*dy,dy/2-h*dx],ankle:[dx,dy]};
    });
    return {x,scale,hip,legs};
  }
  function trouser(art,{knee,ankle},back=false) {
    const color=back?'#bdbdbd':'#fafafa';
    const bone=(a,b,w,v)=>{
      const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);
      art.layer(...a,1,Math.atan2(dy,dx)-Math.PI/2,()=>{
        const p=new Path2D();
        p.arc(0,0,w,Math.PI,2*Math.PI);
        p.bezierCurveTo(w+3,d*.5,v-6,d*.71,v,d);
        p.lineTo(-v,d);p.lineTo(-v+3,d-10);p.lineTo(-v-2,d-14);
        p.lineTo(-w,0);
        art.path(p,'#050505',color,2);
        art.line(-w+5,6,-v+8,d*.46,'#aaa',1);
      });
    };
    bone([0,0],knee,39,30);bone(knee,ankle,30,27);
    art.oval(...knee,28.7,28.7,'#050505',null);
    art.layer(...knee,1,Math.atan2(knee[1],knee[0])-Math.PI/2,()=>{
      art.path('M-22 -12Q-6 -7 8 -7M-23 -2L-11 1',null,'#999',1.3);
    });
    art.layer(...ankle,1,0,()=>{
      art.path('M-23 -6 L15 -10 Q32 1 58 6 Q70 15 58 18 L-23 18 Z','#060606',color,2);
      art.path('M-20 12 Q30 18 60 11 M23 -4 L18 4 M29 -2 L24 6',null,color,1.3);
    });
  }
  root.ShuyuLineActor={gestures,arm,gait,trouser};
})(globalThis);
