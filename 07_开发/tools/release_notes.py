# -*- coding: utf-8 -*-
"""07_开发/tools/release_notes.py —— 从 04_导出/metadata.json 生成 Release 标题与说明。

写两个文件，供 GitHub Actions 的 `gh release create` 直接使用：
  release-title.txt  标题：数据快照 · karsenal v54（1646 卡 · 2026-11-26）
  release-notes.md   正文：指标、附件说明、latest 直链、许可口径

只读 04_导出/metadata.json，不改任何数据文件。

用法：
    python "07_开发/tools/release_notes.py" -o dist [--sha <commit>]
"""
import argparse
import json
import sys
from pathlib import Path

try:  # Windows 非 UTF-8 控制台（CI runner 管道下是 cp1252）打印中文会炸
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

ROOT = Path(__file__).resolve().parents[2]
REPO_URL = "https://github.com/Kochler-Efarahius/Karzsland"

NOTES_TMPL = """# 数据快照 · karsenal {version}

> 构建日期 {build_time}{sha_line}

| 指标 | 值 |
|---|---|
| 官方卡 | {card_count}（官方 {official} · 老兵 {veteran} · 衍生物 {derivative}） |
| 关系 | {relation_count} 条从属/衍生 |
| 口径 | schema_version {schema_version}，与仓库同提交生成 |

## 附件

| 文件 | 内容 |
|---|---|
| `kards-ai-pack.zip` | `00_AI速读/` 轻量索引：cards.index/text、relations、schema、counts、deck-rules、tags、hqs 等 |
| `kards-export.zip` | `04_导出/` 完整导出：cards.jsonl / cards.csv / kards.sqlite / relations.jsonl / metadata.json |

文件名固定不变，最新版直链（始终指向最新 Release）：

    {repo_url}/releases/latest/download/kards-ai-pack.zip
    {repo_url}/releases/latest/download/kards-export.zip

## 许可

数据与文档按 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.zh) 授权（署名—非商业性使用）。
DIY 卡内容与缩略图不在公开范围；KARDS 卡图等游戏素材不在授权范围内，版权归 1939 Games，
详见[版权声明]({repo_url}/blob/main/%E7%89%88%E6%9D%83%E5%A3%B0%E6%98%8E.md)。本数据口径与 `README.md` 顶部声明一致。
"""


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("-o", "--out", default="dist", help="输出目录（默认 ./dist）")
    ap.add_argument("--sha", default="", help="关联提交号（写入说明首行下）")
    args = ap.parse_args()

    meta = json.loads((ROOT / "04_导出" / "metadata.json").read_text(encoding="utf-8"))
    cc = meta["category_counts"]
    sha_line = f"\n> 提交 `{args.sha[:7]}`" if args.sha else ""

    title = f"数据快照 · karsenal {meta['official_version']}（{meta['card_count']} 卡 · {meta['build_time']}）"
    body = NOTES_TMPL.format(
        version=meta["official_version"],
        build_time=meta["build_time"],
        sha_line=sha_line,
        card_count=meta["card_count"],
        official=cc.get("官方", 0),
        veteran=cc.get("老兵", 0),
        derivative=cc.get("衍生物", 0),
        relation_count=meta["relation_count"],
        schema_version=meta["schema_version"],
        repo_url=REPO_URL,
    )

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    (out / "release-title.txt").write_text(title, encoding="utf-8", newline="\n")
    (out / "release-notes.md").write_text(body, encoding="utf-8", newline="\n")
    print(f"[OK] release-title.txt / release-notes.md  ->  {out}")


if __name__ == "__main__":
    main()
