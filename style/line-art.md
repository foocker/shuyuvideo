# 黑白线稿

[播放绘图员试镜，拖动圆上的点](line-art-preview.html) · [绘图函数](../motion/runtime/line-art.js) · [动作库](../character/line-actor/line-actor.js) · [原创绘图员](../character/line-actor/illustrator.js)

## 开工

在 Studio 的「新建作品」中选择黑白线稿。命令行可用

```powershell
.\shuyu.ps1 start circle-angle --mode explainer --style line-art --title "直径所对的圆周角"
.\shuyu.ps1 learn circle-angle --focus "人物指向直径，作图后如何验证任意一点"
```

简报的头部记录 `style: line-art`。两种叙事模式都能选。省略时使用注册表默认的 `shuyu` 数语风格，旧别名 `warm` 仍可用。每次 `prepare` 根据 `style/registry.json` 将本片登记的配色补丁合入 `assets/style/tokens.css`。硬编码颜色、已有图片和镜头需要按本片重画。新建命令生成简报和导演稿，导演稿会给出人物接触点、作图与回看的提示。

## 先找一个能看见后果的动作

先把本题最难解释的一步写进导演稿。让人物先试一次，在观众看得见的地方留下痕迹。新条件出现后，保持旧对象的位置，让观众直接比对结果。纯几何题也可以让圆规、折痕、投影或一条会动的边承担这次尝试。

| 本题难点 | 画面中的依据 | 暂停检查 |
| --- | --- | --- |
| 直径所对的圆周角为何恒定 | 从指尖画直径，连接圆心和动点。三条等长半径确定两对相等的底角。把三角形的三个角分成两份相同的组合，拼回平角 | 拖动点时，两组颜色各有两份吗？每组一青一橙合在一起仍是直角吗？ |
| 投影改变距离感 | 标出落点，镜头先停，脚、肢体和随身尺按同一个模型缩放 | 支撑脚是否滑动？工具在手中是否变长？参考 [圆盘里的等长步](../examples/disk-walk/README.md) |
| 条件改变导致失衡 | 先给支点，再演接触、撤手、偏转、落地与停稳。下一镜保留散落的位置 | 静音时能否说出哪个支点先动？若有声音，在本机检查每次落地与声响的对应 |
| 一条判断需要被重新检验 | 先演一次有明确结果的尝试。改变一个条件，带着证据回到同一构图 | 暂停时能分辨保留的条件与变动的条件吗？ |

试镜里的圆周点限制在上半圆内部，避开直径的两个端点。色块移动用来说明角的相加。拖动是验证，依据是等腰三角形两底角相等及三角形内角和。拍别的题时重新选择动作与条件。

## 构图与表演

- 黑底 `#060606`、白线 `#fafafa`。剪影先读得出姿态，再加表情和排线。1280 × 720 的近景可从 2–3 像素主线、1–1.5 像素暗纹起试。远处减线，避免衣纹闪烁。星空适用于夜景与空间题，也可留空。
- 青色 `#5ce2ce` 和橙色 `#ff941b` 可选，出现时各自标记一类对象。几何身份还可用位置、线型和刻痕表达。配色可传给 `ShuyuLineArt.create` 覆盖，纯黑白可只用灰度。
- 先转眼，再抬肘，手接近时让目标入画。作图的起点与指尖共用坐标，动作完成后给出观察时间。衣纹、道具和头发跟随各自关节。手靠前时，话框和辅助线放在手的后面。
- 绘图员是可直接使用的原创角色。换人时保留肩、肘、腕、头和视线的控制方式，按新角色的正侧面轮廓、手形、衣纹重画。原片和研究中的取样部件留在本地个案。

## 在分镜中接入

新人物先用[数学人物工坊](../examples/math-actors/README.md)选造型，给衣身、衣袖分别指定三角形、四边形、圆、符号或梯度流。用 `actor-motion.js` 组合动作，换人后检查同一轨道上的手腕、腰侧、太阳穴和目标。自绘部件和旧绘图员接入见 [2D Sprite 试镜](../examples/sprite-actor/README.md)。采用 Kontra.js 管理父子部件和贴图帧，按目标解算肩肘与腿部。绘图员含一段完整的入场、接触和退手演示。下方保留第一版半身姿势接口，供已有分镜和几何交互使用。使用旧接口插值时，不能假定骨长不变。

```html
<link rel="stylesheet" href="assets/style/tokens.css">
<script src="assets/lib/line-art.js"></script>
<script src="assets/lib/line-actor.js"></script>
<script src="assets/lib/illustrator.js"></script>
<canvas id="paper" width="1280" height="720"></canvas>
<script>
const ctx = document.getElementById('paper').getContext('2d');
const art = ShuyuLineArt.create(ctx);
const pose = ShuyuLineActor.gestures([[0,'hips'],[.6,'hips'],[1.4,'point'],[3,'point']]);
function frame(seconds) {
  const p = pose(seconds);
  const [x,y] = ShuyuIllustrator.tip(p);
  ctx.fillStyle = art.palette.black;
  ctx.fillRect(0,0,1280,720);
  art.layer(254,330,.88,0,()=>{
    if (seconds >= 1.4) {
      art.line(x,y,x+560*ShuyuLineArt.ease(seconds,1.4,2.2),y,art.palette.guide,3);
    }
    ShuyuIllustrator.draw(art,p,{gaze:[1,.4],pattern:'grid'});
  });
}
frame(2.2);
</script>
```

在作品中让镜头时钟逐帧调用 `frame(seconds)`。交互试镜中的浏览器播放按钮只供预览。动作使用递增秒数，可重复同一姿势保持一段时间。支持 `hips` 叉腰、`protest` 摊手、`raise` 举手、`insist` 按胸、`listen` 抬手到耳旁、`recover` 收回、`point` 指向。绘图员提供握拳和伸指两种手形，摊掌、捂耳等动作可用 `ShuyuLineActor.arm` 另传手形绘制函数。

侧身行走另加载 `assets/lib/footsteps.js`。用 `ShuyuFootsteps.track({project,stride,count}).at(phase)` 得到双脚和局部比例，传给 `ShuyuLineActor.gait`。以地面为原点缩放、平移至 `hip`，再用 `trouser(art,legs[i],i===0)` 画两条腿。上身和工具都在髋部局部坐标里绘制。每段腿长为 127，踝点距鞋底 19，步幅超过范围会报错。

## 回看与积累

检查动作前、接触、离开三个时刻，倒序定位一次。把试拍时间、实际变化和确认的结果写进本片 `retro.json` 的 `referenceTrials`，可用 Studio 的试拍记录。详见 [参考片段对照](../docs/REFERENCE-REVIEW.md)。用 `shuyu validate retro films/<项目>/retro.json` 检查。尚待验收的片段不登记为成功。
