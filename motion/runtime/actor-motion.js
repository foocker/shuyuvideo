// Reusable poses in body coordinates. +x is outwards on either side.
// Time is supplied by the film. No previous frame, wall clock or physics integrator.
(function(root){
  'use strict';
  const {solve,projectedLimb,advance,angle}=root.ShuyuSpriteRig;
  const {PI,cos,sin,hypot,max,min,abs}=Math;
  const dist=(p,q)=>hypot(p[0]-q[0],p[1]-q[1]);
  const mix=(a,b,u)=>a+(b-a)*u;
  const blend=(p,q,u)=>p.map((a,i)=>mix(a,q[i],u));
  const clamp=u=>min(1,max(0,u));
  const smooth=u=>{u=clamp(u);return u*u*u*(10+u*(-15+6*u))};
  const xy=([x,y],angle=0)=>({x,y,angle});
  const validPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
  const turn=(p,a)=>[p[0]*cos(a)-p[1]*sin(a),p[0]*sin(a)+p[1]*cos(a)];
  const local=(o,a,p)=>turn(p,a).map((v,i)=>v+o[i]);
  // [left arm, right arm, torso lean, head tilt, pelvis dip/leg length, brow lift]
  const poses={
    rest:['rest','rest',0,-.025,0,0],
    present:['hip','offer',.045,-.10,.025,.6],
    shrug:['offer','offer',-.025,.125,.037,1],
    chest:['chest','chest',.085,.19,.064,-.8],
    brace:['brace','brace',.016,-.06,.043,-.6],
    hips:['hip','hip',-.047,-.115,.012,-.7],
    ears:['ear','ear',.054,.125,.080,1],
    think:['hip','chin',-.077,.17,.027,.5],
    point:['hip','point',.118,-.068,.028,.7],
    wave:['hip','wave',-.053,-.135,.01,.78]
  };
  const types=['rest','offer','chest','brace','hip','ear','chin','point','wave'];
  // Land on named poses at relative times. Whole phrases can be shifted,
  // retimed or mirrored independently of the actor's dimensions.
  const phrases={
    insist:[[.56,'chest',.56],[1.33,'brace',.49],[1.74,'hips',.30]],
    puzzle:[[.6,'ears',.6],[1.78,'shrug',.68],[2.81,'think',.72]],
    explain:[[.65,'present',.65],[1.78,'point',.73],[3.6,'rest',.76]],
    greet:[[.66,'wave',.66],[2.13,'rest',.87]]
  };
  function clip(name,{start=0,speed=1,mirror=false}={}){
    if(!Object.hasOwn(phrases,name)||![start,speed].every(Number.isFinite)||start<0||speed<=0)
      throw RangeError('Invalid clip or timing');
    return phrases[name].map(([time,pose,span])=>{
      const cue={at:start+time/speed,over:span/speed,pose};
      if(mirror){
        const [l,r,lean,tilt]=poses[pose];
        Object.assign(cue,{left:r,right:l,lean:-lean,tilt:-tilt});
      }
      return cue;
    });
  }
  // Each landmark has elbow guide, wrist, outward palm angle, hand atlas
  // coordinate (0 fist, 1 spread, 2 extended index). All lengths derive from m.
  function armKey(m,id){
    const {upper:u,shoulders:s,shoulderY:h,hand:k}=m;
    const key=(ex,ey,x,y,turn,shape)=>({elbow:[s+u*ex,h+u*ey],wrist:[x,y],turn,shape,id});
    if(id&&typeof id==='object'){
      const {elbow,wrist,turn,shape}=id;
      if(!validPoint(elbow)||!validPoint(wrist)||![turn,shape].every(Number.isFinite)||shape<0||shape>2||
         hypot(...elbow)<.15||hypot(wrist[0]-elbow[0],wrist[1]-elbow[1])<.15||
         hypot(...wrist)>1+m.lower/u)throw RangeError('Invalid normalized arm pose');
      return key(...elbow,s+u*wrist[0],h+u*wrist[1],turn,shape);
    }
    switch(id){
      case 'rest':return key(.19,.96,s+.17*u,h+1.88*u,-.15,.38);
      case 'hip':return key(.87,.48,m.waist+23*k,m.beltY,-1.78,0);
      case 'brace':return key(.98,.17,m.waist+46*k,m.beltY-19*k,-1.30,0);
      case 'offer':return key(.59,.76,s+1.37*u,h+.34*u,2.24,.92);
      case 'chest':return key(.28,.92,30*k,h+.42*u,-2.56,.83);
      case 'ear':return key(.90,-.14,m.templeX+24*k,m.templeY+34*k,-2.79,1);
      case 'chin':return key(.15,.94,24*k,h+.07*u,-2.77,.31);
      case 'point':return key(.76,.60,s+1.61*u,h+.02*u,1.74,2);
      case 'wave':return key(.84,.35,s+1.12*u,h-.56*u,3.02,1);
      default:throw TypeError('Unknown arm pose: '+id);
    }
  }
  function path(a,mid,b){
    if(!mid||dist(a,b)<1e-6)return t=>blend(a,b,t);
    const mp=root.MotionPathPlugin;
    if(!mp)throw Error('Load MotionPathPlugin.min.js before actor-motion.js');
    const raw=[mp.pointsToSegment([...a,...mid,...b],.78)];
    mp.cacheRawPathMeasurements(raw,48);
    return t=>{
      if(t<=0)return a.slice();
      if(t>=1)return b.slice();
      const {x,y}=mp.getPositionOnPath(raw,t);
      return [x,y];
    };
  }
  function route(m,a,b){
    const {shoulders:s,upper:u,shoulderY:h}=m;
    const touches=id=>a.id===id||b.id===id;
    let e,w;
    if(a.id!==b.id&&!(touches('brace')&&touches('hip'))){
      if(touches('ear')){
        e=[s+.97*u,h+.12*u];
        w=[s+.47*u,h-.27*u];
      }else if(touches('hip')||touches('chest')||touches('chin')){
        const outside=touches('offer')||touches('point')||touches('wave');
        e=[s+.79*u,h+.52*u];
        w=outside?[s+.83*u,h+1.19*u]:[s+.035*u,h+.91*u];
        if(touches('rest'))w=[s-.01*u,h+1.38*u];
      }
    }
    let wrist=path(a.wrist,w,b.wrist);
    const elbow=path(a.elbow,e,b.elbow);
    // A direct hand path may collapse through the elbow. Route those spans in
    // the moving elbow frame, keeping the two authored endpoint projections.
    for(let j=1;j<24;j++)if(dist(wrist(j/24),elbow(j/24))<.46*m.lower){
      const start=angle(a.elbow,a.wrist),delta=angle(b.elbow,b.wrist)-start;
      const arc=Math.atan2(sin(delta),cos(delta));
      const la=dist(a.elbow,a.wrist),lb=dist(b.elbow,b.wrist);
      wrist=f=>advance(elbow(f),start+f*arc,mix(la,lb,f));
      break;
    }
    let rotation=b.turn-a.turn;
    if(abs(rotation)>PI)rotation-=Math.sign(rotation)*2*PI;
    return f=>({elbow:elbow(f),wrist:wrist(f),turn:a.turn+rotation*f,shape:mix(a.shape,b.shape,f)});
  }
  // Clamp a drawn elbow to the intersection of the two bone-length discs.
  // A joint closer to the viewer can have a shorter projection. Never stretch.
  function constrain(base,guide,wrist,m,side){
    const {upper,lower}=m;
    const onDisc=(p,c,r)=>dist(p,c)<=r?p:advance(c,angle(c,p),r);
    const end=onDisc(wrist,base,upper+lower);
    let joint=onDisc(guide,base,upper);
    if(dist(joint,end)>lower){
      joint=onDisc(guide,end,lower);
      if(dist(joint,base)>upper){
        const a=solve(base,end,upper,lower,side).joint;
        const b=solve(base,end,upper,lower,-side).joint;
        joint=dist(a,guide)<=dist(b,guide)?a:b;
      }
    }
    return {origin:base,joint,end};
  }
  function compile(m,cues){
    if(!Array.isArray(cues)||!cues.length)throw TypeError('Provide a nonempty pose track');
    let last;
    const rows=cues.map((cue,i)=>{
      const {at,pose,over,left,right}=cue;
      if(!Object.hasOwn(poses,pose)||!Number.isFinite(at)||at<0||i&&at<=last.at)
        throw TypeError('Expected increasing pose times and a known pose');
      const [l,r,lean,tilt,dip,brow]=poses[pose];
      const body=[cue.lean??lean,cue.tilt??tilt,cue.dip??dip,cue.brow??brow];
      const span=over??(i?min(.72,at-last.at):0);
      if(!body.every(Number.isFinite)||abs(body[0])>.55||abs(body[1])>.7||body[2]<0||body[2]>.35||
        abs(body[3])>1||!Number.isFinite(span)||(i?(span<=0||span>at-last.at+1e-8):span!==0))
        throw RangeError('Invalid pose controls or transition length');
      const keys=[left??l,right??r].map(id=>armKey(m,id));
      const row={at,span,keys,body,pose};
      row.routes=keys.map((key,k)=>route(m,last?last.keys[k]:key,key));
      last=row;
      return row;
    });
    return t=>{
      let i=rows.findIndex(r=>r.at>=t);
      if(i<0)i=rows.length-1;
      const b=rows[i],a=rows[max(0,i-1)],u=b.span?(t-b.at)/b.span+1:1;
      return {a,b,u,body:blend(a.body,b.body,smooth(u*1.18))};
    };
  }
  function steps(m,t,walk){
    const {leg}=m.spec,sole=m.sole;
    let distance=0,count=0,q=0;
    if(walk){
      const {start=0,end,from,steps=4}=walk;
      if(![start,end,from].every(Number.isFinite)||end<=start||!Number.isInteger(steps)||steps<2||
         abs(from)>steps*.69*leg)throw RangeError('Invalid walk timing or stride. Add steps to cover more distance.');
      distance=from;count=steps;
      const time=clamp((t-start)/(end-start));
      const ramp=.13;
      q=count*(time<ramp?time*time/(2*ramp):time>1-ramp?
        1-ramp-(1-time)**2/(2*ramp):time-ramp/2)/(1-ramp);
    }
    const stride=count?-distance/count:0,i=count?min(count-1,Math.floor(q)):0,p=q-i;
    const wave=sin(PI*p)**2;
    // Land the trailing foot on the same centreline as the lead foot. At
    // either end, the result must match a take with no walking track.
    const landing=n=>n<=0?0:n>=count-1?count:n;
    const moving=(i+(stride>0?1:0))%2;
    const feet=[-1,1].map((side,k)=>{
      const support=!count||k!==moving||q===0||q>=count;
      const step=k===moving?mix(landing(i-1),landing(i+1),smooth(p)):landing(i);
      const x=distance+step*stride+side*(m.hip+15);
      return {ankle:[x,-sole-(support?0:.24*leg*wave)],support,
        roll:support?0:.21*sin(2*PI*p)*wave};
    });
    return {feet,x:distance+q*stride,lift:wave,swing:sin(PI*q)*Math.sign(stride),phase:q};
  }
  const limbSlots=(name,a,b,c)=>[{id:name+a,texture:a},{id:name+b,parent:name+a,texture:b},
    {id:name+c,parent:name+b,texture:name+c}];
  const slots=[...limbSlots('left','Thigh','Shin','Foot'),...limbSlots('right','Thigh','Shin','Foot'),
    {id:'body'},{id:'head',parent:'body'},{id:'eyes',parent:'head'},{id:'brows',parent:'head'},
    {id:'frames',parent:'head'},...limbSlots('left','Upper','Lower','Hand'),...limbSlots('right','Upper','Lower','Hand')];
  function driver(m,cues=[{at:0,pose:'rest'}],{walk,stance,blinks=[.84,2.58,4.61,6.65,9.68,12.2]}={}){
    if(stance!==undefined&&(typeof stance!=='function'||walk))throw TypeError('Choose one foot track');
    const at=compile(m,cues);
    if(!Array.isArray(blinks)||!blinks.every(Number.isFinite))throw TypeError('Invalid blink times');
    const config=walk?{...walk}:null;
    if(config)steps(m,0,config);
    return function sample(t,{target,look=target}={}){
      if(!Number.isFinite(t)||[target,look].some(p=>p!==undefined&&!validPoint(p)))throw TypeError('Invalid time or target');
      const {a,b,u,body:[tilt,nod,dip,brow]}=at(t);
      const gait=stance?stance(t):steps(m,t,config),{feet,swing=0,lift=0}=gait,pose={},legs=[],arms=[];
      const breathing=sin(3.2*t);
      const lean=tilt+.01*breathing+.04*swing+(gait.lean??0);
      const hip=[gait.x-4*swing,-m.sole-m.thigh*(1.956-.038*lift-.38*dip)+.57*breathing-(gait.rise??0)];
      for(let k=0;k<2;k++){
        const dx=feet[k].ankle[0]-hip[0]-(2*k-1)*m.hip;
        const reach=(m.thigh+m.shin-1)**2-dx*dx;
        if(!(reach>=0))throw RangeError('Foot outside lateral reach');
        hip[1]=max(hip[1],feet[k].ankle[1]-Math.sqrt(reach));
      }
      const neck=advance(hip,lean-PI/2,m.torso);
      const head=nod+.017*sin(3.2*t-.48)+.023*swing;
      pose.body=xy(neck,lean);pose.head={angle:head-lean};
      const focus=look||local(neck,0,[200,-90]);
      const gaze=angle(local(neck,head,[0,m.templeY]),focus)-head;
      const blink=blinks.reduce((v,x)=>max(v,smooth((t-x+.086)/.086)-smooth((t-x-.02)/.126)),0);
      pose.eyes={x:m.head*3.7*cos(gaze),y:m.head*2.8*sin(gaze),frame:Math.round(blink*8)};
      pose.brows={y:-4*brow*m.head};
      for(let k=0;k<2;k++){
        const side=2*k-1,id=k?'right':'left',foot=feet[k];
        const origin=[hip[0]+side*m.hip,hip[1]];
        const leg=solve(origin,foot.ankle,m.thigh,m.shin,-side);
        legs.push({origin,...leg});
        const parts=projectedLimb(origin,leg.joint,leg.end,m.thigh,m.shin,foot.roll);
        pose[id+'Thigh']=parts.upper;pose[id+'Shin']=parts.lower;pose[id+'Foot']=parts.hand;
        const f=smooth((u-(k ? .04 : .105))/(k ? .96 : .895));
        const key=b.routes[k](f);
        const weight=name=>mix(+(a.keys[k].id===name),+(b.keys[k].id===name),f);
        const pointWeight=weight('point'),rest=weight('rest');
        const shoulder=local(neck,lean,[side*m.shoulders,m.shoulderY]);
        const place=p=>local(neck,lean,[side*p[0],p[1]]);
        const guide=place(key.elbow);
        let wrist=place(key.wrist),palm=lean-side*key.turn;
        // A frontal step shows counter-swing mostly through foreshortening.
        wrist[0]-=swing*m.upper*.17*rest;
        guide[0]-=swing*m.upper*.085*rest;
        wrist[1]-=m.upper*(.12*swing*swing-.09*side*swing)*rest;
        palm-=side*(.32*sin(10*t)*weight('wave')+.12*swing*rest);
        if(weight('ear')){
          const contact=local(neck,head,[side*(m.templeX+24*m.hand),m.templeY+34*m.hand+3.2*sin(18*t)]);
          wrist=blend(wrist,contact,weight('ear'));
          palm+=weight('ear')*(head-lean+.07*sin(18*t-.5));
        }
        const chain=constrain(shoulder,guide,wrist,m,side);
        if(pointWeight&&target){
          // Blend the *solved* reach with the incoming pose. The tip, not the
          // wrist, is the constraint. The other arm remains independently usable.
          const dir=angle(shoulder,target);
          const goal=advance(target,dir,-m.finger);
          const ik=solve(shoulder,goal,m.upper,m.lower,side);
          const turn=dir-PI/2-palm;
          palm+=pointWeight*Math.atan2(sin(turn),cos(turn));
          chain.joint=blend(chain.joint,ik.joint,pointWeight);
          chain.end=blend(chain.end,ik.end,pointWeight);
        }
        const bone=projectedLimb(shoulder,chain.joint,chain.end,m.upper,m.lower,palm);
        pose[id+'Upper']=bone.upper;pose[id+'Lower']=bone.lower;
        pose[id+'Hand']={...bone.hand,frame:Math.round(14*key.shape)};
        const tip=advance(chain.end,palm+PI/2,m.finger);
        const error=pointWeight>=1-1e-12&&target?dist(tip,target):null;
        arms.push({...chain,tip,error,contact:error!==null&&error<1e-6});
      }
      return {pose,arms,legs,feet,hip,neck};
    };
  }
  root.ShuyuActorMotion={driver,slots,clip,clips:Object.keys(phrases),poses:Object.keys(poses),arms:types};
})(globalThis);
