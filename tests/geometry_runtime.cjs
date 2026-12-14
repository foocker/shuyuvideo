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
