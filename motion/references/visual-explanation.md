# 让运动解释数学关系

写分镜时，先把观众需要做的观察写成一个动作。比如“看住左上角的红点，等轮廓再次重合，找到红点现在的位置”。用不含字幕的一小段试作检查任务是否能完成。

| 观众的困难 | 可试的镜头 | 验收问题 |
|---|---|---|
| 变形后找不到原来的部分 | 给边、顶点或一块材料稳定的颜色、编号或网格，让标记随模型变形 | 暂停在中途，还能指出它从哪里来吗？ |
| 两张图看起来没有联系 | 保留一组对象，在原处撤去旧参照、建立新参照，再做一次相同操作 | 在新参照下哪一条关系仍然成立？ |
| 无法解释两个结果为什么不同 | 退回最后一个共同状态，只改变粘合方向、固定点或约束 | 结果揭开前，观众能指出刚改变的条件吗？ |
| 公式显得凭空出现 | 先完成计数、配对或闭合，再让对应项在原对象旁落定 | 能从每个符号回到一个明确对象吗？ |
| 画面经常分成两个互不相关的区域 | 如果有来源与去向，先演一个局部配对，再逐次展开。没有同步比较任务时，先给当前主体足够的空间 | 去掉其中一侧，推理是否真的少了一步？ |

## 让观众看见推理发生在哪里

**选一个临界时刻。** 比如[垂足滑过端点](../../writing/references/editing.md#把最难的一步展开)。保持底边的方向和比例，锁定端点，移动顶点时用同一份坐标计算垂足、延长线、区域和标签。临界点上退化的区域应消失。位置关系改变后才引入新的面积拆法。

**区分草图、当前操作和已知事实。** 用细线保留来路，主轮廓有足够的明暗对比，强调色给眼下要追踪的部分。用短划、角标等形状让观众在无色时也能辨认关系。先交代依据再落下精确相等的记号。底稿很密时，回到同一构图，退淡辅助线，沿原位置重新走一遍关键步骤。

**变化发生在对象上。** 比较先后两种构造时，可以沿旧路返回分歧点，保留相同的边或顶点，再演第二种选择。局部细节太小时，先在全景里圈出它，推近时保留一个共同参照，完成后让结果回到全图。需要比较双方时再并排。有意静止能让观众检查结果。

## 试作与回看

- 先看上一镜结束和下一镜开始的共同对象。让视线有明确落点。强烈的相机运动避开需要追踪数学变化的时刻。
- 关键动作选起点、中间、接触前、落定和读完后的画面。正常速度复看，再静音检查。亮色、阴影和音效只标明真实变化。
- 用 `shuyu timeline <项目>` 找镜头，用 `shuyu draft <项目> --scene <ID> --pad 0.5` 导出上下文。在复盘里写下可复查的时间码、观众可能错认的对象和实际改动。主观表现仍需观看判断。
- 新知识不能靠动效掩盖缺口。区分能从图中直接读出的事实与仍需证明的命题。

## 按旁白分层作图

`shuyu prepare` 分发 `assets/lib/construction.js`。用 `sound/anchors.py` 生成 `assets/anchors.js` 后，先在 HTML 中加载这两个文件，在初始化时将已有的词或句锚点传给 `sequence`。无旁白时用镜头秒数。下例使用作品自行命名的锚点，`draw` 和 `dim` 的两个端点都可写成秒数或锚点名。

```js
const sample = ShuyuConstruction.sequence([
  {id: 'extension', draw: ['extend', 'foot'], dim: ['subtract', 'result'], rest: .2},
  {id: 'height', draw: ['foot', 'rightAngle'], after: ['extension']},
  {id: 'mark', draw: ['rightAngle', 'subtract'], after: ['height']}
], window.ANCHORS);

function update(t) {
  const state = sample(t);
  ShuyuConstruction.stroke(document.querySelector('#extension'), state.extension);
  ShuyuConstruction.stroke(document.querySelector('#height'), state.height, document.querySelector('#tip'));
  ShuyuConstruction.stroke(document.querySelector('#mark'), state.mark);
}
```

从现有暂停时间轴调用 `update`。锚点使用混音内秒数，根时间要减掉混音开始时间，子合成局部时间要先加回该镜头的开始时间。外接片头不计入根时间。锚点更新后重新初始化。依赖的步骤未画完就开始下一步、缺锚点或时间倒置都会报错。不填 `after` 的步骤可以同时发生。依赖检查只核对所声明的时序。

`stroke` 用于一笔连通、无填充的 SVG 实线，接管透明度和描边虚线属性。可选笔尖是同坐标系的圆。路径退化到长度为零时，线条和笔尖一起隐藏，恢复非零长度后重新取样。多笔或有自交的图形先按实际描线顺序分段。Canvas、三维模型或需要保留原虚线样式时，直接读取 `progress`、`opacity`、`drawing` 和 `complete`。进度只控制呈现，精确位置和临界条件由几何模型决定。

### 让记号跟着几何关系走

上例中的直角标记可以在每次 `update` 时由顶点重算。把描画标记的一行换成下面三行，传入同一坐标系下未经取整的 `[x, y]`。H 是角的顶点，A 在底边上，C 是移动的顶点。

```js
const mark = document.querySelector('#mark');
mark.setAttribute('d', ShuyuConstruction.rightAngle(A, H, C, 12));
ShuyuConstruction.stroke(mark, state.mark);
```

标记一组等长线段时，`ShuyuConstruction.equalTicks([[P, Q], [R, S]], 12)` 按顺序返回两条短划的路径数据。各用一个 SVG 路径，按同一个步骤描线。末参数分别指定直角记号的边长或短划全长，默认 12 个图形单位，边很短时自动缩小。

若边退化、直角偏斜或组内长度不等，对应记号返回零长度路径，`stroke` 会将其隐藏。数值检查只适用于等比的平面坐标，单位向量点积和相对长度差的容差均为 `1e-9`。它用来防止图变了、记号还在。精确关系的依据要在文稿里给出，不能根据画面像素或透视投影判断。

## 本地例子与公共代码

`ShuyuOrbit.orbit(ids, {radius, angle, turns})` 返回以秒取样的函数。每段转动给出 `{start, end, by}`，角度用弧度，屏幕顺时针为正。函数返回每个对象的稳定 ID、角度和坐标。它适合正多边形，不表示任意排列。

`ShuyuOrbit.power(point, modulus, degree)` 对屏幕顺时针角度 θ，令复数 z = r e^(−iθ)，返回 z 的 degree 次幂的实部、虚部、模长和未折回角度。模长 r 是数学单位，不与轨道的像素半径共用。可以用它让复平面上的点和像 `z^n` 共用一份运动时钟。

`ShuyuBand.point(u,v,bend,twist)` 返回三维坐标，沿长度的 u 取 0 到 1，沿宽度的 v 取 −1 到 1。弯曲量由 0 到 1 对应从平直到闭合，扭转量 1 是半圈。`ShuyuBand.boundary(laps, twisted)` 沿闭合纸带边缘取点。`ShuyuBand.comparison(seconds)` 按秒计算两条纸带的弯曲、扭转和绕行进度，便于在关键点停留和回拨复验。运行 `node examples/band-study/build.cjs` 后在浏览器打开 `output/band-study/index.html`。鼠标拖动画面可以改变视角。

关键对比保留静止的起点标记。暂停检查接缝和一圈终点时，同时显示运动终点、起点与不同对象的身份标记。轨迹按材料坐标逐段揭示，标记与曲线共用同一参数。

两段原片的时间码与迁移方法见[参考片段对照](../../docs/REFERENCE-REVIEW.md#已有案例)。OpenMotion 的动作脚本经验见[镜头动作脚本](action-script.md)。
