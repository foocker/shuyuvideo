/* Deterministic cut-out rig. Kontra owns sprite transforms, attachment hierarchy,
   texture frames and painting. Film time is the only clock. Units: pixels, radians. */
(function(root) {
  'use strict';
  const {cos,sin,atan2,hypot,acos,min,max}=Math;
  function advance([x,y],a,d) { return [x+d*cos(a),y+d*sin(a)]; }
  function angle([x,y],[u,v]) { return atan2(v-y,u-x); }
  function solve(base,target,upper,lower,side=1) {
    if (![...base,...target,upper,lower].every(Number.isFinite) || !(upper>0&&lower>0) ||
        ![1,-1].includes(side) || base.length!==2 || target.length!==2) throw TypeError('Invalid IK chain');
    const span=hypot(target[0]-base[0],target[1]-base[1]);
    const d=min(upper+lower,max(1e-8,Math.abs(upper-lower),span));
    const bend=acos(min(1,max(-1,(upper*upper+d*d-lower*lower)/(2*d*upper))));
    const dir=angle(base,target),a=dir+side*bend,joint=advance(base,a,upper);
    const b=angle(joint,advance(base,dir,d)),end=advance(joint,b,lower);
    return {a,b,joint,end,error:hypot(target[0]-end[0],target[1]-end[1])};
  }
  // A hand-drawn bend in the image plane. Unlike solve(), both elbow and wrist
  // are authored points. Project each +Y texture independently, keeping its width
  // and the child coordinate system intact. Palm rotation is in actor space.
  function projectedLimb(origin,joint,end,upper,lower,palm=0) {
    if (![origin,joint,end].every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))||
        ![upper,lower,palm].every(Number.isFinite)||upper<=0||lower<=0)
      throw TypeError('Invalid projected limb');
    const span=(p,q)=>hypot(p[0]-q[0],p[1]-q[1]);
    const u=span(origin,joint),v=span(joint,end);
    if (!(u>0&&v>0))throw RangeError('Coincident limb points need a separate pose');
    const a=angle(origin,joint)-Math.PI/2,b=angle(joint,end)-Math.PI/2;
    return {
      upper:{x:origin[0],y:origin[1],angle:a,lengthScale:u/upper},
      lower:{y:u,angle:b-a,lengthScale:v/lower},
      hand:{y:v,angle:palm-b}
    };
  }
  // Cubic tracks with shared endpoint velocities. Keep extrema and intentional holds.
  function curve(rows){
    if (!Array.isArray(rows)||!rows.length||rows.some((r,i)=>!Array.isArray(r)||r.length<2||
        r.length!==rows[0].length||!r.every(Number.isFinite)||i&&r[0]<=rows[i-1][0]))
      throw TypeError('Expected ascending [time,...channels] rows');
    const slope=(i,k)=>(rows[i+1][k]-rows[i][k])/(rows[i+1][0]-rows[i][0]);
    const slopes=rows.map((r,i)=>r.map((_,k)=>{
      if(!i||i===rows.length-1)return 0;
      const a=slope(i-1,k),b=slope(i,k);
      return a*b>0?2*a*b/(a+b):0;
    }));
    return t=>{
      if(!Number.isFinite(t))throw TypeError('Expected absolute seconds');
      const i=rows.findIndex(r=>t<=r[0]);
      if(i<=0)return rows[i===0?0:rows.length-1].slice(1);
      const a=rows[i-1],b=rows[i],h=b[0]-a[0],u=(t-a[0])/h,v=1-u;
      return b.slice(1).map((y,j)=>{
        const k=j+1;
        return a[k]*v*v*(1+2*u)+y*u*u*(1+2*v)+h*u*v*(v*slopes[i-1][k]-u*slopes[i][k]);
      });
    };
  }
  // A frame may be a decoded PNG or a canvas. Frames read left to right, then down.
  function sheet(image,options={}) {
    const {frameWidth=image.width,frameHeight=image.height,density=1,pivot=[0,0]}=options;
    if(![frameWidth,frameHeight,image.width,image.height].every(n=>Number.isInteger(n)&&n>0)||
       image.width%frameWidth||image.height%frameHeight||!Number.isFinite(density)||density<=0||
       pivot.length!==2||!pivot.every(Number.isFinite))throw TypeError('Invalid sprite sheet or pivot');
    const frames=image.width/frameWidth*(image.height/frameHeight);
    const animations=Object.fromEntries(Array.from({length:frames},(_,i)=>['f'+i,{frames:[i],frameRate:1}]));
    const {animations:clips}=root.kontra.SpriteSheet({image,frameWidth,frameHeight,animations});
    return {clips,pivot,width:frameWidth/density,height:frameHeight/density,frames};
  }
  // Generate once per skin, at export resolution. Actors can share the same textures.
  function paint([x,y,w,h],draw,frames=1,density=2){
    const image=document.createElement('canvas');
    image.width=w*frames*density;image.height=h*density;
    const c=image.getContext('2d');
    c.scale(density,density);c.lineJoin='round';c.lineCap='round';
    for(let i=0;i<frames;i++){
      c.save();c.translate(w*i,0);c.beginPath();c.rect(0,0,w,h);c.clip();
      c.translate(-x,-y);draw(c,i);c.restore();
    }
    return sheet(image,{frameWidth:w*density,density,pivot:[-x,-y]});
  }
  function create(context,slots,skin) {
    if(!root.kontra?.Sprite)throw Error('Load kontra.min.js first');
    const nodes=new Map(),stage=root.kontra.Sprite({context});
    for(const {id,parent,texture=id} of slots){
      if(!id||nodes.has(id)||parent&&!nodes.has(parent))throw Error('Check slot or parent: '+id);
      const p=skin[texture];
      if(!p)throw Error('Missing texture: '+texture);
      const {width,height,pivot:[x,y],clips}=p;
      const sprite=root.kontra.Sprite({context,width,height,anchor:{x:x/width,y:y/height},animations:clips});
      (parent?nodes.get(parent).sprite:stage).addChild(sprite);
      nodes.set(id,{sprite,parent,height,frames:p.frames});
    }
    function render(pose) {
      for(const [id,{sprite,parent,height,frames}] of nodes){
        const {x=0,y=0,angle=0,frame=0,opacity=1,lengthScale=1}=pose[id]||{};
        if(![x,y,angle,opacity,lengthScale].every(Number.isFinite)||lengthScale<=0||opacity<0||opacity>1||
            !Number.isInteger(frame)||frame<0||frame>=frames)
          throw RangeError('Invalid pose: '+id);
        sprite.x=x;sprite.y=y;sprite.rotation=angle;
        sprite.height=height*lengthScale;
        sprite.opacity=(parent?nodes.get(parent).sprite.opacity:context.globalAlpha)*opacity;
        sprite.currentAnimation=sprite.animations['f'+frame];
      }
      stage.render();
    }
    return {render,world(id,x=0,y=0){
      const {x:u,y:v,rotation:a}=nodes.get(id).sprite.world;
      return [u+x*cos(a)-y*sin(a),v+x*sin(a)+y*cos(a)];
    }};
  }
  root.ShuyuSpriteRig={advance,angle,solve,projectedLimb,curve,sheet,paint,create};
})(globalThis);
