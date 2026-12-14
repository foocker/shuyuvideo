# OpenMotion 精选素材与动作参考

本次查看 `tools/openmotion` 的 `e71c2b6c21e99085bcd6e338b6f3af7a5b37a18c`。以下源码路径相对该仓库。本机用浏览器打开数语的 `studies/openmotion-picks/index.html` 可逐帧对照七个选段，页面与取样图只在本地保留。两项布光素材已经在数语现有 Three.js 中做过静态对照。以下候选均不加入默认构建。

## 先看两种曲面表现

在 `library/components/showcase/glass-shard-title/assets/` 中挑出两份文件。素材来源按文件分别记录。需要用到时再复制到作品，按[素材清单](../../docs/VALIDATION.md#素材清单)登记。作品渲染时不读取相邻仓库。

| 文件和来源 | 何时用 | 使用限制 |
| --- | --- | --- |
| `ferndale_studio_01_1k.hdr`，1,632,708 字节，[Poly Haven](https://polyhaven.com/a/ferndale_studio_01)，Dimitrios Savva 摄影、Jarod Guest 处理，[CC0](https://polyhaven.com/license) | 多处前后交叉的绳结、连续弯曲的曲面。把贴图给场景环境，保留暖白背景 | 高光过亮会吞掉表面标记。环境光提供反射和照明，接触阴影需另做 |
| `matcap-1.svg`，467 字节，OpenMotion 自制的 256 × 256 渐变，Apache-2.0 | 试机位、看轮廓、快速区分曲面朝向。用 sRGB 纹理配合 `MeshMatcapMaterial` | 明暗随视角变化，无法表示真实的光源位置。分发时保留 `library/components/showcase/` 的 LICENSE 和 NOTICE.md，改动另记 |

同一正交机位和 `TorusKnotGeometry(1, .31, 384, 56, 2, 3)` 的结果见本机 `studies/openmotion-picks/lighting.png`。统一底色 `#49ab9c`，左、中使用标准材质，粗糙度 0.46、金属度 0.12。左图沿用纸带示例的半球光和方向光，中图只用 HDR 环境光，强度从 1.2 降至 0.48 后亮部保留更多细节。右图换用 MatCap，注意内侧深色部分。测试只涉及这一组模型和视角。

HDR 文件与 [Poly Haven 下载记录](https://api.polyhaven.com/files/ferndale_studio_01) 的字节数和 MD5 `ddd6a0f7818a8be46298dd9b9fa38d0b` 相符。本机文件 SHA-256 如下。

```text
e76abcf0e02675ec3ec49a608e94742f1e9cb47069f99a31cc95233d29ca2745  ferndale_studio_01_1k.hdr
bd2bb75d2ce52b7e14b37d817f8a50f52bdfeaa36bcb74b41916d0c9e4b1ed53  matcap-1.svg
```

## 按解释问题找镜头

| 目的 | 选段，单位为秒 | 可借用的动作和需要修正的地方 |
| --- | --- | --- |
| 从复杂关系中找目标 | Motion Studies，18.42–23.01 | 六点连成密网后推近，用原有的三条边显示三角形。讲证明时可让三条边随理由逐条点亮，保留其他边供核对 |
| 从边界讲到面积 | Motion Studies，13.98–17.99 | 从顶点开始勾边，排线从右向左展开。原例中线高有随机感，讲积分时按函数取值计算 |
| 相邻两镜保持视线 | Motion Studies，4.35–9.75 | 点群缩回中心，再由原位置展开格点。过渡中有重叠，不能当作严格的圆堆积演示 |
| 追踪路径和朝向 | NYC Paris Flight，0.90–4.86 | 沿切线转向，最后圈出终点。原例多条描线和主体各用不同缓动，数学轨迹应共用一份路程进度 |
| 旋转中读编号 | Reference Reveal，1.50–4.80 | 外环转动时让标签反向补偿相同角度，中心对象留下来衔接下一步。表示方向的箭头不要反转 |
| 比较总量与比率 | NYT Graph，1.55–9.50 | 先建立柱高，再沿相同横轴叠加比率。解释分母和刻度，处理好按路径长度描线与按月份移动的时间差 |
| 分类讨论 | Decision Tree，0.45–4.30 | 问题引出分支，再展开下一层。优先跟随一条路径推理，返回原节点再换条件 |

取样来自 HTML 源码，使用 Chrome 和本机 GSAP 3.14.2。部分示例缺少本地 GSAP，取样时在浏览器内补入；两个模板展开子合成后按本地时间定位。每段保留八张静帧，未完整听审。取样不证明模板的数学命题或完整工程兼容性。

- Motion Studies 和 Reference Reveal 对应 `examples/motion-studies/index.html`、`examples/reference-reveal/index.html`。本机部分示例 MP4 仅是 Git LFS 指针。
- NYC Paris Flight 对应 `library/components/showcase/nyc-paris-flight/index.html`。NYT Graph 和 Decision Tree 位于 `template-library/nyt-graph/` 和 `template-library/decision-tree/`。这些 Hyperframes 示例的代码来源见各自上级的 NOTICE.md。借鉴动作时沿用数语的[作图与时间轴](visual-explanation.md)和[镜头动作脚本](action-script.md)，不随片引入示例品牌、地图、音乐或原视频。
- `templates/game-kits/characters/` 另有 Kay Lousberg 的两份 KayKit GLB，附带 `LICENSE-KayKit.txt`（CC0）。可供将来测试行走、跳跃和骨骼动画，尚未试播。当前讲解模式不需要角色。
- 此快照的 `library/components/registry/catalog.json` 有 448 条元数据，`blocks/` 内有 6 份改编源码。`library/templates/catalog/` 中 287 个预览目录里有 9 个带 `source/index.html`。目录数不代表可离线交付的成片数。选材时先核实本地实际文件、依赖和逐项授权。
