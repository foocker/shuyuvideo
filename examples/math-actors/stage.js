(function(root){
  'use strict';
  const cues=[
    {at:0,pose:'rest'}, {at:2.35,pose:'present',over:.76},
    ...ShuyuActorMotion.clip('insist',{start:2.94}),
    ...ShuyuActorMotion.clip('puzzle',{start:5.1}),
    {at:9.12,pose:'point',over:.8},
    {at:10.94,pose:'wave',over:.64}, {at:11.95,pose:'rest',over:.72}
  ];
  const walk={start:0,end:1.62,from:-92,steps:4};
  function target(m,t){
    const f=ShuyuLineArt.ease(t,9.14,10.27),a=f*Math.PI*2;
    return [m.shoulders+m.upper*1.77+28*Math.cos(a),
      -m.sole-1.89*m.thigh-m.torso+m.shoulderY-24+28*Math.sin(a)];
  }
  function drawTarget(ctx,m,t,position){
    if(t<8.04||t>10.99)return;
    const [x,y]=target(m,t),[first,v]=target(m,9.12);
    ctx.save();
    ctx.translate(position.x,position.ground);
    ctx.scale(position.scale*(position.facing||1),position.scale);
    ctx.globalAlpha=ShuyuLineArt.ease(t,8.04,8.41)-ShuyuLineArt.ease(t,10.44,10.99);
    ctx.lineWidth=2.7;ctx.strokeStyle=m.spec.accent;ctx.fillStyle=m.spec.accent;
    ctx.beginPath();ctx.arc(first-28,v,28,0,Math.PI*2*ShuyuLineArt.ease(t,9.14,10.27));ctx.stroke();
    ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }
  function place(m,t,pos){
    const [x,y]=target(m,t);
    return {...pos,target:[pos.x+x*pos.scale*(pos.facing||1),pos.ground+y*pos.scale]};
  }
  function create(canvas){
    const ctx=canvas.getContext('2d');
    const cast=Object.keys(ShuyuMathModel.presets).map(preset=>
      ShuyuMathActor.create(ctx,{design:{preset},cues,walk}));
    const paper=ShuyuLineArt.create(ctx).sky(1920,1080,33,0);
    return t=>{
      ctx.drawImage(paper,0,0);
      ctx.strokeStyle='#767674';ctx.lineWidth=1.5;
      ctx.beginPath();ctx.moveTo(73,935);ctx.lineTo(1847,935);ctx.stroke();
      const off=t>=12?3:0;
      t-=off?12:0;
      cast.slice(off,off+3).forEach((actor,k)=>{
        const pos={x:327+612*k,ground:935,scale:1.135};
        actor.render(t,place(actor.model,t,pos));
        drawTarget(ctx,actor.model,t,pos);
      });
    };
  }
  root.MathStage={cues,walk,create,target,place,drawTarget};
})(globalThis);
