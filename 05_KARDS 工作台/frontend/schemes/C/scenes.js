// scenes.js —— 方案 C · 便签（第三轮 · 可交互页面，14 张出图）
// 声音：一张铺着点阵桌垫的桌子，上面放纸品文具——索引卡、便利贴、横线便签本、纸胶带、回形针、图钉、邮票、荧光笔、蓝黑墨水。
// 铁律：放数据的容器永远正的；道具是标点不是正文；正文与数字用黑体，文楷只给标题 / 组名 / 卡组名 / 便签短句。
(function () {
  "use strict";
  const MZ = window.MZ;
  const esc = MZ.esc;
  const P = (p) => ' href="/?p=' + p + '"';

  // 区头：小标签 + 文楷标题（extra 放右侧链接）
  const shead = (no, title, extra) =>
    '<div class="shead"><span class="sno">' + no + '</span><h2>' + title + "</h2>" + (extra || "") + "</div>";
  // 签名引言：粗黑体开头 + 文楷续句
  const lead = (b, rest, cls) => '<p class="lead' + (cls ? " " + cls : "") + '"><b>' + b + "</b>" + rest + "</p>";
  // 片段里的彩色徽标统一换黑色线稿；墨底选中格再换白色线稿（sov = 苏联）
  const iconK = (html) => html.replace(/img\/n\/([a-z]+)\.png/g, "img/n/$1_k.png");
  const iconSelW = (html, code) => html.replace("img/n/" + code + "_k.png", "img/n/" + code + "_w.png");

  /* ---------- 外壳：可收起成细条的纸顶栏（bar-full / bar-mini 叠在同一格里） ---------- */
  function shell(active, inner) {
    const nav = MZ.NAV.map((n) =>
      '<a class="nv' + (n[0] === active ? " on" : "") + '" href="/?p=' + n[0] + '">' + n[1] + "</a>").join("");
    return '<header class="bar">'
      + '<div class="bar-full"><a class="brand" href="/?p=home"><i class="bmark"></i><b>卡兹大陆</b><span>KARZSLAND</span></a>'
      + '<nav class="nvx">' + nav + "</nav>"
      + '<div class="btools"><span class="qbtn">搜索</span><span class="qcnt">1,745</span>'
      + '<a class="qbtn' + (active === "settings" ? " on" : "") + '" href="/?p=settings">设置</a>'
      + '<a class="btn pri sm" data-deck-new href="/?p=decks&amp;new=1">新建卡组</a>'
      + '<button type="button" class="btoggle" data-bar-toggle aria-label="收起顶栏">收起 ▴</button></div></div>'
      + '<div class="bar-mini"><a class="brand" href="/?p=home"><i class="bmark"></i><b>卡兹大陆</b></a>'
      + '<span class="bsp"></span>'
      + '<button type="button" class="bexpand" data-bar-toggle aria-label="展开顶栏">展开顶栏 ▾</button></div></header>' + inner;
  }

  /* ================================================= home 首页（窗口滚动，1100–1400px） */
  function home() {
    const dc = MZ.detailCard;

    // 今日一卡：一张贴了胶带的大照片
    const today = '<aside class="today"><figure class="tfig">'
      + '<img class="timg" src="' + MZ.im(dc, true) + '" alt="' + esc(dc.name) + '">'
      + '<figcaption class="tcap">今日一卡 · CARD OF THE DAY</figcaption></figure>'
      + '<div class="tbody"><h3>' + esc(dc.name) + "</h3>"
      + '<p class="tmeta">' + esc(dc.nationName) + " · " + esc(dc.typeName) + " · K " + dc.cost + "</p>"
      + '<p class="ttext">' + esc(dc.text) + "</p>"
      + '<div class="tlinks"><a' + P("cards") + '>看详情</a><a' + P("deck-edit") + '>加入卡组</a><a' + P("boards") + '>送入白板</a></div></div></aside>';

    const recents = MZ.recent.map((r, i) =>
      '<a class="rrow"' + P(r[3]) + '><span class="ri">0' + (i + 1) + '</span><div class="rm"><b>' + esc(r[1])
      + '</b><span>' + esc(r[0]) + " · " + esc(r[2].slice(0, 3)) + '</span></div><span class="rt">' + esc(r[2].slice(4)) + "</span></a>"
    ).join("");

    const heroL = '<div class="hl">'
      + '<p class="idx">本地 <i>·</i> 离线 <i>·</i> KARSENAL V54</p>'
      + '<h1 class="h1"><span>资料、卡组与测算，</span><span>都放在你自己的桌上。</span></h1>'
      + lead("一本摊开的卡牌册子。", "1,745 张官方卡牌、382 条关联与 15 个总部都在本机抽屉里，离线可查；卡组与测算随时接着上次继续。")
      + '<div class="cta"><a class="btn pri lg"' + P("cards") + '>进入卡牌库</a><a class="btn lg" data-deck-new href="/?p=decks&amp;new=1">新建卡组</a></div>'
      + '<div class="srch"><input placeholder="搜索卡名 / 英文 / 卡牌文本"><kbd>Ctrl K</kbd></div>'
      + '<p class="quick"><span>快捷词</span><a>喀秋莎</a><a>T-34</a><a>伏击</a><a>抽牌</a><a>重甲</a></p>'
      + '<div class="hrecent sheet">' + shead("RECENT", "继续上次") + recents + "</div></div>";

    const deckRows = MZ.decks.map((d) =>
      '<a class="hdeck"' + P("decks") + '><i class="st' + (d.star ? " on" : "") + '">&#9733;</i>'
      + '<img src="' + MZ.icon(d.main, "_k") + '" alt="">'
      + '<div class="hn"><b>' + esc(d.name) + '</b><span><img src="' + MZ.icon(d.ally, "_k") + '" alt="">' + esc(MZ.short(d.ally)) + "</span></div>"
      + '<span class="hd">' + d.updated + '</span><b class="hc">' + d.cards + " / " + d.cap + "</b></a>"
    ).join("");
    const acts = MZ.activity.map((a) =>
      '<li><span class="ta">' + a[0] + "</span><p>" + esc(a[1]) + "</p></li>").join("");
    const sDecks = '<section class="sec two">'
      + '<div class="sheet">' + shead("DECKS · " + String(MZ.decks.length).padStart(2, "0"), "我的卡组", '<a class="tlink"' + P("decks") + '>新建卡组</a>') + '<div class="hdecks">' + deckRows + "</div></div>"
      + '<div class="notecard mint tilt">' + shead("ACTIVITY", "最近动态") + '<ul class="tl">' + acts + "</ul></div></section>";

    const ovb = (zh, en, rows, max, foot) =>
      '<div class="ovb"><div class="ovh"><h4>' + zh + "</h4><span>" + en + "</span></div>"
      + rows.map((r) => '<div class="ovr"><span>' + r[0] + '</span><i style="--w:' + Math.max(6, Math.round(r[1] / max * 100)) + '%"></i><b>' + r[1] + "</b></div>").join("")
      + (foot ? '<p class="ovf">' + foot + "</p>" : "") + "</div>";
    const natMax = Math.max.apply(null, MZ.MAJORS.map((n) => MZ.meta.nation[n]));
    const minorCnt = MZ.MINORS.reduce((s, n) => s + MZ.meta.nation[n], 0) + MZ.meta.nation["11中立"];
    const typeRows = Object.entries(MZ.meta.type).map((e) => [e[0].replace("单位", ""), e[1]]);
    const rarRows = Object.entries(MZ.meta.rarity).sort((a, b) => b[1] - a[1]);
    const sLib = '<section class="sec">' + shead("LIBRARY", "资料库概览")
      + '<div class="ov3">'
      + ovb("国家", "NATIONS", MZ.MAJORS.map((n) => [MZ.short(n), MZ.meta.nation[n]]), natMax, "另有 6 国 · " + minorCnt + " 张")
      + ovb("类型", "TYPES", typeRows, Math.max.apply(null, typeRows.map((r) => r[1])))
      + ovb("稀有度", "RARITY", rarRows, rarRows[0][1])
      + "</div></section>";

    const brows = MZ.boards.map((b, i) =>
      '<a class="rrow"' + P("boards") + '><span class="ri">0' + (i + 1) + '</span><div class="rm"><b>' + esc(b.name)
      + '</b><span>' + b.cards + " 个对象</span></div><span class=\"rt\">" + b.updated + "</span></a>").join("");
    const sBoards = '<section class="sec">' + shead("BOARDS · 03", "测评白板", '<a class="tlink"' + P("boards") + '>打开白板</a>')
      + '<div class="hboards sheet">' + brows + "</div></section>";

    // 页脚：快捷键 / 版本 / 外观 / 关于（导入导出已统一收进设置页）
    const fcols = [["LINKS · 链接", [["快捷键一览", ""], ["Ctrl K 全局搜索", ""]]],
      ["VERSION · 版本", [["官方库 v54 · 1,745 张", ""], ["检查更新", ""]]],
      ["LIBRARY · 资料库", [["外观方案", "settings"], ["数据与备份", "settings"]]],
      ["ABOUT · 关于", [["卡兹大陆 0.6.0", ""], ["完全本地离线", ""]]]]
      .map((c) => '<div class="fcol"><span class="fcap">' + c[0] + "</span>"
        + c[1].map((l) => l[1] ? '<a' + P(l[1]) + '>' + l[0] + "</a>" : "<a>" + l[0] + "</a>").join("") + "</div>").join("");
    const foot = '<footer class="foot"><div class="fcols">' + fcols + "</div>"
      + '<div class="fmeta"><span>1745 CARDS · 382 RELATIONS · 15 HQS</span><span>卡兹大陆 0.6.0 · 本地离线</span></div></footer>';

    return shell(null, '<main class="home"><div class="hero">' + heroL + today + "</div>"
      + sDecks + sLib + sBoards + foot + "</main>");
  }

  /* ================================================= cards 卡牌库（筛选 v2 含视图与排序 / 条件汇总 / 放大浮层） */
  function cards() {
    const on = MZ.param("filter") ? MZ.FILTERED : null;
    const list = on ? on.list : MZ.dedupe([MZ.detailCard].concat(MZ.grid));
    return shell("cards", '<main class="tool cards">'
      + '<aside class="fpanel">' + MZ.frag.filters2(on) + "</aside>"
      + '<section class="mid">'
      + MZ.frag.activeFilters()
      + '<div class="gridwrap" data-scroll>' + MZ.frag.grid(list) + "</div>"
      + "</section>"
      + '<aside class="dwrap" data-scroll><div class="side">' + MZ.frag.detail(MZ.detailCard) + "</div></aside>"
      + "</main>" + MZ.frag.lightbox(MZ.detailCard));
  }

  /* ================================================= decks 卡组库（卡组卡 + 筛选 + 两个浮层） */
  function decks() {
    return shell("decks", '<main class="tool decks"><section class="mid">'
      + '<div class="ptool"><h1>卡组库</h1>' + MZ.frag.deckFilterBtn()
      + '<span class="mcnt">点击卡组查看操作</span><span class="bsp"></span>'
      + '<span class="kz-dfcount" data-df-count>7 / 7 套</span>'
      + '<a class="tlink" data-deck-new href="/?p=decks&amp;new=1">新建卡组</a></div>'
      + '<div class="dcwrap" data-scroll>' + MZ.frag.deckCards() + "</div>"
      + "</section></main>"
      + MZ.frag.deckFilterPanel() + MZ.frag.deckNew() + MZ.frag.deckCover());
  }

  /* ================================================= deck-edit 卡组编辑器（260 / 候选 / 352） */
  function deckEdit() {
    const cands = MZ.pick({ nation: "04苏联" }).slice(0, 28);
    const dk = MZ.sampleDeck;
    const allyN = dk.lines.filter((l) => l.ally).reduce((s, l) => s + l.n, 0);
    return shell("decks", '<main class="tool edit">'
      + '<aside class="fpanel"><div class="inp fsearch"><input placeholder="在苏联卡牌中搜索"></div>'
      + MZ.frag.filters2({ view: false }) + "</aside>"
      + '<section class="mid"><div class="mhead"><div class="mt"><h1 class="m1">候选卡牌</h1>'
      + '<span class="mcnt">苏联 · 28 张 · 按费用</span></div></div>'
      + '<div class="gridwrap" data-scroll>' + MZ.frag.candidates(cands) + "</div></section>"
      + '<aside class="dside"><div class="side lines">'
      + '<div class="lhead"><h3>卡组清单</h3><span class="lcnt">' + dk.total + " / 40</span></div>"
      + MZ.frag.deckLines()
      + '<div class="lfoot"><p class="lsum">主国 ' + (dk.total - allyN) + " · 盟国 " + allyN + '</p><button class="btn pri lg wfull">保存并导出</button></div>'
      + "</div></aside></main>");
  }

  /* ================================================= boards 测评白板 */
  function boards() {
    const tabs = MZ.boards.map((b, i) =>
      '<button class="bt' + (i === 0 ? " on" : "") + '">' + esc(b.name) + "</button>").join("");
    return shell("boards", '<main class="tool bpg"><div class="btab">' + tabs
      + '<button class="bt add">+ 新建白板</button>'
      + '<div class="bact"><button class="btn sm">添加对象</button><button class="btn sm">导出图片</button></div></div>'
      + '<div class="bbody"><aside class="rail" data-scroll>'
      + '<p class="cap">对象工具 · OBJECTS</p>'
      + '<div class="toolgrid"><button class="toolbtn on">卡牌</button><button class="toolbtn">便签</button>'
      + '<button class="toolbtn">连线</button><button class="toolbtn">文本</button></div>'
      + '<div class="rstats"><div><span>对象</span><b>12</b></div><div><span>卡牌</span><b>4</b></div>'
      + "<div><span>便签</span><b>2</b></div><div><span>连线</span><b>3</b></div></div>"
      + '<p class="rauto">自动保存 · 20:43</p></aside>'
      + '<div class="bcanvas">' + MZ.frag.board() + "</div></div></main>");
  }

  /* ================================================= analysis 数据分析 */
  function analysis() {
    const rows = MZ.decks.map((d, i) =>
      '<div class="arow' + (i === 0 ? " on" : "") + '"><img src="' + MZ.icon(d.main, "_k") + '" alt="">'
      + '<div class="an"><b>' + esc(d.name) + "</b><span>盟国 " + esc(MZ.short(d.ally)) + '</span></div>'
      + '<span class="ac">' + d.cards + " / " + d.cap + "</span></div>").join("");
    return shell("analysis", '<main class="tool ana">'
      + '<aside class="alist" data-scroll><p class="cap">卡组 · DECKS</p><div class="arows">' + rows + "</div>"
      + '<button class="btn pri lg wfull">选择其他卡组</button></aside>'
      + '<section class="aparams" data-scroll>' + MZ.frag.anParams() + "</section>"
      + '<section class="akpi graph" data-scroll>' + MZ.frag.kpis() + "</section></main>");
  }

  /* ================================================= diy DIY 编辑器（左右侧栏等宽 320） */
  function diy() {
    return shell("diy", '<main class="tool diy">'
      + '<aside class="dform" data-diy="left" data-scroll>' + MZ.frag.diyForm() + "</aside>"
      + '<section class="stage"><div class="dtop">'
      + '<div class="dtabs"><button class="dt on">正面</button><button class="dt">反面</button></div>'
      + '<span class="dname">测试 T-34 · 闪卡</span>'
      + '<div class="dzoom"><button>75%</button><button class="on">100%</button><button>125%</button></div></div>'
      + '<div class="dcanvas"><figure class="dcard"><img src="' + MZ.im(MZ.detailCard, true) + '" alt="测试 T-34"></figure>'
      + '<span class="dcap">输出 1000 × 1404 · PNG</span></div></section>'
      + '<aside class="dside2" data-diy="right" data-scroll>' + iconSelW(iconK(MZ.frag.diySide()), "sov") + "</aside></main>");
  }

  /* ================================================= settings 设置（含「导入与导出」） */
  function settings() {
    // 片段顺序：外观 / 顶栏 / 导入导出 / 导出删除 / DIY 上限 / 数据备份
    const secs = MZ.frag.settings().match(/<section class="kz-set[^"]*"[^>]*>[\s\S]*?<\/section>/g) || [];
    const io = secs[2] || "";
    const left = (secs[0] || "") + (secs[3] || "") + (secs[4] || "");
    const right = (secs[1] || "") + (secs[5] || "");
    return shell("settings", '<main class="tool setwrap" data-scroll><div class="setin">'
      + '<p class="cap">设置 · 本机</p><h1 class="pt">设置</h1>'
      + lead("所有设置只影响这台机器。", "外观、导入导出与备份都收在这本册子里，随时可以改回来。", "sm sdesc")
      + '<div class="io-row">' + io + '</div>'
      + '<div class="setscols"><div class="scol">' + left + '</div><div class="scol">' + right + "</div></div>"
      + "</div></main>");
  }

  window.SCENES = {
    home: home,
    cards: cards,
    decks: decks,
    "deck-edit": deckEdit,
    boards: boards,
    analysis: analysis,
    diy: diy,
    settings: settings
  };

  /* M8 记忆点：今日一卡的大照片随鼠标轻微 3D 倾斜（±4°），胶带不动 */
  window.MOUNT = {
    home(body) {
      const f = body.querySelector(".tfig");
      if (!f) return;
      const img = f.querySelector(".timg");
      f.addEventListener("mousemove", (e) => {
        const r = f.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        img.style.transform = "perspective(900px) rotateY(" + (x * 8).toFixed(2) + "deg) rotateX(" + (-y * 6).toFixed(2) + "deg)";
      });
      f.addEventListener("mouseleave", () => { img.style.transform = ""; });
    }
  };
})();
