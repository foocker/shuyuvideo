# 分层人物试镜 · 一圈正弦

[新旧版与关节对照](../../output/sprite-actor/project/compare.html) · [12 秒样片](../../output/sprite-actor/reports/drafts/sprite-actor-full-60fps.mp4)

## 重建

根目录已安装依赖时运行下列命令。新环境先按[安装说明](../../docs/SETUP.md)准备。

```powershell
.\shuyu.ps1 prepare sprite-actor --verify
.\shuyu.ps1 check sprite-actor
.\shuyu.ps1 draft sprite-actor --fps 60
```

第一条命令生成可直接打开的离线对照页。用「显示关节和落脚」检查接触，方向键逐帧移动。左侧用原半身绘图员重演同一条轨迹，右侧使用重新分层绘制的全身绘图员。姿势设计、贴图、步态和驱动都发生了改变。这个对照用于审阅成片效果。

## 各模块负责什么

- [Kontra.js](https://github.com/straker/kontra) 10.0.2 提供 Sprite、SpriteSheet、锚点、父子变换和 Canvas 绘制。MIT，Copyright (c) 2015 Steven Lambert。根目录 npm 锁定依赖，构建时把原版 `kontra.min.js` 和授权文件 `KONTRA-LICENSE.txt` 复制到 `assets/vendor/`。本机的压缩脚本为 33,089 字节。
- [sprite-rig.js](../../motion/runtime/sprite-rig.js) 提供按绝对时间采样的三次插值曲线、两段骨骼求解和贴图装配。所有镜头都能倒放、随机定位，子部件绕自己的锚点随父部件转动。没有单独的播放时钟。
- [pen-skin.js](../../character/line-actor/pen-skin.js) 用线稿生成两倍像素的部件贴图，包含 11 帧手型和 5 帧眼睑，首次创建后复用。同一套皮肤可传给多个实例。源图全部由代码绘制。
- [pen-actor.js](../../character/line-actor/pen-actor.js) 负责肩颈、手臂、髋部、膝踝、指尖和动作时序。[scene.js](scene.js) 决定数学轨迹，负责圆、投影线及横轴为转角的曲线。圆上点的高度为 sin θ，画布向下为正，故纵坐标减去半径乘 sin θ。

## 在另一部片中使用

```html
<script src="assets/vendor/kontra.min.js"></script>
<script src="assets/lib/line-art.js"></script>
<script src="assets/lib/sprite-rig.js"></script>
<script src="assets/lib/pen-actor.js"></script>
<script src="assets/lib/pen-skin.js"></script>
<canvas id="actor" width="1280" height="720"></canvas>
<script>
const c = document.querySelector('#actor').getContext('2d');
const actor = ShuyuPenActor.create(c);
function frame(t) {
  c.clearRect(0,0,1280,720);
  const target = [590,260];
  const state = actor.render(t,{target,look:target,x:267,ground:665});
  if (state.expected && !state.contact) throw Error('请将角色移近目标');
}
frame(4);
</script>
```

在分镜时间轴调用 `frame(t)`。本段以秒为单位，0–2.4 步入，2.4–3.87 蓄力和抬腕，3.87–8.92 保持接触，之后撤手。换时长时把实际动作锚点映射到这些时间。新姿态需重新设计关节和节奏。换目标时同步更新角色与作图，超出臂长的目标会得到最近可达点和误差。视线 `look` 可先于 `target` 移动。

## 接入自己的透明图

使用 `ShuyuSpriteRig.sheet(image,{frameWidth,frameHeight,pivot:[x,y],density:2})`。图片需已解码，帧按行排列。帧宽高以实际图像像素计，锚点按除以 density 后的绘制单位计。单图可省略帧宽高。也可以用 `paint([left,top,width,height],draw,frames,density)` 在离屏画布生成图集。

```js
const rig = ShuyuSpriteRig.create(c, [
  {id:'arm'},
  {id:'hand',parent:'arm'}
], {arm:armSheet,hand:handSheet});
rig.render({arm:{x:280,y:230,angle:.7},hand:{y:117,angle:-.4,frame:2}});
const tip = rig.world('hand',70,0);
```

先登记父部件。每个子部件沿用父部件局部坐标，角度为弧度。绘制按父子树顺序进行，若远臂要被躯干遮住，将它放到躯干之前。未传值的槽位回到默认值。外层相机变换另算。皮肤槽位尺寸、转轴、指尖长度和鞋底高度需要对应，换脸或换衣无需更改动作时钟。

## 手腕轨迹与肘部位置

固定平面内指向一个目标时，`solve` 根据臂长和弯曲方向求肘的位置。叉腰、按胸、抱臂时，前臂会朝镜头弯，画面里的袖长会变。可以先画出肘和腕经过的位置，按时间采样后用 `projectedLimb` 换成部件局部坐标。手从上方落下时，保留肘向外撑、拳头内收、贴腰停稳这几个姿势。

```js
// 角色坐标系内的秒数、肘 x/y、腕 x/y、手掌朝向（弧度）
const points = ShuyuSpriteRig.curve([
  [0,   415,180,420, 80, 0],
  [.12, 440,220,393,158,-.45],
  [.22, 431,256,382,278,-1.4],
  [.30, 423,244,378,272,-1.6],
  [.46, 423,244,378,272,-1.6],
  [.56, 404,268,342,320,-1.8]
])
function armPose(t) {
  const [ex,ey,wx,wy,turn] = points(t)
  const pose = ShuyuSpriteRig.projectedLimb([300,195],[ex,ey],[wx,wy],145,108,turn)
  pose.hand.frame = t < .2 ? 1 : 0
  return pose
}
```

示例的父子顺序为 `upper → lower → hand`，手有握拳和张掌两帧。上臂和前臂贴图都沿局部正 Y 轴延伸。145 和 108 分别为贴图上相邻关节间的距离。返回的 `lengthScale` 只改变本段贴图的高度，手掌保持原尺寸。用 `rig.world('hand')` 取回相机变换前的腕点。需要换方向时单独控制手掌朝向，跨过正负 π 前先展开角度。

这是一套二维关键姿势控制，透视缩短量由画师指定。检查中间帧的投影长度，避免端点重合和不自然的拉长。袖纹复杂时，可以为几种不同长度预绘图集，选择最近一档再调整。四分之一速回看手腕是否绕到肘外、两手何时合拢、袖口有无黑缝，并且核对手和身体接触的那几帧。

## 检查

`tests/motion_runtime.cjs` 使用离线构建的 Kontra.js 倒序检查整段 720 帧，核对两段腿长、手臂长度、支撑脚与地面、303 帧指尖接触、不可达目标、父子旋转和图集选帧。另有屈臂测试核对肘腕坐标、袖长、手掌朝向和尺寸复位。对照页提供视觉验收。数值检查无法判断表情是否自然、表演是否清楚。
