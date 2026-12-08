// scenes.js —— 方案 A · 黑白（Saint Laurent）· 第二轮可交互版
// 结构照 src/_smoke/ 的契约落地：可收起顶栏 + 流式外壳 + data-scroll 面板 + 两态弹层 + 可伸缩卡组卡。
// 视觉规则不变：全站 12px/16px 一档字号、400/700 两档字重、纯黑白、零圆角；拉丁/数字 .tr（大写 + .12em）。
window.SCENES = (function () {
  const MZ = window.MZ;
  const esc = MZ.esc;

  /* 纯文本里的拉丁 / 数字 run 包 .tr（只用于不含标签的字符串） */
  const T = (s) => String(s).replace(/[A-Za-z0-9][A-Za-z0-9.,:\/\-+%'×]*(?: [A-Za-z0-9][A-Za-z0-9.,:\/\-+%'×]*)*/g, (m) => '<i class="tr">' + m + "</i>");
  /* 片段 HTML 文本节点同样处理（跳过 textarea，SVG 片段不经过这里） */
  const tr = (html) => String(html).split(/(<textarea[\s\S]*?<\/textarea>)/g).map((seg, i) => i % 2 ? seg : seg.replace(/>([^<>]*[A-Za-z0-9][^<>]*)</g, (m, g) => ">" + T(g) + "<")).join("");
  /* 片段里的彩色国家徽标换黑白线稿（选中的苏联换 _w） */
  const bwIcons = (html) => String(html).replace(/img\/n\/(\w+)\.png/g, "img/n/$1_k.png").replace("img/n/sov_k.png", "img/n/sov_w.png");

  /* 外壳：可收起顶栏（第三轮：收起 = 32px 细条，bar-full / bar-mini 两组内容叠在同一格里交叉淡入淡出，
     不再有悬浮把手）。导航全是真链接；新建卡组在顶栏与卡组库虚卡各有一个入口。 */
  const shell = (scene, inner) => '<header class="hd bar">'
    + '<div class="bar-full"><nav>'
    + MZ.NAV.map((n) => '<a class="nv' + (n[0] === scene ? " on" : "") + '" href="/?p=' + n[0] + '">' + T(n[1]) + "</a>").join("")
    + '</nav><a class="hd-wm" href="/?p=home"><i class="tr">KARZSLAND</i><span>卡兹大陆</span></a>'
    + '<div class="hd-r"><a class="btn" data-deck-new href="/?p=decks&amp;new=1">新建卡组</a>'
    + '<button type="button" class="bar-toggle" data-bar-toggle aria-label="收起顶栏">收起 ▴</button></div></div>'
    + '<div class="bar-mini"><a class="hd-wm brand" href="/?p=home"><i class="tr">KARZSLAND</i><span>卡兹大陆</span></a><span class="hd-sp"></span>'
    + '<button type="button" class="bar-expand" data-bar-toggle aria-label="展开顶栏">展开顶栏 ▾</button></div></header>' + inner;

  return {
    /* ---------- home：四段（封面 / 今日一卡 / 索引 / 页脚），页面滚动 ---------- */
    home() {
      const tiger = MZ.byName("虎式坦克 E 型");
      const c = MZ.detailCard;
      return shell("home", '<main class="hm">'
        /* 段1 · 封面：灰度大图 + 身份 + 搜索行 + 两个文字链接 */
        + '<section class="cv"><div class="cv-img"><img src="' + MZ.im(tiger, true) + '" alt=""></div>'
        + '<div class="cv-tx"><p class="cv-eb">' + T("本地 KARDS 资料库") + "</p>"
        + '<h1 class="cv-wm"><i class="tr">KARZSLAND</i><span>卡兹大陆</span></h1>'
        + '<p class="cv-ds">在本机离线运行的 KARDS 资料库与卡组工作台。</p>'
        + '<p class="cv-mt dim">' + T("本地离线 · 官方库 V54 · 1,646 张") + "</p>"
        + '<div class="cv-se"><input placeholder="搜索卡名 / 英文 / 卡牌文本"><i class="tr dim">CTRL K</i></div>'
        + '<div class="cv-act"><a class="lk b" href="/?p=cards">进入卡牌库</a>'
        + '<a class="lk dim" data-deck-new href="/?p=decks&amp;new=1">新建卡组</a></div></div></section>'
        /* 段2 · 今日一卡：单张大卡居中 */
        + '<section class="td2"><h3 class="st">今日一卡</h3>'
        + '<div class="pk"><img src="' + MZ.im(c, true) + '" alt=""></div>'
        + '<p class="pk-nm"><b>' + esc(c.name) + '</b><span class="dim"> · ' + T("K " + c.cost) + "</span></p>"
        + '<p class="pk-tx">' + esc(c.text) + "</p>"
        + '<p class="pk-lk"><a class="lk b" href="/?p=cards">查看</a><span class="lk dim">加入卡组</span><span class="lk dim">送入白板</span></p></section>'
        /* 段3 · 索引区三栏，行距 32px */
        + '<section class="trio3">'
        + '<div class="s3"><h4>继续上次</h4>'
        + MZ.recent.map((r) => '<div class="r32"><span class="dim">' + r[0] + '</span><a class="b" href="/?p=' + r[3] + '">' + esc(r[1]) + '</a><span class="dim">' + T(r[2]) + "</span></div>").join("") + "</div>"
        + '<div class="s3 grow"><div class="h4r"><h4>我的卡组</h4><a class="lk" href="/?p=decks">全部 ' + MZ.decks.length + " 套</a></div>"
        + MZ.decks.map((d, i) => '<div class="r32"><i class="idx tr">' + String(i + 1).padStart(2, "0") + '</i><a class="b" href="/?p=decks">' + esc(d.name) + '</a><span class="tr">' + d.cards + " / " + d.cap + "</span></div>").join("") + "</div>"
        + '<div class="s3"><div class="h4r"><h4>测评白板</h4><a class="lk" href="/?p=boards">进入</a></div>'
        + MZ.boards.map((b) => '<div class="r32"><a class="b" href="/?p=boards">' + esc(b.name) + '</a><span class="dim">' + T(b.cards + " 张 · " + b.updated) + "</span></div>").join("")
        + "<h4>最近动态</h4>"
        + MZ.activity.slice(0, 3).map((a) => '<div class="r32"><span class="dim">' + T(a[0]) + '</span><span class="r-t">' + esc(a[1]) + "</span></div>").join("")
        + "</div></section></main>"
        /* 段4 · 细线 + 一行页脚（四栏链接并进一行，右端统计） */
        + '<footer class="ft"><div class="rule"></div><div class="ft-row">'
        + '<span class="ft-c"><i class="tr dim">SHORTCUTS</i><span class="lk dim">查看快捷键</span></span>'
        + '<span class="ft-c"><i class="tr dim">DATA</i><span class="lk dim">官方库 V54 · 本地离线</span></span>'
        + '<span class="ft-st dim">' + T("1,646 CARDS · 382 RELATIONS · " + MZ.decks.length + " DECKS · 15 HQS") + "</span></div></footer>");
    },

    /* ---------- cards：筛选 v2 / 工具行 / 已选条件 / 网格 / 详情 / 放大浮层 ---------- */
    cards() {
      const c = MZ.detailCard;
      const on = MZ.param("filter") ? MZ.FILTERED : null;
      const list = on ? on.list : MZ.dedupe([c].concat(MZ.grid));
      return shell("cards", '<div class="tool three">'
        + "<aside class=\"cw-f\">" + MZ.frag.filters2(on) + "</aside>"
        + '<section class="cw-m">' + MZ.frag.activeFilters()
        + '<div class="cw-g" data-scroll>' + MZ.frag.grid(list) + "</div></section>"
        + '<aside class="cw-d" data-scroll>' + MZ.frag.detail(c) + "</aside></div>"
        + MZ.frag.lightbox(c));
    },

    /* ---------- decks：页头（筛选 / 提示 / 计数）+ 卡组卡 + 三个浮层（筛选 / 新建 / 封面） ---------- */
    decks() {
      return shell("decks", '<div class="tool one"><section class="dw"><div class="d-head"><h2>卡组库</h2>'
        + MZ.frag.deckFilterBtn()
        + '<p class="dim">点击卡组查看操作</p><span class="d-sp"></span><span class="kz-dfcount" data-df-count>7 / 7 套</span></div>'
        + '<div class="d-wrap" data-scroll>' + MZ.frag.deckCards() + "</div></section></div>"
        + MZ.frag.deckFilterPanel() + MZ.frag.deckNew() + MZ.frag.deckCover());
    },

    /* ---------- deck-edit：卡组信息 + 筛选 v2 / 候选 / 清单，三栏细竖线 ---------- */
    "deck-edit"() {
      const sd = MZ.sampleDeck;
      const tot = sd.lines.reduce((a, l) => a + l.n, 0);
      const ally = sd.lines.filter((l) => l.ally).reduce((a, l) => a + l.n, 0);
      const chips = (sel) => MZ.MAJORS.map((n) => '<span class="q' + (MZ.short(n) === sel ? " on" : "") + '">' + MZ.short(n) + "</span>").join("");
      return shell("deck-edit", '<div class="tool ew">'
        + '<aside class="ew-l"><div class="ew-top">'
        + '<div class="fld"><label class="fl">卡组名称</label><input value="苏美 · 钢铁洪流"></div>'
        + '<div class="eg"><label class="fl">主国</label><div class="eq">' + chips("苏联") + "</div></div>"
        + '<div class="eg"><label class="fl">盟国</label><div class="eq">' + chips("美国") + "</div></div></div>"
        + '<div class="ew-f">' + MZ.frag.filters2({ view: false }) + "</div></aside>"
        + '<section class="ew-m"><div class="ew-cands" data-scroll>' + tr(MZ.frag.candidates(MZ.pick({ nation: "04苏联" }).slice(0, 28))) + "</div></section>"
        + '<aside class="ew-r"><div class="ew-h"><h3>卡组清单</h3><span class="dim">' + T(tot + " / 40") + '</span><span class="lk">费用曲线</span></div>'
        + '<div class="ew-lines" data-scroll>' + tr(MZ.frag.deckLines()) + "</div>"
        + '<div class="ew-ft"><span class="btn">保存并导出</span><p class="dim">' + T("主国 " + (tot - ally) + " · 盟国 " + ally) + "</p></div></aside></div>");
    },

    /* ---------- boards：标签行 + 工具列 + 画布 ---------- */
    boards() {
      const board = MZ.frag.board()
        .replace('class="kz-bc" kz-bsel', 'class="kz-bc kz-bsel"')
        .replace('deg)"><img', 'deg)"><s class="kz-c c1"></s><s class="kz-c c2"></s><img');
      const tools = ["选择", "导入卡牌", "图片", "文字", "画笔", "橡皮", "直线", "图形", "链接"];
      return shell("boards", '<main class="bw">'
        + '<div class="bw-tabs">' + MZ.boards.map((b, i) => '<span class="bt' + (i === 0 ? " on" : "") + '">' + esc(b.name) + "</span>").join("")
        + '<div class="bw-ops"><span class="lk">新建</span><span class="lk">重命名</span><span class="lk dim">删除</span>'
        + '<span class="bw-z dim">' + T("100%") + '</span><span class="bw-z dim">' + T("1:1") + '</span><span class="lk">' + T("导出 PNG") + "</span></div></div>"
        + '<div class="bw-body"><aside class="bw-t"><div class="bw-g">'
        + tools.map((t, i) => '<span class="tl' + (i === 0 ? " on" : "") + '">' + t + "</span>").join("")
        + '</div><div class="bw-c"><span>着色</span><i class="sq"></i></div></aside>'
        + '<section class="bw-cv">' + board + "</section></div></main>");
    },

    /* ---------- analysis：卡组列表 / 参数 / KPI（自然高度，栏内滚动） ---------- */
    analysis() {
      return shell("analysis", '<div class="tool aw">'
        + '<aside class="aw-l"><div class="aw-list" data-scroll>'
        + MZ.decks.map((d, i) => '<div class="ar' + (i === 0 ? " on" : "") + '"><b>' + esc(d.name) + '</b><span class="ct dim">' + T(d.cards + " / " + d.cap) + "</span></div>").join("")
        + '</div><a class="btn aw-b" href="/?p=analysis">选择其他卡组</a></aside>'
        + '<section class="aw-m" data-scroll>' + MZ.frag.anParams() + "</section>"
        + '<section class="aw-r" data-scroll><p class="aw-st"><b>已计算</b><span class="dim"> · 先手 <i class="tr">S6 = 25.68%</i> · 跨度 <i class="tr">13.73</i> 回合</span></p>'
        + MZ.frag.kpis() + "</section></div>");
    },

    /* ---------- diy：表单 / 暖灰工作台 / 右栏 ---------- */
    diy() {
      /* h3 标题文本包进不可换行的 <b class="ht">，避免窄栏折行（副注单行省略） */
      const form = tr(MZ.frag.diyForm().replace(/(<h3><b>[^<]*<\/b>)([^<]*)(<span)/g, "$1<b class=\"ht\">$2</b>$3"));
      const side = bwIcons(tr(MZ.frag.diySide()));
      return shell("diy", '<div class="tool diy">'
        + '<aside class="iw-l" data-diy="left"><div class="iw-scr" data-scroll>' + form + "</div></aside>"
        + '<section class="iw-m"><div class="iw-bar"><div class="seg"><span class="q on">单位</span><span class="q">指令</span></div><span class="iw-sp"></span>'
        + '<span class="q on">适应</span><span class="lk dim">' + T("100%") + '</span><span class="lk dim">' + T("200%") + "</span></div>"
        + '<div class="iw-st"><div class="iw-card"><img src="' + MZ.im(MZ.detailCard, true) + '" alt=""><i class="h h1"></i><i class="h h2"></i><i class="h h3"></i><i class="h h4"></i></div></div>'
        + '<div class="iw-ft"><span class="dim">' + T("1000 × 1404 · PNG") + '</span><span class="dim">' + T("58%") + "</span></div></section>"
        + '<aside class="iw-r" data-diy="right"><div class="iw-scr" data-scroll>' + side + "</div></aside></div>");
    },

    /* ---------- settings：1180 两栏 + 底部整宽备份，内容区可滚 ---------- */
    settings() {
      return shell("settings", '<main class="sp"><div class="sp-p" data-scroll><h2>设置</h2>'
        + '<p class="dim">全部数据保存在本机，随时备份与恢复。</p>'
        + tr(MZ.frag.settings()) + "</div></main>");
    }
  };
})();
