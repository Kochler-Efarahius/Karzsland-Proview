#!/usr/bin/env python3
r"""gen-set-icons.py —— 套装/扩展包角标透明化（A0：原尺寸 / A：4× 重制）

为什么需要这个脚本
------------------
base.apk（破解实验室 Kards-DIY）自带的 11 个「扩展包角标」是**从成型卡面上截下来的小方块**：
容器是 RGBA，但 alpha 全 255，纸底（≈ rgb(180,172,152)）和纸纹一起被烘进像素。
于是 DIY 编辑器把角标画到卡面右下角 (950,1360) 时，屏幕上出现一个 65×59 的纸色方块。

本脚本以 `design/set-icons-src/`（原裁图留档）为形状参考，按「角标是比纸底更暗的单色压印」
做亮度差分抠图，输出带真 alpha 的同名单色 PNG：

  * 纸底用**鲁棒二次曲面拟合**（只用偏亮的 70% 像素迭代，排除墨迹与污渍），
    比「局部最大值」稳——粗笔画内部不会被误当成背景；
  * 滞后阈值（强墨点 + 连通性重建）去掉纸纹孤立噪点，同时保住细笔画；
  * A0 = 原尺寸（52×47 等），视觉尺寸与旧素材**完全一致**（前端按素材像素算尺寸，不改代码）；
  * A = 4×（208×188 等）+ 边缘平滑，配合 `diy-render.js` 的基准宽归一化，尺寸不变但不再糊。

用法
----
  python design/gen-set-icons.py --scale 1            # A0：只换素材，不改代码
  python design/gen-set-icons.py --scale 4            # A：4× 重制
  python design/gen-set-icons.py --scale 4 --preview %TEMP%\seticon   # 只出预览，不写素材
  python design/gen-set-icons.py --scale 4 --sheet  %TEMP%\seticon    # 额外出对照图

依赖：Pillow + numpy（与工作台现有的唯一第三方依赖一致）。
"""

from __future__ import annotations

import argparse
import os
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

INK = (133, 131, 118)  # 从原裁图墨色中位数取整：warm gray，压在纸底上即「印上去」的效果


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


def matte(path):
    """返回 (alpha 0..1, 诊断信息)。"""
    rgb = Image.open(path).convert("RGB")
    lum = np.asarray(rgb.convert("L"), dtype=np.float64)
    lum = np.asarray(_u8(lum).filter(ImageFilter.MedianFilter(3)), dtype=np.float64)
    bg, sigma = fit_background(lum)
    diff = bg - lum
    hi = float(np.percentile(diff, 99.2))
    lo = max(1.3 * sigma + 0.6, 0.10 * hi)
    hi = max(hi, lo + 8.0)
    raw = np.clip((diff - lo) / (hi - lo), 0.0, 1.0)

    # 滞后阈值：强墨点作种子，沿弱墨像素（8 邻域）连通扩张，孤立纸纹噪点被丢弃
    strong = diff > lo + 0.5 * (hi - lo)
    weak = raw > 0.02
    h, w = weak.shape
    keep = np.zeros_like(weak)
    stack = [(y, x) for y in range(h) for x in range(w) if strong[y, x]]
    for y, x in stack:
        keep[y, x] = True
    while stack:
        cy, cx = stack.pop()
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                ny, nx = cy + dy, cx + dx
                if 0 <= ny < h and 0 <= nx < w and weak[ny, nx] and not keep[ny, nx]:
                    keep[ny, nx] = True
                    stack.append((ny, nx))

    alpha = np.where(keep, raw, 0.0)
    # 墨色归一：把「最深的 2% 墨点」拉到满不透明，否则整体偏灰（原素材是压印，核心应≈1.0）
    peak = float(np.percentile(alpha[alpha > 0], 98)) if (alpha > 0).any() else 1.0
    alpha = np.clip(alpha / max(peak, 0.5), 0.0, 1.0) ** 0.9
    alpha = _blur(alpha * 255.0, 0.5) / 255.0
    return alpha, {"lo": lo, "hi": hi, "noise": sigma, "inked": float(keep.mean())}


def upscale_alpha(alpha, k):
    """4× 上采样 alpha，再用 smoothstep 收紧边缘——避免旧素材 1.25× 放大的糊边。"""
    im = _u8(alpha * 255.0)
    big = im.resize((im.width * k, im.height * k), Image.LANCZOS)
    v = np.asarray(big, dtype=np.float64) / 255.0
    t = np.clip((v - 0.32) / 0.36, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def to_rgba(alpha):
    h, w = alpha.shape
    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[..., 0], out[..., 1], out[..., 2] = INK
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
        alpha, diag = matte(src)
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
        if (alpha > 0.9).mean() < 0.01:
            failed.append("%s: 实心像素过少（%.4f），形状可能丢了" % (name, (alpha > 0.9).mean()))
        big = upscale_alpha(alpha, args.scale) if args.scale != 1 else alpha
        new = to_rgba(big)
        if args.preview:
            os.makedirs(args.preview, exist_ok=True)
            new.save(os.path.join(args.preview, "%s_%dx.png" % (name, args.scale)))
        else:
            new.save(os.path.join(args.out, name + ".png"))
        rows.append((name, original, new))
        print("%-6s %-8s → %-9s lo=%.1f hi=%.1f ink=%.3f 最不透明占比=%.3f" % (
            name, "%dx%d" % original.size, "%dx%d" % new.size, diag["lo"], diag["hi"], diag["inked"],
            (alpha > 0.5).mean()))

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
