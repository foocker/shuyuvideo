// Retarget a cleaned 2-D performance to any two-arm ShuyuMathModel.
// Coordinates are screen-left first, +Y down. The floor is zero at the sole.
// Hip/knees/ankles share the same stage origin in units of one thigh.
// Arm vectors are relative to their parent in units of that bone's length.
// Palm, head and torso angles are absolute (+Y for hands, vertical for body).
(function(root){
  'use strict';
  const {PI,sin,cos,atan2,hypot,max,min,round}=Math;
  const {projectedLimb,curve,advance,solve}=root.ShuyuSpriteRig;
  const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
  const clamp=(x,a,b)=>max(a,min(b,x));
  const near=(a,b)=>a+atan2(sin(b-a),cos(b-a));

  function compile(m,frames,{mirror=false,blinks=[]}={}){
    if(!Array.isArray(frames)||!frames.length||!Array.isArray(blinks)||!blinks.every(Number.isFinite))
      throw TypeError('Expected landmark frames and blink times');
    const sign=mirror?-1:1,angles=[];
    const rows=frames.map(({t,hip,lean,tilt,gaze=[0,0],sides,join=0})=>{
      if(![hip,gaze].every(point)||![t,lean,tilt,join].every(Number.isFinite)||join<0||join>1||
        !Array.isArray(sides)||sides.length!==2)throw TypeError('Invalid body landmarks');
      const row=[t,...hip,lean,tilt,...gaze,join];
      for(const [k,{upper,lower,palm,open=14,knee,ankle,roll=0}] of sides.entries()){
        if(![upper,lower,knee,ankle].every(point)||![palm,open,roll].every(Number.isFinite)||
            open<0||open>28||ankle[1]>0)throw TypeError('Invalid limb landmarks');
        // Unwrap before fitting. A wrist crossing the angle cut must not spin.
        angles[k]=angles[k]===undefined?palm:near(angles[k],palm);
        row.push(...upper,...lower,angles[k],open,...knee,...ankle,roll);
      }
      return row;
    });
    const sample=curve(rows);
    const floor=(x,y)=>[sign*x*m.thigh,y*m.thigh-m.sole];
    const segment=(a,dx,dy,len)=>{
      const r=hypot(dx,dy);
      if(r<1e-6)return [a[0],a[1]+len*.08];
      const scale=clamp(r,.08,1)*len/r;
      return [a[0]+dx*scale,a[1]+dy*scale];
    };
    function at(t){
      const [x,y,lean0,tilt0,gx,gy,join,...limbs]=sample(t);
      const lean=sign*lean0,tilt=sign*tilt0,hip=floor(x,y);
      const neck=advance(hip,lean-PI/2,m.torso);
      const blink=blinks.reduce((v,s)=>max(v,1-Math.abs(t-s)/.115),0);
      const pose={body:{x:neck[0],y:neck[1],angle:lean},head:{angle:tilt-lean},
        eyes:{x:sign*clamp(gx,-1,1)*3.8*m.head,y:clamp(gy,-1,1)*3*m.head,frame:round(8*blink)},
        brows:{y:gy*2*m.head}};
      const arms=[],legs=[],feet=[];
      for(let k=0;k<2;k++){
        const side=2*k-1,id=k?'right':'left';
        const [ax,ay,bx,by,palm0,open,kx,ky,fx,fy,roll]=limbs.slice((mirror?1-k:k)*11);
        const pelvis=[hip[0]+side*m.hip,hip[1]],knee=floor(kx,ky),ankle=floor(fx,fy);
        const support=fy>=-1e-6,shoe=support?0:sign*roll;
        const leg=projectedLimb(pelvis,knee,ankle,m.thigh,m.shin,shoe);
        legs.push({origin:pelvis,joint:knee,end:ankle});
        feet.push({ankle,support,roll:shoe});
        pose[id+'Thigh']=leg.upper;pose[id+'Shin']=leg.lower;pose[id+'Foot']=leg.hand;
        const origin=[neck[0]+side*m.shoulders*cos(lean)-m.shoulderY*sin(lean),
          neck[1]+side*m.shoulders*sin(lean)+m.shoulderY*cos(lean)];
        let joint=segment(origin,sign*ax,ay,m.upper);
        let end=segment(joint,sign*bx,by,m.lower),palm=sign*palm0;
        if(join){
          // A shared hand target must survive different shoulder widths.
          const target=[neck[0]+side*14*m.hand,neck[1]-m.head*151];
          const ik=solve(origin,target,m.upper,m.lower,side);
          const blend=(a,b)=>a.map((v,i)=>v+(b[i]-v)*join);
          joint=blend(joint,ik.joint);end=blend(end,ik.end);
          palm+=join*(near(palm,side*(PI-.23))-palm);
        }
        const bone=projectedLimb(origin,joint,end,m.upper,m.lower,palm);
        pose[id+'Upper']=bone.upper;pose[id+'Lower']=bone.lower;
        pose[id+'Hand']={...bone.hand,frame:round(open)};
        arms.push({origin,joint,end,palm,tip:advance(end,palm+PI/2,m.finger),contact:false,error:null});
      }
      return {pose,arms,legs,feet,hip,neck};
    }
    return {at,start:rows[0][0],end:rows[rows.length-1][0]};
  }
  root.ShuyuLandmarks=Object.freeze({compile});
})(globalThis);
