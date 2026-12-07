# -*- coding: utf-8 -*-
"""07_开发/tools/make_release_assets.py —— 打 GitHub Release 数据附件（tag karsenal-v* 触发）。

产出两个 zip，文件名固定（保证 releases/latest/download/<名> 直链稳定）：
  kards-ai-pack.zip   <- 00_AI速读/ 公开追踪文件
  kards-export.zip    <- 04_导出/  公开追踪文件

口径：用 `git ls-files` 枚举，不扫磁盘目录。这样本地彩排与 CI checkout 产物
严格一致——DIY 内容（cards.diy.*、cards_diy.jsonl）与缩略图（thumbs/）即使在
本地存在也绝不进包（.gitignore 本身不随公开仓分发，CI 里没有它）。

用法：
    python "07_开发/tools/make_release_assets.py" -o dist          # CI / 本地
    python "07_开发/tools/make_release_assets.py" -o dist --list   # 附加打印清单
"""
import argparse
import subprocess
import sys
import zipfile
from pathlib import Path

try:  # Windows 非 UTF-8 控制台（CI runner 管道下是 cp1252）打印中文会炸
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

ROOT = Path(__file__).resolve().parents[2]
JOBS = [  # (来源目录, 附件名)
    ("00_AI速读", "kards-ai-pack.zip"),
    ("04_导出", "kards-export.zip"),
]
# 硬守卫：命中即拒绝打包（口径红线，双保险）
FORBIDDEN = ("cards.diy.", "cards_diy", "thumbs/")


def tracked_files(root: Path, subdir: str) -> list[Path]:
    """列出 subdir 下全部 git 追踪文件（core.quotePath=false 保持中文原样）。"""
    res = subprocess.run(
        ["git", "-c", "core.quotePath=false", "-C", str(root), "ls-files", "--", subdir],
        capture_output=True, check=True,
    )
    lines = res.stdout.decode("utf-8").splitlines()
    return [root / line for line in lines if line.strip()]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("-o", "--out", default="dist", help="输出目录（默认 ./dist）")
    ap.add_argument("--list", action="store_true", help="打包后打印每个附件的文件清单")
    args = ap.parse_args()

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    failed = False
    for subdir, name in JOBS:
        files = tracked_files(ROOT, subdir)
        hit = [f for f in files if any(k in f.as_posix() for k in FORBIDDEN)]
        if hit:
            print(f"[拒绝] {name} 清单命中口径红线：", *hit, sep="\n   ", file=sys.stderr)
            failed = True
            continue
        arc = lambda p: p.relative_to(ROOT).as_posix()
        target = out / name
        with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            for p in files:
                z.write(p, arc(p))
        print(f"[OK] {name}  {len(files)} 文件  {target.stat().st_size} 字节")
        if args.list:
            for p in files:
                print("   ", arc(p))
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
