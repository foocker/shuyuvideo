/* Original engraved teaching figures. Neck and pelvis are local pivots. */
(function(root){
'use strict'
function create(ctx,design='waves'){
 const c=ctx,{path:P,layer:L,oval:O,line}=ShuyuLineArt.create(c)
 const W='#f6f4ea',B='#0c0e10',G='#777b81'
 const {sin,hypot,atan2}=Math
 const dark=design==='bun'
 const cloth=dark?'quads':'triangles'
 const model=ShuyuMathModel.model({preset:dark?'nova':'quill',cloth,sleeve:cloth,arm:115,leg:130,torso:173,glasses:false})
 function texture(d,step=28){
   const p=P(d,B,W,1.9)
   c.save();c.clip(p)
   ShuyuMathSkin.textile(c,cloth,33,[-176,-42,352,540],dark?'#30363a':'#393d43')
   c.beginPath()
   for(let i=-540;i<620;i+=step){
     c.moveTo(i,-100);c.bezierCurveTo(i+30,14,i-24,205,i+14,400)
   }
   c.strokeStyle=dark?'#30363a':'#292d31';c.lineWidth=.85;c.stroke();c.restore()
 }
 function eye(x,y,look,blink,scale=1){
   L(x,y,scale,0,()=>{
    P('M-13 -8Q-5 -15 11 -9 M-13 -7Q-1 -10 7 -9',null,B,1.4)
    if(blink<.94){
      c.save();c.scale(1,1-blink)
      let p=P('M-11 0Q0 -9 11 0Q-1 7 -11 0Z','#fff',B,1.7)
      c.clip(p);O(5*look,-.6,4.6,5.1,B,null);O(5*look+1,-2,.95,.95,W,null);c.restore()
    }
    P('M-11 0Q-1 '+(-8+blink*12)+' 11 0 M-9 5Q-2 9 5 6',null,B,1.4)
   })
 }
 function head(back=false,look=0,blink=0){
   P('M-29 -36L-31 1Q-24 21 0 23Q25 20 31 2L27 -38Z',W,B)
   const fill=dark?'#141619':W,stroke=dark?W:B
   if(dark)O(0,-133,37,28,fill,W,1.9)
   if(!back){
     P('M-48 -87Q-56 -130 0 -130Q54 -126 47 -76L44 -42Q40 -23 15 -9Q-1 -2 -15 -10Q-45 -29 -46 -53Z',W,B,1.9)
     P('M-39 -86Q-29 -118 1 -113Q29 -119 40 -89 M-24 -92Q-3 -98 20 -94 M-18 -88Q0 -92 13 -89',null,G,1)
     eye(-21,-69,look,blink,.91);eye(21,-69,look,blink,.91)
     P('M-3 -70Q-4 -59 -9 -49Q-11 -45 -3 -46Q4 -41 10 -46 M-7 -45L-3 -46 M5 -46L8 -47 M-16 -31Q-4 -34 0 -32Q6 -33 16 -31 M-9 -28Q0 -24 8 -28 M-18 -39Q-24 -34 -21 -28 M15 -41Q21 -39 23 -32 M-8 -16Q-1 -20 6 -17',null,B,1.4)
   }
   const hair=back?'M-50 -116C-38 -150 30 -153 48 -117Q61 -98 55 -74C55 -51 73 -50 60 -34Q68 -7 40 -14Q23 -6 9 -12Q-1 -4 -22 -12Q-51 -1 -64 -22Q-72 -33 -60 -58Q-64 -83 -50 -116Z':
   'M0 -131C-45 -157 -64 -109 -57 -81Q-58 -65 -70 -54Q-77 -34 -61 -32Q-57 -21 -42 -25L-49 -48Q-44 -71 -44 -88Q-40 -111 -19 -109Q-5 -103 11 -111Q39 -115 42 -85L46 -52Q37 -38 43 -28Q66 -19 70 -40Q78 -53 58 -70Q59 -152 0 -131Z'
   const p=P(hair,fill,W,2.1)
   c.save();c.clip(p)
   for(let i=-12;i<13;i++){
     const x=i*5.3,k=i<0?-1:1,lock=1.7*sin(i*.64)
     c.beginPath();c.moveTo(x*.45,-146+3*sin(i));c.bezierCurveTo(x*.85,-132,x+12*k,-115,x+5*k,-95)
     for(let j=0;j<3;j++){
       const y=-95+32*j
       c.bezierCurveTo(x-5*k+lock,y+12+lock,x+16*k+lock,y+19+lock,x+6*k,y+32)
     }
     c.strokeStyle=stroke;c.lineWidth=i%3?.95:1.6;c.stroke()
   }
   c.restore()
   if(dark)for(let i=-2;i<=2;i++)O(i*8,-144,11,8,null,G,1)
   if(back)P('M-44 -9Q1 -18 44 -10L49 14Q-2 25 -49 14Z',B,W)
 }
 function profile(blink){
   P('M-23 4L-23 -38Q-55 -67 -37 -101Q-21 -135 18 -122Q46 -116 46 -85L42 -78Q42 -72 54 -57Q58 -52 43 -51L44 -43L40 -39L42 -30Q43 -20 32 -20L14 -21L16 11Z',W,B,1.6)
   const hair=P('M30 -118C7 -103 23 -93 5 -86Q-6 -79 -11 -70Q-24 -73 -21 -58Q-13 -48 -28 -33C-43 -18 -57 -44 -49 -54Q-66 -64 -54 -81C-61 -114 -31 -137 -11 -130Q17 -139 30 -118Z',dark?B:W,W,2)
   c.save();c.clip(hair)
   for(let j=-5;j<7;j++)L(j*5,0,1,0,()=>P('M15 -137Q-29 -122 -22 -102T-33 -74Q-47 -68 -35 -53T-47 -22',null,G,1.6))
   c.restore()
   P('M-13 -55C-35 -78 -5 -91 -3 -65Q-1 -55 -10 -54 M-16 -66Q-16 -78 -8 -69L-11 -63 M37 -51L41 -52 M30 -40L44 -43 M36 -37L41 -37 M26 -49Q30 -46 30 -38 M25 -85Q35 -92 43 -86 M15 -24L-5 -37 M14 -19L-2 -29 M13 -13L2 -20',null,B,1.45)
   eye(32,-78,1,blink,.78)
   P('M-29 -21Q-10 -6 19 -8L31 7L16 41L-33 8Z',W,B)
   P('M-24 -13Q-2 2 19 -1 M-18 -5Q-4 6 22 6 M0 10L19 16L11 26',null,B,1.5)
 }
 function segment(a,b,r,s,leg=false){
   const d=hypot(b[0]-a[0],b[1]-a[1])
   L(...a,1,atan2(b[1]-a[1],b[0]-a[0]),()=>{
     const p=new Path2D();p.moveTo(-r*.38,-r*.87);p.quadraticCurveTo(d*.4,-r*1.25,d,-s)
     p.bezierCurveTo(d+s*.83,-s,d+s*.78,s,d,s);p.quadraticCurveTo(d*.3,r*1.15,-r*.4,r*.87);p.quadraticCurveTo(-r*1.53,0,-r*.38,-r*.87)
     P(p,B,W,1.75)
     c.save();c.clip(p)
     if(leg){
       for(let i=0;i<4;i++){
         c.beginPath();c.moveTo(d*.23-2*i,r*(.63-.13*i));c.quadraticCurveTo(d*.42,r*.78,d*(.93-.07*i),s*(.56-.32*i));c.strokeStyle=i===0?W:G;c.lineWidth=1;c.stroke()
       }
     }else{
       c.beginPath();c.moveTo(8,-r*.42);c.bezierCurveTo(d*.34,-r*.66,d*.7,-s*.49,d-7,-s*.34)
       c.strokeStyle=G;c.lineWidth=1;c.stroke()
       for(const [x,k] of [[d*.18,-1],[d*.74,1]]){
         c.beginPath();c.moveTo(x-5,-r*.56);c.quadraticCurveTo(x+4,-r*.12,x+11,r*.18)
         c.moveTo(x+4,-r*.38);c.quadraticCurveTo(x+12,-r*.02,x+17,r*.28)
         c.strokeStyle=G;c.lineWidth=1.15;c.stroke()
       }
       c.beginPath();c.moveTo(d*.34,r*.62);c.quadraticCurveTo(d*.48,r*.48,d*.66,r*.56)
       c.strokeStyle=dark?'#4a5055':'#42474b';c.lineWidth=1;c.stroke()
     }
     c.restore()
   })
 }
 function hand(kind){
   const point=kind==='point'
     P(point?'M-7 -10Q8 -13 19 -22L62 -26Q71 -24 66 -19L33 -11Q42 -8 36 -3Q39 2 33 5Q31 17 11 13L-7 11Z':
     'M-5 -11L8 -15Q17 -25 25 -25Q32 -24 25 -18L17 -11L43 -15Q57 -18 54 -12Q64 -12 60 -7L55 -3Q57 1 52 3L35 10L16 14L-5 10Z',W,B,1.25)
     P(point?'M11 -5Q27 -16 34 -11 M20 -4Q30 3 36 -3 M17 1Q27 9 33 5 M15 6L26 12':
     'M14 -5Q24 -5 32 -1 M31 -7L54 -12 M35 0L55 -4 M39 5L51 1',null,B,1.35)
 }
 function arm(a,b,z,kind,angle=0,r=22){
   segment(a,b,r,r*.82);segment(b,z,r*.84,r*.64)
   const u=atan2(z[1]-b[1],z[0]-b[0])
   L(...z,r/22,angle,()=>hand(kind))
   L(...z,r/22,u,()=>{
     P('M-27 -16Q-13 -22 -1 -16L2 13Q-12 20 -26 14Z',B,W,1.55)
     P('M-23 -11Q-13 -15 -3 -11 M-23 9Q-12 14 -2 9',null,G,1.05)
   })
 }
 function floating(t,pose){
   const {legs,far,near,head}=pose
   for(const {hip,knee,ankle,shoe} of legs){
     segment(hip,knee,28,22,true);segment(knee,ankle,21,12,true)
     L(...ankle,1,shoe,()=>{
       P('M-15 -9L10 -12Q17 0 43 5Q60 12 49 20L-16 17Z',B,W,1.75)
       P('M-15 13L49 17 M5 -8L-2 8 M9 -5L4 8 M13 -3L10 7',null,G,1.3)
     })
   }
   arm(far.shoulder,far.elbow,far.wrist,'open',-.18+sin(.83*t)*.18)
   P('M-45 -162Q-24 -187 19 -172Q48 -154 48 -95L42 25L12 11L-27 31L-68 71Q-55 -12 -60 -102Z',B,W,2.1)
   P('M-20 -168L30 -127L15 -112L32 -106L28 13 M-39 -48Q-6 -61 23 -50 M-40 20Q-47 38 -63 50 M-45 -35Q-16 0 7 4 M13 -150Q40 -97 38 -73',null,W,1.45)
   for(let n=0;n<6;n++)O(34,-90+n*16,2.7,2.7,null,W,1.4)
   L(0,-163,.83,head,()=>profile(easeBlink(t,1.64)+easeBlink(t,6.34)))
   arm(near.shoulder,near.elbow,near.wrist,'open',atan2(near.wrist[1]-near.elbow[1],near.wrist[0]-near.elbow[0])+.18+.16*sin(t))
 }
 function coat(){
    texture('M-46 0L-122 24Q-141 26 -147 63L-126 98L-101 179L-130 490L131 490L103 183L139 90Q157 52 125 25L46 0Z',dark?19:29)
      P('M-67 3L-91 47L-71 51L-85 65L25 214L89 52L72 46L80 29L51 1Z',B,W)
      P('M-54 2L0 89L57 0L36 -5L0 10L-42 -5Z',W,B)
      P('M-18 7L-42 40L-8 29L1 62L10 30L38 38L17 6Z',W,B)
      P('M-50 13L59 225 M-59 2L9 152L69 14 M-58 209L-81 224',null,W,1.2)
      for(let i=0;i<4;i++)O(10,206+i*30,4,4,null,W)
 }
 function present(t){
   texture('M-110 28Q-139 21 -151 58Q-164 107 -158 154L-167 178Q-162 207 -169 260L-165 451H-111L-105 186Q-94 124 -94 73Q-97 43 -110 28Z')
   P('M-149 75Q-137 145 -115 165 M-151 165Q-142 152 -124 170 M-161 193L-143 177 M-133 204L-146 266',null,G,1.55)
   const swing=.073*(1-ShuyuLineArt.ease(t,5.28,5.68))
   L(116,54,1,swing,()=>{
     texture('M-17 -22Q-3 -37 13 -23Q34 -7 38 46Q43 68 39 71L49 96Q60 88 68 57L81 39L113 65Q118 89 96 126Q83 156 48 168Q33 172 19 153Q8 139 2 111L-12 70Q-24 50 -21 20Z')
     P('M-14 -18Q3 -1 -4 35 M26 40Q25 68 39 87 M10 84Q36 89 47 108Q33 99 16 104 M51 94Q48 115 64 127 M58 94L76 78 M25 141Q38 155 51 151',null,G,1.55)
     L(89,40,1.26,-.20,()=>hand('point'))
     P('M64 46Q66 33 76 29L86 33Q93 31 104 40Q113 45 110 54L100 67Z',W,B,1.7)
     texture('M66 40Q86 39 113 67L99 92Q82 65 58 66Z')
     P('M59 59Q80 59 98 82',null,G,1.2)
   })
 }
 function scholar(t,x,y,{look=0,blink=0,point=false}={}){
   L(x,y,1,0,()=>{
     coat()
     head(false,look,blink)
     if(point)present(t)
     else{
       arm([-125,54],[-148,187],[-145,327],'open',1.45,30)
       arm([127,59],[144,187],[139,327],'open',1.67,30)
     }
   })
 }
 return {floating,scholar,model,backHead:()=>head(true)}
}
function easeBlink(t,at){return Math.exp(-(((t-at)/.056)**2))}
root.ShuyuLecturer={create,easeBlink}
})(globalThis)
