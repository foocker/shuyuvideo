// Shape controls and landmarks for a front / three-quarter, two-armed character.
// No animation time, screen positions, render library or individual film data here.
(function(root){
  'use strict';
  const patterns=['triangles','quads','circles','symbols','gradient','plain'];
  const faces=['beard','bun','curls','triangle','circle','square'], cuts=['jacket','dress','vest'];
  const presets={
    atlas:{face:'beard',cut:'jacket',cloth:'triangles',sleeve:'quads',glasses:true,
      shoulders:68,waist:66,torso:160,arm:102,leg:113,head:1.06},
    nova:{face:'bun',cut:'dress',cloth:'gradient',sleeve:'circles',glasses:false,
      shoulders:50,waist:43,torso:168,arm:106,leg:137,head:.92},
    quill:{face:'curls',cut:'vest',cloth:'symbols',sleeve:'triangles',glasses:true,
      shoulders:54,waist:48,torso:184,arm:115,leg:148,head:.97},
    delta:{face:'triangle',cut:'vest',cloth:'triangles',sleeve:'triangles',glasses:false,
      shoulders:57,waist:45,torso:150,arm:102,leg:117,head:1.02},
    orbit:{face:'circle',cut:'dress',cloth:'circles',sleeve:'gradient',glasses:false,
      shoulders:47,waist:42,torso:159,arm:100,leg:130,head:.99},
    grid:{face:'square',cut:'jacket',cloth:'quads',sleeve:'symbols',glasses:false,
      shoulders:70,waist:69,torso:175,arm:109,leg:119,head:.96}
  };
  const limits={shoulders:[46,74],waist:[40,76],torso:[146,190],arm:[96,124],leg:[108,155],
    head:[.84,1.16],pitch:[12,32]};
  const palette={paper:'#fffaf0',ink:'#101114',thread:'#c6c6bf',accent:'#f8c977'};
  const defaults={...presets.atlas,...palette,pitch:19};
  function model(options={}){
    const {preset='atlas',...changes}=options;
    if(!Object.hasOwn(presets,preset))throw TypeError('Unknown model: '+preset);
    for(const key of Object.keys(changes)){
      if(!Object.hasOwn(defaults,key))throw TypeError('Unknown model control: '+key);
    }
    const spec={...defaults,...presets[preset],...changes};
    for(const [key,[lo,hi]] of Object.entries(limits)){
      if(!Number.isFinite(spec[key])||spec[key]<lo||spec[key]>hi)throw RangeError('Invalid '+key);
    }
    if(!faces.includes(spec.face)||!cuts.includes(spec.cut)||typeof spec.glasses!=='boolean'||
       !patterns.includes(spec.cloth)||!patterns.includes(spec.sleeve))throw TypeError('Invalid style');
    for(const key of Object.keys(palette)){
      if(!/^#[0-9a-f]{6}$/i.test(spec[key]))throw TypeError('Expected hex color: '+key);
    }
    const {shoulders,waist,torso,arm,leg,head}=spec;
    // Local origin at neck. Hands point along +Y. Waist contact is the inner
    // edge of the fist, not its wrist. Fingers extend to y=56 in a pointing pose.
    const hand=arm/106,hip=Math.round(waist*.43);
    return Object.freeze({spec:Object.freeze(spec),shoulders,waist,torso,head,hip,
      upper:arm,lower:arm*.96,hand,finger:56*hand,thigh:leg,shin:leg*.975,sole:17,
      shoulderY:torso*.18,beltY:torso*.83,templeX:head*({circle:60,square:57,triangle:46}[spec.face]||48),
      templeY:-head*72,standHeight:17+leg*1.96+torso+head*(spec.face==='bun'?177:155)});
  }
  for(const entry of [...Object.values(presets),...Object.values(limits)])Object.freeze(entry);
  root.ShuyuMathModel=Object.freeze({model,patterns:Object.freeze(patterns),faces:Object.freeze(faces),
    cuts:Object.freeze(cuts),presets:Object.freeze(presets),limits:Object.freeze(limits)});
})(globalThis);
