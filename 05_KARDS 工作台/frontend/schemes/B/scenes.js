// scenes.js —— 方案 B · 蔚蓝（第二轮）：可交互页面。
// 蔚蓝的声音：发布会式的轻盈 —— 轻字重大标题 · 全药丸 · 换底色即分节；动效 cubic-bezier(.22,1,.36,1) 250-400ms。
// 交互契约由 base.js 落地（data-bar-toggle / data-scroll / data-zoom / data-deck-new / data-deck-card / MOUNT）。
(function () {
  "use strict";
  const esc = MZ.esc;
  const short = MZ.short;
  const icoSearch = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="4.6"/><path d="M10.4 10.4 14 14"/></svg>';

  /* ---------- 外壳：深蓝顶栏（收起成细条，bar-full / bar-mini 叠在同一格里）+ 子导航 ---------- */
  const nav = (active) =>
    '<header class="bz-bar bar">'
    + '<div class="bz-bar-full">'
    + '<a class="bz-brand" href="/?p=home"><span class="bz-badge">KZ</span><b>卡兹大陆</b></a>'
    + '<nav class="bz-nav-c">' + MZ.NAV.map((n) =>
      '<a class="bz-nav-link' + (n[0] === active ? " on" : "") + '" href="/?p=' + n[0] + '">' + n[1] + "</a>").join("") + "</nav>"
    + '<div class="bz-nav-r">'
    + '<a class="bz-btn sm pri" data-deck-new href="/?p=decks&amp;new=1">新建卡组</a>'
    + '<button type="button" class="bz-icobtn" aria-label="搜索">' + icoSearch + "</button>"
    + '<span class="bz-stat"><b>1,741</b>卡牌</span>'
    + '<span class="bz-ava">K</span>'
    + '<button type="button" class="bz-bar-toggle" data-bar-toggle aria-label="收起顶栏">收起 ▴</button>'
    + "</div></div>"
    + '<div class="bz-bar-mini bar-mini">'
    + '<a class="bz-brand brand" href="/?p=home"><span class="bz-badge">KZ</span><b>卡兹大陆</b></a>'
    + '<span class="bz-bar-mini-note">顶栏已收起 · 内容区已展开</span>'
    + '<button type="button" class="bz-bar-expand" data-bar-toggle aria-label="展开顶栏">展开顶栏 ▾</button>'
    + "</div></header>";

  const sub = (l, r) => '<div class="bz-sub"><div class="bz-sub-l">' + l + '</div><div class="bz-sub-r">' + r + "</div></div>";
  const segp = (pairs) => '<span class="bz-segp">' + pairs.map((p) =>
    '<button type="button" class="' + (p[1] ? "on" : "") + '">' + p[0] + "</button>").join("") + "</span>";
  const search = (w, ph, kbd) =>
    '<span class="bz-search ' + w + '">' + icoSearch + '<input placeholder="' + ph + '">' + (kbd ? '<kbd class="bz-kbd">Ctrl K</kbd>' : "") + "</span>";
  const fpill = (label, on) => '<button type="button" class="bz-fpill' + (on ? " on" : "") + '">' + label + "</button>";
  const app = (inner) => '<div class="app">' + inner + "</div>";

  /* ---------- 首页：深蓝 hero（主打卡）+ 我的卡组 + 快捷区 + 概览 + 深蓝收尾，共 5 段 ---------- */
  function home() {
    const t34 = MZ.detailCard;
    const hero =
      '<section class="bz-hero" data-hero>'
      + '<svg class="bz-waves" viewBox="0 0 1440 140" preserveAspectRatio="none" aria-hidden="true">'
      + '<path d="M0 70 C120 42 240 100 360 74 C480 48 600 96 720 72 C840 48 960 98 1080 74 C1200 50 1320 96 1440 70" fill="none"/>'
      + '<path class="w2" d="M0 104 C140 80 260 124 400 102 C540 80 660 120 800 102 C940 84 1080 122 1220 102 C1330 88 1400 110 1440 102" fill="none"/>'
      + "</svg>"
      + '<div class="bz-hero-l">'
      + '<span class="bz-kick">官方库 v54 · 本机离线 · 1,741 张卡牌</span>'
      + "<h1>卡兹大陆</h1>"
      + '<p class="bz-hero-sub">KARDS 资料库与卡组工作台。检索、组卡、测评、DIY，数据与图片全部在本地。</p>'
      + '<div class="bz-hero-cta"><a class="bz-btn lg pri" href="/?p=cards">进入卡牌库</a>'
      + '<a class="bz-btn lg wt-o" data-deck-new href="/?p=decks&amp;new=1">新建卡组</a></div>'
      + '<span class="bz-search hero">' + icoSearch + '<input placeholder="搜索卡名 / 英文 / 卡牌文本"><kbd class="bz-kbd">Ctrl K</kbd></span>'
      + '<div class="bz-qwords"><span>快捷词</span>' + ["闪击", "亡计", "重甲", "抽 1 张牌"].map((w) => '<button type="button" class="bz-fpill sm">' + w + "</button>").join("") + "</div>"
      + "</div>"
      + '<div class="bz-hero-r"><span class="bz-hero-cap"><b>' + esc(t34.name) + "</b><span>" + esc(t34.nationName) + " · " + esc(t34.typeName) + " · " + t34.cost + " 费 · 今日推荐</span>"
      + '<a class="bz-btn sm wt" href="/?p=cards">看详情</a></span>'
      + '<div class="bz-hero-cardbox"><div class="bz-hero-card">'
      + '<span class="bz-hero-tag">今日一卡</span>'
      + '<img src="' + t34.f + '" alt="' + esc(t34.name) + '">'
      + "</div></div></div>"
      + "</section>";

    const deckRow = MZ.decks.slice(0, 6).map((d, i) =>
      '<a class="kz-dcard" style="--i:' + i + '" href="/?p=decks">'
      + '<figure class="kz-dc-art"><img src="' + MZ.deckArt(d, i) + '" alt=""></figure>'
      + '<span class="kz-dc-body"><b class="kz-dc-name">' + esc(d.name) + "</b>"
      + '<span class="kz-dc-meta"><img src="' + MZ.icon(d.main, "_k") + '" alt=""><img src="' + MZ.icon(d.ally, "_k") + '" alt=""><span>' + esc(short(d.main)) + " + " + esc(short(d.ally)) + "</span>" + (d.star ? '<i class="kz-star on">★</i>' : "") + "</span>"
      + '<span class="kz-dc-count"><b>' + d.cards + "</b> / " + d.cap + "<time>" + d.updated + "</time></span></span></a>").join("");

    const decksBand =
      '<section class="bz-band bz-decksband">'
      + '<div class="bz-band-h"><h2 class="bz-h2">我的卡组</h2><span class="bz-h2-note">与卡组库同一种卡 · 在卡组库点击可展开操作</span>'
      + '<span class="bz-band-cta"><a class="bz-btn" href="/?p=decks">打开卡组库</a></span></div>'
      + '<div class="bz-drail">' + deckRow + "</div></section>";

    const srow = (tag, tagCls, title, meta, href) =>
      '<a class="bz-srow" href="/?p=' + href + '"><span class="bz-srow-tag ' + tagCls + '">' + esc(tag) + '</span><span class="bz-srow-t"><b>' + esc(title) + "</b><small>" + esc(meta) + '</small></span><i class="bz-chev"></i></a>';

    const duo =
      '<section class="bz-band bz-duo">'
      + '<div class="bz-duo-col"><h3>继续上次</h3>'
      + MZ.recent.map((r) => srow(r[0], "blue", r[1], r[2], r[3])).join("")
      + "</div>"
      + '<div class="bz-duo-col"><h3>测评白板</h3>'
      + MZ.boards.map((b) => srow(b.cards + " 对象", "num", b.name, "更新于 " + b.updated, "boards")).join("")
      + "</div></section>";

    const ovCard = (label, entries) => {
      const max = Math.max.apply(null, entries.map((e) => e[1]));
      return '<div class="bz-ov-card"><div class="bz-ov-head"><span>' + label + "</span><b>" +
        entries.reduce((s, e) => s + e[1], 0) + ' 张</b></div><div class="bz-ov-rows">'
        + entries.map((e) => '<div class="bz-ov-row"><span class="bz-ov-line"><span>' + e[0] + "</span><b>" + e[1] + '</b></span><i style="--w:' + Math.round(e[1] / max * 100) + '%"></i></div>').join("")
        + "</div></div>";
    };
    const nations = Object.keys(MZ.meta.nation).filter((n) => n !== "11中立").map((n) => [short(n), MZ.meta.nation[n]])
      .concat([["中立", MZ.meta.nation["11中立"]]]);
    const types = Object.keys(MZ.meta.type).map((t) => [t.replace(/单位$/, ""), MZ.meta.type[t]]);
    const rars = Object.keys(MZ.meta.rarity).map((r) => [r, MZ.meta.rarity[r]]);
    const ov =
      '<section class="bz-band bz-ov">'
      + '<div class="bz-band-h"><h2 class="bz-h2">资料库概览</h2><span class="bz-h2-note">官方库 v54 · 真实计数</span></div>'
      + '<div class="bz-ov-cards">' + ovCard("国家", nations) + ovCard("类型", types) + ovCard("稀有度", rars) + "</div></section>";

    const foot =
      '<footer class="bz-foot">'
      + '<span class="bz-foot-keys">快捷键　<kbd class="bz-kbd">Ctrl K</kbd> 搜索　<kbd class="bz-kbd">N</kbd> 新建卡组　<kbd class="bz-kbd">Ctrl B</kbd> 送入白板</span>'
      + '<span class="bz-foot-go">卡组与 DIY 的导入导出在 设置 · 导入与导出 里</span>'
      + '<span class="bz-foot-ver">卡兹大陆 0.6.0 · 官方库 v54 · 全部数据保存在本机</span>'
      + "</footer>";

    return app(nav("home") + '<main class="bz-home">' + hero + decksBand + duo + ov + foot + "</main>");
  }

  /* ---------- 卡牌库：筛选 v2 + 工具行 + 命中汇总 + 网格 + 详情 + 放大浮层 ---------- */
  function cards() {
    const on = MZ.param("filter") ? MZ.FILTERED : null;
    const list = on ? on.list : MZ.dedupe([MZ.detailCard].concat(MZ.grid));
    const main =
      '<main class="bz-main bz-cards">'
      + '<aside class="bz-pane-l">' + MZ.frag.filters2(on) + "</aside>"
      + '<section class="bz-mid">'
      + MZ.frag.activeFilters()
      + '<div class="bz-gridzone" data-scroll>' + MZ.frag.grid(list) + "</div>"
      + "</section>"
      + '<aside class="bz-detailcard" data-scroll><div class="bz-dcard">' + MZ.frag.detail(MZ.detailCard) + "</div></aside>"
      + "</main>"
      + MZ.frag.lightbox(MZ.detailCard);
    const subbar = sub(
      '<span class="bz-badge-pill ok"><i></i>官方库 v54 · 数据与图片在本机</span>',
      '<button type="button" class="bz-btn sm com">导出列表</button>'
    );
    return app(nav("cards") + subbar + main);
  }

  /* ---------- 卡组库：卡牌比例卡组卡，点击向下伸展；新建卡组浮层叠在本页 ---------- */
  function decks() {
    const main =
      '<main class="bz-main bz-decks">'
      + '<section class="bz-mid">'
      + '<div class="bz-mid-head"><h1 class="bz-h1">卡组库</h1>' + MZ.frag.deckFilterBtn()
      + '<span class="bz-h2-note">点击卡组，卡面置于顶层并向下伸展出操作</span>'
      + '<span class="bz-band-cta"><span class="bz-dfcount" data-df-count>7 / 7 套</span><button type="button" class="bz-btn sm">粘贴代码导入</button></span></div>'
      + '<div class="bz-deckzone" data-scroll>' + MZ.frag.deckCards() + "</div>"
      + "</section></main>"
      + MZ.frag.deckFilterPanel() + MZ.frag.deckNew() + MZ.frag.deckCover();
    const subbar = sub(
      segp([["图块", true], ["列表", false]]) + '<span class="bz-sub-note">' + MZ.decks.length + " 套 · 按更新时间排序</span>",
      search("s360", "搜索卡组名称", true)
    );
    return app(nav("decks") + subbar + main);
  }

  /* ---------- 卡组编辑器：左侧卡组属性 + 筛选 v2；中候选；右清单 ---------- */
  function deckEdit() {
    const sd = MZ.sampleDeck;
    const tot = sd.lines.reduce((s, l) => s + l.n, 0);
    const allyN = sd.lines.filter((l) => l.ally).reduce((s, l) => s + l.n, 0);
    const orderN = sd.lines.filter((l) => /指令|反制/.test(l.type)).reduce((s, l) => s + l.n, 0);
    const main =
      '<main class="bz-main bz-edit">'
      + '<aside class="bz-side bz-ef">'
      + '<div class="bz-ef-top">'
      + '<label class="bz-fhead">卡组名<input class="bz-in" value="' + esc(sd.name) + '"></label>'
      + '<div class="bz-fgrp"><h4>主国</h4><div class="bz-pillrow">' + MZ.MAJORS.map((n) => fpill(short(n), n === "04苏联")).join("") + "</div></div>"
      + '<div class="bz-fgrp"><h4>盟国</h4><div class="bz-pillrow">' + MZ.MAJORS.map((n) => fpill(short(n), n === "05美国")).join("") + "</div></div>"
      + '<p class="bz-fmeta">规则：40 张 · 同名 ≤ 3 · 主国 + 1 盟国</p>'
      + "</div>"
      + MZ.frag.filters2({ view: false })
      + "</aside>"
      + '<section class="bz-candzone">'
      + '<div class="bz-cand-h"><b>苏联候选</b><span>' + MZ.pick({ nation: "04苏联" }).length + ' 张可选</span><span class="bz-cand-sort">排序 费用 ↑ · 名称</span></div>'
      + '<div class="bz-candroll" data-scroll>' + MZ.frag.candidates(MZ.pick({ nation: "04苏联" }).slice(0, 35)) + "</div>"
      + "</section>"
      + '<aside class="bz-listwrap"><div class="bz-listcard">'
      + '<header class="bz-lh"><h3>卡组清单</h3><b class="bz-lcnt">' + tot + " / 40</b><button type=\"button\" class=\"bz-btn sm\">费用曲线</button></header>"
      + '<div class="bz-lscroll" data-scroll>' + MZ.frag.deckLines() + "</div>"
      + '<footer class="bz-lf"><button type="button" class="bz-btn pri blk">保存并导出</button>'
      + "<p>主国 " + (tot - allyN) + " · 盟国 " + allyN + " · 指令 " + orderN + " · 单位 " + (tot - orderN) + "</p>"
      + "</footer></div></aside>"
      + "</main>";
    const subbar = sub(
      '<span class="bz-crumb"><a href="/?p=decks">卡组库</a><i class="bz-chev"></i><b>' + esc(sd.name) + "</b></span>"
      + '<span class="bz-badge-pill"><i></i>已自动保存 21:17</span>',
      '<button type="button" class="bz-btn sm">校验</button><button type="button" class="bz-btn sm">复制代码</button>'
    );
    return app(nav("decks") + subbar + main);
  }

  /* ---------- 测评白板 ---------- */
  function boards() {
    const subbar = sub(
      MZ.boards.map((b, i) => fpill(b.name, i === 0)).join(""),
      '<button type="button" class="bz-btn sm">新建</button><button type="button" class="bz-btn sm">重命名</button><button type="button" class="bz-btn sm">删除</button>'
      + '<button type="button" class="bz-btn sm soft">100%</button><button type="button" class="bz-btn sm soft">1 : 1</button>'
      + '<button type="button" class="bz-btn sm com">导出 PNG</button>'
    );
    const tools =
      '<aside class="bz-tools" data-scroll>'
      + '<div class="bz-fgrp"><h4>工具</h4><div class="bz-tgrid">'
      + fpill("选择", true) + fpill("便签", false) + fpill("连线", false) + fpill("拖动", false)
      + "</div></div>"
      + '<div class="bz-fgrp"><h4>缩放</h4><div class="bz-tgrid">'
      + fpill("放大", false) + fpill("缩小", false) + fpill("适应", false) + fpill("1:1", false)
      + "</div></div>"
      + '<div class="bz-fgrp"><h4>着色</h4><div class="bz-dots">'
      + ["#0070D1", "#F3D9A4", "#DFE9C8", "#E5C0CE", "#6B6B6B"].map((c, i) =>
        '<button type="button" class="bz-dotc' + (i === 0 ? " on" : "") + '" style="--c:' + c + '"></button>').join("")
      + "</div></div>"
      + '<div class="bz-fgrp"><h4>画布对象</h4><p class="bz-fmeta">4 卡牌 · 2 便签 · 3 段连线<br>画布 1100 × 760</p></div>'
      + '<div class="bz-tools-end"><button type="button" class="bz-btn sm blk">清空白板</button></div>'
      + "</aside>";
    const main =
      '<main class="bz-main bz-boards">' + tools
      + '<section class="bz-canvas">' + MZ.frag.board() + "</section>"
      + "</main>";
    return app(nav("boards") + subbar + main);
  }

  /* ---------- 数据分析 ---------- */
  function analysis() {
    const subbar = sub(
      segp([["单卡组分析", true], ["多卡组对比", false]]),
      '<span class="bz-badge-pill ok"><i></i>已计算 · 先手 S6 = 25.68%</span><button type="button" class="bz-btn sm com">导出报告</button>'
    );
    const rows = MZ.decks.map((d, i) =>
      '<div class="bz-drow2' + (i === 0 ? " on" : "") + '"><i class="bz-dot"></i><div><b>' + esc(d.name)
      + "</b><small>" + short(d.main) + " · " + short(d.ally) + " · " + d.cards + "/" + d.cap + " · " + d.updated + "</small></div></div>").join("");
    const main =
      '<main class="bz-main bz-an">'
      + '<aside class="bz-dlist" data-scroll><h4 class="bz-side-h">卡组</h4>' + rows
      + '<button type="button" class="bz-btn pri blk dlist-end">选择其他卡组</button></aside>'
      + '<aside class="bz-paramzone" data-scroll>' + MZ.frag.anParams() + "</aside>"
      + '<section class="bz-anr">'
      + '<header class="bz-an-top"><h2>卡组数据分析</h2><span class="bz-an-sub">' + esc((MZ.decks[0] || { name: "" }).name) + " · 模型 M = 39 · 目标 2 种 · 跨度 38 回合</span></header>"
      + '<div class="bz-kpizone" data-scroll>' + MZ.frag.kpis() + "</div>"
      + "</section></main>";
    return app(nav("analysis") + subbar + main);
  }

  /* ---------- DIY 编辑器 ---------- */
  function diy() {
    const subbar = sub(
      '<span class="bz-crumb"><a href="/?p=home">DIY 编辑器</a><i class="bz-chev"></i><b>测试 T-34</b></span>'
      + '<span class="bz-badge-pill"><i></i>草稿 · v2</span>',
      '<button type="button" class="bz-btn sm soft on">参线</button><button type="button" class="bz-btn sm">重置画布</button>'
    );
    const main =
      '<main class="bz-main bz-diy">'
      + '<aside class="bz-dformzone" data-diy="left" data-scroll>' + MZ.frag.diyForm() + "</aside>"
      + '<section class="bz-diy-mid">'
      + '<div class="bz-cbar">'
      + segp([["卡面", true], ["原图", false], ["成品预览", false]])
      + '<span class="bz-cbar-r"><button type="button" class="bz-zoomb">−</button><span class="bz-zoomn">100%</span><button type="button" class="bz-zoomb">+</button></span>'
      + "</div>"
      + '<div class="bz-diy-canvas"><img class="bz-diy-card" src="' + MZ.detailCard.f + '" alt="卡面预览"></div>'
      + "</section>"
      + '<aside class="bz-dsidezone" data-diy="right" data-scroll>' + MZ.frag.diySide().replace(/img\/n\/([a-z]+)\.png/g, "img/n/$1_k.png") + "</aside>"
      + "</main>";
    return app(nav("diy") + subbar + main);
  }

  /* ---------- 设置 ---------- */
  function settings() {
    const cats = ["外观方案", "顶栏与快捷栏", "导入与导出", "导出与删除", "DIY 上限", "数据与备份", "快捷键", "关于卡兹大陆"];
    const main =
      '<main class="bz-main bz-set">'
      + '<aside class="bz-cats" data-scroll>' + cats.map((c, i) =>
        '<div class="bz-catrow' + (i === 0 ? " on" : "") + '">' + c + "</div>").join("")
      + '<footer class="bz-cat-f"><b>卡兹大陆</b><small>0.6.0 · P9 · 官方库 v54<br>全部数据保存在本机</small></footer>'
      + "</aside>"
      + '<section class="bz-setbody" data-scroll>' + MZ.frag.settings() + "</section>"
      + "</main>";
    const subbar = sub(
      '<span class="bz-sub-note">设置仅保存在本机 user.db，不随卡组导出 · 顶栏可在任意页面收起 / 展开</span>',
      '<button type="button" class="bz-btn sm">恢复默认</button>'
    );
    return app(nav("settings") + subbar + main);
  }

  window.SCENES = { home, cards, decks, "deck-edit": deckEdit, boards, analysis, diy, settings };

  /* ---------- 方案自己的交互 ---------- */
  // 卡组库：封面被「设置封面 · 确认」换掉时（base.js 直接改 img.src），给新封面一个 250ms 的淡入
  const MOUNT = (window.MOUNT = window.MOUNT || {});
  MOUNT.decks = function (root) {
    root.addEventListener("load", (e) => {
      const t = e.target;
      if (t && t.matches && t.matches(".kz-dc-art img")) t.style.animation = "bz-fadein .25s ease";
    }, true);
  };

  // 首页主打卡随鼠标轻微 3D 倾斜（M8 记忆点）
  MOUNT.home = function (root) {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = root.querySelector(".bz-hero-r");
    const card = root.querySelector(".bz-hero-card");
    if (!box || !card) return;
    root.addEventListener("mousemove", (e) => {
      const r = box.getBoundingClientRect();
      const dx = (e.clientX - r.left) / r.width - 0.5;
      const dy = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = "perspective(1100px) rotateY(" + (dx * 9).toFixed(2) + "deg) rotateX(" + (-dy * 7).toFixed(2) + "deg)";
    });
    root.addEventListener("mouseleave", () => { card.style.transform = ""; });
  };
})();
