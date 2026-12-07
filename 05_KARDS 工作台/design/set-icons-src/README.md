# set-icons-src —— 扩展包角标原裁图（只读留档）

这里放的是 **base.apk / Kards-DIY 自带的 11 个角标原图**，逐字节复制，用作 `gen-set-icons.py`
的形状参考与复算依据。不要在这里改图。

## 来源

```
D:\桌面\破解实验室\Kards-DIY\desktop\app\assets\CardMake\playerCustomization\cornerIcon\*.png
（与 _extract\assets\public\assets\CardMake\playerCustomization\cornerIcon\ 逐字节一致）
```

## 为什么必须重做

这 11 个 PNG 是**从成型卡面上截下来的小方块**：

- 容器是 RGBA，但 alpha **全为 255**（没有一处半透明或全透明）；
- 纸底被烘进像素（角像素 ≈ `rgb(180,172,152)`，带纸纹），尺寸仅 42–56 × 39–55 px；
- 前端按素材像素算尺寸（`w = corner.width × setIconScale`），1.25× 放到卡面上就是 65×59 的**纸色方块**，
  157% 预览下更放大到约 102 px，方块和模糊一起放大。

全包（381 张图）里没有任何透明版角标可换，所以只能按「墨色压在纸底上」做线性解混重抠。

## 怎么重抠

`gen-set-icons.py` 逐像素反解 α：原图 ≈ 墨色×α + 纸色×(1−α)。纸色用鲁棒二次曲面拟合
（只用亮部迭代，避开墨迹/污渍），墨色取最暗 1% 的中位色，对 (纸色−墨色) 方向投影得到 α。
重建误差 1.5–2.8/255，所以形状（含战区的细星芒、世纪大战的经纬网格）与旧素材一致，
只是把纸底换成了真透明。α < 0.14 的纸纹归零。

## 规格

| 套装 | 原尺寸 | 图形 |
|---|---|---|
| 基础 | 52×47 | 五角星 |
| 军团 | 54×54 | 鹰徽 |
| 冬季战争 | 42×48 | 雪花 |
| 忠诚 | 42×41 | 铁十字 |
| 战区 | 56×55 | 星芒 |
| 战友 | 42×45 | 黑桃 |
| 秘密行动 | 48×39 | 斜杠圆 |
| 突破 | 54×55 | 齿轮+三角 |
| 血与铁 | 47×47 | 八角齿轮星 |
| 海战 | 47×46 | 锚 |
| 世纪大战 | 48×48 | 经纬球 |

## 复算

```
python design/gen-set-icons.py --scale 4     # A：4× 重制（现行素材；前端按基准宽归一化）
python design/gen-set-icons.py --scale 1     # A0 回滚用：原尺寸透明版（前端不用改，但会糊一点）
```

原图宽必须与 `gen-set-icons.py` 的 `SETS`、以及 `frontend/js/pages/diy-render.js` 的
`SET_ICON_BASE_W` 三处一致：脚本启动时会读前端那张表并对拍（不一致直接退出 1），
原图宽也逐张校验；本文件这张表是人工同步的说明，改了记得一起改。

## 换素材时的缓存约定

角标 PNG 走 `Cache-Control: public, max-age=86400`（`backend/server.py` 的 `_CACHE_IMMUTABLE`），
所以 `frontend/js/pages/diy.js` 给内置角标 URL 带了版本串（现为 `?v=4x`）。
**重新生成素材后必须同步改这个版本串**，否则已打开过的页面 24 小时内仍用旧图。
