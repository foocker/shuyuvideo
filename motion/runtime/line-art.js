/* Canvas drawing tools for the optional black ground and engraved line style.
   Coordinates are in the caller's world. Every operation is independent of wall time. */
(function (root) {
  'use strict';
  const clamp = t => Math.max(0, Math.min(1, t));
  const lerp = (a,b,u) => a+(b-a)*u;
  function ease(t, a=0, b=1) {
    const u = clamp((t-a)/(b-a));
    return u*u*(3-2*u);
  }
  // Rows [absolute seconds, ...channels]. Keys may hold values for a reading pause.
  function track(rows) {
    if (!rows.length || rows.some((r,i) => r.length < 2 || r.length !== rows[0].length ||
        !r.every(Number.isFinite) || (i && r[0] <= rows[i-1][0]))) throw new Error('Invalid pose keys');
    return t => {
      if (!Number.isFinite(t)) throw new TypeError('Frame time must be finite');
      const i = rows.findIndex(r => r[0]>=t);
      if (i<=0) return rows[i===0?0:rows.length-1].slice(1);
      if (rows[i][0]===t) return rows[i].slice(1);
      const a = rows[i-1], b = rows[i], u = ease(t,a[0],b[0]);
      return b.slice(1).map((v,j)=>lerp(a[j+1],v,u));
    };
  }
  function create(c, options={}) {
    const palette = {black:'#060606', white:'#fafafa', guide:'#5ce2ce', focus:'#ff941b', ...options};
    const {black, white} = palette;
    function layer(x,y,scale,angle,draw,alpha=1) {
      if (alpha<=0 || !scale) return;
      c.save();
      try {
        c.translate(x,y); c.rotate(angle); c.scale(scale,scale);
        c.globalAlpha *= clamp(alpha);
        draw();
      } finally { c.restore(); }
    }
    function path(p, fill=null, stroke=white, width=1.8) {
      const geom = typeof p==='string' ? new Path2D(p) : p;
      if (fill) {c.fillStyle=fill; c.fill(geom);}
      if (stroke) {c.strokeStyle=stroke; c.lineWidth=width; c.stroke(geom);}
      return geom;
    }
    function oval(x,y,rx,ry,fill,stroke=white,width=1.5,angle=0) {
      const p = new Path2D();
      p.ellipse(x,y,Math.abs(rx),Math.abs(ry),angle,0,2*Math.PI);
      return path(p,fill,stroke,width);
    }
    function line(x,y,x2,y2,color=white,width=1.5) {
      c.beginPath(); c.moveTo(x,y); c.lineTo(x2,y2);
      c.strokeStyle=color; c.lineWidth=width; c.stroke();
    }
    function cloth(p, pattern='triangles', angle=0, pitch=16, weight=1.15) {
      const geom = path(p,black,null);
      c.save(); c.clip(geom); c.rotate(angle);
      const h = Math.max(5,pitch);
      const q = new Path2D();
      if (pattern==='triangles') {
        for (let j=0;j<3;j++) {
          const a = j*Math.PI/3, x=Math.cos(a), y=Math.sin(a);
          for (let k=-30;k<=30;k++) {
            q.moveTo(k*h*x-440*y,k*h*y+440*x);
            q.lineTo(k*h*x+440*y,k*h*y-440*x);
          }
        }
      } else if (pattern==='flow') {
        c.setLineDash([h*.43,h*.41]);
        for (let i=-22;i<=22;i++) {
          q.moveTo(i*h,-380);
          q.bezierCurveTo(i*h-38,-75,i*h+54,80,i*h,370);
        }
      } else if (pattern==='grid') {
        for (let i=-20;i<=20;i++) for (let j=0;j<2;j++) {
          const a=i*h;
          if (j) {q.moveTo(-320,a);q.bezierCurveTo(-85,a-38,50,a+50,320,a);}
          else {q.moveTo(a,-320);q.bezierCurveTo(a+34,-95,a-36,55,a,320);}
        }
      } else if (pattern!=='plain') throw new Error('Unknown hatch');
      path(q,null,'#dadada',weight);
      c.restore();
      path(geom,null,white,Math.max(1.5,weight*1.55));
    }
    // Tapered sleeve. The hatch rotates with each bone around its proximal joint.
    function sleeve(a,b,wide,narrow,pattern,pitch=16,weight=1.15) {
      const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);
      if (d<1) return;
      layer(a[0],a[1],1,Math.atan2(dy,dx)-Math.PI/2,()=>{
        const p=new Path2D();
        p.moveTo(-wide,0); p.arc(0,0,wide,Math.PI,2*Math.PI);
        p.lineTo(narrow,d);p.quadraticCurveTo(0,d+6,-narrow,d);p.closePath();
        cloth(p,pattern,.06,pitch,weight);
      });
    }
    function sky(width,height,seed=37,count=1100) {
      const plate=document.createElement('canvas');
      plate.width=width;plate.height=height;
      const g=plate.getContext('2d');
      const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      const bg=g.createRadialGradient(width*.51,0,0,width*.51,0,height*.9);
      bg.addColorStop(0,'#252525');bg.addColorStop(1,black);
      g.fillStyle=bg;g.fillRect(0,0,width,height);
      for(let i=0;i<count;i++) {
        const x=next()*width,y=next()*height,r=.25+next()**6*1.85;
        g.globalAlpha=.18+next()*.72;g.fillStyle=white;
        g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
      }
      return plate;
    }
    return {palette,layer,path,oval,line,cloth,sleeve,sky};
  }
  root.ShuyuLineArt={create,track,clamp,lerp,ease};
})(globalThis);
