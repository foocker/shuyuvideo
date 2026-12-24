'use strict';
const $=s=>document.querySelector(s),canvas=$('canvas'),ctx=canvas.getContext('2d');
const {model,limits}=ShuyuMathModel;
const faceNames={beard:'白发',bun:'发髻',curls:'卷发',triangle:'三角形',circle:'圆',square:'方形'};
const motifs={triangles:'三角形',quads:'四边形',circles:'圆',symbols:'数学符号',gradient:'梯度流',plain:'纯色'};
const arms={auto:'跟随姿势',rest:'垂手',offer:'摊掌',hip:'叉腰',brace:'撑肘',chest:'按胸',
  ear:'贴头',chin:'托腮',point:'指向',wave:'挥手'};
const poses={rest:'站立',present:'介绍',chest:'按胸',brace:'撑肘',hips:'叉腰',ears:'抓耳',
  shrug:'摊手',think:'托腮',point:'指向',wave:'挥手'};
const clips={demo:'连续试镜',insist:'按胸叉腰',puzzle:'抓耳思考',explain:'指向讲解',greet:'挥手问候'};
const dances={stamp:'顿足',offering:'捧起',wings:'振翅',sun:'画日',weave:'穿梭步',crane:'单足展臂',
  harvest:'俯身采撷',vault:'三次腾跃',listen:'倾听',pulse:'击胸应和',flame:'向上旋臂',rain:'祈雨',
  lock:'叉腰贴耳',flick:'交替侧踢',arc:'双臂划弧',star:'开合跳',slide:'横向并步',
  cross:'交叉抬腿',ripple:'手臂波浪',shuffle:'碎步',swing:'摆荡',spring:'屈膝跳',bow:'行礼'};
function menu(id,labels){
  for(const [v,text] of Object.entries(labels))$('#'+id).add(new Option(text,v));
}
menu('preset',{atlas:'白发学者',nova:'绘图师',quill:'青年学者',delta:'三角先生',orbit:'圆小姐',grid:'方格先生'});
menu('face',faceNames);menu('cut',{jacket:'燕尾服',dress:'长裙',vest:'马甲'});
menu('cloth',motifs);menu('sleeve',motifs);menu('left',arms);menu('right',arms);
menu('dance',dances);
for(const [id,text] of Object.entries({pitch:'间距',head:'头部',shoulders:'肩宽',waist:'腰宽',torso:'躯干',arm:'手臂',leg:'大腿'})){
  const [lo,hi]=limits[id],line=document.createElement('label');
  line.className='row';line.textContent=text;
  const slider=document.createElement('input');
  Object.assign(slider,{id,type:'range',min:lo,max:hi,step:id==='head' ? .01 : 1});
  line.append(slider,document.createElement('output'));
  $(id==='pitch'?'#spacing':'#size').append(line);
}
let actor,config,mode='demo',duration=12,t=0,playing=true,last,custom=null,layout;
let design={preset:'atlas'};
const backdrop=ShuyuLineArt.create(ctx).sky(canvas.width,canvas.height,33,0);
const inputKeys=Object.keys(model().spec).filter(k=>$('#'+k));
function sync(){
  const {spec}=actor.model;
  $('#preset').value=design.preset||'atlas';
  for(const id of inputKeys){
    const el=$('#'+id);
    if(el.type==='checkbox')el.checked=spec[id];
    else el.value=spec[id];
    if(el.type==='range')el.nextElementSibling.textContent=el.value;
  }
}
function rebuild(next){
  const updated=ShuyuMathActor.create(ctx,{design:next,...config});
  if(config?.dance)updated.dance([mode],config.dance);
  actor=updated;design=next;sync();
}
function track(name){
  if(Object.hasOwn(dances,name))return {dance:{bpm:Number($('#tempo').value)}};
  if(name==='demo')return {cues:MathStage.cues,walk:MathStage.walk};
  if(Object.hasOwn(clips,name))return {cues:[{at:0,pose:'rest'},...ShuyuActorMotion.clip(name)]};
  const cue={at:.78,pose:name};
  for(const id of ['left','right'])if($('#'+id).value!=='auto')cue[id]=$('#'+id).value;
  return {cues:[{at:0,pose:'rest'},cue]};
}
function setMode(name,override){
  mode=name;
  for(const el of document.querySelectorAll('[data-name]'))el.classList.toggle('active',el.dataset.name===mode);
  config=override||track(name);
  $('#dance').value=config.dance?name:'';
  if(config.dance){
    $('#tempo').value=config.dance.bpm;
    duration=actor.dance([name],config.dance);
  }else{
    actor.play(config.cues,config);
    duration=name==='demo'?12:Math.max(3,config.cues.at(-1).at+1);
  }
  $('#time').max=duration;
  $('#mode').textContent=clips[name]||poses[name]||dances[name]||'导入片段';
  custom=null;t=0;play(true);
}
function play(value){playing=value;$('#play').textContent=value?'暂停':'播放'}
for(const [list,id] of [[clips,'clips'],[poses,'poses']])for(const [name,text] of Object.entries(list)){
  const btn=document.createElement('button');
  btn.dataset.name=name;btn.textContent=text;
  btn.onclick=()=>{$('#left').value=$('#right').value='auto';setMode(name)};
  $('#'+id).append(btn);
}
for(const id of ['left','right'])$('#'+id).onchange=()=>setMode(Object.hasOwn(poses,mode)?mode:'rest');
$('#dance').onchange=e=>{
  $('#left').value=$('#right').value='auto';
  setMode(e.target.value||'demo');
};
$('#tempo').onchange=()=>{
  if(!config.dance)return;
  const phase=t/duration,wasPlaying=playing;
  setMode(mode);t=phase*duration;play(wasPlaying);
};
$('#preset').onchange=e=>{custom=null;rebuild({preset:e.target.value})};
let queued=false;
for(const id of inputKeys)$('#'+id).oninput=()=>{
  if(queued)return;
  queued=true;
  requestAnimationFrame(()=>{
    queued=false;
    const changes={...design};
    for(const key of inputKeys){
      const el=$('#'+key);
      changes[key]=el.type==='checkbox'?el.checked:el.type==='range'?+el.value:el.value;
    }
    rebuild(changes);
  });
};
function placement(time){
  const m=actor.model,scale=Math.min(1.52,850/m.standHeight,485/(m.shoulders+m.upper*2.43));
  const facing=$('#mirror').checked?-1:1;
  if(config.dance){
    const stride=mode==='slide'?.71*m.thigh:0;
    const factor=Math.min(scale,485/(m.shoulders+3.28*m.upper+stride),870/(m.standHeight+.61*m.thigh+m.upper*2.35-120*m.head));
    return {x:540-facing*factor*stride,ground:927,scale:factor,facing};
  }
  const pos={x:540,ground:927,scale,facing};
  const targetTime=mode==='demo'?time:9.76;
  const p=MathStage.place(m,targetTime,pos);
  if(mode!=='demo'&&config.cues.some(cue=>cue.left==='point'&&cue.right!=='point'))
    p.target[0]=2*pos.x-p.target[0];
  if(custom)p.target=custom;
  return p;
}
function draw(clean=false){
  layout=placement(t);
  ctx.clearRect(0,0,1080,1000);
  if(!clean){
    ctx.drawImage(backdrop,0,0);
    ctx.strokeStyle='#535750';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(90,928);ctx.lineTo(990,928);ctx.stroke();
  }
  const s=actor.render(t,layout);
  if(clean)return;
  const dot=(p,r,color)=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(...p,r,0,Math.PI*2);ctx.fill()};
  const bits=s.arms.filter(a=>a.error!==null);
  if(custom||bits.length||mode==='point'||(mode==='demo'&&t>8.05&&t<10.99)){
    dot(layout.target,9,'#f6c565');
    if(!custom&&mode==='demo')MathStage.drawTarget(ctx,actor.model,t,layout);
  }
  $('#report').textContent=bits.length?bits.every(a=>a.contact)?'指尖已接触目标':
    '指尖距目标 '+Math.max(...bits.map(a=>a.error)).toFixed(1)+' px':'';
  if(config.dance){
    const supports=s.legs.filter(l=>l.support).length;
    $('#report').textContent='第 '+Math.min(8,1+Math.floor(8*t/duration))+' 拍 · '+
      (supports===2?'双脚支撑':supports===1?'单脚支撑':'腾空');
  }
  if($('#rig').checked){
    for(const b of [...s.arms,...s.legs]){
      ctx.lineWidth=4;ctx.strokeStyle='#75e9c6';ctx.beginPath();
      ctx.moveTo(...b.origin);ctx.lineTo(...b.joint);ctx.lineTo(...b.end);ctx.stroke();
      dot(b.origin,6,'#75e9c6');dot(b.joint,8,'#75e9c6');dot(b.end,9,'#ffb45b');
    }
  }
  if($('#trail').checked){
    const tracks=[[],[]];
    for(let i=36;i>=0;i--){
      const time=Math.max(0,t-i/60);
      actor.sample(time,placement(time)).arms.forEach((a,k)=>tracks[k].push(a.end));
    }
    for(const points of tracks){
      ctx.beginPath();ctx.lineWidth=4;ctx.strokeStyle='#f7b05b';
      points.forEach(p=>ctx.lineTo(...p));ctx.stroke();
    }
  }
  $('#time').value=t;
  $('#clock').textContent=t.toFixed(2)+' / '+duration.toFixed(2);
}
function drag(e){
  const r=canvas.getBoundingClientRect(),k=Math.min(r.width/1080,r.height/1000);
  custom=[540+(e.clientX-r.left-r.width/2)/k,500+(e.clientY-r.top-r.height/2)/k];
}
canvas.onpointerdown=e=>{
  if(!actor.sample(t,placement(t)).arms.some(a=>a.error!==null)){
    $('#left').value=$('#right').value='auto';setMode('point');t=1.4;
  }
  play(false);canvas.setPointerCapture(e.pointerId);drag(e);
};
canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))drag(e)};
$('#reset').onclick=()=>custom=null;
$('#play').onclick=()=>play(!playing);
$('#time').oninput=e=>{play(false);t=+e.target.value};
document.onkeydown=e=>{
  if(e.target.matches('input,select')||![' ','ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();
  if(e.key===' ')return play(!playing);
  play(false);t=Math.max(0,Math.min(duration,t+(e.key==='ArrowRight'?1:-1)/60));
};
function download(name,url){
  const a=document.createElement('a');a.download=name;a.href=url;a.click();
}
$('#export').onclick=()=>{draw(true);download('actor.png',canvas.toDataURL());draw()};
$('#save').onclick=()=>{
  const document={schema:'shuyu-actor/v1',design,mode,...config,target:custom,mirror:$('#mirror').checked};
  download('actor.json','data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(document,null,2)));
};
$('#load').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    const d=JSON.parse(await file.text());
    const dance=Object.hasOwn(dances,d.mode);
    if(d.schema!=='shuyu-actor/v1'||!d.design||
       (dance?![90,120,150].includes(d.dance?.bpm)||d.target!=null:
         !Array.isArray(d.cues)||d.cues.length>500||!(Object.hasOwn(poses,d.mode)||Object.hasOwn(clips,d.mode)))||
       d.target!=null&&(!Array.isArray(d.target)||d.target.length!==2||!d.target.every(Number.isFinite)))
      throw Error('无效的人物配置');
    const params=dance?{dance:{bpm:d.dance.bpm}}:{cues:d.cues,walk:d.walk};
    if(!dance)ShuyuActorMotion.driver(model(d.design),d.cues,params);
    rebuild(d.design);setMode(d.mode,params);
    for(const id of ['left','right'])$('#'+id).value=dance?'auto':d.cues.at(-1)[id]||'auto';
    $('#mirror').checked=!!d.mirror;custom=d.target||null;
  }catch(err){alert('无法导入。'+err.message)}
  e.target.value='';
};
function tick(now){
  if(playing&&last!==undefined)t=(t+(now-last)*.001*Number($('#speed').value))%duration;
  last=now;draw();requestAnimationFrame(tick);
}
rebuild(design);setMode('demo');draw();requestAnimationFrame(tick);
