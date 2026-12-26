# 手、眼睛和粉笔

[互动试镜](index.html) · [板书 7.6 秒](../../output/lecture-motion/reports/board-60fps.mp4) · [五镜 49.3 秒](../../output/lecture-motion/reports/lecture-motion-60fps.mp4) · [双手放大](../../output/lecture-motion/reports/board-hands.jpg) · [检查记录](../../output/lecture-motion/reports/checks.json)

用 0.25 倍速看第一镜。背对镜头时，左臂从左肩沿身体外侧向下，前臂横过后腰，拳头挡住背缝附近的纹样。拇指搭在弯曲的食指上。右手夹着短粉笔，提笔时字迹停住，头和肩继续平缓右移。背影会短暂遮住已写的部分，5.28 秒切正面后整行可读。

| 预览时间 | 入口 | 观察点 |
|---|---|---|
| 00:00–00:07.60 | [黑板书写](index.html#board) | 换人物、换公式、显示肩肘腕和落笔位置。第一行逐笔写出，撤笔后于 5.28 秒切到正面，展示余下各行。 |
| 00:07.60–00:16.20 | [失重悬浮](index.html#drift) | 看一只手放松，另一只手与道具分开。双腿经过时独立改变屈髋幅度，脚尖滞后。用怀表秒针表示时间流逝。二维关键姿势表演，无地面约束。 |
| 00:16.20–00:23.80 | [年份与视线](index.html#gaze) | 年份穿出上一镜，从下一镜弹入。眨眼、转眼和焦点交接错开。可手动开启合成的短促撞击声，默认关闭。 |
| 00:23.80–00:35.30 | [求学路线](index.html#map) | 保留出发点和两种弧线，重访同一位置。青色虚线表示论文提交。 |
| 00:35.30–00:49.30 | [重力矩示意](index.html#reason) | 单独保留一根杆。橙色三角标支点 O，青色菱形标质心 G，重力线固定经过 G。支点沿杆移动，垂距 d 连续减小至零。 |

[单杆受力示意关键帧](../../output/lecture-motion/reports/moment-stages.jpg)只使用三角形 O 与菱形 G，不再叠加路线节点。支点移动时杆、质心和重力线保持不动。这里只有均匀重力场中重力对 O 的瞬时力矩大小，没有模拟后续角运动。

## 板书动作从哪里来

- [镜头时间轴](stage.js)采用原片 04:20.20–04:24.80 的运动节奏。本地用 OpenCV 模板匹配跟踪头和左拳，用金字塔 Lucas–Kanade 光流和稳健仿射拟合估计衣身倾角。对握粉笔的手做形态学开运算和椭圆拟合，取长轴方向。每 5 帧附近取中位数，保留 24 组位置和角度。描画的是二维投影，遮挡、模糊都会影响估计。
- [两位讲师](assets/characters.json)沿用数语比例、发型与服装绘制。手和衣片为本镜头绘制。角色横移按第一行宽度缩放，手腕转角做了限幅，起笔和撤笔另用 [GSAP MotionPathPlugin](https://gsap.com/docs/v3/Plugins/MotionPathPlugin/) 编排。运行时无须原视频或 OpenCV。
- [背身角色](../../character/line-actor/board-actor.js)用 [GSAP MorphSVGPlugin](https://gsap.com/docs/v3/Plugins/MorphSVGPlugin/) 在收臂和伸臂两张袖形间变形，同步改变肩缝、肘窝和前臂褶线。[Kontra](https://straker.github.io/kontra/) 负责两只手的锚点和旋转。外套袖口与衬衫盖住手腕，粉笔尖是持笔手贴图的原点。左拳随外套转动。两只手各有一张固定握姿，未做逐指动画。
- 依赖由根目录锁定为 GSAP 3.14.2 和 Kontra 10.0.2。离线包保留许可说明。只用分层素材时，可在 AE 将 [ProRes 4444 人物](../../output/lecture-motion/reports/board-layers/lecturer.mov) 置于 [黑板和字迹](../../output/lecture-motion/reports/board-layers/blackboard.mp4) 上方，两层从第 0 帧对齐，1280 × 720，60 fps，456 帧。人物层含透明通道。更改手势、角色或公式需改源文件重新导出。

## 在作品中调用

运行数语 prepare 后，按顺序加载 assets/vendor 中的 gsap.min.js、MotionPathPlugin.min.js、MorphSVGPlugin.min.js、kontra.min.js，再加载 assets/lib 中的 line-art.js、sprite-rig.js、math-model.js、math-skin.js、lecturer.js、lecture-motion.js、board-actor.js。示例里用 [stage.js](stage.js) 的 performanceAt 组合本镜头的动作和 [粉笔轨迹](../../motion/runtime/lecture-motion.js)。下例演示如何把二者交给角色绘制。

```js
const teacher = ShuyuLecturer.create(ctx, 'waves')
const writer = ShuyuBoardActor.create(ctx, teacher)
const first = ShuyuLecture.chalk(String.raw`A\dot{p}+(C-B)qr=0`, {
  x:534, y:145, width:570, em:46, start:.36, end:5.04
})
function write(t) {
  // 每帧先重绘背景。切到正面后另用 teacher.scholar。
  const p = performanceAt(first, t)
  ctx.strokeStyle='#fafafa'
  ctx.lineWidth=2.9
  for (const stroke of p.visible) ShuyuLecture.trace(ctx,stroke)
  return writer.draw(p)
}
```

板书动作按绝对秒数取样。writingPose 返回当前粉笔尖 tip、手的转角 turn、是否落笔 contact 及已写笔画 visible。换镜头时另传颈部位置 bodyRoot、躯干倾角 lean 和头部倾角 nod。皮肤以粉笔尖为原点，腕点为局部 (45, 77)。衣袖的两张关键画对应肩腕投影长 135 和 335 像素，超出范围会沿肩腕方向缩放。引导线中的肘点是衣片里的参考标记。换字号、行宽和角色后复查两手位置、袖口与遮挡。

### 接入其他角色

背身板书只需要角色的 `model` 和一幅背面头部。已有 `ShuyuMathActor` 的角色可以沿用 `actor.model`，用同一个画布上的 `backHead` 函数绘制后脑、发型与领口。进入函数时画布已移到颈部并随点头角度旋转。可参照 [lecturer.js](../../character/line-actor/lecturer.js) 的 `head(true)`。

```js
const writer = ShuyuBoardActor.create(ctx, { model: actor.model, backHead })
writer.draw(performanceAt(first, t))
```

背身外套和衣袖分别读取 `model.spec.cloth` 和 `model.spec.sleeve`。两位试镜讲师共用肩宽、臂长和衣片轮廓。身材或服装剪裁变化大时，需调整肩颈位置和袖形，检查左拳是否仍压在腰背、右手是否够到最远一笔。正面头像不能直接用作背影。5.28 秒以后的正面讲解由镜头另行调用，示例使用 `scholar`，普通角色需要接入自己的正面表演。

### 试写公式

试写框接受一至三行。每行是 TeX 的一个子集，覆盖三套预设用到的字母、数字、基本运算、上下标、分式、点导数和部分希腊字母。额外字形可在 chalk 的 extra 内传入单线 SVG 路径，分笔用大写 M。缺字或不支持的命令应补笔画，也可以改用 KaTeX 全板展示。切镜展示余行只适合省略重复步骤。需要观众推导下一行时，请分段写出。

```js
const actor = ShuyuLecturer.create(ctx, 'waves')
const pose = ShuyuLecture.drift(t, actor.model)
ShuyuLineArt.create(ctx).layer(430+13*t,382+3*t,1.02,pose.roll,()=>actor.floating(t,pose))
const journey = ShuyuLecture.route([
  {point:[150,360], at:0, leave:1},
  {point:[710,270], via:[450,80], at:3, leave:4},
  {point:[150,360], via:[460,520], at:6}
])
const {trails,head,arrived,moving} = journey(t)
for (const path of trails) ShuyuLecture.trace(ctx,path)
```

route 以相邻两站间的二次曲线作弧长采样，via 属于进入该站的一段。at 是抵达，leave 是离开，省略 leave 表示不额外停留。head 在停站时等于站点坐标，arrived 是最近到达的索引，第一站之前为 −1。换题材时，先确定箭头表示空间移动、时间先后还是推理依赖。地理坐标投影和证据图形由调用者提供。drift 从髋部出发用骨长和角度生成姿势，roll 是独立的全身转角，适用当前侧身和轻微后倾。若要绕竖轴转到背面，必须准备对应视图或三维骨架。

## 复现与边界

在 tools/shuyuvideo 根目录执行下列命令。省略两个选项时只构建离线包、检查和截图。需本机 Chrome 和 FFmpeg。

```powershell
.\.venv\Scripts\python.exe examples/lecture-motion/verify.py --render --layers
```

两种角色各试五组公式，背身部分共采样 3,170 帧。1,918 个落笔样本比较 Kontra 粉笔尖的世界坐标与最后一笔末端，另按每十帧抽查粉笔尖和左拳的亮像素。复合图与分层重叠结果在五个时刻比较。仍需目视检查握姿、衣褶和表演。五镜静音预览共 2,958 帧。互动页落点短音仅在本机按需生成，未试听。

地图取自 [Natural Earth 1:50m 陆地数据](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_land.geojson)，[公共领域声明](https://www.naturalearthdata.com/about/terms-of-use/)。已离线裁减和投影至 [land.js](land.js)，原始摘要在其首行。重建时给 [project_map.py](project_map.py) 传入原 GeoJSON 文件。日期沿用学习视频，区域节点作城市级近似，部分中间站已省略，未核实完整生平。弧线不代表实际交通轨迹。原片与用户原批注仅保存在本地案例库，动作试作见 [retro.json](retro.json)。
