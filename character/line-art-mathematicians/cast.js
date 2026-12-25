/* Head drawings share the eye-line and neck joint of the math-actor atlas.
   Portrait details 0 and 1 adapted from the supplied episode, see DIRECTION.md. */
(function(root){
  'use strict';
  const {cos,sin,PI}=Math;
  const ink='#080808',paper='#fcfcfc',accent='#ffffff',thread='#cccccc';
  function hand(m,side){
    return ShuyuSpriteRig.paint([-44,-16,88,90],(c,i)=>{
      const {path}=ShuyuLineArt.create(c);
      c.scale(side*m.hand*1.07,m.hand*1.04);
      const f=(i-12)/9;
      const P=(p,fill='#fbfbfb')=>path(p,fill,'#080808',1.6);
      P('M-11 -3Q-20 9 -11 32Q-4 39 11 31Q18 20 11 -3Z');
      for(let j=3;j>=0;j--){
        c.save();c.translate(7*j-10,22);
        c.rotate((j-1.5)*(-.14-f*.09));
        const y=[33,36-7*f,32-7*f,26][j];
        P('M-4 0 Q-5 '+(y*.8)+' -9 '+y+'Q-9 '+(y+4)+' -5 '+(y+1)+' Q3 '+(y*.77)+' 4 1');
        c.restore();
      }
      P('M-12 4C-23 11 -24 28 -16 34Q-7 42 -1 35Q0 31 -7 31Q-14 25 -6 18');
      P('M-4 15Q4 17 8 13',null);
    },29,2);
  }
  function portrait(m,id){
    return ShuyuSpriteRig.paint([-124,-216,248,248],c=>{
      c.scale(m.head,m.head);
      const a=ShuyuLineArt.create(c,{black:ink,white:paper});
      const line=(p,w=1.8,col=ink)=>a.path(p,null,col,w);
      const white=(p,w=2)=>a.path(p,paper,ink,w);
      const black=(p,w=2)=>a.path(p,ink,paper,w);
      const dot=(x,y,r,col=ink)=>a.oval(x,y,r,r,col,null);
      const ring=(x,y,rx,ry,angle=0,w=2,col=ink)=>a.oval(x,y,rx,ry,null,col,w,angle);
      white('M-20 -40L-17 0Q3 17 20 0L20 -40Z');
      if(id===0){
        white('M-53 -84 Q-66 -19 6 -6 Q59 -12 59 -86 Q69 -137 12 -141 Q-52 -145 -53 -84Z');
        white('M-48 -85 Q-65 -91 -58 -64 Q-57 -58 -50 -57 M47 -81 Q61 -86 58 -72 L53 -62');
        for(let k=0;k<6;k++)line('M'+(-47+2*k)+' '+(-67+4*k)+'l5 7 M'+(48-k*.9)+' '+(-71+5*k)+'l-3 6',1.3);
        for(let k=0;k<4;k++)line('M-42 '+(-93-k*5)+'q14 -31 54 -26M18 '+(-119+k*3)+'q24 -2 34 14',1.45);
        black('M-54 -75Q-70 -86 -68 -105Q-94 -110 -82 -134Q-69 -158 -24 -157Q15 -174 35 -154Q51 -151 48 -135Q65 -125 58 -111C43 -143 -23 -128 -54 -75Z',2.5);
        line('M-64 -105Q-45 -144 43 -136M-74 -118Q-79 -135 -64 -138M-28 -148L9 -153M32 -140L42 -137',1.7,paper);
        line('M-31 -66Q-19 -80 -6 -66Q-16 -57 -31 -66 M20 -67 Q29 -78 42 -66 Q29 -60 20 -67 M1 -82Q15 -75 9 -51Q17 -46 24 -51L18 -61 M-9 -51Q-17 -47 -20 -38',1.85);
        line('M-10 -35Q1 -39 9 -36Q19 -40 28 -35Q16 -29 0 -32Z M2 -16Q17 -14 26 -22',1.8);
        return;
      }
      if(id===1){
        white('M-51 -78 Q-69 -93 -62 -61L-51 -50 M49 -71Q69 -88 57 -55L46 -46');
        white('M-52 -76Q-61 -147 -13 -151Q48 -164 53 -98L49 -46Q47 -15 1 -2Q-48 -18 -52 -76Z');
        black('M-53 -81Q-59 -146 -18 -152 Q45 -164 54 -98 Q44 -118 28 -124 Q1 -128 -30 -131Q-46 -131 -53 -81Z');
        for(let i=0;i<14;i++)line('M'+(-41+6*i)+' '+(-131+.1*i*i)+'q1 -11 -4 -15',1.5,paper);
        line('M6 -76Q5 -61 -2 -52Q7 -47 16 -52L13 -64 M-34 -60Q-27 -47 -17 -50 M27 -49Q40 -48 43 -57',2);
        black('M-49 -52Q-25 -29 -17 -43Q8 -58 30 -41Q43 -33 49 -54Q56 -22 11 4Q-35 4 -49 -52Z');
        for(let j=-5;j<=5;j++)line('M'+(7+j*8)+' '+(-26-2*Math.abs(j))+'q-5 3 '+(-.5*j)+' '+(23-2.6*Math.abs(j)),1.24,paper);
        black('M4 -49Q-15 -53 -26 -33Q-12 -38 6 -39Q27 -37 35 -33Q26 -51 4 -49Z',1.25);
        line('M-5 -31 Q6 -34 16 -31M1 -27L11 -27',1.9,paper);
        return;
      }
      const polygon=(n,r,cy=-74,yRatio=1,a=-PI/2)=>Array.from({length:n},(_,k)=>
        (k?'L':'M')+(r*cos(a+k*2*PI/n))+' '+(cy+yRatio*r*sin(a+k*2*PI/n))).join('')+'Z';
      if(id===2){
        white('M-60 -120 C-14 -75 20 -176 64 -120 L57 -28C7 -65 -22 17 -66 -22Z');
        for(let i=0;i<6;i++)line('M-61 '+(-128+i*6)+'C-14 '+(-83+i*6)+' 20 '+(-184+i*5)+' 65 '+(-128+i*5),1.8,i<2?paper:ink);
        line('M-59 -32Q-37 -11 -13 -25M30 -38L52 -33',2);
      }else if(id===3){
        for(let k=0;k<8;k++)a.layer(0,-74,1,k*PI/4,()=>{
          black('M-25 -53L0 -99L25 -53Z');line('M0 -92L0 -59',1.4,paper);dot(0,-98,4,paper);
        });
        white(polygon(8,66,-74,1,PI/8));line(polygon(8,61,-74,1,PI/8),1.4);
        dot(5,-108,5);dot(5,-108,2,paper);
      }else if(id===4){
        white('M-74 -17L-63 -128L24 -155L80 -30Z');
        line('M-63 -28L-54 -119L19 -145L69 -39Z M-48 -117Q-14 -94 29 -126M-41 -131Q-15 -101 18 -116');
        for(const [x,y] of [[-63,-128],[24,-155],[80,-30],[-74,-17]]){dot(x,y,7,paper);dot(x,y,3.4)}
      }else if(id===5){
        for(const angle of [-.45,.45])ring(1,-77,96,46,angle,2.5,paper);
        a.oval(0,-74,60,73,paper,ink,2.2,-.23);
        line('M-35 -103C-25 -128 24 -157 35 -103C23 -126 -4 -124 -35 -103Z',1.7);
        dot(85,-118,6,paper);dot(-80,-37,4,paper);
      }else if(id===6){
        white('M-48 -31C-67 -61 -68 -115 -25 -130Q12 -147 73 -164Q83 -134 59 -104C83 -15 -4 12 -48 -31Z');
        for(let i=0;i<6;i++)line('M'+(-57+i*4)+' -79Q-57 '+(-139+i*5)+' 72 '+(-158+i*7),1.7);
        line('M-39 -41Q-23 -11 9 -21M-46 -43Q-34 -11 -4 -15',1.4);
      }else if(id===7){
        white(polygon(6,80,-76));line('M-69 -116L-41 -99L43 -99L69 -116 M-69 -36L-43 -24H43L69 -36 M43 -24L0 3L-43 -24 M-41 -99L0 -156L43 -99 M-69 -116L0 -128L69 -116 M0 -128V-99');
        line('M-64 -104L-55 -98M-65 -96L-55 -89M-65 -88L-55 -80',1.45);
      }else if(id===8){
        for(let j=3;j>=0;j--)a.layer(j*8,-j*10,1,j*.044,()=>black('M-57 -125H60L60 -16H-57Z'));
        white('M-56 -125H60V-16H-56Z');
        line('M-48 -30V-115H49 M-43 -35V-110H29',1.5);
      }else if(id===9){
        const pts=[[-86,-121],[-30,-164],[44,-157],[85,-115],[92,-55],[57,-11],[-47,-8],[-91,-56]];
        for(let i=0;i<pts.length;i++){
          for(const n of [1,3])a.line(...pts[i],...pts[(i+n)%8],paper,1.8);
          dot(...pts[i],6,paper);dot(...pts[i],2);
        }
        a.oval(0,-72,60,63,paper,ink,2.1);ring(0,-72,55,58,0,1.5);
      }else if(id===10){
        white('M-64 -74C-78 -160 17 -178 58 -122Q89 -64 47 -27 C12 5 -58 -8 -64 -74Z');
        line('M-61 -90C-62 -151 55 -97 42 -135C34 -156 -25 -151 -13 -127Q1 -107 28 -132Q24 -147 6 -136Q2 -130 14 -132',2.6);
        for(let k=0;k<6;k++)dot(-41+k*7,-52+k*3,3.2-.44*k);
      }else{
        white('M-60 -121L56 -130L68 -26L-50 -17Z');
        black('M-75 -119L-40 -154L82 -154L55 -117Z');
        line('M-63 -126L-38 -147H67L51 -124Z M71 -140L79 -97',1.5,paper);
        for(let k=0;k<7;k++)dot(-38+13*k,-136,k%2?3:4.5,paper);
        dot(79,-94,5,paper);
        line('M-42 -106L43 -112M-35 -99L-16 -101',1.75);
      }
      line(['M-6 -40Q3 -27 17 -42','M-8 -38Q6 -31 21 -42 M0 -31L10 -32','M1 -41Q10 -32 20 -41'][id%3],2.75);
    },1,2);
  }
  function create(ctx,{characterId,design,portraitIndex,wardrobe={},cues,walk,blinks}={}){
    if(!design||typeof design!=='object'||!Number.isInteger(portraitIndex)||portraitIndex<0||portraitIndex>11)
      throw TypeError('Expected a registered ink mathematician profile');
    const m=root.ShuyuMathModel.model({...design,ink,paper,thread,accent});
    const supplied=root.BallPortraits?.(m,portraitIndex)||{};
    const textures={...supplied,...(wardrobe.textures||{})};
    if(!textures.head)textures.head=portrait(m,portraitIndex);
    const skin=root.ShuyuMathSkin.make(m,{...wardrobe,textures});
    skin.leftHand=hand(m,-1);
    skin.rightHand=hand(m,1);
    skin.Shin=root.ShuyuMathFeet.shin(m);
    const actor=root.ShuyuMathActor.create(ctx,{design:m.spec,skin,cues,walk,blinks,
      rigFactory:root.ShuyuMathFeet.rig});
    return {...actor,characterId,portraitIndex};
  }
  root.ShuyuInkMathCharacter={create};
})(globalThis);
