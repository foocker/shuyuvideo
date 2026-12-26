/* Rear view. Key drawings in local garment coordinates. The shot supplies
   the performance, including the chalk position and the shoulder turn. */
(function(root){
'use strict'
const {gsap,MorphSVGPlugin,ShuyuLineArt:art,ShuyuSpriteRig:rig}=root
gsap.registerPlugin(MorphSVGPlugin)
const white='#f6f4ea',ink='#0c0e10',gray='#92969a'
const {sin,cos,hypot,atan2,PI}=Math
const place=([x,y],a,u,v)=>[x+u*cos(a)-v*sin(a),y+u*sin(a)+v*cos(a)]
// Morph the outline and each crease together. A single seam runs from
// shoulder to cuff. Preserve point correspondence at the inner elbow.
function sleeve(){
 const keys=[
  ['M-36 15 C-49 -26 -13 -63 24 -41 Q40 -34 51 -13 Q57 -4 62 -6 Q68 -4 72 5 Q75 10 83 5 Q91 0 93 -9 Q98 -18 103 -17 Q107 -24 113 -25 L155 21 Q147 41 134 53 Q132 62 121 67 C108 89 80 105 56 97 Q30 91 15 75 Q-8 56 -36 15Z',
   'M-36 15 C-49 -26 -13 -63 30 -42 Q57 -40 92 -17 Q116 -8 124 -10 Q138 -6 157 5 Q166 12 183 4 Q205 -2 227 -9 Q242 -17 257 -14 Q273 -23 312 -27 L344 29 Q323 48 301 50 Q291 61 263 64 C222 88 182 104 131 95 Q88 90 53 73 Q9 55 -36 15Z'],
  ['M16 -40 Q26 -15 10 2 Q1 22 6 49','M23 -41 Q40 -19 22 5 Q11 27 10 50'],
  ['M38 -26 Q44 2 26 27 Q44 9 48 -5','M72 -25 Q78 -4 48 33 Q73 12 96 -13'],
  ['M61 -5 C63 7 65 23 53 34 Q68 25 71 9','M119 -10 C136 -4 152 19 144 38 Q159 22 157 5'],
  ['M79 6 C86 7 101 14 105 30 Q93 13 73 17','M179 6 C200 7 214 13 225 28 Q208 12 169 16'],
  ['M100 -16 Q120 -11 128 7 Q119 -2 94 -1','M256 -14 Q282 -13 298 12 Q281 -6 232 3'],
  ['M18 77 Q45 89 65 77 M88 71 Q117 56 126 34','M52 73 Q89 85 143 73 M214 65 Q275 57 305 29']
 ]
 const timeline=gsap.timeline({paused:true})
 const paths=keys.map(([d,shape])=>{
   const target={d}
   timeline.to(target,{duration:1,ease:'none',lazy:false,
     morphSVG:{prop:'d',shape,shapeIndex:0,map:'position',precision:3}},0)
   return target
 })
 return reach=>{
   // Wrist landmarks in the two drawings are (135,0) and (335,0).
   const u=art.clamp((reach-135)/200)
   timeline.progress(u,true)
   return {paths:paths.map(p=>p.d),span:135+200*u,
     elbow:[78+105*u,53-2*u],u}
 }
}
// Right hand. The cut edge of the chalk is the sprite origin. Index on
// the far side, wrapped fingers under the palm, thumb closing on top.
function grip(){
 return rig.paint([-8,-20,107,128],g=>{
   const {path:P}=art.create(g)
   const skin=d=>P(d,white,ink,1.95)
   const detail=d=>P(d,null,ink,1.45)
   skin('M22 35Q22 23 31 13L45 1Q52 -2 57 5L70 17Q80 25 79 38Q79 48 71 66L70 91L24 91L26 72Q21 63 15 54Z')
   skin('M23 36Q18 25 26 19L39 12Q44 8 50 14L60 24Q63 31 56 34L46 28L36 34L32 43Z')
   skin('M35 19L26 13Q19 11 12 17Q7 21 9 27Q12 32 18 29L24 26L38 33Q44 36 48 28L41 22Z')
   skin('M12 6Q13 -3 22 -5Q29 -7 40 -4Q46 -4 50 1L64 17Q67 21 64 25Q60 28 55 24L39 11L27 8L21 17L13 15Z')
   P('M0 0L5 -5L36 16L30 24L0 4Z','#ede5c9',ink,1.65)
   P('M2 3L30 21 M6 -3L11 1',null,'#898571',1.2)
   P('M-.8 -.5L4 -4L6 1L1 4Z',white,null)
   skin('M34 57Q27 57 18 49L8 37Q5 32 9 24L14 16Q18 11 24 14Q30 16 27 24L24 31Q38 34 43 44')
   detail('M12 23L16 17Q19 15 23 18L20 24Q17 27 12 23 M20 33Q23 31 26 32 M24 37L29 36 M32 3L35 7 M39 1L41 6 M52 8L55 7 M60 10L68 21 M68 30Q69 35 67 39 M57 36L57 42 M40 61Q52 66 65 59 M32 71Q41 68 52 70')
 },1,3)
}
// A separate clenched hand in rear view, with four bent fingers. The thumb
// passes over the proximal index. The wrist disappears inside the shirt.
function fist(){
 return rig.paint([-22,-55,117,117],g=>{
   const {path:P}=art.create(g)
   const skin=d=>P(d,white,ink,1.85)
   skin('M-16 -24Q3 -24 12 -33Q21 -39 32 -36L58 -31Q74 -29 76 -15L76 13Q70 30 54 33Q34 38 22 31L-15 25Z')
   skin('M39 13Q46 10 63 14Q73 16 72 24Q71 31 61 32L45 32Q31 29 39 13Z')
   skin('M38 -1Q44 -5 69 -2Q80 0 79 10Q79 20 71 20Q58 21 41 16Q32 13 38 -1Z')
   skin('M41 -17L70 -17Q82 -16 82 -5Q83 6 74 6L48 5Q33 3 41 -17Z')
   skin('M33 -33L64 -32Q78 -31 80 -22Q83 -12 75 -10L53 -10Q32 -12 33 -33Z')
   skin('M10 -20Q13 -32 21 -36Q30 -41 39 -34L55 -19Q62 -11 56 -6Q50 0 42 -5L31 -11Q26 6 12 8')
   P('M46 -21L53 -15Q57 -11 52 -8L44 -13Z M19 -17Q25 -16 31 -11 M35 -27L31 -23 M63 -28L63 -24 M68 -5L68 0 M64 10L63 15 M60 24L59 28 M12 15Q18 23 34 22 M25 16L33 17',null,ink,1.35)
 },1,3)
}

function create(c,{model,backHead}){
 if(typeof backHead!=='function')throw TypeError('Board actor needs a rear head drawing (backHead)')
 const {cloth,sleeve:sleevePattern}=model.spec
 const {layer:L,path:P}=art.create(c)
 const shapes=sleeve()
 const hands=rig.create(c,[{id:'fist'},{id:'chalk'}],{fist:fist(),chalk:grip()})
 function panel(d,pitch=36,pattern=sleevePattern){
   const cut=P(d,ink,null)
   c.save();c.clip(cut)
   root.ShuyuMathSkin.textile(c,pattern,pitch,[-228,-90,616,585],'#373c41')
   c.restore();P(cut,null,white,2.2)
 }
 function seam(d,w=1.5,color=white){P(d,null,color,w)}
 function shade(d){P(d,'#272c31',null)}
 function coat(){
   panel('M-51 -34L45 -34L58 7Q79 26 128 23Q146 32 139 65Q135 101 117 130Q118 169 118 213Q116 240 124 260L119 278Q115 320 136 365L155 523H-143L-119 335Q-112 287 -122 235L-156 126Q-191 80 -160 52Q-152 40 -100 29L-64 15Z',36,cloth)
   shade('M-132 84L-87 147L-117 122L-94 188Z M119 113Q103 164 66 186L103 141Z M-94 348L-125 469L-96 385Z M78 323L116 367L99 331Z')
   seam('M-117 35Q-46 27 -7 48Q42 26 109 24 M-5 49Q-17 146 -5 230 M-4 338Q-2 371 -8 478',1.3,gray)
   seam('M-56 11Q-23 -10 53 6L64 23L23 55L46 27Q14 11 -4 16Q-42 16 -60 31L-30 61L-72 22Z M-55 9L-54 -31L48 -31L53 6Q-6 -4 -55 9Z',1.75)
   seam('M-47 -6Q-10 -14 47 -10 M-120 95Q-93 150 -67 159 M-103 133L-72 180 M117 135Q107 153 67 184 M106 158L89 184 M99 214L80 236 M-87 348L-100 428 M69 339L110 397',1.65)
   seam('M-133 98Q-114 141 -100 159 M85 198L112 172 M-86 354L-118 460 M80 343L105 380 M95 355L113 373 M-23 354L-33 429',1.1,gray)
 }
 function restingArm(){
   // The camera sees the back: the whole outside seam, elbow and cuff
   // occlude the centre seam of the coat, never the front of the jacket.
   panel('M-136 44C-157 44 -170 59 -174 86Q-179 117 -181 149L-178 163Q-187 191 -180 209Q-190 222 -186 239L-182 255Q-185 265 -175 277C-167 300 -131 315 -95 325L-33 343Q-11 351 7 341L19 255Q-11 246 -46 244L-95 239Q-102 223 -111 214L-110 192Q-121 162 -115 147Q-105 112 -111 80Q-116 55 -136 45Z',33)
   shade('M-163 219Q-139 196 -110 218L-99 239Q-122 210 -163 219Z M-138 240Q-125 223 -102 238L-124 237L-149 253Z M-163 89L-128 202L-150 166Z M-96 325L-38 321L-22 342Z')
   seam('M-163 68Q-144 105 -121 171 M-148 115Q-122 153 -113 187 M-178 203Q-150 188 -117 209 M-174 224Q-146 203 -109 227L-94 240Q-132 225 -157 245 M-128 240Q-152 261 -149 276 M-89 267Q-62 244 -39 246 M-22 248Q-28 297 -38 342',1.65)
   seam('M-159 80L-136 141 M-167 161L-156 183 M-179 215Q-151 202 -132 211 M-126 244L-144 268 M-53 251L-71 278 M-29 259L-37 311 M-172 277Q-151 295 -119 304',1.2,gray)
   panel('M-40 245Q-24 244 2 251Q-1 296 -13 345Q-31 344 -52 337Q-40 293 -40 245Z')
   seam('M-33 253L-35 277 M-42 331L-29 333',1.3)
 }
 function shirt(){
   P('M-9 249Q15 253 18 253Q28 259 19 268Q13 275 20 281Q29 287 20 295Q11 302 19 310Q25 317 18 324Q9 331 12 340L-17 339Z',white,ink,1.9)
   seam('M5 255Q13 260 6 269T6 286T5 304T3 319L1 331',1.55,ink)
   seam('M-5 253Q-8 296 -17 339',1.5)
 }
 function writingArm(shoulder,wrist){
   const dx=wrist[0]-shoulder[0],dy=wrist[1]-shoulder[1]
   const reach=hypot(dx,dy),a=atan2(dy,dx)
   const {paths,span,elbow,u}=shapes(reach)
   const joint=place(shoulder,a,elbow[0]*reach/span,elbow[1])
   L(...shoulder,1,a,()=>{
     c.scale(reach/span,1)
     const [outline,cap,stress,fold,crease,forearm,edge]=paths
     panel(outline,32)
     c.save();c.clip(new Path2D(outline))
     shade(stress);shade(fold);shade(crease);shade(forearm)
     seam(cap,1.6);seam(stress,1.35,gray);seam(fold,1.85)
     seam(crease,1.7);seam(forearm,1.3);seam(edge,1.1,gray)
     c.restore()
   })
   const lower=atan2(wrist[1]-joint[1],wrist[0]-joint[0])
   return {joint,reach,u,lower}
 }
 function cuff(wrist,lower){
   L(...wrist,1,lower,()=>{
     P('M-16 -25Q-9 -35 4 -30Q7 -35 10 -28Q8 -22 12 -17Q9 -11 11 -5Q8 5 12 13Q11 20 12 26Q13 34 4 32L-12 28Z',white,ink,1.8)
     panel('M-35 -33Q-21 -39 4 -33Q-3 -6 4 33Q-13 40 -35 33Q-44 6 -35 -33Z',29)
     seam('M-30 -29Q-37 6 -30 31 M-11 -20L-9 17',1.35,gray)
   })
 }
 function draw({bodyRoot,lean,nod,tip,turn}){
   const neck=[bodyRoot.x,bodyRoot.y]
   const body=(x,y)=>place(neck,lean,x,y)
   const shoulder=body(121,72),wrist=place(tip,turn,45,77)
   const back={shoulder:body(-136,79),elbow:body(-144,247),wrist:body(15,295)}
   const arm=writingArm(shoulder,wrist)
   L(...neck,1,lean,()=>{
     coat()
     restingArm()
     L(-5,-24,1.18,nod-lean,backHead)
   })
   hands.render({fist:{x:back.wrist[0],y:back.wrist[1],angle:lean+.045},
     chalk:{x:tip[0],y:tip[1],angle:turn}})
   L(...neck,1,lean,shirt)
   cuff(wrist,arm.lower*.62+(turn-PI/2)*.38)
   return {shoulder,arm,wrist,backState:back,inkTip:hands.world('chalk'),gripWrist:hands.world('chalk',45,77),
     knuckle:hands.world('fist',62,-20)}
 }
 return {draw}
}
root.ShuyuBoardActor={create}
})(globalThis)
