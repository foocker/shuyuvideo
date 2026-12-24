/* Original ink wardrobe. Texture coordinates live on each panel, with no world
   translation or time. Each assembled skin can be shared by multiple actors. */
(function(root){
  'use strict';
  const {sin,cos,PI}=Math;
  const glyphs=[
    'M-6 -2Q-5 -5 -1 -4H6M-2 -4Q-1 2 -4 5M3 -4L2 3Q2 6 5 4',
    'M5 -4L4 -6H-4L1 0L-4 6H4L5 4',
    'M-6 0H-4L-2 5L1 -5H6',
    'M-4 6Q0 9 0 0T4 -6',
    'M0 0C-9 -13 -9 13 0 0C9 -13 9 13 0 0',
    'M-4 0H4M0 -4V4'
  ];
  function textile(c,kind,pitch,box,thread){
    const [x0,y0,width,height]=box,x1=x0+width,y1=y0+height;
    c.strokeStyle=thread;c.lineWidth=1.28;c.beginPath();
    if(kind==='gradient'){
      // Integral curves of grad(y + .78*k*sin(x/k)*sin(y/k)). Since dy/dt
      // stays positive, integrate dx/dy using the midpoint method.
      const k=pitch*1.75;
      const dx=(x,y)=>.78*cos(x/k)*sin(y/k)/(1+.78*sin(x/k)*cos(y/k));
      c.lineWidth=1.15;
      for(let seed=x0-4*k;seed<=x1+4*k;seed+=pitch*.40){
        let x=seed;
        c.moveTo(x,y0);
        for(let y=y0;y<y1;y+=2){
          x+=2*dx(x+dx(x,y),y+1);c.lineTo(x,y+2);
        }
      }
    }else if(kind==='triangles'||kind==='quads'){
      const tri=kind==='triangles',h=tri?pitch*.866:pitch;
      for(let j=0;j<=height/h+1;j++){
        const y=y0+j*h;
        c.moveTo(x0,y);if(tri)c.lineTo(x1,y);else c.quadraticCurveTo(0,y+pitch*.28,x1,y);
      }
      for(const slope of tri?[-1/Math.sqrt(3),1/Math.sqrt(3)]:[0]){
        for(let x=x0-Math.ceil(height/pitch)*pitch;x<x1+height;x+=pitch){
          c.moveTo(x,y0);
          if(tri)c.lineTo(x+slope*height,y1);
          else c.bezierCurveTo(x+pitch*.73,height*.24,x-pitch*.56,height*.64,x,y1);
        }
      }
    }else if(kind==='circles'||kind==='symbols'){
      const h=kind==='circles'?pitch*.87:pitch*1.03;
      for(let j=0;j<=height/h+1;j++)for(let i=-1;i<=width/pitch+1;i++){
        const x=x0+pitch*(i+.5*(j%2)),y=y0+h*j;
        if(kind==='circles'){
          const r=pitch*.46;
          c.moveTo(x+r,y);c.arc(x,y,r,0,2*PI);
          if((i+j)%3===0){c.moveTo(x+r*.40,y);c.arc(x,y,r*.4,0,2*PI)}
        }else{
          c.save();c.translate(x,y);c.scale(pitch/19,pitch/19);
          c.lineWidth=1.65;c.stroke(new Path2D(glyphs[(i+2*j+6)%6]));c.restore();
        }
      }
    }
    c.stroke();
  }
  function make(m,{density=2,patterns={},textures={}}={}){
    const {spec,torso:t,shoulders:s,waist:w,beltY:b,upper,lower}=m;
    const {ink,paper,thread,accent,face,cut,pitch}=spec;
    const skin={};
    function part(id,box,draw,frames=1){
      if(textures[id]){skin[id]=textures[id];return}
      skin[id]=root.ShuyuSpriteRig.paint(box,(c,i)=>{
        const a=root.ShuyuLineArt.create(c,{black:ink,white:paper});
        const line=(p,color=paper,width=1.9)=>a.path(p,null,color,width);
        const dot=(x,y,r,color=paper)=>a.oval(x,y,r,r,color,null);
        const cloth=(p,type=spec.cloth)=>{
          const shape=a.path(p,ink,null);
          c.save();c.clip(shape);
          if(patterns[type])patterns[type](c,{box,pitch,thread,part:id,model:m});
          else textile(c,type,pitch,box,thread);
          c.restore();line(shape,paper,2.25);
        };
        draw({...a,c,i,cloth,dot,line});
      },frames,density);
    }
    const wide=spec.cut==='jacket'?27:spec.cut==='dress'?22:24;
    for(const [id,len] of [['Thigh',m.thigh],['Shin',m.shin],['Upper',upper],['Lower',lower]]){
      const arm=id==='Upper'||id==='Lower',top=id==='Upper'||id==='Thigh';
      const a=arm?(top?wide:wide-5):(top?m.hip+4:19);
      const d=arm?(top?wide-5:16):(top?19:14);
      part(id,[-42,-42,84,244],({path,cloth,line})=>{
        const p=`M${-a} 0C${-a} ${-a*1.4} ${a} ${-a*1.4} ${a} 0
          Q${a+3} ${len*.37} ${d} ${len}
          C${d} ${len+d*1.29} ${-d} ${len+d*1.29} ${-d} ${len}
          Q${-a-4} ${len*.46} ${-a} 0Z`;
        if(arm)cloth(p,spec.sleeve);
        else{
          path(p,ink,paper,2);
          line(`M${a-7} 0Q${a-4} ${len*.44} ${d-5} ${len-6}M${3-a} 8L${5-d} ${len-26}`,thread,1.2);
        }
        if(!top){
          const y=len-13;
          path(`M${-d-2} ${y} Q0 ${y+6} ${d+2} ${y} L${d+1} ${len+2} Q0 ${len+8} ${-d-1} ${len+2}Z`,ink,paper,1.8);
          line(`M${-d} ${y+5}Q0 ${y+10} ${d} ${y+5}`,arm?accent:paper,1.5);
          line('M-13 -3Q-6 5 8 6 M-12 4L-5 9',paper,1.2);
        }
      });
    }
    for(const side of [-1,1]){
      const name=side<0?'left':'right';
      part(name+'Foot',[-51,-25,102,50],({c,path,line})=>{
        c.scale(side,1);
        path('M-15 -10Q-2 -4 13 -10Q14 1 33 3Q46 4 46 13Q26 19 -15 16Z',ink,paper,2);
        line('M-14 11Q17 14 45 9 M16 -3L11 2 M21 0L16 5 M25 2L20 7',paper,1.6);
      });
      part(name+'Hand',[-46,-24,92,94],({c,i,path,oval,line})=>{
        // Palm in +Y. The extended index ends exactly at (0,56) in this space.
        c.scale(side*m.hand,m.hand);
        const open=Math.min(i/14,1),point=Math.max(0,i/14-1);
        oval(0,7,13,19,paper,ink,1.7);
        path('M-12 1Q-17 9 -16 22L-11 30Q0 38 15 28Q21 13 12 1',paper,ink,1.7);
        for(let j=3;j>=0;j--){
          c.save();
          const reach=j?open*(1-point):open;
          c.translate(-11+7.7*j+point*(j?3:11),22);
          c.rotate((j-1.25)*.146*reach*(1-point));
          const y=10+reach*[24,28,24,17][j];
          path(`M-4 0L-3.9 ${y-4}C-3.7 ${y+1.2} 3.7 ${y+1.2} 3.9 ${y-4}L4 0`,paper,ink,1.7);
          if(reach>.52)line(`M-2 ${y-9}l3 1`,ink,1.1);
          c.restore();
        }
        const thumb=open*(1-point);
        path(`M-12 6 C-19 11 ${-20-9*thumb} ${15+6*thumb} ${-17-11*thumb} ${23+5*thumb}
          Q${-15-10*thumb} ${28+4*thumb} ${-10-11*thumb} ${24+thumb*2}L${1-13*thumb} 18`,paper,ink,1.7);
        line('M-7 10Q1 14 9 10',ink,1.3);
      },29);
    }
    part('body',[-142,-32,284,338],({path,line,cloth,dot})=>{
      const hem=t+(cut==='dress'?96:cut==='jacket'?54:22);
      const flare=w+(cut==='dress'?54:cut==='jacket'?21:9);
      const tail=cut==='jacket'?`L16 ${hem+4} 0 ${t+5} -17 ${hem+4} -${flare} ${hem-7}`:
        `Q0 ${hem+14} ${-flare} ${hem-7}`;
      cloth(`M-23 -13L23 -13Q${s} 0 ${s+9} 17Q${s+15} 48 ${w} ${b} Q${w+5} ${t+6} ${flare} ${hem-7} ${tail}
        Q${-w-5} ${t+6} ${-w} ${b} Q${-s-15} 48 ${-s-9} 17Q${-s} 3 -23 -13Z`);
      if(cut==='dress'){
        path('M-30 -8Q-5 38 34 -7L41 6 Q2 63 -40 6Z',ink,paper,2.1);
        path(`M${-w} ${b-8} Q0 ${b} ${w} ${b-8} V${b+5} Q0 ${b+17} ${-w} ${b+5}Z`,ink,paper,1.7);
        dot(0,34,10,ink);dot(0,34,7,accent);dot(0,34,3,ink);
        for(let i=-2;i<=2;i++)line(`M${i*w/3} ${b+15}Q${i*w/2.5} ${t+30} ${i*flare/3} ${hem-9}`,paper,1.6);
      }else{
        path(`M-30 -9L30 -9L3 ${b-29}Z`,paper,ink,2);
        if(cut==='vest'){
          path('M-27 -3L-13 17 2 12 20 23 29 -4L12 -14Z',ink,paper,2);
          path('M-5 15L4 9 18 56 4 73 -1 59Z',ink,paper,1.9);
          line(`M${-w+7} ${b-10}l26 5 M${w-7} ${b-10}l-26 5`,paper,3);
        }else{
          path('M-20 8L3 17 26 8 24 31 3 23 -20 33Z',ink,paper,1.7);
          for(const side of [-1,1])line(`M${side*28} -3L${side*48} 20 ${side*36} 24 ${side*46} 31 3 ${b-22}`,paper,2.2);
        }
        path(`M-7 ${b-37}L7 ${b-37} 10 ${t+8} -6 ${t+8}Z`,ink,paper,1.6);
        for(let i=0;i<3;i++)dot(1,b-26+17*i,2.8,i?paper:accent);
        line(`M${w-7} ${b-28} Q${w-10} ${b+12} 7 ${b+5}`,accent,2);
      }
    });
    function headPart(id,draw,count=1){
      const box=id==='head'?[-120,-208,240,238]:[-70,-120,144,74];
      part(id,box,(p)=>{p.c.scale(m.head,m.head);draw(p)},count);
    }
    headPart('head',({path,oval,dot,line})=>{
      if(['triangle','square','circle'].includes(face)){
        path('M-20 -35L-16 0Q1 10 18 0L20 -35Z',ink,paper,2);
        if(face==='triangle'){
          path('M-78 -14L0 -153L78 -14Z',paper,ink,2);
          line('M-65 -21L0 -137L65 -21Z M-54 -38L-35 -38 M-43 -38V-22',ink,1.55);
          dot(0,-152,5,accent);dot(-77,-14,5,accent);dot(77,-14,5,accent);
        }else if(face==='circle'){
          oval(0,-74,62,62,paper,ink,2.4);
          oval(0,-74,56,56,null,ink,1.5);
          oval(0,-111,83,16,null,accent,2.8,-.18);
          dot(74,-129,6.5,accent);dot(75,-130,2.4,ink);
          line('M-40 -84Q-39 -105 -12 -107',ink,2.5);
        }else{
          path('M-57 -130L-34 -145H80V-34L57 -13H-57Z',ink,paper,2.5);
          path('M-57 -130H57V-13H-57Z',paper,ink,2.5);
          line('M57 -130L80 -145 M63 -118L74 -126M63 -106L74 -114M63 -94L74 -102',paper,1.8);
          path('M-49 -121H-32V-104H-49Z',accent,ink,2);
          line('M-43 -27H-12M-43 -32V-21M-33 -31V-23M-23 -31V-23',ink,1.5);
        }
        line('M-5 -39Q8 -30 22 -42',ink,2.55);
        return;
      }
      if(face==='bun'){
        oval(-28,-135,39,35,ink,paper,2.5);
        for(let j=0;j<7;j++)oval(-29,-136,35-j*3,15-j*1.7,null,thread,1.25,-1.28+j*.18);
        line('M-80 -153L6 -115',ink,7);line('M-80 -153L6 -115',paper,3);
        path('M-82 -164L-80 -155 -71 -153 -80 -150 -83 -141 -86 -150 -94 -153 -86 -156Z',accent,null);
        path('M-59 -50 Q-86 -109 -42 -133 C4 -157 72 -130 60 -65 L45 -28 -38 -26Z',ink,paper,2);
      }else if(face==='curls'){
        for(let j=0;j<11;j++){
          const a=PI*(.94+1.10*j/10),x=55*cos(a),y=-72+47*sin(a);
          oval(x,y,18,22,ink,paper,2.2,a);
          oval(x,y,11,13,null,thread,1.2,a+.5);
        }
      }else{
        path('M-50 -39Q-76 -59 -60 -93Q-84 -91 -67 -113Q-60 -128 -35 -125Q-19 -148 7 -137 Q48 -149 56 -121 Q78 -119 64 -88 L61 -61 L45 -40Z',paper,ink,2);
        for(let j=0;j<6;j++)
          line(`M${-58+j*3} ${-106+j*4}Q${-22+j*7} ${-147+j*6} ${29+j*5} ${-123+j*3}`,ink,1.3);
      }
      path('M-22 -39L-20 -4Q3 20 24 -3L25 -39Z',paper,ink,2);
      for(const side of [-1,1]){
        oval(side*51,-55,10,14,paper,ink,2);
        line(`M${side*57} -58q${-side*8} -8 ${-side*7} 6`,ink,1.8);
      }
      const jaw=face==='beard'?'Q48 -20 9 -12Q-35 -14 -46 -45':'Q43 -27 10 -14Q-26 -19 -45 -49';
      path('M-48 -60 Q-64 -128 -3 -124Q53 -130 52 -69 L48 -46'+jaw+'Z',paper,ink,2.4);
      if(face==='bun'){
        path('M-53 -53 Q-82 -118 -22 -132 Q34 -143 54 -106L55 -79 Q36 -91 24 -113Q8 -86 -43 -83Z',ink,paper,1.7);
        for(let i=0;i<6;i++)
          line(`M${-55+2*i} ${-72-3*i}Q${-39+5*i} ${-132+4*i} ${15+i} ${-129+3*i}`,thread,1.3);
        dot(-51,-41,5,ink);dot(-51,-41,3.6,accent);
        line('M-51 -39L-51 -22',paper,1.6);dot(-51,-22,4,accent);
      }else if(face==='curls'){
        path('M-52 -59 Q-70 -93 -44 -121 Q0 -148 45 -122 Q68 -109 53 -83Q34 -87 29 -110 Q12 -84 0 -101Q-19 -79 -31 -99 L-47 -72Z',ink,paper,2);
        for(let i=-2;i<3;i++)
          line(`M${i*17-7} -109q-8 -14 6 -15q15 0 8 11q-9 6 -9 -2`,paper,1.45);
      }else{
        line('M-42 -87Q-33 -121 7 -121M-39 -88Q-25 -115 3 -117M18 -119Q35 -119 42 -104',ink,1.3);
        path('M-45 -51Q-27 -28 -9 -39L18 -42Q38 -37 50 -52 Q56 -14 24 2L3 7 Q-51 -5 -45 -51Z',ink,paper,1.7);
        for(let i=-4;i<=4;i++)
          line(`M${i*9+3} -29 Q${i*8} -17 ${i*6+2} ${2-Math.abs(i)*3}`,paper,1.36);
        path('M8 -47C-9 -51 -14 -26 -35 -41Q-26 -21 7 -36Q36 -23 43 -43 Q33 -31 19 -45Z',ink,paper,1.8);
        line('M1 -29Q10 -32 21 -29',paper,2.1);
      }
      line('M10 -68 L19 -49 10 -46',ink,2.25);
      if(face!=='beard')line('M-4 -36Q11 -30 24 -39 M4 -30Q10 -28 13 -31',ink,1.95);
      for(let j=0;j<4;j++)line(`M${-38+j*4} -50l4 -4`,ink,1.06);
    });
    headPart('eyes',({i,line,oval})=>{
      const h=1-i/8;
      for(const x of [-16,30]){
        if(i===8)line(`M${x-9} -67q9 5 18 0`,ink,2.8);
        else{
          oval(x,-67,6.4,h*8.3,ink,null);
          oval(x+1.7,-67-3*h,1.9,h*2,paper,null);
        }
      }
    },9);
    headPart('brows',({line})=>line(face==='triangle'?
      'M-25 -83Q-17 -88 -9 -84 M16 -84Q23 -87 30 -81':
      'M-34 -86Q-21 -94 -9 -88 M20 -88Q33 -93 42 -86',ink,face==='beard'?3.9:2.8));
    headPart('frames',({line,oval})=>{
      if(!spec.glasses)return;
      for(const x of [-16,30]){
        oval(x,-67,19,face==='beard'?15:18,null,ink,2.8);
        line(`M${x-13} -70l4 -5`,'#969691',1.25);
      }
      line('M-35 -68L-51 -61M3 -68Q7 -72 11 -68M49 -68L52 -66',ink,2.2);
    });
    return skin;
  }
  root.ShuyuMathSkin={make,textile};
})(globalThis);
