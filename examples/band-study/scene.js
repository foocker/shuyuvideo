import * as THREE from 'three';
import '../../motion/runtime/band.js';
const {point,boundary}=globalThis.ShuyuBand;
const $=id=>document.getElementById(id);
const renderer=new THREE.WebGLRenderer({antialias:true,canvas:$('view'),alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
const scene=new THREE.Scene(), cam=new THREE.OrthographicCamera(-4,4,2,-2,.1,100);
cam.position.set(0,4.8,8);cam.lookAt(0,0,0);
scene.add(new THREE.HemisphereLight(0xfff9e9,0xcce8ef,2.1));
const key=new THREE.DirectionalLight(0xfff9eb,2.1);key.position.set(-3,6,3);scene.add(key);
function line(group,color,count,opacity=1){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(3*count),3));
  const obj=new THREE.Line(g,new THREE.LineBasicMaterial({color,transparent:opacity<1,opacity}));
  obj.frustumCulled=false;group.add(obj);
  return (at,n=count)=>{
    for(let i=0;i<n;i++)g.attributes.position.setXYZ(i,...at(i));
    g.attributes.position.needsUpdate=true;
    g.setDrawRange(0,n)
  }
}
const N=160,M=10;
function model(twisted){
  const group=new THREE.Group();scene.add(group);
  group.position.x=twisted?1.92:-1.92;
  const geo=new THREE.PlaneGeometry(1,1,N,M);
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0x74bdb0,roughness:.65,
    side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:2}));
  mesh.frustumCulled=false;group.add(mesh);
  const across=Array.from({length:41},(_,i)=>line(group,i===0||i===40?0xad482b:0x104e4b,M+1,i%40?.38:1));
  const along=Array.from({length:M+1},(_,j)=>line(group,0x153d3e,N+1,j%M?.34:1));
  const seam=line(group,0x123931,M+1);
  const markers=[0,1].map(i=>{
    const m=new THREE.Mesh(new THREE.SphereGeometry(.062,24,16),new THREE.MeshStandardMaterial({color:i?0x173b44:0xf9b831}));
    group.add(m);return m
  });
  const dot=new THREE.Mesh(new THREE.SphereGeometry(.077,32,16),new THREE.MeshStandardMaterial({color:0xff4d14}));
  group.add(dot);
  const track=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({color:0xd3491e}));
  group.add(track);
  const other=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(
    Array.from({length:N+1},(_,i)=>new THREE.Vector3(...point(i/N,-1,1,0)))),N,.015,6,false),
    new THREE.MeshBasicMaterial({color:0x175497}));
  group.add(other);
  let last=-1;
  return (bend,twist,travel,angle)=>{
    const pos=(i,j)=>point(i/N,1-2*j/M,bend,twisted?twist:0);
    group.rotation.y=angle;
    const scale=.51+.53*bend;
    group.scale.setScalar(scale);
    for(let j=0;j<=M;j++)for(let i=0;i<=N;i++)geo.attributes.position.setXYZ(j*(N+1)+i,...pos(i,j));
    geo.attributes.position.needsUpdate=true;
    geo.computeVertexNormals();
    along.forEach((set,j)=>set(i=>pos(i,j)));
    across.forEach((set,i)=>set(j=>pos(i*4,j)));
    seam(j=>pos(0,j));
    markers.forEach((m,i)=>{m.position.set(...pos(i*N,0));m.visible=travel<=0});
    dot.visible=travel>0;
    other.visible=!twisted&&travel>1;
    other.geometry.setDrawRange(0,Math.max(0,Math.floor((travel-1)*N))*36);
    const length=twisted?travel:Math.min(1,travel);
    dot.position.set(...boundary(length,twisted));
    const n=Math.floor(length*N);
    track.visible=n>0;
    if(n!==last&&n>0){
      const curve=new THREE.CatmullRomCurve3(Array.from({length:n+1},(_,i)=>new THREE.Vector3(...boundary(i/N,twisted))));
      track.geometry.dispose();
      track.geometry=new THREE.TubeGeometry(curve,n,.015,6,false);
    }
    last=n
  }
}
const models=[model(false),model(true)];
let start=performance.now(),t=0,playing=true,yaw=0,drag;
const smooth=u=>(u=Math.min(1,Math.max(0,u)),u*u*(3-2*u));
function draw(){
  const bend=smooth((t-2.55)/3),twist=smooth((t-.6)/1.75),travel=2*smooth((t-6.4)/7.8);
  models.forEach(m=>m(bend,twist,travel,yaw+.26*bend+.53*travel));
  $('time').value=t;
  $('label').textContent=t<.6?'两条纸带，先看两端的圆点':t<2.55?'右边只扭半圈':t<5.55?'让两条短边重合':t<6.4?'从接缝出发，沿着边走':t<10.3?'沿同一条边走一圈':t<14.2?'左边回到起点，右边还在走':'左边两条边界，右边一条';
  renderer.render(scene,cam)
}
function fit(){const w=$('view').clientWidth;renderer.setSize(w,w/2,false);draw()}
function tick(now){if(playing){t=Math.min(16,(now-start)/1000);draw();if(t===16)toggle(false)}requestAnimationFrame(tick)}
function toggle(run){playing=run;start=performance.now()-t*1000;$('play').textContent=run?'暂停':t===16?'重播':'继续'}
$('time').oninput=e=>{t=+e.target.value;toggle(false);draw()};
$('play').onclick=()=>{if(t===16)t=0;toggle(!playing)};
$('view').onpointerdown=e=>{drag=e.clientX;$('view').setPointerCapture(e.pointerId)};
$('view').onpointermove=e=>{if(drag!=null){yaw+=(e.clientX-drag)*.012;drag=e.clientX;draw()}};
$('view').onlostpointercapture=()=>drag=null;
window.onresize=fit;fit();start=performance.now();requestAnimationFrame(tick);
