/* Original pen-and-ink illustrator. Local origin is the collar, positive y points down.
   The point pose returns the fingertip in figure coordinates, including body motion. */
(function(root) {
  'use strict';
  const tipLength=96;
  function tip(pose) {
    const {angle,wrist}=pose.far;
    return [wrist[0]+tipLength*Math.sin(angle), pose.bounce+wrist[1]-tipLength*Math.cos(angle)];
  }
  function draw(art,pose,{gaze=[.6,0],blink=0,brow=0,pattern='grid',pin=art.palette.focus}={}) {
    const {black:k,white:w}=art.palette;
    const {layer,oval,path,line,cloth}=art;
    const {arm}=root.ShuyuLineActor;
    function indexFinger(){
      path('M-23 9 Q-37 -11 -33 -35 L-27 -86 Q-26 -100 -17 -94 Q-14 -89 -14 -48 '+
        'Q-5 -62 2 -46 Q12 -54 17 -39 Q32 -45 33 -26 Q33 -5 20 9Z',w,k,2.4);
      path('M-17 -46L-9 -30M2 -46L8 -28M17 -39L20 -26 M-23 -24 Q-7 -42 6 -18L-3 -6',null,k,2);
      // Keep the contact point on the wrist axis after rotating the hand.
    }
    function fist(){
      path('M-22 9 Q-32 -5 -33 -30 Q-29 -49 -16 -42 Q-11 -55 2 -44 Q16 -51 18 -39 '+
        'Q36 -41 32 -19 L23 9Z',w,k,2.3);
      path('M-17 -42L-14 -28M2 -44L4 -28M18 -39L18 -22M-29 -18Q10 -39 8 -13L-8 -7',null,k,2.1);
    }
    function face(){
      // Chignon, hairpin, nape and the far contour.
      oval(-76,-160,46,42,k,w,2);
      for(let i=0;i<6;i++)oval(-76,-160,39-i*4,18-i*2,null,w,1.2,-1+i*.17);
      line(-138,-194,-45,-146,k,7);line(-138,-194,-45,-146,w,3);
      oval(-141,-195,6,6,pin,k);
      path('M-53 -32 Q-105 -38 -100 -105 C-106 -176 -23 -207 39 -178 Q101 -158 81 -94 '+
        'L45 -32 L44 9 L-32 28 Z',k,w,2.4);
      path('M-37 -92 Q4 -101 37 -147 Q48 -122 71 -118 L72 -72 Q86 -43 57 -17 '+
        'Q39 0 11 -10 L4 12 L-26 0 L-38 -44 Q-63 -44 -61 -69 Q-55 -82 -37 -69Z',w,k,2);
      path('M-55 -68Q-50 -74 -43 -61L-47 -54 M-33 -50Q-18 -27 0 -21 M46 -87L59 -58 44 -56 '+
        'M29 -39Q41 -36 54 -44 M35 -33L44 -33',null,k,2.4);
      for(let i=0;i<8;i++){
        const y=i*8;
        path('M'+(-88+i*6)+' '+(-72-y*.46)+'Q'+(-113+i*9)+' '+(-145-y*.35)+' '+
          (-6+i*6)+' '+(-179+i*4),null,w,1.4);
      }
      for(let i=0;i<5;i++)line(-28+i*3,-51+i*4,-22+i*3,-62+i*5,k,1);
      oval(-44,-43,5,7,k,w);
      oval(-44,-32,3,4,pin,null);
      for(const [x,s] of [[8,1],[64,.8]]){
        layer(x,-85,s,0,()=>{
          oval(0,0,25,24,w,k,3.5);
          if(blink<.92) {
            const dx=gaze[0]*8,dy=gaze[1]*6;
            oval(dx,dy,9,12*(1-blink),k,null);
            oval(dx+3,dy-4*(1-blink),2.5,2.5*(1-blink),w,null);
          }else path('M-12 2Q0 8 13 1',null,k,2.6);
          path('M-14 '+(-30-6*brow)+'Q-2 '+(-37-6*brow)+' 13 -31',null,k,3);
          path('M-17 -7Q-15 -13 -9 -16',null,'#828282',1.2);
        });
      }
      line(33,-85,44,-85,k,3);line(-17,-87,-38,-75,k,3);
    }
    layer(0,pose.bounce,1,0,()=>{
      arm(art,[88,51],pose.far,()=>layer(21,0,1,0,indexFinger),pattern);
      cloth('M-37 -10L-107 21Q-143 70 -118 128L-94 220 Q-156 353 -144 520L133 520 '+
        'Q153 374 101 238 L113 86Q126 21 55 1Z',pattern,.43,21,1.2);
      path('M-39 -4L-4 35L33 -6L55 8L17 71L-6 42L-26 63L-61 5Z',w,k,2.3);
      path('M-57 47L-11 108L56 37L86 459H-76Z',k,w,2);
      path('M-20 116L-43 390 M19 104L44 393 M-66 319Q-14 346 70 314',null,w,1.5);
      for(let i=0;i<5;i++)oval(-6,134+i*30,3,3,w,null);
      oval(-4,44,10,10,k,w,2);oval(-4,44,5,5,pin,null);
      layer(0,0,1,pose.tilt,face);
      arm(art,[-87,60],pose.near,fist,pattern);
    });
  }
  root.ShuyuIllustrator={draw,tip};
})(globalThis);
