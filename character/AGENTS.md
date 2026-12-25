# 数语角色素材库规则

先查 `registry.json`，再读命中的角色目录 README 和运行时源码。

## 可复用数学角色

- `line-art-mathematicians/characters.json` 管理 `output/ink-ball` 的十二个角色。九个对应历史数学家，另有“曲面”“对称”“椭圆”三个数学概念拟人角色。
- 历史人物按姓名或别名触发，复用登记的设计、头像和 `ShuyuInkMathCharacter.create`。概念拟人角色只在用户或分镜明确选择时触发。
- `math-actor` 另有六个通用参数化原型，供未命中实名角色时按数学主题使用。通用原型不代表历史人物肖像。
- 运行 `python character/library.py --topic '课题' --person '高斯' --motion present` 可查角色、设计、运行时与动作驱动。
- 每部作品将实际使用的 `characterId`、姓名、family、设计、数学元素、driver、来源和验证结果记入 `assets/characters.json`。

## 角色触发与动作

1. 从用户要求、`BRIEF.md`、`SCRIPT.md`、`mathematics.md`、`DIRECTION.md` 和分镜提取人名、数学主题与动作需求。
2. 用户点名历史人物时先查角色注册表。命中后直接复用其 profile。
3. 没有点名人物时先匹配数学元素，再使用六个参数化原型之一；仍无匹配时按题目定制造型并记录。
4. 讲解动作使用 `actor.play`，走位使用 `walk`，舞步使用 `actor.dance` / `ShuyuDance`，参考关节轨迹使用 `actor.landmarks` / `ShuyuLandmarks`。足部接管时使用 `ShuyuMathFeet.fit`。
5. 每个镜头记录 driver、动作窗口、接触点和支撑脚检查。片中特定轨迹留在片内，不进入公共角色目录。
6. 头像参考来源见 `line-art-mathematicians/SOURCES.md` 和原片 `SOURCES.md`。公开分发前核对来源许可。

镜头代码按解析结果加载 `runtime`，再将解析结果传给角色 factory。解析器只做确定性选择，不生成图像、音频或视频。
