// live.js —— 真数据模式下的功能接线：卡牌库的筛选 / 搜索 / 排序 / DIY 卡、卡牌详情与「加入卡组 / 送入白板」、
// 卡组操作、设置页、首页的真实内容、快捷键。
// 只有 bridge.js 加载成功（MZ.api.request 存在）时才工作，并把自己生成的界面全部标上 kz-live 前缀、样式放在 live.css。
// 样机、版式比对（design/parity.mjs 会屏蔽 bridge.js）时本文件一开始就退出，页面与批准样机完全一致。
// 事件都挂在 document 上、排在 base.js 的同名监听之后：base.js 先切换选中样式和条件标签，这里再按新的页面状态查询、重渲染。
(function () {
  "use strict";
  const MZ = window.MZ;
  const LIVE = (MZ.live = !!(MZ.api && MZ.api.request));
  if (!LIVE) return;
  const esc = MZ.esc;
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const $ = (sel, root) => (root || document).querySelector(sel);
  const API = (path, method, body) => MZ.api.request(path, { method: method || "GET" }, body);
  const save = (patch) => MZ.api.saveSettings(patch).catch(() => toast("设置没有保存成功", "bad"));
  const pad = (n) => (n < 10 ? "0" : "") + n;
  const MMDD = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(iso || "")); return m ? m[2] + "-" + m[3] : ""; };
  const MMDDHM = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(iso || "")); return m ? m[2] + "-" + m[3] + " " + m[4] + ":" + m[5] : ""; };
  const today = () => { const d = new Date(); return pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const local = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* 读不了本机记录就只在本次有效 */ } }
  };
  const typing = (ev) => { const t = ev.target; return !!t && typeof t.matches === "function" && (t.matches("input, textarea, select") || t.isContentEditable); };

  /* ---------- 提示条 / 对话框 / 复制 / 下载 ---------- */
  let toastBox = null;
  function toast(msg, kind) {
    if (!toastBox) { toastBox = document.createElement("div"); toastBox.className = "kz-live-toasts"; document.body.appendChild(toastBox); }
    const t = document.createElement("div");
    t.className = "kz-live-toast" + (kind ? " is-" + kind : "");
    t.setAttribute("role", "status");
    t.textContent = msg;
    toastBox.appendChild(t);
    requestAnimationFrame(() => t.classList.add("is-in"));
    setTimeout(() => { t.classList.remove("is-in"); setTimeout(() => t.remove(), 260); }, kind === "bad" ? 5200 : 2800);
    while (toastBox.children.length > 4) toastBox.firstElementChild.remove();
  }
  MZ.toast = toast;
  // 整页重载（卡组列表变了之后）还能把结果告诉用户：先记在会话存储里，下一页启动时弹出来
  function flash(msg, kind) { try { sessionStorage.setItem("kz.live.toast", JSON.stringify([msg, kind || ""])); } catch (e) { /* 记不了就直接重载 */ } location.reload(); }

  // 对话框：外壳、头部、底部操作行用皮肤里现成的浮层样式（新建卡组浮层那一套），内容区是 kz-live-body。
  // 同一时间只开一个；取消键 / 点背景 / Esc 由 base.js 的浮层通用逻辑关闭，这里负责关掉后把节点移除
  let dlg = null;
  function closeDialog() {
    const ov = dlg; dlg = null;
    if (ov) MZ.ui.hide(ov);
  }
  function dialog(opt) {
    closeDialog();
    const ov = document.createElement("div");
    ov.className = "kz-ov kz-live-dlg";
    ov.setAttribute("data-overlay", "live");
    ov.innerHTML = '<div class="kz-ov-back" data-overlay-close></div><section class="kz-ov-panel kz-dn kz-live-panel' + (opt.wide ? " is-wide" : "") + '" role="dialog" aria-label="' + esc(opt.title) + '">'
      + '<button type="button" class="kz-x" data-overlay-close aria-label="关闭">×</button>'
      + '<header class="kz-dn-head"><h2>' + esc(opt.title) + "</h2>" + (opt.sub ? "<p>" + esc(opt.sub) + "</p>" : "") + "</header>"
      + '<div class="kz-live-body" data-scroll>' + (opt.body || "") + "</div>"
      + '<footer class="kz-dn-foot"><div class="kz-dn-actions">' + (opt.actions || []).map((a, i) => '<button type="button" class="kz-btn' + (a.pri ? " kz-pri" : "") + (a.danger ? " kz-danger" : "") + '" data-live-act="' + i + '">' + esc(a.label) + "</button>").join("") + "</div></footer></section>";
    document.body.appendChild(ov);
    dlg = ov;
    MZ.ui.show(ov);
    // 不管是谁关的（取消键 / 点背景 / Esc / 程序），收起动画放完就把节点移除，不在页面里留一份看不见的对话框
    const timer = setInterval(() => { if (ov.hidden || !ov.isConnected) { ov.remove(); clearInterval(timer); } }, 300);
    const close = () => closeDialog();
    // 选择行：同一组里单选
    ov.addEventListener("click", (ev) => {
      const row = ev.target.closest("[data-live-pick]");
      if (row) { $$("[data-live-pick]", row.parentElement).forEach((r) => r.classList.toggle("on", r === row)); const extra = ov.querySelector("[data-live-newtitle]"); if (extra) extra.hidden = row.dataset.livePick !== "__new__"; return; }
      const b = ev.target.closest("[data-live-act]");
      if (!b || b.disabled) return;
      const a = (opt.actions || [])[Number(b.dataset.liveAct)];
      if (a && a.onClick) a.onClick(close, ov, b); else close();
    });
    return { el: ov, close };
  }
  const pick = (key, inner, on, extra) => '<button type="button" class="kz-live-choice' + (on ? " on" : "") + '" data-live-pick="' + esc(key) + '"' + (extra || "") + ">" + inner + "</button>";
  const field = (label, inner) => '<label class="kz-live-field"><span>' + label + "</span>" + inner + "</label>";
  const errLine = (ov) => { let e = ov.querySelector(".kz-live-err"); if (!e) { e = document.createElement("p"); e.className = "kz-live-err"; ov.querySelector(".kz-live-body").appendChild(e); } return e; };

  function legacyCopy(text) { const ta = document.createElement("textarea"); ta.value = text; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e) { /* 复制不了 */ } ta.remove(); return ok; }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(() => true, () => legacyCopy(text));
    return Promise.resolve(legacyCopy(text));
  }
  function download(url, name) { const a = document.createElement("a"); a.href = url; if (name) a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  function downloadText(text, name, mime) { const url = URL.createObjectURL(new Blob([text], { type: mime || "text/plain;charset=utf-8" })); download(url, name); setTimeout(() => URL.revokeObjectURL(url), 4000); }

  /* ---------- 卡牌库 ---------- */
  // 内置的静态卡表只有样机用的 289 张，不够查：真数据模式下整表从接口取一次，之后筛选 / 排序都在本地即时完成；
  // 只有文字搜索要问服务端（卡牌正文不在列表数据里）。
  const MODE_KEY = { "官方": "official", "混合": "mixed", "DIY": "diy" };
  const SORT_KEY = { "费用": "cost", "名称": "name", "推出时间": "release" };
  const SET_ORDER = MZ.SET_ORDER || [];
  const byName = (a, b) => String(a.name).localeCompare(String(b.name), "zh");
  const CMP = {
    cost: (a, b) => (a.cost - b.cost) || byName(a, b),
    name: byName,
    // 推出顺序表里没有的套装（以后新入库的扩展包）按最新处理，排在最前
    release: (a, b) => { const r = (v) => { const i = SET_ORDER.indexOf(v); return i < 0 ? -1 : i; }; return r(a.series) - r(b.series) || (a.cost - b.cost) || byName(a, b); }
  };
  const Lib = (MZ.lib = { mode: "official", all: [], byId: {}, list: [], view: "grid", sort: "cost", sel: "", cur: null, details: {}, cache: {}, wrap: null, selClass: "kz-live-sel", hasListSkin: false, loaded: false });
  function normCard(it) {
    return { id: it.id, name: it.name, english: it.english || "", nation: it.nation, nationName: it.nationName, cost: it.cost, actionCost: it.actionCost, rarity: it.rarity, type: it.type, typeName: it.typeName,
      series: it.series, category: it.category, pool: it.pool, playable: it.playable, attack: it.attack, defense: it.defense, importCode: it.importCode, relations: it.relations || [], isDiy: !!it.isDiy,
      t: it.thumb || it.image || "", f: it.image || it.thumb || "", text: it.text || "", related: it.related || null };
  }
  function loadLibrary(mode) {
    if (!Lib.cache[mode]) {
      Lib.cache[mode] = API("/api/cards?mode=" + mode + "&limit=2000").then((d) => {
        const all = (Array.isArray(d.items) ? d.items : []).map(normCard);
        all.forEach((c) => { Lib.byId[c.id] = Lib.byId[c.id] || c; });
        return all;
      }, (err) => { delete Lib.cache[mode]; throw err; });
    }
    return Lib.cache[mode];
  }
  const snapshotFind = MZ.find;
  const liveFind = (id) => Lib.byId[id] || (snapshotFind ? snapshotFind(id) : undefined); // 让「设置封面」等按 id 找卡的地方也能找到内置卡表以外的卡
  function readFilters() {
    const f = { kind: "全部", type: [], cost: [], nation: [], rarity: [], series: [], pool: "", relation: [] };
    $$("[data-group]").forEach((g) => {
      const k = g.dataset.group, on = $$(".on", g).filter((b) => !b.hasAttribute("data-all"));
      if (k === "kind" || k === "pool") f[k] = on.length ? (on[0].dataset.value || "") : (k === "kind" ? "全部" : "");
      else if (f[k]) f[k] = on.map((b) => b.dataset.value);
    });
    return f;
  }
  function readViewMode() {
    const out = { view: "grid", mode: "official" };
    $$(".kz-fg-view .kz-seg").forEach((seg) => { const on = seg.querySelector(".on"); if (!on) return; const t = on.textContent.trim(); if (t === "列表") out.view = "list"; if (MODE_KEY[t]) out.mode = MODE_KEY[t]; });
    return out;
  }
  function readSort() { const s = $(".kz-sort select"); return (s && SORT_KEY[s.value]) || "cost"; }
  function match(c, f, q, hits) {
    if (f.kind === "单位" && !/单位$/.test(c.type || "")) return false;
    if ((f.kind === "指令" || f.kind === "反制") && c.type !== f.kind) return false;
    if (f.type.length && f.type.indexOf(c.type) < 0) return false;
    if (f.cost.length && f.cost.indexOf(String(c.cost)) < 0) return false;
    if (f.nation.length && f.nation.indexOf(c.nation) < 0) return false;
    if (f.rarity.length && f.rarity.indexOf(c.rarity) < 0) return false;
    if (f.series.length && f.series.indexOf(c.series) < 0) return false;
    if (f.pool && c.pool !== f.pool) return false;
    if (f.relation.length && !f.relation.some((r) => (c.relations || []).indexOf(r) >= 0)) return false;
    if (q) {
      if (hits) { if (!hits[c.id]) return false; }
      else { const s = (c.name + " " + c.english).toLowerCase(); if (s.indexOf(q.toLowerCase()) < 0) return false; } // 服务端没答上来时退回按卡名 / 英文找
    }
    return true;
  }
  const hitCache = {};
  function searchHits(mode, q) {
    const key = mode + "\n" + q;
    if (!hitCache[key]) hitCache[key] = API("/api/cards?mode=" + mode + "&limit=2000&q=" + encodeURIComponent(q)).then((d) => { const s = {}; (d.items || []).forEach((c) => { s[c.id] = 1; }); return s; }, () => null);
    return hitCache[key];
  }
  function listHTML(list) {
    const head = '<div class="kz-live-thead"><span>费</span><span></span><span>名称</span><span>类型</span><span>国家</span><span>稀有度</span><span>套装</span><span>攻 / 防</span></div>';
    if (Lib.hasListSkin) return MZ.frag.rows(list);
    return '<div class="kz-live-rows">' + head + list.map((c) => '<div class="kz-live-rowc"><span class="kz-n">' + (c.cost == null ? "—" : c.cost) + "</span>" + (c.t ? '<img src="' + c.t + '" loading="lazy" alt="">' : "<span></span>")
      + "<span><b>" + esc(c.name) + '</b><span class="kz-live-ename">' + esc(c.english) + "</span></span><span>" + esc(c.typeName) + "</span><span>" + esc(c.nationName) + "</span><span>" + esc(c.rarity) + "</span><span>" + esc(c.series) + "</span><span>"
      + (c.attack == null ? "—" : c.attack + " / " + c.defense) + "</span></div>").join("") + "</div>";
  }
  function setBox(html) { const first = Lib.wrap.firstElementChild; if (first) first.outerHTML = html; else Lib.wrap.innerHTML = html; }
  function setCount(n) { $$(".kz-fcount b").forEach((b) => { b.textContent = (n == null ? "…" : n.toLocaleString("zh")); }); }
  function markSelected() {
    if (!Lib.wrap) return;
    let idx = -1; Lib.list.some((c, i) => { if (c.id === Lib.sel) { idx = i; return true; } });
    if (Lib.view === "list") {
      const rows = $$(".kz-live-rows > div, .kz-rows > .kz-row", Lib.wrap); // 两种列表的第一行都是表头
      rows.forEach((r) => r.classList.remove("kz-live-sel", "kz-sel"));
      if (rows[idx + 1]) rows[idx + 1].classList.add("kz-live-sel");
    } else {
      const cards = $$(".kz-card", Lib.wrap);
      cards.forEach((c) => c.classList.remove(Lib.selClass));
      if (cards[idx]) cards[idx].classList.add(Lib.selClass);
    }
  }
  const FILTER_KEYS = ["kind", "nation", "cost", "type", "rarity", "series", "pool", "relation"];
  const escSel = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : String(v).replace(/["\\\]]/g, "\\$&"));
  // 地址里带着筛选条件（首页检索面板跳过来，或刷新页面）：把对应的筛选按钮点上。按钮一点，选中样式、条件标签和查询都会跟着走
  function presetFromUrl(q) {
    FILTER_KEYS.forEach((k) => {
      const v = q.get(k);
      if (!v) return;
      v.split(",").forEach((x) => { const b = $('[data-group="' + k + '"] [data-value="' + escSel(x) + '"]'); if (b && !b.classList.contains("on")) b.click(); });
    });
    const sv = q.get("sort"), sel = $(".kz-sort select"); // 下拉的选项值是中文标签（费用 / 名称 / 推出时间），地址里存的是键名
    if (sv && sel) { const o = $$("option", sel).filter((x) => SORT_KEY[x.value] === sv)[0]; if (o) sel.value = o.value; }
    if (q.get("view") === "list") { const b = $$(".kz-fg-view .kz-seg [data-noop]").filter((x) => x.textContent.trim() === "列表")[0]; if (b && !b.classList.contains("on")) b.click(); }
    const mv = q.get("mode"), mb = $$(".kz-fg-view .kz-seg [data-noop]").filter((x) => MODE_KEY[x.textContent.trim()] === mv)[0]; // 地址里存的是模式的键名（official / mixed / diy）
    if (mb && !mb.classList.contains("on")) mb.click(); // 点下去会先取那个模式的整表，到了再按筛选条件查询
    MZ.ui && MZ.ui.syncFilters && MZ.ui.syncFilters();
  }
  // 模式切换（官方 / 混合 / DIY）的选中样式：只动这三个按钮，视图那组不碰
  function selectModeBtn(mode) {
    $$(".kz-fg-view .kz-seg [data-noop]").forEach((b) => { const m = MODE_KEY[b.textContent.trim()]; if (m) b.classList.toggle("on", m === mode); });
  }
  // 把当前条件写回地址：刷新、从别的页面回来时还在这个结果里
  function writeUrl(f, q) {
    const p = new URLSearchParams(location.search);
    FILTER_KEYS.concat(["q", "sort", "view", "focus", "mode"]).forEach((k) => p.delete(k));
    if (q) p.set("q", q);
    if (Lib.mode !== "official") p.set("mode", Lib.mode);
    FILTER_KEYS.forEach((k) => { const v = f[k]; const has = Array.isArray(v) ? v.length : (v && v !== "全部"); if (has) p.set(k, Array.isArray(v) ? v.join(",") : v); });
    if (Lib.sort !== "cost") p.set("sort", Lib.sort);
    if (Lib.view === "list") p.set("view", "list");
    const url = location.pathname + (p.toString() ? "?" + p.toString() : "");
    if (url !== location.pathname + location.search) { try { history.replaceState(null, "", url); } catch (e) { /* 地址改不了就算了 */ } }
  }
  let applyTimer = null, qToken = 0, modeToken = 0;
  // 按页面上的选中状态重新查询并渲染。换模式（官方 / 混合 / DIY）要先取另一份整表，取到后再查一次
  function apply(opts) {
    opts = opts || {};
    clearTimeout(applyTimer);
    applyTimer = setTimeout(() => {
      if (!Lib.loaded) return;
      const vm = readViewMode();
      if (vm.mode !== Lib.mode) {
        // 连着换两次模式时，只认最后一次：先发出的那份整表到了也不采用
        const prev = Lib.mode, my = ++modeToken;
        Lib.mode = vm.mode; Lib.loaded = false; setCount(null);
        const back = (err) => { if (my !== modeToken) return; Lib.mode = prev; Lib.loaded = true; selectModeBtn(prev); apply({ top: true }); toast("切换模式失败：" + err.message, "bad"); };
        loadLibrary(vm.mode).then((all) => { if (my !== modeToken) return; Lib.mode = vm.mode; Lib.all = all; Lib.loaded = true; apply({ top: true }); }, back);
        return;
      }
      Lib.view = vm.view; Lib.sort = readSort();
      const f = readFilters(), kw = $(".kz-kw input"), q = kw ? kw.value.trim() : "";
      const done = (hits) => {
        const list = Lib.all.filter((c) => match(c, f, q, hits)).sort(CMP[Lib.sort]);
        if (!list.some((c) => c.id === Lib.sel)) {
          // 选中的卡不在结果里（刚打开页面、或筛选后没了）：详情栏跟着显示结果里的第一张。
          // A / B 的皮肤会把网格第一张画成选中态，这样选中标记和详情始终是同一张卡
          Lib.sel = list.length ? list[0].id : "";
          if (list.length) { const first = list[0], my = ++detailToken; getDetail(first.id).then((c) => { if (my === detailToken) renderDetail(c); }, () => {}); }
        }
        Lib.list = list;
        setBox(list.length ? (Lib.view === "list" ? listHTML(list) : MZ.frag.grid(list)) : '<div class="kz-live-empty"><b>没有符合条件的卡牌</b>放宽筛选条件，或清空关键词。</div>');
        setCount(list.length);
        markSelected();
        if (opts.top) Lib.wrap.scrollTop = 0;
        writeUrl(f, q);
      };
      // 清空关键词也要让上一次的搜索作数，否则它晚一步回来会把旧关键词的结果盖上来
      const my = ++qToken;
      if (q) searchHits(Lib.mode, q).then((hits) => { if (my === qToken) done(hits); }, () => { if (my === qToken) done(null); });
      else done(null);
    }, 90);
  }
  function getDetail(id) {
    if (Lib.details[id]) return Promise.resolve(Lib.details[id]);
    return API("/api/cards/" + encodeURIComponent(id)).then((d) => { const c = Lib.details[id] = Object.assign(normCard(d), { text: d.text || "", related: d.related || [] }); Lib.byId[id] = Lib.byId[id] || c; return c; });
  }
  // 与 base.js 的卡牌详情片段同一结构；关联卡带上缩略图（内置卡表以外的卡也能显示小图）
  function detailHTML(c) {
    const rel = (c.related || []).slice(0, 3);
    return '<div class="kz-detail"><button class="kz-x" aria-label="关闭">×</button><div class="kz-dimg"><img src="' + (c.f || c.t) + '" alt="' + esc(c.name) + '"><button type="button" class="kz-zoom" data-zoom aria-label="放大卡牌">放大</button></div>'
      + '<header class="kz-dhead"><span class="kz-meta">' + esc(c.nationName) + " · " + esc(c.typeName) + " · " + esc(c.series) + " · " + esc(c.rarity) + '</span><h2>' + esc(c.name) + '</h2><p class="kz-en">' + esc(c.english) + "</p></header>"
      + '<p class="kz-text">' + esc(c.text) + "</p>"
      + '<dl class="kz-stats"><div><dt>费用</dt><dd>' + (c.cost == null ? "—" : c.cost) + "</dd></div><div><dt>攻击</dt><dd>" + (c.attack == null ? "—" : c.attack) + "</dd></div><div><dt>防御</dt><dd>" + (c.defense == null ? "—" : c.defense) + "</dd></div><div><dt>行动</dt><dd>" + (c.actionCost == null ? "—" : c.actionCost) + "</dd></div><div><dt>导入码</dt><dd>" + esc(c.importCode) + "</dd></div><div><dt>卡池</dt><dd>" + esc(c.pool) + "</dd></div></dl>"
      + (rel.length ? '<section class="kz-rel"><h4>关联卡牌</h4>' + rel.map((r) => '<button type="button" class="kz-relrow" data-live-rel="' + esc(r.id) + '">' + (r.thumb ? '<img src="' + r.thumb + '" alt="">' : "") + "<span>" + esc(r.name) + "</span><i>" + esc(r.type) + "</i></button>").join("") + "</section>" : "")
      + '<footer class="kz-dact"><button type="button" class="kz-btn" data-live-card-act="board">送入白板</button><button type="button" class="kz-btn kz-pri" data-live-card-act="deck">加入卡组</button></footer></div>';
  }
  let detailToken = 0;
  function renderDetail(c) {
    Lib.cur = c;
    const box = $(".kz-detail"); if (box) box.outerHTML = detailHTML(c);
    const lb = $("[data-lightbox]");
    if (lb) { const im = $(".kz-lb-frame img", lb), cap = $(".kz-lb-frame figcaption", lb); if (im) im.src = c.f || c.t; if (cap) cap.innerHTML = "<b>" + esc(c.name) + "</b><span>" + esc(c.english) + " · " + c.cost + " 费 · " + esc(c.typeName) + "</span>"; }
  }
  function selectCard(id, scroll) {
    Lib.sel = id; markSelected();
    if (scroll) { const i = Lib.list.findIndex((c) => c.id === id); const el = i >= 0 && $$(".kz-card, .kz-live-rowc, .kz-rows > .kz-row", Lib.wrap)[Lib.view === "list" && Lib.hasListSkin ? i + 1 : i]; if (el) el.scrollIntoView({ block: "nearest" }); }
    const my = ++detailToken;
    getDetail(id).then((c) => { if (my === detailToken) renderDetail(c); }, (err) => toast("读取卡牌失败：" + err.message, "bad"));
  }
  function initCards() {
    const grid = $(".kz-grid"), wrap = grid && grid.closest("[data-scroll]");
    if (!wrap) return;
    Lib.wrap = wrap;
    Lib.selClass = $(".kz-card.kz-sel") ? "kz-sel" : "kz-live-sel"; // D 的皮肤画了选中态，其余四套用 live.css 的描边
    const probe = document.createElement("div"); probe.className = "kz-rows"; probe.innerHTML = '<div class="kz-row"></div>'; document.body.appendChild(probe); Lib.hasListSkin = getComputedStyle(probe.firstElementChild).display !== "block"; probe.remove(); // 只有 E 的皮肤给列表行画了样式（行是网格排布）；其余四套用 live.css 的中性表
    const q = new URLSearchParams(location.search), kw = $(".kz-kw input");
    if (kw && q.get("q")) kw.value = q.get("q");
    setCount(null);
    setBox('<div class="kz-live-empty">读取卡牌…</div>');
    if (q.get("card")) selectCard(q.get("card")); // 带着卡牌地址进来：详情和整份卡库同时读，不用等卡库
    loadLibrary(Lib.mode).then((all) => {
      Lib.all = all; Lib.loaded = true;
      MZ.find = liveFind;
      if (MZ.rebuildDeckLines) MZ.rebuildDeckLines(); // 设置封面的候选卡表按完整卡库重算
      apply({ top: true });
      presetFromUrl(q); // 地址里有条件就在第一次查询之后点上，点按钮会再查询一次
    }, (err) => setBox('<div class="kz-live-empty"><b>卡牌读取失败</b>' + esc(err.message) + '<br>请刷新页面重试。</div>'));
    if (q.get("focus") && kw) setTimeout(() => kw.focus(), 80);
  }
  // 去卡牌库查：可带关键词和国家 / 费用（首页检索面板）
  function goSearch(q, extra) {
    const p = new URLSearchParams({ p: "cards" });
    if (q) p.set("q", q);
    Object.keys(extra || {}).forEach((k) => { if (extra[k]) p.set(k, extra[k]); });
    if (!q) p.set("focus", "1");
    location.href = "/?" + p.toString();
  }
  const homeSearchState = () => {
    const out = {};
    $$("select[data-live-home]").forEach((s) => { if (s.value) out[s.dataset.liveHome] = s.value; });
    return out;
  };
  function focusSearch() {
    const kw = $(".kz-kw input");
    if (MZ.scene === "cards" && kw) { kw.focus(); kw.select && kw.select(); } else goSearch("");
  }

  /* ---------- 送入白板 / 加入卡组 ---------- */
  function sendToBoard(card) {
    API("/api/boards?type=eval").then((d) => {
      const boards = d.items || [];
      const body = boards.map((b, i) => pick(b.id, "<b>" + esc(b.title) + "</b><small>" + b.cardCount + " 张" + (b.cardIds && b.cardIds.indexOf(card.id) >= 0 ? " · 已含这张卡" : "") + "</small>", i === 0)).join("") // 默认选中第一块已有白板
        + pick("__new__", "<b>新建白板</b>", !boards.length)
        + '<div data-live-newtitle' + (boards.length ? " hidden" : "") + ">" + field("新白板名称", '<input value="测评白板 ' + (boards.length + 1) + '" maxlength="100">') + "</div>";
      dialog({ title: "送入测评白板", sub: esc(card.name) + " · 选一块已有白板，或新建一块", body: body, actions: [{ label: "取消" }, { label: "送入", pri: true, onClick: (close, ov, btn) => {
        const row = ov.querySelector("[data-live-pick].on");
        if (!row) { errLine(ov).textContent = "先选择一块白板"; return; }
        if (btn.disabled) return; btn.disabled = true;
        const isNew = row.dataset.livePick === "__new__", title = ov.querySelector("[data-live-newtitle] input");
        const p = isNew
          ? API("/api/boards", "POST", { title: ((title && title.value.trim()) || "测评白板 " + (boards.length + 1)), type: "eval", cardIds: [card.id] }).then((r) => "已新建白板《" + ((r.board && r.board.title) || "") + "》，送入 " + ((r.added || []).length) + " 张")
          : API("/api/boards/" + encodeURIComponent(row.dataset.livePick) + "/cards", "POST", { cardIds: [card.id] }).then((r) => "已送入 " + ((r.added || []).length) + " 张" + ((r.skipped || []).length ? "，这张卡已在白板里" : ""));
        p.then((msg) => { close(); toast(msg, "ok"); }, (err) => { btn.disabled = false; errLine(ov).textContent = "送入失败：" + err.message; });
      } }] });
    }, (err) => toast("读取白板失败：" + err.message, "bad"));
  }
  // 加入卡组走编辑器同一条保存接口（整份卡表）。服务端保存时不拦不合规的卡组，只在返回里带着校验结果（编辑器也是这样：
  // 可以存，状态栏提示「有校验问题」）。所以这里加入后比一下校验结果：这张卡带出了新的不合规，就先撤回、把原因列出来，由用户决定要不要仍然加入
  function addToDeck(card) {
    API("/api/decks").then((d) => {
      const decks = d.items || [];
      const body = (decks.length ? '<p class="kz-live-note">选一套卡组，加入 1 张。国家不符、同名超限这类情况会先说明，由你决定是否仍然加入。</p>' : '<p class="kz-live-note">还没有卡组。先新建一套（进入编辑器后再加这张卡），或到卡牌库复制导入码。</p>')
        + decks.map((x, i) => pick(x.id, "<b>" + esc(x.name) + "</b><small>" + esc(String(x.mainNation || "").slice(2)) + (x.allyNation && x.allyNation !== x.mainNation ? " + " + esc(String(x.allyNation).slice(2)) : "") + " · " + (Number(x.cardCount) || 0) + " 张</small>", i === 0)).join("") // 默认选中第一套
        + (decks.length ? "" : '<p class="kz-live-err"></p>');
      dialog({ title: "加入卡组", sub: esc(card.name) + (card.importCode ? " · 导入码 " + card.importCode : ""), body: body, actions: decks.length ? [{ label: "取消" }, { label: "新建卡组", onClick: () => { location.href = "/?p=decks&new=1"; } }, { label: "加入", pri: true, onClick: (close, ov, btn) => {
        const row = ov.querySelector("[data-live-pick].on");
        if (!row) { errLine(ov).textContent = "先选择一套卡组"; return; }
        if (btn.disabled) return; btn.disabled = true;
        const base = "/api/decks/" + encodeURIComponent(row.dataset.livePick);
        const plain = (lines) => (lines || []).map((l) => ({ cardId: l.cardId, count: l.count }));
        // 同一条校验问题里的张数会随卡组变化（「主卡应为 39 张…实际 30」→「…实际 31」）：比较时去掉数字，只看问题本身是不是新的
        const kinds = (deck) => new Set((((deck || {}).validation || {}).errors || []).map((e) => String(e).replace(/\d+/g, "#")));
        const put = (lines, name) => API(base, "PUT", { name: name, cards: plain(lines) });
        API(base).then((deck) => {
          const cards = plain(deck.cards), line = cards.filter((l) => l.cardId === card.id)[0];
          const was = kinds(deck);
          if (line) line.count = (Number(line.count) || 0) + 1; else cards.push({ cardId: card.id, count: 1 });
          return API(base, "PUT", { name: deck.name, cards: cards }).then((saved) => {
            const fresh = (((saved || {}).validation || {}).errors || []).filter((e) => !was.has(String(e).replace(/\d+/g, "#")));
            if (!fresh.length || btn.dataset.forced) {
              close();
              const n = (saved.cards || []).reduce((s, l) => s + (Number(l.count) || 0), 0);
              toast("已加入「" + saved.name + "」· 现在 " + n + " 张" + (btn.dataset.forced ? " · 卡组有不合规的地方，可在编辑器里查看" : ""), btn.dataset.forced ? "warn" : "ok");
              return null;
            }
            // 撤回这一次加入，把原因留在对话框里；再点一次（「仍然加入」）才真的加进去
            return put(deck.cards, deck.name).then(() => {
              btn.disabled = false; btn.dataset.forced = "1"; btn.textContent = "仍然加入";
              const e = errLine(ov); e.textContent = "";
              ["这张卡会让卡组出现新的不合规："].concat(fresh.map((x) => "· " + x)).forEach((t) => { const p = document.createElement("div"); p.textContent = t; e.appendChild(p); });
              return null;
            });
          });
        }, (err) => { btn.disabled = false; errLine(ov).textContent = "没有加入：" + err.message; });
      } }] : [{ label: "关闭" }, { label: "新建卡组", pri: true, onClick: () => { location.href = "/?p=decks&new=1"; } }] });
    }, (err) => toast("读取卡组失败：" + err.message, "bad"));
  }
  const cardAct = (kind, card) => { if (card && card.id) (kind === "board" ? sendToBoard : addToDeck)(card); };

  /* ---------- 卡组操作 ---------- */
  function deckOf(el) { const host = el.closest("[data-deck-card]"); return host ? MZ.decks[Number(host.dataset.deck)] : null; }
  function deleteDeck(d, host) {
    const run = () => API("/api/decks/" + encodeURIComponent(d.id), "DELETE").then(() => flash("已删除「" + d.name + "」，可在设置页的回收站恢复", "ok"), (err) => toast("删除失败：" + err.message, "bad"));
    const go = () => { host.classList.remove("is-open"); run(); };
    if ((MZ.settings || {}).confirmDeleteDeck === false) { go(); return; }
    dialog({ title: "删除卡组", sub: "确定删除「" + d.name + "」？删除后进入回收站，可以恢复。", actions: [{ label: "取消" }, { label: "删除", danger: true, onClick: (close) => { close(); setTimeout(go, 60); } }] });
  }
  function deckAct(el) {
    const d = deckOf(el);
    if (!d || !d.id) return;
    const act = el.dataset.deckAct, base = "/api/decks/" + encodeURIComponent(d.id);
    if (act === "analysis") {
      // 分析页在旧前端，页面重载后内存里的状态带不过去：用会话存储带一句「分析哪套卡组」，分析页读一次就清掉
      try { sessionStorage.setItem("kz.analysisDeckId", d.id); } catch (e) { /* 带不过去就进分析页自己选 */ }
      location.href = "/app.html#/analysis";
    } else if (act === "copy") {
      API(base + "/export?format=code").then((data) => {
        if (!data.content) throw new Error("卡组代码为空");
        copyText(data.content).then((ok) => { if (ok) toast("已复制卡组代码：" + data.content.slice(0, 18) + "…", "ok"); else dialog({ title: "卡组代码", sub: "浏览器不允许自动复制，请手动全选复制", body: field("卡组代码", "<textarea readonly>" + esc(data.content) + "</textarea>"), actions: [{ label: "关闭" }] }); });
      }, (err) => toast("复制失败：" + err.message, "bad"));
    } else if (act === "image") {
      download(base + "/export?format=image", d.name + "-" + new Date().toISOString().slice(0, 10) + ".png");
      toast("已导出卡组图片", "ok");
    } else if (act === "clone") {
      if (el.disabled) return; el.disabled = true;
      API(base + "/clone", "POST").then((copy) => flash("已克隆为「" + copy.name + "」", "ok"), (err) => { el.disabled = false; toast("克隆失败：" + err.message, "bad"); });
    } else if (act === "star") {
      if (el.disabled) return; el.disabled = true;
      API(base, "PUT", { highlighted: !d.star }).then(() => {
        d.star = !d.star; el.disabled = false;
        const host = el.closest("[data-deck-card]"), meta = host.querySelector(".kz-dc-meta");
        let star = meta.querySelector(".kz-star");
        if (d.star && !star) { star = document.createElement("i"); star.className = "kz-star"; meta.appendChild(star); }
        if (star) { star.classList.toggle("on", d.star); star.textContent = "★"; }
        MZ.ui.applyDeckFilter();
        toast(d.star ? "已高亮" : "已取消高亮", "ok");
      }, (err) => { el.disabled = false; toast("操作失败：" + err.message, "bad"); });
    } else if (act === "delete") deleteDeck(d, el.closest("[data-deck-card]"));
  }
  function openImport() {
    dialog({ title: "粘贴代码导入卡组", wide: true, sub: "支持官方卡组代码 %%…、文本卡表（Major power / Ally / 1x (3K) 名称…），可含 |DIY| 段。", body: field("卡组代码或文本卡表", '<textarea placeholder="粘贴卡组代码或文本卡表…"></textarea>') + '<p class="kz-live-err"></p>', actions: [{ label: "取消" }, { label: "解析并导入", pri: true, onClick: (close, ov, btn) => {
      const text = ov.querySelector("textarea").value.trim();
      if (!text) { errLine(ov).textContent = "内容为空"; return; }
      if (btn.disabled) return; btn.disabled = true;
      API("/api/decks/import", "POST", { text: text }).then((data) => {
        if (!data.ok) { btn.disabled = false; const e = errLine(ov); e.textContent = ""; (data.errors || ["导入失败"]).forEach((line) => { const p = document.createElement("div"); p.textContent = line; e.appendChild(p); }); return; }
        close(); flash("已导入「" + (data.deck && data.deck.name) + "」", "ok");
      }, (err) => { btn.disabled = false; errLine(ov).textContent = err.message; });
    } }] });
  }
  function initDecks() {
    // 「粘贴代码导入」入口：卡组库页头的「筛选」旁边
    const fb = $("[data-deck-filter]");
    if (fb && !$("[data-live-import]") && fb.parentElement) { const b = document.createElement("button"); b.type = "button"; b.className = "kz-link kz-live-import"; b.dataset.liveImport = ""; b.textContent = "粘贴代码导入"; fb.parentElement.appendChild(b); }
    // 设置封面的候选卡表：等完整卡库到了再按它重算（新前端内置的卡表只有样机用的那部分）
    if (!Lib.cache.decks) Lib.cache.decks = loadLibrary("official").then((all) => { MZ.find = liveFind; if (MZ.rebuildDeckLines) MZ.rebuildDeckLines(); return all; }).catch(() => []);
  }
  function openNewDeck() {
    if (MZ.scene !== "decks") { location.href = "/?p=decks&new=1"; return; }
    const ov = $('[data-overlay="deck-new"]');
    if (ov && ov.hidden) { MZ.ui.resetDeckNew(); MZ.ui.show(ov); }
  }

  /* ---------- 设置页 ---------- */
  const sec = (title) => $$(".kz-set").filter((s) => { const h = s.querySelector("h2"); return h && h.firstChild && h.firstChild.nodeValue && h.firstChild.nodeValue.indexOf(title) === 0; })[0];
  const chk = (root, text) => $$(".kz-check", root).filter((l) => { const s = l.querySelector("span"); return s && s.textContent.trim() === text; })[0];
  const setChk = (l, on) => { if (!l) return; const box = l.querySelector("input"); if (box) box.checked = !!on; l.classList.toggle("on", !!on); };
  const relabel = (l, text) => { const s = l && l.querySelector("span"); if (s) s.textContent = text; };
  const bindChk = (l, key) => { if (l) l.addEventListener("change", () => save({ [key]: !!(l.querySelector("input") || {}).checked })); };
  function ioButton(text) { return $$("[data-io] .kz-btn").filter((b) => b.textContent.trim() === text)[0]; }
  function pickFile(accept) { return new Promise((resolve) => { const f = document.createElement("input"); f.type = "file"; f.accept = accept; f.style.cssText = "position:fixed;left:-9999px"; document.body.appendChild(f); f.addEventListener("change", () => { const file = f.files && f.files[0]; f.remove(); resolve(file || null); }, { once: true }); f.click(); }); }
  function readAsBase64(file) { return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result || "").split(",")[1] || ""); r.onerror = () => reject(new Error("读取文件失败")); r.readAsDataURL(file); }); }
  function initSettings() {
    const st = (MZ.settings = MZ.settings || {});
    // 顶栏：快捷栏已经退役，宽度 / 隐藏两个控件不再有意义
    const top = sec("顶栏与快捷栏");
    if (top) {
      const h = top.querySelector("h2"); if (h && h.firstChild) h.firstChild.nodeValue = "顶栏";
      $$(".kz-field", top).filter((l) => { const s = l.querySelector("span"); return s && /快捷栏宽度/.test(s.textContent); }).forEach((l) => l.remove());
      const hide = chk(top, "隐藏快捷栏"); if (hide) hide.remove();
      const defs = [["cards", "总卡牌数"], ["diy", "DIY 卡牌数"], ["decks", "卡组数"], ["boards", "白板数"]];
      const cur = Array.isArray(st.topbarStats) ? st.topbarStats : ["cards", "diy"];
      defs.forEach(([key, label]) => setChk(chk(top, label), cur.indexOf(key) >= 0)); // 显示在旧页面的顶栏上
      top.addEventListener("change", (ev) => { if (ev.target.closest("[data-precise-toggle]")) return; const chosen = defs.filter(([key, label]) => { const l = chk(top, label); return l && l.querySelector("input").checked; }).map(([key]) => key); save({ topbarStats: chosen }); });
      setChk(chk(top, "顶栏默认收起"), !!st.topbarCollapsed);
      const col = chk(top, "顶栏默认收起");
      if (col) col.addEventListener("change", () => { const c = !!(col.querySelector("input") || {}).checked; local.set("kz.bar", c ? "collapsed" : "open"); local.set("kz.ui", JSON.stringify({ topbarCollapsed: c })); save({ topbarCollapsed: c }); });
      const pre = top.querySelector("[data-precise-toggle]"); // 开关本身由 base.js 处理（按本机记录显示，切换也写本机记录）；这里在勾选框变化后再存一份到服务端
      if (pre) pre.addEventListener("change", () => { const box = pre.querySelector("input"); save({ preciseInput: !box || box.checked }); });
    }
    // 导出与删除：下拉换成真实的三档；第一项的样机文案与实际设置（删除卡组前确认）不符，改回真实含义
    const exp = sec("导出与删除");
    if (exp) {
      const sel = exp.querySelector("select");
      if (sel) { sel.innerHTML = '<option value="code">仅代码</option><option value="image">仅图片</option><option value="both">代码 + 图片</option>'; sel.value = st.exportDefault || "code"; sel.addEventListener("change", () => save({ exportDefault: sel.value })); }
      const a = chk(exp, "覆盖卡组前二次确认"); relabel(a, "删除卡组前二次确认"); setChk(a, st.confirmDeleteDeck !== false); bindChk(a, "confirmDeleteDeck");
      const b = chk(exp, "删除白板前二次确认"); setChk(b, st.confirmDeleteBoard !== false); bindChk(b, "confirmDeleteBoard");
    }
    // DIY 上限：样机里有几处文案是写错的，按真实设置改回
    const diy = sec("DIY 上限");
    if (diy) {
      const num = (label, text, key) => { const l = $$(".kz-field", diy).filter((x) => { const s = x.querySelector("span"); return s && s.textContent.trim() === label; })[0]; if (!l) return; relabel(l, text); const inp = l.querySelector("input"); inp.type = "number"; inp.min = "0"; inp.max = "40"; inp.value = st[key] == null ? "" : st[key]; inp.addEventListener("change", () => { const v = Math.max(0, Math.min(40, Number(inp.value) || 0)); inp.value = v; save({ [key]: v }); }); };
      num("主题上限", "主国上限", "diyMainCap"); num("强盟上限", "盟国上限", "diyAllyCap");
      const g = chk(diy, "超限分允许战斗"); relabel(g, "盟国允许金卡"); setChk(g, !!st.diyAllyGoldAllowed); bindChk(g, "diyAllyGoldAllowed");
    }
    // 导入与导出
    const wire = (text, fn) => { const b = ioButton(text); if (b) b.addEventListener("click", fn); };
    wire("导入卡组 zip", () => pickFile(".zip").then((file) => { if (!file) return; if (!/\.zip$/i.test(file.name)) { toast("请选择 .zip 压缩包", "warn"); return; } readAsBase64(file).then((data) => API("/api/import/decks", "POST", { data })).then((r) => { toast("已导入 " + (r.imported || 0) + " 套卡组" + ((r.skipped || []).length ? "，跳过 " + r.skipped.length + " 条（同名自动改名或格式不符）" : "") + ((r.errors || []).length ? "，失败 " + r.errors.length + " 条" : ""), (r.imported ? "ok" : "warn")); MZ.reloadDecks && MZ.reloadDecks(); }, (err) => toast("导入失败：" + err.message, "bad")); }));
    wire("导出卡组 zip", () => download("/api/export/decks", "kards-decks.zip"));
    wire("导入 DIY zip", () => pickFile(".zip").then((file) => { if (!file) return; if (!/\.zip$/i.test(file.name)) { toast("请选择 .zip 压缩包", "warn"); return; } readAsBase64(file).then((data) => API("/api/import/diy", "POST", { data })).then((r) => toast("已导入 " + (r.imported || 0) + " 张 DIY 卡，跳过 " + ((r.skipped || []).length) + " 条", "ok"), (err) => toast("导入失败：" + err.message, "bad")); }));
    wire("导出 DIY zip", () => download("/api/export/diy", "kards-diy.zip"));
    // 数据与备份：数字换成真实值
    const data = sec("数据与备份");
    if (data) {
      const list = data.querySelector(".kz-backups"), dds = $$("dl dd", data);
      const paint = (info, backups, trash, loaded) => {
        if (dds[0]) dds[0].textContent = info && info.userDb && info.userDb.size ? (info.userDb.size / 1048576).toFixed(2) + " MB" : "—";
        const last = (info && info.backups && info.backups.last) || (backups[0] && backups[0].name) || "";
        if (dds[1]) dds[1].textContent = ((info && info.backups && info.backups.count) || backups.length) + " 份" + (last ? " · " + last : "");
        if (dds[2]) dds[2].textContent = trash == null ? "—" : trash + " 项";
        if (list) list.innerHTML = backups.length ? backups.slice(0, 6).map((b) => '<div class="kz-bk"><span>' + esc(b.name) + "</span><i>" + (b.kind === "daily" ? "每日" : "手动") + " · " + esc(String(b.modified || "").replace("T", " ").slice(0, 16)) + " · " + (b.size / 1024).toFixed(0) + "KB · " + (b.images ? "含图片" : "仅数据库") + '</i><button type="button" class="kz-btn" data-live-restore="' + esc(b.name) + '"' + (b.images ? "" : "") + ">恢复</button></div>").join("") : '<p class="kz-live-note">' + (loaded ? "还没有备份" : "备份列表没有读到，请刷新页面重试") + "</p>";
        return backups;
      };
      let backs = [];
      const refresh = () => Promise.all([API("/api/data/info").catch(() => null), API("/api/backups").then((b) => ({ ok: true, items: b.items || [] }), () => ({ ok: false, items: [] })), API("/api/trash").then((t) => (t.items || []).length, () => null)]).then(([info, b, t]) => { backs = paint(info, b.items, t, b.ok); });
      refresh();
      const btn = (text) => $$(".kz-btn", data).filter((x) => x.textContent.trim() === text)[0];
      const bk = btn("立即备份");
      if (bk) bk.addEventListener("click", () => {
        const manual = backs.filter((b) => b.kind !== "daily");
        const go = () => { bk.disabled = true; API("/api/backups", "POST").then(() => toast("已创建手动备份", "ok"), (err) => toast("备份失败：" + err.message, "bad")).then(() => { bk.disabled = false; return refresh(); }); };
        // 手动备份只保留 7 份：满了再备份，最早的那份会被移除。先说清楚再做
        if (manual.length >= 7) dialog({ title: "立即备份", sub: "手动备份保留 7 份，现在已满。继续的话，最早的 " + manual[manual.length - 1].name + " 会被移除。", actions: [{ label: "取消" }, { label: "继续备份", pri: true, onClick: (close) => { close(); setTimeout(go, 60); } }] });
        else go();
      });
      const tr = btn("打开回收站");
      if (tr) tr.addEventListener("click", () => openTrash(refresh));
      data.addEventListener("click", (ev) => {
        const r = ev.target.closest("[data-live-restore]");
        if (!r) return;
        const name = r.dataset.liveRestore, b = backs.filter((x) => x.name === name)[0];
        dialog({ title: "恢复备份", sub: "恢复会用这份备份覆盖当前的数据（当前数据会先自动备份）。确定恢复 " + name + "？" + (b && !b.images ? " 注意：这份备份不含图片，图片不会回滚。" : ""), actions: [{ label: "取消" }, { label: "恢复", danger: true, onClick: (close) => {
          close();
          API("/api/backups/restore", "POST", { name: name }).then((res) => { toast(res.imagesIncluded === false ? "已恢复数据库；这份备份不含图片，图片未回滚。页面即将刷新" : "已恢复备份，页面即将刷新", res.imagesIncluded === false ? "warn" : "ok"); setTimeout(() => location.reload(), 1200); }, (err) => toast("恢复失败：" + err.message, "bad"));
        } }] });
      });
    }
  }
  function openTrash(refresh) {
    API("/api/trash").then((d) => {
      const items = d.items || [];
      const names = { deck: "卡组", board: "白板", diy: "DIY 卡" };
      const body = items.length ? '<p class="kz-live-note">共 ' + items.length + ' 项。「恢复」放回原处，「彻底删除」不可恢复。</p>' + items.slice(0, 200).map((it, i) => '<div class="kz-live-row"><span class="kz-live-grow"><b>' + esc(it.name || it.id) + "</b><small>" + esc(names[it.type] || it.type || "") + " · " + esc(String(it.deletedAt || "").replace("T", " ")) + '</small></span><button type="button" class="kz-btn" data-live-trash="restore" data-i="' + i + '">恢复</button><button type="button" class="kz-btn kz-danger" data-live-trash="purge" data-i="' + i + '">彻底删除</button></div>').join("") + (items.length > 200 ? '<p class="kz-live-note">只列出前 200 项。</p>' : "") : '<p class="kz-live-note">回收站是空的。</p>';
      const dlgc = dialog({ title: "回收站", wide: true, body: body, actions: [{ label: "关闭" }] });
      dlgc.el.addEventListener("click", (ev) => {
        const b = ev.target.closest("[data-live-trash]");
        if (!b) return;
        const it = items[Number(b.dataset.i)];
        if (!it) return;
        if (b.dataset.liveTrash === "restore") { b.disabled = true; API("/api/trash/restore", "POST", { type: it.type, id: it.id }).then(() => { toast("已恢复", "ok"); b.closest(".kz-live-row").remove(); refresh(); }, (err) => { b.disabled = false; toast("恢复失败：" + err.message, "bad"); }); }
        else dialog({ title: "彻底删除", sub: "删除「" + (it.name || it.id) + "」后不可恢复，继续？", actions: [{ label: "取消" }, { label: "删除", danger: true, onClick: (close) => { close(); API("/api/trash/purge", "POST", { type: it.type, id: it.id }).then(() => { toast("已彻底删除", "ok"); if (dlgc.el.isConnected) dlgc.close(); openTrash(refresh); }, (err) => toast("删除失败：" + err.message, "bad")); } }] });
      });
    }, (err) => toast("读取回收站失败：" + err.message, "bad"));
  }

  /* ---------- 首页 ---------- */
  function initHome() {
    // 「今日一卡」的日期：样机里写死了一天，换成今天
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const touch = [];
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (/^今日一卡 · \d{2}-\d{2}$/.test(n.nodeValue)) touch.push([n, "今日一卡 · " + today()]);
      else if (/^\d+ 块白板/.test(n.nodeValue)) touch.push([n, n.nodeValue.replace(/^\d+ 块白板/, (MZ.boards || []).length + " 块白板")]);
      else if (/^\d+ 个最近打开的文件$/.test(n.nodeValue)) touch.push([n, (MZ.recent || []).length + " 个最近打开的"]);
    }
    touch.forEach(([n, v]) => { n.nodeValue = v; });
    // 「今日一卡」的几个动作，各方案写法不同（按钮 / 链接 / 一段文字）：统一做上标记，点下去对这张卡执行动作。
    // 原先是链接的（写的是白板页、编辑器示例页的地址）去掉地址，不然点下去会先被 bridge.js 转去别的页面
    const ACT = { "加入卡组": "deck", "送入白板": "board", "看详情": "detail", "查看": "detail" };
    $$("a, button, span").filter((el) => ACT[el.textContent.trim()]).forEach((el) => {
      if (el.tagName === "A") { el.removeAttribute("href"); el.setAttribute("role", "button"); el.tabIndex = 0; }
      el.dataset.liveHomeAct = ACT[el.textContent.trim()];
    });
    // E 首页在真实记录之外还拼着样机的两条「继续上次」和两块白板：名称和时间都对得上才算，免得误删同名的真实记录
    const FAKE_ROWS = ["T-34-85|查看于 12-07 20:15", "苏联 · 坦克 · 金卡|12-07 19:42", "美英空线推演|12-04", "金卡对位笔记|12-02"];
    $$(".duo .lrow").forEach((r) => { const b = r.querySelector("b"), tm = r.querySelector(".time"); if (b && tm && FAKE_ROWS.indexOf(b.textContent.trim() + "|" + tm.textContent.trim()) >= 0) r.remove(); });
    // D 首页检索面板的「国家 / 费用」：样机是画出来的按钮，点不开。换成真正的下拉框（沿用原按钮的样式类），跳去卡牌库时带上条件
    const nat = (MZ.facets && MZ.facets.nation) || [];
    $$(".cv-sel .sel").forEach((b, i) => {
      const s = document.createElement("select");
      s.className = b.className + " kz-live-native";
      s.dataset.liveHome = i === 0 ? "nation" : "cost";
      s.setAttribute("aria-label", i === 0 ? "国家" : "费用");
      s.innerHTML = i === 0
        ? '<option value="">国家</option>' + nat.map((n) => '<option value="' + esc(n.value) + '">' + esc(n.label) + "</option>").join("")
        : '<option value="">费用</option>' + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((c) => '<option value="' + c + '">费用 ' + c + "</option>").join("");
      b.replaceWith(s);
    });
    // 「结果预览」：输入时真的按关键词取前三张（点一张直接看详情）；没输入时点样例图也能打开对应卡牌
    const inp = $(".cv-in"), thumbs = $(".cv-thumbs"), cnt = $(".cv-zone.res .cv-lab span");
    if (thumbs) $$("img", thumbs).forEach((im) => { const c = MZ.byName && MZ.byName(im.alt); if (c && !im.hasAttribute("data-live-open")) im.dataset.liveOpen = c.id; });
    if (inp && thumbs) {
      let timer = null;
      inp.addEventListener("input", () => {
        clearTimeout(timer);
        const q = inp.value.trim();
        timer = setTimeout(() => {
          if (!q) return;
          API("/api/cards?mode=official&limit=3&q=" + encodeURIComponent(q)).then((d) => {
            if (inp.value.trim() !== q) return; // 输入又变了：这次的结果不作数
            thumbs.innerHTML = (d.items || []).map((c) => '<img src="' + c.thumb + '" alt="' + esc(c.name) + '" title="' + esc(c.name) + '" data-live-open="' + esc(c.id) + '">').join("");
            if (cnt) cnt.textContent = d.total + " 张";
          }, () => { /* 预览取不到不影响检索 */ });
        }, 220);
      });
      thumbs.addEventListener("click", (ev) => { const im = ev.target.closest("[data-live-open]"); if (im) location.href = "/?p=cards&card=" + encodeURIComponent(im.dataset.liveOpen); });
    }
  }
  /* ---------- 启动 ---------- */
  MZ.reloadDecks = () => location.reload();
  MZ.liveBoot = function (scene) {
    MZ.scene = scene;
    try { const t = sessionStorage.getItem("kz.live.toast"); if (t) { sessionStorage.removeItem("kz.live.toast"); const [m, k] = JSON.parse(t); if (m) setTimeout(() => toast(m, k), 120); } } catch (e) { /* 没有待显示的提示 */ }
    // 顶栏收起状态：本机记录优先；没有记录时沿用设置里的「顶栏默认收起」
    if (local.get("kz.bar") == null) {
      let c = !!(MZ.settings || {}).topbarCollapsed;
      try { const ui = JSON.parse(local.get("kz.ui") || "{}"); if (typeof ui.topbarCollapsed === "boolean") c = ui.topbarCollapsed; } catch (e) { /* 本机记录损坏就按设置 */ }
      document.body.dataset.bar = c ? "collapsed" : "open";
    }
    const setCaps = () => { const s = MZ.settings || {}, caps = $("[data-dn-caps] input[type=number]"); if (s.diyMainCap != null && caps[0]) caps[0].value = s.diyMainCap; if (s.diyAllyCap != null && caps[1]) caps[1].value = s.diyAllyCap; };
    if (scene === "cards") initCards();
    if (scene === "decks") { initDecks(); setCaps(); }
    if (scene === "settings") initSettings();
    if (scene === "home") initHome();
  };

  /* ---------- 事件（都在 base.js 的监听之后执行） ---------- */
  document.addEventListener("click", (ev) => {
    const t = (sel) => ev.target.closest(sel);
    let el;
    // 顶栏收起 / 展开：记到设置里，旧页面和「顶栏默认收起」跟着一致
    if (t("[data-bar-toggle]")) { setTimeout(() => { const c = document.body.dataset.bar === "collapsed"; local.set("kz.ui", JSON.stringify({ topbarCollapsed: c })); save({ topbarCollapsed: c }); }, 0); return; }
    // ---- 卡牌库筛选：base.js 已经切好选中样式和条件标签，这里按新状态查询 ----
    if ((el = t("[data-toggle]")) && !el.hasAttribute("data-noop")) { if (MZ.scene === "cards") apply({ top: true }); }
    else if (t("[data-token], [data-clear], [data-clear-all]")) { if (MZ.scene === "cards") apply({ top: true }); }
    // 视图（卡片 / 列表）和模式（官方 / 混合 / DIY）：样机里这两个切换只是摆设（base.js 不处理带 data-noop 的按钮），
    // 选中样式和查询都由这里做：组内单选，点了已经选中的不再重复查询
    else if ((el = t(".kz-fg-view .kz-seg [data-noop]"))) {
      if (el.classList.contains("on")) return;
      $$(".on", el.parentElement).forEach((b) => b.classList.remove("on"));
      el.classList.add("on");
      if (MZ.scene === "cards") apply({ top: true });
    }
    // ---- 卡牌库：选卡、关联卡、详情里的两个动作、B 方案页头的「导出列表」 ----
    else if (MZ.scene === "cards" && (el = t(".kz-live-rows > .kz-live-rowc"))) { const i = $$("[data-scroll] .kz-live-rows > .kz-live-rowc").indexOf(el); if (i >= 0 && Lib.list[i]) selectCard(Lib.list[i].id); }
    else if (MZ.scene === "cards" && (el = t(".kz-rows > .kz-row")) && !el.classList.contains("kz-thead")) { const i = $$("[data-scroll] .kz-rows > .kz-row").indexOf(el) - 1; if (i >= 0 && Lib.list[i]) selectCard(Lib.list[i].id); }
    else if (MZ.scene === "cards" && (el = t(".kz-card"))) { const i = $$("[data-scroll] .kz-card").indexOf(el); if (i >= 0 && Lib.list[i]) selectCard(Lib.list[i].id); }
    else if ((el = t("[data-live-rel]"))) { selectCard(el.dataset.liveRel); }
    else if ((el = t("[data-live-card-act]"))) { cardAct(el.dataset.liveCardAct, Lib.cur); }
    else if (MZ.scene === "cards" && (el = t("button")) && el.textContent.trim() === "导出列表") { exportList(); }
    // ---- 首页：今日一卡的动作（initHome 做的标记）、检索框、快捷词 ----
    else if ((el = t("[data-live-home-act]"))) { ev.preventDefault(); const k = el.dataset.liveHomeAct; if (k === "detail") location.href = "/?p=cards&card=" + encodeURIComponent((MZ.detailCard || {}).id || ""); else cardAct(k, MZ.detailCard); }
    else if (MZ.scene === "home" && (el = t(".qrow button, .bz-qwords button, .quick a, .quick button"))) { ev.preventDefault(); goSearch(el.textContent.trim()); }
    else if (MZ.scene === "home" && (el = t('[aria-label="检索"]'))) { const box = el.parentElement, inp2 = box && box.querySelector("input"); goSearch(inp2 ? inp2.value.trim() : "", homeSearchState()); }
    else if (MZ.scene === "home" && (el = t("a, button")) && el.textContent.trim() === "搜索") { const box = el.parentElement, inp = box && box.querySelector("input"); if (inp) { ev.preventDefault(); goSearch(inp.value.trim(), homeSearchState()); } }
    // ---- 顶栏的搜索按钮（各方案写法不同，按无文字的图标按钮 + 搜索类名认） ----
    else if ((el = t('[aria-label="全局搜索"], .icon-btn[class*="search"], .kz-search-btn'))) { ev.preventDefault(); focusSearch(); }
    // ---- 卡组库 ----
    else if ((el = t("[data-deck-act]")) && el.dataset.deckAct !== "edit" && el.dataset.deckAct !== "cover") { deckAct(el); }
    else if (t("[data-live-import]")) openImport();
    // 新建 DIY 卡组时的上限定为设置里的值
    else if (t("[data-dn-mode], [data-deck-new]")) { setTimeout(() => { const s = MZ.settings || {}, caps = $("[data-dn-caps] input[type=number]"); if (s.diyMainCap != null && caps && caps[0]) caps[0].value = s.diyMainCap; if (s.diyAllyCap != null && caps && caps[1]) caps[1].value = s.diyAllyCap; }, 0); }
    // 设置页里的勾选框：样机只画了选中样式，没有跟着原生勾选变化
    else if (MZ.scene === "settings" && (el = t(".kz-check:not([data-precise-toggle])"))) { setTimeout(() => { const box = el.querySelector("input"); if (box) el.classList.toggle("on", box.checked); }, 0); }
  });
  document.addEventListener("change", (ev) => {
    if (MZ.scene === "cards" && ev.target.matches(".kz-sort select")) apply({ top: true });
  });
  let kwTimer = null;
  document.addEventListener("input", (ev) => {
    if (MZ.scene !== "cards") return;
    if (ev.target.matches(".kz-kw input")) { clearTimeout(kwTimer); kwTimer = setTimeout(() => apply({ top: true }), 220); }
  });
  document.addEventListener("keydown", (ev) => {
    // 首页的检索框：回车去卡牌库
    if (ev.key === "Enter" && MZ.scene === "home" && ev.target.matches && ev.target.matches('input[placeholder*="搜索卡名"]')) { ev.preventDefault(); goSearch(ev.target.value.trim(), homeSearchState()); return; }
    if (ev.key === "Enter" && MZ.scene === "cards" && ev.target.matches && ev.target.matches(".kz-kw input")) { ev.preventDefault(); apply({ top: true }); return; }
    if (ev.key === "Enter" || ev.key === " ") { const b = ev.target.closest && ev.target.closest("[data-live-home-act]"); if (b) { ev.preventDefault(); b.click(); return; } } // 首页今日一卡的几个动作里有原来不是按钮的元素，补上键盘触发
    const mod = ev.ctrlKey || ev.metaKey;
    const k = (ev.key || "").toLowerCase();
    if (mod && !ev.shiftKey && !ev.altKey && k === "k") { ev.preventDefault(); focusSearch(); } // Ctrl K：搜索
    else if (mod && !ev.shiftKey && !ev.altKey && k === ",") { ev.preventDefault(); location.href = "/?p=settings"; } // Ctrl ,：设置
    else if (!ev.altKey && !typing(ev) && (k === "n" || k === "b") && (!mod || (k === "b" && ev.ctrlKey && !ev.shiftKey))) { // N：新建卡组；B 或 Ctrl B：把正在看的卡送入白板（Ctrl N 是浏览器保留键，拦不住，所以新建只用单键）
      if (MZ.scene === "decks" || MZ.scene === "home" || MZ.scene === "settings" || MZ.scene === "cards") { ev.preventDefault(); if (k === "n") openNewDeck(); else cardAct("board", Lib.cur || MZ.detailCard); } // 送入白板的对象 = 详情栏里正在看的那张卡
    }
  });
  // 「导出列表」：当前结果存成表格文件（制表符分隔，表格软件可直接打开）
  function exportList() {
    const escCell = (v) => { const s = String(v == null ? "" : v).replace(/[\t\r\n]+/g, " "); return /^[=+\-@]/.test(s) ? "'" + s : s; }; // 以 = + - @ 开头的单元格前面加一个撇号，免得表格软件把它当公式执行
    const rows = [["费用", "名称", "英文", "类型", "国家", "稀有度", "套装", "攻击", "防御", "导入码", "卡池"]].concat(Lib.list.map((c) => [c.cost, c.name, c.english, c.typeName, c.nationName, c.rarity, c.series, c.attack, c.defense, c.importCode, c.pool]));
    downloadText("\ufeff" + rows.map((r) => r.map(escCell).join("\t")).join("\r\n"), "卡牌列表-" + new Date().toISOString().slice(0, 10) + ".tsv", "text/tab-separated-values;charset=utf-8");
    toast("已导出 " + Lib.list.length + " 张卡牌的列表", "ok");
  }
})();
