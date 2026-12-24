# 圆盘里的等长步

一位测绘员在圆盘里走十六步。怎样看出步幅变小来自地面上的规则？先看圆盘边缘。镜头在 2.1 秒停稳，3.5 秒人物才起步。边缘留在原地，人、步幅和手里的尺一起变小。每四步留下一个站姿，末尾的放大图始终保持 3.5 倍。

这是对《数学漫步之旅》第二季第 3 集第 13 条批注的原创动作试验。参考时间为 06:05.60–06:49.60。造型、地图和所有动画均在本例和公共模块中绘制，无需原片。角色目前仅支持侧向表演。尚未测试正侧面切换和观众理解。

## 本地重建

在数语仓库根目录串行执行。

```powershell
.\shuyu.ps1 check disk-walk
.\shuyu.ps1 draft disk-walk --fps 30
.\shuyu.ps1 validate retro examples/disk-walk/retro.json --duration 14
```

完整的静音样片在 `output/disk-walk/reports/drafts/disk-walk-full-30fps.mp4`。此例只检验视觉和运动，不进入交付与发布。

## 怎样借给下一部片

`prepare` 提供 `assets/lib/footsteps.js` 和 `assets/lib/surveyor.js`。在合成页加载它们，给出从路程到画面位置与局部比例的函数。以下例子让人沿普通直线走六步。换成圆盘时只需换投影和步长，见 [model.js](model.js)。

```js
const walk = ShuyuFootsteps.track({
  count: 6, stride: 1,
  project: d => ({ x: 300 + 165*d, scale: 1 })
});
function drawActor(ctx, seconds) {
  const state = walk.at(2*seconds);
  const pose = ShuyuSurveyor.pose(state, {gaze: 1, blink: 0, point: 0});
  ctx.save();
  ctx.translate(0, 800);
  ShuyuSurveyor.draw(ctx, pose);
  ctx.restore();
}
```

- `walk.at(p)` 按步数采样，整数处换支撑脚。起点双脚并齐，第 `count` 拍最后一次向前落脚，再留一拍收回后脚。相位超出范围时保持端点。支撑脚以地面坐标固定，摆动脚的最高抬起量由 `lift` 控制，默认 42 个角色单位。
- `project(d)` 接收模型内的累计距离，返回水平地面上的世界坐标 `x` 和正比例 `scale`。相机在外层处理。测绘员面向右，单腿两段各长 110 个角色单位。步幅过大会明确报错。倾斜地形和转弯需另做接触处理。
- `gaze`、`blink`、`point` 取 0 到 1，可分别编排。姿态的腿部和尺子坐标相对髋部。尺轴通过肩与握点。盯着尺时看长度，尺随肩转动时它的水平投影会变化。

## 数学与取样

曲率为 −1 的庞加莱单位圆盘在半径上有 $ds=2\,dr/(1-r^2)$。从中心走到半径 $r$ 的距离是 $d=2\operatorname{artanh}r$，所以 $r=\tanh(d/2)$。每步取 $\ln(3)/4$，每四步记录一次。相邻两次真实落点的画面距离为 $1420(r_{i+1}-r_i)$ 像素。

| 步数 | 0 | 4 | 8 | 12 | 16 |
| --- | --- | --- | --- | --- | --- |
| 半径 | 0 | 1/2 | 4/5 | 13/14 | 40/41 |
| 相对中心的局部比例 | 1 | 3/4 | 9/25 | 27/196 | 81/1681 |

局部比例来自 $dr/dd$ 与中心导数的比值。人物和尺作为同一个示意立绘同比缩放，标注的是脚下位置。立绘竖直高度没有额外的双曲几何含义。定姿参照排除了走路时屈膝造成的身高变化。

## 从失败画面留下的检查

首版 2.9 秒帽檐盖住说明，最后一个分数的右半截落在深色背景里。现在 [运行时测试](../../tests/motion_runtime.cjs) 直接读取本例的模型和时钟，检查标题区和圆周的预留空间、步行时相机固定、足底与支撑点重合、腿长不变、尺轴与握点重合、倒序重访。文字边界用预留宽度估算，仍要抽看实际字体和不同尺寸的画面。

制作过程见 [简报](BRIEF.md) 与 [试拍复盘](retro.json)。下一片可以查 `shuyu learn <项目> --focus "圆盘上行走，手里拿尺"`，样例会作为技术证据单列。
