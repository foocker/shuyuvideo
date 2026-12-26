---
name: motion
description: 设计数语教学动画的对象动作、镜头运动与场景转场，使用统一运行时并检查路径、衔接和时间定位。用于聚焦局部、场景切换，以及改善僵硬、突跳和接触点漂移。
---

# 数语动作、镜头与转场

从当前作品的理解障碍出发：观众需要看清哪个对象、哪个变化和哪个结果。保留数语配色和现有数学模型。先读 `BRIEF.md` 的模式：讲解片有旁白时沿用口播时钟，关闭旁白时用镜头时钟。`story-animation` 按 [无讲解剧情动画](../writing/references/story-animation.md) 先设计行动因果和粗动画，再协调真实配音时间。无配音的动作与声音事件不强行绑定某个词。

## 选择能力

数学讲解出现静态分栏、只做元素淡入或变形后对象难以辨认时，先按[让运动解释数学关系](references/visual-explanation.md)设计一个可追踪的动作，试作并检查观众能否从动作看出结论。

| 需求 | 入口 |
| --- | --- |
| 背身板书、失重悬浮、转眼交接、地图与重力矩 | [人物动作与路线试镜](../examples/lecture-motion/README.md) · `runtime/lecture-motion.js` 与 `character/line-actor/board-actor.js`、`lecturer.js` |
| 按旁白逐笔作图，跟随笔尖，标记直角与等长关系，退淡辅助线 | [分层作图](references/visual-explanation.md#按旁白分层作图)，源码 `runtime/construction.js` |
| 对象动作的准备、运动、接触、停稳与读取时间 | [动作规范](references/principles.md) |
| 新人物、数学纹样、不同体型复用同一段表演、按身体位置贴腰或贴头 | [数学人物工坊与动作片段](../examples/math-actors/README.md) · `runtime/actor-motion.js` |
| 黑白线条风，分层贴图、关节旋转、眼睑与手型换帧、固定骨长、屈臂时的肘腕轨迹和指尖跟踪 | [Kontra.js 试镜与接入](../examples/sprite-actor/README.md) · [风格](../style/line-art.md) |
| 公式逐项揭示、分组归并、物体与曲线联动，以及引擎选择 | [动画与公式一起讲解](references/formula-explanation.md)（制作指引，非新增运行时） |
| 推近、拉远、平移、局部聚焦再回到全景 | [镜头 API](references/camera.md)，源码 `runtime/camera.js` |
| 硬切、交叉淡化、对象延续、推入切换 | [转场 API](references/transitions.md)，源码 `runtime/transitions.js` |
| 沿曲线行走、连续转向、按路程同步脚步 | [连续行走路径](references/travel.md)，源码 `runtime/travel.js` |
| 地面上落脚的位置和人物大小取决于数学模型，角色要持尺、指向和行走 | [圆盘里的等长步](../examples/disk-walk/README.md)，`runtime/footsteps.js` 与 [测绘员](../character/surveyor/surveyor.js) |
| 选择 2D、Manim、Three.js 或 Blender，安排白模、相机、材质和参考片 | [图形与三维制作](references/graphics-pipeline.md) |
| 路径、对象衔接和倒序取样检查 | [动作检查](references/checks.md)，实现位于 `checks/` |

`shuyu.ps1 prepare <项目>`将运行时打包到作品的`assets/lib/`：`camera.js`提供`ShuyuCamera`，`transitions.js`提供`ShuyuTransitions`和`ShuyuMotionChecks`，`travel.js`提供`ShuyuTravel`，`construction.js`提供`ShuyuConstruction`。作品使用包内资源，源码只在本模块维护。

## 设计动作

讲解片按[写作与动画的交接](../writing/references/files.md#写作与动画的交接)读取 `DIRECTION.md`。把关键关系落实到动作中，按观察需要拆镜或连续演示。若镜头缺少推理依据，和 writing 一起补齐。

用 `shuyu learn <项目> --focus "人物缩小，尺和步长怎样变"` 查同类试拍的时间与证据。先检查局部尺度与镜头缩放是否混在一起，再看地面接触、手掌握点和小尺寸可读性。若用过所列做法，按[复盘流程](../docs/REFERENCE-REVIEW.md)记录实际表现，包括失败和待验证的结果。

需要在实现前减少镜头歧义时，按 [镜头动作脚本](references/action-script.md) 简要记下表达意图、可见变化、时序和验收证据，只为实际风险展开细节。随后阅读 [动作规范](references/principles.md)。先明确主动作、接触点和必须保持的数学关系，再决定准备、运动、接触、停稳及读取时间。只选能解决当前问题的动画原则，不固定阶段比例，不强制每个对象弹跳或变形。

- Ω、装饰和相机可以适度夸张；表示长度、面积、角度、连接关系的对象应保持所讲关系。
- 画面由绝对时间和显式输入决定；随机拖动、倒序取帧应得到相同状态。
- 修改口播后先更新语音锚点。镜头取景与场景衔接使用本模块 API；Ω 姿态和动作继续由 [角色模块](../character/omega/README.md) 负责。

## 按问题选择检查

所有命令在 `tools/shuyuvideo` 执行，使用仓库 `.venv`。

能力源码留在本目录；示例统一位于根目录 `examples/`，生成物统一位于 `output/<项目>/`。使用 `shuyu.ps1 prepare/check/render <项目>` 进入同一工作区，不在 skill 目录建立独立输出或安装环境。

| 问题 | 工具与边界 |
| --- | --- |
| SVG 曲线有折角、冗余节点或像素阶梯 | `motion/checks/svg_audit.py` 分析局部路径，给出切线和细碎线段证据；设计中的角点不自动视为错误 |
| 倒拖后姿态变化、缓动似乎未生效、最终图形不一致 | `motion/checks/probe_motion.py` 对独立 HTML 的暂停 GSAP 时间轴采样、倒序重访和截图，支持数值断言与最终图比较 |
| 硬切前后同一对象的位置或大小突跳 | `ShuyuMotionChecks.continuity(a, b)` 比较屏幕位置和大小 |

参数和输入契约见 [检查工具](references/checks.md)。真实台阶镜头的验证入口见 [examples/staircase/README.md](../examples/staircase/README.md)。

素材来源、文件哈希、许可记录及主画面分镜覆盖属于公共 [制作验证](../docs/VALIDATION.md)，通过 `shuyu.ps1 validate assets/timeline` 调用，不在 motion 内维护第二套实现。

完整 HyperFrames 作品继续使用作品固定版本的 `check`、`snapshot` 和现有混音验收。独立 HTML 探针不挂载子合成，不代替 HyperFrames 的媒体同步和整片验证；检测到子合成时会明确失败。

## 交付依据

区分自动检查、目视检查和数学论证。像素变化或路径切线告警只是定位线索，不能据此认定动画不美观或数学错误。最终图比较要求相同尺寸与渲染环境，不缩放参考图掩盖误差。

来源及许可范围见 [SOURCE.md](SOURCE.md)。克拉尼和布帘仅保留候选说明，未导入素材或引擎；需要专题时再按其来源许可接入。
