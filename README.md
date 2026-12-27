# 数语视频与动画

数语用动画讲数学。拼起两座台阶，看看从 1 加到 100 为什么能用长方形的面积来算。沿着莫比乌斯带的中线剪一圈，看看最后会得到几条带子。

[作品预览](#作品预览) · [安装与命令](docs/SETUP.md) · [数语 Studio](studio/README.md) · [制作流程](docs/ARCHITECTURE.md#讲解片)

## 快速开始

按[安装说明](docs/SETUP.md)准备环境。在 Windows 上双击 [Studio.cmd](Studio.cmd)，或从仓库根目录运行 `npm run studio`，就能在本地工作台拆分镜、核对数学依据、试听配音和逐镜审片。

也可以从命令行新建项目。下面两条命令分别创建一部讲解片和一部剧情动画，选一条运行即可。

```powershell
.\shuyu.ps1 start geometry-explainer --mode explainer
.\shuyu.ps1 start geometry-adventure --mode story-animation --title "几何奇遇"
```

打开 `films/<项目>/BRIEF.md`，写下观众最可能卡住的一步，再到 `DIRECTION.md` 设计画面。

- **讲解片**默认有旁白和字幕。口播写在 `SCRIPT.md`，画面按实际配音时间编排。需要 Ω 参与讲解时加 `--omega on`。
- **[剧情动画](writing/references/story-animation.md)** 默认零人声、零台词、无配音字幕。先让角色做出选择、呈现后果，再按镜头时间安排音乐和音效。

其他设置见[制作选项](docs/PRODUCTION-OPTIONS.md)。

## 从写作到成片

[writing](writing/SKILL.md) 可以从一句方向扩写，也可以参考文档、改编素材或修改现稿。交给 [motion](motion/SKILL.md) 时，只在关键处写一两句[导演备注](writing/references/files.md#写作与动画的交接)，说明观众要看见什么变化、据此能判断什么。

比如[线性近似](examples/writing/DIRECTION.md)里，旁白说“误差与步长的比值趋近于零”。画面让步长逐次减半，把每次的比值放在同一刻度上比较。观众就能看出误差比步长缩小得更快。

遇到难讲的地方，可以[拆解外部参考片段](docs/REFERENCE-REVIEW.md)，把抽帧、测量和人工解读对照起来，选一个做法在新片中试拍。复盘时，用同一套 [Rubric](docs/QUALITY-RUBRIC.md) 分别看画面、叙事、解释、节奏和声音。把具体时间点和改法反馈给相应模块。

## 作品预览

每张 GIF 都是 8 秒无声片段。点击动图可查看完整 MP4。

| 作品 | 动画预览 |
| --- | --- |
| **证明看完了，为什么还没懂？**<br>同一行字，为什么有人一眼就能看出图形，有人却要一笔笔画出来？<br>4 分 55 秒 · [黑白线稿示例](style/line-art.md) | [![黑白线稿动画，拓扑组和分析组的笔记本上先后画出同一个环面](public/previews/thurston-understand.gif)](public/videos/thurston-understand.mp4?raw=true) |
| **一只梨有多弯？**<br>把梨揉成球，三支同向的箭头怎么只剩一支了？<br>5 分钟 · 高斯–博内定理 | [![梨逐渐变成球，三支同向的外法线箭头变成一支](public/previews/gauss-bonnet-pear.gif)](public/videos/gauss-bonnet-pear.mp4?raw=true) |
| **一滴蜂蜜，怎么算出总曲率？**<br>给竖起的圆环涂上蜂蜜，哪些地方的蜂蜜不会往下流？<br>2 分 52 秒 · 高斯–博内定理的第三个证明 | [![金色蜂蜜沿竖直圆环表面流动，标出最高点和最低点](public/previews/gauss-bonnet-flow.gif)](public/videos/gauss-bonnet-flow.mp4?raw=true) |
| **数学中的光滑，到底是什么意思？**<br>从导数到光滑结构，以四维球问题收尾<br>6 分 57 秒 · [封面：你好光滑](public/covers/smooth-structure-long-cover.jpg) | [![导数作为线性规则的动画预览](public/previews/smooth-structure-long.gif)](public/videos/smooth-structure-long.mp4?raw=true) |
| **画里的人，怎么走出来了？**<br>《遭遇》：图底关系、镶嵌与三维相遇<br>3 分 05 秒 | [![《遭遇》：人物绕环相遇的动画预览](public/previews/escher-encounter-explainer.gif)](public/videos/escher-encounter-explainer.mp4?raw=true) |
| **莫比乌斯带**<br>反向接缝、剪切与相扣<br>2 分 48 秒 | [![莫比乌斯带剪切与相扣的动画预览](public/previews/mobius-explainer.gif)](public/videos/mobius-explainer.mp4?raw=true) |
| **台阶的一半**<br>一般项、省略号与翻转拼合<br>1 分钟 | [![一般项阶梯翻转拼合的动画预览](public/previews/staircase-sum.gif)](public/videos/staircase-sum.mp4?raw=true) |
| **什么是相等**<br>从数值相等到结构相同<br>2 分 55 秒 | [![图的连接关系与结构相同的动画预览](public/previews/equality-explainer.gif)](public/videos/equality-explainer.mp4?raw=true) |
| **人的表面，为什么能变成球面？**<br>理想外表面、同胚与亏格<br>2 分 35 秒 | [![人体理想外表面连续变形的动画预览](public/previews/human-to-sphere-explainer.gif)](public/videos/human-to-sphere-explainer.mp4?raw=true) |
| **手指相扣，能挣脱吗？**<br>橡胶人体模型与连续解环<br>2 分 34 秒 | [![橡胶人体收缩并保留连接关系的动画预览](public/previews/topology-unlock-explainer.gif)](public/videos/topology-unlock-explainer.mp4?raw=true) |

公开副本及更新说明见 [public/](public/README.md)。

## 目录

| 制作任务 | 常用入口 |
| --- | --- |
| 构思与改稿 | [解释设计](writing/references/editing.md) · [改稿案例](examples/writing/EDITING.md) · [旁白规范](docs/NARRATION.md) |
| 数学与动画 | [数学核对与 Manim](math/README.md) · [用运动解释数学关系](motion/references/visual-explanation.md) · [镜头动作脚本](motion/references/action-script.md) |
| 风格与角色 | [风格指南](style/README.md) · [角色素材库](character/README.md) · [品牌片头](brand/README.md) |
| 声音与交付 | [本地配乐库与只读接口](sound/README.md#只读配乐查询) · [配音、音效与混音](sound/README.md) · [封面制作](cover/SKILL.md) · [交付核对](docs/VALIDATION.md#交付核对) · [B 站与视频号分发](publish/SKILL.md) |
| 研究与复盘 | [参考片段登记表](docs/reference-registry.json) · [评分标准](docs/QUALITY-RUBRIC.md#维度锚点) |

## 统一工作区

首次克隆后，可以用仓库自带的[台阶示例](examples/staircase/README.md)验证环境。安装完成后，从根目录依次运行以下命令。

```powershell
.\shuyu.ps1 prepare staircase-test
.\shuyu.ps1 check staircase-test
.\shuyu.ps1 render staircase-test
```

`workspace.json` 管理项目和引擎版本。构建包、检查报告和成片集中在 `output/<项目>/`。日常修改可用 `status` 核对稿件与配音，用 `draft` 预览单个片段，详见[增量构建与版本保留](docs/SETUP.md#增量构建与版本保留)。

新片交付 **MP4 视频和 JPG 封面**。作品源码、研究素材和生成文件分别保存在本地的 `films/`、`studies/` 和 `output/`。仓库的 [public/](public/README.md) 收录已公开的成片和精选动图。
