/* Eight-count dances for ShuyuMathModel. The clock is in seconds, the score in
   beats, foot placement in thigh lengths. All phrases finish with planted feet. */
(function(root){
  'use strict';
  const {PI,sin,cos,min,max}=Math;
  const clamp=x=>min(1,max(0,x));
  const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
  const arm=(a,b,x,y,turn,shape=1)=>({elbow:[a,b],wrist:[x,y],turn,shape});
  const hands={
    wing:arm(.97,.18,1.90,.02,1.85), sky:arm(.63,-.73,1.06,-1.57,2.86),
    low:arm(.67,.71,1.26,1.44,.51), up:arm(.47,-.86,.34,-1.79,3.35),
    curl:arm(.91,.31,.47,-.45,3.84,.14), flex:arm(.94,-.18,.86,-1.08,3.15,.05),
    in:arm(.36,.91,-.48,1.25,-1.37,.22), cross:arm(.12,.94,-.72,.52,-1.96,.24),
    clap:arm(.49,.84,-.32,.39,-2.58), punch:arm(.89,.35,1.77,.06,1.84,0),
    drop:arm(.92,-.21,1.58,.41,.35,.92), jet:arm(.87,-.44,1.68,-.93,2.21,2),
    loose:arm(.38,.89,.89,1.66,.81,.56), swing:arm(.67,.7,.13,1.47,-.99,.33),
    gather:arm(.32,.93,-.34,1.73,-.66,.74), reach:arm(.11,.98,.04,1.93,.02,.86),
    folded:arm(.21,.76,-.37,.58,-3.12,.84), shelter:arm(.79,-.55,.23,-1.31,-2.21,.74),
    scoop:arm(.6,.73,-.19,.88,-1.91,.83), beat:arm(.57,.74,-.14,1.32,-.65,0),
    antler:arm(.99,-.02,1.28,-.88,2.96,1), hooked:arm(.87,-.29,1.02,.54,-.14,.34),
    lift:arm(.92,.1,.41,-.71,-2.66,.92), bend:arm(.34,-.88,1.11,-1.32,1.76,.6),
    fan:arm(.77,.55,1.66,.57,1.21,1), close:arm(.24,.88,-.66,.15,-1.97,.76)
  };
  // Upper-body arrivals: [beat, left, right, lean, head angle, transition beats].
  // Foot strokes: [side, lift beat, plant beat, lateral arc, height, landing offset, roll].
  // Hops: [takeoff beat, flight beats, peak height, foot spread, tuck].
  const score={
    stamp:{
      arms:[[.6,'curl','chest',-.08,-.2],[1.13,'beat','hip',.25,.22,.53],[1.72,'chest','curl',.02,.11],
        [2.12,'hip','beat',-.25,-.25],[2.96,'flex','flex',0,.02],[3.6,'beat','beat',.02,.24],
        [4.55,'scoop','curl',-.16,-.16],[5.14,'hip','beat',-.37,-.25],[5.64,'flex','cross',.09,.18],
        [6.12,'beat','chest',.28,.33],[7.2,'antler','antler',.04,-.07,1.08],[8,'beat','beat',0,.09]],
      steps:[[-1,.03,1,-.17,.83,-.33],[1,1.03,2,.17,.86,.33],[-1,2.37,3.45,-.25,.73,-.33],
        [1,4,5,.23,.87,0],[-1,5.05,6,-.24,.78,0],[1,6.77,7.95,-.08,.94]],
      dips:[[1.14,.36],[2.13,.37],[3.67,.52,.61],[5.13,.4],[6.12,.39],[8,.48,.5]]
    },
    offering:{
      arms:[[1.6,'gather','gather',-.38,-.31,1.6],[2.61,'scoop','scoop',-.06,.13,1.01],
        [3.5,'folded','folded',.04,.1],[4.28,'folded','folded',.13,.18],
        [5.6,'lift','lift',0,-.16,1.32],[6.54,'shelter','shelter',-.06,-.2],[8,'sky','sky',0,0,1.46]],
      steps:[[-1,.2,1.42,-.14,.28,-.49],[-1,4.35,5.87,-.05,.48]],
      dips:[[1.69,.75,1.62],[4.19,.27,.8],[7.89,.08]]
    },
    wings:{
      arms:[[1.23,'fan','fan',-.18,.09,1.23],[2.03,'hooked','hooked',-.39,-.24],
        [3.19,'bend','wing',-.18,-.21,1.16],[4.38,'wing','bend',.2,.32,1.19],
        [5.32,'drop','drop',.34,.07],[6.12,'antler','antler',-.01,-.13],
        [6.96,'hooked','hooked',-.13,.1],[7.97,'wing','wing',0,0,1.01]],
      steps:[[1,.11,3.69,.62,.9,0,.85],[-1,3.83,5.67,-.69,.73,0,.79]],hops:[[6.31,1.32,.55,.2,.61]],
      dips:[[3.8,.31,.58]]
    },
    sun:{
      arms:[[1.07,'low','scoop',-.33,-.24,1.07],[2.14,'wing','curl',-.41,-.2,1.07],
        [3.15,'sky','lift',-.32,.04,1.01],[4.05,'shelter','shelter',0,.06],
        [5.16,'lift','sky',.32,.25,1.11],[6.11,'curl','wing',.41,.14],[7.11,'scoop','low',.33,.26,1],
        [8,'folded','folded',.01,-.08]],dips:[[.76,.36,1.2],[6.99,.38,1.01]],
      steps:[[-1,.02,1.12,-.31,.43,-.48],[1,2.8,4,.14,.38,.48],[-1,4.08,5.31,-.14,.34],[1,6.81,7.98,.07,.47]]
    },
    weave:{
      arms:[[.79,'close','hip',.22,.18],[1.61,'wing','close',-.23,-.13],[2.54,'close','wing',.21,.22],
        [3.43,'hip','close',-.21,-.23],[4.25,'cross','cross',.04,.09],
        [5.77,'flex','hooked',.21,.28,1.52],[6.59,'hooked','flex',-.24,-.27],[7.87,'fan','fan',0,.13,1.28]],
      steps:[[1,.04,.8,-.64,.49],[-1,.85,1.6,.57,.51],[1,1.69,2.52,-.56,.43],[-1,2.67,3.56,.59,.46],
        [1,4.4,5.81,-.65,.87,0,.64],[-1,5.91,7.32,.65,.87,0,.64]],
      dips:[[.92,.13],[2.64,.13],[4,.35,.59],[7.56,.23]]
    },
    crane:{
      arms:[[1.24,'scoop','fan',.18,.12,1.24],[2.43,'sky','hooked',-.09,-.21,1.19],
        [4.3,'up','wing',-.3,-.28,1.87],[5.2,'shelter','fan',-.25,-.18],
        [6.55,'drop','low',.2,.12,1.35],[7.98,'folded','folded',0,.1,1.43]],
      steps:[[1,.6,6.62,-.27,1.21,0,.88],[-1,6.79,7.95,-.28,.48]],dips:[[.56,.27,.55],[6.76,.42,.75]]
    },
    harvest:{
      arms:[[.85,'chest','reach',.48,.26],[1.92,'gather','scoop',.32,.19,1.07],
        [3.08,'fan','close',-.49,-.32,1.16],[4.18,'reach','chest',-.48,-.21,1.1],
        [5.17,'scoop','gather',-.32,-.15,.99],[6.24,'close','fan',.49,.31,1.07],
        [7.1,'scoop','scoop',.12,.15],[8,'offer','offer',0,-.16]],
      steps:[[1,.05,.9,.2,.28,.61],[-1,2.15,3.34,-.12,.29,-.61],[1,4.7,5.96,.11,.45],[-1,6.48,7.68,-.1,.38]],
      dips:[[1.17,.67,1.12],[4.32,.7,1.12],[7,.25,.72]]
    },
    vault:{
      arms:[[1.1,'low','low',.11,.14,1.1],[1.89,'antler','up',-.21,-.23],
        [2.87,'cross','hip',-.16,.07],[3.52,'beat','beat',.13,.26],
        [4.43,'up','antler',.24,.19],[5.29,'hip','cross',.12,-.08],
        [6.18,'in','in',-.07,.16],[7,'sky','sky',0,-.15],[8,'gather','gather',0,.16]],
      hops:[[1.28,1.27,.53,.5,.38],[3.77,1.24,.57,.22,.62],[6.31,1.35,.64,.58,.4]]
    },
    listen:{
      arms:[[1.3,'ear','hip',-.43,-.43,1.3],[2.13,'ear','reach',-.51,-.46],[3.42,'close','ear',.26,.35,1.29],
        [4.53,'gather','ear',.43,.37,1.11],[5.66,'scoop','scoop',.18,.13,1.13],
        [6.61,'folded','folded',0,.18],[8,'shelter','shelter',.02,-.17,1.39]],
      steps:[[-1,.05,1.26,-.15,.3,-.45],[1,2.27,3.34,.26,.4,.34],[-1,4.84,5.92,-.04,.41],[1,6.02,7.32,.1,.35]],
      dips:[[1.86,.58,1.6],[4.48,.63,1.33],[6.54,.26,.81]]
    },
    pulse:{
      arms:[[.76,'chest','flex',.13,.25],[1.25,'flex','chest',-.13,-.14],[1.76,'chest','flex',.14,.16],
        [2.58,'beat','beat',.01,.29],[3.54,'antler','hip',-.25,-.17],[4.41,'hip','antler',.21,.23],
        [5.1,'flex','chest',-.11,.13],[5.69,'chest','flex',.14,-.15],[6.48,'cross','cross',.06,.2],
        [7.34,'flex','flex',0,-.17],[8,'chest','chest',-.08,.05]],
      steps:[[-1,.07,.91,-.15,.29],[1,.97,1.79,.13,.31],[-1,2.44,3.62,-.18,.55],[1,3.7,4.67,.19,.6],
        [-1,4.79,5.58,-.13,.46],[1,5.65,6.58,.15,.38]],dips:[[2.66,.44,.54],[4.78,.2],[6.59,.39],[7.89,.26]]
    },
    flame:{
      arms:[[1,'folded','folded',.13,.24],[1.9,'lift','hip',-.22,-.21],[2.86,'bend','lift',-.21,-.12],
        [3.92,'curl','up',.23,.26,1.06],[4.88,'up','shelter',-.22,-.24],
        [5.95,'shelter','up',.21,.17,1.07],[7,'up','up',0,-.09,1.05],[8,'antler','antler',.06,-.14,1]],
      steps:[[1,1.1,2.8,.29,.37],[-1,3.06,4.18,-.34,.45],[1,4.38,5.39,.41,.43],[-1,5.58,6.81,-.29,.52]],
      dips:[[.85,.63,1.22],[2.93,.23,.55],[4.29,.17],[6.87,.27,.51]]
    },
    rain:{
      arms:[[1.45,'up','up',0,-.13,1.45],[2.47,'bend','bend',-.13,.04,1.02],
        [3.36,'hooked','hooked',.07,.22],[4.56,'reach','reach',.02,.12,1.2],
        [5.78,'scoop','scoop',-.12,-.15,1.22],[6.73,'folded','folded',.01,.11],[8,'folded','folded',0,.02,1.27]],
      dips:[[.15,.16,.65],[4.58,.79,1.52],[7.68,.34,1.25]]
    },
    lock:{
      arms:[[.85,'chest','chest',-.09,.11],[1.56,'brace','brace',.035,-.06],[2,'hip','hip',0,-.11],
        [3,'hip','hip',.17,.1],[4,'hip','hip',-.17,-.11],[5.12,'ear','ear',.03,.16,1.02],
        [6.17,'ear','ear',-.08,-.14],[7.06,'offer','offer',.12,-.15],[8,'low','low',0,.02]],
      steps:[[-1,2.06,3.03,-.5,.46],[1,3.1,4.15,.5,.45],[-1,6,7.1,-.55,.43]],
      dips:[[1.88,.21],[3.98,.26],[5.89,.19],[7.73,.19]]
    },
    flick:{
      arms:[[.72,'hip','curl',-.14,-.1],[1.72,'jet','low',-.18,-.12],[2.8,'hip','hip',0,.13],
        [3.65,'low','jet',.18,.1],[4.75,'curl','curl',.02,.16],[5.54,'sky','wing',-.14,-.19],
        [6.62,'wing','sky',.14,.19],[7.87,'in','in',0,.05]],
      steps:[[1,.85,2.55,1.29,1.11,0,-.53],[-1,2.88,4.58,-1.29,1.11,0,-.53],
        [1,5,6.04,.89,.76,0,-.41],[-1,6.1,7.18,-.89,.76,0,-.41]],
      dips:[[.64,.2],[2.66,.2],[4.71,.22],[7.63,.24]]
    },
    arc:{
      arms:[[1.32,'wing','low',.08,-.1,1.32],[2.64,'sky','wing',.22,-.21,1.32],
        [4.04,'up','up',.02,-.03,1.4],[5.28,'wing','sky',-.22,.21,1.24],
        [6.65,'low','wing',-.08,.13,1.37],[8,'swing','swing',.02,-.06,1.35]],
      steps:[[-1,.28,3.76,-.92,.49,0,.65],[1,4.25,7.72,.92,.49,0,.65]],
      dips:[[.45,.24,.72],[4,.18,.61],[7.6,.24,.7]]
    },
    star:{
      arms:[[.8,'cross','cross',0,.18],[1.7,'sky','sky',.02,-.1],[2.7,'low','low',.11,.12],
        [3.62,'wing','wing',-.11,-.07],[4.76,'in','in',0,.15],[5.54,'sky','sky',0,-.09],
        [6.68,'hip','hip',0,.14],[7.7,'jet','jet',0,-.06]],
      hops:[[1.12,1.08,.44,.76,.16],[3.11,1.04,.37,.21,.5],[5.03,1.06,.45,.79,.11],[7.11,.79,.26,.41,.22]]
    },
    slide:{
      arms:[[.9,'swing','punch',.19,.08],[1.79,'cross','hip',.05,-.13],[2.84,'low','jet',.21,.08],
        [3.83,'hip','curl',.02,.2],[4.86,'punch','swing',-.19,-.08],[5.75,'hip','cross',-.05,.13],
        [6.78,'jet','low',-.21,-.08],[7.93,'hip','hip',0,-.12]],
      steps:[[1,.1,.94,.12,.29,.72],[-1,1,1.88,.05,.22,.72],[1,2,2.85,.1,.29,1.42],[-1,2.91,3.81,.04,.23,1.42],
        [-1,4,4.87,-.12,.3,.72],[1,4.96,5.8,-.07,.23,.72],[-1,5.94,6.79,-.16,.26,0],[1,6.95,7.92,-.05,.27,0]],
      dips:[[1,.14],[2,.16],[3,.17],[4,.26],[5,.14],[6,.16],[7,.17],[7.94,.16]]
    },
    cross:{
      arms:[[1,'wing','drop',.09,.18],[2,'clap','clap',-.1,-.04],[3,'drop','wing',-.09,-.18],
        [4,'clap','clap',.1,.04],[5.36,'flex','hip',-.24,-.03,1.22],[6.65,'hip','flex',.24,.05,1.21],
        [7.93,'wing','wing',0,.04,1.21]],
      steps:[[1,.09,1.83,-.57,.64,0,.23],[-1,2.07,3.83,.57,.64,0,.23],
        [1,4.16,5.87,-.62,.94,0,.31],[-1,5.98,7.61,.62,.94,0,.31]],
      dips:[[2,.24],[4,.24],[5.97,.16],[7.78,.22]]
    },
    ripple:{
      arms:[[.96,'drop','rest',-.16,-.06],[1.82,'wing','swing',-.2,-.23],[2.92,'sky','drop',-.06,.15],
        [3.92,'up','wing',.15,.28],[5,'sky','sky',.11,-.1],[5.92,'drop','up',-.18,-.22],
        [6.92,'low','wing',-.21,.02],[7.96,'rest','drop',.01,.18]],
      steps:[[1,1.05,2.85,.68,.49],[-1,3.02,4.9,-.73,.59],[1,5.42,7.95,.83,.54]],
      dips:[[.7,.27],[3.22,.16],[5.34,.2],[7.65,.29]]
    },
    shuffle:{
      arms:[[.65,'curl','in',-.11,.12],[1.22,'in','curl',.08,-.12],[2,'curl','in',-.1,.1],
        [2.95,'wing','hip',-.19,-.14],[3.85,'hip','wing',.19,.14],[4.61,'in','curl',.09,-.12],
        [5.27,'curl','in',-.11,.12],[6.04,'in','curl',.14,.1],[6.9,'flex','flex',0,.13],[7.87,'hip','hip',0,-.08]],
      steps:[[1,.26,.93,.16,.5],[-1,.98,1.55,-.18,.47],[1,1.61,2.3,.19,.51],
        [-1,2.42,3.3,-.52,.52],[1,3.38,4.18,.52,.49],[-1,4.24,4.87,-.16,.46],
        [1,4.92,5.56,.18,.47],[-1,5.6,6.3,-.21,.54]],hops:[[6.66,.83,.29,.31,.42]]
    },
    swing:{
      arms:[[.9,'swing','low',.21,.1],[1.89,'cross','wing',.29,-.15],[2.72,'loose','in',-.08,.19],
        [3.84,'wing','cross',-.29,.15],[4.81,'curl','curl',0,-.19],[5.72,'punch','low',-.2,-.08],
        [6.79,'low','punch',.2,.08],[7.95,'swing','swing',.03,-.16]],
      steps:[[-1,.68,2.4,-.72,.47],[1,2.6,4.31,.72,.47],[-1,5.22,6.09,-.48,.62],[1,6.25,7.32,.48,.62]],
      dips:[[.66,.32],[2.67,.35],[4.61,.34],[6.13,.25],[7.95,.24]]
    },
    spring:{
      arms:[[.88,'in','hip',.12,-.13],[1.73,'sky','low',-.17,.08],[2.91,'hip','in',-.12,.13],
        [3.7,'low','sky',.17,-.08],[4.8,'cross','cross',0,.14],[6.16,'up','up',0,-.15,1.05],
        [7.1,'wing','wing',0,.15],[8,'low','low',0,-.04]],
      hops:[[1.2,.95,.35,.32,.57],[3.2,.95,.35,.32,.57],[5.53,1.19,.58,.2,.11]],
      dips:[[7.12,.17]]
    },
    bow:{
      arms:[[1,'wing','wing',.04,-.1],[2,'chest','wing',-.11,-.16],[3.58,'chest','offer',-.45,.57,1.58],
        [4.76,'chest','offer',-.44,.54],[6.18,'hip','wing',-.14,-.1,1.42],[7.24,'hip','sky',-.09,-.12,1.06],
        [8,'hip','sky',-.09,-.12]],dips:[[1.96,.12],[4.12,.44,1.8]]
    }
  };
  function compile(m,phrases,{bpm=120,mirror=false,blinks,startPose='rest',footwork}={}){
    if(footwork!==undefined&&typeof footwork!=='function')throw TypeError('Expected a footwork function');
    if(!Array.isArray(phrases)||!phrases.length||!(Number.isFinite(bpm)&&bpm>0))
      throw TypeError('Expected at least one phrase and positive bpm');
    const seconds=60/bpm,steps=[],hops=[],dips=[],cues=[{at:0,pose:'rest'}];
    cues[0].pose=startPose;
    const land=[0,0];
    phrases.forEach((entry,i)=>{
      const {move,reverse=false}=typeof entry==='string'?{move:entry}:entry;
      if(!Object.hasOwn(score,move))throw TypeError('Unknown dance: '+move);
      const p=score[move],dir=!!reverse!==!!mirror?-1:1,start=i*8;
      for(const [beat,l,r,lean,tilt,span=.96] of p.arms){
        const at=(start+beat)*seconds,over=min(span*seconds,at-cues.at(-1).at);
        const [left,right]=(dir===1?[l,r]:[r,l]).map(id=>hands[id]??id);
        cues.push({at,over,left,right,lean:dir*lean,tilt:dir*tilt,brow:cos(beat*PI)*.62,pose:'rest'});
      }
      for(const [side,a,b,arc,height,end=0,roll=.25] of p.steps||[]){
        const k=(1+side*dir)/2;
        steps.push({k,a:start+a,b:start+b,arc:arc*dir,height,from:land[k],to:end*dir,roll});
        land[k]=end*dir;
      }
      for(const [a,width,height,spread,tuck] of p.hops||[])
        hops.push({a:start+a,width,height,spread,tuck});
      for(const [a,depth,width=.37] of p.dips||[])dips.push([start+a,depth,width]);
    });
    const duration=seconds*8*phrases.length,L=m.thigh;
    function stance(time){
      const q=clamp(time/duration)*8*phrases.length;
      const feet=[-1,1].map(side=>({ankle:[side*(m.hip+15),-m.sole],support:true,roll:0}));
      let rise=-.067*sin(PI*q)**2,weight=0,lean=.032*sin(PI*q)*(mirror?-1:1);
      for(const {k,a,b,arc,height,from,to,roll} of steps){
        if(q<a)break;
        const foot=feet[k],side=2*k-1,t=clamp((q-a)/(b-a)),f=sin(PI*t)**2;
        foot.ankle[0]=side*(m.hip+15)+L*(from+(to-from)*ease(t)+arc*f);
        if(q<b){
          foot.ankle[1]-=L*height*f;
          foot.roll=side*roll*f;
          foot.support=t===0;
          // Transfer towards the planted leg. A travelling step carries the pelvis
          // between the two landing marks, independently of the swinging toe.
          weight-=f*(arc*.5+side*(from===to?.29:.14));
          rise+=f*.037;
        }
      }
      for(const [a,depth,width] of dips)rise-=depth*(1+cos(PI*clamp(Math.abs(q-a)/width)))/2;
      for(const {a,width,height,spread,tuck} of hops){
        const u=(q-a)/width;
        if(u>0&&u<1){
          const flight=4*u*(1-u),fold=sin(PI*u)**2;
          rise+=height*flight;
          feet.forEach((f,k)=>{
            f.support=false;f.ankle[0]+=(2*k-1)*L*spread*fold;
            f.ankle[1]-=L*(height*flight+tuck*fold);
            f.roll=(2*k-1)*.42*fold;
          });
        }else{
          const dt=u<=0?a-q:q-a-width;
          if(dt<.68)rise-=.29*sin(PI*dt/.68)**2;
        }
      }
      const x=(feet[0].ankle[0]+feet[1].ankle[0])/2+weight*L;
      return {feet,x,rise:rise*L,lean};
    }
    const lower=footwork?t=>footwork(t,stance(t)):stance;
    const at=root.ShuyuActorMotion.driver(m,cues,{stance:lower,blinks});
    return {duration,at,stance:lower};
  }
  // project(step) places each footprint on the floor, including its depth scale.
  // Sample the same transform for the body and invert it for the planted ankle.
  function procession(m,{project,steps,secondsPerStep,first=0,lift=.42}){
    if(typeof project!=='function'||!Number.isInteger(steps)||steps<2||![0,1].includes(first)||
       !Number.isFinite(secondsPerStep)||secondsPerStep<=0||!Number.isFinite(lift)||lift<=0)
      throw TypeError('Expected a floor path and positive step timing');
    function place(step){
      const p=project(step);
      if(!p||![p.x,p.ground,p.scale].every(Number.isFinite)||p.scale<=0)throw RangeError('Invalid floor projection');
      return p;
    }
    const mark=(j,k)=>{
      const {x,ground,scale}=place(max(0,min(steps-1,j)));
      return [x+(2*k-1)*(m.hip+15)*scale,ground];
    };
    function at(t){
      const q=clamp(t/(steps*secondsPerStep))*steps;
      const i=min(steps-1,Math.floor(q)),u=q-i;
      const centre=i===0?u*u/2:i===steps-1?steps-1-(1-u)**2/2:q-.5;
      const {x,ground,scale}=place(centre);
      const wave=sin(PI*u)**2,moving=(i+first)%2;
      const feet=[0,1].map(k=>{
        const support=k!==moving||u===0||u===1;
        const a=mark(i-(k===moving?1:0),k),b=mark(i+(k===moving?1:0),k);
        const [px,py]=a.map((v,j)=>v+(b[j]-v)*ease(u));
        return {support,ankle:[(px-x)/scale,(py-ground)/scale-m.sole-(support?0:lift*wave*m.thigh)],
          roll:support?0:(2*k-1)*.25*wave};
      });
      return {x,ground,scale,feet,wave,moving};
    }
    return {at,footwork(t){
      const {feet,wave,moving}=at(t);
      const shift=(1-2*moving)*wave;
      return {feet,x:.14*m.thigh*shift,rise:-.17*m.thigh*(1-wave),lean:.09*shift};
    }};
  }
  root.ShuyuDance=Object.freeze({compile,procession,moves:Object.freeze(Object.keys(score))});
})(globalThis);
