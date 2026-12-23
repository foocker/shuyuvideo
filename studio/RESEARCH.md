# 数语 Studio 第二阶段设计记录

2026 年 12 月 22 日。本轮重点是让创作者在正式制作前就能查证一句话的依据、判断画面能否解释这一步、逐项决定是否接受修改。操作步骤见 [Studio 使用说明](README.md)。

## 阅读了哪些代码

对照五个项目的固定提交。源码样本在本机 `.cache/studio-research/source/`，通过各提交的 Git 文件对象逐份核对，未将外部项目代码并入客户端。下表中的许可证指所查提交的仓库根许可证。未安装试用另外四个客户端，交互对照以源码、类型和测试为依据。

| 项目及许可 | 数据和交互 | 对数语的取舍 |
| --- | --- | --- |
| [OpenFilm · MIT](https://github.com/openfilm/openfilm/blob/130fb86c01f44073d1cc4164e0d25df9cbb93776/plugins/film/src/lib/film-references.ts) | `FilmRef` 区分时间、区域、片段、字幕和图层。当前时刻、选择范围与引用集合分别传给编辑器。 | 分开记录原稿时间、成片偏移和当前分镜顺序。原文由章节、行范围与锚点定位，修改以稳定镜头 ID 为准。 |
| [OpenMontage · AGPL-3.0](https://github.com/OpenMontageInc/OpenMontage/blob/4daa0566053be270ee6109dee0b0c940bcce7301/backlot/state.py) | 从检查点、历史、活动调用与实际产物推导阶段和场景状态。`lib/pipeline_loader.py` 还区分人工审核与工具要求。 | 以试制回执、文件状态和设置指纹决定可采用性。中断后按新回执重算未完成镜头，保留逐镜决定。不引入其服务端。 |
| [Toonflow · MIT](https://github.com/HBAI-Ltd/Toonflow-app/blob/51faf98863adbcdfce8058bd8cf01cc772f4f53f/packages/nodeShared/src/useNodeReferences.ts) | 节点引用按来源、输出端口与顺序组织。`apps/server/src/utils/media/tasks.ts` 把任务执行和可恢复状态分开。 | 数学短片以稿件段落作为稳定引用，可跨镜关联。总览用导演稿或讲解步骤聚合，不强制把线性讲解改成无限画布。 |
| [HyperFrames · Apache-2.0](https://github.com/heygen-com/hyperframes/blob/29ba3cc4a3921cc6ede702d7eacaf81a1a64eaaa/packages/sdk/src/history.ts) | SDK 支持显式目标、批处理、历史和持久化适配器。Studio 的 `useTimelineSelectionPreviewSync` 单独维护画面与时间轴选择。 | 按用户决定合并为一次可撤销变更。分镜可先于 HTML 存在，保留现有离线时钟和版本注册表。 |
| [OpenChatCut · AGPL-3.0](https://github.com/0xsline/OpenChatCut/blob/bc6aaaf4f94914d997b1c20452a11bba00301091/src/agent/tools/edit-item-batch.ts) | 操作先应用到草稿，全部成功后才提交。`src/agent/external-proposal-apply.ts` 检查会话和修订，`reducerHistory.ts` 管理编辑历史。 | 手工与助手共用字段白名单、差异预览和本地验证。旧提案无法覆盖刚手改的镜头。没有开放任意脚本或投稿操作。 |

## 复用边界

用 [探针](probe-hyperframes.mjs) 通过 npm 临时缓存运行官方 0.10.60 SDK 的内存编辑接口。一次修改文字及时间，撤销和重做都准确恢复对应版本。对本机历史作品 plane-symmetry 的根合成只读试验中，序列化结果包含 18 个稳定标识，和原文件逐字节不同。此次不批量改写工程，不升级历史渲染器。将来若加入 HTML 直接编辑，应先写入独立工作副本，比较帧、时间与音轨再采用。

```powershell
npm exec --yes --ignore-scripts --package=@hyperframes/sdk@0.10.60 -- node studio/probe-hyperframes.mjs films/plane-symmetry/index.html
```

## 界面检查与修订

最影响剪辑判断的是制作中途无法看清整条推理和语音节奏。新增的总览将出处、稿件、试听与可执行镜头放在一起，不改动原来的逐镜工作区。

| 优先级 | 现象与影响 | 原因与落地修改 |
| --- | --- | --- |
| P0 | 成片未渲染时只能逐句试听，难以判断论证是否跳步 | 单句播放器不含句间间隔。在 `Rehearsal.tsx` 和 `spoken.py` 按原时钟组装口播，可定位、选段循环和按原稿复听。 |
| P0 | 一次性接受旧建议可能覆盖刚完成的手调 | 在 `edits.ts` 绑定本地快照，比较原字段及版本。在 `ChangeReview.tsx` 勾选变更，提醒是否需要重审样片。 |
| P1 | 多镜列表缩略图相似，不易找到半球配对这一步 | 在 `Overview.tsx` 按论证分组，搜索段落和式号，展开核对点与原文。无资料索引时保留导演稿或顺序分组。 |
| P2 | 两侧栏同时打开时长标题会挤压控件 | 在 `overview.css` 按工作区宽度调整，收起次要缩略图及重复的时长，保留键盘可用的选择、搜索、进度和操作。 |

沿用桌面端微软雅黑与 Segoe UI。主标题 17 px、段落标题 14 px、正文 13 px、计时 12 px，数字等宽。主色 #176650，正文 #202825，辅助文字 #586c65，警示用 #864917 与文字共同表达。分组圆角 12 px，控件 6–8 px，内容边距 14–28 px。在 665 和 810 px 的内容区断点切换布局。降低查找成本的三个细节是全选只影响可见行、差异点回听和队列只重试缺少回执的镜头。

## 验收路径

执行 `npm run studio:check` 和 `npm run studio:smoke`。后者使用独立隐藏 Electron 配置。准备了高斯–博内案例时，额外验证 1010 × 680、1500 × 930 两种窗口，覆盖原稿连听、选段、KaTeX 数学依据、批量修改和撤销、逐词试听、检测结果填入助手及返回原文。界面验证不提交模型请求。项目回归用 `python scripts/shuyu.py test` 与 `python scripts/shuyu.py layout`。

本地第三个证明案例已将 17 条实测录音关联至 7 个论证步骤。另在临时输出目录试制两镜，在两镜之间重新打开工作区，恢复余下一镜后合成 485 帧、24 fps 的带声审片。临时采用决定不会改动真实项目。验收摘要在本机 `output/verification/studio-stage2/acceptance.json`。
