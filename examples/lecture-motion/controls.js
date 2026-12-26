'use strict'
let which=0,playing=false,sec=0,last,req,audioCtx,enabled=false
function impact(){
 if(!enabled||!audioCtx)return
 const n=Math.floor(audioCtx.sampleRate*.28),buf=audioCtx.createBuffer(1,n,audioCtx.sampleRate)
 const samples=buf.getChannelData(0)
 let h=83
 for(let j=0;j<n;j++){
   const t=j/audioCtx.sampleRate
   h=(Math.imul(h,1664525)+1013904223)>>>0
   samples[j]=Math.min(1,t*700)*(.18*sin(2*PI*(116*t-53*t*t))*Math.exp(-22*t)+.12*(h/2147483648-1)*Math.exp(-67*t))
 }
 const node=audioCtx.createBufferSource();node.buffer=buf;node.connect(audioCtx.destination);node.start()
}
$('sound').onclick=async()=>{
 audioCtx??=new AudioContext();await audioCtx.resume()
 enabled=!enabled;$('sound').textContent='落点音效'+(enabled?'开':'关')
}
function show(t){
 sec=Math.max(0,Math.min(scenes[which].duration,t))
 $('time').value=sec;$('at').textContent=sec.toFixed(2)+'s'
 render(which,sec)
}
function pause(){playing=false;cancelAnimationFrame(req);$('play').textContent='播放'}
function tick(now){
 if(!playing)return
 const t=sec+(now-last)/1000*parseFloat($('speed').value)
 last=now
 if(which===2&&sec<2.32&&t>=2.32)impact()
 const d=scenes[which].duration
 if(t>=d&&!$('loop').checked){show(d);pause();return}
 show(t%d);req=requestAnimationFrame(tick)
}
function play(){
 if(playing)return
 if(sec>=scenes[which].duration)show(0)
 playing=true;last=performance.now();$('play').textContent='暂停';req=requestAnimationFrame(tick)
}
function scene(i){
 pause();which=i
 const s=scenes[i]
 $('editor').hidden=i!==0;$('sound').hidden=i!==2
 $('name').textContent=s.name;$('hint').textContent=s.hint;$('source').textContent=s.source
 $('time').max=s.duration;$('total').textContent=s.duration.toFixed(2)+'s'
 Array.from($('nav').children).forEach((b,j)=>b.classList.toggle('active',i===j))
 show(s.at)
}
scenes.forEach((s,i)=>{
 const btn=document.createElement('button')
 btn.textContent=s.name;btn.onclick=()=>{scene(i);history.replaceState(null,'','#'+s.id);show(0);play()}
 $('nav').appendChild(btn)
})
function apply(){
 const rows=$('tex').value.split('\n').filter(x=>x.trim())
 if(rows.length<1||rows.length>3){$('error').textContent='请写一至三行';return false}
 if(!setFormula(rows))return false
 show(sec);return true
}
$('apply').onclick=()=>{if(apply()){show(0);play()}}
$('formula').onchange=()=>{$('tex').value=formulas[+$('formula').value].join('\n');apply()}
$('actor').onchange=$('guide').onchange=()=>show(sec)
$('time').oninput=()=>{pause();show(+$('time').value)}
$('play').onclick=$('canvas').onclick=()=>playing?pause():play()
$('again').onclick=()=>{pause();show(0);play()}
$('minus').onclick=()=>{pause();show(sec-1/60)}
$('plus').onclick=()=>{pause();show(sec+1/60)}
function goHash(){scene(Math.max(0,scenes.findIndex(s=>s.id===location.hash.slice(1))))}
window.onhashchange=goHash
$('formula').onchange();goHash()
