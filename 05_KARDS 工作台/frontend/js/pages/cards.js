// cards.js —— 卡牌库（重做版）：样机结构的左栏筛选 / 网格 / 详情抽屉 / 放大浮层，真实接口与选卡逻辑不变
import { api } from "../api.js";
import { store } from "../store.js";
import { toast } from "../ui/toast.js";
import { el } from "../ui/empty.js";

const MODES = [
  { id: "official", label: "官方" },
  { id: "mixed", label: "混合" },
  { id: "diy", label: "DIY" }
];
const VIEWS = [
  { id: "grid", label: "卡片" },
  { id: "list", label: "列表" }
];
// 组与真实 facets 的对应（费用 = 柱状选择器；国家 = 徽标格 + 中立独占一行；套装去掉衍生物 / 中立）
const GROUPS = [
  { key: "cost", title: "费用", kind: "bars" },
  { key: "type", title: "类别", kind: "seg" },
  { key: "type-units", title: "兵种", kind: "chips", from: "type", unit: true },
  { key: "nation", title: "国家", kind: "nations" },
  { key: "rarity", title: "稀有度", kind: "chips", dot: true },
  { key: "series", title: "套装", kind: "sets" },
  { key: "pool", title: "现役状态", kind: "seg-pool" },
  { key: "relation", title: "关系", kind: "chips" }
];
const NATION_ICONS = { "01德国": "ger", "02英国": "eng", "03日本": "jap", "04苏联": "sov", "05美国": "usa", "06法国": "fra", "07意大利": "ita", "08波兰": "pol", "09芬兰": "fin", "10澳新": "anz" };
const POOL_LABEL = { "活跃": "现役", "预备": "预备", "衍生": "衍生", "中立": "中立", "DIY": "DIY" };

const state = {
  mode: "official",
  view: "grid",
  q: "",
  filters: { cost: [], series: [], pool: [], nation: [], rarity: [], type: [], relation: [] },
  inverse: false,
  data: null,
  loading: false,
  panelOpen: true,
  selection: new Set(),
  selectedId: null,
  focusSearch: false,
  token: 0,
  timer: null
};

let page = null;
let refs = {};

function svgIcon(id) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "i");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", "#" + id);
  svg.appendChild(use);
  return svg;
}

function nationIconSrc(value) {
  const code = NATION_ICONS[value];
  return code ? "/assets/nations/" + code + "_k.png" : "";
}

function groupValues(group) {
  const facets = (state.data && state.data.facets) || {};
  let values = facets[group.from || group.key] || [];
  if (group.unit) values = values.filter((v) => /单位$/.test(String(v.value)) && !["单位"].includes(String(v.value)));
  if (group.key === "type") values = values.filter((v) => !/单位$/.test(String(v.value)) || String(v.value) === "单位");
  if (group.kind === "sets") values = values.filter((v) => !["衍生物", "中立"].includes(String(v.value)));
  return values;
}

function hasFilters() {
  return Boolean(state.q) || GROUPS.some((g) => state.filters[g.from || g.key] && state.filters[g.from || g.key].length);
}

function filtersOf(group) {
  return state.filters[group.from || group.key];
}

function toggleFilter(group, value) {
  const list = filtersOf(group);
  const key = String(value);
  const index = list.indexOf(key);
  if (index >= 0) list.splice(index, 1);
  else list.push(key);
  renderFilterGroups();
  scheduleRefresh();
}

function queryString() {
  const params = new URLSearchParams();
  params.set("mode", state.mode);
  params.set("limit", "2000");
  if (state.q) params.set("q", state.q);
  for (const group of GROUPS) {
    const values = filtersOf(group) || [];
    if (values.length) params.set(group.from || group.key, values.join(","));
  }
  if (state.inverse) params.set("inverse", "1");
  return params.toString();
}

async function refresh() {
  const token = ++state.token;
  state.loading = true;
  if (refs.loading) refs.loading.hidden = false;
  try {
    const data = await api("/api/cards?" + queryString());
    if (token !== state.token) return;
    state.data = data;
    renderFilterGroups();
    renderResults();
    renderFsum();
  } catch (err) {
    if (token === state.token) toast("卡牌加载失败：" + err.message, "bad");
  } finally {
    if (token === state.token) {
      state.loading = false;
      if (refs.loading) refs.loading.hidden = true;
    }
  }
}

function scheduleRefresh() {
  clearTimeout(state.timer);
  state.timer = setTimeout(refresh, 90);
}

// ---------- 左栏筛选（样机结构：kz-filters > kz-fg） ----------
function renderFilterGroups() {
  const box = refs.filterGroups;
  if (!box) return;
  box.innerHTML = "";
  for (const group of GROUPS) {
    const values = groupValues(group);
    const section = el("section", "kz-fg");
    const head = el("h4", "");
    head.appendChild(document.createTextNode(group.title));
    const clear = el("button", "kz-link", "清除");
    clear.type = "button";
    clear.addEventListener("click", () => {
      state.filters[group.from || group.key] = [];
      renderFilterGroups();
      scheduleRefresh();
    });
    head.appendChild(clear);
    section.appendChild(head);

    if (group.kind === "seg" || group.kind === "seg-pool") {
      const seg = el("div", "kz-seg");
      const all = el("button", "kz-tg" + (filtersOf(group).length ? "" : " on"), "全部");
      all.type = "button";
      all.addEventListener("click", () => {
        state.filters[group.from || group.key] = [];
        renderFilterGroups();
        scheduleRefresh();
      });
      seg.appendChild(all);
      for (const facet of values) {
        const value = String(facet.value);
        const on = filtersOf(group).includes(value);
        const btn = el("button", "kz-tg" + (on ? " on" : ""), group.kind === "seg-pool" ? (POOL_LABEL[value] || facet.label) : facet.label);
        btn.type = "button";
        btn.dataset.group = group.from || group.key;
        btn.dataset.value = value;
        btn.addEventListener("click", () => {
          const list = filtersOf(group);
          const index = list.indexOf(value);
          if (index >= 0) list.splice(index, 1);
          else list.push(value);
          renderFilterGroups();
          scheduleRefresh();
        });
        seg.appendChild(btn);
      }
      section.appendChild(seg);
    } else if (group.kind === "bars") {
      const maxCount = Math.max(1, ...values.map((v) => v.count || 0));
      const wrap = el("div", "kz-costbars");
      for (const facet of values) {
        const on = filtersOf(group).includes(String(facet.value));
        const bar = el("button", "kz-fbar" + (on ? " on" : ""));
        bar.type = "button";
        bar.dataset.group = "cost";
        bar.dataset.value = String(facet.value);
        bar.style.setProperty("--h", Math.max(9, Math.round((facet.count || 0) / maxCount * 100)) + "%");
        bar.innerHTML = "<i></i><b>" + facet.label + "</b><small>" + (facet.count || 0) + "</small>";
        bar.addEventListener("click", () => toggleFilter(group, facet.value));
        wrap.appendChild(bar);
      }
      section.appendChild(wrap);
    } else if (group.kind === "nations") {
      const wrap = el("div", "kz-ngrid");
      const zhong = values.filter((v) => String(v.value) === "11中立")[0];
      for (const facet of values.filter((v) => String(v.value) !== "11中立")) {
        wrap.appendChild(nationChip(group, facet));
      }
      if (zhong) wrap.appendChild(nationChip(group, zhong, true));
      section.appendChild(wrap);
    } else if (group.kind === "sets") {
      const wrap = el("div", "kz-setlist");
      values.forEach((facet, i) => {
        const on = filtersOf(group).includes(String(facet.value));
        const row = el("button", "kz-srow" + (on ? " on" : "") + (i === 0 ? " kz-srow-new" : ""));
        row.type = "button";
        row.dataset.group = "series";
        row.dataset.value = String(facet.value);
        row.innerHTML = "<b>" + facet.label + "</b>" + (i === 0 ? "<em>最新</em>" : "") + "<small>" + (facet.count || 0) + "</small>";
        row.addEventListener("click", () => toggleFilter(group, facet.value));
        wrap.appendChild(row);
      });
      section.appendChild(wrap);
    } else {
      const wrap = el("div", "kz-chips");
      if (!values.length) wrap.appendChild(el("span", "tiny", "无可用选项"));
      for (const facet of values) {
        const on = filtersOf(group).includes(String(facet.value));
        const chip = el("button", "kz-chip" + (on ? " on" : ""));
        chip.type = "button";
        chip.dataset.group = group.from || group.key;
        chip.dataset.value = String(facet.value);
        if (group.dot) {
          const key = /铁/.test(facet.label) ? "iron" : /铜/.test(facet.label) ? "copper" : /银/.test(facet.label) ? "silver" : /金/.test(facet.label) ? "gold" : "";
          if (key) chip.appendChild(el("u", "kz-dot " + key));
        }
        chip.appendChild(el("span", "", facet.label));
        chip.appendChild(el("i", "", String(facet.count || 0)));
        chip.addEventListener("click", () => toggleFilter(group, facet.value));
        wrap.appendChild(chip);
      }
      section.appendChild(wrap);
    }
    box.appendChild(section);
  }
}

function nationChip(group, facet, span) {
  const on = filtersOf(group).includes(String(facet.value));
  const chip = el("button", "kz-nation" + (span ? " kz-span" : "") + (on ? " on" : ""));
  chip.type = "button";
  chip.dataset.group = "nation";
  chip.dataset.value = String(facet.value);
  const src = nationIconSrc(String(facet.value));
  if (src) {
    const img = document.createElement("img");
    img.src = src;
    img.alt = "";
    chip.appendChild(img);
  } else {
    chip.appendChild(el("i", "kz-none"));
  }
  chip.appendChild(el("b", "", facet.label));
  chip.appendChild(el("small", "", String(facet.count || 0)));
  chip.addEventListener("click", () => toggleFilter(group, facet.value));
  return chip;
}

// ---------- 结果 ----------
function cardMatchesSelection(card) {
  return state.selection.has(card.id);
}

function buildGridCard(card) {
  const node = el("figure", "kz-card");
  node.dataset.id = card.id;
  node.dataset.cost = card.cost == null ? "" : String(card.cost);
  node.dataset.nation = card.nation || "";
  node.tabIndex = 0;
  node.setAttribute("role", "button");
  node.setAttribute("aria-label", card.name + "，点击查看详情");

  const img = document.createElement("img");
  img.className = "cc-img";
  img.loading = "lazy";
  img.decoding = "async";
  img.src = card.thumb;
  img.alt = card.name;
  node.appendChild(img);

  const check = el("button", "cc-check");
  check.type = "button";
  check.title = "选择这张卡（送入测评白板）";
  check.setAttribute("aria-pressed", cardMatchesSelection(card) ? "true" : "false");
  check.appendChild(svgIcon("i-check"));
  check.addEventListener("click", (ev) => {
    ev.stopPropagation();
    toggleSelect(card.id);
  });
  node.appendChild(check);

  const tags = el("div", "cc-tags");
  if (card.isDiy) tags.appendChild(el("span", "tag tag-diy", "DIY"));
  if (!card.playable) tags.appendChild(el("span", "tag tag-token", "衍生物"));
  if (tags.childNodes.length) node.appendChild(tags);

  node.classList.toggle("selected", cardMatchesSelection(card));
  node.addEventListener("click", () => openDetail(card.id));
  node.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") { ev.preventDefault(); openDetail(card.id); }
    if (ev.key === " ") { ev.preventDefault(); toggleSelect(card.id); }
  });
  return node;
}

function buildListRow(card) {
  const row = el("div", "lr");
  row.dataset.id = card.id;
  row.tabIndex = 0;

  const check = el("button", "lr-check");
  check.type = "button";
  check.setAttribute("aria-pressed", cardMatchesSelection(card) ? "true" : "false");
  check.appendChild(svgIcon("i-check"));
  check.addEventListener("click", (ev) => {
    ev.stopPropagation();
    toggleSelect(card.id);
  });
  row.appendChild(check);

  const thumb = el("div", "lr-thumb");
  const img = document.createElement("img");
  img.loading = "lazy";
  img.decoding = "async";
  img.src = card.thumb;
  img.alt = "";
  thumb.appendChild(img);
  row.appendChild(thumb);

  row.appendChild(el("span", "lr-cost", card.cost === null ? "—" : String(card.cost)));
  const name = el("span", "lr-name");
  name.appendChild(el("b", "", card.name));
  if (card.english) name.appendChild(el("span", "lr-en", card.english));
  row.appendChild(name);
  row.appendChild(el("span", "lr-type", card.typeName || "—"));
  row.appendChild(el("span", "lr-nation", card.nationName || "—"));
  row.appendChild(el("span", "lr-rarity", card.rarity || "—"));
  row.appendChild(el("span", "lr-series", card.series || "—"));
  const stats = card.type && card.type.indexOf("单位") >= 0 ? (card.attack || 0) + " / " + (card.defense || 0) : "—";
  row.appendChild(el("span", "lr-stats", stats));
  const flags = el("span", "lr-flags");
  if (!card.playable) flags.appendChild(el("span", "tag tag-token", "衍生物"));
  if (card.isDiy) flags.appendChild(el("span", "tag tag-diy", "DIY"));
  row.appendChild(flags);

  row.classList.toggle("selected", cardMatchesSelection(card));
  row.addEventListener("click", () => openDetail(card.id));
  row.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") { ev.preventDefault(); openDetail(card.id); }
    if (ev.key === " ") { ev.preventDefault(); toggleSelect(card.id); }
  });
  return row;
}

function renderResults() {
  const data = state.data;
  if (!data) return;
  const items = data.items || [];

  refs.grid.hidden = state.view !== "grid";
  refs.list.hidden = state.view !== "list";
  refs.empty.hidden = items.length > 0;

  if (!items.length) {
    buildEmptyState();
    refs.grid.innerHTML = "";
    refs.list.innerHTML = "";
    return;
  }

  refs.grid.innerHTML = "";
  refs.list.innerHTML = "";
  if (state.view === "grid") {
    for (const card of items) refs.grid.appendChild(buildGridCard(card));
  } else {
    const head = el("div", "lr lr-head");
    head.innerHTML =
      '<span class="lr-check"></span><span class="lr-thumb"></span><span class="lr-cost">费</span>' +
      '<span class="lr-name">卡名</span><span class="lr-type">类型</span><span class="lr-nation">国家</span>' +
      '<span class="lr-rarity">稀有度</span><span class="lr-series">套装</span><span class="lr-stats">攻 / 防</span><span class="lr-flags">标记</span>';
    refs.list.appendChild(head);
    for (const card of items) refs.list.appendChild(buildListRow(card));
  }
  refs.more.textContent = "共 " + data.total + " 张";
}

function buildEmptyState() {
  refs.empty.innerHTML = "";
  const wrap = el("div", "empty");
  if (state.mode === "diy" && !hasFilters()) {
    wrap.appendChild(el("div", "e-title", "DIY 卡库还是空的"));
    wrap.appendChild(el("div", "e-desc", "先在 DIY 编辑器里做一张卡，再回来看它出现在这里。"));
    const actions = el("div", "e-actions");
    const go = el("a", "btn primary", "去 DIY 编辑器");
    go.href = "#/diy";
    actions.appendChild(go);
    wrap.appendChild(actions);
  } else {
    wrap.appendChild(el("div", "e-title", "没有符合条件的卡牌"));
    wrap.appendChild(el("div", "e-desc", "试着放宽筛选条件，或一键清空全部筛选。"));
    const actions = el("div", "e-actions");
    const reset = el("button", "btn primary", "重置全部筛选");
    reset.type = "button";
    reset.addEventListener("click", resetFilters);
    actions.appendChild(reset);
    wrap.appendChild(actions);
  }
  refs.empty.appendChild(wrap);
}

function resetFilters() {
  state.q = "";
  for (const group of GROUPS) state.filters[group.from || group.key] = [];
  state.inverse = false;
  if (refs.search) refs.search.value = "";
  renderFilterGroups();
  renderFsum();
  refresh();
}

function renderFsum() {
  if (refs.fcount) refs.fcount.innerHTML = "<b>" + (state.data ? Number(state.data.total).toLocaleString("zh") : "—") + "</b>张命中";
  const tokens = refs.tokens;
  if (!tokens) return;
  tokens.innerHTML = "";
  const names = { cost: "费用", type: "类别", "type-units": "兵种", nation: "国家", rarity: "稀有度", series: "套装", pool: "现役", relation: "关系" };
  let shown = 0;
  for (const group of GROUPS) {
    const key = group.from || group.key;
    for (const value of state.filters[key] || []) {
      shown++;
      const facet = groupValues(group).find((v) => String(v.value) === value);
      const token = el("button", "kz-token", (names[group.key] || group.title) + " " + ((facet && facet.label) || value) + " ×");
      token.type = "button";
      token.title = "移除该条件";
      token.addEventListener("click", () => {
        const list = state.filters[key];
        list.splice(list.indexOf(value), 1);
        renderFilterGroups();
        scheduleRefresh();
      });
      tokens.appendChild(token);
    }
  }
  if (state.inverse) {
    shown++;
    tokens.appendChild(el("span", "kz-token", "反选"));
  }
  tokens.hidden = shown === 0;
  if (refs.clearAll) refs.clearAll.hidden = shown === 0;
}

function toggleSelect(id) {
  if (state.selection.has(id)) state.selection.delete(id);
  else state.selection.add(id);
  updateSelectionUI();
}

function updateSelectionUI() {
  const count = state.selection.size;
  if (refs.selBar) refs.selBar.hidden = count === 0;
  if (refs.selCount) refs.selCount.textContent = String(count);
  for (const node of document.querySelectorAll(".kz-card, .lr")) {
    const id = node.dataset.id;
    if (!id) continue;
    const on = state.selection.has(id);
    node.classList.toggle("selected", on);
    const check = node.querySelector(".cc-check, .lr-check");
    if (check) check.setAttribute("aria-pressed", on ? "true" : "false");
  }
  store.set({ cardsSelection: count });
}

function clearSelection() {
  state.selection.clear();
  updateSelectionUI();
}

// ---------- 详情抽屉 + 放大浮层 ----------
async function openDetail(id) {
  state.selectedId = id;
  if (refs.drawer) {
    refs.drawer.hidden = false;
    refs.drawer.classList.add("open");
    if (page) page.classList.add("drawer-open");
    refs.drawer.innerHTML = '<div class="dd-loading">读取卡牌…</div>';
  }
  try {
    const card = await api("/api/cards/" + encodeURIComponent(id));
    if (state.selectedId !== id) return;
    renderDetail(card);
  } catch (err) {
    if (state.selectedId === id && refs.drawer) refs.drawer.innerHTML = '<div class="dd-loading">读取失败：' + err.message + "</div>";
  }
}

function closeDetail() {
  state.selectedId = null;
  if (page) page.classList.remove("drawer-open");
  if (refs.drawer) {
    refs.drawer.classList.remove("open");
    setTimeout(() => {
      if (!state.selectedId && refs.drawer) refs.drawer.hidden = true;
    }, 180);
  }
}

function renderDetail(card) {
  const drawer = refs.drawer;
  drawer.innerHTML = "";

  const box = el("div", "kz-detail");
  const close = el("button", "kz-x", "×");
  close.type = "button";
  close.setAttribute("aria-label", "关闭详情");
  close.addEventListener("click", closeDetail);
  box.appendChild(close);

  const dimg = el("div", "kz-dimg");
  const img = document.createElement("img");
  img.src = card.image;
  img.alt = card.name;
  img.addEventListener("click", () => openLightbox(card));
  dimg.appendChild(img);
  const zoom = el("button", "kz-zoom", "放大");
  zoom.type = "button";
  zoom.setAttribute("data-zoom", "");
  zoom.addEventListener("click", () => openLightbox(card));
  dimg.appendChild(zoom);
  box.appendChild(dimg);

  box.appendChild(el("div", "kz-meta", (card.nationName || "") + " · " + (card.typeName || "") + " · " + (card.series || "—") + " · " + (card.rarity || "—")));
  const title = el("h2", "", card.name);
  box.appendChild(title);
  if (card.english) box.appendChild(el("p", "kz-en", card.english));
  if (card.text) box.appendChild(el("p", "kz-text", card.text));

  const keywords = card.keywords || [];
  if (keywords.length) {
    const kw = el("div", "kz-kw");
    for (const word of keywords) kw.appendChild(el("span", "chip on", word));
    box.appendChild(kw);
  }

  const stats = el("dl", "kz-stats");
  const rows = [
    ["费用", card.cost === null ? "—" : String(card.cost)],
    ["行动费用", card.actionCost == null ? "—" : String(card.actionCost)],
    ["攻击", card.attack == null ? "—" : String(card.attack)],
    ["防御", card.defense == null ? "—" : String(card.defense)],
    ["卡池", card.pool || "—"],
    ["导入码", card.importCode || "—"]
  ];
  for (const [key, value] of rows) {
    const row = el("div", "");
    row.appendChild(el("dt", "", key));
    row.appendChild(el("dd", key === "导入码" ? "mono" : "", value));
    stats.appendChild(row);
  }
  box.appendChild(stats);

  const flags = el("div", "kz-flags");
  flags.appendChild(el("span", "tag " + (card.playable ? "tag-ok" : "tag-token"), card.playable ? "可构筑" : "不可构筑"));
  if (card.isDiy) flags.appendChild(el("span", "tag tag-diy", "DIY"));
  if ((card.relations || []).includes("老兵")) flags.appendChild(el("span", "tag", "老兵"));
  if ((card.relations || []).includes("从属")) flags.appendChild(el("span", "tag", "从属"));
  box.appendChild(flags);

  const related = card.related || [];
  if (related.length) {
    const rel = el("div", "kz-rel");
    rel.appendChild(el("h4", "", "关联卡牌（" + related.length + "）"));
    for (const item of related) {
      const btn = el("button", "kz-relrow");
      btn.type = "button";
      if (item.thumb) {
        const thumb = document.createElement("img");
        thumb.loading = "lazy";
        thumb.src = item.thumb;
        thumb.alt = "";
        btn.appendChild(thumb);
      }
      btn.appendChild(el("span", "", item.name));
      btn.appendChild(el("i", "", item.type + (item.direction === "out" ? " →" : " ←")));
      btn.addEventListener("click", () => openDetail(item.id));
      rel.appendChild(btn);
    }
    box.appendChild(rel);
  }

  const actions = el("div", "kz-dact");
  const selectBtn = el("button", "btn gold", state.selection.has(card.id) ? "取消选择" : "加入测评选择");
  selectBtn.type = "button";
  selectBtn.addEventListener("click", () => {
    toggleSelect(card.id);
    selectBtn.textContent = state.selection.has(card.id) ? "取消选择" : "加入测评选择";
  });
  actions.appendChild(selectBtn);
  if (card.importCode) {
    const copy = el("button", "btn", "复制导入码");
    copy.type = "button";
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(card.importCode);
        toast("已复制导入码：" + card.importCode);
      } catch (e) {
        toast("复制失败，导入码：" + card.importCode, "warn");
      }
    });
    actions.appendChild(copy);
  }
  box.appendChild(actions);
  drawer.appendChild(box);
}

// 放大浮层：一个框把卡牌框住，右上角取消；点背景 / Esc 也能关
function openLightbox(card) {
  const lb = refs.lightbox;
  if (!lb) return;
  lb.querySelector(".kz-lb-frame img").src = card.image;
  lb.querySelector(".kz-lb-frame figcaption").innerHTML = "<b>" + card.name + "</b><span>" + (card.english || "") + " · " + (card.cost == null ? "—" : card.cost) + " 费 · " + (card.typeName || "") + "</span>";
  lb.hidden = false;
  document.body.dataset.lb = "open";
  requestAnimationFrame(() => lb.classList.add("is-in"));
}

function closeLightbox() {
  const lb = refs.lightbox;
  if (!lb || lb.hidden) return;
  lb.classList.remove("is-in");
  delete document.body.dataset.lb;
  setTimeout(() => { if (!lb.classList.contains("is-in")) lb.hidden = true; }, 380);
}

// ---------- 送入测评白板 ----------
async function openEvalDialog() {
  const ids = [...state.selection];
  if (!ids.length) {
    toast("先在卡上勾选，再送入测评白板", "warn");
    return;
  }
  if (!refs.modal) return;
  refs.modalBody.innerHTML = '<div class="dd-loading">读取白板…</div>';
  refs.modal.hidden = false;
  try {
    const data = await api("/api/boards?type=eval");
    const boards = data.items || [];
    refs.modalBody.innerHTML = "";
    const note = el("p", "modal-note");
    const covered = boards.reduce((sum, board) => {
      const overlap = board.cardIds.filter((id) => state.selection.has(id)).length;
      return sum + (overlap ? 1 : 0);
    }, 0);
    note.textContent = boards.length
      ? "已有 " + boards.length + " 块测评白板" + (covered ? "，其中列出的白板已含部分所选卡（同板重复会自动去重）" : "")
      : "还没有测评白板，先新建一块。";
    refs.modalBody.appendChild(note);

    for (const board of boards) {
      const overlap = board.cardIds.filter((id) => state.selection.has(id)).length;
      const label = el("label", "eval-board");
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "evalTarget";
      radio.value = board.id;
      label.appendChild(radio);
      label.appendChild(el("span", "eb-title", board.title));
      label.appendChild(el("span", "eb-count", board.cardCount + " 张"));
      if (overlap) label.appendChild(el("span", "eb-overlap", "含 " + overlap + " 张所选"));
      label.addEventListener("click", () => {
        refs.evalTitle.disabled = true;
      });
      refs.modalBody.appendChild(label);
    }

    const newLabel = el("label", "eval-board eval-board-new");
    const newRadio = document.createElement("input");
    newRadio.type = "radio";
    newRadio.name = "evalTarget";
    newRadio.value = "__new";
    newRadio.checked = true;
    newLabel.appendChild(newRadio);
    newLabel.appendChild(el("span", "eb-title", "新建白板"));
    const titleInput = document.createElement("input");
    titleInput.className = "textinput";
    titleInput.id = "evalTitle";
    titleInput.maxLength = 100;
    titleInput.placeholder = "测评白板 " + (boards.length + 1);
    titleInput.value = "测评白板 " + (boards.length + 1);
    refs.evalTitle = titleInput;
    newLabel.appendChild(titleInput);
    newLabel.addEventListener("click", () => { titleInput.disabled = false; newRadio.checked = true; });
    refs.modalBody.appendChild(newLabel);
    for (const radio of refs.modalBody.querySelectorAll("input[name=evalTarget]")) {
      radio.addEventListener("change", () => {
        if (refs.evalTitle) refs.evalTitle.disabled = radio.value !== "__new";
      });
    }
  } catch (err) {
    refs.modalBody.innerHTML = '<div class="dd-loading">白板读取失败：' + err.message + "</div>";
  }
}

async function confirmEval() {
  const chosen = refs.modalBody.querySelector("input[name=evalTarget]:checked");
  if (!chosen) { toast("先选择一块白板", "warn"); return; }
  const ids = [...state.selection];
  const confirmBtn = refs.evalConfirm;
  confirmBtn.disabled = true;
  try {
    let result;
    if (chosen.value === "__new") {
      const title = (refs.evalTitle && refs.evalTitle.value.trim()) || ("测评白板 " + (document.querySelectorAll(".eval-board").length));
      result = await api("/api/boards", { method: "POST", body: { title, type: "eval", cardIds: ids } });
      toast("已新建白板《" + result.board.title + "》，送入 " + result.added.length + " 张");
    } else {
      const board = (refs.modalBody.querySelector("input[value='" + chosen.value + "']") || {});
      result = await api("/api/boards/" + encodeURIComponent(chosen.value) + "/cards", { method: "POST", body: { cardIds: ids } });
      toast("已送入 " + result.added.length + " 张" + (result.skipped.length ? "，去重跳过 " + result.skipped.length + " 张" : ""));
    }
    if (result.invalid && result.invalid.length) toast("有 " + result.invalid.length + " 张卡不在卡库中，已忽略", "warn");
    closeEvalDialog();
    clearSelection();
  } catch (err) {
    toast("送入失败：" + err.message, "bad");
  } finally {
    confirmBtn.disabled = false;
  }
}

function closeEvalDialog() {
  if (refs.modal) refs.modal.hidden = true;
}

function bindEvents() {
  refs.viewSeg.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-view]");
    if (!btn) return;
    state.view = btn.dataset.view;
    for (const b of refs.viewSeg.querySelectorAll("[data-view]")) {
      b.classList.toggle("on", b === btn);
      b.setAttribute("aria-pressed", b === btn ? "true" : "false");
    }
    renderResults();
  });
  refs.modeSeg.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-mode]");
    if (!btn) return;
    state.mode = btn.dataset.mode;
    for (const b of refs.modeSeg.querySelectorAll("[data-mode]")) {
      b.classList.toggle("on", b === btn);
      b.setAttribute("aria-pressed", b === btn ? "true" : "false");
    }
    refresh();
  });
  refs.btnReset.addEventListener("click", resetFilters);
  refs.btnInverse.addEventListener("click", () => {
    state.inverse = !state.inverse;
    refs.btnInverse.classList.toggle("on", state.inverse);
    refs.btnInverse.setAttribute("aria-pressed", state.inverse ? "true" : "false");
    refresh();
  });
  refs.btnEval.addEventListener("click", openEvalDialog);
  refs.btnSendEval.addEventListener("click", openEvalDialog);
  refs.btnClearSel.addEventListener("click", clearSelection);
  refs.search.addEventListener("input", () => {
    state.q = refs.search.value.trim();
    if (refs.clearSearch) refs.clearSearch.hidden = !state.q;
    scheduleRefresh();
  });
  refs.clearSearch.addEventListener("click", () => {
    state.q = "";
    refs.search.value = "";
    if (refs.searchTop) refs.searchTop.value = "";
    refs.clearSearch.hidden = true;
    scheduleRefresh();
  });
  refs.clearAll.addEventListener("click", resetFilters);
  refs.modalClose.addEventListener("click", closeEvalDialog);
  refs.evalCancel.addEventListener("click", closeEvalDialog);
  refs.evalConfirm.addEventListener("click", confirmEval);
  refs.modal.addEventListener("click", (ev) => { if (ev.target === refs.modal) closeEvalDialog(); });
  refs.lightbox.addEventListener("click", (ev) => {
    if (ev.target === refs.lightbox || ev.target.closest("[data-lightbox-close]")) closeLightbox();
  });
  document.addEventListener("keydown", onKeydown);
}

function onKeydown(ev) {
  if (!page || !page.isConnected) {
    document.removeEventListener("keydown", onKeydown);
    return;
  }
  if (ev.key === "Escape") {
    if (refs.modal && !refs.modal.hidden) { closeEvalDialog(); return; }
    if (refs.lightbox && !refs.lightbox.hidden) { closeLightbox(); return; }
    if (state.selectedId) { closeDetail(); return; }
  }
}

export default async function render({ view }) {
  state.selection = state.selection || new Set();
  view.innerHTML = "";
  page = el("div", "tool three");
  page.innerHTML = `
    <aside class="side">
      <div class="kz-filters" data-scroll>
        <section class="kz-fg kz-fg-view">
          <h4>视图与排序</h4>
          <div class="kz-viewbar" data-viewbar>
            <div class="kz-seg" id="cardViewSeg"></div>
            <div class="kz-seg kz-seg-pool" id="cardModeSeg"></div>
            <label class="kz-field kz-sort"><span>排序</span><select data-noop><option>费用</option><option>名称</option><option>推出时间</option></select></label>
          </div>
          <div class="kz-fcount" id="cardFcount"><b>—</b>张命中</div>
        </section>
        <div class="kz-fg" id="cardFilterGroups"></div>
        <section class="kz-fg">
          <h4>关键词</h4>
          <label class="kz-field"><input id="cardSearch" type="search" placeholder="搜卡名 / 英文 / 卡牌文本" autocomplete="off" spellcheck="false"></label>
          <div class="kz-fg-actions"><button class="kz-link" id="btnInverse" type="button" aria-pressed="false">反选</button><button class="kz-link" id="btnResetFilters" type="button">重置全部</button></div>
        </section>
      </div>
    </aside>
    <section class="mid">
      <div class="head">
        <span class="kz-fsum"><span class="kz-tokens" id="cardTokens" hidden></span><button class="kz-link" id="cardClearAll" type="button" hidden>清空全部</button></span>
        <span class="sp"></span>
        <div class="ct-search">
          <svg class="i"><use href="#i-search"/></svg>
          <input id="cardSearchTop" type="search" placeholder="搜索卡名 / 英文 / 卡牌文本" autocomplete="off" spellcheck="false">
          <button class="ct-clear" id="btnClearSearch" type="button" hidden>×</button>
        </div>
        <button class="btn gold" id="btnEval" type="button"><svg class="i"><use href="#i-chart"/></svg>测评</button>
      </div>
      <div class="sel-bar" id="selBar" hidden>
        <span>已选 <b id="selCount">0</b> 张</span>
        <button class="btn primary" id="btnSendEval" type="button">送入测评白板</button>
        <button class="btn" id="btnClearSel" type="button">清空</button>
      </div>
      <div class="gridwrap" data-scroll id="cardsScroll">
        <div class="kz-grid" id="cardGrid"></div>
        <div class="card-list" id="cardList" hidden></div>
        <div class="cards-empty" id="cardsEmpty" hidden></div>
        <div class="cards-more" id="cardsMore"></div>
        <div class="cards-loading" id="cardsLoading" hidden>正在筛选…</div>
      </div>
    </section>
    <aside class="side detail" data-scroll id="detailDrawer" hidden aria-label="卡牌详情"></aside>
    <div class="kz-lb" data-lightbox hidden>
      <div class="kz-lb-back" data-lightbox-close></div>
      <figure class="kz-lb-frame">
        <button type="button" class="kz-lb-x" data-lightbox-close aria-label="取消放大">×</button>
        <img alt="">
        <figcaption><b></b><span></span></figcaption>
      </figure>
    </div>
    <div class="modal-backdrop" id="evalModal" hidden>
      <div class="modal" role="dialog" aria-modal="true" aria-label="送入测评白板">
        <div class="modal-head"><h2>送入测评白板</h2><button class="iconbtn" id="evalClose" type="button" aria-label="关闭">×</button></div>
        <div class="modal-body" id="evalBody"></div>
        <div class="modal-foot">
          <button class="btn" id="evalCancel" type="button">取消</button>
          <button class="btn primary" id="evalConfirm" type="button">送入</button>
        </div>
      </div>
    </div>`;
  view.appendChild(page);

  // 双搜索框（左栏关键词 + 页头）同步
  const searchTop = page.querySelector("#cardSearchTop");

  refs = {
    modeSeg: page.querySelector("#cardModeSeg"),
    viewSeg: page.querySelector("#cardViewSeg"),
    filterGroups: page.querySelector("#cardFilterGroups"),
    fcount: page.querySelector("#cardFcount"),
    tokens: page.querySelector("#cardTokens"),
    clearAll: page.querySelector("#cardClearAll"),
    btnReset: page.querySelector("#btnResetFilters"),
    btnInverse: page.querySelector("#btnInverse"),
    btnEval: page.querySelector("#btnEval"),
    btnSendEval: page.querySelector("#btnSendEval"),
    btnClearSel: page.querySelector("#btnClearSel"),
    selBar: page.querySelector("#selBar"),
    selCount: page.querySelector("#selCount"),
    search: page.querySelector("#cardSearch"),
    searchTop,
    clearSearch: page.querySelector("#btnClearSearch"),
    grid: page.querySelector("#cardGrid"),
    list: page.querySelector("#cardList"),
    empty: page.querySelector("#cardsEmpty"),
    more: page.querySelector("#cardsMore"),
    loading: page.querySelector("#cardsLoading"),
    drawer: page.querySelector("#detailDrawer"),
    lightbox: page.querySelector("[data-lightbox]"),
    modal: page.querySelector("#evalModal"),
    modalBody: page.querySelector("#evalBody"),
    modalClose: page.querySelector("#evalClose"),
    evalCancel: page.querySelector("#evalCancel"),
    evalConfirm: page.querySelector("#evalConfirm"),
    evalTitle: null
  };

  // 模式与视图段
  for (const item of MODES) {
    const btn = el("button", "kz-tg" + (item.id === state.mode ? " on" : ""), item.label);
    btn.type = "button";
    btn.dataset.mode = item.id;
    btn.setAttribute("aria-pressed", item.id === state.mode ? "true" : "false");
    refs.modeSeg.appendChild(btn);
  }
  for (const item of VIEWS) {
    const btn = el("button", "kz-tg" + (item.id === state.view ? " on" : ""), item.label);
    btn.type = "button";
    btn.dataset.view = item.id;
    btn.setAttribute("aria-pressed", item.id === state.view ? "true" : "false");
    refs.viewSeg.appendChild(btn);
  }

  refs.search.value = state.q;
  const syncSearch = (source) => {
    const other = source === refs.search ? searchTop : refs.search;
    other.value = refs.search.value;
    if (refs.clearSearch) refs.clearSearch.hidden = !refs.search.value;
  };
  refs.search.addEventListener("input", () => { syncSearch(refs.search); });
  searchTop.addEventListener("input", () => {
    refs.search.value = searchTop.value;
    state.q = searchTop.value.trim();
    if (refs.clearSearch) refs.clearSearch.hidden = !searchTop.value;
    scheduleRefresh();
  });
  searchTop.addEventListener("keydown", (ev) => { if (ev.key === "Enter") scheduleRefresh(); });

  bindEvents();
  updateSelectionUI();

  const wantedFocus = store.get("focusCardSearch");
  if (wantedFocus) {
    store.set({ focusCardSearch: false });
    searchTop.focus();
    searchTop.select();
  }
  const focusHandler = () => {
    if (!page || !page.isConnected) return;
    searchTop.focus();
    searchTop.select();
  };
  window.addEventListener("kz:focus-search", focusHandler);

  await refresh();
  return () => window.removeEventListener("kz:focus-search", focusHandler);
}
