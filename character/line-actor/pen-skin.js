/* Original 2x ink textures. Each part has its own pivot; the limb overlaps are
   painted into the sheets. No requests, font dependency or per-frame rasterizing. */
(function(root){
  'use strict';
  function make({ink='#0b0c0d',paper='#fffdf4',thread='#999e9c',metal='#ffc362',density=2}={}){
    const skin={};
    function part(id,box,draw,frames=1){
      skin[id]=root.ShuyuSpriteRig.paint(box,(c,i)=>{
        const a=root.ShuyuLineArt.create(c,{black:ink,white:paper});
        const dot=(x,y,r,color=paper)=>a.oval(x,y,r,r,color,null);
        const stroke=(p,col=paper,w=1.7)=>a.path(p,null,col,w);
        const hatch=(p,step=13,base=0)=>{
          const geom=a.path(p,ink,null);c.save();c.clip(geom);
          for(let j=-27;j<29;j++){
            const u=j*step;
            stroke('M'+(u-18)+' -100 Q'+(u+20)+' 39 '+(u-36)+' 460',thread,1);
            stroke('M-240 '+(u+base-140)+' Q0 '+(u+base+48)+' 200 '+(u+base+66),thread,.84);
          }
          c.restore();stroke(p,paper,2.2);
        };
        draw({...a,c,i,dot,stroke,hatch});
      },frames,density);
    }
    part('thigh',[-42,-39,84,206],({path,stroke})=>{
      path('M-33 -3Q-23 -45 27 -21 Q42 14 29 83L24 141Q-4 163 -24 141Z',ink,paper,2);
      stroke('M22 68L15 121M-25 26L-18 98',thread,1.2);
    });
    part('shin',[-33,-29,68,184],({path,stroke,oval})=>{
      oval(0,-1,22,22,ink,null);
      path('M-23 -5Q-30 28 -20 86L-22 111 -18 129Q0 139 18 130L15 123 Q25 62 22 -4',ink,paper,2.1);
      stroke('M-17 120L0 124M14 47L11 96M-19 -3L5 3M-15 3L-3 6',thread,1.3);
    });
    part('shoe',[-27,-16,88,43],({path,stroke})=>{
      path('M-17 -8Q-2 -1 14 -9 L30 4Q54 6 54 16Q46 22 -20 20L-21 7Z',ink,paper,2);
      stroke('M-19 14Q15 17 51 13 M14 -3L8 2M21 1L14 6M25 5L22 9',paper,1.6);
    });
    part('coat',[-110,-26,218,327],({path,stroke,hatch})=>{
      hatch('M-23 -11Q-46 3 -76 17 Q-91 40 -70 117 L-68 160 Q-104 251 -98 274 '+
        'Q-29 291 3 275L18 232L29 279 Q61 286 95 268 Q89 227 76 190 L71 150 '+
        'Q99 45 74 17 L35 -14Z',14);
      path('M-31 -8L34 -9 57 13 28 171 2 192 -52 12Z',ink,paper,2);
      stroke('M-64 178Q-14 194 74 174M15 190L18 237M-55 211L-13 218M48 209L75 203',paper,2.3);
    });
    part('lapel',[-74,-21,145,194],({path,stroke,dot})=>{
      path('M-32 -12L0 17 27 -14 51 8 20 58 1 27 -24 53 -49 4Z',paper,ink,2.5);
      path('M-40 36L3 80 42 34 27 164 2 170Z',ink,paper,1.7);
      stroke('M-62 28L-50 68 -57 71 -5 155 M53 25L45 61 54 64 25 144',paper,1.6);
      dot(1,25,11,ink);dot(1,25,6,metal);dot(-1,23,2);
      for(let j=0;j<3;j++)dot(5,95+23*j,2.5);
    });
    part('upper',[-42,-39,84,192],({hatch,stroke})=>{
      hatch('M-36 5 C-36 -39 25 -45 34 -7 Q38 38 25 126Q7 146 -25 126 Q-35 75 -36 5Z',13);
      stroke('M-28 80L-18 111M24 52L19 72',paper,1.4);
    });
    part('lower',[-36,-30,72,171],({hatch,path,stroke})=>{
      hatch('M-26 -4Q-14 -36 18 -17 Q34 -8 27 33L20 112L-21 111 Q-32 63 -26 -4Z',13,4);
      path('M-21 103L20 102 20 119 -20 119Z',ink,paper,1.9);
      stroke('M-24 100L23 99 M-19 115L18 115 M-15 -3L-1 8',paper,1.2);
    });
    // Ten in-betweens articulate the finger. The last distal point is exactly (70,0).
    part('hands',[-10,-31,86,72],({path,stroke,i})=>{
      const u=i/10;
      const k=37+31*u,y=11-11*u;
      path('M-4 -13Q9 -13 14 -16 Q27 -22 35 -12 L'+k+' '+(y-4)+
        'Q'+(k+4)+' '+y+' '+k+' '+(y+4)+' L38 6Q45 14 38 17Q41 22 33 25 Q31 32 19 28L3 15L-4 15Z',paper,ink,2);
      stroke('M38 6L28 3Q11 -12 7 3 M19 9L31 17 38 17M21 18L32 25 M27 4L17 4',ink,1.6);
      path('M8 0Q17 -10 30 0L34 6 Q32 11 20 6L14 10',paper,ink,1.7);
    },11);
    part('head',[-134,-180,220,207],({path,stroke,line,dot,oval})=>{
      oval(-70,-135,41,37,ink,paper,2.2);
      for(let i=0;i<7;i++)oval(-72,-135,35-3*i,15-i*1.1,null,thread,1.2,-.86+.13*i);
      line(-118,-162,-45,-127,ink,6);line(-118,-162,-45,-127,paper,2.8);dot(-121,-164,5,metal);
      path('M-46 -26Q-103 -41 -84 -111 C-70 -175 37 -180 62 -127 Q75 -105 59 -57 L38 -26 L30 10 L-29 5Z',ink,paper,2.1);
      for(let i=0;i<9;i++){
        const x=-82+5.6*i;
        stroke('M'+x+' '+(-63-2*i)+' C'+(x-5)+' -123 '+(-37+i*4)+' '+(-162+5*i)+' '+(3+i*3)+' '+(-151+3*i),paper,1.4);
      }
      path('M-36 -74 Q4 -87 30 -127 Q36 -107 57 -101 L61 -67 Q74 -39 45 -17 Q30 -6 9 -14 '+
        'L3 11 L-28 0L-32 -39 Q-53 -37 -54 -59 Q-49 -73 -36 -61Z',paper,ink,2);
      stroke('M-49 -58Q-44 -63 -40 -52L-42 -48M-27 -40Q-17 -24 2 -17M39 -74L48 -52 38 -51 '+
        'M21 -37Q34 -33 45 -42 M27 -32L36 -33',ink,2);
      for(let i=0;i<4;i++)line(-24+i*4,-42+i*4,-17+i*4,-49+i*3,ink,1);
      dot(-42,-38,5,ink);dot(-42,-38,3,metal);
      oval(7,-74,22,21,paper,null);oval(53,-74,18,18,paper,null);
    });
    part('eyes',[-11,-92,81,38],({i,oval,stroke})=>{
      for(const x of [7,52]){
        const y=-74,s=[1,.84,.55,.24,0][i];
        if(s){
          oval(x,y,7.7,10.5*s,ink,null);
          oval(x+2,y-3*s,2.6,2.6*s,paper,null);
        }else stroke('M'+(x-9)+' -74q9 6 18 0',ink,2.6);
      }
    },5);
    part('glasses',[-46,-121,127,77],({stroke,oval})=>{
      oval(7,-74,21,21,null,ink,3.1);oval(53,-74,17,18,null,ink,3.1);
      stroke('M28 -74L36 -74M-14 -77L-38 -66 M-6 -100Q5 -108 17 -102 M43 -99Q51 -105 60 -100',ink,2.7);
      stroke('M-8 -80L-3 -87 M40 -79L45 -86','#9f9f9f',1);
    });
    part('earring',[-9,-3,18,29],({dot,line})=>{
      line(0,0,0,15,ink,2);dot(0,14,5,ink);dot(0,14,3.5,metal);
    });
    return skin;
  }
  root.ShuyuPenSkin={make};
})(globalThis);
