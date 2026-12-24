(function(root) {
  'use strict';
  const {sin,cos,PI}=Math,{ease,lerp}=root.ShuyuLineArt;
  const tau=PI*2,cx=526,cy=270,R=94,X=703,width=489;
  function sample(t){
    const u=Math.max(0,Math.min(1,(t-4.22)/4.36));
    const f=u-sin(tau*u)*.38/tau,a=tau*f;
    const target=[cx+R*cos(a),cy-R*sin(a)];
    const lookAhead=Math.min(tau,a+.16);
    const look=[lerp(cx+R*cos(lookAhead),X+width*.74,ease(t,8.61,8.99)),
                lerp(cy-R*sin(lookAhead),cy+80,ease(t,8.61,8.99))];
    return {target,look,f};
  }
  function create(canvas,old=false){
    const c=canvas.getContext('2d'),art=root.ShuyuLineArt.create(c);
    const {line,oval,path,layer}=art;
    const actor=old?null:root.ShuyuPenActor.create(c);
    const before=old&&root.ShuyuLineActor.gestures([[0,'hips'],[2.86,'hips'],[3.87,'point'],[8.92,'point'],[10.22,'hips']]);
    const white='#f8f3e8',gold='#ffbc66',teal='#67ead2';
    const bg=document.createElement('canvas');bg.width=1280;bg.height=720;
    const g=bg.getContext('2d'),wash=g.createRadialGradient(766,227,0,766,227,850);
    wash.addColorStop(0,'#172429');wash.addColorStop(.57,'#101619');wash.addColorStop(1,'#07090a');
    g.fillStyle=wash;g.fillRect(0,0,1280,720);
    for(let i=0;i<128;i++){
      g.fillStyle='rgba(251,244,234,'+(.07+(i%7)*.017)+')';
      g.fillRect((i*181+17)%1260,18+(i*97)%579,i%6?1:2,i%6?1:2);
    }
    function text(value,x,y,h,col=white){
      c.fillStyle=col;c.textAlign='center';c.font='italic '+h+'px Georgia,serif';c.fillText(value,x,y);
    }
    const dot=(x,y,r,color)=>oval(x,y,r,r,color,null);
    function diagram(t,{target:[x,y],f}){
      const fade=ease(t,3.85,4.26);
      const end=X+width*f;
      line(cx-R-25,cy,cx+R+26,cy,'#657075',1.25);
      line(cx,cy-R-24,cx,cy+R+24,'#657075',1.25);
      oval(cx,cy,R,R,null,white,2.15);
      for(let i=0;i<60;i++){
        const a=tau*i/60,d=i%5?3:8;
        line(cx+cos(a)*(R-d),cy+sin(a)*(R-d),cx+cos(a)*R,cy+sin(a)*R,'#a3adb1',1);
      }
      for(let i=0;i<=4;i++){
        const px=X+width*i/4;
        line(px,cy-R-14,px,cy+R+14,i?'#354349':'#a7b1ab',1.3);
        text(['0','π/2','π','3π/2','2π'][i],px,cy+R+51,23,'#acb6b6');
      }
      for(const s of [-1,1]){
        line(X,cy+s*R,X+width,cy+s*R,'#39474c',1.2);
        text(String(-s),X-23,cy+s*R+7,21,'#adb9b8');
      }
      line(X-8,cy,X+width+34,cy,'#9eaaa9',1.6);
      path('M1215 265L1226 270 1215 275',null,'#9eaaa9',1.8);
      line(cx,cy,x,y,gold,2.4);dot(cx,cy,4.7,white);
      layer(0,0,1,0,()=>{
        c.setLineDash([6,6]);line(x,y,end,y,gold,1.6);
        c.setLineDash([]);
        line(x,cy,x,y,teal,2.6);line(end,cy,end,y,teal,2.6);
        const curve=new Path2D();
        for(let i=0;i<=224;i++)curve.lineTo(X+width*i*f/224,cy-R*sin(tau*i*f/224));
        path(curve,null,teal,4);
        dot(end,y,7,teal);
      },fade);
      const a=tau*f;
      if(f>.04&&f<.96){
        const p=new Path2D();p.arc(cx,cy,27,0,-a,true);path(p,null,gold,2);
      }
      layer(0,0,1,0,()=>{
        text('y = sin θ',950,528,54,white);
        line(848,551,1052,551,teal,1.4);
      },ease(t,8.94,9.62));
    }
    function debug(state){
      for(const bone of [...state.arms,...state.legs]){
        line(...bone.origin,...bone.joint,'#ec716e',2.1);
        line(...bone.joint,...bone.end,'#ec716e',2.1);
        for(const p of [bone.origin,bone.joint,bone.end])dot(...p,5,'#ec716e');
      }
      for(const foot of state.feet)if(foot.support)dot(foot.ankle[0],665,5,teal);
    }
    function draw(t,showBones=false){
      c.drawImage(bg,0,0);
      c.save();c.translate(36,41);c.scale(.94,.94);
      c.lineJoin='round';c.lineCap='round';c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
      const action=sample(t);
      diagram(t,action);
      const state=root.ShuyuPenActor.sample(t,action);
      oval(state.hip[0]+14,669,150,9,'#05090a',null);
      line(-40,666,1330,666,'#627075',1.3);
      if(old){
        // Match previous reach at first contact. Preserve the old independent
        // wrist/elbow interpolation and closed-form sleeve rendering.
        const p=before(t);
        const blend=ease(t,2.86,3.87)-ease(t,8.92,10.22);
        p.far.wrist[0]+=(action.target[0]-620)*blend;
        p.far.wrist[1]+=(action.target[1]-270)*blend;
        layer(4+state.hip[0],186,1,0,()=>root.ShuyuIllustrator.draw(art,p));
      }else{
        actor.rig.render(state.pose);
        if(showBones)debug(state);
      }
      dot(...action.target,12,'#ffbc6630');dot(...action.target,6.5,gold);
      c.restore();
      return state;
    }
    return {draw,actor};
  }
  root.PenScene={create,sample};
})(globalThis);
