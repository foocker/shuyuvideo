const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { gsap } = require('gsap');

// Exercise the published scripts copied into standalone film bundles.
const assets = process.argv[2];
vm.runInThisContext(readFileSync(path.join(assets,'vendor/kontra.min.js'),'utf8'));
globalThis.MotionPathPlugin = require(path.resolve(assets,'vendor/MotionPathPlugin.min.js')).MotionPathPlugin;
for (const name of ['camera.js', 'transitions.js', 'travel.js', 'construction.js', 'footsteps.js', 'surveyor.js',
                    'line-art.js', 'line-actor.js', 'illustrator.js', 'sprite-rig.js', 'pen-actor.js', 'pen-skin.js',
                    'math-model.js','actor-motion.js','dance.js','landmarks.js','math-skin.js','math-feet.js','math-actor.js']) {
  vm.runInThisContext(readFileSync(path.join(assets, 'lib', name), 'utf8'));
}
const camera = globalThis.ShuyuCamera;
const transitions = globalThis.ShuyuTransitions;
const checks = globalThis.ShuyuMotionChecks;
assert.equal(typeof globalThis.ShuyuTravel.path, 'function');
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

vm.runInThisContext(readFileSync(path.join(__dirname,'../examples/math-actors/stage.js'),'utf8'));
const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

test('math actor accepts a shared family-specific rig factory',()=>{
  const ctx={},skin={},rig={render(){}},m=ShuyuMathModel.model({preset:'atlas'});
  let received;
  const actor=ShuyuMathActor.create(ctx,{design:{preset:'atlas'},skin,rigFactory:(c,s,model)=>{
    received={c,s,model};return rig;
  }});
  assert.equal(actor.rig,rig);
  assert.equal(received.c,ctx);
  assert.equal(received.s,skin);
  assert.equal(received.model.spec.preset,m.spec.preset);
  assert.throws(()=>ShuyuMathActor.create(ctx,{skin:{},rigFactory:true}),/rig factory/);
});

function captureFrame(t,sideAngle,join=0){
  return {t,hip:[.1,-1.8],lean:.08,tilt:-.14,gaze:[.3,.4],join,
    sides:[-1,1].map(s=>({upper:[.6*s,.8],lower:[.25*s,-.84],palm:s*sideAngle,
      knee:[s*.46,-.95],ankle:[s*.29,0]}))};
}
test('kneeling flips the heel and sole without reversing the toes or shifting a planted foot',()=>{
  for(const preset of Object.keys(ShuyuMathModel.presets)){
    const model=ShuyuMathModel.model({preset});
    const row=captureFrame(0,0);
    row.sides[0].knee=[-.32,0];
    row.sides[0].ankle=[-1.28,0];
    for(const footwear of ['bare','shoes']){
      const pair=[false,true].map(mirror=>{
        const base=ShuyuLandmarks.compile(model,[row],{mirror});
        const pose=[{yaw:-84,pitch:5,kneel:true},{yaw:66,pitch:0}];
        const f=ShuyuMathFeet.fit(model,base.at(0),pose,{mirror,footwear,near:1});
        const k=mirror?1:0,foot=f.feet[k],plant=f.feet[1-k];
        assert.equal(f.near,1-k);
        assert.ok(foot.calcaneus[1]<0 && foot.instep[1]>0);
        assert.ok(plant.calcaneus[1]>0);
        assert.ok((mirror?-1:1)*(foot.toe[0]-foot.heel[0]) < -25);
        if(footwear==='shoes')assert.ok(foot.sole[1]<0 && plant.sole[1]>0);
        for(const a of f.feet)close(a.ankle[1]+Math.max(...a.outline.map(p=>p[1]))+a.edge,0);
        return [foot.ankle,foot.calcaneus,foot.instep,...foot.toes.map(t=>t.center)];
      });
      pair[0].forEach(([x,y],i)=>{close(x,-pair[1][i][0]);close(y,pair[1][i][1])});
    }
  }
});

test('a horizontal leg can roll the instep through a half turn independently of lift',()=>{
  const model=ShuyuMathModel.model({preset:'orbit'}),row=captureFrame(0,0);
  row.sides[0].ankle=[-1.4,-.95];
  const base=ShuyuLandmarks.compile(model,[row]);
  const at=turn=>ShuyuMathFeet.fit(model,base.at(0),[
    {yaw:-82,pitch:5,turn},{yaw:-18,pitch:0}
  ],{footwear:'shoes'}).feet[0];
  const up=at(1),down=at(0);
  assert.ok(up.sole[1]<0 && down.sole[1]>0);
  assert.ok(up.toe[0]<-25 && down.toe[0]<-25);
  assert.ok(up.toes[0].center[1]<up.toes[4].center[1]);
  assert.ok(down.toes[0].center[1]>down.toes[4].center[1]);
  assert.deepEqual(up.ankle,down.ankle);
  assert.throws(()=>at(2),TypeError);
});

test('tracked hands unwrap across pi, mirror by side, and follow the selected body',()=>{
  for(const preset of Object.keys(ShuyuMathModel.presets)){
    const m=ShuyuMathModel.model({preset});
    const rows=[captureFrame(15,3.06),captureFrame(16,-3.06),captureFrame(17,-3.04,1)];
    const direct=ShuyuLandmarks.compile(m,rows),flip=ShuyuLandmarks.compile(m,rows,{mirror:true});
    const first=direct.at(15.5);
    assert.ok(first.arms[0].tip[1]<first.arms[0].end[1]-.98*m.finger);
    for(let i=0;i<=120;i++){
      const a=direct.at(15+i/60),b=flip.at(15+i/60);
      for(let k=0;k<2;k++){
        const arm=a.arms[k],ref=b.arms[1-k];
        for(const key of ['origin','joint','end','tip']){
          close(arm[key][0],-ref[key][0]);close(arm[key][1],ref[key][1]);
        }
        assert.ok(a.feet[k].support);
        close(gap(first.feet[k].ankle,a.feet[k].ankle),0);
        assert.ok(gap(arm.origin,arm.joint)<=m.upper+1e-6);
        assert.ok(gap(arm.joint,arm.end)<=m.lower+1e-6);
      }
    }
    assert.deepEqual(first,direct.at(15.5));
    assert.deepEqual(direct.at(1),direct.at(15));
    const joined=direct.at(17);
    assert.ok(gap(...joined.arms.map(a=>a.tip))<5*m.hand);
    assert.deepEqual(joined,direct.at(40));
  }
});
test('tracking accepts elbow and wrist arcs independently and rejects malformed landmarks',()=>{
  const m=ShuyuMathModel.model({preset:'grid'});
  const a=captureFrame(0,1),b=captureFrame(1,1);
  b.sides[0].upper[0]+=.22;
  b.sides[0].lower[0]-=.22*m.upper/m.lower;
  const track=ShuyuLandmarks.compile(m,[a,b]);
  const x=track.at(0).arms[0],y=track.at(1).arms[0];
  close(gap(x.joint,y.joint),.22*m.upper);close(gap(x.end,y.end),0);
  assert.throws(()=>ShuyuLandmarks.compile(m,[b,a]),TypeError);
  assert.throws(()=>ShuyuLandmarks.compile(m,[{...a,join:1.1}]),TypeError);
  assert.throws(()=>ShuyuLandmarks.compile(m,[{...a,sides:[a.sides[0]]}]),TypeError);
  a.sides[1].ankle=[0,.2];
  assert.throws(()=>ShuyuLandmarks.compile(m,[a]),TypeError);
});

test('ensemble phrases differ in arm, leg and centre-of-mass trajectories',()=>{
  const m=ShuyuMathModel.model({preset:'nova'});
  const ids=['stamp','offering','wings','sun','weave','crane','harvest','vault','listen','pulse','flame','rain'];
  const strokes=ids.map(id=>{
    const {at}=ShuyuDance.compile(m,[id]);
    return Array.from({length:32},(_,i)=>{
      const {arms,feet,hip}=at((i+.5)/8);
      return [hip,...arms.map(a=>a.end),...feet.map(f=>f.ankle)].flat();
    }).flat();
  });
  for(let i=0;i<ids.length;i++)for(let j=0;j<i;j++){
    const rms=Math.sqrt(strokes[i].reduce((s,x,k)=>s+(x-strokes[j][k])**2,0)/strokes[i].length);
    assert.ok(rms>.22*m.upper,ids[i]+' vs '+ids[j]);
  }
});

test('moving around a projected circle leaves each supporting foot at its landing mark',()=>{
  const m=ShuyuMathModel.model({preset:'nova'}),dt=60/154;
  for(const first of [0,1]){
    const path=ShuyuDance.procession(m,{steps:16,secondsPerStep:dt,first,project:i=>({
      x:960+705*Math.cos(i*.076),ground:670+201*Math.sin(i*.076),scale:.5+.08*Math.sin(i*.076)
    })});
    const dance=ShuyuDance.compile(m,['flame','sun'],{bpm:154,footwork:path.footwork});
    let last=[];
    for(let j=16*30;j>=0;j--){
      const t=j*dt/30,p=path.at(t),f=dance.at(t);
      last=f.feet.map(({support,ankle},k)=>{
        close(gap(ankle,f.legs[k].end),0);
        if(!support)return null;
        const mark=[p.x+p.scale*ankle[0],p.ground+p.scale*(ankle[1]+m.sole)];
        if(last[k])close(gap(mark,last[k]),0);
        return mark;
      });
    }
  }
});

test('dance steps keep ground contacts, mirrored landings and leg lengths on each model',()=>{
  const {moves,compile}=ShuyuDance;
  for(const preset of Object.keys(ShuyuMathModel.presets)){
    const m=ShuyuMathModel.model({preset});
    const take=compile(m,moves),other=compile(m,moves,{mirror:true,bpm:90});
    close(take.duration,4*moves.length);
    let air=0,last;
    for(let i=0;i<=take.duration*60;i++){
      const t=i/60,p=take.at(t),r=other.stance(t*120/90);
      if(p.feet.every(f=>!f.support))air++;
      p.feet.forEach(({ankle,support},k)=>{
        const leg=p.legs[k];
        close(gap(leg.origin,leg.joint),m.thigh);
        close(gap(leg.joint,leg.end),m.shin);
        close(gap(leg.end,ankle),0);
        close(ankle[0],-r.feet[1-k].ankle[0]);close(ankle[1],r.feet[1-k].ankle[1]);
        assert.ok(ankle[1]<=-m.sole);
        if(support){
          close(ankle[1],-m.sole);
          if(last?.feet[k].support)close(gap(ankle,last.feet[k].ankle),0);
        }
        if(i%240===0)close(ankle[0],(2*k-1)*(m.hip+15));
        if(last)assert.ok(gap(ankle,last.feet[k].ankle)<m.thigh*.19);
      });
      for(const arm of p.arms){
        assert.ok(gap(arm.origin,arm.joint)<=m.upper+1e-6);
        assert.ok(gap(arm.joint,arm.end)<=m.lower+1e-6);
      }
      last=p;
    }
    assert.ok(air>180);
    assert.deepEqual(take.at(.837),compile(m,moves).at(.837));
  }
  assert.throws(()=>compile({},['unknown']));
  assert.throws(()=>compile({},['bow'],{bpm:0}));
});
test('all math characters share one score, planted feet, waist contacts and moving fingertip',()=>{
  const {model,driver}=ShuyuMathActor;
  const {cues,walk,target}=MathStage;
  for(const preset of Object.keys(ShuyuMathModel.presets)){
    const m=model({preset}),act=driver(m,cues,{walk});
    const at=t=>act(t,{target:target(m,t)});
    const saved=at(4.15);
    let next,contacts=0;
    for(let i=719;i>=0;i--){
      const t=i/60,s=at(t);
      for(const [k,leg] of s.legs.entries()){
        close(gap(leg.origin,leg.joint),m.thigh);
        close(gap(leg.joint,leg.end),m.shin);
        close(gap(leg.end,s.feet[k].ankle),0);
        const foot=s.feet[k];
        if(foot.support){
          close(foot.ankle[1],-m.sole);
          if(next?.feet[k].support)close(gap(foot.ankle,next.feet[k].ankle),0);
        }
        for(const x of [-46,46])assert.ok(foot.ankle[1]+m.sole*Math.cos(foot.roll)+x*Math.sin(foot.roll)<1e-5);
        const side=k?1:-1;
        if(t>walk.end)close(leg.end[0],side*(m.hip+15));
        const a=s.arms[k];
        assert.ok(gap(a.origin,a.joint)<=m.upper+1e-6&&gap(a.joint,a.end)<=m.lower+1e-6);
        if(t>=3.5&&t<=4.9)assert.ok(side*(a.joint[0]-a.end[0])>0);
        if(t>=4.68&&t<=5.1){
          const angle=s.pose.body.angle;
          const x=a.end[0]-s.neck[0],y=a.end[1]-s.neck[1];
          close(side*(x*Math.cos(angle)+y*Math.sin(angle)),m.waist+23*m.hand);
          close(-x*Math.sin(angle)+y*Math.cos(angle),m.beltY);
        }
        if(t>=5.7&&t<6.2){
          const turn=s.pose.body.angle+s.pose.head.angle;
          close(side*((a.end[0]-s.neck[0])*Math.cos(turn)+(a.end[1]-s.neck[1])*Math.sin(turn)),m.templeX+24*m.hand);
        }
        if(k===1&&t>=9.12&&t<=10.3){
          assert.ok(a.contact);
          close(gap(a.tip,target(m,t)),0);
          contacts++;
        }
      }
      next=s;
    }
    assert.equal(contacts,71);
    assert.deepEqual(at(4.15),saved);
  }
});

test('ordered pose pairs stay continuous through bends on six body types',()=>{
  const {poses,driver}=ShuyuActorMotion;
  for(const preset of Object.keys(ShuyuMathModel.presets)){
    const m=ShuyuMathModel.model({preset});
    for(const from of poses)for(const to of poses){
      const act=driver(m,[{at:0,pose:from},{at:1,pose:to,over:1}]);
      let last=act(0);
      for(let i=1;i<=60;i++){
        const s=act(i/60);
        for(const [k,a] of s.arms.entries()){
          const prev=last.arms[k],where=[preset,from,to,k,i].join(' ');
          assert.ok(gap(a.origin,a.joint)>.40*m.upper&&gap(a.end,a.joint)>.40*m.lower,where);
          assert.ok(gap(prev.joint,a.joint)<.09*m.upper,where);
          assert.ok(gap(prev.end,a.end)<.18*m.upper,where);
          assert.ok(gap(prev.tip,a.tip)<.21*m.upper,where);
        }
        last=s;
      }
    }
  }
});

test('new proportions, retimed clips, custom arm, transformed targets and unreachable points',()=>{
  const {clip,driver,slots}=ShuyuActorMotion;
  const {model,create}=ShuyuMathActor;
  assert.throws(()=>model({arm:0}),RangeError);
  assert.throws(()=>model({cloth:'typo'}),TypeError);
  assert.throws(()=>clip('explain',{speed:0}),RangeError);
  assert.throws(()=>driver(model(),[{at:0,pose:'rest'},{at:.2,pose:'hips',over:.3}]),RangeError);
  const m=model({head:1.02,leg:122,arm:113,torso:171,waist:53,shoulders:63});
  const rest={at:0,pose:'rest'};
  const cues=[rest,...clip('explain',{speed:2,mirror:true})];
  assert.equal(cues[2].left,'point');
  close(cues[2].at,.89);
  const empty={globalAlpha:1,save(){},restore(){},translate(){},rotate(){},scale(){},drawImage(){}};
  const tex=ShuyuSpriteRig.sheet({width:290,height:10},{frameWidth:10});
  const skin=Object.fromEntries(slots.map(s=>[s.texture||s.id,tex]));
  const actor=create(empty,{cues,skin,design:m.spec});
  const target=[629,213],pos={target,x:321,ground:783,scale:1.35,facing:-1};
  const state=actor.render(1.2,pos);
  assert.ok(state.arms[0].contact);
  close(gap(state.arms[0].tip,target),0);
  const [x,y]=actor.rig.world('leftHand',0,m.finger);
  close(gap([pos.x-x*pos.scale,pos.ground+y*pos.scale],target),0);
  const far=actor.sample(1.2,{...pos,target:[3000,100]});
  assert.ok(!far.arms[0].contact&&far.arms[0].error>1000);
  assert.deepEqual(actor.landmarks([captureFrame(4,2),captureFrame(6,3)]),{start:4,end:6});
  const tracked=actor.render(5,pos);
  const [hx,hy]=actor.rig.world('leftHand',0,m.finger);
  close(gap([pos.x-hx*pos.scale,pos.ground+hy*pos.scale],tracked.arms[0].tip),0);
  assert.equal(tracked.arms[0].error,null);
  assert.ok(tracked.legs.every(leg=>leg.support));
  const arm={elbow:[.5,.63],wrist:[.3,.16],turn:1.77,shape:.5};
  actor.play([rest,{pose:'hips',at:1,right:arm}]);
  assert.equal(actor.sample(1.1).pose.rightHand.frame,7);
  assert.throws(()=>actor.play([{...rest,right:{...arm,wrist:arm.elbow}}]),RangeError);
});

test('Kontra sprite sheet selects the same region on a reverse seek and rotates the attachment', () => {
  const {sheet,create,curve,solve} = globalThis.ShuyuSpriteRig;
  const ops=[],ctx={globalAlpha:1,save(){},restore(){},translate(){},rotate(){},
    drawImage(img,...args){ops.push(args)}};
  const skin = sheet({width:64,height:64},{frameWidth:32,frameHeight:32,pivot:[8,8],density:2});
  const rig=create(ctx,[{id:'a'},{id:'b',parent:'a',texture:'a'}],{a:skin});
  const pose={a:{x:4,y:6,angle:Math.PI/2},b:{x:10,angle:-Math.PI/2,frame:3}};
  rig.render(pose);
  assert.deepEqual(ops[1],[32,32,32,32,0,0,16,16]);
  close(rig.world('b',5)[0],9);
  close(rig.world('b',5)[1],16);
  rig.render({});
  rig.render(pose);
  assert.deepEqual(ops[3],[0,0,32,32,0,0,16,16]);
  assert.deepEqual(ops[5],ops[1]);
  assert.throws(()=>rig.render({b:{frame:4}}),RangeError);
  assert.throws(()=>sheet({width:91,height:32},{frameWidth:32}),TypeError);
  assert.throws(()=>create(ctx,[{id:'b',parent:'missing'}],{}),/parent/);
  assert.throws(()=>curve([[1,1],[1,2]]),TypeError);
  const sample=curve([[0,0],[1,4],[2,4],[5,1]]);
  assert.deepEqual(sample(1.7),[4]);
  close(solve([0,0],[500,0],6,4).error,490);
  close(solve([0,0],[0,0],6,4).error,2);
});

test('projected sleeves follow the elbow and wrist without stretching the palm or its pivot',()=>{
  const {curve,sheet,create,projectedLimb}=ShuyuSpriteRig;
  const draws=[];
  const context={globalAlpha:1,save(){},restore(){},translate(){},rotate(){},
    drawImage(img,...args){draws.push(args.slice(-2))}};
  const texture=sheet({width:40,height:120},{pivot:[20,10]});
  const slots=[{id:'upper'},{id:'lower',parent:'upper'},{id:'hand',parent:'lower'}];
  const rig=create(context,slots,{upper:texture,lower:texture,hand:texture});
  const at=curve([[0,155,60,125,5],[.2,172,91,114,64],[.32,160,115,110,157],[.5,160,115,110,157]]);
  for(let f=30;f>=0;f--){
    const [x,y,u,v]=at(f/60),pose=projectedLimb([60,70],[x,y],[u,v],120,100,-Math.PI/2);
    rig.render(pose);
    close(rig.world('lower')[0],x);
    close(rig.world('lower')[1],y);
    close(rig.world('hand')[0],u);
    close(rig.world('hand')[1],v);
    close(rig.world('hand',0,-20)[0],u-20);
    close(rig.world('hand',0,-20)[1],v);
    close(draws.at(-3)[1],Math.hypot(x-60,y-70));
    close(draws.at(-2)[1],1.2*Math.hypot(u-x,v-y));
    assert.deepEqual(draws.at(-1),[40,120]);
  }
  rig.render({});
  assert.deepEqual(draws.slice(-3),[[40,120],[40,120],[40,120]]);
  assert.throws(()=>rig.render({upper:{lengthScale:0}}),RangeError);
  assert.throws(()=>projectedLimb([0,0],[2,7],[2,7],20,20),RangeError);
  assert.throws(()=>projectedLimb([0,0],[1,1],[5,5],-10,20),TypeError);
});

test('full 60 fps take keeps rigid bones, no sliding or ground penetration and exact fingertip contact',()=>{
  vm.runInThisContext(readFileSync(path.join(__dirname,'../examples/sprite-actor/scene.js'),'utf8'));
  const {sample,anatomy,slots}=globalThis.ShuyuPenActor;
  const {create,sheet}=globalThis.ShuyuSpriteRig;
  const empty={globalAlpha:1,save(){},restore(){},translate(){},rotate(){},drawImage(){}};
  const tex=sheet({width:110,height:10},{frameWidth:10});
  const rig=create(empty,slots,Object.fromEntries(slots.map(s=>[s.texture||s.id,tex])));
  const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
  const at=f=>sample(f/60,PenScene.sample(f/60));
  const marker=at(313);
  const impossible=sample(5,{target:[2000,0]});
  assert.ok(impossible.expected && !impossible.contact);
  assert.ok(impossible.arms[1].error>0);
  const here=sample(5,{target:[603,233]});
  const shifted=sample(5,{x:467,ground:765,target:[803,333]});
  close(shifted.arms[1].a,here.arms[1].a);
  close(shifted.arms[1].b,here.arms[1].b);
  let touches=0;
  for(let f=719;f>=0;f--){
    const state=at(f);
    rig.render(state.pose);
    for(const bone of [...state.arms,...state.legs]){
      const leg=state.legs.includes(bone);
      close(dist(bone.origin,bone.joint),leg?anatomy.thigh:anatomy.upper);
      close(dist(bone.joint,bone.end),leg?anatomy.shin:anatomy.lower);
      close(bone.error,0);
    }
    for(const [i,foot] of state.feet.entries()){
      const name=i?'frontFoot':'rearFoot';
      for(const x of [-22,54])assert.ok(rig.world(name,x,21)[1]<=665.00001);
      if(!foot.support)continue;
      close(rig.world(name,0,21)[1],665);
      const next=at(f+1).feet[i];
      if(next.support)close(foot.ankle[0],next.ankle[0]);
    }
    if(state.contact){
      close(dist(rig.world('hand',anatomy.finger),PenScene.sample(f/60).target),0);
      assert.equal(state.pose.hand.frame,10);
      touches++;
    }
  }
  assert.equal(touches,303);
  assert.deepEqual(at(313),marker);
});

test('line art poses can be held, interpolated and sampled out of order', () => {
  const {gestures, arm} = globalThis.ShuyuLineActor;
  const at = gestures([[1,'protest'],[2,'raise'],[3,'raise'],[4,'insist'],[5,'hips'],[6,'listen']]);
  const top = at(2);
  assert.deepEqual(at(3), top);
  assert.deepEqual(at(-2), at(1));
  const point = gestures([[0,'point']])(0);
  const tip = globalThis.ShuyuIllustrator.tip(point);
  close(tip[0],349);
  close(tip[1],84);
  assert.deepEqual(at(20), at(6));
  assert.ok(top.far.wrist[1]<0 && at(5).far.wrist[1]>0);
  assert.deepEqual(at(1.5).near.elbow, at(1).near.elbow.map((x,i)=>(x+top.near.elbow[i])/2));
  const log = [];
  arm({sleeve:(a,b)=>log.push([a,b]),layer:(x,y,s,r,fn)=>fn(x,y)}, [85,45], top.far, (...p)=>log.push(p));
  assert.deepEqual(log, [[[85,45],top.far.elbow],[top.far.elbow,top.far.wrist],top.far.wrist]);
  assert.throws(()=>gestures([[0,'missing']]), /gesture/);
  assert.throws(()=>gestures([[1,'hips'],[1,'raise']]), /keys/);
  assert.throws(()=>at(NaN), TypeError);
  assert.throws(()=>globalThis.ShuyuLineArt.track([[0,1,2],[1,3]]), /keys/);
});

test('line actor keeps projected soles planted through changes of scale', () => {
  const {gait} = globalThis.ShuyuLineActor;
  const route = globalThis.ShuyuFootsteps.track({stride:.245, count:36, project:d=>{
    const u = Math.tanh((d-3.7)/2);
    return {x:35+1160*u,scale:1.105*(1-u*u)};
  }});
  for (let f=0; f<=925; f++) {
    const state=route.at(f/25);
    const {x,scale,hip,legs}=gait(state);
    legs.forEach(({knee,ankle},i)=>{
      close(Math.hypot(...knee),127);
      close(Math.hypot(ankle[0]-knee[0],ankle[1]-knee[1]),127);
      close(x+scale*ankle[0],state.feet[i].x);
      close(scale*(ankle[1]+hip+19),state.feet[i].y);
      if(i===state.support)close(x+scale*ankle[0],route.marks[state.landed].x);
    });
  }
  assert.throws(()=>gait({...route.at(1),scale:-1}), TypeError);
  assert.throws(()=>gait({...route.at(1),scale:.00001}), /reach/);
});

test('the surveyor plants feet and carries a rigid ruler under a changing scale', () => {
  const {track} = globalThis.ShuyuFootsteps;
  const {pose} = globalThis.ShuyuSurveyor;
  vm.runInThisContext(readFileSync(path.join(__dirname, '../examples/disk-walk/model.js'), 'utf8'));
  const {walk, stations, radius, legendY, at} = globalThis.diskWalk;
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  [0,1/2,4/5,13/14,40/41].forEach((r,i) => {
    close(walk.marks[4*i].x, radius*r);
    close(walk.marks[4*i].scale, 1-r*r);
    // Leave room for the right half of a five-character fraction and the rim.
    const {labelX, labelY} = stations[i];
    assert.ok(Math.hypot(labelX+80, labelY+10) < radius-10);
  });
  const saved = walk.at(5.65);
  for (let frame = 419; frame >= 0; frame--) {
    const {cam, steps: t, walker: state, pose: p} = at(frame/30);
    if (t>0) assert.deepEqual(cam,camera.HOME);
    assert.ok((p.hip-310)*p.scale > legendY+20, 'cap must clear legend');
    const mark = walk.marks[state.landed];
    const {start, end, grip, shoulder} = p.ruler;
    close(distance(start, end), 367);
    close(distance(start, grip) + distance(grip, end), 367);
    close(distance(shoulder, grip), 113);
    close(distance(start, shoulder), 177);
    p.legs.forEach(({ankle, knee}, i) => {
      close(Math.hypot(knee.x,knee.y), 110);
      close(distance(knee,ankle), 110);
      const x = p.x + p.scale*ankle.x, y = (p.hip + ankle.y + 26)*p.scale;
      close(x, state.feet[i].x);
      close(y, state.feet[i].y);
      if (i === state.support || t>=17 || t<=0) {
        close(x, mark.x);
        close(y, 0);
      } else assert.ok(y<=1e-6);
    });
  }
  for (let i=1; i<=17; i++) {
    const before = walk.at(i-1e-9), after = walk.at(i);
    before.feet.forEach((foot,j) => close(distance(foot,after.feet[j]),0));
    close(before.x,after.x);
  }
  assert.deepEqual(walk.at(5.65),saved);
  const flat = track({stride: 4, count: 3, project:d=>({x:20*d, scale:1})});
  close(flat.at(3.5).feet[1].x,240);
  assert.throws(()=>walk.at(NaN),TypeError);
  assert.throws(()=>track({count:1, stride:1, project:()=>({x:0,scale:0})}),RangeError);
  assert.throws(()=>pose({...saved,scale:.001}),/Stride too long/);
});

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
