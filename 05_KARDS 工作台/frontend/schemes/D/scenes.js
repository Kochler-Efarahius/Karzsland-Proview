// scenes.js —— 方案 D · 鼠尾草（第二轮）：可交互页面。
// 流式布局 + 可滚面板 + 顶栏收起 + 筛选 v2 + 卡牌放大 + 卡组卡伸缩 + 新建卡组浮层 + 弹性动效。
(function () {
  "use strict";
  const esc = MZ.esc;
  const fmt = (n) => Number(n).toLocaleString("en-US");

  /* ---------- 小图标（内联 SVG，墨色线稿） ---------- */
  const S = (body) => '<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + body + "</svg>";
  const ic = {
    search: S('<circle cx="7" cy="7" r="4.4"/><path d="M10.6 10.6 14 14"/>'),
    plus: S('<path d="M8 3.6v8.8M3.6 8h8.8"/>'),
    arrow: S('<path d="M2.8 8h9.4M8.8 4.6 12.2 8l-3.4 3.4"/>'),
    up: S('<path d="M4.5 10 8 6.5l3.5 3.5"/>'),
    down: S('<path d="M4.5 6 8 9.5 11.5 6"/>')
  };

  /* 国家徽标：浅底黑线稿（_k，降不透明度），深底白线稿（_w）；片段里的彩色徽标统一换黑线稿 */
  const NI = (nation, dark) => '<img class="' + (dark ? "niw" : "ni") + '" src="' + MZ.icon(nation, dark ? "_w" : "_k") + '" alt="">';
  const iconK = (html) => html.replace(/img\/n\/([a-z]+)\.png/g, "img/n/$1_k.png");

  /* ---------- 导航外壳：真链接 + 可收起顶栏（收起 = 32px 细条，不再有悬浮把手） ---------- */
  function nav(active) {
    const items = MZ.NAV.map((it) => '<a class="nv' + (it[0] === active ? " on" : "") + '" href="/?p=' + it[0] + '">' + it[1] + "</a>").join("");
    return '<header class="nav bar">'
      + '<div class="bar-full">'
      + '<a class="brand" href="/?p=home"><i class="brand-sq"></i>卡兹大陆</a>'
      + '<nav class="nv-list">' + items + "</nav>"
      + '<div class="nav-r">'
      + '<button type="button" class="icon-btn" aria-label="全局搜索">' + ic.search + "</button>"
      + '<a class="pill-btn pri sm" data-deck-new href="/?p=decks&new=1">新建卡组</a>'
      + '<button type="button" class="icon-btn" data-bar-toggle aria-label="收起顶栏">' + ic.up + "</button>"
      + "</div></div>"
      + '<div class="bar-mini">'
      + '<a class="brand" href="/?p=home"><i class="brand-sq"></i>卡兹大陆</a>'
      + '<span class="bar-note">顶栏已收起</span>'
      + '<span class="sp"></span>'
      + '<button type="button" class="bar-expand" data-bar-toggle aria-label="展开顶栏">' + ic.down + "<span>展开顶栏</span></button>"
      + "</div></header>";
  }
  function shell(active, inner, cls) {
    return '<div class="app">' + nav(active) + '<main class="page ' + (cls || "") + '">' + inner + "</main></div>";
  }

  function toolrow(title, note, ph, cls) {
    return '<div class="toolrow"><div class="tl"><h1' + (cls ? ' class="' + cls + '"' : "") + ">" + title + '</h1><span class="tnote">' + note + "</span></div></div>";
  }

  /* 卡牌库默认网格：选中的卡置顶，其余保持费用 / 名称排序 */
  const defaultGrid = () => [MZ.detailCard].concat(MZ.grid.filter((c) => c.id !== MZ.detailCard.id));

  window.SCENES = {

    /* ==================== home（窗口滚动，顶栏 sticky 可收起） ==================== */
    home() {
      const dc = MZ.detailCard;
      const rel3 = ["T-34-85", "喀秋莎", "M4 谢尔曼"].map((n) => MZ.byName(n)).filter(Boolean);

      const hdeck = (d, flip) => '<a class="hdeck' + (flip ? " flip" : "") + '" href="/?p=decks">'
        + (flip ? '<span class="htag">最近编辑</span>' : "")
        + '<span class="hicons">' + NI(d.main, flip) + NI(d.ally, flip) + "</span>"
        + '<b class="hname">' + esc(d.name) + "</b>"
        + '<span class="hrow"><span class="hcnt">' + d.cards + ' <i>/ ' + d.cap + '</i></span><span class="hupd">' + d.updated + "</span></span></a>";
      const tiles = hdeck(MZ.decks[0], true)
        + MZ.decks.slice(1).map((d) => hdeck(d, false)).join("")
        + '<a class="hdeck new" data-deck-new href="/?p=decks&new=1"><span class="hplus">' + ic.plus + '</span><b class="hname">新建卡组</b><span class="hupd">空白或从代码导入</span></a>';

      const nat = MZ.meta.nation;
      const natRows = MZ.MAJORS.map((n) => [MZ.short(n), nat[n]]);
      const rest = MZ.MINORS.reduce((a, n) => a + nat[n], 0) + nat["11中立"];
      natRows.push(["其余 6 国", rest]);
      const typeRows0 = Object.keys(MZ.meta.type).map((k) => [k.replace(/单位$/, ""), MZ.meta.type[k]]).sort((a, b) => b[1] - a[1]);
      const typeRest = typeRows0.slice(5).reduce((a, r) => a + r[1], 0);
      const typeRows = typeRows0.slice(0, 5).concat([["其余 " + (typeRows0.length - 5) + " 类", typeRest]]);
      const rarRows = Object.keys(MZ.meta.rarity).map((k) => [k, MZ.meta.rarity[k]]).sort((a, b) => b[1] - a[1]);
      const ovcard = (title, total, rows) => {
        const max = Math.max.apply(null, rows.map((r) => r[1]));
        return '<article class="ovcard"><header><b>' + title + '</b><span>' + total + "</span></header>"
          + rows.map((r) => '<div class="ovrow"><span class="ovname">' + r[0] + '</span><span class="ovbar"><i style="width:' + Math.max(6, Math.round(r[1] / max * 100)) + '%"></i></span><b>' + fmt(r[1]) + "</b></div>").join("")
          + "</article>";
      };

      return '<div class="app">' + nav("")
        /* 首屏 */
        + '<section class="hero"><div class="hero-in">'
        + '<div class="hero-copy">'
        + "<h1>资料、卡组、测算，<br>都留在本机。</h1>"
        + '<p class="lead">「卡兹大陆」是装在这台电脑里的 KARDS 资料库与卡组工作台：检索官方卡牌、整理卡组、测算起手，全程离线。</p>'
        + '<div class="qrow"><span class="qlab">快捷词</span>' + ["T-34-85", "喀秋莎", "战争生产", "反制"].map((w) => '<button class="qchip">' + w + "</button>").join("") + "</div>"
        + '<div class="badges"><span class="badge">本地离线</span><span class="badge">官方库 v54</span><span class="badge">' + fmt(1646) + " 张卡牌</span></div>"
        + "</div>"
        + '<div class="hero-vis">'
        + '<img class="hero-back" src="' + MZ.im(dc, true) + '" alt="' + esc(dc.name) + '">'
        + '<div class="converter">'
        + '<div class="cv-zone"><div class="cv-lab"><b>检索卡牌</b><kbd>Ctrl K</kbd></div>'
        + '<input class="cv-in" placeholder="搜索卡名 / 英文 / 卡牌文本">'
        + '<div class="cv-sel"><button class="sel">国家<i>▾</i></button><button class="sel">费用<i>▾</i></button></div></div>'
        + '<button class="cv-go" aria-label="检索">' + ic.arrow + "</button>"
        + '<div class="cv-zone res"><div class="cv-lab"><b>结果预览</b><span>' + rel3.length + " 张</span></div>"
        + '<div class="cv-thumbs">' + rel3.map((c) => '<img src="' + c.t + '" alt="' + esc(c.name) + '">').join("") + "</div></div>"
        + "</div></div></div></section>"
        /* 我的卡组（白色带） */
        + '<section class="band wband"><div class="band-in">'
        + '<div class="bhead"><h2>我的卡组</h2><span class="bnote">7 套 · 上次编辑 12-07</span></div>'
        + '<div class="hdecks">' + tiles + "</div>"
        + "</div></section>"
        /* 今日一卡 + 继续上次 + 最近动态 */
        + '<section class="band"><div class="band-in cols">'
        + '<article class="today">'
        + '<img class="t-img" src="' + MZ.im(dc, true) + '" alt="' + esc(dc.name) + '">'
        + '<div class="t-body"><span class="eyebrow">今日一卡 · 12-08</span>'
        + "<h3>" + esc(dc.name) + "</h3>"
        + '<span class="t-meta">' + esc(dc.nationName) + " · " + esc(dc.typeName) + " · " + dc.cost + " 费 · " + esc(dc.rarity) + "</span>"
        + '<p class="t-text">' + esc(dc.text) + "</p>"
        + '<div class="t-act"><button class="pill-btn pri">加入卡组</button><a class="pill-btn ghost" href="/?p=cards">看详情</a><button class="pill-btn sage">送入白板</button></div>'
        + "</div></article>"
        + '<article class="wcard"><h4>继续上次</h4>'
        + MZ.recent.map((r) => '<a class="rx-row" href="/?p=' + r[3] + '"><span class="rtag">' + r[0] + '</span><span class="rname">' + esc(r[1]) + '</span><span class="rtime">' + r[2] + "</span></a>").join("")
        + '<a class="rx-row" href="/?p=cards"><span class="rtag">卡牌</span><span class="rname">上次打开的卡牌：' + esc(dc.name) + '</span><span class="rtime">昨日 21:20</span></a>'
        + "</article>"
        + '<article class="wcard"><h4>最近动态</h4>'
        + MZ.activity.map((a) => '<div class="ax-row"><span class="atime">' + a[0] + '</span><span class="atext">' + esc(a[1]) + "</span></div>").join("")
        + "</article>"
        + "</div></section>"
        /* 统计带 + 资料库概览 */
        + '<section class="band"><div class="band-in">'
        + '<div class="bigstats">'
        + [["1,646", "卡牌"], ["382", "卡牌关系"], ["7", "卡组"], ["15", "总部"]].map((s) => '<div class="bstat"><b>' + s[0] + "</b><span>" + s[1] + "</span></div>").join("")
        + "</div>"
        + '<div class="ovhead"><span class="eyebrow2">资料库概览</span><span class="bnote">官方库 v54 · 全部为本地已索引数据</span></div>'
        + '<div class="ovgrid">'
        + ovcard("国家", "11 国", natRows)
        + ovcard("类型", "7 类", typeRows)
        + ovcard("稀有度", "4 档", rarRows)
        + "</div></div></section>"
        /* 测评白板 */
        + '<section class="band"><div class="band-in">'
        + '<div class="bhead"><h2>测评白板</h2><span class="bnote">3 块白板 · 对象自由摆放</span></div>'
        + '<div class="brow">'
        + MZ.boards.map((b, i) => '<a class="bcard' + (i === 0 ? " on" : "") + '" href="/?p=boards"><b>' + esc(b.name) + '</b><span class="bc-n">' + b.cards + ' 个对象</span><span class="bc-u">更新于 ' + b.updated + "</span></a>").join("")
        + "</div>"
        + "</div></section>"
        /* 页脚（导入 / 导出统一收在设置页） */
        + '<footer class="hfoot"><div class="foot-in">'
        + '<div class="foot-brand"><i class="brand-sq"></i><b>卡兹大陆</b><span>本地离线运行 · 不连接网络</span></div>'
        + "<p>官方库 v54 · " + fmt(1646) + " 张卡牌 · 数据完整保留在这台电脑上</p>"
        + "</div></footer>"
        + "</div>";
    },

    /* ==================== cards（筛选 v2 + 放大浮层；filter=1 为已选状态） ==================== */
    cards() {
      const on = MZ.param("filter") ? MZ.FILTERED : null;
      const list = on ? on.list : defaultGrid();
      let grid = MZ.frag.grid(list);
      const marker = '<figure class="kz-card"';
      const p0 = grid.indexOf(marker);
      grid = grid.slice(0, p0) + '<figure class="kz-card kz-sel"' + grid.slice(p0 + marker.length);
      const inner = '<aside class="rail filters">' + MZ.frag.filters2(on) + "</aside>"
        + '<section class="mid">'
        + MZ.frag.activeFilters()
        + '<div class="gridwrap" data-scroll>' + grid + "</div></section>"
        + '<aside class="rail-r dr" data-scroll><div class="detail-card">' + MZ.frag.detail(MZ.detailCard) + "</div></aside>"
        + MZ.frag.lightbox(MZ.detailCard);
      return shell("cards", inner, "cards-page");
    },

    /* ==================== decks（页头筛选 + 卡组卡 + 新建 / 封面浮层） ==================== */
    decks() {
      const inner = '<div class="toolrow"><div class="tl"><h1>卡组库</h1>' + MZ.frag.deckFilterBtn()
        + '<span class="tnote">点击卡组查看操作</span></div>'
        + '<span class="kz-dfcount" data-df-count>7 / 7 套</span></div>'
        + '<div class="deckarea" data-scroll>' + MZ.frag.deckCards() + "</div>"
        + MZ.frag.deckFilterPanel() + MZ.frag.deckNew() + MZ.frag.deckCover();
      return shell("decks", inner, "decks-page");
    },

    /* ==================== deck-edit（候选筛选 = 同一套组件，去掉视图组） ==================== */
    "deck-edit"() {
      const d = MZ.sampleDeck;
      const lines = d.lines;
      const total = lines.reduce((a, l) => a + l.n, 0);
      const units = lines.filter((l) => /单位$/.test(l.type)).reduce((a, l) => a + l.n, 0);
      const avg = (lines.reduce((a, l) => a + l.cost * l.n, 0) / total).toFixed(1);
      const inner = '<aside class="rail filters">' + MZ.frag.filters2({ view: false }) + "</aside>"
        + '<section class="mid">' + toolrow(esc(d.name), MZ.short(d.main) + " + " + MZ.short(d.ally) + " · 候选 28 张", "h-soft")
        + '<div class="candwrap" data-scroll>' + MZ.frag.candidates(MZ.pick({ nation: "04苏联" }).slice(0, 28)) + "</div></section>"
        + '<aside class="rail-r lr"><div class="list-card">'
        + '<div class="lhead"><h2>卡组清单</h2><span class="lcnt">' + total + " <i>/ 40</i></span></div>"
        + '<div class="lines-scroll" data-scroll>' + MZ.frag.deckLines() + "</div>"
        + '<div class="lstats"><span>单位 <b>' + units + "</b></span><span>指令 <b>" + (total - units) + "</b></span><span>均费 <b>" + avg + "</b></span><span>" + lines.length + " 种</span></div>"
        + '<button class="pill-btn pri wide">保存并导出</button>'
        + "</div></aside>";
      return shell("decks", inner, "edit-page");
    },

    /* ==================== boards ==================== */
    boards() {
      const tabs = MZ.boards.map((b, i) => '<button class="tpill' + (i === 0 ? " on" : "") + '">' + esc(b.name) + "</button>").join("")
        + '<button class="tpill add">' + ic.plus + "新建白板</button>";
      const obj = (t, on) => '<button class="obtn' + (on ? " on" : "") + '">' + t + "</button>";
      // 右侧补一张卡 + 一张便签，平衡构图（插在连线 SVG 之前，坐标系与片段一致）
      const spit = MZ.byName("喷火 Mk IIa") || MZ.cards.find((c) => /喷火/.test(c.name));
      const extra = spit ? '<figure class="kz-bc" style="left:79%;top:20%;width:176px;transform:rotate(2deg)"><img src="' + MZ.im(spit, true) + '" alt="' + esc(spit.name) + '"></figure>'
        + '<div class="kz-note" style="left:79%;top:60%;--note:#F8D8B4"><b>备选</b><p>喷火 Mk IIa 2 费战斗机，可作 5 费交换的备选。</p></div>' : "";
      let board = MZ.frag.board();
      const at = board.indexOf('<svg class="kz-links"');
      board = at > 0 ? board.slice(0, at) + extra + board.slice(at) : board + extra;
      const inner = '<div class="bbar">'
        + '<div class="tabs">' + tabs + "</div>"
        + '<div class="bacts"><button class="pill-btn pri">添加卡牌</button><button class="pill-btn ghost">添加便签</button><button class="pill-btn ghost">导出图片</button></div></div>'
        + '<div class="bbody">'
        + '<aside class="brail" data-scroll>'
        + "<section><h5>对象</h5><div class=\"obj-grid\">" + obj("卡牌", 1) + obj("便签") + obj("连线") + obj("文本") + "</div></section>"
        + '<section><h5>着色</h5><div class="dots"><i class="dot on c-ink"></i><i class="dot c-lime"></i><i class="dot c-warn"></i><i class="dot c-peach"></i><i class="dot c-cyan"></i></div></section>'
        + '<section><h5>视图</h5><div class="zoom"><button>−</button><b>100%</b><button>+</button></div><button class="obtn wide">适应屏幕</button></section>'
        + '<p class="bhint">拖动对象自由摆放；选中卡牌后可以连线、写便签，整板可导出图片。</p>'
        + "</aside>"
        + '<div class="bcanvas">' + board + "</div>"
        + "</div>";
      return shell("boards", inner, "boards-page");
    },

    /* ==================== analysis ==================== */
    analysis() {
      const rows = MZ.decks.map((d, i) => '<div class="adrow' + (i === 0 ? " on" : "") + '">' + NI(d.main, false) + '<span class="adn">' + esc(d.name) + '</span><span class="adc">' + d.cards + "/" + d.cap + "</span></div>").join("");
      const inner = '<aside class="rail ana-deck"><div class="wcard tall"><h4>分析对象</h4>'
        + '<div class="adlist" data-scroll>' + rows + "</div>"
        + '<button class="pill-btn pri wide">选择其他卡组</button>'
        + "</div></aside>"
        + '<section class="midp"><div class="params-card" data-scroll>' + MZ.frag.anParams() + "</div></section>"
        + '<section class="kpiwrap" data-scroll>' + MZ.frag.kpis() + "</section>";
      return shell("analysis", inner, "ana-page");
    },

    /* ==================== diy（画布预览 = 表单里的测试 T-34） ==================== */
    diy() {
      const dc = MZ.detailCard;
      const inner = '<aside class="rail diy-form" data-diy="left"><div class="wcard scroll" data-scroll>' + MZ.frag.diyForm() + "</div></aside>"
        + '<section class="mid-work"><div class="work-card">'
        + '<div class="wbar"><div class="wseg"><button class="on">正面</button><button>背面</button></div>'
        + '<span class="wnote">1000 × 1404 · 导出 PNG</span>'
        + '<div class="wtools"><button class="tpill">网格</button><div class="zoom sm"><button>−</button><b>62%</b><button>+</button></div></div></div>'
        + '<div class="wcanvas"><figure class="art"><img src="' + MZ.im(dc, true) + '" alt="' + esc(dc.name) + '"></figure>'
        + '<div class="wcap">测试 T-34 · v2 · 导入码 202612062100PETP</div></div>'
        + "</div></section>"
        + '<aside class="rail diy-side" data-diy="right"><div class="wcard scroll" data-scroll>' + iconK(MZ.frag.diySide()).replace("sov_k.png", "sov_w.png") + "</div></aside>";
      return shell("diy", inner, "diy-page");
    },

    /* ==================== settings ==================== */
    settings() {
      let s = MZ.frag.settings();
      s = s.replace('<button class="kz-scheme on">', '<button class="kz-scheme">');
      s = s.replace('<button class="kz-scheme"><i class="kz-sw sD">', '<button class="kz-scheme on"><i class="kz-sw sD">');
      // 两栏网格打包：顶栏 | 导入与导出 同排，DIY 上限 | 导出与删除 同排，数据与备份通栏
      const parts = s.split("</section>");
      const ioIdx = parts.findIndex((p) => p.indexOf("data-io") >= 0);
      const exportIdx = parts.findIndex((p) => p.indexOf("<h2>导出与删除") >= 0);
      const diyIdx = parts.findIndex((p) => p.indexOf("<h2>DIY 上限") >= 0);
      if (ioIdx >= 0 && exportIdx === ioIdx + 1 && diyIdx === exportIdx + 1) {
        parts[ioIdx] = parts[ioIdx].replace(" wide kz-io", " kz-io"); // 导入与导出改半宽
        const exp = parts.splice(exportIdx, 1)[0]; // 导出与删除挪到 DIY 上限后面
        parts.splice(exportIdx, 0, exp);
      }
      s = parts.join("</section>");
      return shell("settings", '<div class="setwrap" data-scroll>' + s + "</div>", "settings-page");
    }
  };

  /* ---------- 页面各自的挂载逻辑 ---------- */
  window.MOUNT = {
    // M8 记忆点：今日一卡随鼠标轻微 3D 倾斜（弹性回中）
    home(body) {
      const t = body.querySelector(".today");
      if (!t) return;
      t.addEventListener("mousemove", (e) => {
        const r = t.getBoundingClientRect();
        const dx = (e.clientX - r.left) / r.width - 0.5;
        const dy = (e.clientY - r.top) / r.height - 0.5;
        t.style.setProperty("--ry", (dx * 6).toFixed(2) + "deg");
        t.style.setProperty("--rx", (-dy * 4).toFixed(2) + "deg");
      });
      t.addEventListener("mouseleave", () => {
        t.style.setProperty("--ry", "0deg");
        t.style.setProperty("--rx", "0deg");
      });
    },
    // 卡组卡的操作按钮接到对应页面（编辑卡组 / 数据分析）；换封面时给新封面一个淡入
    decks(body) {
      body.querySelectorAll(".kz-dc-acts").forEach((acts) => {
        acts.addEventListener("click", (e) => {
          const b = e.target.closest(".kz-btn");
          if (!b) return;
          if (b.textContent === "编辑卡组") location.href = "/?p=deck-edit";
          else if (b.textContent === "数据分析") location.href = "/?p=analysis";
        });
      });
      const mo = new MutationObserver((muts) => {
        muts.forEach((m) => {
          const img = m.target;
          img.classList.remove("cv-fade");
          void img.offsetWidth;
          img.classList.add("cv-fade");
          img.addEventListener("animationend", () => img.classList.remove("cv-fade"), { once: true });
        });
      });
      body.querySelectorAll(".kz-dc-art img").forEach((img) => mo.observe(img, { attributes: true, attributeFilter: ["src"] }));
    }
  };
})();
