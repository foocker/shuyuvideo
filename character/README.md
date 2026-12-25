# 数语角色基础库

需要多个人物共享动作时，先用数学人物素材库。素材索引在 `character/registry.json`，触发规则在 `character/AGENTS.md`。角色配置和绘制在 `character/math-actor/`，公共动作在 `motion/runtime/actor-motion.js`。其他独立角色保留自己的表演与导出接口。

| 角色 | 内容 | 预览与接入 |
| --- | --- | --- |
| 数学人物素材库 | 参数化人像与数学元素、姿势、片段、步态、指尖跟踪和按主题选择 | [素材索引](registry.json) · [工坊与接入](../examples/math-actors/README.md) · [造型](math-actor/math-model.js) · [动作](../motion/runtime/actor-motion.js) |
| Ω | 品牌符号角色，15 个讲解动作，表情与手势可组合 | [动作预览](omega/study.html) · [接入说明](omega/README.md) |
| 橙色火柴人 | 11 个动作，含跳跃和前后空翻，可编辑关节与透明素材 | [动作预览](stickman/study.html) · [接入说明](stickman/README.md) |
| 墨影 | 《置换之梦》角色，30 个动作，含论文、持枪、倒下与机关互动 | [动作预览](ink/study.html) · [接入说明](ink/README.md) |
| 测绘员 | 原创侧身造型，转眼、眨眼、指向、抬腿、握尺，身体与尺随地面位置同比缩放 | [接入与回看](../examples/disk-walk/README.md) · [源码](surveyor/surveyor.js) |
| 绘图员 | 原创黑白线稿，视线、眨眼、挑眉、指尖与作图联动。手势、腿部和衣纹可独立换装 | [可拖动试镜](../style/line-art-preview.html) · [接入](../style/line-art.md) · [代码](line-actor/illustrator.js) |
| 绘图员 · Sprite | 全身试镜，走近、注视、伸指、转腕、撤回。Kontra.js 父子层级，固定骨长与贴图换帧 | [试镜与接入](../examples/sprite-actor/README.md) · [动作](line-actor/pen-actor.js) · [造型](line-actor/pen-skin.js) |
| 黑白数学人物角色库 | 十二个黑白线稿角色，九位历史数学家和三个数学概念拟人角色 | [角色档案](line-art-mathematicians/characters.json) · [接入说明](line-art-mathematicians/README.md) |

```text
character/
  omega/      Ω 角色
  stickman/   橙色火柴人
  ink/        墨影
  surveyor/   测绘员
  line-actor/ 黑白线条风动作与绘图员
  math-actor/ 参数化人物、服装、数学纹样与骨架装配
  line-art-mathematicians/ 黑白线稿数学人物角色与头像
  registry.json 角色素材索引与触发规则
```

## 角色触发与直接复用

每部新片从用户要求和项目文件提取姓名、数学主题和动作。历史人物命中时复用 `line-art-mathematicians/characters.json` 的 profile，三个概念拟人只在明确点名时选择。未命中历史人物时，先匹配数学元素，再从六个 `math-actor` 通用原型中选择。每片把实际使用角色、设计和驱动记入作品 `assets/characters.json`，数据形状见 `characters.schema.json`。

作品记录格式可参考 [characters.example.json](characters.example.json)。示例中的人物名只用于作品内的角色标注，外观仍是按拓扑主题定制的参数化原型。

```powershell
python character/library.py --topic "拓扑中的同胚与曲面" --person "黎曼" --motion present
python character/library.py --person "高斯" --motion tracked
```

镜头代码中统一使用 `ShuyuMathActor.create`。讲解动作调用 `actor.play`，走位传入 `walk`，全身动作调用 `actor.dance`，参考视频动作调用 `actor.landmarks`，脚部接管调用 `ShuyuMathFeet.fit`。动作驱动与角色造型分开，换人物时只替换 `design` 或登记的角色配置。

在工作区根目录使用统一命令：

```powershell
.\shuyu.ps1 preview character
.\shuyu.ps1 preview character-stickman
.\shuyu.ps1 preview character-ink
.\shuyu.ps1 preview disk-walk
```

Ω 沿用项目 ID `character`、已验证的 HyperFrames 版本与 `output/character/`，其源码位置为 `character/omega/`。火柴人和墨影分别输出到 `output/character-stickman/`、`output/character-ink/`。历史成片与素材版本保留在原输出目录。

影片的公共准备脚本从 `omega/` 拷贝 Ω 运行时及 `stage.js`，成片内仍通过 `assets/lib/omega.js`、`assets/lib/omega-shape.js` 和 `assets/lib/stage.js` 引用。动作编排约定见 [motion](../motion/SKILL.md)。
