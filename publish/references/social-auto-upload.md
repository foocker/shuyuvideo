# 一部成片，分发到 B 站和视频号

从 `tools/shuyuvideo` 运行，上传端在相邻的 `tools/social-auto-upload`。数语读取并核验 `output/<作品>/delivery.json`，一个视频路径供两个任务共用。两个平台分别收到定时投稿，无需电脑留到晚上，投稿过程中需保持联网和桌面会话。

## 常用命令

```powershell
.\shuyu.ps1 publish backend
.\shuyu.ps1 publish accounts
.\shuyu.ps1 publish collections
.\shuyu.ps1 publish preview <项目>
.\shuyu.ps1 publish auto <项目> --dry-run
.\shuyu.ps1 publish history <项目>
```

`preview` 只生成本地页面。`auto --dry-run` 还会用上传端的实际 Python 环境构造两份任务，跳过网络操作和写入发布记录。

实际投稿用 ` .\shuyu.ps1 publish auto <项目> `。指定单站用 `--platform bilibili` 或 `--platform tencent`，指定日期用 `--date YYYY-MM-DD`。预览与正式执行会分别计算可用日期。默认在北京时间同一天错峰投稿，B 站 19:30，视频号 20:00，任一站剩余时间不足或该账号时段已有本工具的投稿就整组顺延。B 站采用 biliup 的 4 小时提前量，视频号使用项目的 2 小时提前量，每站再预留 1 小时传输时间。指定日期无法满足时会报错。平台最终限制以投稿页为准。浏览器系统时区须为北京时间。

## 设置

全局时间、初始标签和分区在 [后端设置](../backends/social-auto-upload.json)。本机账号别名保存在 Git 忽略的 `publish/accounts.local.json`，格式如 `{"bilibili":"bili_alias","tencent":"wx_alias"}`。这里填实际登录别名，不能写登录凭证。新机需同时部署两个项目及本次修改，包括上传端的 `sau_commands/distribute.py`，用其 Python 3.12 虚拟环境安装依赖、Patchright Chromium 和 Chrome。账号文件沿用 `sau <平台> login --account <别名>`，视频号可加 `--headed`。B 站需交互终端和支持 JSON 回执的 biliup，本机验证版本 1.5.0。

B 站的目标账号取自本机 `publish/profiles.local.json`，例如 `{"bilibili":{"homepage":"https://space.bilibili.com/123456"}}`。填写目标账号的真实 UID。重新扫码不改变目标。分发工具使用 biliup 在线核验身份，通过 Web 投稿并保存 UID、昵称和稿件编号。缺少目标或登录不匹配时阻止投稿。旧记录不能用当前登录身份补填。

每部新片在 `films/<项目>/publish/distribution.json` 写入需要覆盖的字段。示例仅说明格式。

```json
{
  "ai": false,
  "bilibili": {
    "tid": 201,
    "title": "花纹无穷，为什么对称只有17种？",
    "description": "从一朵花铺满整面墙，看看周期格子怎样限制旋转。",
    "tags": ["数学", "几何", "群论", "墙纸群"]
  },
  "tencent": {
    "title": "一块花砖能转多少度？",
    "short_title": "花砖里的对称规则",
    "collection": "数学科普",
    "description": "沿两个方向重复的花纹，为什么只有 17 类对称规则？",
    "tags": ["数学科普", "对称"]
  }
}
```

- 两站都能设置 `time`（例如 `"20:00"`）、`title`、`description`、`tags`、`covers`。封面路径相对本片源目录，禁止越界。B 站为 `{"cover":"assets/cover/bili.jpg"}`，16∶9。视频号为 `{"landscape":"assets/cover/wx-wide.jpg","portrait":"assets/cover/wx-tall.jpg"}`，4∶3 和 3∶4。省略时用现有底图与文字重排，已烘焙的整图保留完整内容。
- B 站默认自制，分区 201 取自上传端科学科普常量，必要时覆盖 `tid`。本流程不发布转载。视频号短标题采用 7 到 15 字。标签为 1 到 10 个不重复的名称，不带井号和逗号。
- 视频号省略 `collection` 时默认归入「数学科普」。指定已有合集的完整名称可覆盖默认值，设为 `null` 表示不加入合集。此设置仅适用于新投稿。修改发布稿不会改变既有预约。
- `shuyu publish collections` 或 Studio「刷新合集」通过相邻上传环境的 `sau_commands.distribute collections` 只读获取当前视频号的合集。名称和账号别名缓存在 `output/distribution/tencent-collections.json`。离线预览不联网。正式投稿在视频上传完成后选中唯一同名合集，发表前再核对，找不到或重名时停止提交。
- 命令行和 Studio 均默认关闭 `ai`。省略或设为 `false` 时保留原简介，不追加声明，也不预选视频号 AI 标注。每部影片可单独启用 `"ai": true`，此时 B 站在简介末尾补充声明，视频号选择「含AI生成内容」。如平台要求专属声明，按实际内容使用相应入口。修改默认值不会改变已提交稿件或覆盖单片显式设置。
- 平台文案以本片的 `publish/distribution.json` 为准。缺失字段由封面标题和旁白开头补齐。无旁白动画建议单独编写各站简介。

## 记录与恢复

预览在 `output/<项目>/publish/distribution/preview/index.html`，正式执行保留每次的独立目录。全局记录 `output/distribution/history.json` 按视频 SHA256、平台及账号别名防重，同一账号不要频繁更换别名。保留并备份此文件。停用平台的历史条目保留在原文件中，不参与排期、重试或状态核对。工具无法识别此前手动上传的记录。

| 状态 | 含义和处理 |
| --- | --- |
| submitted | 收到 biliup 上传成功响应或平台成功页面，未保证审核及最终可见性 |
| skipped | 同一文件已向此平台和别名提交 |
| blocked | 提交前受阻，修复账号、资料或页面适配后重新执行 auto |
| sending / uncertain | 可能已送达。先到创作中心按时间及标题查证，禁止盲目重试 |

核实后用 `shuyu publish resolve <项目> --attempt <记录ID> --outcome submitted --note "核对依据"`。仅查明未提交时才用 `not_submitted`，再运行 auto。浏览器页面变化可能导致记录不确定。平台只接受部分任务后，重试会为尚未提交的平台重新计算时间，已提交的排期不变。
