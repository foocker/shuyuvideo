/* Absolute-time pen, route and weightless pose tracks. SVG path geometry is sampled once. */
(function(root){
'use strict'
const {curve,advance}=root.ShuyuSpriteRig
const {ease,clamp,lerp}=root.ShuyuLineArt
const {sin,cos,hypot,PI}=Math
const mix=(a,b,u)=>a.map((x,i)=>lerp(x,b[i],u))
function line(points){
  const arc=[0]
  points.slice(1).forEach(([x,y],i)=>arc.push(arc[i]+hypot(x-points[i][0],y-points[i][1])))
  const length=arc.at(-1)
  if(!(length>0))throw Error('A stroke needs positive length')
  function cut(u){
    const d=clamp(u)*length
    if(d>=length)return points.slice()
    const i=arc.findIndex(x=>x>d)
    return points.slice(0,i).concat([mix(points[i-1],points[i],(d-arc[i-1])/(arc[i]-arc[i-1]))])
  }
  return {length,points,cut,at:u=>cut(u).at(-1)}
}
// A route can revisit an earlier node. Control points belong to legs, not places.
function route(nodes){
  if(!Array.isArray(nodes)||nodes.length<2)throw Error('At least two stops')
  const legs=[]
  nodes.forEach(({point,at,leave=at},i)=>{
    if(!Array.isArray(point)||point.length!==2||![...point,at,leave].every(Number.isFinite)||at>leave)
      throw Error('Invalid stop '+i)
    if(!i)return
    const a=nodes[i-1],start=a.leave??a.at,b=nodes[i]
    if(start>=at)throw Error('Overlapping travel windows')
    const control=b.via??mix(a.point,point,.5)
    if(control.length!==2||!control.every(Number.isFinite))throw Error('Invalid control')
    const path=line(Array.from({length:161},(_,j)=>{
      const u=j/160
      return mix(mix(a.point,control,u),mix(control,point,u),u)
    }))
    legs.push({path,start,end:at})
  })
  return t=>{
    const trails=legs.map(({start,end,path})=>path.cut(ease(t,start,end)))
    const arrived=nodes.findLastIndex(n=>t>=n.at)
    const index=legs.findIndex(l=>t<l.end)
    const head=index<0?nodes.at(-1).point:trails[index].at(-1)
    return {trails,arrived,head,moving:index>=0&&t>legs[index].start}
  }
}
// Stroke order is authored, including the lifts within each letter. Units are 10 per em.
const letters={
  A:'M0 10L4 0L8 10 M1.5 6H6.5', B:'M1 0V10 M1 0C10 -1 9 5 1 5 C10 4 11 11 1 10',
  C:'M8 2C6 -2 0 0 1 7 Q2 12 8 9',E:'M7 0H1V10H7 M1 5H6',F:'M1 10V0H7 M1 5H6',
  I:'M1 0H6 M3.5 0V10 M1 10H6', L:'M1 0V10H7',T:'M0 0H8 M4 0V10',V:'M0 0L4 10L8 0',
  a:'M6 5C4 0 -1 6 1 9 Q3 12 6 5 L6 10',b:'M1 0V10 M1 5Q6 1 6 7 Q6 11 1 10',
  c:'M6 4C2 0 -3 12 6 9',d:'M6 5C2 0 -2 11 3 10Q5 10 6 6 M6 0V10',
  f:'M6 1Q3 -2 2 4L1 12 M0 4H5',g:'M6 5C2 -1 -3 12 4 9L6 5Q7 15 1 13',
  h:'M1 0V10 M1 7C5 0 7 4 6 10',i:'M2 4V10 M2 1V1.3', k:'M1 0V10 M6 3L1 7L7 10',
  m:'M1 3V10 Q2 1 5 4L5 10Q6 1 9 4V10',n:'M1 3V10 Q4 -2 7 5V10',
  p:'M1 3V14 M1 5C8 -3 9 13 1 9',q:'M6 4C-1 0 -2 14 5 9 M6 3V14',
  r:'M1 3V10 M1 8Q2 2 6 4', s:'M6 4C0 1 0 6 3 6.5S7 11 0 9',
  t:'M3 0V8Q3 11 6 9 M0 4H6', u:'M1 3C0 13 4 11 6 6 M6 3V10',
  v:'M0 3L3 10L6 3', x:'M0 3L6 10 M6 3L0 10', y:'M0 3L3 10 M7 3L1 14', z:'M0 3H6L0 10H6',
  '0':'M4 0C-1 0 -1 10 4 10S9 0 4 0','1':'M1 3L4 0V10 M1 10H7','2':'M0 2C2 -3 11 0 5 5L0 10H7',
  '3':'M0 0H7L3 4C10 4 8 12 0 9','4':'M5 0L0 7H8 M6 3V10','5':'M7 0H1L0 5C9 1 9 12 0 9',
  '6':'M6 0Q0 2 1 8C2 13 11 8 6 5Q4 3 1 6','7':'M0 0H7L2 10','8':'M4 5C-5 0 10 -3 7 3Q6 4 4 5C-8 11 14 13 6 6Z',
  '9':'M1 10Q8 7 7 2C5 -3 -3 3 2 5Q4 7 7 3',
  '+':'M0 5H7 M3.5 1.5V8.5','-':'M0 5H7','=':'M0 3.5H8 M0 6.5H8','(':'M4 -1Q-2 5 4 11',')':'M1 -1Q7 5 1 11',
  '/':'M6 0L0 10','.':'M1 9.6V10', '\\theta':'M4 0C-1 0 -1 10 4 10S9 0 4 0 M1 5H7',
  '\\omega':'M2 3C-3 11 4 13 4 6 C4 13 12 11 7 3', '\\tau':'M0 4H7 M4 4Q2 11 6 10',
  '\\alpha':'M8 3C3 15 -1 8 1 5 Q4 0 6 7L8 10','\\cdot':'M1 5V5.3'
}
function typeset(tex,extra={}){
  const tokens=tex.match(/\\[a-zA-Z]+|[^\s]/g)||[]
  const glyphs={...letters,...extra},cache=new Map()
  let n=0
  function glyph(k){
    if(!glyphs[k])throw Error('No pen strokes for '+k)
    if(!cache.has(k)){
      const strokes=glyphs[k].trim().split(/(?=M)/).map(d=>{
        const path=document.createElementNS('http://www.w3.org/2000/svg','path')
        path.setAttribute('d',d)
        const len=path.getTotalLength(),m=Math.ceil(len*4)
        if(!m)throw Error('Empty stroke for '+k)
        return Array.from({length:m+1},(_,j)=>{const p=path.getPointAtLength(j*len/m);return [p.x-.13*(p.y-5),p.y]})
      })
      cache.set(k,{w:Math.max(...strokes.flat().map(p=>p[0]))+2.8,strokes})
    }
    return cache.get(k)
  }
  const shift=(box,x,y,s=1)=>box.strokes.map(z=>z.map(([a,b])=>[a*s+x,b*s+y]))
  function atom(){
    const k=tokens[n++]
    if(k==='{')return group(true)
    if(k==='\\frac'){
      const a=atom(),b=atom(),w=Math.max(a.w,b.w)*.72+3
      return {w:w+2,strokes:[...shift(a,(w-a.w*.72)/2,-4.7,.72),[[0,5],[w,5]],...shift(b,(w-b.w*.72)/2,7,.72)]}
    }
    if(k==='\\dot'){
      const b=atom()
      return {w:b.w,strokes:[...b.strokes,[[b.w/2,-2.7],[b.w/2,-2.1]]]}
    }
    if(k==='^'||k==='_'){const a=atom();return {w:a.w*.62,strokes:shift(a,-1,k==='^'?-3.2:7,.62)}}
    return glyph(k)
  }
  function group(close){
    let w=0,strokes=[]
    while(n<tokens.length&&tokens[n]!=='}'){
      const a=atom();strokes.push(...shift(a,w,0));w+=a.w
    }
    if(close&&tokens[n++]!=='}')throw Error('Missing }')
    if(!strokes.length)throw Error('Empty expression')
    return {w,strokes}
  }
  const b=group(false)
  if(n!==tokens.length)throw Error('Unmatched }')
  return b
}
function chalk(tex,{x=462,y=204,width=650,em=46,start=.42,end=5.1,extra}={}){
  if(!(width>0&&em>0&&end>start))throw Error('Check chalk dimensions and times')
  const b=typeset(tex,extra),s=Math.min(width/b.w,em/10)
  const strokes=b.strokes.map(z=>line(z.map(([a,b])=>[x+a*s,y+b*s])))
  const beats=[]
  let cost=0
  function add(path,down){
    const len=path.length*(down?1:.65)+6
    beats.push({path,down,from:cost,to:cost+=len})
  }
  strokes.forEach((p,i)=>{
    if(i){
      const a=strokes[i-1].at(1),b=p.at(0),m=mix(a,b,.5)
      m[1]-=Math.min(8,hypot(b[0]-a[0],b[1]-a[1])*.26+1)
      add(line([a,m,b]),false)
    }
    add(p,true)
  })
  function at(t){
    const a=clamp((t-start)/(end-start))*cost
    const visible=[]
    let tip,contact=false
    for(const q of beats){
      if(a<q.from)break
      let u=clamp((a-q.from)/(q.to-q.from))
      u=.45*u+.55*ease(u)
      const points=q.path.cut(u)
      if(q.down&&u>0)visible.push(points)
      tip=points.at(-1)
      contact=q.down&&u>0&&t<=end
    }
    return {tip,contact,visible}
  }
  return {at,strokes,width:b.w*s,start,end,baseline:y}
}
function trace(ctx,points){
  ctx.beginPath();ctx.moveTo(...points[0])
  for(let j=1;j<points.length;j++)ctx.lineTo(...points[j])
  ctx.stroke()
}
// The tip is the pivot of the grip artwork. The performance supplies a separate
// path for the body and the lift off the board, in stage coordinates.
function writingPose(track,t,{x=0,y=0,turn=0}={}){
  const ink=track.at(t)
  const tip=[ink.tip[0]+x,ink.tip[1]+y]
  return {...ink,tip,turn}
}
// Counterposed legs, trailing ankles and an independent free hand, in pelvis space.
const floatKeys=curve([[0, .06, .44, .13,.72,1.61,1.25,-.26,-.75],
 [1.4,-.04,.39,.27,.81,1.59,1.43,.32,-.87],
 [3.6,-.18,.12,.57,1.51,.86,1.84,1.27,-1.05],
 [5.5,-.28,.17,.60,1.79,.81,1.56,1.64,-.79],
 [7.2,-.38,.18,.60,1.46,.96,1.18,1.12,-.49],
 [9,-.47,.32,.39,1.17,1.70,1.01,.65,-.32],
 [10.5,-.54,.44,.22,1.06,1.81,1.12,.54,-.26]])
function drift(t,model){
  const {torso,thigh,shin,upper,lower}=model
  const [roll,k1,k2,b1,b2,hand,free,lift]=floatKeys(t)
  // Stagger hip flexion through the two passing poses.
  const pass=.85*Math.exp(-(((t-2.94)/.98)**2))+.88*Math.exp(-(((t-7.75)/.96)**2))
  const leg=(p,a,b,d)=>{
    const knee=advance(p,PI/2-a,thigh),ankle=advance(knee,PI/2+b,shin)
    return {hip:p,knee,ankle,shoe:PI/2+.48+.37*sin(1.07*t+d)}
  }
  const arm=(p,a,b)=>{const elbow=advance(p,a,upper);return {shoulder:p,elbow,wrist:advance(elbow,b,lower)}}
  return {roll,legs:[leg([13,0],k1+.51*pass,b1,0),leg([-17,0],k2-.39*pass,b2,2.1)],
    far:arm([20,-torso+16],.84+.1*sin(.6*t),lift),
    near:arm([-28,-torso+20],hand,free),head:-.1+.08*sin(t*.72)}
}
root.ShuyuLecture={route,drift,chalk,writingPose,trace}
})(globalThis)
