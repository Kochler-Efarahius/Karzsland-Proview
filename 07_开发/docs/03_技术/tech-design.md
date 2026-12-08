# 技术设计 · 卡兹大陆

> 最后核对：2026-12-04　对象：`05_KARDS 工作台`（v0.6.0 / P9）
> 2026-12-08：§6 前端按 T34 整改后的结构重写，§3 / §4 / §9 / §10 各改了一两行；其余章节和行号仍是 12-04 核对的，以代码为准。
> 目的：让接手的 AI 知道**东西在哪、怎么串起来、哪里不能碰**；实现细节以代码为准，本文只写结构性事实。

## 1. 分层与数据流

```text
02_卡牌图片库 (1646 张 416×585)          01_卡牌数据库 (md + frontmatter)
        │                                        │
        └──────── 03_系统/转录/scripts 流水线 ────┘
              parse → ingest → check → build_pages → export
                                   │
              ┌────────────────────┼──────────────────────┐
              ▼                    ▼                      ▼
        04_导出/cards.jsonl   04_导出/kards.sqlite   00_AI速读/*.jsonl
        + relations.jsonl     (cards/card_relations)  (给 AI 的轻量索引)
              │                    │
              │                    ▼
              │            05_KARDS 工作台/backend（只读官方库）
              │                    │  HTTP + JSON
              │                    ▼
              │            frontend（9 页，无构建）
              ▼                    │
      （数据源，勿手改）      data/user.db（卡组/白板/DIY/设置/回收站）
```

一句话：**01/02 是源，03 是生成器，04 是产物，00 是 AI 索引，05 是消费者。** 05 只读 04，写只写自己的 `data/`。

## 2. 运行时

| 项 | 事实 | 依据 |
|---|---|---|
| 进程 | 单进程 `ThreadingHTTPServer`，只绑 `127.0.0.1` | `server.py:842-850`、`:869-905` |
| 端口 | 默认 8787，被占用自动 +1（上限 `PORT_TRIES`）；`allow_reuse_address = False` 保证真单实例 | `server.py:35-36`、`:844`、`:880-891`、`run.ps1` |
| 启动 | `run.ps1` 起进程 → 轮询 `data/runtime.json` → 用 Edge `--app` 打开；已有实例则复用 | `run.ps1` |
| 日志 | `data/server.log`（5MB 轮转，保留 1 份 `.1`） | `server.py` 的 `log_line` |
| 用户库 | `data/user.db`；每日首次启动自动备份，保留 7 份；手动备份另 7 份 | `store.py:412`（调用）、`:448-473`（原子备份）、`:509-541`（每日/手动）、`maintenance.py` |
| 版本号 | `APP = {"name":"卡兹大陆","version":"0.6.0","stage":"P9"}`，`/api/health` 回显 | `server.py:34` |

## 3. 后端模块

| 文件 | 行数 | 职责 |
|---|---|---|
| `server.py` | 931 | 路由表、静态资源、Host/Origin 校验、请求体上限、错误 JSON |
| `store.py` | 588 | `user.db` 建库/迁移/事务/每日备份（`SCHEMA_VERSION = 6`：v3 插画缩放 art_scale / v4 版式列＋`diy_templates` 模板预设表 / v5 flash_text 闪卡字色 / v6 art_height 拆列） |
| `cards.py` | 538 | 官方卡只读查询、筛选/分面、详情、卡图裁切（Pillow） |
| `decks.py` | 554 | 卡组 CRUD、40 张/同名/盟国校验、代码与文本导入导出、4×10 PNG |
| `packs.py` | 160 | 卡组库 zip：导出（可选带图）、导入（按代码解析、同名改名、DIY 跳过） |
| `boards.py` | 284 | 测评白板数据、便签链接、外部图片（sha256 去重） |
| `analysis.py` | 692 | F1–F36 概率与效率引擎（纯函数）+ 参数保存（T23：调度/起手 lru 缓存 + 调度层单趟 DP + 检索按手预取） |
| `analysis_pool.py` | 137 | 分析计算常驻子进程（GIL 隔离 + 取消；ANALYSIS_SYNC=1 回退同步） |
| `diy.py` | 851 | DIY 制卡：16 位发号、CRUD、版式字段、416×585 缩略、zip 导入导出（含查重改号/事务/原因）、版本列表与回滚 |
| `deck_image.py` | 116 | 4 行 × 10 列卡组图（Pillow） |
| `maintenance.py` | 207 | 备份列表/创建/恢复、统一回收站、数据信息 |
| `settings.py` | 93 | 设置默认值与类型/范围校验、外观方案 A–E 白名单 |
| `hqs.py` | 34 | 总部只读（`03_系统/数据/hqs.json`） |
| `locations.py` | 35 | 统一路径，全部由 `__file__` 推导，不写盘符 |

## 4. API 约定

- **成功**：直接返回对象，如 `/api/health` → `{"ok":true,"app":{...},"official":{...}}`。
- **失败**：`{"error":{"code":"...","message":"...","detail":...}}` + 4xx/5xx；`code` 是稳定标识（`server.py:140-145`）。
- **路由**：静态表 `ROUTES`（33 条）+ `_dispatch` 里的动态前缀（`/api/cards/{id}`、`/api/decks/{id}/...`、`/api/boards/{id}/...`、`/api/analysis/{id}`、`/api/diy/cards/{id}[/versions|/revert]`、`/api/diy/templates/{id}`；`/api/analysis/compute|cancel` 在静态表，动态分支需排除）。改路由要两处一起改：`server.py` 的 `routes()` 与 `_dispatch`。
- **二进制响应**：handler 自己写回（如 zip/PNG），返回 `None` 时 `_dispatch` 不再补发 JSON。
- **安全**：`Host` 必须是 `127.0.0.1`/`localhost`；写请求校验 `Origin`；请求体上限 8MB；静态资源按前缀白名单（`/css /js /common /schemes /vendor /assets /images /thumbs /hq /art /user-images /diy-assets`）并做 `relative_to` 路径穿越拦截。
- **静态前缀顺序**：`/art/` 单独在 `_dispatch` 里处理（按卡 id 现裁图并缓存），其余走 `_static_root`。

## 5. 存储

### 5.1 官方库 `04_导出/kards.sqlite`（只读）

表：`cards`、`card_keywords`、`card_relations`、`metadata`。
注意表名是 **`card_relations`**，不是 `relations`（写错就会 `no such table`）。

### 5.2 用户库 `data/user.db`（可写，`SCHEMA_VERSION = 6`）

16 张表：`settings`、`schema_migrations`、`decks`、`deck_cards`、`boards`、`board_links`、`board_assets`、`analysis_states`、`diy_cards`、`diy_codes`、`diy_versions`、`diy_templates`、`diy_nations`、`diy_keywords`、`diy_packs`、`trash`。
删除是**软删**（`deleted_at`），回收站统一在 `trash` 表；白板外部图片存 `data/user-images/<boardId>/<sha256>.<ext>`。

## 6. 前端

两套并存，按地址分流（2026-12-08 T34 整改后的结构）：

- **新前端 = 入口页 `/`，样机代码直接部署**：无构建、无打包、普通 `<script>`（不是 ES Module）。`index.html` 的内联脚本读本机记录 `localStorage['kz.scheme']`（A–E，缺省 A），用 `document.write` 写出**对应方案**的 `schemes/<X>/<X>.css` 和 `schemes/<X>/scenes.js`。页面结构和皮肤必须出自同一套方案；写死一份再改 `src` 不行（已执行的脚本不会重新加载，B–E 会全渲染成 A 的结构）。
  - `common/base.js`：共用运行时（全局 `MZ`）。`MZ.frag` 是各方案共用的片段生成器；`MZ.boot()` 按 `?p=<场景>` 渲染 body，再执行方案自己的 `window.MOUNT[scene]`。
  - `common/data.js`：静态卡库快照（1646 张）+ 样机示例数据（7 套示例卡组、示例白板、示例动态）；`common/img/` 卡图与国徽；`common/struct.css` 只管结构契约；`common/fonts.css` 用 `local()` 引用已安装字体（思源黑体、霞鹜文楷；没装的机器回退系统字体——字体文件还没随程序发布）。
  - `schemes/{A..E}/`：各方案自己的 `scenes.js`（`SCENES` + `MOUNT`）和 `<X>.css`。皮肤文件（五份方案 CSS、`struct.css`、`data.js`）与批准样机逐字节一致，由 `design/parity.mjs` 核对。
  - 真实场景只有 `home / cards / decks / settings` 四个；`deck-edit / boards / analysis / diy` 在新前端里只是样机示例页，点链接和直接打开地址都会被 bridge 转走，进不去。
- **`common/bridge.js`（真数据桥）**：静态路由只认前缀，**必须放在 `/common/` 下**（放根目录会 404，而且页面不报错、只是显示样机的假数据）。加载后置 `MZ.deferBoot`，等 `/api/decks`、`/api/settings` 到齐再 `MZ.boot()`（接口 3 秒不回先启动）。职责：把接口卡组字段映射成页面结构（`mainNation→main`、`cardCount→cards`、`hasReserve→status`…，按更新时间倒序）、卡组封面（存设置键 `deckCovers`，写回前先取服务端最新再合并）、`MZ.api.{createDeck,setCover,saveSettings}`、方案切换（本机记录优先 → `PUT /api/settings` 排队写入 → 整页重载）、地址分流（三个重度页和旧的 `#/decks/{id}/edit` 转到 `/app.html#/…`；样机示例的 `deck-edit` 场景转到卡组库；旧的 hash 路由地址 `/#/cards`、`#/decks/new` 等改写成 `?p=` 形式，不落到首页）。
- **新前端里已接真实接口的只有**：方案切换、卡组列表、新建卡组 → 旧编辑器、编辑卡组、设置封面。下面这些**还是样机演示**，要用得去旧前端页面：
  - **卡牌库不能搜索、筛选、排序**：固定显示 66 张卡，点筛选按钮只加「已选条件」标签、列表不变，命中数是写死的；没有 DIY 卡。查卡用 `/app.html#/cards`。
  - 卡组的复制代码 / 导出图片 / 克隆 / 高亮 / 删除 / 粘贴代码导入；从卡组卡进「数据分析」。
  - 卡牌详情和首页的「加入卡组 / 送入白板」。
  - 设置页里除方案外的功能。「精确数值输入」开关可用（只写本机记录 `kz.precise`，旧 DIY 页会读）；「数据与备份」里的数字是示例值，按钮没接。
  - 首页的「继续上次 / 最近动态 / 测评白板」是示例条目，「今日一卡」固定是同一张卡；界面上标的快捷键（Ctrl K、Ctrl N、Ctrl B 等）都没实现。
  - 含 DIY 卡的卡组，封面浮层里选不到 DIY 卡（封面候选只取静态卡库里的卡）。
- **旧前端 = `app.html`，ES Module**：`js/router.js` hash 路由 9 条（对 hash **精确匹配**，不能拼查询参数），页面 `js/pages/*.js`，公共件 `js/api.js`、`js/store.js`、`js/schemes.js`（A–E 清单）、`js/ui/{modal,toast,empty,num-field}.js`、`js/charts.js`。样式 `css/{tokens,base,components,pages,struct}.css` + `css/schemes/{A..E}.css`（与新前端同一批方案、另一套实现）。分析 / 白板 / DIY / 卡组编辑器四个重度页只有这里有真实实现；`#/`、`#/cards`、`#/decks`、`#/settings` 四个轻页面的代码还在（`/app.html#/settings` 可进），但新前端没有指向它们的入口。
- **旧前端每次打开都把本机的 `kz.scheme` 写回服务端**（`app.js` 的 `loadSettings`）：无头测试进出旧页面后要还原服务端方案。
- `vendor/fabric.min.js` 只服务白板；vendor 目录不许随意升级。
- **验收工具**（`design/`，Edge 无头 + CDP，零依赖）：`parity.mjs` 与批准样机逐场景做 DOM 归一化逐字比对 + 截图逐像素比对（像素按幅度加权；`--states` 含滚动后与各浮层）；`parity-mutation.mjs` 是像素判定的变异测试；`flow.mjs` 驱动真实流程；`probe-redesign.mjs` 查功能与资源（已并入 `run-probes.ps1`）。只断言功能不算验收版式——A 的页面结构套着别的皮肤也能全绿。

## 7. 数据契约（改数据前必须守住）

1. `id` = 卡图文件名去扩展名（稳定 ID，改名等于换卡）；`sourceFile` 指向它。
2. `importCode` 2 字符，可构筑卡必须唯一且能进 `%%` 代码（解析器硬校验 `len(code) == 2`，`kards_code.py:169`）。
3. 衍生物：`category=衍生物`、`playable=false`、不进卡组代码。现有 1 张衍生物 `retribution_j` 导入码只有 1 字符，因为不可构筑，不影响。
4. 总部：15 个，独立于 1646；`HQ` 可选，不写入 `%%` 行；官方 HQ 图目前是占位。
5. 关系：`source→target`，`type ∈ {衍生物, 衍生, 老兵}`；前端关系卡跳转依赖它。
6. 标签：每卡至少一个「其他」兜底；`tagSource` 目前统一为「规则」。
7. `00_AI速读` 全部由 `build_ai_pack.py` 生成；要改描述就改生成器，**不要手改产物**。

## 8. 依赖与已知偏差

- 第三方依赖：运行时只有 **Pillow**（`cards.py:11`、`deck_image.py:6`，本机 12.3.0）；`design/` 下的设计脚本另需 **numpy**（`gen-set-icons.py`、`render-card-text.py`），不参与服务启动。`数据库总说明书.md:120` 写的「stdlib MVP，无第三方依赖」与代码不符。
- DIY 内置套装角标（2026-12-07）：素材是 **4× 真 alpha PNG**（`design/gen-set-icons.py` 从 `design/set-icons-src/` 原裁图线性解混生成，重建误差 ≤4/255，脚本自带保底自检）。`diy-render.js` 的 `setIconBox()` 用 `SET_ICON_BASE_W` 按「原素材宽」算盒子，所以换 4× 素材不会把角标放大；自定义角标（模板预设/上传，`imgs.cornerImage`）仍按素材像素。**新增套装要同步四处**：`diy.js:SETS`、`diy-render.js:SET_ICON_BASE_W`、`gen-set-icons.py:SETS`、`set-icons-src/README.md`——其中前三处由脚本启动时自动对拍（不一致退出 1），README 表格人工同步。角标 URL 带 `?v=4x` 破 PNG 的 24h 强缓存（只对刷新后的新代码生效，长开标签页需刷新一次），重生成素材后要同步改版本串。
- 两份 Python 并存：`run.ps1` 写死的 DSH 运行时（3.12，含 Pillow）与 PATH 上的 3.15（也含 Pillow）。**换机器必须改 `run.ps1:9`**。
- `00_AI速读/schema.json` 与生成器的衍生物导入码描述曾同错（1 字符口径），T04 已改对（现为「84/85 张 2 字符、1 张 1 字符」），此条留作变更记录。
- `window.__kzBoard`（boards.js:870）、`window.__kzDiy/__kzDiyRender`（diy.js:1061）是 design/ 下探针与导出脚本的承重把手，不是调试残留，勿删。
- 兜底 except 不特判连接中断：客户端断开会被记成 500 + 完整 traceback（`server.py:812-815`）；n≥14 长计算并发超时期能在 server.log 看到，属日志噪音非故障。
- `decks.py:18-21` 把 `03_系统/转录/scripts` 塞进 sys.path 并 `import deck as deck_rules`（同名/盟国金卡校验实现在那边，方案 §9.5）——05 对 03 有运行时只读依赖。
- `design/run-probes.ps1:39` 也写死 DSH Python 路径（与 `run.ps1:9` 同款），换机器一并改。
- 程序方案 §5 的 `num-field` 数值控件（`frontend/js/ui/num-field.js`，198 行）实际未启用：零实例化，仅 `app.js:7` 副作用 import 挂着；页面用原生 `<input type=number>`，min/max 前端镜像、后端 `_num` 钳制。
- `deck_image.py:24` 写死 `C:\Windows\Fonts\msyh*.ttc` 字体路径，违背 `locations.py`「不写盘符」声明；非 Windows 静默退回 `ImageFont.load_default()`（本机无影响）。

## 9. 加东西的最小路径

- **加一个 API**：`server.py` 的 `ROUTES` 或 `_dispatch` 加分支 → 在对应模块写函数 → `tests/test_api.py` 加断言 → 重启服务 → `tools/verify.py --url`。
- **加一个页面**：旧前端——`js/pages/x.js` 导出 `render` → `router.js` 的 `loaders` 与 `ROUTES` 各加一条 → `app.html` 顶栏加入口 → CSS 进 `pages.css`。新前端是另一回事：五个方案的 `scenes.js` 各写一份 `SCENES.x`（结构不同，不能只写一份套皮肤），`base.js` 的 `MZ.boot()` 按 `?p=x` 取用。
- **改新前端的版式**：版式以批准样机为准（`design/app-shots/redesign/src/<X>/`，未入库）。要改先在样机上出图、经需求方确认，再拷到 `frontend/`，跑 `design/parity.mjs` 确认两边一致；不要只改 `frontend/` 那一份。
- **加一个卡片字段**：`03_系统/转录/scripts` 的 ingest/export 改 → 重跑流水线 → `04_导出` → `cards.py` 的 `_load_official` 与 `_public` 同步 → 前端消费 → 单测。
- **每步都要**：跑 `tools/verify.py` 并留下验证记录。

## 10. 交接检查表

- [ ] `tools/verify.py --url` 全 PASS（28 项，含 90 项单测）
- [ ] 新前端版式：`design/parity.mjs --states` 全过（DOM 与像素和批准样机一致）；改过它的像素判定要再跑 `design/parity-mutation.mjs`
- [ ] 服务能起、`/api/health` 版本与代码一致（不一致 = 旧进程没重启）
- [ ] 动过数据 → 06_归档 有备份；动过 `user.db` 结构 → 写了迁移分支
- [ ] 改动与文档说明已同步
