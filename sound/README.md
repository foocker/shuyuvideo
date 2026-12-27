# 声音

配音、音效、混音三步，每步一个脚本，都以作品目录为参数。口播稿的写法见 [docs/NARRATION.md](../docs/NARRATION.md)。

无讲解模式默认零人声、零台词、无配音字幕，音乐使用无人声版本，音效不含对白、哼声等人声。按 [镜头时钟与声音](../writing/references/story-animation.md#镜头时钟与声音) 锁定动作窗口，直接写入 `voice-timings.json` 的 `lines: []` 和包含片尾的 `duration`，无需调用 `voice.py` 或 TTS。音效跟随真实动作事件，使用同一套混音与检查；只有用户明确要求的画外音剧情变体才实测配音。

通过 [writing](../writing/SKILL.md) 管理的作品，改稿后先执行 `shuyu writing export <作品目录>`。准备、配音和混音会拒绝正文与配音输入不同步的已登记作品；导出通过仍需生成新配音并更新锚点。旧作品可按 [文稿迁入说明](../writing/references/files.md) 使用独立稿名。

音效选材的技能入口见 [SKILL.md](SKILL.md)：从 Freesound 搜索与下载音效，再接入下述作品流程。

```powershell
# 在 tools/shuyuvideo 执行，先按 docs/SETUP.md 安装依赖
.\shuyu.ps1 doctor --audio-only
.\shuyu.ps1 prepare <项目>
.\shuyu.ps1 exec sound/voice.py output/<项目>/project  # 生成配音和 voice-timings.json
# 按作品 README 重算画面、字幕与音效锚点，再执行下两步
.\shuyu.ps1 exec sound/sfx.py output/<项目>/project    # 复制清单用到的音效
.\shuyu.ps1 exec sound/mix.py output/<项目>/project    # 混音并验收；失败返回非零退出码
```

## 只读配乐查询

外部脚本和 Agent 在数语仓库根目录调用同一个 CLI，标准输出为 JSON。命令只读本机配乐库，不联网、不写作品、不混音。

```powershell
.\shuyu.ps1 music
.\shuyu.ps1 music --topic "数学史串讲"
.\shuyu.ps1 music --topic "数学史串讲" --id "my-track"
```

在其他平台使用 `python scripts/shuyu.py music` 和相同参数。无条件时列出可用的本地配乐。`--topic` 按主题精确匹配默认设置，忽略空白和大小写，同时对曲名、曲风和用途做包含搜索。`--id` 精确限制返回的版本。仅按 ID 查询不会获得任何主题的默认资格。

`tracks` 提供本机绝对路径、曲目元数据和逐曲的 `requiresConfirmation`。只在 `ok` 为真且 `defaultId` 指向的条目明确返回 `requiresConfirmation: false` 时沿用默认。其余曲目逐首由用户确认。查询无结果、未配置、文件不匹配或默认冲突时，`defaultId` 为 `null`，原因见 `reason`。格式错误或读取失败时命令返回非零退出码。查询不验证公开使用权利。

### 建立自己的本地库

把可用音频放进 `sound/library/music/`，在 `sound/library/index.json` 的 `music` 数组追加记录。每首保留唯一 ID、相对库根目录的文件路径、曲名、作者、来源、适用场景、许可和文件 SHA-256。旧库无需迁移。下面的占位符须替换为自己的数据。

```json
{
  "music": [
    {"id": "my-track", "title": "曲名", "path": "music/my-track.flac", "author": "作者",
     "source": "素材来源", "use": "适用场景", "license": "许可记录", "sha256": "文件摘要"}
  ]
}
```

新库默认所有曲目需要人工确认。只有用户明确指定某个版本为某类主题的默认配乐时，才在本机 `sound/library/music-defaults.json` 登记。文件摘要用小写十六进制，必须与索引及实际文件一致。每个主题只对应一条规则。单次选用和使用反馈不会新增默认。

```json
{"defaults": [{"id": "my-track", "sha256": "用户确认版本的文件摘要", "topics": ["示例主题"]}]}
```

只把接口、规则和通用示例纳入版本管理。`sound/library/` 和 `films/` 保持 Git 忽略，每台电脑独立管理素材与默认设置。

## 讲解员角色与 API 配音

默认讲解员是 Qwen 许南川。`--role default` 与 `--role qwen-xunan` 共用配音缓存。需要沿用稿件中的 Edge 音色时使用 `--role edge`。配置统一放在工作区根 `tools/shuyuvideo/.env`；首次使用可从 [.env.example](../.env.example) 复制。`.env` 已加入 Git 忽略和公共构建包排除规则，密钥不写入稿件、缓存或时钟。

| `SHUYU_VOICE_ROLE` | 讲解员 |
| --- | --- |
| `default` | Qwen 许南川，等同于 `qwen-xunan` |
| `edge` | 使用当前稿件中的 Edge 音色 |
| `qwen-xunan` | Qwen-Audio-3.1-TTS-Plus 许南川，磁性讲述，适合数学讲解 |
| `qwen-lingxin` | Qwen-Audio-3.1-TTS-Plus 龙安灵心，温柔陪伴 |
| `qwen-huan` | Qwen-Audio-3.1-TTS-Plus 龙安欢，活泼 |
| `qwen-fengyue` | Qwen-Audio-3.1-TTS-Plus 龙安风悦，播报 |
| `doubao-magnetic` | 豆包磁性解说男声 2.0，优先试听；官方列为抖音／剪映同款 |
| `doubao-young` | 豆包阳光青年 2.0 |
| `doubao-gaoleng` | 豆包高冷沉稳 2.0 |
| `doubao-xiaoming` | 豆包解说小明 2.0 |
| `doubao-yichen` | 豆包儒雅逸辰 2.0 |
| `doubao-shenyeboke` | 豆包深夜播客 2.0 |
| `doubao-yunzhou` | 豆包云舟 2.0 |
| `minimax-gentle` | MiniMax 温润青年 |
| `minimax-elite` | MiniMax 精英青年 |
| `doubao-custom` | `.env` 的 `DOUBAO_VOICE_ID`，可填已创建的克隆音色（默认 ICL 2.0 资源） |
| `minimax-custom` | `.env` 的 `MINIMAX_VOICE_ID`，可填已创建的克隆音色 |
| `qwen-custom` | `.env` 的 `QWEN_VOICE_ID`，可填已创建的同模型复刻／设计音色 |

上表对应 `sound/voice_roles.py` 里唯一的 `ROLES` 表：一行一个角色（角色名 → 显示名 + provider 与音色 ID）。增加讲解员只需在表里加一行，角色名沿用 `qwen-<名字>`、`doubao-<名字>` 的写法；配音、试听、`revoice` 都读取同一张表，`--list-roles` 直接打印它。

豆包填写 `DOUBAO_API_KEY`，系统音色保留 `DOUBAO_RESOURCE_ID=seed-tts-2.0`（所有 `doubao-*` 系统音色都是豆包语音合成 2.0 官方音色，`DOUBAO_TTS_URL` 默认官方 SSE 地址）；旧控制台也可填写 `DOUBAO_APP_ID` 与 `DOUBAO_ACCESS_TOKEN`。MiniMax 填写 `MINIMAX_API_KEY`，默认模型 `speech-2.8-hd`。Qwen 填写 `DASHSCOPE_API_KEY` 与 `QWEN_WORKSPACE_ID`（百炼业务空间 ID，接口地址由 `QWEN_REGION` 默认 `cn-beijing` 拼出，也可用 `QWEN_TTS_URL` 显式覆盖），默认模型 `qwen-audio-3.1-tts-plus`。中国站与全球站账号使用各自的地址，模板中已注明。角色默认取 `.env` 的 `SHUYU_VOICE_ROLE`，命令行 `--role` 可临时覆盖；系统环境变量优先于 `.env`。

例如选择豆包磁性解说，在 `.env` 中填写：

```dotenv
SHUYU_VOICE_ROLE=doubao-magnetic
DOUBAO_API_KEY=在本地填入密钥
```

先用短句比较断句、数字和数学术语，再生成全片。在 `tools/shuyuvideo` 执行：

```powershell
.\shuyu.ps1 exec sound/voice.py --list-roles
# 不联网：检查配置及缓存，显示是否已配凭证，不显示凭证内容
.\shuyu.ps1 exec sound/voice.py films/quintic-explainer --dry-run
# 生成五处问题句的试听；只保存试听文件，不替换影片时钟
.\shuyu.ps1 exec sound/voice.py films/quintic-explainer h02b q04 r02 m02 f05 --role doubao-magnetic --sample
.\shuyu.ps1 exec sound/voice.py films/quintic-explainer h02b q04 r02 m02 f05 --role minimax-gentle --sample
.\shuyu.ps1 exec sound/voice.py films/quintic-explainer h02b q04 r02 m02 f05 --role qwen-xunan --sample
# 确定角色后生成整片配音，使用 .env 的角色
.\shuyu.ps1 exec sound/voice.py films/quintic-explainer
# 恢复当前默认讲解员
.\shuyu.ps1 exec sound/voice.py films/quintic-explainer --role default
```

试听命令打印每句音频路径。API 音频保存在 `assets/voice/roles/<角色>/<指纹>/`，不同角色、模型及改稿各自缓存；`edge` 继续复用原 MP3。改 `.env` 只决定下一次配音，已经生成的 `voice-timings.json` 冻结实际角色，后续混音／渲染不受 `.env` 切换影响。只换一部分句子时，其余句子也必须已有同一角色和配置的缓存，否则先用 `--sample` 试听，或生成整片。

整片配音完成后，必须按作品 README 重建 Manim、画面、字幕、音效锚点及混音，再渲染。换音色不只是替换音频文件，因为句长和停顿会变化。每句 `rate`、`speechText`、`pronunciations` 继续生效；API 语速支持 `-50%` 至 `+100%`，`+10%` 对应 MiniMax 的 `1.1` 和豆包的 `10`（Qwen 的 `rate` 为 `0.5`–`2.0`，同样按 `1 + 百分比` 换算）。

### 不重做动画的口播版本（revoice）

已有通过交付检查的成片时，可用 `revoice` 快速生成另一个口播角色的整片版本用于对比，不必重定时画面：

```powershell
.\shuyu.ps1 revoice gauss-bonnet-excess --role qwen-xunan
```

它要求原交付和带输入摘要的混音报告有效，随后把所选 API 角色的每句配音生成到 `assets/voice/roles/<角色>/<指纹>/` 缓存，按现有逐句时间槽自动调整每句语速（整数百分比，`-50%` 至 `+100%`，打印原速／调整后语速与时长，可用 `--max-adjust` 限制每句最多合成次数），再用同一套音效、底乐和混音验收生成新混音，只替换音轨并复制原视频流。输出在 `renders/versions/voice-<角色>-<时间>/`，含视频和 `voice-version.json`（逐句语速、时长、混音与测量结果）。原交付、源码时钟和默认配音缓存都不改动。画面、字幕和动画沿用已验收版本的时间；新角色句内的逐词节奏仍可能与原声不同，因此该版本用于听感对比，正式换讲解员仍按上面的完整流程重定时并重渲染。`--role` 省略时使用 `.env` 的 `SHUYU_VOICE_ROLE`，`edge` 不支持换声对比。

Qwen 与豆包 TTS 2.0 角色支持行级或全局 `instruction`：用一句自然语言描述语气、角色或语速，例如 `"instruction": "用平稳清晰的讲解语气，像面对面讲数学，重点处稍作停顿。"`。限制 100 字符（每个汉字按 2 字符计），必须单行。Qwen 通过 `input.instruction` 发送；豆包通过 `req_params.additions` 这个 JSON 字符串发送 `{"context_texts": [instruction]}`（文档说明仅第一个元素生效，接口不另计费）。MiniMax 等不支持的角色遇到该字段会直接报错，避免情绪指令被悄悄忽略。`instruction` 计入缓存指纹，改一句的指令只重做该句。`[serious]`、`[laughing]` 这类文本内标签暂不支持，因为返回的字级时间无法与正文逐字对齐；情绪控制先用 `instruction`。豆包语音指令适用于 2.0 音色；是否需要配合 `seed-tts-2.0-expressive` 表现力增强模型，官方文档未写明，按实际试听结果为准。

豆包读取 SSE 的原生词时间，MiniMax 请求 `subtitle_type=word` 并立即下载字幕，Qwen 通过 SSE 的 `word_timestamp_enabled` 返回 `output.sentence.words` 字级时间（毫秒换算为秒，按句累积返回，取每句最后一次完整列表）；不会把句时间均摊为词时间。缺少词时间、文本不匹配或流未正常结束时不发布该句，不自动切回默认音色，也不自动重试付费请求。通过验证的片段可在下次运行复用。WAV 使用提供商原始 PCM，混音时统一到影片采样率。

自定义角色只负责调用已有音色。先在提供商平台创建自己的克隆音色，再填 ID；`doubao-custom` 默认使用 `seed-icl-2.0` 资源（若 `.env` 里显式写了 `DOUBAO_RESOURCE_ID` 则以后者为准，克隆需为 `seed-icl-2.0`／`seed-icl-2.0-concurr`），并可按需要填 `DOUBAO_MODEL`（如 `seed-tts-2.0-expressive`）。本工具不会自动上传录音或申请克隆。

接口依据：[豆包 HTTP SSE](https://www.volcengine.com/docs/6561/1598757)、[豆包音色](https://www.volcengine.com/docs/6561/1257544)、[MiniMax 合成](https://platform.minimax.cn/docs/api-reference/speech-t2a-http)、[MiniMax 音色](https://platform.minimax.cn/docs/faq/system-voice-id)、[Qwen-Audio-TTS HTTP API](https://help.aliyun.com/zh/model-studio/qwen-audio-tts-http-api)、[Qwen 音色列表](https://help.aliyun.com/zh/model-studio/qwen-audio-tts-voice-list)、[Qwen-Audio-3.1-TTS-Plus 模型页](https://help.aliyun.com/zh/model-studio/qwen-audio-3-1-tts-plus)。适配已做模拟响应与流程测试；填入有效凭证前，尚未验证真实账号权限或音色听感。

## 上下文试听

当前 Codex 聊天接口不支持音频输入。配音、音乐、音效和成片原声均留在本机检查。禁止调用 `audio()` 或把 `input_audio`、音频链接、附件或 Base64 数据发给聊天模型。Studio 的播放、剪辑和混音照常使用本地音频。

在 Studio 分镜台逐句点「本地检测」，或用 ffprobe 检查时长、FFmpeg 测量响度和真峰值。需要核对内容时，可用已安装的本地语音识别工具转写。只将文字、时间点及测量值交给助手。词间隔来自配音时钟，不能直接当作静音时长。多音字、重音和听感要在本地回听后再记录，未听审时写“仅测量，未试听”。

`shuyu listen` 从当前词时间和配音片段生成本地无配乐试听。给出需要复听的行 ID，默认带前后各一行，保留配音文件内和文件之间的原始留白。页面同时标出距上一句末词的间隔。加 `--before` 可打开带配音和词时间的旧工程做前后对照。

```powershell
.\shuyu.ps1 listen quintic-explainer h02b q04 r02 m02 f05 --context 1
```

入口在 `output/<项目>/reports/voice-review/index.html`。Edge 的新试听文件以指纹保存，后续正式配音在配置相同时直接采用对应试听文件。每次复听记录具体术语、断句或重音是否采用。 [参考片段复盘](../docs/REFERENCE-REVIEW.md)

## 词间连读

Studio 的[连读工具](../studio/README.md#修正词间停顿)可以离线试听并另存视频。它处理独立人声，背景音乐与音效不参与剪切。先核对选中的是哪一次出现，再用原音对比，避免误删字首辅音或有意的断句。

正式工程如已采用单句修订，在原录音旁的 `phrasing/` 保存同名 WAV 和 JSON。原始录音及其元数据保留。重新运行 `voice.py` 时仅在原稿、合成设置、原录音哈希、修订文件和总时长一致时复用该版本。源录音改变后改用新录音。采用后还要重新核对词时间、画面锚点、字幕及混音，并保留先前的完整成片。

## 时间从哪里来

零人声剧情动画的时间来自锁定的镜头表。混音兼容文件例如 `{"duration": 30, "lines": []}`；文件名保留为 `voice-timings.json`，不代表必须有语音。`narration.json` 可省略，也可用 `{"lines": [], "bedGain": 0.14}` 调整音乐增益。混音输出的 `narration.wav` 为全长静音轨，`final-mix.wav` 只含音乐与非人声音效。变更镜头时长后同步总长、音效事件和混音；不生成空白 TTS 来撑时长。

以下流程仅用于启用配音的作品：

`voice.py` 逐句合成，记录每个词的开始和结束时间，再按 `gap`/`pause` 把句子排到全片时间线上，写进 `voice-timings.json`。画面上的关键动作按词的时间来排。例如"倒过来"这个词在 9.4 秒开始，翻转动画就从 9.4 秒开始。

改一句口播只会重新生成这一句，其他句子使用缓存。但后面句子的开始时间会整体移动，所以改稿后要重新核对画面时间。

多音字纠音可在登记稿件的全局配音配置或行标记写入 `pronunciations`，例如 `{"五重":"五崇"}`。这是仅送入TTS的等长同音字提示，字幕保留“五重”；取回的词时间会映射到原字。发音提示纳入缓存指纹，修改后须重新配音、更新时钟并混音。按完整词设置，不能把“重要”里的“重”也改为chóng；见[术语读音](../docs/NARRATION.md#多音字与术语读音)。

`lines[].rate` 可覆盖全局 `rate`，如 `"+8%"`，未设置时保持全局速度；它是引擎默认速度的百分比，不是再乘一次全局增速。配音缓存和混音检查都使用每句最终生效的语速，`voice-timings.json` 也记录它。已登记作品先改稿件的行标记并导出，不直接改派生 JSON。

行级`speechText`用于只调整配音标点，例如在“有限次”和“加”之间加逗号。实词必须与正文完全相同，发音替换另用`pronunciations`。字幕继续使用正文；实际词时间会映射回原字，改动后该句缓存失效。标点提示不保证听感正确，仍需逐句复核。

每片按 [信息密度、语速与留白](../docs/NARRATION.md#信息密度语速与留白) 选少量加速段。检查的是实际静音：音频末尾可能已有停顿，随后还会追加 `pause`（或 `gap`），片尾还会追加 `tail`；不要把几层停顿无意叠加。先缩短多余间隔，再决定是否加快配音，更新全部同步资源后重新混音。

使用 `anchors.json` 的作品在配音后运行 `sound/anchors.py`，再复制音效、混音。环境安装与统一命令见 [安装说明](../docs/SETUP.md)。

## 避免旧配音覆盖新稿

每次混音在内存中缓存最近使用的 32 个音效的解码样本与峰值位置。各次触发单独应用增益、淡出和时间偏移。下次混音会重新读取素材。

`shuyu check/snapshot/preview/render` 都会先从源码同步构建包。若源码仍存旧 `assets/voice` 或 `assets/audio`，同名新文件就会被覆盖。按以下顺序定稿：

1. 修改源码中的 `narration.json`，运行 `prepare`，在构建包中生成配音。
2. 作品构建脚本读取新 `voice-timings.json` 编排画面、字幕和音效；若源码已有配音缓存，将当前 `assets/voice/` 与时钟一并回存。先回存再 `prepare`。
3. 生成音效与混音。源码若保留音频，只有报告为 `passed` 时才一起保存三个 WAV 和 `mix-report.json`；项目自有 `--freeze-audio` 之类命令按其 README 执行，不是公共参数。
4. 串行完成检查、抽帧与渲染。不要以文件存在或旧报告通过代替本次验收。

混音前会核对文稿、时钟和 `voice.py` 缓存指纹；成功后记录输入与主音轨的摘要。带新摘要的项目在渲染前和成片检查时会拒绝过期输入、失败报告或被替换的音轨；旧报告仍核对状态、时长与配音缓存，重新混音后获得完整摘要。该检查不识别音频的实际语义，仍需试听。

## 音效

`sound-cues.json` 中每条音效都对应一个画面事件：

```json
[
  {"id": "flip",  "time": 9.40,  "sfx": "whoosh-short", "gainDb": -24, "on": "第二道台阶翻转"},
  {"id": "lock",  "time": 11.20, "sfx": "click-soft",   "gainDb": -22, "on": "两道台阶拼合"}
]
```

- `time` 填画面事件发生的时间。`mix.py` 会把音效最响的位置对齐到这一时刻之后一帧，因为声音比画面早到会显得不对。
- 为对齐峰值而落在片头之前的采样会被裁掉，后面的声音仍保持原定时间；超出片尾的部分同样裁掉。
- 音效要少而准，每个都要有画面上的原因。可用的对应关系：转场或物体快速移动用 `whoosh-short`，物体落定或拼合用 `click-soft`，数字或公式出现用 `pop`。
- 同一种音效重复出现时，相邻两次换不同的文件，或把增益差开 2–3 dB。
- `time` 对应物体真正落定或接触的时刻，不直接拿台词起点代替。优先保留复制、翻转、拼合、结果落定等有意义的声音，避免每个文字显现都配提示声。
- 不用合成的提示音，避免叮咚声。

`sfx.py` 优先读取 `sound/library/` 及 `sound/library/sfx/<类别>/` 下的本地音效，再查找本机配置与 HyperFrames media-use 音效库。键盘音效放在 `sound/library/sfx/keyboard/`，`sound-cues.json` 的 `sfx` 填 MP3 文件名去掉扩展名。音效文件复制进作品目录，素材库和作品留在本机。自行下载的音效按各自许可证使用。

### 搜索和下载新音效

在 `tools/shuyuvideo` 运行；下载脚本仅依赖 Python 3 标准库：

```powershell
python sound/scripts/sfx.py freesound "soft whoosh" --license cc0 --urls
# 把下列 ID 替换为搜索结果中的 fs:ID，可一次下载多个
python sound/scripts/sfx.py get sound/library/sfx/paper fs:<id1> fs:<id2>
```

`sound/scripts/sfx.py` 负责搜索与下载，`sound/sfx.py` 负责按作品清单复制音效。下载的是 MP3 预览，文件名类似 `fs_12345_soft-whoosh.mp3`；把不含扩展名的文件名填入 `sound-cues.json` 的 `sfx` 字段，再运行原有复制和混音命令。

搜索结果保存在用户主目录的 `.cache/sfx-sources/index.json`，下载前需先搜索。默认许可筛选为 `any`；需要商用时使用 `cc0` 或 `by`，并在作品中保留来源、许可证及必要署名。完整参数与排查方法见 [Freesound 使用说明](references/freesound.md)。

## 响度

`mix.py` 先在临时目录生成三条轨道：`narration.wav`、`sound-effects.wav`、`final-mix.wav`，再用 FFmpeg loudnorm 测量最终 PCM 文件。目标 -16 LUFS，验收范围 **-17 至 -15 LUFS（含边界）**，真峰值不高于 **-1.5 dBTP**。

通过后才替换正式音轨，退出码为 0，`mix-report.json` 中的 `status` 为 `passed`、`outputsPublished` 为 `true`。静音、无效测量或响度未达标时退出码为 1，报告记录失败原因，不用本次结果覆盖旧音轨。旧文件仍可能存在，交付前必须确认本次报告通过。测量通过不代表已经完成人耳试听。

当前母带处理通过统一增益保持各轨平衡。如果瞬时峰值限制了整体增益，导致响度仍低于 -17 LUFS，程序会拒绝输出；应降低过强的瞬态音效或调整轨道平衡后重试。

背景音乐可选：放在 `assets/audio/bed.wav`，音量由可选的 `narration.json` 的 `bedGain` 控制，缺文件或未设置时默认 0.14。
