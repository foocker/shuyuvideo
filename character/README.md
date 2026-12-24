# 数语角色基础库

需要多个人物共享动作时，先用数学人物库。角色配置和绘制在 `character/math-actor/`，公共动作在 `motion/runtime/actor-motion.js`。其他独立角色保留自己的表演与导出接口。

| 角色 | 内容 | 预览与接入 |
| --- | --- | --- |
| 数学人物库 | 六个参数化人像与几何造型、五种数学纹样、十个姿势、四个片段、步态和指尖跟踪 | [工坊与接入](../examples/math-actors/README.md) · [造型](math-actor/math-model.js) · [动作](../motion/runtime/actor-motion.js) |
| Ω | 品牌符号角色，15 个讲解动作，表情与手势可组合 | [动作预览](omega/study.html) · [接入说明](omega/README.md) |
| 橙色火柴人 | 11 个动作，含跳跃和前后空翻，可编辑关节与透明素材 | [动作预览](stickman/study.html) · [接入说明](stickman/README.md) |
| 墨影 | 《置换之梦》角色，30 个动作，含论文、持枪、倒下与机关互动 | [动作预览](ink/study.html) · [接入说明](ink/README.md) |
| 测绘员 | 原创侧身造型，转眼、眨眼、指向、抬腿、握尺，身体与尺随地面位置同比缩放 | [接入与回看](../examples/disk-walk/README.md) · [源码](surveyor/surveyor.js) |
| 绘图员 | 原创黑白线稿，视线、眨眼、挑眉、指尖与作图联动。手势、腿部和衣纹可独立换装 | [可拖动试镜](../style/line-art-preview.html) · [接入](../style/line-art.md) · [代码](line-actor/illustrator.js) |
| 绘图员 · Sprite | 全身试镜，走近、注视、伸指、转腕、撤回。Kontra.js 父子层级，固定骨长与贴图换帧 | [试镜与接入](../examples/sprite-actor/README.md) · [动作](line-actor/pen-actor.js) · [造型](line-actor/pen-skin.js) |

```text
character/
  omega/      Ω 角色
  stickman/   橙色火柴人
  ink/        墨影
  surveyor/   测绘员
  line-actor/ 黑白线条风动作与绘图员
  math-actor/ 参数化人物、服装、数学纹样与骨架装配
```

在工作区根目录使用统一命令：

```powershell
.\shuyu.ps1 preview character
.\shuyu.ps1 preview character-stickman
.\shuyu.ps1 preview character-ink
.\shuyu.ps1 preview disk-walk
```

Ω 沿用项目 ID `character`、已验证的 HyperFrames 版本与 `output/character/`，其源码位置为 `character/omega/`。火柴人和墨影分别输出到 `output/character-stickman/`、`output/character-ink/`。历史成片与素材版本保留在原输出目录。

影片的公共准备脚本从 `omega/` 拷贝 Ω 运行时及 `stage.js`，成片内仍通过 `assets/lib/omega.js`、`assets/lib/omega-shape.js` 和 `assets/lib/stage.js` 引用。动作编排约定见 [motion](../motion/SKILL.md)。
