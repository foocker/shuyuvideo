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
<style>body{background:#f5f2e9;color:#153938;font-family:"Microsoft YaHei",sans-serif;margin:0}
main{width:min(94vw,1150px,132vh);margin:4vh auto;text-align:center}
h1{font-size:clamp(22px,3.4vw,42px);letter-spacing:.04em;margin:0}
canvas{width:100%;aspect-ratio:2;cursor:grab;touch-action:none;display:block}
header,footer{display:flex;align-items:center;gap:16px}
header{margin-top:3vh;font-size:clamp(14px,1.8vw,22px)}
span{flex:1}input{flex:1;min-width:30px;accent-color:#d3491e}
footer{border-top:1px solid #ccc7b5;padding-top:14px;font-size:14px}
button{border:0;border-radius:6px;background:#184d49;color:white;padding:10px 18px;cursor:pointer}
@media(max-width:600px){footer{flex-wrap:wrap}small{width:100%}}
</style><main><h1 id="label">两条纸带，先看两端的圆点</h1>
<header><span>直接粘合</span><span>扭半圈再粘合</span></header>
<canvas id="view"></canvas>
<footer><button id="play">暂停</button><input id="time" type="range" aria-label="动画时间" min="0" max="16" step=".01" value="0">
<small>拖动纸带转换视角 · 拖动进度条回看</small></footer></main>
<!-- ${licence} --><script>${js}</script></html>`);
