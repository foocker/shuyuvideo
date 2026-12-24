// Optional foot renderer for ShuyuLandmarks frames. In screen coordinates
// +Y points down. Yaw and pitch are degrees, turn is a fraction of a half turn.
(function(root){
  'use strict';
  const {PI,sin,cos,abs,max,hypot}=Math,rad=PI/180;
  const {projectedLimb,create}=root.ShuyuSpriteRig;
  const {ease}=root.ShuyuLineArt;
  // The same cross-sections build the drawing and the footprint. The shin
  // extends under the cuff. No independent ankle or foot sprite is rendered.
  const ink='#080808',paper='#fcfcfc',edge=.95;
  const unit=(x,y)=>{const d=hypot(x,y)||1;return [x/d,y/d]};
  const add=([x,y],[u,v],a=1)=>[x+u*a,y+v*a];
  const disk=(center,r)=>({center,r});
  function shape(yaw,pitch,side,axis,height,turn){
    const y=yaw*rad,p=pitch*rad,sy=sin(y),cy=cos(y),sp=sin(p),cp=cos(p);
    // During a side extension, the metatarsals follow the shin. Ease out of
    // this lock before heel strike so a planted foot never follows the knee.
    const x=sy*cp,down=sp+.105*cp*cy;
    const follow=ease(height,6,84)*ease(x*axis[0]+down*axis[1],.6,.93);
    const dx=x+(axis[0]-x)*follow*.86;
    const dy=down+(axis[1]-down)*follow*.86;
    const profile=ease(abs(sy)*cp,.3,.95);
    const face=1-profile;
    const flat=1-ease(abs(sp),.06,.48);
    const floor=face*flat*(1-ease(height,5,56));
    const rest=flat*(1-ease(height,0,65));
    const v=10*cp*(1-follow*.93);
    const tip=[dx*41-8*sy*sp,dy*41+v+6.1*floor];
    const forward=unit(tip[0]*(1-.89*floor),tip[1]);
    // The ankle-to-toe line is the roll axis. In a 2-D projection, a
    // half-turn about this axis reverses BOTH transverse coordinates.
    // Never turn around screen Z: that would send the toes back to the knee.
    const angle=PI*turn,roll=cos(angle);
    const across=[forward[1],-forward[0]];
    const reflect=point=>add(point,across,(roll-1)*(point[0]*across[0]+point[1]*across[1]));
    const normal=add([0,0],across,-sy);
    const extended=profile*turn;
    const heel=disk(reflect(add([-2.3*dx,4.1*cp-2*dy],normal,1.15*extended)),9.7);
    const ankle=disk([0,0],9.1);
    const ball=disk([dx*26-6*sy*sp,dy*26+v*.72-6.2*floor],6.35+5.4*face);
    const arch=disk([dx*14-4*sy*sp,dy*14+v*.23-1.8*floor],7.25+2.1*face);
    const settle=(section,y)=>{section.center[1]+=(y-section.center[1])*rest};
    settle(ball,16.3-ball.r);
    settle(arch,12.3-arch.r-.7*profile);
    arch.center=reflect(add(arch.center,normal,-1.1*extended));
    ball.center=reflect(add(ball.center,normal,.8*extended));
    const neck=disk(add([0,0],axis,-9),9.6);
    const tendon=disk(add(heel.center,axis,-10),6.6);
    // Rotate the toe fan through its edge-on pose. The big toe follows the
    // medial side and hides the little toes at the midpoint of the turn.
    const width=1-.69*profile;
    const spread=[9.75,1.9,-4.55,-10.1,-14.8];
    const radii=[4.8,3.62,3.16,2.85,2.51];
    const toes=spread.map((offset,i)=>{
      const dist=[4.9,4.62,5.5,6.95,9.1][i]+profile*i*1.14+sin(angle)*i*1.5;
      const center=add(add(tip,forward,-dist),across,offset*side*width);
      const toe=disk(center,radii[i]*(1-.22*profile*i/4));
      settle(toe,17.3-toe.r-[0,.42,1.2,2.55,4.37][i]-profile*(i*1.8+.22));
      toe.center=reflect(toe.center);
      return toe;
    });
    const bands=[[neck,tendon],[tendon,heel],[neck,ankle],[ankle,heel],[ankle,arch],[arch,ball],[heel,arch],
      ...toes.map(t=>[ball,t])];
    const outline=[];
    for(const {center:[x,y],r} of [heel,ankle,arch,ball,...toes]){
      outline.push([x-r,y],[x+r,y],[x,y-r],[x,y+r]);
    }
    const contact=outline.reduce((best,a)=>a[1]>best[1]?a:best);
    return {yaw,pitch,outline,contact,edge,bands,neck,toes,forward,across,side,face,rest,roll,calcaneus:heel.center,instep:arch.center,
      toe:add(toes[0].center,forward,toes[0].r),heel:add(heel.center,forward,-heel.r)};
  }

  // Join unequal circular sections by their common tangents. All contours
  // wind clockwise, so the second fill removes every interior construction line.
  function bridge(path,a,b){
    const [x,y]=a.center,[u,v]=b.center,L=hypot(u-x,v-y);
    if(L<=abs(a.r-b.r))return;
    const theta=Math.atan2(v-y,u-x),alpha=Math.acos((a.r-b.r)/L);
    path.moveTo(x+a.r*cos(theta+alpha),y+a.r*sin(theta+alpha));
    path.arc(x,y,a.r,theta+alpha,theta+2*PI-alpha);
    path.arc(u,v,b.r,theta-alpha,theta+alpha);
    path.closePath();
  }
  // Optional fitting view. Support the cloth outline on the same cross
  // sections as the actual foot. The sole normal follows its yaw AND roll.
  function fitSlipper(foot){
    const {forward,across,roll,face,yaw,calcaneus,instep,toes}=foot;
    const sections=[disk(calcaneus,10.7),disk([0,0],10.6),disk(instep,9+2*face),
      ...toes.map(t=>disk(t.center,t.r+1.9))];
    const outline=[];
    for(let j=0;j<64;j++){
      const normal=[cos(j*PI/32),sin(j*PI/32)];
      let maxD=-Infinity,point;
      for(const {center,r} of sections){
        const d=center[0]*normal[0]+center[1]*normal[1]+r;
        if(d>maxD){maxD=d;point=add(center,normal,r)}
      }
      outline.push(point);
    }
    const sole=add(add([0,0],across,-sin(yaw*rad)*roll),forward,face*.85);
    const contact=outline.reduce((best,p)=>p[1]>best[1]?p:best);
    return {...foot,outline,contact,sole};
  }
  function drawSlipper(c,foot){
    const {ankle,cuff,neck,outline,sole,forward,across,face,instep}=foot;
    c.save();c.translate(...ankle);
    c.lineCap=c.lineJoin='round';
    const leg=new Path2D(),upper=new Path2D();
    bridge(leg,cuff,neck);
    bridge(leg,neck,disk([0,0],9.1));
    c.lineWidth=2*edge;c.strokeStyle=ink;c.stroke(leg);c.fillStyle=paper;c.fill(leg);
    upper.moveTo(...outline[0]);
    for(const p of outline.slice(1))upper.lineTo(...p);
    upper.closePath();
    c.fill(upper);c.strokeStyle=paper;c.stroke(upper);
    c.clip(upper);
    c.save();c.translate(-3.1*sole[0],-3.1*sole[1]);c.fillStyle=ink;c.fill(upper);c.restore();
    const p=add(instep,sole,-3.5);
    c.lineWidth=1.65;
    for(const s of [-3.4,2.4]){
      const mid=add(p,forward,s);
      const half=5+face*4;
      const l=add(add(mid,across,-half),forward,1.7);
      const r=add(add(mid,across,half),forward,1.7);
      c.beginPath();c.moveTo(...l);
      c.quadraticCurveTo(...add(mid,forward,-3.1),...r);c.stroke();
    }
    c.restore();
  }
  function draw(ctx,foot){
    if(foot.footwear==='shoes')return drawSlipper(ctx,foot);
    const {ankle,bands,neck,cuff,toes,forward,across,side,face,rest,roll,calcaneus,instep}=foot;
    ctx.save();ctx.translate(...ankle);
    ctx.lineCap=ctx.lineJoin='round';
    const path=new Path2D();
    bridge(path,cuff,neck);
    for(const [a,b] of bands)bridge(path,a,b);
    ctx.strokeStyle=ink;ctx.lineWidth=2*edge;ctx.stroke(path);
    ctx.fillStyle=paper;ctx.fill(path);
    // Only draw visible web spaces. Short curved marks merge in profile.
    for(let i=1;i<5;i++){
      const a=toes[i-1],b=toes[i];
      const visibility=ease(abs(roll),.28,.9)*(i===1?1:i===2?.64*(1-rest)+(.36+.64*rest)*face:ease(face,.08,.62));
      if(visibility===0)continue;
      const point=add(a.center,add(b.center,a.center,-1),a.r/(a.r+b.r));
      const u=add(point,forward,4.2-i*.36);
      const v=add(add(point,forward,-(i===1?2.8:1.7)),across,.89*side*roll);
      ctx.lineWidth=1.45*visibility;
      ctx.beginPath();ctx.moveTo(...u);ctx.quadraticCurveTo(...point,...v);ctx.stroke();
    }
    ctx.save();ctx.clip(path);
    if(face<.85){
      const u=add(add(calcaneus,forward,-1.8),across,side*roll*1.5);
      ctx.lineWidth=1.24*(1-ease(face,.32,.85));
      ctx.beginPath();ctx.moveTo(...u);
      ctx.quadraticCurveTo(...add(u,forward,3.8),...add(add(u,forward,5.3),across,-3*side*roll));
      ctx.stroke();
    }
    // A short tendon on the instep distinguishes the planted foot from
    // the curved toe pad visible on an upturned foot.
    const visibility=ease(face,roll>0?.68:.2,.95)*ease(abs(roll),.33,.85);
    if(visibility>.01 && (face>.68 || roll<0)){
      ctx.lineWidth=1.18*visibility;
      ctx.beginPath();
      if(roll>0){
        const start=add(add(instep,forward,-6),across,side*3.6);
        ctx.moveTo(...start);
        ctx.quadraticCurveTo(...add(start,forward,4),...add(add(start,forward,7.2),across,side*2));
      }else{
        const base=add(toes[1].center,forward,-7.8);
        ctx.moveTo(...add(base,across,-side*8));
        ctx.quadraticCurveTo(...add(base,forward,-3.4),...add(base,across,side*6.4));
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  }
  function shin(m){
    const len=m.shin-28;
    return root.ShuyuSpriteRig.paint([-42,-42,84,244],c=>{
      const a=root.ShuyuLineArt.create(c,{black:ink,white:paper});
      a.path(`M-19 0 C-19 -26 19 -26 19 0 Q22 ${len*.37} 14 ${len}
        Q0 ${len+4} -14 ${len} Q-23 ${len*.46} -19 0Z`,ink,paper,2);
      a.path(`M12 0 Q15 ${len*.44} 9 ${len-9} M-16 8 L-10 ${len-19}`,null,'#ccc',1.2);
      a.path(`M-15 ${len-7} Q0 ${len-3} 15 ${len-7} M-13 -3 Q-6 5 8 6 M-12 4 L-5 9`,null,paper,1.45);
    },1,2);
  }
  // Solve the actual contacting edge before the shin. Leave flight ankle
  // samples alone when there is clearance. Both leg layers can come forward.
  function fit(m,f,controls,{mirror=false,near=0,footwear='bare'}={}){
    if(!['bare','shoes'].includes(footwear)||![0,1].includes(near))
      throw TypeError('Expected bare or shoes and a foreground leg index');
    if(!Array.isArray(controls)||controls.length!==2||!controls.every(c=>
        c&&Number.isFinite(c.yaw)&&Number.isFinite(c.pitch)&&
        (c.turn===undefined||(Number.isFinite(c.turn)&&c.turn>=0&&c.turn<=1))))
      throw TypeError('Expected two foot poses with yaw, pitch and optional turn in [0,1]');
    const swap=mirror?1:0;
    for(let i=0;i<2;i++){
      const k=i^swap,leg=f.legs[k],foot=f.feet[k],id=k?'right':'left';
      const {yaw,pitch,kneel=false,turn}=controls[i];
      const h=max(0,-foot.ankle[1]-m.sole);
      const direction=(a,b)=>unit(a[0]-b[0],a[1]-b[1]);
      // In the kneel the trailing instep rests on the floor. In the air
      // release the planted orientation as the leg extends, before the hold.
      const amount=turn??(kneel?1:ease(h,3,68));
      const geometry=shape(mirror?-yaw:yaw,pitch,k?-1:1,direction(foot.ankle,leg.joint),h,amount);
      const surface=footwear==='shoes'?fitSlipper(geometry):geometry;
      const drop=surface.contact[1]+edge;
      const lift=drop-m.sole;
      const mix=1-ease(h,0,75);
      const ankle=[foot.ankle[0],-max(drop,h+m.sole+lift*mix)];
      const joint=leg.joint.slice();
      if(!kneel)joint[1]+=.36*(ankle[1]-foot.ankle[1]);
      const bone=projectedLimb(leg.origin,joint,ankle,m.thigh,m.shin);
      f.pose[id+'Thigh']=bone.upper;f.pose[id+'Shin']=bone.lower;
      leg.joint=joint;leg.end=ankle;
      const axis=direction(ankle,joint);
      const length=hypot(ankle[0]-joint[0],ankle[1]-joint[1]);
      const cuff=disk(add([0,0],axis,-(length*28/m.shin+3)),10.5);
      Object.assign(foot,surface,{ankle,cuff,footwear,sourceSide:i});
    }
    f.near=near^swap;
    return f;
  }
  function rig(c,skin){
    const slots=root.ShuyuActorMotion.slots;
    const legs=['left','right'].map(name=>create(c,slots.filter(v=>v.id===name+'Thigh'||v.id===name+'Shin'),skin));
    const torso=create(c,slots.filter(v=>!/(Thigh|Shin|Foot)$/.test(v.id)),skin);
    return {render(f){
      for(const k of [1-f.near,f.near]){
        draw(c,f.feet[k]);legs[k].render(f.pose);
      }
      torso.render(f.pose);
    }};
  }
  root.ShuyuMathFeet=Object.freeze({fit,rig,shin});
})(globalThis);
