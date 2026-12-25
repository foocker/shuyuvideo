# 制作模式与能力选择

开工先选择制作模式，再落实 Omega、Manim、配音与字幕，结果写进本片 `BRIEF.md`。这些选择决定内容与分镜，不是渲染时自动转换的特效。

| 模式 | 值 | 制作方式 |
| --- | --- | --- |
| 讲解模式 | `mode: explainer` | 用动画展示推理过程，旁白解释原因和条件。正文 Omega 默认关闭 |
| 无讲解模式 | `mode: story-animation` | 零人声、零台词、无配音字幕；靠角色动作、音乐与非人声音效推进故事 |

无讲解模式固定 `omega: off`，默认 `narration: off`、`captions: off`。不生成旁白、角色对白、哼声或其他人声；音乐也选无人声版本。它需要行动的因果关系，以及动作、音效和情绪节奏；内涵通过规则、选择和后果呈现。只有用户明确要求画外音时才设置 `narration: voiceover`，作为配音剧情变体记录，不能自动添加。仅选择讲解模式的 `omega: off` 不会变成剧情动画。创作与验收见 [无讲解剧情动画](../writing/references/story-animation.md)。

| 选项 | 值 | 实际行为 |
| --- | --- | --- |
| `style` | `shuyu` / `line-art` | 数语风格为默认。可选[黑白线稿](../style/line-art.md)。可用风格、别名与配色资产由[风格注册表](../style/registry.json)维护 |
| `omega` | `on` | 正文中加入 Ω 讲解角色，按口播安排位置、视线、手势与出退场 |
| `omega` | `off` | 正文不加入讲解角色；品牌片头另按既有设置处理 |
| `manim` | `auto` | 逐段判断适合的引擎，记录采用和不采用的理由 |
| `manim` | `selected` | 用 Manim 制作指定数学片段，再剪入整片 |
| `manim` | `off` | 用 HyperFrames、SVG 或 Three.js 等完成镜头 |
| `narration` | `off` / `voiceover` | 剧情动画默认 off；讲解默认 voiceover；剧情配音须有用户明确要求 |
| `captions` | `on` / `off` | 讲解配音默认 on，剧情动画默认 off；narration off 时必须 off。必要的对象短标签单独安排 |

新知识讲解默认使用 `explainer`、`omega: off`、`manim: auto`、`narration: voiceover`、`captions: on`。从具体问题出发，把旁白和关键动作一起规划。定稿后以真实口播时间落实镜头。已确认的选择无需再问，续作沿用原简报，用户后续要求优先。

## 开工入口

```powershell
# 新讲解片默认关闭讲解角色
.\shuyu.ps1 start geometry-explainer --mode explainer

# 独立选择黑白线稿
.\shuyu.ps1 start circle-angle --mode explainer --style line-art --title "直径所对的圆周角"

# 需要角色时显式开启
.\shuyu.ps1 start guided-explainer --mode explainer --omega on

# 对话中已选无讲解时，直接传入选择，不重复询问
.\shuyu.ps1 start geometry-adventure --mode story-animation --title "几何奇遇"

# 仅当用户明确要求画外配音和字幕时
.\shuyu.ps1 start narrated-adventure --mode story-animation --narration voiceover --captions on
```

`start` 创建本地 `films/<作品>/BRIEF.md`、`DIRECTION.md` 和用于项目发现的 `package.json`。有旁白的讲解片还会创建 `SCRIPT.md`。无讲解模式带故事与声音分镜模板。`--narration off|voiceover` 与 `--captions on|off` 覆盖模式默认；剧情显式选择 voiceover 后，字幕仍默认关闭。`narration: off` 与 `captions: on` 不兼容，不能因要求字幕而隐式生成配音。省略模式时，非交互调用和交互回车都选讲解片。`story-animation --omega on` 会报错。命令不覆盖已有目录，不生成配音或成片。

`BRIEF.md` 是逐片制作选择的记录源，续做或切换模式直接编辑该文件，并同步稿件、分镜与合成。完成 `index.html` 与场景后进入 `prepare/check/render`；这些命令不会仅凭 mode 字段自动改写镜头或移除旧讲解角色，成片仍须核对。

## 在简报中记录

将字段合入已有 frontmatter，正文写清实际段落与理由。例如：

```yaml
mode: explainer
omega: "off"
manim: selected
narration: voiceover
captions: "on"
```

```markdown
用数列的项落入误差带的过程解释极限。Manim 负责数列与误差带，旁白解释为什么某一项之后的所有项都必须留在带内。另用推导说明如何找到这样的起点。
```

`auto` 的判断必须在分镜完成前写成具体决定。若全部片段都不用 Manim，也应写明原因，不能把 `auto` 解释成默认跳过。选择变化时同步更新简报、分镜和作品构建脚本，避免下一次重建恢复旧选择。

## 按选择制作

讲解片流程为：定稿与数学核对 → 生成旁白并取得实际时间 → 按段落选择数学短片或三维母版 → 剪入 HyperFrames → 按选择编排 Omega → 字幕、音效与混音 → 成片检查。

无讲解流程为：故事目标与数学规则 → 因果分镜与粗动画 → 锁定镜头时钟 → 精修动画与镜头 → 非人声音效、无人声音乐与混音 → 故事可读性与成片检查。全片总长来自镜头时钟，无需 TTS；混音兼容文件 `voice-timings.json` 使用 `lines: []` 和包含片尾的 `duration`，详见 [镜头时钟与声音](../writing/references/story-animation.md#镜头时钟与声音)。只有显式画外音变体需要实测配音并协调窗口；开启的配音字幕使用真实词时间。

用户要求沿用某片时，继承该片实际确认的模式和选项，不统一改成 `selected`；新主题仍须落实到具体镜头。

Omega 开启时，通过 [角色库](../character/omega/README.md) 与 `ShuyuStage` 放在独立的 `compositions/guide.html` 角色层。按口播锚点编排动作，优先利用留白；重要数学动作可让角色暂退。不是全程固定站在角落或无目的循环挥手。片头 Ω 标志不算正文讲解员。

Manim 片段使用 [暖白主题](../style/adapters/manim_theme.py)，按最终画布和帧率导出，保存于作品 `assets/clips/`，再由 HyperFrames 的 `<video>` 剪入已确定的时间窗。由框架管理视频播放、裁切与同步，字幕、角色和混音仍在整片合成层处理。Manim 可以直接编写，也可以使用 [Astra](../math/README.md) 生成；是否调用模型与选择动画引擎是两件事。

## 交付核对

公开成片见 [作品预览](../README.md#作品预览)，本地源码入口见 [catalog.json](../catalog.json)，`films/` 不进入 Git。讲解版中的 `film.json`、`build.py`、`render_math.py` 可参考口播驱动的完整流程，参数和镜头安排须按新主题重写。《遭遇》示范 `auto` 选择两段 Manim；《台阶的一半》示范 `auto` 全部沿用 HyperFrames 精确拼图。

在 `REVIEW.md` 记录实际模式和选项的证据：Omega 开启时的正文出镜时间、抽帧和遮挡检查；Manim 选用时的源场景、导出文件、合成时间窗和成片抽帧。无讲解模式检查零人声、零台词、无配音字幕，记录主要行动的因果、关键动作与音效落点、转折及结尾的依据；完整视听另行记录。画外音变体记录用户明确要求，并额外静音检查故事可读性。保存了角色库不代表角色出镜，生成了 Manim 文件不代表剪进成片。验收应对照最终 MP4；能力受阻时说明原因及替代方案，不静默跳过用户选择。
