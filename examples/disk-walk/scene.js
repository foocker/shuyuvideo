(() => {
  'use strict';
  const c = document.getElementById('map').getContext('2d');
  const {cx,cy,radius,walk,stations,ramp,legendY} = diskWalk;
  const ink = '#103944', paper = '#fff6e2', teal = '#087d7b', orange = '#cd4825';
  function line(x, y, a, b, color, width) {
    c.strokeStyle = color; c.lineWidth = width;
    c.beginPath(); c.moveTo(x,y); c.lineTo(a,b); c.stroke();
  }
  function circle(x,y,r,fill,stroke,width) {
    c.beginPath(); c.arc(x,y,r,0,Math.PI*2);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
  }
  function label(text,x,y,size,color,align='center') {
    c.textAlign = align; c.fillStyle = color; c.font = size+'px map, sans-serif';
    c.fillText(text,x,y);
  }
  function ground() {
    circle(0,0,radius+20,null,'#f1be63',4);
    circle(0,0,radius,paper,'#f1be63',9);
    c.save(); c.clip();
    for (let i=0; i<24; i++) {
      const a = Math.PI*i/12;
      line(0,0,radius*Math.cos(a),radius*Math.sin(a),'#e9e3ce',2);
    }
    stations.slice(1).forEach(({x}) => circle(0,0,x,null,'#dedec6',3));
    c.restore();
    line(-radius,0,radius,0,ink,5);
    circle(0,0,10,orange);
    circle(radius,0,10,'#f1be63',ink,4);
  }
  // One faint registration print per group, always captured with both boots
  // on the ground. Offscreen compositing prevents overlaps from darkening it.
  const stamp = document.createElement('canvas');
  stamp.width = 440; stamp.height = 570;
  const pen = stamp.getContext('2d');
  pen.translate(210,570);
  ShuyuSurveyor.draw(pen, ShuyuSurveyor.pose(walk.at(0)));

  function draw(t) {
    const {cam,steps,walker,pose} = diskWalk.at(t);
    c.fillStyle = ink; c.fillRect(0,0,1920,1080);
    for (let i=0; i<100; i++) {
      const x = (i*731 + 131)%1920, y = (i*i*31+59)%1080;
      circle(x,y,1+i%3,'#f3d999');
      if (i%7 === 0) {
        line(x-7,y,x+7,y,paper,2); line(x,y-10,x,y+10,paper,2);
      }
    }
    c.save();
    c.translate(960+(cx-cam.x)*cam.z,540+(cy-cam.y)*cam.z);
    c.scale(cam.z,cam.z);
    ground();
    c.save();
    c.globalAlpha = ramp(t,1.75,2.2);
    label('圆盘里的等长步',-200,-648,60,ink,'left');
    label('每 4 步的双曲距离  =  ln 3',-196,legendY,37,teal,'left');
    label('半径  r',-200,112,38,ink,'left');
    c.restore();
    line(0,0,walk.marks[walker.landed].x,0,orange,7);
    walk.marks.forEach(({x},i) => {
      if (i%4 && i<=walker.landed) line(x,4,x,21,orange,5);
    });
    stations.forEach(({x,scale},i) => {
      if (i<4 && steps>4*i+1) {
        c.save();
        c.globalAlpha = .29 * ramp(steps,4*i+1,4*i+1.6);
        c.drawImage(stamp,x-210*scale,-570*scale,440*scale,570*scale);
        c.restore();
      }
      if (walker.landed < i*4) return;
      const {labelX, labelY, label: text} = stations[i];
      c.save();
      c.globalAlpha = i===0 ? ramp(t,1.75,2.2) : ramp(steps,4*i,4*i+.35);
      if (i===4) {
        line(x,5,x,120,ink,3);
        line(x,120,labelX,labelY-55,ink,3);
      } else line(x,5,labelX,labelY-55,ink,3);
      circle(x,0,8,orange);
      label(text,labelX,labelY,43,ink);
      c.restore();
    });
    ShuyuSurveyor.draw(c, pose);
    // A second, fixed view shows the small prop without moving the main camera.
    if (t > 10) {
      c.save();
      c.globalAlpha = ramp(t,10,10.52);
      const x = 1353, y = -34, z = 3.5, a = 960, b = -475, r = 220;
      circle(x,y,r/z,null,teal,3);
      line(a+145,b+160,x-42,y-46,teal,3);
      label('局部 × 3.5',a-258,b-56,36,teal,'right');
      circle(a,b,r,paper,teal,6);
      c.clip();
      c.translate(a-z*x,b-z*y); c.scale(z,z);
      line(x-60,0,x+60,0,ink,2);
      walk.marks.slice(12).forEach(({x},i) => {
        if (walker.landed >= i+12) line(x,1,x,5,orange,2);
      });
      ShuyuSurveyor.draw(c,pose);
      c.restore();
    }
    c.restore();
  }
  const clock = {time:0, get t(){return this.time}, set t(v){this.time=+v; draw(this.time)}};
  window.__timelines.main.to(clock,{t:14, duration:14, ease:'none'});
  document.fonts.load('64px map').then(() => draw(clock.time));
  draw(0);
})();
