import * as THREE from 'three';
import '../../motion/runtime/band.js';

const {point, boundary, comparison, stops} = globalThis.ShuyuBand;
const $ = id => document.getElementById(id);
const view = $('view');
const renderer = new THREE.WebGLRenderer({antialias:true, canvas:view, alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-4,4,2,-2,.1,100);
cam.position.set(0,5.6,8);
cam.lookAt(0,0,0);
cam.updateMatrixWorld();
scene.add(new THREE.HemisphereLight(0xfff9ee,0xb3dee6,1.8));
const key = new THREE.DirectionalLight(0xfff6df,2.3);
key.position.set(-3,6,3);
scene.add(key);

const N = 160, M = 10;
// All grid lines use the surface positions, including while the seam closes.
function strip(group, twisted) {
  const geo = new THREE.PlaneGeometry(1,1,N,M);
  const mesh = new THREE.Mesh(geo,new THREE.MeshStandardMaterial({
    color:0x6cb5a6, roughness:.74, side:THREE.DoubleSide,
    polygonOffset:true, polygonOffsetFactor:2, polygonOffsetUnits:2
  }));
  mesh.frustumCulled = false;
  group.add(mesh);
  const grid = [], edges = [], ends = [];
  for (let j=0; j<=M; j++) {
    for (let i=0; i<=N; i++) {
      const k = j*(N+1)+i;
      if (i<N) (j%M ? grid : edges).push(k,k+1);
      if (j<M && i%4===0) (i%N ? grid : ends).push(k,k+N+1);
    }
  }
  for (const [indices,color,opacity] of [[grid,0x0e514c,.35],[edges,0x133f42,1],[ends,0x8d5721,1]]) {
    const lines = new THREE.BufferGeometry();
    lines.setAttribute('position',geo.attributes.position);
    lines.setIndex(indices);
    const obj = new THREE.LineSegments(lines,new THREE.LineBasicMaterial({color,transparent:opacity<1,opacity}));
    obj.frustumCulled = false;
    group.add(obj);
  }
  let previousBend, previousTwist;
  return (bend, twist) => {
    if (!twisted) twist = 0;
    if (bend===previousBend && twist===previousTwist) return;
    previousBend = bend;
    previousTwist = twist;
    for (let j=0; j<=M; j++) {
      for (let i=0; i<=N; i++) {
        geo.attributes.position.setXYZ(j*(N+1)+i,...point(i/N,1-2*j/M,bend,twist));
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
  };
}

// Parameterize the tube by laps, not arc length. A half-twist has a longer
// outer edge, so uniform arc length would pull the trail away from its dot.
function trail(group, laps, at, color) {
  class Edge extends THREE.Curve {
    getUtoTmapping(u) { return u; }
    getPoint(t, target=new THREE.Vector3()) { return target.set(...at(t*laps)); }
  }
  const sides = 8, samples = 2*N;
  const geo = new THREE.TubeGeometry(new Edge(),samples*laps,.019,sides,true);
  const track = new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color}));
  group.add(track);
  return distance => geo.setDrawRange(0,Math.floor(distance*samples)*sides*6);
}

function model(twisted) {
  const group = new THREE.Group();
  scene.add(group);
  const update = strip(group,twisted);
  const trace = trail(group,twisted?2:1,d=>boundary(d,twisted),0xd84020);
  const other = twisted ? null : trail(group,1,u=>point(u,-1,1,0),0x205baa);
  const markers = $(twisted?'twisted':'plain');
  const pos = new THREE.Vector3();
  function mark(selector, xyz) {
    const el = markers.querySelector(selector);
    el.hidden = !xyz;
    if (!xyz) return;
    pos.set(...xyz).applyMatrix4(group.matrixWorld).project(cam);
    el.style.left = (1+pos.x)*50+'%';
    el.style.top = (1-pos.y)*50+'%';
  }
  return (state, yaw, stacked) => {
    const {bend,twist} = state;
    const d = twisted ? state.twisted : state.plain;
    const side = twisted ? 1 : -1;
    if (stacked) {
      const offset = -side*1.64-.11;
      group.position.set(0,8,-5.6).normalize().multiplyScalar(offset);
    } else group.position.set(2*side,0,0);
    group.rotation.y = yaw;
    group.scale.setScalar(.53+.79*bend**2.2);
    group.updateMatrixWorld();
    update(bend,twist);
    trace(d);
    if (other) other(state.other);
    mark('.origin',point(0,1,bend,twisted?twist:0));
    mark('.end',bend<1 && point(1,1,bend,twisted?twist:0));
    mark('.dot',bend===1 && boundary(d,twisted));
    if (other) mark('.blue',state.other>0 && state.other<1 && point(state.other,-1,1,0));
  };
}

const models = [model(false),model(true)];
let start, raf, t=0, playing=false, yaw=0, drag, stacked;
const beats = [
  [0,'看住纸带两端的标记'],
  [.6,'第二条纸带扭半圈'],
  [2.55,'把两端粘起来'],
  [stops.joined,'沿边走一圈，谁能回到金环？'],
  [stops.first,'只有普通纸带的红点回来了'],
  [stops.resume,'莫比乌斯带的红点继续走'],
  [stops.second,'同样的纸带，两条边界变成了一条']
];
function draw() {
  const state = comparison(t);
  models.forEach(m=>m(state,yaw,stacked));
  $('time').value = t;
  $('label').textContent = beats.filter(([at])=>t>=at).at(-1)[1];
  const lap = t>=stops.first && t<stops.resume, done = t>=stops.second;
  $('plain-note').textContent = done ? '两条边界' : lap ? '回到起点' : t>=stops.resume ? '蓝色是另一条边' : '直接粘合';
  $('twisted-note').textContent = done ? '一条边界' : lap ? '到达接缝另一端' : t>=stops.resume ? '沿原来的边继续' : '扭半圈再粘合';
  renderer.render(scene,cam);
}
function fit() {
  const w = view.clientWidth, h = view.clientHeight;
  stacked = h>w;
  cam.right = stacked ? 2 : 4;
  cam.left = -cam.right;
  cam.top = cam.right*h/w;
  cam.bottom = -cam.top;
  cam.updateProjectionMatrix();
  renderer.setSize(w,h,false);
  draw();
}
function tick(now) {
  if (!playing) return;
  t = Math.min(stops.end,Math.max(0,(now-start)/1000));
  draw();
  if (t===stops.end) toggle(false);
  else raf = requestAnimationFrame(tick);
}
function toggle(run) {
  cancelAnimationFrame(raf);
  playing = run;
  if (run) {
    start = performance.now()-t*1000;
    raf = requestAnimationFrame(tick);
  }
  $('play').textContent = run ? '暂停' : t===stops.end ? '重播' : '继续';
}
$('time').max = stops.end;
$('time').oninput = e=>{t=+e.target.value;toggle(false);draw()};
$('play').onclick = ()=>{
  if (t===stops.end) {t=0;yaw=0}
  toggle(!playing);
};
for (const button of document.querySelectorAll('[data-stop]')) {
  button.onclick = ()=>{
    t = stops[button.dataset.stop];
    yaw = 0;
    toggle(false);
    draw();
  };
}
view.onpointerdown = e=>{drag=e.clientX;view.setPointerCapture(e.pointerId)};
view.onpointermove = e=>{
  if (drag==null) return;
  yaw += (e.clientX-drag)*.012;
  drag = e.clientX;
  draw();
};
view.onlostpointercapture = ()=>drag=null;
window.onresize = fit;
fit();
toggle(true);
