// Bind a mathematical character to a reusable motion track. Public targets
// and sampled joints use stage pixels, independent of drawing direction.
(function(root){
  'use strict';
  const {driver,slots}=root.ShuyuActorMotion;
  const {model}=root.ShuyuMathModel;
  function create(ctx,{design={},skin,wardrobe,cues,walk,blinks,rigFactory}={}){
    const m=model(design);
    const parts=skin||root.ShuyuMathSkin.make(m,wardrobe);
    if(rigFactory!==undefined&&typeof rigFactory!=='function')throw TypeError('Expected a rig factory');
    const rig=rigFactory?rigFactory(ctx,parts,m):root.ShuyuSpriteRig.create(ctx,slots,parts);
    let act=driver(m,cues,{walk,blinks});
    function sample(t,{x=0,ground=0,scale=1,facing=1,target,look=target}={}){
      if(![x,ground,scale].every(Number.isFinite)||scale<=0||![1,-1].includes(facing))
        throw TypeError('Invalid placement');
      const toLocal=p=>{
        if(p===undefined)return;
        if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite))throw TypeError('Expected a stage point');
        return [(p[0]-x)*facing/scale,(p[1]-ground)/scale];
      };
      const stage=([a,b])=>[x+scale*facing*a,ground+scale*b];
      const state=act(t,{target:toLocal(target),look:toLocal(look)});
      const bone=r=>({origin:stage(r.origin),joint:stage(r.joint),end:stage(r.end)});
      const arms=state.arms.map(r=>({...bone(r),tip:stage(r.tip),contact:r.contact,
        error:r.error===null?null:r.error*scale}));
      const legs=state.legs.map((r,i)=>({...bone(r),support:state.feet[i].support}));
      return {x,ground,scale,facing,arms,legs,neck:stage(state.neck),hip:stage(state.hip),pose:state.pose};
    }
    function render(t,placement){
      const frame=sample(t,placement);
      ctx.save();
      try{
        ctx.translate(frame.x,frame.ground);
        ctx.scale(frame.scale*frame.facing,frame.scale);
        rig.render(frame.pose);
      }finally{ctx.restore()}
      return frame;
    }
    return {model:m,skin:parts,rig,render,sample,
      play(track,options){act=driver(m,track,options)},
      landmarks(frames,options){
        if(!root.ShuyuLandmarks)throw Error('Load landmarks.js before playing tracked poses');
        const {at,start,end}=root.ShuyuLandmarks.compile(m,frames,options);
        act=at;
        return {start,end};
      },
      dance(moves,options){
        if(!root.ShuyuDance)throw Error('Load dance.js before playing a dance');
        const track=root.ShuyuDance.compile(m,moves,options);
        act=track.at;
        return track.duration;
      }};
  }
  root.ShuyuMathActor={create,model,driver};
})(globalThis);
