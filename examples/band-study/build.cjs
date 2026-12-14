// node examples/band-study/build.cjs
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const out=path.join(root,JSON.parse(fs.readFileSync(path.join(root,'workspace.json'),'utf8')).outputRoot,'band-study');
fs.mkdirSync(out,{recursive:true});
const js=require('esbuild').buildSync({entryPoints:[path.join(__dirname,'scene.js')],bundle:true,
  format:'iife',minify:true,write:false}).outputFiles[0].text;
const licence=fs.readFileSync(path.join(root,'node_modules/three/LICENSE'),'utf8');
fs.writeFileSync(path.join(out,'index.html'),`<!doctype html>
<html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>一条边，还是两条？</title>
<style>
*{box-sizing:border-box}
body{background:#f5f2e9;color:#153938;font-family:"Microsoft YaHei",sans-serif;margin:0}
main{width:min(94vw,1200px,138vh);margin:4vh auto;text-align:center}
h1{font-size:clamp(20px,3.1vw,38px);letter-spacing:.02em;margin:0 0 2vh}
section{position:relative;--size:clamp(14px,1.85vw,24px)}
canvas{width:100%;aspect-ratio:2.3;cursor:grab;touch-action:none;display:block}
canvas:active{cursor:grabbing}
aside{position:absolute;inset:0;pointer-events:none}
header{position:absolute;inset:0 auto auto 0;width:50%;font-size:clamp(14px,1.7vw,21px)}
#twisted header{left:50%}
span{margin-left:.7em;color:#886130}
i{position:absolute;transform:translate(-50%,-50%);width:var(--size);aspect-ratio:1;border-radius:50%;
  background:#e33816;border:2px solid ivory;box-shadow:0 2px 5px #193e3c57}
.origin{width:calc(var(--size)*1.68);border:4px solid #f9b831;background:#fff5d8;
  box-shadow:0 0 0 1.5px #95510e,0 2px 7px #193e3c52}
.end{background:#153938}.blue{background:#205baa}
footer,nav{display:flex;align-items:center;gap:12px;justify-content:center}
input{flex:1;min-width:30px;accent-color:#cd391a;cursor:pointer}
footer{border-top:1px solid #ccc7b5;padding-top:14px;font-size:14px}
button{border:0;border-radius:6px;background:#184d49;color:white;padding:10px 18px;cursor:pointer;font:inherit}
nav{margin:0 0 18px;font-size:15px}
nav button{color:#234d48;border:1px solid #b3beb6;background:transparent}
nav button:hover,nav button:focus-visible{background:#e2e8df}
@media(max-width:640px) and (orientation:portrait){
  main{width:min(94vw,41vh);margin:2vh auto}
  section{--size:16px}
  canvas{aspect-ratio:4/6.56}
  header{width:100%}#twisted header{left:0;top:50%}
  h1{font-size:clamp(17px,4.5vw,21px);min-height:2.8em;margin:0}
  nav{gap:6px;font-size:14px;margin-bottom:8px}
  button{padding:9px 12px}
  footer{flex-wrap:wrap;gap:8px;padding-top:8px}small{width:100%}
}
</style><main><h1 id="label">看住纸带两端的标记</h1>
<section><canvas id="view" aria-label="普通纸带和莫比乌斯带的边界对照"></canvas>
<aside id="plain"><header>普通纸带<span id="plain-note"></span></header>
<i class="origin"></i><i class="end"></i><i class="dot"></i><i class="blue"></i></aside>
<aside id="twisted"><header>莫比乌斯带<span id="twisted-note"></span></header>
<i class="origin"></i><i class="end"></i><i class="dot"></i></aside></section>
<nav aria-label="跳到关键时刻"><button data-stop="joined">看接缝</button>
<button data-stop="first">走完一圈</button><button data-stop="second">走完两圈</button></nav>
<footer><button id="play">暂停</button><input id="time" type="range" aria-label="动画时间" min="0" step=".01" value="0">
<small>拖动纸带转换视角 · 拖动进度条回看</small></footer></main>
<!-- ${licence} --><script>${js}</script></html>`);
