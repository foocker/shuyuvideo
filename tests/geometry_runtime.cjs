const assert=require('node:assert/strict');
require('../motion/runtime/band.js');
require('../motion/runtime/orbit.js');
const {point,boundary}=ShuyuBand;
const close=(a,b)=>assert.ok(Math.hypot(...a.map((x,i)=>x-b[i]))<1e-8);
for(const v of [-1,-.35,0,.71,1]){
  close(point(0,v,1,0),point(1,v,1,0));
  close(point(0,v,1,1),point(1,-v,1,1));
}
close(boundary(0,false),boundary(1,false));
close(boundary(0,true),boundary(2,true));
assert.notDeepEqual(boundary(0,true),boundary(1,true));
close(boundary(1-1e-10,true),boundary(1,true));
const at=ShuyuOrbit.orbit(['A','B','C','D'],{radius:1,turns:[{start:1,end:3,by:Math.PI/2}]});
const before=at(2);
for(const t of [3,1.2,2.7,1,0,5,2]){
  const rows=at(t);
  assert.equal(rows[0].id,'A');
  for(const {x,y} of rows) assert.ok(Math.abs(x*x+y*y-1)<1e-10);
  assert.ok(Math.abs(Math.hypot(rows[0].x-rows[1].x,rows[0].y-rows[1].y)-Math.SQRT2)<1e-10);
}
assert.deepEqual(at(2),before);
close([at(3)[0].x,at(3)[0].y],[0,1]);
assert.throws(()=>ShuyuOrbit.orbit(['A','A'],{radius:1}));

// During the pause the left marker is back at the start, the right marker
// has reached the other end of the seam. Only the latter needs two laps.
const {comparison,stops}=ShuyuBand;
const start=comparison(stops.start);
const first=comparison(stops.first);
const done=comparison(stops.end);
assert.equal(stops.resume-stops.first,2);
assert.deepEqual(start,{twist:1,bend:1,plain:0,other:0,twisted:0});
assert.deepEqual(first,{twist:1,bend:1,plain:1,other:0,twisted:1});
assert.deepEqual(done,{twist:1,bend:1,plain:1,other:1,twisted:2});
assert.deepEqual(comparison(stops.second),done);
assert.deepEqual(comparison(stops.resume),first);
assert.deepEqual(comparison(stops.first+1),first);
assert.deepEqual(comparison(14),{twist:1,bend:1,plain:1,other:.5,twisted:1.5});
assert.deepEqual(comparison(8),{twist:1,bend:1,plain:.5,other:0,twisted:.5});
assert.deepEqual(comparison(0),{twist:0,bend:0,plain:0,other:0,twisted:0});
assert.throws(()=>comparison(NaN));
close(boundary(first.twisted,true),point(0,-1,1,1));
close(boundary(done.twisted,true),boundary(0,true));

// Screen y grows downwards. All four vertices have the same fourth power
// throughout the turn, but this common value equals 2 only at the ends.
const {power}=ShuyuOrbit;
const alpha=2**.25;
for (const [t,expected] of [[3,2],[2,-2],[1,2]]) {
  for (const vertex of at(t)) {
    const z=power(vertex,alpha,4);
    close([z.re,z.im,z.modulus],[expected,0,2]);
  }
}
const forward=[];
for (let i=0;i<=60;i++) {
  const t=1+i/30;
  const mapped=at(t).map(v=>power(v,alpha,4));
  const {re,im}=mapped[0];
  forward.push(mapped);
  if (i>0&&i<60) assert.ok(Math.hypot(re-2,im)>1e-8);
  for (const z of mapped) close([z.re,z.im],[re,im]);
}
for (let i=60;i>=0;i--) assert.deepEqual(
  at(1+i/30).map(v=>power(v,alpha,4)),forward[i]);
assert.equal(power(at(3)[0],alpha,4).angle,2*Math.PI);
assert.ok(power(at(1.5)[0],alpha,4).im<0);
for(const args of [[{},1,4],[{angle:0},-1,4],[{angle:0},1,.5],[{angle:0},1,0],[{angle:0},1e100,4]]) {
  assert.throws(()=>power(...args),RangeError);
}
