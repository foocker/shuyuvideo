# 数学人物库

[打开离线工坊](../../output/math-actors/project/workshop.html) · [六人试镜，24 秒](../../output/math-actors/reports/drafts/math-actors-full-60fps.mp4)

## 使用

在数语工作区根目录执行下列命令即可重建。工坊在第一步生成，用 Chrome 或 Edge 打开。不需要本地服务。

```powershell
.\shuyu.ps1 prepare math-actors --verify
.\shuyu.ps1 check math-actors
.\shuyu.ps1 draft math-actors --fps 60
```

1. 选原型，改头像、衣服、眼镜、比例和纹样。换原型会恢复它自己的参数，保留当前动作和时刻。
2. 点「按胸叉腰」或「抓耳思考」，按空格暂停。在同一帧换体型，确认手贴腰和贴头的位置。勾选「关节」「腕迹」回看中间路径。左右方向键逐帧移动。
3. 点「指向」，拖动画布内的金色点。超出可达范围会显示误差。可独立选左右手。左右按镜像前的画面定义。
4. 「保存配置」下载设计、镜像、动作轨道与手动目标的 JSON。「导入配置」重建演出。「透明 PNG」只导出此刻的人物。速度选择只影响预览。目标坐标以工坊 1080 × 1000 的画布为准，新镜头按实际作图位置传目标。
5. 「全身舞步」选择八拍片段。每分钟拍数控制动作时长，修改时保留当前拍位。下方显示单脚、双脚支撑或腾空。暂停后打开「关节」「腕迹」，再换角色检查动作适配。

## 在另一部作品里复用

`prepare` 自动复制以下运行时。依赖按此顺序加载。示例的 `draw` 由影片时间轴调用。换演员只改 `design`，换动作只改 `cues`，作图与指尖共同使用一个目标。

```html
<script src="assets/vendor/gsap.min.js"></script>
<script src="assets/vendor/MotionPathPlugin.min.js"></script>
<script src="assets/vendor/kontra.min.js"></script>
<script src="assets/lib/line-art.js"></script>
<script src="assets/lib/sprite-rig.js"></script>
<script src="assets/lib/math-model.js"></script>
<script src="assets/lib/actor-motion.js"></script>
<script src="assets/lib/math-skin.js"></script>
<script src="assets/lib/math-actor.js"></script>
<canvas id="actor" width="1280" height="720"></canvas>
<script>
const ctx = document.querySelector('#actor').getContext('2d')
const {clip} = ShuyuActorMotion
const design = {preset:'nova', cloth:'gradient', sleeve:'symbols', glasses:true}
const cues = [
  {at:0, pose:'rest'},
  ...clip('insist', {start:.3}),
  ...clip('explain', {start:2.4, speed:1.1})
]
const actor = ShuyuMathActor.create(ctx, {design, cues})
function draw(t) {
  ctx.clearRect(0,0,1280,720)
  const target = [610,220]
  const s = actor.render(t,{x:330,ground:672,scale:1,target})
  if (s.arms[1].contact) {
    ctx.fillStyle = '#f5c775'
    ctx.beginPath()
    ctx.arc(...target,6,0,2*Math.PI)
    ctx.fill()
  }
}
draw(4.4)
</script>
```

工坊导出的对象可直接传给 `ShuyuMathActor.create(ctx, config)`。镜像用 `actor.render(t,{x,ground,scale,facing:config.mirror?-1:1,target})`。换整条动作轨用 `actor.play(cues,{walk,blinks})`。若使用 `config.mode === 'demo'` 的演示圆轨迹，见 [stage.js](stage.js) 的 `target` 和 `place`。该轨迹属于镜头，人物库接收任意二维目标。

## 造型与部件

| 参数 | 可选值与单位 |
| --- | --- |
| `preset` | `atlas` 白发学者、`nova` 绘图师、`quill` 青年学者、`delta` 三角、`orbit` 圆、`grid` 方格 |
| `face`、`glasses` | `beard / bun / curls / triangle / circle / square`，眼镜为布尔值 |
| `cut` | `jacket / dress / vest` |
| `cloth`、`sleeve` | 衣身和衣袖分别使用 `triangles / quads / circles / symbols / gradient / plain` |
| `ink / paper / thread / accent` | 底色、主线、纹样和点缀色，六位十六进制 |
| `shoulders / waist / torso / arm / leg / pitch` | 半肩宽、半腰宽、躯干长度、上臂长、大腿长、纹样间距，按角色坐标像素计。头部倍率为 `head`。范围见 `ShuyuMathModel.limits` |

[造型参数](../../character/math-actor/math-model.js)定义比例、肩、腰、太阳穴和骨长。[图集](../../character/math-actor/math-skin.js)只在创建时绘制。数学符号使用矢量路径。梯度流沿标量场 `y + 0.78 k sin(x/k) sin(y/k)` 的梯度方向进行中点积分，`k = 1.75 pitch`。这些纹样是装饰，若用于数学论证，应换成当题模型并单独核算。

- 衣纹扩展可用 `wardrobe.patterns.gradient = (ctx,{box,pitch,thread,part,model}) => {...}` 替换一个纹样槽。画布已裁到该衣片，`box` 为局部贴图的左上角及宽高。
- 美术部件可用 `wardrobe.textures` 覆盖。按 [精灵图集约定](../sprite-actor/README.md) 制作，部件清单见 `ShuyuActorMotion.slots`。眼睛有 9 帧，每手有 29 帧，依次从拳到张掌到伸出食指。上臂和前臂、手的默认朝向均沿局部正 Y 轴。手型末帧指尖位于 `(0, model.finger)`。
- 同造型多人同场可共用 `skin:actor.skin`，保留各自独立的时间和位置。不同体型要根据各自骨长重新生成图集。

## 驱动与动作设计

[动作驱动](../../motion/runtime/actor-motion.js)在装配时预计算路径，按绝对时间求姿态。[装配器](../../character/math-actor/math-actor.js)将人物坐标变换到镜头坐标。外层相机变换另算。

| 接口 | 用法 |
| --- | --- |
| `clip(name,{start,speed,mirror})` | 展开按胸叉腰 `insist`、抓耳思考 `puzzle`、指向讲解 `explain`、挥手问候 `greet`。速度为正数，镜像互换左右臂并反转身体倾角 |
| `{at,pose,over}` | `at` 是到达姿势的秒数，`over` 为此前的过渡时长。先写起始姿势。各段按时间递增，过渡不得互相覆盖 |
| `pose` | `rest / present / chest / brace / hips / ears / shrug / think / point / wave`。可独立覆盖 `left / right` 手臂和 `lean / tilt / dip / brow` 躯干、头、重心和眉毛 |
| `left / right` | `rest / offer / chest / brace / hip / ear / chin / point / wave`。也可给出下方自定义姿势 |
| `walk` | 例如 `{start:0,end:1.62,from:-92,steps:4}`。相对终点从左侧 92 个角色单位入场，交替落脚。适合正面短距离走位 |
| `blinks` | 眨眼时刻的秒数组。空数组关闭 |
| `actor.sample(t,placement)` | 只计算，不绘制。返回角色坐标下的局部部件姿态 `pose`，以及镜头坐标下的 `arms / legs / neck / hip`。与 `render` 返回数据相同 |
| `placement` | `x / ground / scale / facing` 指定站位、地面高度、整体倍率和方向。目标 `target:[x,y]`，视线 `look:[x,y]` |
| `arms[k]` | `origin / joint / end` 分别为肩、肘、腕。完全指向时查看 `tip / contact / error`，误差按镜头像素计。非指向状态时 `error` 为 null，`tip` 仅表示伸直食指后的预测点 |

新手势可写 `{at:2,pose:'rest',right:{elbow:[.5,.63],wrist:[.3,.16],turn:1.77,shape:.5}}`。以该侧肩为原点，向身体外侧为正 X、向下为正 Y，坐标单位为上臂长。掌从向下往外转为正，角度用弧度。手型 0、1、2 对应握拳、张掌、指向，中间值取过渡帧。换体型先看轮廓，再开腕迹。不要把某一人物的屏幕像素写进通用动作。

## 全身舞步

先按上文加载人物库，再加载 `assets/lib/dance.js`。在镜头初始化时选动作，时间轴只负责采样。

```js
const dancer=ShuyuMathActor.create(ctx,{design:{preset:'delta'}});
const seconds=dancer.dance(['lock','flick',{move:'slide',reverse:true},'bow'],{bpm:120});
function drawDance(t){
  return dancer.render(Math.min(t,seconds),{x:960,ground:920,scale:1.15});
}
```

每段 8 拍，120 拍每分钟时上例共 16 秒。全段可传 `mirror:true`，单段用 `reverse:true` 交换两侧的编舞。外层 `facing:-1` 会连同服饰一起翻转。选好 `startPose` 后可从指定姿势开场。切回普通动作调用 `dancer.play(cues)`。

| 舞步 | 看哪里 |
| --- | --- |
| `stamp` 顿足、`pulse` 击胸、`weave` 穿梭步 | 看相邻的两次重音，下沉、收拳、前后交叉的次序应能区分 |
| `offering` 捧起、`harvest` 采撷、`listen` 倾听 | 低重心时看手掌、膝盖、目光的相对位置 |
| `crane` 单足展臂、`wings` 振翅、`vault` 三次腾跃 | 单足平衡与双足起跳分开看，注意高点和回落 |
| `flame` 向上旋臂、`sun` 画日、`rain` 祈雨 | 从一侧依次抬手、绕头、双侧一起下落，观察不同节奏 |
| `lock` 叉腰贴耳、`ripple` 手臂波浪、`arc` 双臂划弧 | 肘腕分开运动，躯干和头部反向平衡 |
| `slide` 横向并步、`shuffle` 碎步、`cross` 交叉抬腿 | 比对落脚位置和支撑脚，给并步方向预留约 1.42 个大腿长的移动空间 |
| `flick` 侧踢、`swing` 摆荡 | 重心移到支撑侧后，脚尖离地再落回 |
| `star` 开合跳、`spring` 屈膝跳、`bow` 行礼 | 起跳前屈膝，空中双脚离地，落地缓冲。举手时给指尖留空间 |

[舞步源文件](../../motion/runtime/dance.js)中的手臂轨迹以肩为原点，脚步用大腿长作单位。腿按踝点反求膝盖，横向移动时固定支撑脚，起跳时用抛物线确定离地高度。按拍编排的高度不用于真实重力模拟。要读取角色局部坐标，可用 `ShuyuDance.compile(model,moves,options).at(t)`。另有 `stance(t)` 可单独读取脚步、升降和横向重心。自定义脚步可传给 `ShuyuActorMotion.driver` 的 `stance`，不能与 `walk` 叠加。全身舞步测试逐帧核对六个原型的腿长、支撑、镜像、换速和倒序取样。

### 围圈与分组

同镜先分配不同的动作。比如一人重踏，一人维持单脚平衡，第三人用慢速的托举回应。暂停在起势、最开和最低处，遮住头像，检查身体轮廓能否区分。把齐跳留给需要全员同步的重拍。

绕圈用 `procession` 预定落点，替换舞步自带的脚步。人物的肩、肘、腕、头和躯干仍按各自八拍表演。地面比例在落脚处计算。按实际位置排序，远处先画，近处后画。

```js
const beat=60/154;
const path=ShuyuDance.procession(dancer.model,{
  steps:16,secondsPerStep:beat,first:0,lift:.38,
  project(step){
    const a=.065*step;
    return {x:960+705*Math.cos(a),ground:670+201*Math.sin(a),scale:.5+.08*Math.sin(a)};
  }
});
dancer.dance(['flame','sun'],{bpm:154,footwork:path.footwork});
function circleFrame(seconds){
  const {x,ground,scale}=path.at(seconds);
  return dancer.render(seconds,{x,ground,scale});
}
```

首步抬起 `first` 指定的一侧（0 左，1 右），末步并拢，16 步走过编号 0 到 15 的 16 个落点。投影函数必须是连续的，单步距离要按角色比例控制在腿部可达范围内。支撑脚的检验在镜头变换前进行，比较连续帧的 `x + scale * ankleX` 和 `ground + scale * (ankleY + sole)`。

## 用视频关节轨迹驱动角色

在 `sprite-rig.js` 之后加载 `assets/lib/landmarks.js`。同一个角色可在 `play`、`dance`、`landmarks` 之间切换。采样按传入的绝对秒数，可跳帧、倒放、变速。视频推理只在制作阶段运行，播放器只读取校正后的轨迹。

```js
const dancer=ShuyuMathActor.create(ctx,{design:{preset:'nova'}});
function frame(t,raise){
  return {t,hip:[0,-1.87],lean:.08*raise,tilt:-.13*raise,gaze:[.5,-raise],
    sides:[-1,1].map(s=>({
      upper:[s*.79,.52-.9*raise],lower:[s*(.7-.8*raise),-.54-.38*raise],
      palm:s*(2.4+.53*raise),open:14,
      knee:[s*.36,-.95],ankle:[s*.32,0]
    }))};
}
const {start,end}=dancer.landmarks([frame(8,0),frame(8.44,.7),frame(9.13,1)],
  {mirror:false,blinks:[8.37]});
dancer.render(start+(end-start)*.5,{x:960,ground:940,scale:1.25});
```

| 帧字段 | 坐标约定 |
| --- | --- |
| `t` | 严格递增的秒数，超出区间保持首尾姿势 |
| `hip`、`knee`、`ankle` | 舞台绝对点，以一个大腿长为单位，正向朝右、朝下。踝点纵坐标 0 表示脚底贴地，运行时减去鞋底厚度 |
| `lean`、`tilt`、`gaze` | 躯干和头相对竖直方向的绝对弧度，正方向顺时针。视线为两个从 −1 到 1 的分量 |
| `sides` | 先屏幕左侧，再右侧。正面人物的解剖学右侧通常在屏幕左侧。交叉时保持原来的关节归属 |
| `upper`、`lower` | 肩到肘、肘到腕的两个独立向量，分别除以自身骨长。投影长度限制在 0.08 至 1，衣袖宽度不变 |
| `palm`、`open`、`roll` | 手掌向下时为 0 弧度，腕角按最短路径跨越 ±π。手型用 0 到 28 的图集帧，默认 14。脚跟离地时才应用鞋的旋转角 |
| `join` | 可选的 0 到 1 权重，用两侧反向运动学逐渐接管手臂，在头顶合掌。极短手臂按可达范围处理 |

从参考片取点时先切开不同机位。用清晰的伸展帧估计每段骨长，不能每帧把正在缩短的投影重新归一到满长。COCO WholeBody 正面画面通常可先试 6、8、10 与 5、7、9 两条手臂链，12、14、16 与 11、13、15 两条腿链。用掌根到中指的方向估计掌角。原片有镜头横移时先扣除横移，落地到抬脚之间用同一落点。单膝跪地、背身和手臂相互遮挡时要对照原片补关键帧。

可用 `ShuyuLandmarks.compile(model,frames).at(t)` 单独检查局部关节。检查相邻支撑帧的脚底坐标、屈肘过程的投影最短值、掌心合拢的误差和手腕转向。相同轨迹换体型、镜像和倒序取样的例子见 [运行时测试](../../tests/motion_runtime.cjs)。

离线处理可复用 [motion/tracking.py](../../motion/tracking.py)，只依赖 NumPy。对于输入为 192×256 的 RTMW 模型，`decode_simcc(x,y,boxes)` 按每帧的裁框还原坐标。每个框依次是左、上、宽、高，输入图像应已按模型规范处理。`fill_joints(times,points)` 返回补点后的像素和原始可信度掩码。逐段复核长缺口以及始终不可信的关节。分清支撑期、将离地高度换算为负值后，使用 `plant_foot(times,ankle,knee)` 固定每一段支撑脚，返回修正后的踝、膝坐标。检测器、权重、原片与人物轨迹均无需装入公共库。

## 跪姿、侧展和布鞋

在 `landmarks.js` 之后加载 `assets/lib/math-feet.js`。用下例接管两条腿的绘制。每次取一帧新姿势，按镜像前的屏幕左右顺序传入双脚方向。`fit` 直接更新这一帧的膝、踝和接触点。

```js
const m = ShuyuMathModel.model({preset:'orbit'})
const skin = ShuyuMathSkin.make(m)
skin.Shin = ShuyuMathFeet.shin(m)
const rig = ShuyuMathFeet.rig(ctx, skin)
const mirror = false
const track = ShuyuLandmarks.compile(m, frames, {mirror})
function kneel(t) {
  const f = ShuyuMathFeet.fit(m, track.at(t), [
    {yaw:-84, pitch:5, kneel:true},
    {yaw:66, pitch:0}
  ], {mirror, near:1, footwear:'bare'})
  rig.render(f)
}
```

`yaw` 和 `pitch` 用度数，正面为零，向右偏转和脚尖向下为正。`turn` 沿脚踝到脚尖的轴翻转，0 表示常规支撑，1 表示半圈。省略时按抬脚高度过渡，跪姿后脚用 `kneel:true` 让脚背贴地。`near` 是前景腿的索引。`footwear:'shoes'` 使用同一朝向计算布鞋与鞋底。换视角时先确认脚尖方向，再看脚跟凸起和大脚趾在哪一侧。镜像同时交换前后腿。

## 依赖和验证

沿用根项目锁定的 [Kontra.js 10.0.2](https://github.com/straker/kontra) 精灵图集与父子变换（MIT）和 [GSAP 3.14.2 MotionPathPlugin](https://gsap.com/docs/v3/Plugins/MotionPathPlugin/) 的路径测量与采样（GSAP 标准许可）。插件在离线包内约 22 KB。角色参数、插画、动作与接触约束由工作区维护。无需在线服务或外部角色工程。

`node tests/motion_runtime.cjs output/math-actors/project/assets` 覆盖六个原型的有序姿势组合、连续试镜的关节长度、腰和头的位置、手指接触、脚底及倒序定位。示例里的模型和动作均为原创。当前范围是正面和小角度偏转的两臂双足角色。背面转身、复杂遮挡和任意图片自动绑定需要另做美术或骨架。
