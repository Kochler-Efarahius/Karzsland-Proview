// base.js —— 样机公共底座：数据助手 + 内容片段 + 图表 + 就绪判定（经典脚本，file:// 直接可用）
// 约定：各方案 scenes.js 里写 window.SCENES = { home(){ return "<整页 HTML>"; }, ... }，
// base.js 在 DOMContentLoaded 时按 ?p=<场景> 取片段写入 body，等字体与图片就绪后置 window.__ready。
(function () {
  "use strict";
  const MZ = window.MZ;
  const U = "/common/"; // 图片资源相对各方案 app.html 的路径前缀
  MZ.cards.forEach((c) => { c.t = U + c.t; if (c.f) c.f = U + c.f; });
  MZ.sampleDeck.lines.forEach((l) => { l.t = U + l.t; });
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  MZ.esc = esc;

  /* ---------- 数据助手 ---------- */
  const NATION = { "01德国": "ger", "02英国": "eng", "03日本": "jap", "04苏联": "sov", "05美国": "usa", "06法国": "fra", "07意大利": "ita", "08波兰": "pol", "09芬兰": "fin", "10澳新": "anz" };
  const EN = { "01德国": "GERMANY", "02英国": "BRITAIN", "03日本": "JAPAN", "04苏联": "SOVIET", "05美国": "USA", "06法国": "FRANCE", "07意大利": "ITALY", "08波兰": "POLAND", "09芬兰": "FINLAND", "10澳新": "ANZAC" };
  MZ.NATION = NATION;
  MZ.MAJORS = ["01德国", "02英国", "03日本", "04苏联", "05美国"];
  MZ.MINORS = ["06法国", "07意大利", "08波兰", "09芬兰", "10澳新"];
  MZ.DIY_NATIONS = Object.keys(MZ.meta.nation || {}).filter((k) => MZ.MAJORS.concat(MZ.MINORS, "11中立").indexOf(k) < 0); // 第四轮：DIY 自定义国家（国家组最下面一行，有才渲染；当前快照里没有）
  MZ.icon = (nation, variant) => { const k = NATION[nation]; return k ? U + "img/n/" + k + (variant || "") + ".png" : ""; };
  MZ.short = (nation) => nation.slice(2);
  MZ.find = (id) => MZ.cards.find((c) => c.id === id);
  MZ.byName = (name) => MZ.cards.find((c) => c.name === name);
  MZ.im = (card, big) => (big && card.f ? card.f : card.t);
  const cmp = (a, b) => (a.cost - b.cost) || a.name.localeCompare(b.name, "zh");
  // pick：按条件取卡（默认排除衍生物），按费用、名称排序
  MZ.pick = (f) => {
    f = f || {};
    return MZ.cards.filter((c) => c.category !== "衍生物"
      && (!f.nation || c.nation === f.nation) && (!f.type || c.type === f.type) && (!f.rarity || c.rarity === f.rarity)
      && (!f.cost || f.cost.indexOf(c.cost) >= 0) && (!f.unit || /单位$/.test(c.type))
      && (f.playable === undefined || c.playable === f.playable)).sort(cmp);
  };
  MZ.dedupe = (list) => list.filter((c, i) => list.indexOf(c) === i);
  // spread：在已排序列表里等距取 n 张（去重），保证费用分布均匀
  MZ.spread = (pool, n) => { const out = []; if (!pool.length) return out; for (let i = 0; i < n; i++) out.push(pool[Math.round(i * (pool.length - 1) / Math.max(1, n - 1))]); return MZ.dedupe(out); };
  MZ.grid = MZ.dedupe([].concat.apply([], MZ.MAJORS.map((n) => MZ.spread(MZ.pick({ nation: n }), 13)))).sort(cmp);
  MZ.detailCard = MZ.byName("T-34-85") || MZ.cards[0];
  MZ.curve = function () {
    const out = [0, 0, 0, 0, 0, 0, 0, 0];
    MZ.sampleDeck.lines.forEach((l) => { out[Math.min(7, l.cost)] += l.n; });
    return out;
  };
  MZ.NAV = [["cards", "卡牌库"], ["decks", "卡组库"], ["boards", "测评白板"], ["analysis", "数据分析"], ["diy", "DIY 编辑器"], ["settings", "设置"]];
  MZ.SCHEMES = [["A", "黑白", "唯一一套黑白"], ["B", "蔚蓝", "蓝 · 药丸"], ["C", "便签", "便利贴 · 纸胶带 · 索引卡"], ["D", "鼠尾草", "莱姆 · 大圆角"], ["E", "棱镜", "规格纸 · 渐变"]];
  MZ.recent = [
    ["卡组", "苏美 · 钢铁洪流", "编辑于 12-07 21:17", "decks"],
    ["白板", "苏美对局复盘", "更新于 12-07 20:43", "boards"],
    ["DIY", "测试 T-34", "保存于 12-06 21:00", "diy"]
  ];
  MZ.activity = [
    ["21:17", "保存卡组「苏美 · 钢铁洪流」，36 / 40 张"],
    ["20:51", "建立手动备份 backup-20261206-205117"],
    ["20:43", "白板「苏美对局复盘」新增 3 个对象"],
    ["20:35", "导入 DIY 压缩包，2 张卡入库"],
    ["19:58", "卡组「德日 · 闪击」加入分析对比"]
  ];

  /* ---------- 图表（内联 SVG） ---------- */
  const NS = "http://www.w3.org/2000/svg";
  const mk = (w, h, body) => '<svg class="kz-svg" viewBox="0 0 ' + w + " " + h + '" xmlns="' + NS + '" preserveAspectRatio="none">' + body + "</svg>";
  MZ.series = {
    cum: Array.from({ length: 24 }, (_, i) => Math.min(98, 100 / (1 + Math.exp(-(i - 10.5) / 3.1)))),
    density: Array.from({ length: 24 }, (_, i) => 3.2 * Math.exp(-Math.pow((i - 6) / 2.6, 2))),
    cond: Array.from({ length: 24 }, (_, i) => 100 / (1 + Math.exp(-(i - 7.5) / 2.2))),
    rem: Array.from({ length: 24 }, (_, i) => Math.max(0, 3.9 - 0.16 * i)),
    pct: [["t10", 5.2], ["t50", 9.4], ["t70", 13.8], ["t90", 19.6], ["CTE", 21.3]],
    beta: [["战争生产", 45.0], ["T-34-85", 28.4], ["喀秋莎", 18.1]],
    gamma: [["检索", 1.6], ["路线", 0.9], ["合计", 2.1]],
    delta: [["压缩", 5.1], ["换牌", 3.4]]
  };
  // line：折线图（4 条横网格线、x 刻度、t* 竖虚线）；样式类由各方案 CSS 上色
  MZ.line = function (series, tstar) {
    const w = 220, h = 96, l = 22, r = 6, t = 8, b = 16, max = Math.max.apply(null, series) * 1.12;
    let body = "";
    for (let i = 0; i < 4; i++) {
      const y = t + (h - t - b) * i / 3;
      body += '<line class="kz-gl" x1="' + l + '" y1="' + y.toFixed(1) + '" x2="' + (w - r) + '" y2="' + y.toFixed(1) + '"/>';
      body += '<text class="kz-gt" x="' + (l - 3) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end">' + Math.round(max * (3 - i) / 3) + "</text>";
    }
    [0, 6, 12, 18, 23].forEach((i) => { const x = l + (w - l - r) * i / 23; body += '<text class="kz-gt" x="' + x.toFixed(1) + '" y="' + (h - 4) + '" text-anchor="middle">' + (i + 1) + "</text>"; });
    if (tstar != null) {
      const x = l + (w - l - r) * tstar / 23;
      body += '<line class="kz-tl" x1="' + x.toFixed(1) + '" y1="' + t + '" x2="' + x.toFixed(1) + '" y2="' + (h - b) + '"/><text class="kz-tt" x="' + (x + 3).toFixed(1) + '" y="' + (t + 9) + '">t* ' + tstar + "</text>";
    }
    body += '<path class="kz-ln" d="M' + series.map((v, i) => (l + (w - l - r) * i / 23).toFixed(1) + " " + (h - b - (h - t - b) * v / max).toFixed(1)).join(" L") + '"/>';
    body += '<text class="kz-at" x="' + (w - r) + '" y="' + (h - 4) + '" text-anchor="end">回合 t</text>';
    return mk(w, h, body);
  };
  // bars：柱状图
  MZ.bars = function (pairs, unit) {
    const w = 220, h = 96, l = 6, r = 6, t = 14, b = 18, max = Math.max.apply(null, pairs.map((p) => p[1])) * 1.15, bw = (w - l - r) / pairs.length;
    let body = "";
    pairs.forEach((p, i) => {
      const x = l + bw * i + bw * 0.18, bh = (h - t - b) * p[1] / max, y = h - b - bh;
      body += '<rect class="kz-br" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (bw * 0.64).toFixed(1) + '" height="' + bh.toFixed(1) + '"/>';
      body += '<text class="kz-bv" x="' + (x + bw * 0.32).toFixed(1) + '" y="' + (y - 3).toFixed(1) + '" text-anchor="middle">' + p[1] + (unit || "") + "</text>";
      body += '<text class="kz-gt" x="' + (x + bw * 0.32).toFixed(1) + '" y="' + (h - 5) + '" text-anchor="middle">' + p[0] + "</text>";
    });
    body += '<line class="kz-gl" x1="' + l + '" y1="' + (h - b) + '" x2="' + (w - r) + '" y2="' + (h - b) + '"/>';
    return mk(w, h, body);
  };

  MZ.an = {
    inputs: [["M", "卡组总数", "39"], ["n", "目标种类", "2"], ["Y", "目标张数", "4"], ["T", "最高回合 t", "38"]],
    status: "已计算 · 先手 S6 = 25.68% · 跨度 13.73 回合",
    kpis: [
      ["S t", "累计达标概率", "F12 / F8", "S6 = 25.68%", ["cum", 6]],
      ["f t", "恰好达标概率", "F12", "峰值 f6 = 3.21%", ["density", 6]],
      ["h t", "条件达标率", "F25", "t* = 9 交点", ["cond", 9]],
      ["R t", "条件剩余卡量", "F24", "t* = 6", ["rem", 6]],
      ["分位 / 尾部 CTE", "达标回合分布", "F19 / F26", "t50 = 9 · t90 = 20", ["pct"]],
      ["瓶颈 β i", "调整策略还原", "F29", "最大 45.0%", ["beta"]],
      ["调整策略 G π", "排名比之前的调整回合数", "F27", "+2.1 回合", ["gamma"]],
      ["换牌 / 压缩边际", "正一副卡组首回合一卡减少", "F28", "-3.4%", ["delta"]]
    ]
  };

  /* ---------- 内容片段（语义结构，样式全部交给各方案 CSS） ---------- */
  const F = (MZ.frag = {});
  const chip = (label, count, on) => '<button class="kz-chip' + (on ? " on" : "") + '">' + esc(label) + (count == null ? "" : "<i>" + count + "</i>") + "</button>";
  const chk = (label, on, attrs) => '<label class="kz-check' + (on ? " on" : "") + '"' + (attrs || "") + '><input type="checkbox"' + (on ? " checked" : "") + "><span>" + label + "</span></label>";
  const field = (label, value, unit) => '<label class="kz-field"><span>' + label + "</span><input" + ' value="' + esc(value) + '">' + (unit ? "<i>" + unit + "</i>" : "") + "</label>";
  const select = (label, value) => '<label class="kz-field"><span>' + label + '</span><select><option>' + esc(value) + "</option></select></label>";
  // 第四轮：precise=1 时滑杆带「精确数值输入」簇——数值框 + 0.1 加减小按钮；设置里「精确数值输入」可整体关掉（body[data-precise="off"]）
  const slider = (label, pos, precise) => '<label class="kz-field"><span>' + label + '</span><input type="range" value="' + pos + '">' + (precise ? '<span class="kz-num"><button type="button" data-step="-1" aria-label="减 0.1">−</button><input type="number" step="0.1" value="' + Number(pos).toFixed(1) + '"><button type="button" data-step="1" aria-label="加 0.1">+</button></span>' : "") + "</label>";

  F.filters = function () {
    const fc = MZ.facets;
    const sub = (title, items, onIdx) => '<div class="kz-fsub"><h5>' + title + '<button class="kz-link">清除</button></h5><div class="kz-chips">' + items.map((it, i) => chip(it.label, it.count, i === onIdx)).join("") + "</div></div>";
    return '<div class="kz-filters">'
      + '<section class="kz-fg"><h4>模式</h4><div class="kz-seg"><button class="on">官方</button><button>混合</button><button>DIY</button></div></section>'
      + '<section class="kz-fg"><h4>查看</h4><div class="kz-seg"><button class="on">卡片</button><button>紧凑列表</button></div></section>'
      + '<section class="kz-fg"><h4>筛选项<button class="kz-link">反选</button><button class="kz-link">重置</button></h4>'
      + sub("费用", fc.cost, 1) + sub("套装", fc.series.slice(0, 9)) + sub("国家", fc.nation) + sub("稀有度", fc.rarity)
      + sub("类型", fc.type) + sub("关系", fc.relation) + sub("卡池", fc.pool)
      + "</section>"
      + '<footer class="kz-count"><b>1,646</b> 张命中</footer></div>';
  };
  // 真数据模式（MZ.live）下网格 / 列表可能是上千张卡：图片按需加载（样机只有几十张，保持与样机一致的标记）
  const LAZY = () => (MZ.live ? ' loading="lazy"' : "");
  F.grid = (list) => '<div class="kz-grid">' + list.map((c, i) => '<figure class="kz-card" data-cost="' + c.cost + '" data-nation="' + c.nation + '" style="--i:' + i + '"><img src="' + c.t + '"' + LAZY() + ' alt="' + esc(c.name) + '"><figcaption><span class="kz-cost">' + c.cost + "</span><b>" + esc(c.name) + "</b></figcaption></figure>").join("") + "</div>";
  F.rows = (list) => '<div class="kz-rows"><div class="kz-row kz-thead"><i></i><i></i><span>费</span><span>名称</span><span>类型</span><span>国家</span><span>稀有度</span><span>套装</span><span>攻 / 防</span></div>'
    + list.map((c) => '<div class="kz-row"><i class="kz-ck"></i><img src="' + c.t + '"' + LAZY() + ' alt=""><span class="kz-n">' + c.cost + '</span><span class="kz-name"><b>' + esc(c.name) + "</b><small>" + esc(c.english) + "</small></span><span>" + esc(c.typeName) + "</span><span>" + esc(c.nationName) + "</span><span>" + esc(c.rarity) + "</span><span>" + esc(c.series) + '</span><span class="kz-n">' + (c.attack == null ? "—" : c.attack + " / " + c.defense) + "</span></div>").join("") + "</div>";
  F.detail = function (c) {
    const rel = (c.related || []).slice(0, 3);
    return '<div class="kz-detail"><button class="kz-x" aria-label="关闭">×</button><div class="kz-dimg"><img src="' + MZ.im(c, true) + '" alt="' + esc(c.name) + '"><button type="button" class="kz-zoom" data-zoom aria-label="放大卡牌">放大</button></div>'
      + '<header class="kz-dhead"><span class="kz-meta">' + esc(c.nationName) + " · " + esc(c.typeName) + " · " + esc(c.series) + " · " + esc(c.rarity) + '</span><h2>' + esc(c.name) + '</h2><p class="kz-en">' + esc(c.english) + "</p></header>"
      + '<p class="kz-text">' + esc(c.text) + "</p>"
      + '<dl class="kz-stats"><div><dt>费用</dt><dd>' + c.cost + "</dd></div><div><dt>攻击</dt><dd>" + (c.attack == null ? "—" : c.attack) + "</dd></div><div><dt>防御</dt><dd>" + (c.defense == null ? "—" : c.defense) + "</dd></div><div><dt>行动</dt><dd>" + (c.actionCost == null ? "—" : c.actionCost) + "</dd></div><div><dt>导入码</dt><dd>" + esc(c.importCode) + "</dd></div><div><dt>卡池</dt><dd>" + esc(c.pool) + "</dd></div></dl>"
      + (rel.length ? '<section class="kz-rel"><h4>关联卡牌</h4>' + rel.map((r) => { const o = MZ.find(r.id); return '<button class="kz-relrow">' + (o ? '<img src="' + o.t + '" alt="">' : "") + "<span>" + esc(r.name) + "</span><i>" + esc(r.type) + "</i></button>"; }).join("") + "</section>" : "")
      + '<footer class="kz-dact"><button class="kz-btn">送入白板</button><button class="kz-btn kz-pri">加入卡组</button></footer></div>';
  };
  F.deckTiles = () => '<div class="kz-decks">' + MZ.decks.map((d, i) => '<a class="kz-deck' + (i === 0 ? " on" : "") + '"><img class="kz-e" src="' + MZ.icon(d.main) + '" alt="">' + (d.star ? '<i class="kz-star on">★</i>' : "") + "<b>" + esc(d.name) + '</b><span class="kz-ally"><img src="' + MZ.icon(d.ally) + '" alt="">' + esc(MZ.short(d.ally)) + '</span><span class="kz-cnt">' + d.cards + " / " + d.cap + "</span></a>").join("") + "</div>";
  F.deckRows = () => '<div class="kz-drows"><div class="kz-drow kz-thead"><i></i><i></i><span>名称</span><span>盟国</span><span>更新</span><span>张数</span></div>'
    + MZ.decks.map((d, i) => '<div class="kz-drow' + (i === 0 ? " on" : "") + '"><i class="kz-star' + (d.star ? " on" : "") + '">★</i><img src="' + MZ.icon(d.main) + '" alt=""><span class="kz-name"><b>' + esc(d.name) + "</b></span><span>" + esc(MZ.short(d.ally)) + '</span><span class="kz-n">' + d.updated + '</span><span class="kz-n"><b>' + d.cards + "</b> / " + d.cap + "</span></div>").join("") + "</div>";
  F.deckPanel = (d) => '<div class="kz-dpanel"><header><h3>' + esc(d.name) + "</h3><p>" + esc(MZ.short(d.main)) + " + " + esc(MZ.short(d.ally)) + " · " + d.cards + " / " + d.cap + ' 张</p></header><div class="kz-dact"><button class="kz-btn kz-pri">编辑卡组</button><button class="kz-btn">数据分析</button><button class="kz-btn">复制代码</button><button class="kz-btn">导出图片</button><button class="kz-btn">克隆</button><button class="kz-btn">高亮卡牌</button><button class="kz-btn kz-danger">删除</button></div></div>';
  F.nations = () => '<div class="kz-nations">' + MZ.MAJORS.concat(MZ.MINORS).map((n) => '<button class="kz-nation' + (n === "04苏联" ? " main" : "") + (n === "05美国" ? " ally" : "") + '"><img src="' + MZ.icon(n) + '" alt=""><b>' + MZ.short(n) + "</b><small>" + EN[n] + "</small></button>").join("") + "</div>";
  F.deckLines = () => '<div class="kz-lines">' + MZ.sampleDeck.lines.map((l) => '<div class="kz-line"><span class="kz-lc"><b>' + l.cost + "</b><i>K</i></span><img src=\"" + l.t + "\" alt=\"\"><span class=\"kz-name" + (l.ally ? " ally" : "") + "\">" + esc(l.name) + "</span></span><span class=\"kz-qty\"><i>−</i><b>" + l.n + "</b><i>+</i></span></div>").join("") + "</div>";
  F.candidates = (list) => '<div class="kz-cands">' + list.map((c) => {
    const line = MZ.sampleDeck.lines.filter((l) => l.id === c.id)[0];
    return '<div class="kz-cand' + (line ? " in" : "") + '" style="--i:' + list.indexOf(c) + '"><img src="' + c.t + '" alt="' + esc(c.name) + '"><i class="kz-plus">+</i>' + (line ? '<em class="kz-badge">' + line.n + "</em>" : "") + "<footer><b>" + c.cost + "</b><span>" + esc(c.name) + "</span></footer></div>";
  }).join("") + "</div>";
  F.board = function () {
    const a = MZ.byName("T-34-85"), b = MZ.byName("M4 谢尔曼"), c = MZ.byName("喀秋莎"), d = MZ.byName("B-17 飞行堡垒");
    const card = (o, x, y, w, r, sel) => '<figure class="kz-bc"' + (sel ? " kz-bsel" : "") + ' style="left:' + x + "%;top:" + y + "%;width:" + w + "px;transform:rotate(" + r + 'deg)">' + (o ? '<img src="' + MZ.im(o, true) + '" alt="">' : "") + "</figure>";
    // 定位按约 1100×760 的画布估算：卡宽 176px ≈ 16% 宽、32% 高；连线端点用百分比坐标
    return '<div class="kz-board">' + card(a, 8, 10, 176, -2, true) + card(b, 34, 24, 176, 2) + card(c, 60, 6, 176, -1) + card(d, 18, 56, 176, 3)
      + '<div class="kz-note" style="left:58%;top:48%;--note:#f3d9a4"><b>便签</b><p>第 5 回合：T-34-85 换 谢尔曼 + 1 费，是否值得？</p></div>'
      + '<div class="kz-note" style="left:42%;top:72%;--note:#dfe9c8"><b>结论</b><p>先手 5 费必出坦克，反制留给 B-17。</p></div>'
      + '<svg class="kz-links" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M24 26 C28 30,30 36,34 40 M60 22 C56 28,54 34,50 40 M50 40 C54 46,55 50,58 56" vector-effect="non-scaling-stroke"/></svg></div>';
  };
  F.anParams = function () {
    const an = MZ.an;
    const targets = [["T-34-85", 2, 1], ["战争生产", 2, 0]].map((t) => { const c = MZ.byName(t[0]); return '<div class="kz-trow">' + (c ? '<img src="' + c.t + '" alt="">' : "") + "<span>" + t[0] + '<i>' + (c ? c.typeName : "") + "</i></span><label>y <input value=\"" + t[1] + '"></label><label>c <input value="' + t[2] + '"></label><button class="kz-x">×</button></div>'; }).join("");
    return '<div class="kz-params"><button class="kz-guide">怎么调参数 · 展开</button>'
      + '<section class="kz-ag"><h3><b>1</b>模型输入</h3><div class="kz-grid2">' + an.inputs.map((i) => field(i[1] + "（" + i[0] + "）", i[2])).join("") + "</div></section>"
      + '<section class="kz-ag"><h3><b>2</b>起手与调度</h3><div class="kz-seg"><button class="on">先手</button><button>后手</button></div><div class="kz-grid2">' + field("无卡手牌 x_s", 4) + field("起手 h_s", 5) + field("换牌策略 y", 2) + field("刷新手牌 c", 1) + "</div></section>"
      + '<section class="kz-ag"><h3><b>3</b>目标牌<i class="kz-badge">2 种</i></h3>' + targets + "</section>"
      + '<section class="kz-ag"><h3><b>4</b>检索与路线</h3><div class="kz-route"><b>路线 A</b>' + field("检索手牌 y", 2) + field("调整策略 c", 1) + '</div><div class="kz-route"><b>路线 B</b>' + field("检索手牌 y", 1) + field("调整策略 c", 2) + "</div></section>"
      + '<section class="kz-ag"><h3><b>5</b>KPI 概览</h3><dl class="kz-klist">' + an.kpis.map((k) => "<div><dt>" + k[0] + " " + k[1] + "</dt><dd>" + k[3] + "</dd></div>").join("") + "</dl></section></div>";
  };
  F.kpis = () => '<div class="kz-kpis">' + MZ.an.kpis.map((k) => '<article class="kz-kpi"><header><b>' + k[0] + "</b><span>" + k[1] + '</span><i class="kz-badge">' + k[2] + '</i></header><p class="kz-read">' + k[3] + "</p>"
    + (k[4].length === 2 ? MZ.line(MZ.series[k[4][0]], k[4][1]) : MZ.bars(MZ.series[k[4][0]], k[4][0] === "pct" ? "" : "%")) + "</article>").join("") + "</div>";
  F.diyForm = () => '<div class="kz-dform">'
    + '<section class="kz-dg"><h3><b>1</b>类型<span>单位 / 指令 / 总部 / 闪卡</span></h3><div class="kz-seg4"><button class="on">闪卡</button><button>总部</button><button>部队</button><button>模范歼灭</button></div><div class="kz-seg2"><button class="on">单位</button><button>指令</button></div><div class="kz-grid2"><label class="kz-field"><span>兵种</span><select><option>步兵单位</option></select></label><label class="kz-field"><span>国家</span><select><option>苏联</option></select></label></div></section>'
    + '<section class="kz-dg"><h3><b>2</b>图片<span>随缩 / 图标</span></h3><button class="kz-btn wide">选择图片</button><div class="kz-grid2">' + slider("3K 平移", 40, 1) + slider("水平偏移", 55, 1) + slider("旋转角度", 30, 1) + slider("缩放", 62, 1) + "</div></section>"
    + '<section class="kz-dg"><h3><b>3</b>卡名与设置</h3>' + field("卡名", "测试 T-34") + '<div class="kz-grid2">' + slider("字号", 60, 1) + slider("字重", 45, 1) + '</div><div class="kz-grid2"><label class="kz-field"><span>颜色</span><select><option>浅色</option></select></label>' + chk("署名页 D-DAY", true) + "</div></section>"
    + '<section class="kz-dg"><h3><b>4</b>数值<span>common / location / flash</span></h3><div class="kz-grid4">' + field("费用", 9) + field("行动费", 1) + field("攻击", 1) + field("防御", 1) + "</div></section>"
    + '<section class="kz-dg"><h3><b>5</b>正文 / 词条 / 稀有度</h3><label class="kz-field"><span>卡牌正文</span><textarea rows="4">部署：本单位获得 +2 攻击力。</textarea></label><div class="kz-grid3">' + field("稀有度", "金卡") + field("收集", "基础") + field("目标 / 指挥", "1 / 1") + "</div></section></div>";
  F.diySide = () => '<div class="kz-dside">'
    + '<section class="kz-dg"><h3><b>码</b>导入码<span>16 位 · 名称编号</span></h3><div class="kz-code"><b>202612062100PETP</b><button class="kz-btn">复制</button></div></section>'
    + '<section class="kz-dg"><h3><b>国</b>国家 · 原版图标</h3><div class="kz-ngrid">' + MZ.MAJORS.concat(MZ.MINORS).map((n, i) => '<button class="kz-nbtn' + (i === 3 ? " on" : "") + '"><img src="' + MZ.icon(n) + '" alt=""><span>' + MZ.short(n) + "</span></button>").join("")
    + '<button class="kz-nbtn kz-nbtn-all"><i class="kz-none" aria-hidden="true"></i><span>中立</span></button>' // 第四轮：中立独占一行长条
    + MZ.DIY_NATIONS.map((k) => '<button class="kz-nbtn kz-nbtn-diy"><i class="kz-none" aria-hidden="true"></i><span>' + esc(String(k).replace(/^\d+/, "")) + "</span></button>").join("") + "</div></section>"
    + '<section class="kz-dg"><h3><b>存</b>保存与导出</h3><div class="kz-stack"><button class="kz-btn kz-pri">保存到 DIY 库</button><button class="kz-btn">导出 PNG（1000 × 1404）</button></div></section>' // DIY zip 的导入导出第三轮起收进设置页（MZ.frag.ioSection）
    + '<section class="kz-dg"><h3><b>史</b>版本历史</h3><div class="kz-vers"><button class="kz-ver"><b>v2</b><span>2026-12-06 21:00</span></button><button class="kz-ver"><b>v1</b><span>2026-12-06 21:00</span></button></div></section>'
    + '<section class="kz-dg"><h3><b>库</b>DIY 库<span>2 张</span></h3><div class="kz-lib"><button class="kz-lrow"><img src="' + MZ.detailCard.t + '" alt=""><span>测试 T-34</span><i>载入</i></button><button class="kz-lrow"><img src="' + (MZ.byName("KV-1S") || MZ.detailCard).t + '" alt=""><span>新疆卡牌</span><i>载入</i></button></div></section></div>';
  F.settings = () => '<div class="kz-sets">'
    + '<section class="kz-set wide"><h2>外观方案<span>5 套独立设计，不止换色</span></h2><div class="kz-schemes">' + MZ.SCHEMES.map((s) => '<button class="kz-scheme' + (s[0] === (document.documentElement.dataset.scheme || "A") ? " on" : "") + '" data-scheme-pick="' + s[0] + '"><i class="kz-sw s' + s[0] + '"></i><b>' + s[1] + "</b><small>" + s[0] + " · " + s[2] + "</small></button>").join("") + "</div></section>" // 当前方案标 on；点选切换由 bridge.js 接（样机里每套方案是独立页面，不需要切换）
    + '<section class="kz-set"><h2>顶栏与快捷栏</h2><div class="kz-grid2">' + chk("总卡牌数", true) + chk("DIY 卡牌数", true) + chk("卡组数", false) + chk("白板数", false) + "</div>" + slider("快捷栏宽度 220px", 50) + chk("隐藏快捷栏", false) + chk("顶栏默认收起", false) + chk("精确数值输入", true, ' data-precise-toggle title="开启后，DIY 的数值滑杆带数值输入框和 0.1 加减小按钮"') + "</section>"
    + F.ioSection()
    + '<section class="kz-set"><h2>导出与删除</h2>' + select("卡组导出默认", "代码 + 图片") + chk("覆盖卡组前二次确认", true) + chk("删除白板前二次确认", true) + "</section>"
    + '<section class="kz-set"><h2>DIY 上限<span>新建 DIY 卡组时</span></h2><div class="kz-grid2">' + field("主题上限", 30) + field("强盟上限", 12) + "</div>" + chk("超限分允许战斗", false) + "</section>"
    + '<section class="kz-set wide"><h2>数据与备份<span>本池 user.db</span></h2><dl class="kz-klist rz"><div><dt>数据库文件</dt><dd>7.05 MB</dd></div><div><dt>备份</dt><dd>14 份 · backup-20261206-205117.db</dd></div><div><dt>回收站</dt><dd>116 项</dd></div></dl><div class="kz-stack h"><button class="kz-btn kz-pri">立即备份</button><button class="kz-btn">打开回收站</button></div><div class="kz-backups">'
    + ["20261206-205117", "20261206-204933", "20261206-203624", "20261206-055959", "20261206-013137"].map((s, i) => '<div class="kz-bk"><span>' + s + '.db</span><i>' + (i < 3 ? "手动" : "自动") + " · 2026-12-06 · 7224KB · 全部卡组</i><button class=\"kz-btn\">恢复</button></div>").join("")
    + "</div></section></div>";

  /* ---------- 第二轮：套装推出顺序 ---------- */
  // 新 → 旧。发行时间取自 kards.com 新闻页与 namu.wiki：基础 2019-04、忠诚 2019-12、战区 2020-06、突破 2020-12、
  // 军团 2021-05、世纪大战 2021-11、战友 2023-06、冬季战争 2023-11、秘密行动 2024-06、血与铁 2024-11、
  // 海战 2025-06、国土阵线 2025-11、澳新风暴 2026-06、战火号召（T35 入库的最新系列）。衍生物 / 中立不是扩展包，排在最后；第四轮起两者都不进「套装」组（衍生物算关系、中立算国家）。
  MZ.SET_ORDER = ["战火号召", "澳新风暴", "国土阵线", "海战", "血与铁", "秘密行动", "冬季战争", "战友", "世纪大战", "军团", "突破", "战区", "忠诚", "基础", "衍生物", "中立"];
  const setRank = (v) => { const i = MZ.SET_ORDER.indexOf(v); return i < 0 ? 99 : i; };
  MZ.facets.series.sort((a, b) => setRank(a.value) - setRank(b.value));

  /* ---------- 第二轮：筛选 v2、卡组卡、浮层 ---------- */
  const btn = (cls, inner, on, attrs) => '<button type="button" class="' + cls + (on ? " on" : "") + '"' + (attrs || "") + ">" + inner + "</button>";
  const fhead = (title, note) => "<h4>" + title + (note ? "<small>" + note + "</small>" : "") + '<button type="button" class="kz-link" data-clear>清除</button></h4>';
  const RARITY_KEY = { "铁卡": "iron", "铜卡": "copper", "银卡": "silver", "金卡": "gold" };
  // 筛选面板 v2（自带 data-scroll，整栏可滚动）。st.on = { kind, cost: [], nation: [], rarity: [], series: [], pool, type: [], relation: []}
  // 控件类型按数据选：类别 / 现役 = 分段；费用 = 柱状选择器（柱高 = 张数）；国家 = 徽标格；稀有度 = 带色点标签；
  // 套装 = 推出时间倒序的紧凑行；兵种 / 关系 = 标签。data-toggle="radio"（组内单选）| "flip"（多选）。
  F.filters2 = function (st) {
    const fc = MZ.facets, on = (st && st.on) || {};
    const has = (k, v) => (on[k] || []).indexOf(v) >= 0;
    const kind = ["全部", "单位", "指令", "反制"].map((k) => btn("kz-tg", k, (on.kind || "全部") === k, ' data-toggle="radio" data-value="' + k + '"' + (k === "全部" ? " data-all" : ""))).join("");
    const units = fc.type.filter((t) => /单位$/.test(t.value)).map((t) => btn("kz-chip", esc(t.label) + "<i>" + t.count + "</i>", has("type", t.value), ' data-toggle="flip" data-value="' + t.value + '" data-label="' + t.label + '"')).join("");
    const maxCost = Math.max.apply(null, fc.cost.map((c) => c.count));
    const cost = fc.cost.map((c) => btn("kz-fbar", "<i></i><b>" + c.label + "</b><small>" + c.count + "</small>", has("cost", c.value), ' data-toggle="flip" data-value="' + c.value + '" data-label="' + c.label + '" style="--h:' + Math.max(9, Math.round(c.count / maxCost * 100)) + '%"')).join("");
    // 国家组（第四轮）：十国一格，中立独占一行长条，其下是 DIY 自定义国家（有才渲染）
    const natChip = (n, span) => btn("kz-nation" + (MZ.MAJORS.indexOf(n.value) >= 0 ? " major" : " minor") + (span ? " kz-span" : ""), (MZ.icon(n.value, "_k") ? '<img src="' + MZ.icon(n.value, "_k") + '" alt="">' : '<i class="kz-none" aria-hidden="true"></i>') + "<b>" + esc(n.label) + "</b><small>" + n.count + "</small>", has("nation", n.value), ' data-toggle="flip" data-value="' + n.value + '" data-label="' + n.label + '"');
    const zhong = fc.nation.filter((n) => n.value === "11中立")[0];
    const nations = fc.nation.filter((n) => n.value !== "11中立").map((n) => natChip(n)).join("")
      + (zhong ? natChip(zhong, true) : "")
      + MZ.DIY_NATIONS.map((k) => btn("kz-nation kz-nation-diy", '<i class="kz-none" aria-hidden="true"></i><b>' + esc(String(k).replace(/^\d+/, "")) + "</b>", false, ' data-toggle="flip" data-value="' + k + '" data-label="' + k + '"')).join("");
    const rarity = fc.rarity.map((r) => btn("kz-chip kz-rar", '<u class="kz-dot ' + (RARITY_KEY[r.value] || "") + '"></u>' + esc(r.label) + "<i>" + r.count + "</i>", has("rarity", r.value), ' data-toggle="flip" data-value="' + r.value + '" data-label="' + r.label + '"')).join("");
    const sets = fc.series.filter((s) => s.value !== "衍生物" && s.value !== "中立").map((s, i) => btn("kz-srow" + (i === 0 ? " kz-srow-new" : ""), "<b>" + esc(s.label) + "</b>" + (i === 0 ? "<em>最新</em>" : "") + "<small>" + s.count + "</small>", has("series", s.value), ' data-toggle="flip" data-value="' + s.value + '" data-label="' + s.label + '"')).join(""); // 第四轮：衍生物 / 中立不是套装，不进这组（关系 / 国家组里还有）
    const pool = [{ label: "全部", value: "" }].concat(fc.pool).map((p) => btn("kz-tg", p.label, (on.pool || "") === p.value, ' data-toggle="radio" data-value="' + p.value + '" data-label="' + p.label + '"' + (p.value ? "" : " data-all"))).join("");
    const rel = fc.relation.map((r) => btn("kz-chip", esc(r.label) + "<i>" + r.count + "</i>", has("relation", r.value), ' data-toggle="flip" data-value="' + r.value + '" data-label="' + r.label + '"')).join("");
    // 视图与排序：第三轮起从网格上方挪进左侧筛选栏，作为第一组（st.view === false 可省略）
    const view = st && st.view === false ? "" : '<section class="kz-fg kz-fg-view"><h4>视图与排序</h4><div class="kz-viewbar" data-viewbar>'
      + '<div class="kz-seg">' + ["卡片", "列表"].map((k, i) => btn("kz-tg", k, i === 0, ' data-toggle="radio" data-noop')).join("") + "</div>"
      + '<div class="kz-seg kz-seg-pool">' + ["官方", "混合", "DIY"].map((k, i) => btn("kz-tg", k, i === 0, ' data-toggle="radio" data-noop')).join("") + "</div>"
      + '<label class="kz-field kz-sort"><span>排序</span><select><option>费用</option><option>名称</option><option>推出时间</option></select></label>'
      + "</div></section>"; // 第四轮：排序单独一行，放在「官方 混合 DIY」的下面
    const fcount = '<div class="kz-fcount"><b>' + Number(st && st.count != null ? st.count : MZ.meta.cards).toLocaleString("zh") + "</b> 张命中</div>"; // 第四轮：命中数挪进筛选栏，在「视图与排序」和「类别」之间
    return '<div class="kz-filters" data-scroll>' + view + fcount
      + '<section class="kz-fg">' + fhead("类别") + '<div class="kz-seg" data-group="kind">' + kind + "</div></section>"
      + '<section class="kz-fg">' + fhead("兵种") + '<div class="kz-chips" data-group="type">' + units + "</div></section>"
      + '<section class="kz-fg">' + fhead("费用", "柱高 = 张数") + '<div class="kz-costbars" data-group="cost">' + cost + "</div></section>"
      + '<section class="kz-fg">' + fhead("国家") + '<div class="kz-ngrid" data-group="nation">' + nations + "</div></section>"
      + '<section class="kz-fg">' + fhead("稀有度") + '<div class="kz-chips" data-group="rarity">' + rarity + "</div></section>"
      + '<section class="kz-fg">' + fhead("套装", "推出时间 · 最新在前") + '<div class="kz-setlist" data-group="series">' + sets + "</div></section>"
      + '<section class="kz-fg">' + fhead("现役状态") + '<div class="kz-seg" data-group="pool">' + pool + "</div></section>"
      + '<section class="kz-fg">' + fhead("关系") + '<div class="kz-chips" data-group="relation">' + rel + "</div></section>"
      + '<section class="kz-fg"><h4>关键词</h4><label class="kz-field kz-kw"><input placeholder="搜关键词，如 闪击、重甲"></label></section>'
      + "</div>";
  };
  // 旧版的视图条（第三轮起不再使用：视图与排序已并入 filters2 的第一组；留着只为旧页面不报错，截图体检会拦下还在用它的页面）
  F.viewBar = () => '<div class="kz-viewbar kz-viewbar-legacy" data-viewbar-legacy><div class="kz-seg">' + ["卡片", "列表"].map((k, i) => btn("kz-tg", k, i === 0, ' data-toggle="radio" data-noop')).join("") + '</div><div class="kz-seg">' + ["官方", "混合", "DIY"].map((k, i) => btn("kz-tg", k, i === 0, ' data-toggle="radio" data-noop')).join("") + '</div><label class="kz-field kz-sort"><span>排序</span><select><option>费用</option><option>名称</option><option>推出时间</option></select></label></div>';
  // 已选条件汇总：命中数 + 可移除的条件（由 MZ.ui.syncFilters 按当前选中项生成）+ 清空
  F.activeFilters = () => '<div class="kz-fsum"><span class="kz-tokens" data-tokens hidden></span><button type="button" class="kz-link" data-clear-all hidden>清空全部</button></div>'; // 第四轮：命中数挪进左栏的 kz-fcount，这里只剩条件标签 + 清空
  // 卡牌放大浮层：框住卡牌，右上角取消
  F.lightbox = (c) => '<div class="kz-lb" data-lightbox hidden><div class="kz-lb-back" data-lightbox-close></div><figure class="kz-lb-frame"><button type="button" class="kz-lb-x" data-lightbox-close aria-label="取消放大">×</button><img src="' + MZ.im(c, true) + '" alt="' + esc(c.name) + '"><figcaption><b>' + esc(c.name) + "</b><span>" + esc(c.english) + " · " + c.cost + " 费 · " + esc(c.typeName) + "</span></figcaption></figure></div>";
  // 新建卡组浮层：叠在卡组库上（不跳页）。选主盟国沿用产品原有思路——一整张 5×2 国家网格、两步点选：
  // 先点主国（这时小国置灰、按不动）→ 其余 9 国解锁，再点一国即作盟国；再点主国本身 = 重新选；主国不能兼作盟国。
  // 底部一行是 默认名称 · HQ（自动）· 提示语；主国、盟国都选了「创建」才可用。逻辑在 UI.renderDeckNew。
  F.deckNew = function () {
    const tile = (n) => { const major = MZ.MAJORS.indexOf(n) >= 0;
      return '<button type="button" class="kz-dn-nation' + (major ? "" : " is-locked") + '" data-nation="' + n + '" aria-pressed="false"' + (major ? "" : " disabled") + '><img src="' + MZ.icon(n, "_k") + '" alt=""><span class="kz-dn-name">' + MZ.short(n) + '</span><span class="kz-dn-en">' + EN[n] + "</span></button>"; };
    return '<div class="kz-ov" data-overlay="deck-new" hidden><div class="kz-ov-back" data-overlay-close></div><section class="kz-ov-panel kz-dn" role="dialog" aria-label="新建卡组"><button type="button" class="kz-x" data-overlay-close aria-label="关闭">×</button>'
      + '<header class="kz-dn-head"><span class="kz-eyebrow">卡组 · 新建</span><h2>新建卡组 · 选择主国与盟国</h2><p>先点一个国家作主国，其余国家随即解锁；再点一国即作盟国。小国不能作主国，主国不能兼作盟国。</p><button type="button" class="kz-dn-mode" data-dn-mode title="切换卡组类型">官方卡组</button></header>'
      + '<div class="kz-dn-grid" data-nation-grid>' + MZ.MAJORS.concat(MZ.MINORS).map(tile).join("") + "</div>"
      + '<footer class="kz-dn-foot"><div class="kz-dn-default"><span>默认名称 <b data-dn-name>先选主国</b></span><span>HQ <b data-dn-hq>—</b></span><span class="kz-dn-hint" data-dn-hint>请选择主国</span></div>'
      + '<div class="kz-dn-caps" data-dn-caps hidden><label>主国上限 <input type="number" min="0" max="40" value="28"></label><label>盟国上限 <input type="number" min="0" max="40" value="12"></label></div>'
      + '<div class="kz-dn-actions"><button type="button" class="kz-btn" data-overlay-close>取消</button><a class="kz-btn kz-pri" href="/?p=deck-edit" data-dn-create aria-disabled="true">创建并进入编辑器</a></div></footer></section></div>';
  };
  // 卡组卡：与卡牌同一比例（416 : 585），封面 = 该卡组的封面卡（可用操作区的「设置封面」换）。点击后 is-open：置于顶层并向下伸展出操作按钮
  const DECK_ART = { "苏美 · 钢铁洪流": "T-34-85", "英苏 · 反制防线": "喷火 Mk IIa", "德日 · 闪击": "Ju 87 B 斯图卡", "日德 · 舰载速攻": "航母战", "美英 · 战略轰炸": "B-17 飞行堡垒" };
  MZ.cover = {}; // 换过的封面：卡组 id → 卡牌 id。接了接口时（bridge.js）存进设置里的 deckCovers
  MZ.coverCard = (d, i) => (MZ.cover[d.id] && MZ.find(MZ.cover[d.id])) || MZ.byName(DECK_ART[d.name]) || MZ.spread(MZ.pick({ nation: d.main }), 7)[i % 7] || MZ.detailCard;
  MZ.deckArt = (d, i) => MZ.im(MZ.coverCard(d, i), true);
  // 每套卡组的卡表（样机用，确定性生成）：封面卡 + 主国 13 种 + 盟国 4 种，各带张数，按费用从低到高。
  // 真实卡组带 _lines（接口给的卡表，bridge.js 整理成同样的 { c, n } 结构），有就直接用
  MZ.deckLines = function (d, i) {
    if (d._lines) return d._lines;
    const main = MZ.spread(MZ.pick({ nation: d.main }), 15).slice(0, 13), ally = d.ally === d.main ? [] : MZ.spread(MZ.pick({ nation: d.ally }), 6).slice(0, 4);
    return MZ.dedupe([MZ.coverCard(d, i)].concat(main, ally)).map((c, k) => ({ c, n: 1 + ((i * 5 + k * 7) % 3) })).sort((a, b) => (a.c.cost - b.c.cost) || a.c.name.localeCompare(b.c.name, "zh"));
  };
  MZ.deckActs = [["编辑卡组", "edit"], ["设置封面", "cover"], ["数据分析", "analysis"], ["复制代码", "copy"], ["导出图片", "image"], ["克隆", "clone"], ["高亮卡牌", "star"], ["删除", "delete"]];
  F.deckCards = function () {
    return '<div class="kz-dcards">' + MZ.decks.map((d, i) => '<article class="kz-dcard" data-deck-card data-deck="' + i + '" tabindex="0"><figure class="kz-dc-art"><img src="' + MZ.deckArt(d, i) + '" alt=""></figure>'
      + '<span class="kz-dc-body"><b class="kz-dc-name">' + esc(d.name) + '</b><span class="kz-dc-meta"><img src="' + MZ.icon(d.main, "_k") + '" alt="">' + (d.ally !== d.main ? '<img src="' + MZ.icon(d.ally, "_k") + '" alt="">' : "") + "<span>" + esc(MZ.short(d.main)) + " + " + esc(MZ.short(d.ally)) + "</span>" + (d.star ? '<i class="kz-star on">★</i>' : "") + "</span>"
      + '<span class="kz-dc-count"><b>' + d.cards + "</b> / " + d.cap + "<time>" + d.updated + "</time></span></span>"
      + '<span class="kz-dc-acts">' + MZ.deckActs.map((a, j) => '<button type="button" class="kz-btn' + (j === 0 ? " kz-pri" : "") + (a[1] === "delete" ? " kz-danger" : "") + '" data-deck-act="' + a[1] + '" style="--n:' + j + '">' + a[0] + "</button>").join("") + "</span></article>").join("")
      + '<button type="button" class="kz-dcard kz-dc-new" data-deck-new><i>+</i><b>新建卡组</b><small>选主国与盟国</small></button></div>';
  };
  // 设置卡组封面浮层：标题居中加粗；中间是这套卡组的全部卡牌，按费用从低到高；底部「取消 / 确认」居中。内容在 UI.openCover 里按卡组填
  F.deckCover = () => '<div class="kz-ov kz-cover" data-overlay="deck-cover" hidden><div class="kz-ov-back" data-overlay-close></div><section class="kz-ov-panel kz-cv" role="dialog" aria-label="设置卡组封面"><button type="button" class="kz-x" data-overlay-close aria-label="关闭">×</button>'
    + '<h2 class="kz-cv-title">设置卡组封面</h2><p class="kz-cv-sub" data-cv-sub></p><div class="kz-cv-grid" data-cover-grid data-scroll></div>'
    + '<footer class="kz-cv-act"><button type="button" class="kz-btn" data-overlay-close>取消</button><button type="button" class="kz-btn kz-pri" data-cover-confirm>确认</button></footer></section></div>';
  // 卡组库的筛选：标题与提示语之间的「筛选」按钮 + 下拉面板（主国 / 盟国 / 张数 / 星标）。过滤逻辑在 UI.applyDeckFilter
  F.deckFilterBtn = () => '<button type="button" class="kz-dfbtn" data-deck-filter aria-expanded="false">筛选<i data-df-badge hidden></i></button>';
  // 第四轮：面板观感对齐卡牌库筛选栏（.kz-fg 分组）；国家是一整张格、先点主国再点盟国（逻辑同新建卡组，UI.renderDeckFilter 同步选中态）；
  // 「现役状态」加在张数前面（全部 / 现役 / 预备）。过滤在 UI.applyDeckFilter
  F.deckFilterPanel = () => '<div class="kz-df" data-df-panel hidden>'
    + '<section class="kz-fg"><h4>国家<small>先点主国，再点盟国</small></h4><div class="kz-df-nations" data-df-nations>'
    + MZ.MAJORS.concat(MZ.MINORS).map((n) => { const major = MZ.MAJORS.indexOf(n) >= 0;
      return '<button type="button" class="kz-nation' + (major ? " major" : " minor is-locked") + '" data-df-n="' + n + '" aria-pressed="false"' + (major ? "" : " disabled") + '><img src="' + MZ.icon(n, "_k") + '" alt=""><b>' + MZ.short(n) + "</b></button>"; }).join("")
    + "</div></section>"
    + '<section class="kz-fg"><h4>现役状态</h4><div class="kz-df-opts" data-df-group="status">' + [["", "全部"], ["现役", "现役"], ["预备", "预备"]].map((o) => btn("kz-df-o", "<span>" + o[1] + "</span>", !o[0], ' data-df-o data-value="' + o[0] + '"')).join("") + "</div></section>"
    + '<section class="kz-fg"><h4>张数</h4><div class="kz-df-opts" data-df-group="state">' + [["", "全部"], ["full", "已满"], ["part", "未满"]].map((o) => btn("kz-df-o", "<span>" + o[1] + "</span>", !o[0], ' data-df-o data-value="' + o[0] + '"')).join("") + "</div></section>"
    + '<section class="kz-fg"><h4>星标</h4><div class="kz-df-opts" data-df-group="star">' + [["", "全部"], ["on", "已标星"]].map((o) => btn("kz-df-o", "<span>" + o[1] + "</span>", !o[0], ' data-df-o data-value="' + o[0] + '"')).join("") + "</div></section>"
    + '<footer class="kz-df-foot"><span data-df-count>7 套</span><button type="button" class="kz-link" data-df-clear-all>清除</button><button type="button" class="kz-btn kz-pri" data-df-done>完成</button></footer></div>';
  // 设置页的「导入与导出」：卡组、DIY 两对导入导出都集中在这里（其他页面不再出现）
  F.ioSection = () => '<section class="kz-set wide kz-io" data-io><h2>导入与导出<span>卡组、DIY 的导入导出都集中在这里</span></h2><div class="kz-io-grid">'
    + '<div class="kz-io-card"><header><b>卡组</b><span>zip 包 · 含卡表、封面与代码</span></header><p>换电脑或备份时整包迁移；导出范围在下方「导出与删除」里设置。</p><div class="kz-io-btns"><button type="button" class="kz-btn">导入卡组 zip</button><button type="button" class="kz-btn">导出卡组 zip</button></div></div>'
    + '<div class="kz-io-card"><header><b>DIY 卡牌</b><span>zip 包 · 卡面与模板</span></header><p>DIY 压缩包可以整包导入另一台电脑的 DIY 库，编号重复的卡会跳过。</p><div class="kz-io-btns"><button type="button" class="kz-btn">导入 DIY zip</button><button type="button" class="kz-btn">导出 DIY zip</button></div></div>'
    + "</div></section>";
  // 「筛选已生效」示例状态：国家 = 苏联、类别 = 单位（命中数为工作台接口的真实值）
  MZ.FILTERED = { on: { kind: "单位", nation: ["04苏联"] }, count: 168, list: MZ.dedupe([MZ.detailCard].concat(MZ.pick({ nation: "04苏联", unit: true }))) };

  /* ---------- 交互（事件委托；外观全部交给方案 CSS）---------- */
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* file:// 下可能不可用 */ } }
  };
  const UI = (MZ.ui = {});
  // 弹层开着时在 body 上记一个状态（body[data-lb="open"] / body[data-ov="deck-new"]），方案 CSS 和截图工具都靠它判断
  const flag = (el, on) => {
    if (el.hasAttribute("data-lightbox")) { if (on) document.body.dataset.lb = "open"; else delete document.body.dataset.lb; }
    else if (el.hasAttribute("data-overlay")) { if (on) document.body.dataset.ov = el.dataset.overlay; else delete document.body.dataset.ov; }
  };
  // 弹层开合：去掉 hidden → 强制回流 → 加 is-in（方案在 is-in 前后两个状态之间写过渡）；关闭 380ms 后补回 hidden
  UI.show = (el) => { if (!el) return; el.hidden = false; flag(el, true); void el.offsetWidth; el.classList.add("is-in"); };
  UI.hide = (el) => { if (!el || el.hidden) return; el.classList.remove("is-in"); flag(el, false); setTimeout(() => { if (!el.classList.contains("is-in")) el.hidden = true; }, 380); };
  UI.setBar = (collapsed) => { document.body.dataset.bar = collapsed ? "collapsed" : "open"; store.set("kz.bar", document.body.dataset.bar); };
  const GROUP_NAME = { kind: "类别", type: "兵种", cost: "费用", nation: "国家", rarity: "稀有度", series: "套装", pool: "现役", relation: "关系" };
  UI.range = (vals) => {
    const n = vals.map(Number).sort((a, b) => a - b), out = [];
    for (let i = 0; i < n.length; i++) { let j = i; while (n[j + 1] === n[j] + 1) j++; out.push(i === j ? n[i] : n[i] + "–" + n[j]); i = j; }
    return out.join("、");
  };
  UI.syncFilters = function (root) {
    root = root || document;
    root.querySelectorAll("[data-tokens]").forEach((box) => {
      const parts = [];
      root.querySelectorAll("[data-group]").forEach((g) => {
        const name = GROUP_NAME[g.dataset.group];
        if (!name) return;
        const vals = [...g.querySelectorAll(".on")].filter((b) => !b.hasAttribute("data-all")).map((b) => b.dataset.label || b.textContent);
        if (vals.length) parts.push({ g: g.dataset.group, name, label: g.dataset.group === "cost" ? UI.range(vals) : vals.join("、") });
      });
      box.innerHTML = parts.map((p) => '<button type="button" class="kz-token" data-token="' + p.g + '"><b>' + p.name + "</b> " + MZ.esc(p.label) + "<i>×</i></button>").join("");
      box.hidden = !parts.length;
      const all = root.querySelector("[data-clear-all]");
      if (all) all.hidden = !parts.length;
    });
  };
  const clearGroup = (g) => { g.querySelectorAll(".on").forEach((b) => b.classList.remove("on")); const all = g.querySelector("[data-all]"); if (all) all.classList.add("on"); };

  /* ---------- 第三轮：新建卡组（两步点选）、设置封面、卡组筛选 ---------- */
  const DN = (MZ.dn = { main: null, ally: null, mode: "official" }); // 新建卡组浮层里的选择状态
  UI.renderDeckNew = function () {
    const panel = document.querySelector('[data-overlay="deck-new"]');
    if (!panel || !panel.querySelector("[data-nation-grid]")) return;
    const main = DN.main, ally = DN.ally;
    panel.querySelectorAll("[data-nation]").forEach((b) => {
      const n = b.dataset.nation, major = MZ.MAJORS.indexOf(n) >= 0, isMain = n === main, isAlly = n === ally, locked = !main && !major;
      b.classList.toggle("is-main", isMain); b.classList.toggle("is-ally", isAlly); b.classList.toggle("is-locked", locked);
      b.disabled = locked; b.setAttribute("aria-pressed", isMain || isAlly ? "true" : "false");
      let badge = b.querySelector(".kz-dn-badge");
      if (isMain || isAlly) {
        if (!badge) { badge = document.createElement("i"); badge.className = "kz-dn-badge"; b.appendChild(badge); }
        badge.textContent = isMain ? "主国" : "盟国";
      } else if (badge) badge.remove();
    });
    const q = (s) => panel.querySelector(s), hq = main ? MZ.hqs.filter((h) => h.nation === main && h.is_default)[0] : null;
    const name = q("[data-dn-name]"), hqEl = q("[data-dn-hq]"), hint = q("[data-dn-hint]"), create = q("[data-dn-create]"), caps = q("[data-dn-caps]"), mode = q("[data-dn-mode]");
    // 默认名称沿用产品规则：<主国简称>卡组 <同前缀的最大序号 + 1>
    if (name) {
      const prefix = main ? MZ.short(main) + "卡组 " : "";
      let max = 0;
      MZ.decks.forEach((d) => { const m = String(d.name || "").match(new RegExp("^" + prefix + "(\\d+)$")); if (m) max = Math.max(max, Number(m[1])); });
      name.textContent = main ? prefix + (max + 1) : "先选主国";
    }
    if (hqEl) hqEl.textContent = hq ? hq.name + "（自动）" : "—";
    if (hint) hint.textContent = !main ? "请选择主国" : !ally ? "请选择盟国" : "主国：" + MZ.short(main) + " · 盟国：" + MZ.short(ally);
    const ok = !!(main && ally);
    if (create) { create.setAttribute("aria-disabled", ok ? "false" : "true"); create.classList.toggle("is-off", !ok); }
    if (caps) caps.hidden = DN.mode !== "diy";
    if (mode) mode.textContent = DN.mode === "diy" ? "DIY 卡组" : "官方卡组";
  };
  UI.resetDeckNew = function () { DN.main = null; DN.ally = null; UI.renderDeckNew(); };
  // 设置封面：按卡组填浮层内容。卡表按费用从低到高；当前封面的卡处于选中态
  UI.openCover = function (i) {
    const d = MZ.decks[i], ov = document.querySelector('[data-overlay="deck-cover"]');
    if (!d || !ov) return;
    const lines = MZ.deckLines(d, i), cur = MZ.coverCard(d, i);
    const sub = ov.querySelector("[data-cv-sub]"), grid = ov.querySelector("[data-cover-grid]");
    if (sub) sub.textContent = MZ.short(d.main) + " + " + MZ.short(d.ally) + " · " + lines.length + " 种卡牌 · 按费用从低到高";
    if (grid) grid.innerHTML = lines.map((l) => { const on = l.c === cur;
      return '<button type="button" class="kz-cv-card' + (on ? " is-on" : "") + '" data-cover-pick data-id="' + esc(l.c.id) + '" data-name="' + esc(l.c.name) + '" data-cost="' + l.c.cost + '" aria-pressed="' + on + '"><img src="' + l.c.t + '" alt="' + esc(l.c.name) + '"><span class="kz-cv-cost"><b>' + l.c.cost + "</b>K</span><span class=\"kz-cv-name\">" + esc(l.c.name) + '</span><i class="kz-cv-n">×' + l.n + "</i></button>"; }).join("");
    ov.dataset.deck = i;
    UI.show(ov);
  };
  // 卡组筛选：国家（两步选：先主国后盟国，逻辑同新建卡组）/ 现役状态 / 张数 / 星标，真的会隐藏不符合的卡组卡
  MZ.dff = { main: "", ally: "", status: "", state: "", star: "" };
  MZ.decks.forEach((d, i) => { d.status = i % 3 === 2 ? "预备" : "现役"; }); // 样机：现役 / 预备是确定性示例；真实程序按卡组里是否含预备卡来算
  UI.applyDeckFilter = function () {
    const f = MZ.dff; let n = 0;
    document.querySelectorAll("[data-deck-card]").forEach((el) => {
      const d = MZ.decks[Number(el.dataset.deck)];
      const ok = !!d && (!f.main || d.main === f.main) && (!f.ally || d.ally === f.ally) && (!f.status || d.status === f.status) && (!f.state || (f.state === "full" ? d.cards >= d.cap : d.cards < d.cap)) && (!f.star || !!d.star);
      el.hidden = !ok; if (ok) n++; else el.classList.remove("is-open");
    });
    const act = Object.keys(f).filter((k) => f[k]).length;
    document.querySelectorAll("[data-df-count]").forEach((s) => { s.textContent = n + " / " + MZ.decks.length + " 套"; });
    document.querySelectorAll("[data-df-badge]").forEach((s) => { s.textContent = act; s.hidden = !act; });
    document.querySelectorAll("[data-deck-filter]").forEach((b) => b.classList.toggle("on", !!act));
    return n;
  };
  // 筛选面板是贴着「筛选」按钮的下拉层（fixed 定位，按按钮位置摆放；下方放不下就翻到上方）
  UI.toggleDeckFilter = function (open) {
    const p = document.querySelector("[data-df-panel]"), b = document.querySelector("[data-deck-filter]");
    if (!p) return;
    open = open === undefined ? p.hidden : open;
    if (open === !p.hidden) return;
    if (open) {
      UI.renderDeckFilter();
      p.hidden = false;
      if (b) {
        const r = b.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight;
        p.style.left = Math.max(12, Math.min(r.left, innerWidth - w - 12)) + "px";
        p.style.top = (r.bottom + 8 + h > innerHeight ? Math.max(12, r.top - h - 8) : r.bottom + 8) + "px";
      }
      void p.offsetWidth; p.classList.add("is-in");
    } else {
      p.classList.remove("is-in");
      setTimeout(() => { if (!p.classList.contains("is-in")) p.hidden = true; }, 380);
    }
    if (b) b.setAttribute("aria-expanded", open ? "true" : "false");
  };
  // 第四轮：卡组筛选的国家格两步点选——选中态同步（主国 / 盟国徽标、没选主国前小国锁住），镜像新建卡组的 renderDeckNew
  UI.renderDeckFilter = function () {
    const p = document.querySelector("[data-df-panel]");
    if (!p || !p.querySelector("[data-df-n]")) return;
    const main = MZ.dff.main, ally = MZ.dff.ally;
    p.querySelectorAll("[data-df-n]").forEach((b) => {
      const n = b.dataset.dfN, isMain = n === main, isAlly = n === ally, locked = !main && MZ.MAJORS.indexOf(n) < 0;
      b.classList.toggle("is-main", isMain); b.classList.toggle("is-ally", isAlly); b.classList.toggle("is-locked", locked);
      b.disabled = locked; b.setAttribute("aria-pressed", isMain || isAlly ? "true" : "false");
      let badge = b.querySelector(".kz-dn-badge");
      if (isMain || isAlly) {
        if (!badge) { badge = document.createElement("i"); badge.className = "kz-dn-badge"; b.appendChild(badge); }
        badge.textContent = isMain ? "主国" : "盟国";
      } else if (badge) badge.remove();
    });
  };
  document.addEventListener("click", (e) => {
    const t = (sel) => e.target.closest(sel);
    let el;
    // 卡组筛选面板开着时，点到面板和「筛选」按钮以外的地方就收起（后面的各种点击照常处理）
    if (!e.target.closest("[data-df-panel], [data-deck-filter]")) UI.toggleDeckFilter(false);
    if ((el = t("[data-bar-toggle]"))) { e.preventDefault(); UI.setBar(document.body.dataset.bar !== "collapsed"); return; }
    if ((el = t("[data-zoom]")) || (e.target.matches && e.target.matches(".kz-detail .kz-dimg img") && document.querySelector("[data-lightbox]"))) { e.preventDefault(); UI.show(document.querySelector("[data-lightbox]")); return; }
    if ((el = t("[data-lightbox]")) && (el === e.target || t("[data-lightbox-close]"))) { UI.hide(el); return; } // 取消键 / 背景
    if ((el = t("[data-deck-new]"))) {
      const ov = document.querySelector('[data-overlay="deck-new"]');
      if (ov) { e.preventDefault(); UI.resetDeckNew(); UI.show(ov); }
      else if (!el.getAttribute("href")) { e.preventDefault(); location.href = "/?p=decks&new=1"; }
      return;
    }
    if ((el = t("[data-overlay]")) && (el === e.target || t("[data-overlay-close]"))) { UI.hide(el); return; } // 取消 / × / 背景
    // 新建卡组：两步点选（同产品原有逻辑）。没选主国时小国是 disabled，点不到；这里再挡一道保险
    if (t("[data-dn-mode]")) { DN.mode = DN.mode === "diy" ? "official" : "diy"; UI.renderDeckNew(); return; }
    if ((el = t("[data-nation]")) && el.closest('[data-overlay="deck-new"]')) {
      const n = el.dataset.nation;
      if (!DN.main) { if (MZ.MAJORS.indexOf(n) < 0) return; DN.main = n; }
      else if (n === DN.main) { DN.main = null; DN.ally = null; }
      else DN.ally = DN.ally === n ? null : n;
      UI.renderDeckNew(); return;
    }
    if ((el = t("[data-dn-create]"))) {
      if (el.getAttribute("aria-disabled") === "true") { e.preventDefault(); return; }
      if (!MZ.api || !MZ.api.createDeck) return; // 没接接口（样机）：保持原样，跳到示例页
      // 「创建并进入编辑器」：真的建一套卡组，再进编辑器。新版编辑器页面还没做成真的，先进旧版编辑器
      e.preventDefault();
      if (!DN.main || !DN.ally || MZ.creating) return;
      const payload = { mode: DN.mode, mainNation: DN.main, allyNation: DN.ally };
      if (DN.mode === "diy") {
        const caps = document.querySelector("[data-dn-caps]");
        const inputs = caps ? caps.querySelectorAll("input[type=number]") : [];
        const num = (n) => (inputs[n] && Number(inputs[n].value)) || 0;
        payload.mainCap = num(0) || 28; payload.allyCap = num(1) || 12;
      }
      MZ.creating = true;
      // 建好就离开本页。万一响应里没有卡组 id（后端不该这样），也不能按「创建失败」留在原地——卡组其实已经建了，再点会重复建
      MZ.api.createDeck(payload).then((deck) => { location.href = deck && deck.id ? "/app.html#/decks/" + encodeURIComponent(deck.id) + "/edit" : "/?p=decks"; })
        .catch(() => { MZ.creating = false; el.textContent = "创建失败，请重试"; setTimeout(() => { el.textContent = "创建并进入编辑器"; }, 2500); });
      return;
    }
    // 卡组操作里接了接口的一项：「编辑卡组」。其余（复制代码 / 导出图片 / 克隆 / 高亮 / 删除）目前还是样机的演示按钮，点了没有效果
    if ((el = t("[data-deck-act]")) && el.dataset.deckAct === "edit") {
      const d = MZ.decks[Number(el.closest("[data-deck-card]").dataset.deck)];
      if (d && d.id) location.href = "/app.html#/decks/" + encodeURIComponent(d.id) + "/edit";
      return;
    }
    // 设置封面：打开浮层 → 选一张（单选）→ 确认后这套卡组的封面换成它；取消 / 背景 / Esc 不改
    if ((el = t("[data-deck-act]")) && el.dataset.deckAct === "cover") { UI.openCover(Number(el.closest("[data-deck-card]").dataset.deck)); return; }
    if ((el = t("[data-cover-pick]"))) {
      el.closest('[data-overlay="deck-cover"]').querySelectorAll("[data-cover-pick].is-on").forEach((b) => { b.classList.remove("is-on"); b.setAttribute("aria-pressed", "false"); });
      el.classList.add("is-on"); el.setAttribute("aria-pressed", "true"); return;
    }
    if (t("[data-cover-confirm]")) {
      const ov = document.querySelector('[data-overlay="deck-cover"]'), pick = ov ? ov.querySelector("[data-cover-pick].is-on") : null, i = ov ? Number(ov.dataset.deck) : -1;
      const card = pick ? MZ.find(pick.dataset.id) : null, img = document.querySelector('[data-deck-card][data-deck="' + i + '"] .kz-dc-art img');
      const d = MZ.decks[i], before = d ? MZ.cover[d.id] : undefined;
      if (card && d) MZ.cover[d.id] = card.id;
      if (card && img) img.src = MZ.im(card, true);
      if (ov) UI.hide(ov);
      // 接了接口就存进设置。没存上就把封面退回原样，并重新打开浮层、在说明行里告知（还没有提示组件）
      if (card && d && MZ.api && MZ.api.setCover) MZ.api.setCover(d.id, card.id, card.name).catch(() => {
        MZ.cover[d.id] = before;
        if (img) img.src = MZ.deckArt(d, i);
        UI.openCover(i);
        const sub = ov && ov.querySelector("[data-cv-sub]");
        if (sub) sub.textContent = "封面没有保存成功，请重试";
      });
      return;
    }
    // 卡组筛选面板
    if ((el = t("[data-deck-filter]"))) { e.preventDefault(); UI.renderDeckFilter(); UI.toggleDeckFilter(); return; }
    if ((el = t("[data-df-o]"))) {
      const g = el.closest("[data-df-group]");
      g.querySelectorAll(".on").forEach((b) => b.classList.remove("on")); el.classList.add("on");
      MZ.dff[g.dataset.dfGroup] = el.dataset.value; UI.applyDeckFilter(); return;
    }
    if (t("[data-df-done]")) { UI.toggleDeckFilter(false); return; }
    // 国家格：先点 = 主国（小国锁着点不到），再点 = 盟国；再点主国 = 清空两国；再点盟国 = 只清盟国
    if ((el = t("[data-df-n]")) && el.closest("[data-df-panel]")) {
      const n = el.dataset.dfN;
      if (!MZ.dff.main) { if (MZ.MAJORS.indexOf(n) < 0) return; MZ.dff.main = n; }
      else if (n === MZ.dff.main) { MZ.dff.main = ""; MZ.dff.ally = ""; }
      else MZ.dff.ally = MZ.dff.ally === n ? "" : n;
      UI.renderDeckFilter(); UI.applyDeckFilter(); return;
    }
    if (t("[data-df-clear-all]")) {
      Object.keys(MZ.dff).forEach((k) => { MZ.dff[k] = ""; });
      document.querySelectorAll("[data-df-group]").forEach((g) => { g.querySelectorAll(".on").forEach((b) => b.classList.remove("on")); const all = g.querySelector('[data-value=""]'); if (all) all.classList.add("on"); });
      UI.renderDeckFilter(); UI.applyDeckFilter(); return;
    }
    if ((el = t("[data-deck-card]")) && !e.target.closest(".kz-dc-acts")) {
      const was = el.classList.contains("is-open");
      document.querySelectorAll("[data-deck-card].is-open").forEach((c) => c.classList.remove("is-open"));
      if (!was) el.classList.add("is-open");
      return;
    }
    // 「精确数值输入」设置：关掉后 DIY 滑杆的数值输入簇整体隐藏（body[data-precise]），状态跨页面保持。
    // 点在文字上时浏览器会给里面的勾选框补发一次 click（一共两次），在这里翻转就会翻回去：所以不翻转，
    // 等浏览器处理完，按勾选框此刻的实际状态同步
    if ((el = t("[data-precise-toggle]"))) {
      setTimeout(() => {
        const box = el.querySelector("input"), on = box ? box.checked : document.body.dataset.precise !== "off";
        document.body.dataset.precise = on ? "on" : "off"; store.set("kz.precise", document.body.dataset.precise);
        el.classList.toggle("on", on);
      }, 0);
      return;
    }
    // 滑杆的 0.1 加减小按钮：同步数值框和滑杆本体
    if ((el = t("[data-step]"))) {
      const box = el.closest(".kz-num"), num = box && box.querySelector("input[type=number]"), f = el.closest(".kz-field"), rng = f && f.querySelector("input[type=range]");
      if (num) { const v = Math.max(0, Math.min(100, Number(num.value) + Number(el.dataset.step) * 0.1)); num.value = v.toFixed(1); if (rng) rng.value = Math.round(v); }
      return;
    }
    if ((el = t("[data-token]"))) { document.querySelectorAll('[data-group="' + el.dataset.token + '"]').forEach(clearGroup); UI.syncFilters(); return; }
    if ((el = t("[data-clear]"))) { clearGroup(el.closest(".kz-fg")); UI.syncFilters(); return; }
    if (t("[data-clear-all]")) { document.querySelectorAll("[data-group]").forEach(clearGroup); UI.syncFilters(); return; }
    if ((el = t("[data-toggle]")) && !el.hasAttribute("data-noop")) {
      if (el.dataset.toggle === "radio") [...el.parentElement.querySelectorAll(".on")].forEach((b) => b.classList.remove("on"));
      el.classList.toggle("on");
      if (el.dataset.toggle === "radio") el.classList.add("on");
      UI.syncFilters();
    }
  });
  document.addEventListener("input", (e) => { // 第四轮：滑杆数值框直接输入，回写到滑杆本体
    if (e.target && e.target.matches && e.target.matches(".kz-num input[type=number]")) {
      const f = e.target.closest(".kz-field"), rng = f && f.querySelector("input[type=range]");
      if (rng) rng.value = Math.max(0, Math.min(100, Number(e.target.value) || 0));
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const dfp = document.querySelector("[data-df-panel]");
    if (dfp && !dfp.hidden) { UI.toggleDeckFilter(false); return; }
    const lb = document.querySelector("[data-lightbox]:not([hidden])"), ov = document.querySelector("[data-overlay]:not([hidden])");
    if (lb) UI.hide(lb); else if (ov) UI.hide(ov);
  });

  /* ---------- 就绪判定与启动 ---------- */
  MZ.ready = function () {
    const imgs = Array.prototype.slice.call(document.images);
    const done = () => { window.__ready = true; };
    const waitImgs = () => Promise.all(imgs.map((i) => (i.complete ? Promise.resolve() : new Promise((r) => { i.onload = i.onerror = r; })))).then(() => new Promise((r) => setTimeout(r, 90))); // headless 下 rAF 可能不触发，用定时器留出一帧排版时间
    Promise.all([document.fonts.ready, waitImgs()]).then(done, done);
  };
  MZ.boot = function () {
    const q = new URLSearchParams(location.search); const hp = new URLSearchParams(location.hash.slice(1)); const get = k => q.get(k) || hp.get(k);
    MZ.param = (k) => q.get(k);
    if (q.has("reset")) store.set("kz.bar", null); // 截图工具用：每次从「顶栏展开」的默认状态开始
    document.body.dataset.bar = store.get("kz.bar") === "collapsed" ? "collapsed" : "open";
    document.body.dataset.precise = store.get("kz.precise") === "off" ? "off" : "on"; // 「精确数值输入」（第四轮）：控制 DIY 滑杆数值输入簇的显隐
    const scene = get("p") || "home";
    const fn = (window.SCENES || {})[scene];
    if (!fn) { document.body.innerHTML = "<pre style=\"padding:24px\">缺少场景：" + esc(scene) + "</pre>"; window.__ready = true; return; }
    document.body.innerHTML = fn() || "";
    document.body.dataset.scene = scene;
    // 第四轮：收起细条 = 字标 + 当前功能区名（卡牌库再带「N 张 · 官方」）；展开态没有这些，页面页头也不再重复
    const miniBrand = document.querySelector(".bar-mini .brand");
    if (miniBrand) {
      const crumb = document.createElement("b");
      crumb.className = "bar-sec";
      crumb.textContent = ((MZ.NAV.find((n) => n[0] === scene) || [])[1]) || scene;
      miniBrand.after(crumb);
      if (scene === "cards") {
        const sub = document.createElement("span");
        sub.className = "bar-sub";
        sub.textContent = Number(MZ.meta.cards).toLocaleString("zh") + " 张 · 官方";
        crumb.after(sub);
      }
    }
    // 方案自己的挂载逻辑（window.MOUNT[scene](body)）：绑定事件、注入装饰元素等
    const mount = (window.MOUNT || {})[scene];
    if (mount) mount(document.body);
    UI.syncFilters();
    UI.applyDeckFilter();
    const pc = document.querySelector("[data-precise-toggle]");
    if (pc) { const on = document.body.dataset.precise !== "off"; pc.classList.toggle("on", on); const box = pc.querySelector("input"); if (box) box.checked = on; }
    // 从别的页面点「新建卡组」过来：直接在卡组库上打开浮层（每次打开都从「还没选」开始，同产品原有行为）
    const ov = document.querySelector('[data-overlay="deck-new"]');
    if (get("new") && ov) { UI.resetDeckNew(); ov.hidden = false; flag(ov, true); ov.classList.add("is-in"); }
    MZ.ready();
  };
  // 接了真数据桥（bridge.js 会置 MZ.deferBoot）时，由它在接口数据到齐后再启动，整页只渲染一次；没有桥就照常启动
  document.addEventListener("DOMContentLoaded", function () { if (!MZ.deferBoot) MZ.boot(); });
})();
