'use strict'
const $=s=>document.getElementById(s)
const c=$('canvas').getContext('2d')
const {layer:L,path:P,oval:O,line,sky}=ShuyuLineArt.create(c)
const {ease,clamp,lerp}=ShuyuLineArt,{chalk,writingPose,route,trace,drift}=ShuyuLecture
const {PI,sin,cos}=Math,W='#f5f4ec',B='#0b0d10',A='#ffac50',T='#65e0d0',G='#888d91'
const {gsap,MotionPathPlugin}=window
gsap.registerPlugin(MotionPathPlugin)
const stars=sky(1280,720,820),land=new Path2D(window.EUROPE_LAND)
const actors={waves:ShuyuLecturer.create(c),bun:ShuyuLecturer.create(c,'bun')}
const blink=ShuyuLecturer.easeBlink
function label(txt,x,y,size=24,color=W,align='left',family='Microsoft YaHei'){
 c.save();c.fillStyle=color;c.font=size+'px "'+family+'", sans-serif';c.textAlign=align;c.fillText(txt,x,y);c.restore()
}
function dot(p,color,r=5){O(...p,r,r,color,null)}
function paper(){
 c.fillStyle=B;c.fillRect(0,0,1280,720)
 for(let i=-1;i<12;i++)for(let j=-1;j<7;j++)L(i*118+(j%2)*59,j*125,.98,0,()=>{
   P('M0 -60Q-2 -42 18 -22Q37 -9 0 19Q-37 -9 -18 -22Q2 -42 0 -60 M0 -27Q23 0 0 12Q-23 0 0 -27 M0 19Q-32 1 -59 5Q-20 15 0 65Q20 15 59 5Q32 1 0 19',null,'#232529',1.6)
   O(0,0,3,6,'#292d30',null)
 })
}
const plate=document.createElement('canvas')
plate.width=1280;plate.height=720;paper();plate.getContext('2d').drawImage($('canvas'),0,0)
function background(){c.drawImage(plate,0,0)}
function arrow(a,b,color,sz=13){
 line(...a,...b,color,2.8)
 L(...b,sz,Math.atan2(b[1]-a[1],b[0]-a[0]),()=>P('M0 0L-1.3 -.43L-1.1 0L-1.3 .43Z',color,null))
}
function spin(t){
 const p=drift(t,actors.waves.model)
 c.drawImage(stars,0,0)
 const x=431+13*t,y=382+3*t,scale=1.02
 L(x,y,scale,p.roll,()=>actors.waves.floating(t,p))
 // An independent moving target. The open hand gradually loses its proximity.
 const a=1.16*t
 L(645+25*t,155-8*t,1,a,()=>{
   const shape='M-52 -8Q-46 -37 -13 -30C25 -29 48 -45 54 -15C65 21 23 41 -15 33Q-57 23 -52 -8Z'
   const g=P(shape,'#101216',W,1.9)
   c.save();c.clip(g)
   for(let k=0;k<72;k++){const x=-52+((k*47)%116),y=26-((k*71)%60)+.004*x*x
     if(y>12||x<-25)line(x,y,x+3,y+1.6,G,1)}
   for(const [u,v] of [[-26,-9],[23,8],[13,-18],[-8,12]])P('M'+u+' '+v+'q4 -3 8 -1',null,W,1.25)
   c.restore()
 })
 const angle=.07+.084*t
   // A slowly drifting watch. Only the next shot introduces a historical date.
 L(942+9*t,367+9*t,.91,angle,()=>{
   O(0,-153,23,24,null,G,3)
   P('M-11 -126V-149H11V-126Z M-16 -155H16V-145H-16Z',B,W,1.6)
   for(const r of [132,126,118])O(0,0,r,r,B,r===126?G:W,1.6)
   for(let i=0;i<60;i++)L(0,0,1,i*PI/30,()=>line(0,-111,0,i%5?-105:-95,i%5?G:W,i%5?1.5:3))
   for(let i=0;i<4;i++)label(String(i?15*i:60),77*sin(i*PI/2),8-77*cos(i*PI/2),23,W,'center','Georgia')
   L(0,0,1,t*PI/30,()=>{line(0,20,0,-103,A,3);O(0,22,6,6,B,A,2)})
   dot([0,0],A,6)
 })
 return {p,x,y,scale}
}
function spinningTop(t){
 const turn=ease(t,4.1,5.9),x=lerp(-262,394,turn)
 L(x,405,1.32,-.078+.05*cos(t*3),()=>{
   const body=P('M0 -148C-93 -147 -150 -90 -134 -32C-116 44 -11 65 0 158C12 65 116 44 134 -32C150 -90 93 -147 0 -148Z',B,W,1.7)
   c.save();c.clip(body)
   for(let j=-5;j<=3;j++){
    const u=(t*2.6)%1
    c.beginPath();c.moveTo(-165,-12+36*(j+u));c.bezierCurveTo(-55,-78+36*(j+u),90,-28+36*(j+u),155,-94+36*(j+u))
    c.strokeStyle=W;c.lineWidth=1.8;c.stroke()
   }
   c.restore();P('M-10 -148V-198Q-1 -210 10 -198L10 -148',B,W,1.6)
   O(0,-48,136,26,null,W,1.5)
 })
}
function year(t){
 c.font='bold 214px Georgia';c.textAlign='center';c.lineWidth=2.6;c.strokeStyle=A
 if(t<1.4){spin(8.6+t);c.strokeText('1788',774,-50+540*t*t);return}
 background()
 if(t<3.93){
   L(364,350,1.55,0,()=>actors.waves.scholar(t,0,0,{blink:blink(t,2.63)}))
   const d=t-1.4
   const y=d<.64?850-390*Math.sin(d/.64*PI/2):d<.92?460+71*((d-.64)/.28)**2:531-17*Math.abs(sin(14*(d-.92)))*Math.exp(-7*(d-.92))
   c.strokeText('1788',922,y)
 }else{
   const look=-ease(t,4.38,4.6)+.76*ease(t,5.74,6.12)
   const fade=ease(t,5.98,6.62)
   c.save();if(fade>.01)c.filter='blur('+3.8*fade+'px)'
   L(956,707,3.55,0,()=>actors.waves.scholar(t,0,0,{look,blink:blink(t,6.72)}),1-fade*.26)
   c.restore()
   c.fillStyle=B;c.fillRect(0,515,1280,205);line(0,515,1280,515,G)
   spinningTop(t)
 }
}
const formulas=[
 [String.raw`A\dot{p}+(C-B)qr=0`,String.raw`B\dot{q}+(A-C)rp=0`,String.raw`C\dot{r}+(B-A)pq=0`],
 [String.raw`v=\frac{d x}{d t}`,String.raw`a=\frac{d v}{d t}`,'F=ma'],
 ['a^2+b^2=c^2','3^2+4^2=5^2','9+16=25']
]
const writers=Object.fromEntries(Object.entries(actors).map(([key,actor])=>[key,ShuyuBoardActor.create(c,actor)]))
// 5-frame medians from the user's board study, 260.20–264.80 s.
// Seconds, head dx/dy (px), coat rotation (rad), grip axis (deg).
const performanceKeys=ShuyuSpriteRig.curve([
 [0,0,0,-.0001,-34.2],[.2,2,0,-.0021,-34],[.4,7,0,-.0055,-22.8],
 [.6,23,0,.0079,-24.6],[.8,37,0,.0088,-16.9],[1,48,0,.0058,-23.2],
 [1.2,67,0,.0101,-25.1],[1.4,93,-1,.0246,-20.5],[1.6,112,-1,.0239,-15.9],
 [1.8,136,-1,.0397,-16.8],[2,163,-1,.0473,-8.9],[2.2,183,-1,.0481,-11.6],
 [2.4,214,-1,.0746,-9.1],[2.6,228,0,.0502,-12.8],[2.8,259,0,.0825,-2],
 [3,278,0,.0737,-7.4],[3.2,301,0,.0916,-4.5],[3.4,331,0,.118,-1.2],
 [3.6,346,1,.1151,-14.3],[3.8,368,1,.1372,6.9],[4,374,1,.1201,-27.2],
 [4.2,383,1,.1234,-12.7],[4.4,386,1,.1204,-39],[4.6,388,1,.1186,-46.1]
])
const offset={x:-30,y:52,roll:-.17,shift:0}
const gesture=gsap.timeline({paused:true})
 .to(offset,{duration:.36,motionPath:{path:[{x:-12,y:17},{x:0,y:0}]},roll:0,ease:'power2.out'},0)
 .to(offset,{duration:.24,motionPath:{path:[{x:-32,y:12},{x:-192,y:46}]},shift:-155,roll:-.18,ease:'power2.in'},5.04)
let tracks
function setFormula(tex){
 try{
   if(!Array.isArray(tex)||tex.length<1||tex.length>3)throw Error('请写一至三行')
   const list=tex.map((v,i)=>chalk(v,{x:534,y:145+i*149,em:46,width:570,start:.36,end:5.04}))
   if(list.some(t=>t.width<4))throw Error('请补充公式')
   tracks=list;$('error').textContent='';return true
 }catch(e){$('error').textContent='无法排笔　'+e.message;return false}
}
function performanceAt(track,t){
 const u=clamp((t-track.start)/(track.end-track.start))
 const [dx,dy,lean,tilt]=performanceKeys(4.6*u)
 gesture.time(t,true)
 const {x,y,roll,shift}=offset
 // Retarget the take to this line width. The pen can double back without
 // dragging the torso along with the strokes.
 const bodyRoot={x:303+track.width*.76*dx/388+shift,y:265+dy}
 const turn=(tilt+22)*PI/180*.46+.035+roll
 return {...writingPose(track,t,{x,y,turn}),bodyRoot,lean,nod:lean*.38-.035}
}
function boardPlate(back,pose){
 background()
 P('M414 66H1212V610H414Z','#090d0e',W,2.5)
 P('M424 76H1202V597H424Z',null,G,1.5)
 line(409,610,1217,610,W,4);line(989,604,1021,604,W,6)
 c.strokeStyle=W;c.lineWidth=2.9
 for(let i=0;i<(back?1:tracks.length);i++){
   for(const points of (back?pose.visible:tracks[i].at(6).visible))trace(c,points)
 }
 if(!back&&tracks.length>1){
   const end=tracks.length===2?385:534
   const mid=(106+end)/2
   P('M1130 106q18 0 18 24V'+(mid-22)+'q0 22 17 22q-17 0 -17 22V'+(end-24)+'q0 24 -18 24',null,W,3)
 }
}
function board(t,layer='both'){
 const id=$('actor').value,back=t<5.28
 const pose=back?performanceAt(tracks[0],t):null
 if(layer!=='actor')boardPlate(back,pose)
 if(layer==='plate')return
 if(back){
   const state=writers[id].draw(pose)
   if(layer==='both'&&$('guide').checked){
     for(const [a,b,z] of [[state.shoulder,state.arm.joint,state.wrist],
         [state.backState.shoulder,state.backState.elbow,state.backState.wrist]]){
       line(...a,...b,T,2);line(...b,...z,T,2)
       for(const p of [a,b,z])dot(p,T,4)
     }
     line(...state.gripWrist,...state.inkTip,T,2)
     O(...state.inkTip,11,11,null,pose.contact?A:G,2)
   }
   return {...pose,...state}
 }
 L(163,284,1.16,0,()=>actors[id].scholar(t,0,0,{point:true,look:.82,blink:blink(t,5.89)}))
 return {contact:false,front:true}
}
// Both exports use exactly the same absolute times as the interactive player.
function boardLayer(t,layer){
 if(!['plate','actor'].includes(layer))throw Error('Unknown board layer')
 c.save()
 try{
   c.clearRect(0,0,1280,720)
   c.lineJoin=c.lineCap='round'
   board(t,layer)
 }finally{c.restore()}
}
const proj=(lon,lat)=>[605+(lon-12)*23,356-(lat-54)*39.4]
const travel=[
 {point:proj(30.31,59.94),at:.2,leave:1.2,label:'圣彼得堡',year:'1868',delta:[23,-8]},
 {point:proj(8.69,49.41),at:3.24,leave:3.78,label:'海德堡',year:'1869',delta:[22,32],via:[968,498]},
 {point:proj(30.31,59.94),at:5.45,leave:6,label:'',year:'1875',delta:[23,64],via:[1048,538]},
 {point:proj(18.07,59.33),at:7.37,leave:8.15,label:'斯德哥尔摩',year:'1884',delta:[-151,-46],via:[853,34]},
 {point:proj(2.35,48.85),at:10.08,leave:11,label:'巴黎 · 论文提交',year:'1888',delta:[-182,38],via:[573,396]}
]
const journey=route(travel),coast=land
// Instantaneous moment about a chosen support in uniform gravity.
function momentState(t){
 const x=lerp(386,710,ease(t,7,10.5))
 const pivot=[x,305],center=[710,305],arm=center[0]-x
 return {pivot,center,arm,gravity:[center,[center[0],468]],
   pivotMark:'triangle',centerMark:'diamond',zero:arm===0}
}
function momentScene(t){
 c.fillStyle=B;c.fillRect(0,0,1280,720)
 const state=momentState(t)
 const {pivot:[px,py],center:[gx,gy],arm,gravity,zero}=state
 label('重力对支点的力矩何时为零？',640,89,38,W,'center')
 line(309,py,1111,py,W,9)
 if(t>=1.7){
   if(t>=4.2){
     c.save();c.setLineDash([5,7]);line(gx,151,gx,gy,T,2);c.restore()
     label('重力作用线',gx+22,173,22,T)
     if(!zero){
       c.save();c.setLineDash([5,7]);line(px,215,px,py-5,A,1.7);c.restore()
       line(px,215,gx,215,A,3)
       for(const x of [px,gx])line(x,206,x,224,A,2.8)
       if(arm>47){
         label('d',px+arm/2,199,31,A,'center','Georgia')
         line(gx-14,215,gx-14,229,T,2);line(gx-14,229,gx,229,T,2)
       }
     }else label('d = 0',gx-21,224,27,A,'right','Georgia')
   }
   arrow(...gravity,T,17)
   label('重力  mg',gx+24,437,26,T)
   L(gx,gy,1,0,()=>P('M0 -13L13 0L0 13L-13 0Z',T,W,1.7))
   label('质心 G',gx+23,gy-18,24,T)
 }
 L(px,py,1,0,()=>{
   P('M0 4L-27 49H27Z',null,A,2.8)
   line(-31,55,31,55,A,3)
 })
 label('支点 O',px-44,py+49,24,A,'right')
 if(t>=6.1)label(zero?'重力矩 = 0':'重力矩大小 = mg × d',640,535,35,W,'center')
 const caption=t<1.7?'橙色三角托住杆，顶端是支点 O。'
   :t<4.2?'重力作用在质心 G 上，方向竖直向下。'
   :t<6.1?'从支点到重力作用线的垂直距离，就是力臂 d。'
   :zero?'重力仍在，但它的作用线穿过支点，力臂为零。'
   :'支点向右移，力臂变短，重力矩随之减小。'
 label(caption,640,625,29,T,'center')
 return state
}
function pathScene(t){
 const stops=travel,state=journey(t)
   c.fillStyle='#071317';c.fillRect(0,0,1280,720)
   for(let i=0;i<1280;i+=52)line(i,0,i,720,'#112327',.9)
   for(let j=0;j<720;j+=52)line(0,j,1280,j,'#112327',.9)
   c.fillStyle='#202626';c.fill(coast,'evenodd')
   c.strokeStyle='#9da8a6';c.lineWidth=1.35;c.stroke(coast)
   label('求学与研究',55,75,35,W);label('1868 — 1888',56,113,26,T,'left','Georgia')
 for(let i=0;i<state.trails.length;i++){
   if(t<stops[i].leave)continue
   c.save();c.strokeStyle=i===3?T:A;c.lineWidth=2.9
   c.setLineDash(i===3?[4,9]:[10,6])
   trace(c,state.trails[i]);c.restore()
 }
 stops.forEach(({point:p,at,label:name,year,delta},i)=>{
   if(t<at)return
   const u=ease(t,at,at+.45),color=i===4?T:A
   dot(p,color,6);O(...p,10+20*u,10+20*u,null,'rgba(255,190,105,'+(1-u)+')',2)
   c.save();c.globalAlpha=u
   const x=p[0]+delta[0],y=p[1]+delta[1]
   c.shadowColor='#000';c.shadowBlur=6
   label(year,x,y,26,color,'left','Georgia');label(name,x,y+30,23,W)
   c.restore()
 })
 if(state.arrived>=0){dot(state.head,W,4);O(...state.head,13,13,null,T,2)}
 return state
}
const scenes=[
 {id:'board',name:'黑板书写',duration:7.6,at:3.4,source:'04:20–04:27',hint:'从背后看，左拳贴住后腰，袖口遮住手腕。留意右手提笔时肘窝的褶线。写完向左撤笔，5.28 秒切正面，指向完整板书。',draw:board},
 {id:'drift',name:'失重悬浮',duration:8.6,at:3.3,source:'03:06–03:14',hint:'比较两只鞋的先后位置。躯干持续后仰，空着的手自然落下，物体逐渐离开掌心。',draw:spin},
 {id:'gaze',name:'年份与视线',duration:7.6,at:5.39,source:'03:13–03:29',hint:'年份从上一镜掉落，下一镜从下方弹入。近景只转动眼睛，再把焦点交给陀螺。缩短了原片中间的介绍。',draw:year},
 {id:'map',name:'求学路线',duration:11.5,at:8.4,source:'06:32–06:43',hint:'按原片年份简化。橙线表示人物经历，青色虚线表示论文提交。连线仅表示先后关系，不推定真实交通路线。',draw:pathScene},
 {id:'reason',name:'重力矩示意',duration:14,at:9.15,source:'受力图',hint:'只看一根杆。橙色三角是支点 O，青色菱形是质心 G，青色箭头表示重力。保持杆、G 和重力不动，让支点沿杆靠近 G，观察垂直距离 d 缩至零。',draw:momentScene}
]
function render(i,t){
 c.save();c.lineJoin=c.lineCap='round';c.fillStyle=B;c.fillRect(0,0,1280,720)
 try{return scenes[i].draw(t)}finally{c.restore()}
}
window.demo={render,boardLayer,scenes,journey,travel,momentState,momentScene,setFormula,formulas,actors,get tracks(){return tracks}}
