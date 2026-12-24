/* A walking illustrator. Joint origins are in stage pixels. Limbs start along +Y,
   hands and shoes along +X. Changing the texture set does not change the motion. */
(function(root){
  'use strict';
  const {solve,advance,angle,curve}=root.ShuyuSpriteRig;
  const {PI,cos,sin,min,max,round}=Math;
  const clamp=u=>max(0,min(1,u)),mix=(a,b,u)=>a+(b-a)*u;
  const smooth=(t,a,b)=>{const u=clamp((t-a)/(b-a));return u*u*(3-2*u)};
  const point=(p,q,f)=>p.map((v,i)=>mix(v,q[i],f));
  const chain=(id,hand)=>[{id:id+'Upper',texture:'upper'},{id:id+'Lower',parent:id+'Upper',texture:'lower'},
    {id:hand,parent:id+'Lower',texture:'hands'}];
  const leg=id=>[{id:id+'Thigh',texture:'thigh'},{id:id+'Shin',parent:id+'Thigh',texture:'shin'},
    {id:id+'Foot',parent:id+'Shin',texture:'shoe'}];
  const slots=[...leg('rear'),...leg('front'),{id:'coat'},...chain('left','rest'),
    {id:'lapel',parent:'coat'},{id:'head',parent:'coat'},{id:'eyes',parent:'head'},
    {id:'glasses',parent:'head'},{id:'earring',parent:'head'},...chain('right','hand')];
  const xy=(p,a=0)=>({x:p[0],y:p[1],angle:a});
  const anatomy={thigh:140,shin:136,upper:126,lower:117,finger:70,sole:21,torso:193};
  // Compute each local transform from a solved pair, keeping bone lengths immutable.
  function limb(pose,n,base,ik,upper,lower,distal){
    pose[n+upper]=xy(base,ik.a-PI/2);
    pose[n+lower]={y:anatomy[upper.toLowerCase()],angle:ik.b-ik.a};
    pose[distal]={y:anatomy[lower.toLowerCase()],angle:PI/2-ik.b};
  }
  function walk(t,x,y){
    // Heel contact -> single support -> passing toe -> heel contact.
    // Integrate a short acceleration and deceleration ramp so arrival has no velocity jump.
    const elapsed=clamp((t-.12)/2.28),ramp=.11;
    const distance=elapsed<ramp?elapsed**2/(2*ramp):elapsed>1-ramp?
      1-ramp-(1-elapsed)**2/(2*ramp):elapsed-ramp/2;
    const p=min(4,4*distance/(1-ramp)),i=min(3,Math.floor(p)),u=p-i;
    const stride=78;
    const centre=x+stride*(p-4);
    const step=sin(PI*u),feet=[];
    for(let k=0;k<2;k++){
      const support=k===(i+1)%2;
      const roll=support?0:.26*sin(2*PI*u)*step+.035*step*step;
      const advance=support?1:2*smooth(u,.05,.98);
      const ankle=[x+stride*(i-4.5+advance),y-anatomy.sole-(support?0:34*step*step)];
      feet.push({ankle,roll,support});
    }
    return {feet,centre,step,phase:p};
  }
  // The default take is 12 s. The caller owns the mathematical contact path.
  const effort=curve([[0,.065,0],[1.9,.064,0],[2.38,-.018,6],[2.65,.018,1],
    [2.95,-.043,4],[3.28,.062,2],[3.75,.126,0],[4,.112,0],
    [8.55,.115,0],[8.98,.143,0],[9.42,-.03,4],[9.76,.014,1],[10.28,-.04,0],[12,-.034,0]]);
  const reach=curve([[0,0,0,0],[2.42,0,0,0],[2.92,0,-23,7],[3.17,.075,-2,-54],
    [3.45,.44,1,-84],[3.87,1,0,0],[8.92,1,0,0],[9.15,.89,2,-40],
    [9.63,.25,22,-44],[10.22,0,0,0],[12,0,0,0]]);
  const aim=curve([[0,0],[2.94,0],[3.25,.32],[3.65,1],[9,1],[9.38,.55],[9.84,0]]);
  const blinkAt=[.81,2.54,4.08,6.02,8.94,10.83];
  function sample(t,{x=267,ground=665,target,look=target}={}){
    if(!Number.isFinite(t)||!target||!look||target.length!==2||look.length!==2||
        ![x,ground,...target,...look].every(Number.isFinite))throw TypeError('Provide time and target');
    const pose={},legs=[],arms=[],w=walk(t,x,ground);
    const [lean0,dip]=effort(t),[f,offX,offY]=reach(t);
    const gait=1-smooth(t,2.15,2.75),swing=cos(PI*w.phase)*gait;
    const reachX=target[0]-x;
    const lean=lean0+f*.00029*(reachX-353)+.009*sin(t*3.14);
    // Bring the pelvis up over the planted foot. At rest allow a slight flex.
    const hipX=w.centre+4.2*sin(PI*w.phase)*gait+6*lean;
    const limit=Math.max(...w.feet.map(({ankle:[ax,ay]},k)=>{
      const dx=ax-hipX-(k?16:-16);
      return ay-Math.sqrt((anatomy.thigh+anatomy.shin)**2-dx*dx);
    }));
    const hip=[hipX,limit+1.42+dip+gait*(2.8+2.5*cos(2*PI*w.phase))+.45*sin(t*3.2)];
    for(let k=0;k<2;k++){
      const {ankle,roll}=w.feet[k],name=k?'front':'rear';
      const origin=[hip[0]+(k?16:-16),hip[1]];
      const ik=solve(origin,ankle,anatomy.thigh,anatomy.shin,-1);
      limb(pose,name,origin,ik,'Thigh','Shin',name+'Foot');
      pose[name+'Foot'].angle+=roll;
      legs.push({...ik,origin,roll});
    }
    const neck=advance(hip,lean-PI/2,anatomy.torso);
    const body=(u,v)=>advance(advance(neck,lean,u),lean+PI/2,v);
    pose.coat=xy(neck,lean);
    const gaze=angle([neck[0]+19,neck[1]-78],look);
    const turn=gaze*.26-.064+.025*sin(PI*(w.phase-.19))*gait+.035*sin(4*t)*smooth(t,9.24,9.65);
    pose.head={angle:turn-lean};
    const blink=max(...blinkAt.map(at=>smooth(t,at-.084,at)-smooth(t,at+.03,at+.156)));
    pose.eyes={x:6*cos(gaze-turn),y:6*sin(gaze-turn),frame:round(blink*4)};
    pose.earring={x:-42,y:-38,angle:-turn+.14*sin(PI*(w.phase-.36))*gait+.055*sin(5*t)};
    const left=body(-56,42),right=body(59,41);
    const rest=smooth(t,2.08,2.92);
    const nearWrist=point([left[0]+49*swing-9,left[1]+227-15*swing*swing],body(-64,194),rest);
    const near=solve(left,nearWrist,anatomy.upper,anatomy.lower,1);
    limb(pose,'left',left,near,'Upper','Lower','rest');
    pose.rest.angle+=1.19-.67*rest-.22*swing;pose.rest.frame=0;
    const activeAngle=angle(right,target)-.36-.36*clamp((293-reachX)/122);
    const dest=advance(target,activeAngle,-anatomy.finger);
    const returnHip=smooth(t,9.35,10.17);
    const home=point([right[0]+34-52*swing,right[1]+226-16*swing*swing],body(121,236),returnHip);
    const wrist=point(home,dest,f);
    wrist[0]+=offX;wrist[1]+=offY;
    const ik=solve(right,wrist,anatomy.upper,anatomy.lower,1);
    limb(pose,'right',right,ik,'Upper','Lower','hand');
    const handAngle=mix(1.09+.25*swing+.12*returnHip,activeAngle,smooth(aim(t)[0],0,.91));
    pose.hand.angle+=handAngle;pose.hand.frame=round(aim(t)[0]*10);
    const tip=advance(ik.end,handAngle,anatomy.finger);
    arms.push({...near,origin:left},{...ik,origin:right});
    const expected=t>=3.87&&t<=8.92;
    return {pose,tip,neck,hip,arms,legs,feet:w.feet,expected,contact:expected&&ik.error<1e-6};
  }
  function create(ctx,skin=root.ShuyuPenSkin.make()){
    const rig=root.ShuyuSpriteRig.create(ctx,slots,skin);
    return {rig,skin,render(t,options){const state=sample(t,options);rig.render(state.pose);return state}};
  }
  root.ShuyuPenActor={create,slots,sample,anatomy};
})(globalThis);
