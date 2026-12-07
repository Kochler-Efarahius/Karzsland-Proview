#!/usr/bin/env python3
r"""gen-set-icons.py —— 套装/扩展包角标透明化（A0：原尺寸 / A：4× 重制）

为什么需要这个脚本
------------------
base.apk（破解实验室 Kards-DIY）自带的 11 个「扩展包角标」是**从成型卡面上截下来的小方块**：
容器是 RGBA，但 alpha 全 255，纸底（≈ rgb(180,172,152)）和纸纹一起被烘进像素。
于是 DIY 编辑器把角标画到卡面右下角 (950,1360) 时，屏幕上出现一个 65×59 的纸色方块。

本脚本以 `design/set-icons-src/`（原裁图留档）为参考，把「墨色压在纸底上」的裁图解线性混合，
输出带真 alpha 的同名单色 PNG：

  * 纸底用**鲁棒二次曲面拟合**（只用偏亮的 70% 像素迭代，排除墨迹与污渍），
    比「局部最大值」稳——粗笔画内部不会被误当成背景；
  * 逐像素反解 α：原图 ≈ 墨色×α + 纸色×(1−α)，对 (纸色−墨色) 方向投影即可；
    比阈值抠图保真得多（重建误差 1.5–2.8/255），细芒（战区）、细网格（世纪大战）不会被吃掉或膨胀；
  * α 低于 floor 的纸纹归零，再做 0.35px 羽化；
  * A0 = 原尺寸（52×47 等），视觉尺寸与旧素材**完全一致**（前端按素材像素算尺寸，不改代码）；
  * A = 4×（208×188 等）+ 轻度收边，配合 `diy-render.js` 的基准宽归一化，尺寸不变但不再糊。

自检（任一不过 → 退出码 1）：脚本 SETS ↔ 原裁图宽 ↔ 前端 `SET_ICON_BASE_W` 三方对拍、
α 必须真透明且不是满铺矩形、重建误差 ≤ 4/255。

用法
----
  python design/gen-set-icons.py --scale 4            # A：4× 重制（现行素材）
  python design/gen-set-icons.py --scale 1            # A0 回滚用：原尺寸透明版（前端无需改代码）
  python design/gen-set-icons.py --scale 4 --preview %TEMP%\seticon   # 只出预览，不写素材
  python design/gen-set-icons.py --scale 4 --sheet  %TEMP%\seticon    # 额外出对照图

依赖：Pillow + numpy。工作台**运行时**只要 Pillow（本脚本在设计目录，不参与服务启动）。
"""

from __future__ import annotations

import argparse
import os
import re
import sys

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
SOFTWARE = os.path.dirname(HERE)
SRC_DIR = os.path.join(HERE, "set-icons-src")
OUT_DIR = os.path.join(SOFTWARE, "assets", "diy", "CardMake", "playerCustomization", "cornerIcon")

# 套装名 → 原裁图像素宽（前端 diy-render.js 的 SET_ICON_BASE_W 必须与此一致）
SETS = {
    "基础": 52,
    "军团": 54,
    "冬季战争": 42,
    "忠诚": 42,
    "战区": 56,
    "战友": 42,
    "秘密行动": 48,
    "突破": 54,
    "血与铁": 47,
    "海战": 47,
    "世纪大战": 48,
}

INK_FALLBACK = (126, 126, 114)  # 兜底墨色（原裁图最暗 1% 的中位色实测 123–126）


# ---------------------------------------------------------------- 图像工具
def _u8(a):
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def _blur(a, sigma):
    return np.asarray(_u8(a).filter(ImageFilter.GaussianBlur(sigma)), dtype=np.float64)


def fit_background(lum):
    """鲁棒二次曲面拟合纸底：只用「不比拟合面更暗」的像素迭代，避开墨迹/污渍。"""
    h, w = lum.shape
    yy, xx = np.mgrid[0:h, 0:w]
    xn = (xx - w / 2.0) / max(w, 1)
    yn = (yy - h / 2.0) / max(h, 1)
    a = np.column_stack([
        np.ones(h * w), xn.ravel(), yn.ravel(),
        (xn ** 2).ravel(), (yn ** 2).ravel(), (xn * yn).ravel(),
    ])
    v = lum.ravel()
    keep = v >= np.percentile(v, 70)
    res = np.zeros_like(v)
    for _ in range(5):
        coef, *_ = np.linalg.lstsq(a[keep], v[keep], rcond=None)
        res = v - a @ coef
        sigma = float(np.std(res[keep]))
        keep = res > -1.5 * max(sigma, 0.8)
    return (a @ coef).reshape(h, w), float(np.std(res[keep]))


def strip(path, floor=0.14, smooth=0.35):
    """把「墨色压印在纸底上」的裁图解线性混合，得到 alpha。

    原裁图每个像素 ≈ 墨色×α + 纸色×(1−α)。纸色用鲁棒二次曲面拟合（只用亮部迭代，
    避开墨迹），墨色取最暗 1% 的中位色；对 (纸色−墨色) 方向做投影反解 α。
    这样重建出来的墨迹与原裁图**逐像素几乎一致**（实测误差 1.5–2.5/255），
    细芒（战区）不会被阈值吃掉、也不会被膨胀成块。alpha 低于 floor 的纸纹归零。
    """
    rgb = Image.open(path).convert("RGB")
    arr = np.asarray(rgb, dtype=np.float64)
    lum = np.asarray(rgb.convert("L"), dtype=np.float64)
    lum_med = np.asarray(_u8(lum).filter(ImageFilter.MedianFilter(3)), dtype=np.float64)
    bg_lum, sigma = fit_background(lum_med)

    flat = arr.reshape(-1, 3)
    l = lum.ravel()
    bright = flat[l >= np.percentile(l, 80)]
    chroma = np.median(bright / np.maximum(bright.mean(axis=1, keepdims=True), 1e-6), axis=0)
    paper = bg_lum[..., None] * chroma[None, None, :]
    ink = np.median(flat[l <= np.percentile(l, 1.0)], axis=0)

    vec = paper - ink
    denom = np.maximum((vec ** 2).sum(axis=2), 1e-6)
    alpha = np.clip(((paper - arr) * vec).sum(axis=2) / denom, 0.0, 1.0)
    alpha = np.where(alpha < floor, 0.0, alpha)
    alpha = _blur(alpha * 255.0, smooth) / 255.0

    comp = ink[None, None, :] * alpha[..., None] + paper * (1.0 - alpha[..., None])
    err = float(np.abs(comp - arr).mean())
    return alpha, {"ink": ink, "noise": sigma, "err": err, "floor": floor}


def upscale_alpha(alpha, k):
    """k× 上采样 alpha 并轻度收紧边缘：解混出来的 α 本身是连续渐变，
    上采样后用一条温和的 S 曲线压一下斜坡，缩到 65px 显示时更干净（不改变字形粗细）。"""
    im = _u8(alpha * 255.0)
    big = im.resize((im.width * k, im.height * k), Image.LANCZOS)
    v = np.asarray(big, dtype=np.float64) / 255.0
    t = np.clip((v - 0.18) / 0.64, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def to_rgba(alpha, ink):
    h, w = alpha.shape
    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[..., 0], out[..., 1], out[..., 2] = [int(round(x)) for x in ink]
    out[..., 3] = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


# ---------------------------------------------------------------- 预览图
def contact_sheet(rows, path, cell=65):
    from PIL import ImageDraw

    bg_paper = (186, 178, 158)
    bg_dark = (60, 40, 25)
    cols = len(rows)
    width = 10 + cols * (cell + 13)
    sheet = Image.new("RGB", (width, 3 * (cell + 8) + 10), (24, 24, 24))
    draw = ImageDraw.Draw(sheet)
    for i, (name, src, new) in enumerate(rows):
        x = 10 + i * (cell + 13)
        draw.text((x, 1), str(i), fill=(255, 255, 0))
        sheet.paste(src.resize((cell, max(1, int(cell * src.height / src.width))), Image.LANCZOS), (x, 12))
        for j, bg in enumerate((bg_paper, bg_dark)):
            tile = Image.new("RGBA", (cell, cell), bg + (255,))
            s = new.resize((cell, max(1, int(cell * new.height / new.width))), Image.LANCZOS)
            tile.alpha_composite(s, (0, 0))
            sheet.paste(tile.convert("RGB"), (x, 12 + (j + 1) * (cell + 8)))
    if path:
        sheet.save(path)
    return sheet


def frontend_base_table():
    """读前端 diy-render.js 的 SET_ICON_BASE_W，用于三处（脚本/前端/原图宽）对拍。"""
    path = os.path.join(SOFTWARE, "frontend", "js", "pages", "diy-render.js")
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    block = re.search(r"SET_ICON_BASE_W\s*=\s*\{([^}]*)\}", text)
    if not block:
        return None
    return {name: int(width) for name, width in re.findall(r'"([^"]+)"\s*:\s*(\d+)', block.group(1))}


def frontend_option_sets():
    """读前端 diy.js 的 SETS 选项数组（下拉里能选到的套装名）。"""
    path = os.path.join(SOFTWARE, "frontend", "js", "pages", "diy.js")
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    block = re.search(r"const SETS\s*=\s*\[([^\]]*)\]", text)
    if not block:
        return None
    return re.findall(r'"([^"]+)"', block.group(1))


def main(argv):
    ap = argparse.ArgumentParser(description="套装角标透明化：A0 原尺寸 / A 4× 重制")
    ap.add_argument("--scale", type=int, default=4, choices=(1, 4), help="1=A0 原尺寸，4=A 4× 重制（默认）")
    ap.add_argument("--preview", default="", help="预览目录（给了就只写预览，不动素材）")
    ap.add_argument("--sheet", default="", help="对照图输出路径（原图 / 新图·纸底 / 新图·暗底）")
    ap.add_argument("--src", default=SRC_DIR)
    ap.add_argument("--out", default=OUT_DIR)
    args = ap.parse_args(argv)

    rows = []
    failed = []
    # 三处基准宽必须一致：本脚本 SETS、原裁图宽、前端 SET_ICON_BASE_W（README 表格人工同步）
    fe_table = frontend_base_table()
    if fe_table is None:
        failed.append("前端 diy-render.js 里找不到 SET_ICON_BASE_W，无法对拍基准宽")
    elif fe_table != SETS:
        only_js = {k: v for k, v in fe_table.items() if SETS.get(k) != v}
        only_py = {k: v for k, v in SETS.items() if fe_table.get(k) != v}
        failed.append("脚本 SETS 与前端 SET_ICON_BASE_W 不一致：脚本侧 %s / 前端侧 %s" % (only_py, only_js))
    # diy.js 的下拉选项也要对拍：只改它、不改脚本/素材时，加载角标会 404 → 角标静默消失
    fe_sets = frontend_option_sets()
    if fe_sets is None:
        failed.append("前端 diy.js 里找不到 SETS，无法对拍套装选项")
    elif set(fe_sets) != set(SETS):
        failed.append("脚本 SETS 与 diy.js 套装选项不一致：脚本缺 %s / 前端缺 %s"
                      % (sorted(set(SETS) - set(fe_sets)), sorted(set(fe_sets) - set(SETS))))
    for name, base_w in SETS.items():
        src = os.path.join(args.src, name + ".png")
        if not os.path.isfile(src):
            failed.append("%s: 缺少原图 %s" % (name, src))
            continue
        with Image.open(src) as im:
            if im.width != base_w:
                failed.append("%s: 原图宽 %d ≠ 表里的 %d（前端基准宽要同步改）" % (name, im.width, base_w))
                continue
            original = im.convert("RGB")
        alpha, diag = strip(src)
        if not np.isfinite(alpha).all():
            failed.append("%s: alpha 计算出现 NaN" % name)
            continue
        # 角标必须真透明：既有大片全透明像素，又不再是「铺满整块的不透明矩形」，且保留实心笔画
        clear = float((alpha < 0.005).mean())
        opaque = float((alpha > 0.995).mean())
        if clear < 0.10:
            failed.append("%s: 透明区域仅 %.3f，纸底可能没抠掉" % (name, clear))
        if opaque > 0.85:
            failed.append("%s: 全不透明像素 %.3f，仍是一块实心矩形" % (name, opaque))
        if (alpha > 0.5).mean() < 0.02:
            failed.append("%s: 墨迹像素过少（%.4f），形状可能丢了" % (name, (alpha > 0.5).mean()))
        # 保真保底：把 alpha 合成回纸底，与源裁图逐像素比（细芒/细线被吃掉时这项会立刻变差）
        if diag["err"] > 4.0:
            failed.append("%s: 重建误差 %.2f/255 > 4.0，抠图把墨迹改了" % (name, diag["err"]))
        big = upscale_alpha(alpha, args.scale) if args.scale != 1 else alpha
        new = to_rgba(big, diag["ink"])
        if args.preview:
            os.makedirs(args.preview, exist_ok=True)
            new.save(os.path.join(args.preview, "%s_%dx.png" % (name, args.scale)))
        else:
            new.save(os.path.join(args.out, name + ".png"))
        rows.append((name, original, new))
        print("%-6s %-8s → %-9s 墨=%s 重建误差=%.2f 透明占比=%.2f" % (
            name, "%dx%d" % original.size, "%dx%d" % new.size,
            "/".join(str(int(round(v))) for v in diag["ink"]), diag["err"], clear))

    if args.sheet:
        contact_sheet(rows, args.sheet)

    if failed:
        print("\n失败 %d 项：" % len(failed), file=sys.stderr)
        for f in failed:
            print("  - " + f, file=sys.stderr)
        return 1
    print("\nOK：%d 个角标已输出（scale=%d，%s）" % (len(rows), args.scale, "预览" if args.preview else args.out))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))

