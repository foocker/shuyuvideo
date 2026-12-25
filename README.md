# 数语视频与动画

Windows 可双击 [Studio.cmd](Studio.cmd) 或在本目录运行 `npm run studio` 打开本地桌面工作台。可从稿件拆分镜，在总览查证明出处、连听配音、预览批量修改，再逐镜审片。首次安装和操作见 [数语 Studio](studio/README.md)，参考项目与取舍见[第二阶段设计记录](studio/RESEARCH.md)。

数学科普视频的制作仓库：拆解用户选择的参考片段，区分局部观察与质量标杆，积累风格、角色和镜头，核对数学依据，再合成成片。开工可选 **讲解模式** 或 **无讲解模式（剧情动画）**。无讲解模式默认零人声、零台词、无配音字幕，以故事、动作、音乐和非人声音效推进；只有用户明确要求时才制作画外音剧情变体。Manim 按镜头需要选择。

首次使用看 [安装与命令](docs/SETUP.md)；制作前看 [能力选择](docs/PRODUCTION-OPTIONS.md) 和 [口播稿](docs/NARRATION.md)；引擎分工看 [架构](docs/ARCHITECTURE.md)，交付要求统一在 [验证](docs/VALIDATION.md#交付核对)。

```powershell
.\shuyu.ps1 start geometry-explainer --mode explainer
.\shuyu.ps1 start geometry-adventure --mode story-animation --title "几何奇遇"
```

新讲解片默认由动画与旁白共同推进，保留字幕，正文 Ω 默认关闭，可用 `--omega on` 启用。省略 `--mode` 时，交互回车和非交互调用都选讲解片。旧作品沿用原简报。参见[解释设计](writing/references/editing.md)、[动画推理](motion/references/visual-explanation.md)和[无讲解剧情动画](writing/references/story-animation.md)。

每部新制作或修改的影片固定交付 **视频 MP4 + 封面 JPG**。封面采用一个视觉主体、一句短钩子，随作品独立设计；已有成片可单独补图，无需重新渲染。

新作品的源文件和视频文件只留本地，Git 不再默认增加 MP4。首页 GIF 保持精选。新片定稿后使用[B 站和视频号自动分发](publish/SKILL.md)，同一 MP4 分别配文、配图和排期。`shuyu publish preview <项目>` 离线预览，`shuyu publish auto <项目>` 实际提交。

## 作品预览

下方动图为 8 秒无声片段；点击预览图打开或下载完整成片，均为 1920×1080、30 fps，含中文配音和字幕。

| 作品 | 动画预览 · 点击查看完整 MP4 |
| --- | --- |
| **数学中的光滑，到底是什么意思？**<br>从导数到光滑结构，以四维球问题收尾<br>6 分 57 秒 · [封面：你好光滑](public/covers/smooth-structure-long-cover.jpg) | [![导数作为线性规则的动画预览](public/previews/smooth-structure-long.gif)](public/videos/smooth-structure-long.mp4?raw=true) |
| **画里的人，怎么走出来了？**<br>《遭遇》：图底关系、镶嵌与三维相遇<br>3 分 05 秒 | [![《遭遇》：人物绕环相遇的动画预览](public/previews/escher-encounter-explainer.gif)](public/videos/escher-encounter-explainer.mp4?raw=true) |
| **莫比乌斯带**<br>反向接缝、剪切与相扣<br>2 分 48 秒 | [![莫比乌斯带剪切与相扣的动画预览](public/previews/mobius-explainer.gif)](public/videos/mobius-explainer.mp4?raw=true) |
| **台阶的一半**<br>一般项、省略号与翻转拼合<br>1 分钟 | [![一般项阶梯翻转拼合的动画预览](public/previews/staircase-sum.gif)](public/videos/staircase-sum.mp4?raw=true) |
| **什么是相等**<br>从数值相等到结构相同<br>2 分 55 秒 | [![图的连接关系与结构相同的动画预览](public/previews/equality-explainer.gif)](public/videos/equality-explainer.mp4?raw=true) |
| **人的表面，为什么能变成球面？**<br>理想外表面、同胚与亏格<br>2 分 35 秒 | [![人体理想外表面连续变形的动画预览](public/previews/human-to-sphere-explainer.gif)](public/videos/human-to-sphere-explainer.mp4?raw=true) |
| **手指相扣，能挣脱吗？**<br>橡胶人体模型与连续解环<br>2 分 34 秒 | [![橡胶人体收缩并保留连接关系的动画预览](public/previews/topology-unlock-explainer.gif)](public/videos/topology-unlock-explainer.mp4?raw=true) |

公开副本及更新说明见 [public/](public/README.md)。

## 目录

| 目录 | 作用 | 入口 |
| --- | --- | --- |
| [style/](style/README.md) | 数语风格与可扩展的视觉风格注册表，含黑白线稿和各引擎主题适配 | [风格页](style/preview.html) · [风格注册表](style/registry.json) |
| [brand/](brand/README.md) | Ω 品牌片头：3 秒常用版、7 秒文字动画版 | [双版本预览](brand/preview.html) |
| [character/](character/README.md) | 数学人物素材库、Ω、火柴人、墨影：可复用角色、数学元素与动作驱动 | [角色目录](character/README.md) |
| [writing/](writing/SKILL.md) | 科普口播构思、改稿、文风反馈与配音输入导出 | [文件与命令](writing/references/files.md) · [候选改稿案例](examples/writing/EDITING.md) |
| [cover/](cover/SKILL.md) | 简洁封面设计、本地排版、手机图与视频/图片成对交付 | [配置与命令](cover/references/files.md) |
| [publish/](publish/SKILL.md) | B 站和视频号定时分发、预览和投稿记录 | [分发设置与故障恢复](publish/references/social-auto-upload.md) |
| `studies/`（本地） | 学习视频的拆解、原片、字幕与抽帧；本地素材不进入 Git | [参考片段与质量标杆规则](docs/REFERENCE-REVIEW.md) · [登记表](docs/reference-registry.json) |
| [math/](math/README.md) | Astra 数学讲解片段：简报 → 数学依据 → 分镜 → Manim → 审核 | `.\shuyu.ps1 math doctor` |
| [sound/](sound/README.md) | 配音、Freesound 音效选材与下载、混音和响度测量 | [音效 skill](sound/SKILL.md) |
| [motion/](motion/SKILL.md) | 动作设计、镜头与转场运行时、路径与连续性检查 | [台阶镜头验证](examples/staircase/README.md) |
| [public/](public/README.md) | 公开成片与 README 动图预览 | [作品预览](#作品预览) |
| `films/`（本地） | 作品源码与定稿输入，每部可独立重建 | [公开作品预览](#作品预览) |

[制作选项：模式 / Omega / Manim / 字幕](docs/PRODUCTION-OPTIONS.md) · [积累方向](docs/REPOSITORY.md) · [索引](catalog.json) · [公共素材与分镜验证](docs/VALIDATION.md)

`films/`、`studies/` 和 `output/` 只保存在本地，不进入 Git；`public/` 保留此前公开的成片和精选动图，后续默认不新增视频文件。其余本地作品与研究资料链接在远程仓库中不可用。全新克隆可先运行已纳入 Git 的 `examples/staircase` 验证环境。

## 统一工作区

模块提供能力，作品与示例组织内容，生成物集中到根目录。约定见 [技术架构](docs/ARCHITECTURE.md) 和 [安装说明](docs/SETUP.md)。

```text
workspace.json         项目、引擎版本与输出约定
requirements*.txt      Python 依赖，统一安装到 .venv
package*.json          Node 依赖，统一安装到 node_modules
style/fonts.json       字体来源；.cache/fonts 保存可复用子集
examples/              可重建验证示例：staircase、homeomorphism
films/                 实际作品源码和定稿输入
public/                公开成片副本与 README 动图
motion/ math/ …         公共能力源码、技能与说明
output/<项目>/          构建包、视频、报告和数学片段任务
```

```powershell
.\shuyu.ps1 setup --math --dev
.\shuyu.ps1 list
.\shuyu.ps1 status staircase-test
.\shuyu.ps1 draft brand --range 0.5:2
.\shuyu.ps1 prepare staircase-test
.\shuyu.ps1 check staircase-test
.\shuyu.ps1 render staircase-test
.\shuyu.ps1 math prepare --project <作品> --prompt-file <主题文件>
.\shuyu.ps1 test --math
```

日常改片可用 `status` 核对现有稿件、配音时钟、混音和交付文件，用 `draft` 单独渲染一段。预览写入 `reports/drafts/`，更换正式视频或已有配套封面前自动保留上一版。详见[增量构建与版本保留](docs/SETUP.md#增量构建与版本保留)。

台阶对比视频保存在本地 `output/staircase-test/comparison/`。历史影片的旧输出位置只保留指向根目录的兼容链接。新命令统一写入 `output/`。研究资料和版本化证据仍按出处归档。

## 参考与致谢

- [sound/](sound/README.md) 与 [motion/](motion/SKILL.md) 参考 [Vibe Motion（vibe-motion/skills）](https://github.com/vibe-motion/skills) 的音效与动作设计方法，并结合数语的制作流程修改、适配；动作模块的具体来源与改写范围见 [motion/SOURCE.md](motion/SOURCE.md)。
- [math/astra/](math/astra/) 基于 [Math-To-Manim（HarleyCoops/Math-To-Manim）](https://github.com/HarleyCoops/Math-To-Manim) 的 Astra 实现，适配数语的数学片段制作、渲染与审核流程；具体来源与改动见 [math/SOURCE.md](math/SOURCE.md)。
