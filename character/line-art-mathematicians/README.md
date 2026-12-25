# 黑白线稿数学人物库

本目录集中管理 `output/ink-ball` 成片使用的十二个角色。九个角色对应历史数学家，另有“曲面”“对称”“椭圆”三个数学概念拟人角色。名单、触发别名、数学元素、造型参数和头像索引以 `characters.json` 为准。

`cast.js` 提供 `ShuyuInkMathCharacter.create(ctx, profile, options)`，可用素材库解析结果直接创建角色。`portraits.js` 提供七个本地参考头像的手绘版本与部分眼镜层，其他头像由 `cast.js` 绘制。工厂还会生成左右手部图集，并接入 `ShuyuMathFeet` 的小腿与支撑脚 rig。共享造型、线稿和骨架运行时包括 `ShuyuMathModel`、`ShuyuMathSkin`、`ShuyuMathActor`、`ShuyuSpriteRig`、`ShuyuLineArt` 和 `ShuyuMathFeet`，按 `character/registry.json` 返回的运行时文件顺序加载。

```powershell
python character/library.py --person '高斯' --motion present
python character/library.py --person '高斯' --motion tracked
```

```js
const actor = ShuyuInkMathCharacter.create(ctx, resolvedCharacter);
actor.play(cues);
```

驱动按镜头动作选择。讲解动作使用 `actor.play`，舞步使用 `actor.dance`，参考轨迹使用 `actor.landmarks`。需要支撑脚贴地时使用 `ShuyuMathFeet.fit`。角色目录只保存通用造型与头像，`output/ink-ball/project/tracks.js` 中的片中特定动作轨迹继续由原片维护。

三位概念拟人角色保留原片名称，只有在用户或分镜明确选择时才触发，不会因“曲面”“对称”或“椭圆”出现在课题里就自动代替数学家。

## 复用范围

角色配置与运行时代码可在本地作品中复用。部分头像参考用户提供的视频或工作区图片，来源记录见 `SOURCES.md`。这些参考的公开分发许可尚未核对，发布前需检查对应来源。
