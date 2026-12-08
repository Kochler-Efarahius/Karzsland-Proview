// scenes.js —— E · 棱镜 · 第二轮：可交互页面（带线的规格纸）
// 契约：[data-bar-toggle] [data-scroll] [data-zoom] [data-lightbox] [data-deck-new] [data-overlay] [data-deck-card]
(function () {
  "use strict";
  const MZ = window.MZ;
  const esc = MZ.esc;

  /* ---------- 小工具 ---------- */
  const pill = (label, mod) => `<button class="pill${mod ? " " + mod : ""}">${label}</button>`;
  const apill = (label, mod, href) => `<a class="pill${mod ? " " + mod : ""}" href="${href}">${label}</a>`;
  const ic = (d) => `<span class="ic"><svg viewBox="0 0 16 16">${d}</svg></span>`;
  const ICONS = {
    clock: '<circle cx="8" cy="8" r="6.2"/><path d="M8 4.6V8l2.3 1.7"/>',
    stack: '<rect x="2.5" y="2.5" width="8" height="8" rx="1"/><rect x="5.5" y="5.5" width="8" height="8" rx="1"/>',
    board: '<rect x="2.5" y="2.5" width="11" height="11" rx="1"/><path d="M2.5 6.5h11M6.5 6.5v7"/>',
    chart: '<path d="M3 13V8M7 13V4.5M11 13V6.5M2 13.5h12"/>'
  };
  // 国家徽标统一换黑色线稿版（彩色版在浅底上发灰，澳新为深色块）
  const kIcons = (html) => html.replace(/img\/n\/([a-z]+)\.png/g, "img/n/$1_k.png");
  const bucket = (v, max) => "b" + Math.max(1, Math.round(v / max * 10));

  // 外壳：顶栏（可收起成 32px 细条，两组内容叠在同一格子里交叉淡入淡出；无悬浮把手）
  const shell = (scene, inner) => `<header class="bar">
    <div class="bar-full">
      <a class="brand" href="/?p=home"><i class="mark"></i>卡兹大陆</a>
      <nav class="nav-links">${MZ.NAV.map(([k, l]) => `<a class="nav-link${k === scene ? " on" : ""}" href="/?p=${k}">${l}</a>`).join("")}</nav>
      <span class="sp"></span>
      <a class="pill sm pri" data-deck-new href="/?p=decks&amp;new=1">新建卡组</a>
      <button type="button" class="pill sm bar-tg" data-bar-toggle aria-label="收起顶栏">收起 ▴</button>
    </div>
    <div class="bar-mini">
      <i class="mark"></i><b class="brand brand-mini">卡兹大陆</b>
      <span class="sp"></span>
      <button type="button" class="pill sm bar-expand" data-bar-toggle aria-label="展开顶栏">展开顶栏 ▾</button>
    </div>
  </header>` + inner;

  const stage = (body) => `<main class="stage">${body}</main>`;

  /* ============================================================
     home —— 首屏规格纸 + 酒红 / 松绿章节 + 棱镜收尾 + 玻璃页脚
     （第二轮：删掉卡图墙；入口尽量带链接；顶栏 sticky 可收起）
     ============================================================ */
  function home() {
    const dc = MZ.detailCard;
    const strip = `<section class="strip">
      ${[["1,646", "张卡牌 · CARDS"], ["382", "条关系 · RELATIONS"], [String(MZ.decks.length), "套卡组 · DECKS"], ["15", "个总部 · HQ"]]
        .map(([n, u]) => `<div><b class="num">${n}</b><span class="eyebrow">${u}</span></div>`).join("")}
    </section>`;

    const hero = `<section class="hero">
      <section class="hero-cell">
        <p class="eyebrow">本地 · 离线 · KARSENAL V54</p>
        <h1>卡牌资料库<br>卡组工作台</h1>
        <p class="lead">官方库 v54，1,646 张卡牌与 382 条关系全部存于本机；检索、组卡、测评、分析与 DIY 无需联网。</p>
        <div class="hero-cta">${apill("进入卡牌库", "pri lg", "/?p=cards")}${apill("新建卡组", "lg", "/?p=decks&amp;new=1")}</div>
      </section>
      <section class="hero-prism prism">
        <i></i><i></i><i></i><i></i>
        <div class="glass"><div class="glass-in">
          <div class="showtabs">${["概览", "卡组", "分析", "白板"].map((t, i) => `<button class="showtab${i ? "" : " on"}">${t}</button>`).join("")}</div>
          <div class="today">
            <img src="${MZ.im(dc, true)}" alt="${esc(dc.name)}">
            <div class="today-in">
              <p class="eyebrow">${esc(dc.nationName)} · ${esc(dc.typeName)} · ${esc(dc.series)} · ${esc(dc.rarity)}</p>
              <h3>今日一卡 · ${esc(dc.name)}</h3>
              <p class="rule">${esc(dc.text)}</p>
              <div class="row">${apill("看详情", "pri sm", "/?p=cards")}${apill("送入白板", "sm", "/?p=boards")}</div>
            </div>
          </div>
        </div></div>
      </section>
    </section>`;

    const deckRows = MZ.decks.map((d) => `<a class="lrow" href="/?p=decks"><img src="${MZ.icon(d.main, "_k")}" alt=""><b>${esc(d.name)}</b>
      <span class="mut">+ ${esc(MZ.short(d.ally))}</span><span class="sp"></span>
      <span class="cnt num">${d.cards} / ${d.cap}</span><span class="time">${d.updated}</span></a>`).join("");
    const recent = MZ.recent.concat([
      ["卡牌", "T-34-85", "查看于 12-07 20:15", "cards"],
      ["筛选", "苏联 · 坦克 · 金卡", "12-07 19:42", "cards"]
    ]);
    const recentRows = recent.map(([t, name, time, scene]) => `<a class="lrow" href="/?p=${scene}"><i class="tag">${t}</i><b>${esc(name)}</b>
      <span class="sp"></span><span class="time">${time}</span></a>`).join("");
    const boards = MZ.boards.concat([
      { name: "美英空线推演", cards: 8, updated: "12-04" },
      { name: "金卡对位笔记", cards: 5, updated: "12-02" }
    ]);
    const boardRows = boards.map((b) => `<a class="lrow" href="/?p=boards">${ic(ICONS.board)}<b>${esc(b.name)}</b>
      <span class="sp"></span><span class="mut">${b.cards} 个对象</span><span class="time">${b.updated}</span></a>`).join("");
    const nat = MZ.facets.nation.slice(0, 5);
    const natMax = Math.max(...nat.map((n) => n.count));
    const typ = Object.entries(MZ.meta.type);
    const typMax = Math.max(...typ.map((t) => t[1]));
    const rar = Object.entries(MZ.meta.rarity);
    const rarMax = Math.max(...rar.map((r) => r[1]));
    const bar = (v, max) => `<i class="${bucket(v, max)}"></i>`;
    const overview = `
      <div class="ov"><span class="eyebrow">国家</span><span class="seg-bar">${nat.map((n) => bar(n.count, natMax)).join("")}</span><span class="cnt num">11 类</span></div>
      <div class="ov"><span class="eyebrow">类型</span><span class="seg-bar">${typ.map(([k, v]) => bar(v, typMax)).join("")}</span><span class="cnt num">7 类</span></div>
      <div class="ov"><span class="eyebrow">稀有度</span><span class="seg-bar">${rar.map(([k, v]) => bar(v, rarMax)).join("")}</span><span class="cnt num">4 级</span></div>`;

    const duo = `<section class="duo">
      <section><div class="cell-h">${ic(ICONS.clock)}<h3>继续上次</h3><span class="note">5 个最近打开的文件</span></div>${recentRows}</section>
      <section><div class="cell-h">${ic(ICONS.stack)}<h3>我的卡组</h3><span class="note">${MZ.decks.length} 套 · 新建卡组 ›</span></div>${deckRows}</section>
      <section><div class="cell-h">${ic(ICONS.board)}<h3>测评白板</h3><span class="note">5 块白板</span></div>${boardRows}</section>
      <section><div class="cell-h">${ic(ICONS.chart)}<h3>资料库概览</h3><span class="note">官方库 v54 · 细条按真实计数</span></div>${overview}</section>
    </section>`;

    const picks = MZ.decks.filter((d, i) => i % 2 === 0).slice(0, 3); // 卡组不足时有多少显示多少
    const wineCells = picks.map((d) => {
      const pool = MZ.pick({ nation: d.main, unit: true });
      const c = pool[Math.floor(pool.length * 0.62)] || pool[0];
      return `<div class="wcell"><img src="${c.t}" alt="${esc(c.name)}">
        <div class="w-in"><b>${esc(d.name)}</b>
          <span class="w-meta"><img src="${MZ.icon(d.main, "_w")}" alt="">${esc(MZ.short(d.main))}<img src="${MZ.icon(d.ally, "_w")}" alt="">${esc(MZ.short(d.ally))} · ${d.cards} / ${d.cap}</span>
          ${apill("打开卡组", "wine sm", "/?p=decks")}
        </div></div>`;
    }).join("");
    const wine = picks.length ? `<section class="ch wine dots">
      <div class="ch-head"><span class="eyebrow">精选推荐 · PICKS</span><h2>我的卡组</h2></div>
      <div class="ch-cells">${wineCells}</div>
    </section>` : ""; // 没有卡组时精选区整块不显示

    const pine = `<section class="ch pine">
      <div class="pine-cells">
        <div><span class="eyebrow">DATABASE · 官方库 V54</span><h2>资料库</h2>
          <p class="p-note">国家、类型、稀有度计数均为真实数据，可点进对应筛选。</p></div>
        <div class="stat"><b class="num">1,646</b><span>张卡牌</span></div>
        <div class="stat"><b class="num">382</b><span>条关系</span></div>
        <div class="stat"><b class="num">15</b><span>个总部</span></div>
      </div>
    </section>`;

    const closing = `<section class="closing">
      <div class="prism-bg prism soft"><i></i><i></i><i></i><i></i></div>
      <div class="close-in">
        <span class="q-big"><input placeholder="搜索卡名、英文或卡牌文本…">${apill("搜索", "pri", "/?p=cards")}</span>
        <div class="quick"><span class="eyebrow">快捷词</span>
          ${["T-34-85", "喀秋莎", "B-17 飞行堡垒", "5 费坦克", "金卡指令"].map((w) => `<button class="pill sm noarrow">${w}</button>`).join("")}
        </div>
      </div>
    </section>`;

    const footer = `<footer class="foot"><div class="foot-glass">
      <div class="foot-cols">
        <div><h5>产物 Outputs</h5><a>卡组代码</a><a>卡组图片</a><a>DIY PNG</a><a>官方库更新包</a></div>
        <div><h5>快捷键 Keys</h5><a>Ctrl K · 全局搜索</a><a>N · 新建卡组</a><a>W · 白板便签</a></div>
        <div><h5>数据版本 Data</h5><a>官方库 v54</a><a>1,646 张 · 382 条</a><a>更新于 12-06</a></div>
        <div><h5>关于 About</h5><a>本地离线运行</a><a>无网络依赖</a><a>样机 · 方案 E 棱镜</a></div>
      </div>
      <div class="foot-brand"><i class="mark"></i><b>卡兹大陆</b><span>本地离线运行 · 无网络依赖</span>
        <span class="sp"></span><span>样机 · 方案 E 棱镜</span></div>
    </div></footer>`;

    return shell("home", `<div class="page">${strip}${hero}${duo}${wine}${pine}${closing}${footer}</div>`);
  }

  /* ============================================================
     cards —— 卡牌库（筛选 v2 / 网格 / 详情托盘 + 放大浮层）
     ?filter=1 时为「筛选已生效」状态（苏联 + 单位；顶栏收起由工具触发）
     ============================================================ */
  function cards() {
    const on = MZ.param("filter") ? MZ.FILTERED : null;
    const list = on ? on.list : [MZ.detailCard].concat(MZ.grid);
    return shell("cards", stage(`
      <div class="sheet">
        <aside class="col">${MZ.frag.filters2(on)}</aside>
        <section class="col">
          ${MZ.frag.activeFilters()}
          <div class="gridwrap" data-scroll>${MZ.frag.grid(list)}</div>
        </section>
        <aside class="col pad"><div class="tray" data-scroll>${MZ.frag.detail(MZ.detailCard)}</div></aside>
      </div>` + MZ.frag.lightbox(MZ.detailCard)));
  }

  /* ============================================================
     decks —— 卡组库（卡牌比例的卡组卡，点击向下伸展操作；
     新建卡组浮层叠在本页；页底操作条已删除）
     ============================================================ */
  function decks() {
    return shell("decks", stage(`<div class="sheet"><section class="col"><div class="dk">
      <div class="dk-head"><span class="eyebrow">DECKS · ${MZ.decks.length} 套</span><h2>卡组库</h2>
        ${MZ.frag.deckFilterBtn()}
        <span class="mut">点击卡组查看操作</span><span class="sp"></span>
        <span class="kz-dfcount num" data-df-count>7 / 7 套</span></div>
      <div class="dcwrap" data-scroll>${MZ.frag.deckCards()}</div>
    </div></section></div>${MZ.frag.deckFilterPanel()}${MZ.frag.deckNew()}${MZ.frag.deckCover()}`));
  }

  /* ============================================================
     deck-edit —— 卡组编辑器（筛选 v2 / 候选卡 / 卡组清单）
     ============================================================ */
  function deckEdit() {
    const cands = MZ.frag.candidates(MZ.pick({ nation: "04苏联" }).slice(0, 35));
    const curve = MZ.curve();
    const cmax = Math.max(...curve);
    const mini = curve.map((v) => `<i class="${"h" + Math.max(1, Math.round(v / cmax * 11))}"></i>`).join("");
    return shell("decks", stage(`<div class="sheet">
      <aside class="col">${MZ.frag.filters2({ view: false })}</aside>
      <section class="col">
        <div class="mid-h"><span class="eyebrow">候选 · 苏联</span><span class="mut num">35 张</span><span class="sp"></span>
          ${pill("紧凑列表", "sm")}</div>
        <div class="candswrap" data-scroll>${cands}</div>
      </section>
      <aside class="col">
        <div class="deckpan">
          <div class="pan-h"><b>卡组清单</b><span class="sp"></span><span class="cnt num">39 / 40</span>${pill("费用曲线", "sm")}</div>
          <div class="pan-sub"><span class="eyebrow">苏美 · 钢铁洪流 · 17 种</span><span class="sp"></span><span class="curve-mini">${mini}</span></div>
          <div class="kz-lines" data-scroll>${MZ.frag.deckLines()}</div>
          <div class="pan-f">${pill("存为副本", "sm")}${pill("保存并导出", "pri block")}</div>
        </div>
      </aside>
    </div>`));
  }

  /* ============================================================
     boards —— 测评白板（格子标签 / 工具栏 + 对象 + 检查器 / 画布）
     ============================================================ */
  function boards() {
    const bcards = ["T-34-85", "M4 谢尔曼", "喀秋莎", "B-17 飞行堡垒"].map((n) => MZ.byName(n)).filter(Boolean);
    const cardRow = (c, i) => `<div class="objrow${i === 0 ? " on" : ""}"><img src="${c.t}" alt="">
      <span class="obj-in"><b>${esc(c.name)}</b><span class="num">K ${c.cost} · ${esc(c.nationName)} · ${esc(c.typeName)}</span></span>
      <i class="tag">卡牌</i></div>`;
    const objRows = bcards.map(cardRow).join("")
      + `<div class="objrow"><span class="dot dot-a"></span><span class="obj-in"><b>便签 · 第 5 回合</b><span>T-34-85 换 谢尔曼 + 1 费</span></span><i class="tag">便签</i></div>
         <div class="objrow"><span class="dot dot-b"></span><span class="obj-in"><b>结论 · 先手 5 费</b><span>反制留给 B-17</span></span><i class="tag">便签</i></div>`;
    const t34 = bcards[0];
    const insp = `<div class="insp">
      <span class="eyebrow">选中对象 · INSPECTOR</span>
      <div class="insp-obj"><img src="${t34.t}" alt=""><span><b>${esc(t34.name)}</b><span class="mut num">K ${t34.cost} · ${esc(t34.nationName)} · ${esc(t34.rarity)}</span></span></div>
      <div class="insp-r"><span>位置</span><span class="num">8% / 10%</span></div>
      <div class="insp-r"><span>旋转</span><span class="num">-2°</span></div>
      <div class="insp-r"><span>尺寸</span><span class="num">210 × 295</span></div>
    </div>`;
    return shell("boards", stage(`
      <div class="tabs">
        ${["全部", "苏美对局复盘", "待测评 · 新卡", "苏德 5 费交换"].map((t, i) => `<button class="tab${i === 1 ? " on" : ""}">${t}</button>`).join("")}
        <div class="qwrap ops">${pill("添加卡牌", "sm")}${pill("导出图片", "sm")}${pill("保存", "sm pri")}</div>
      </div>
      <div class="sheet">
        <aside class="col"><div class="toolrail" data-scroll>
          <span class="eyebrow gap">工具 TOOLS</span>
          <div class="tools">${["选择", "卡牌", "便签", "连线", "文字", "框选"].map((t, i) => `<button class="tool${i === 0 ? " on" : ""}">${t}</button>`).join("")}</div>
          <span class="eyebrow gap">对象 6</span>
          <div>${objRows}</div>
          ${insp}
        </div></aside>
        <section class="col">
          <div class="boardcell"><div class="boardwrap">${MZ.frag.board().replace(/width:176px/g, "width:210px")}</div></div>
          <div class="boardfoot"><span>6 个对象 · 2 条便签 · 3 条连线</span><span class="sp"></span>
            <span>选中：T-34-85</span><span>自动保存 12-07 20:43</span></div>
        </section>
      </div>`));
  }

  /* ============================================================
     analysis —— 数据分析（卡组 / 参数 / KPI 两列）
     ============================================================ */
  function analysis() {
    const rows = MZ.decks.map((d, i) => `<div class="anrow${i === 0 ? " on" : ""}"><img src="${MZ.icon(d.main)}" alt="">
      <b>${esc(d.name)}</b><span class="cnt num">${d.cards} / ${d.cap}</span></div>`).join("");
    return shell("analysis", stage(`<div class="sheet">
      <aside class="col">
        <div class="anhead"><h5>卡组 DECKS</h5><span class="sp"></span><span class="mut num">${MZ.decks.length} 套</span></div>
        <div class="anlist" data-scroll>${rows}</div>
        <div class="an-foot">对比基准 · 先手 S6 = 25.68%</div>
      </aside>
      <section class="col">
        <div class="anhead"><h5>模型参数 PARAMS</h5><span class="sp"></span><span class="mut">${MZ.an.status.split(" · ")[0]}</span></div>
        <div class="anparams" data-scroll>${MZ.frag.anParams()}</div>
      </section>
      <aside class="col">
        <div class="anhead"><h5>指标 KPIS · F12 → F28</h5><span class="sp"></span>
          <span class="mut num">8 项</span>${pill("导出报告", "sm")}</div>
        <div class="kpis" data-scroll>${MZ.frag.kpis()}</div>
      </aside>
    </div>`));
  }

  /* ============================================================
     diy —— DIY 编辑器（表单 / 棱镜画布上的玻璃托盘 / 右栏）
     ============================================================ */
  function diy() {
    const dc = MZ.detailCard;
    return shell("diy", stage(`<div class="sheet">
      <aside class="col" data-diy="left"><div class="dform" data-scroll>${MZ.frag.diyForm()}</div></aside>
      <section class="col diycell">
        <div class="diytabs">
          ${["单位", "指令", "总部", "闪卡"].map((t, i) => `<button class="tab${i === 3 ? " on" : ""}">${t}</button>`).join("")}
          <div class="qwrap"><span class="eyebrow">编辑区</span>${pill("预览设置", "sm")}</div>
        </div>
        <div class="diycanvas prism soft">
          <i></i><i></i><i></i><i></i>
          <div class="traypos"><div class="glass"><div class="diytray">
            <img class="diycard" src="${MZ.im(dc, true)}" alt="${esc(dc.name)}">
            <div class="cap"><span class="eyebrow">测试 T-34 · 闪卡 · 苏联</span>${pill("换图", "sm")}</div>
          </div></div></div>
        </div>
      </section>
      <aside class="col" data-diy="right"><div class="dside" data-scroll>${kIcons(MZ.frag.diySide())}</div></aside>
    </div>`));
  }

  /* ============================================================
     settings —— 设置（米白大面板 + 细线行）
     ============================================================ */
  function settings() {
    return shell("settings", stage(`<div class="framecol padv">
      <div class="setpanel" data-scroll>${MZ.frag.settings()}</div>
    </div>`));
  }

  window.SCENES = { home, cards, decks, "deck-edit": deckEdit, boards, analysis, diy, settings };
  // 卡组卡入场序号（动效 M1 用）
  window.MOUNT = {
    decks(body) { body.querySelectorAll(".kz-dcards > .kz-dcard").forEach((el, i) => el.style.setProperty("--i", i)); }
  };
})();
