# 技术架构：数语视频的制作与构建

本页说明项目配置、制作分支、镜头工具和作品产物如何衔接。全局执行顺序见 [工作区约定](../AGENTS.md)，模式和参数选择见 [制作选项](PRODUCTION-OPTIONS.md)，具体操作由各模块文档维护。

## 质量改进闭环

external reference videos、writing、motion 和 Rubric 共同构成仓库的内容学习循环。

1. 根据当前作品的问题选择外部片段，保留来源、时间范围和观察依据。
2. 结合自动测量和人工解读分析画面、叙事、解释、节奏与声音，分开记录观察、推断和建议。
3. 按[质量评估 Rubric](QUALITY-RUBRIC.md)对适用维度评分，明确证据范围与模型、题材和观众条件。
4. 把可迁移方法分别反馈到 writing、motion 或对应的制作模块，并在新作品中做有范围的试拍。
5. 用同一 Rubric 和[制作验证](VALIDATION.md)复查新片结果，记录有效、含混或失败之处。
6. 有充分证据的通用方法进入模块规范、示例或测试。新片试拍结果用于修正方法，不会改变外部参考片段的质量审批。

## 1. 配置来源与工作区边界

### 配置来源

- `workspace.json` 管理项目级默认值、项目登记、输出根目录、运行环境和 HyperFrames 版本。
- `style/registry.json`、`character/registry.json` 等模块注册表管理各自领域可选的风格、角色和资源。模块配置不代替项目配置。
- `films/<作品>/BRIEF.md` 记录本片已确定的制作选择和范围。稿件、数学依据、角色清单与导演稿按本片需要分别保存。
- `docs/reference-registry.json` 记录参考片段的证据范围和审核状态。它用于判断参考资格，不是镜头或项目运行配置。

### 源码与产物

标准制作命令入口位于仓库根目录。项目源码按能力或作品归类，构建与渲染产物统一归属作品。

```text
能力模块 + films/<作品>/ + examples/<案例>/
                    │
           shuyu prepare <作品>
                    ▼
             output/<作品>/
              ├── project/       离线构建包
              ├── reports/       检查报告
              ├── renders/       预览与成片
              └── math/<任务>/   数学片段任务
```

- 通过根目录 `shuyu.ps1` 工作，跨平台入口为 `python scripts/shuyu.py`。
- `writing/`、`math/`、`motion/`、`style/`、`character/`、`sound/`、`cover/` 和 `publish/` 保存公共能力与对应文档。`examples/` 保存可复用的验证案例，`films/` 保存作品源码。
- 普通 Python 命令使用根 `.venv`，Node 依赖使用根 `node_modules`。Manim 环境及安装选择见 [安装说明](SETUP.md)。
- HyperFrames 版本按项目登记选择。新项目使用当前配置的默认版本，历史作品继续使用已验证版本，升级时单独验证。
- 字体来源由 `style/fonts.json` 管理，本机路径由忽略的 `workspace.local.json` 提供。构建包携带所需字体副本，许可记录保留在内部素材记录中。
- 历史输出实体位于 `output/<作品>/archive/`。原位置可能保留兼容链接，新功能使用根输出，不递归删除链接指向的归档内容。
- `shuyu layout` 检查模块是否出现独立产物目录或私有依赖目录。迁移和安装细节见 [安装说明](SETUP.md)。

## 2. 两种制作分支

进入分支前，先按 [制作选项](PRODUCTION-OPTIONS.md) 确认模式、Omega、Manim、旁白、字幕与风格，并记入作品简报。两种模式共用项目配置、素材准备、HyperFrames 合成和交付检查。有旁白的讲解片按真实口播时钟编排画面。无旁白讲解片和剧情动画按镜头时钟编排动作和声音。

### 讲解片

讲解片的写作入口可以扩展。不同入口共用同一份[写作与动画的交接约定](../writing/references/files.md#写作与动画的交接)。

```mermaid
flowchart TD
    A[简短方向扩写] --> W[writing]
    B[参考文档写作] --> W
    C[素材改编] --> W
    D[现稿修改] --> W
    W --> H[内容交接 · DIRECTION.md] --> M[motion] --> F[成片] --> R[Rubric]
    R -->|推理和叙事| W
    R -->|画面和动作| M
    R -->|其他问题| O[对应制作模块]
```

复盘时按[质量评估 Rubric](QUALITY-RUBRIC.md)回看关键段落。例如，旁白漏掉了结论成立的条件，交给 writing 补足。旁白已讲明条件，画面却看不出改变了什么，交给 motion 调整动作。

启用旁白时按以下顺序制作。

1. 定稿口播结构并核对数学依据。写稿时先确定观众需要看见的解释过程。
2. 按信息密度安排局部语速和停顿，必要时用粗动画或关键姿态检查核心解释。
3. 生成配音并核对术语和真实节奏，得到实际词时间。
4. 按词时间编排镜头、角色、字幕和音效。若改动语速或文稿，刷新时钟并同步受影响的画面。
5. 混音，检查数学、声音、画面和最终 MP4。

稿件导出见[文稿文件与命令](../writing/references/files.md#新稿与独立配音配置)，信息密度、语速与留白见[旁白规范](NARRATION.md#信息密度语速与留白)。

### 剧情动画

1. 从目标、阻碍、尝试和结果建立因果分镜，并明确数学规则如何影响行动。
2. 先做粗动画验证节奏，再锁定镜头时钟。
3. 按镜头时钟完成动作、非人声音效和无人声音乐。
4. 在 `voice-timings.json` 写入 `lines: []` 和包含片尾的 `duration`，再混音并检查成片。

默认关闭 Omega 讲解层，不生成配音、角色对白、哼声或配音字幕，也不使用 TTS。只有用户明确要求画外音时才启用剧情变体，并按真实配音时间协调动作窗口。详细创作规则见 [剧情动画](../writing/references/story-animation.md)。

### 风格与角色资产

- 风格由 `style/registry.json` 解析，独立于讲解或剧情模式。作品记录所选风格 ID，构建时由风格注册表准备对应资源。
- 角色由 `character/registry.json` 和角色模块规则解析。登记角色优先复用，未匹配时再按主题挑选通用原型。作品实际使用的角色配置写入 `assets/characters.json`。
- Omega 是可选的讲解角色层，是否启用由本片的 `omega` 选择决定。数学人物和通用角色使用角色素材库及其公共驱动。

## 3. 模块职责与镜头工具

### 模块职责

| 能力 | 职责 | 入口 |
| --- | --- | --- |
| 写作与口播 | 稿件编辑、配音内容和时钟准备 | [writing](../writing/SKILL.md)、[旁白规范](NARRATION.md) |
| 数学 | 数学依据、Manim 场景生成与辅助审核 | [Astra](../math/README.md) |
| 镜头与动作 | 动作设计、镜头运动、转场和连续性检查 | [motion](../motion/SKILL.md) |
| 风格与角色 | 视觉风格、数学人物和可复用角色 | [style](../style/README.md)、[character](../character/README.md) |
| 合成 | 场景、字幕、公式、角色层和音视频轨道 | HyperFrames |
| 声音 | 配音、音效、音乐与混音 | [sound](../sound/README.md) |
| 封面与发布 | 独立封面和正式分发 | [cover](../cover/SKILL.md)、[publish](../publish/SKILL.md) |

### 镜头引擎选择

按镜头主体逐镜选择。单个镜头的工具需求不改变整片的合成入口。

| 镜头内容 | 工具 | 适用理由 |
| --- | --- | --- |
| 2D 图形、计数、拼图、标注、文字和公式编排 | HyperFrames、SVG、GSAP、KaTeX | 与整片时间轴和其他图层直接同步，中文排版方便 |
| 连续代数推导、函数图像、坐标系和精确几何构造 | Manim | 数学对象、坐标和几何变换可直接生成 |
| 曲面、拓扑形变和立体物体 | Three.js，嵌入 HyperFrames 场景 | 可作为局部场景复用并统一合成 |
| 需要写实光照、材质或物理烘焙的局部镜头 | 按需使用 Blender，再导入 HyperFrames | 只在内容确实需要时增加独立镜头资产 |
| 几何数据、曲面采样和离线声音计算 | Python | 生成静态数据或音频资源 |

- HyperFrames 负责最终合成。其他引擎输出局部素材或短片段，再回到整片时间轴。
- `manim: auto` 时，能清楚表达的 2D 镜头优先考虑 HyperFrames，连续推导、函数图像和精确几何再考虑 Manim。`selected` 和 `off` 遵从本片选择，不被自动判断覆盖。
- Manim 素材按最终画布与帧率导出，使用与 HyperFrames 场景一致的暖白主题，见 [Manim 主题](../style/adapters/manim_theme.py) 和 [制作选项](PRODUCTION-OPTIONS.md)。
- 公式使用 TeX。HyperFrames 使用 KaTeX，Manim 使用 `MathTex`。渲染环境离线，GSAP、KaTeX 和字体随作品资产构建，不引用 CDN。
- 公式变形要先明确数学意义，再设计显现、移动或归并动作。做法见 [动画与公式一起讲解](../motion/references/formula-explanation.md)。

### 数学依据与 Astra

是否使用 Manim 与是否调用 Astra 分开决定。

| 情况 | 做法 |
| --- | --- |
| 本片使用 Manim 镜头 | 可直接编写 Manim，也可用 `shuyu math run` 生成场景。使用 Manim 不代表必须调用 Astra |
| 画面用 HyperFrames，数学含有新定义、证明步骤、计数或对应关系 | 在作品 `mathematics.md` 记录对象、命题、推导及画面对应。需要第二意见时可用 `shuyu math prepare` 生成数学依据 |
| 画面只做计数、标注或重现已核对结论 | 通常直接在作品中实现，不必单独生成数学依据 |

模型审核不能代替数学证明。交付前核对数学依据与画面是否一致，验收要求见 [数学画面与一般项](VALIDATION.md#数学画面与一般项)。

## 4. 作品数据与构建流

### 讲解片与明确要求配音的剧情变体

```text
稿件与配音设置
       │
       ▼
writing export → narration.json → sound/voice.py
                                      │
                                      ▼
                         逐句音频 + 实际词时间
                                      │
                                      ▼
                    镜头、动作与字幕按时钟编排
                                      │
       sound-cues.json + 配音 + 音乐 → sound/mix.py
                                      │
                                      ▼
                 HyperFrames 检查、抽帧与渲染 → MP4
```

### 零人声剧情动画

```text
因果分镜 → 粗动画 → 锁定镜头时钟
                         │
                         ├── index.html 与场景动画
                         ├── voice-timings.json（lines: []、duration）
                         └── sound-cues.json 与音乐
                                  │
                                  ▼
                         sound/mix.py → 检查与渲染
```

零人声模式可省略 `narration.json`。需要自定义音乐增益时，可在声音配置中记录 `lines: []` 和 `bedGain`。声音响度等具体处理约定见 [声音模块](../sound/README.md)。

### 作品源文件

以下为常见布局，具体作品可按模式和能力选择所需文件。文件格式与导出契约分别由对应模块文档维护。

```text
films/<作品>/
  BRIEF.md             本片选择、范围和镜头安排
  SCRIPT.md            人读稿件，或兼容旧作品的展示稿
  SCRIPT.writing.md    启用 writing 时的正文编辑源
  DIRECTION.md         解释任务，或剧情因果分镜与动作
  mathematics.md       需要记录数学依据时使用
  narration.json       有配音时保存口播与配音设置
  voice-timings.json   实际语音时间，或无配音时的镜头时钟
  sound-cues.json      与画面事件对应的声音提示
  index.html           根合成
  compositions/        场景文件
  assets/              vendor、字体、音频、片段及按需角色配置
  COVER.md / cover.json 封面设计和本地素材设置
  REVIEW.md            验收证据与保留的问题
  retro.json           使用参考经验并记录试作时按需创建
```

### 构建与交付

- `shuyu prepare <作品>` 从作品源码和公共模块准备 `output/<作品>/project/`，检查与渲染报告归入该作品的输出目录。
- 同一作品的 `prepare/check/snapshot/preview/render` 会同步构建包，必须串行执行。不同作品可并行。声音源码中的同名文件会覆盖构建包内旧音频，完成配音版本时按 [音频定稿约定](../sound/README.md#避免旧配音覆盖新稿) 管理。
- 视频和独立 JPG 封面共同构成正式交付。封面制作与文件契约见 [封面模块](../cover/SKILL.md)，交付核对见 [验证约定](VALIDATION.md#交付核对)。
- 正式发布属于交付后的独立阶段，由 [发布模块](../publish/SKILL.md) 读取已验收作品和发布配置处理。`render` 与 `deliver --check` 保持离线。
