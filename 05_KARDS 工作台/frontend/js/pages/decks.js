// decks.js —— 卡组库（重做版）：卡牌比例卡组卡 + 向下伸展操作、筛选下拉（先主国后盟国）、
// 设置封面、新建卡组浮层（沿用产品两步点选）。真实接口与管理逻辑不变。
import { api } from "../api.js";
import { store } from "../store.js";
import { toast } from "../ui/toast.js";
import { el } from "../ui/empty.js";
import { confirmDialog, openModal } from "../ui/modal.js";

export const NATIONS = [
  { nation: "01德国", short: "德国", en: "GERMANY", icon: "ger" },
  { nation: "02英国", short: "英国", en: "BRITAIN", icon: "eng" },
  { nation: "03日本", short: "日本", en: "JAPAN", icon: "jap" },
  { nation: "04苏联", short: "苏联", en: "SOVIET", icon: "sov" },
  { nation: "05美国", short: "美国", en: "USA", icon: "usa" },
  { nation: "06法国", short: "法国", en: "FRANCE", icon: "fra" },
  { nation: "07意大利", short: "意大利", en: "ITALY", icon: "ita" },
  { nation: "08波兰", short: "波兰", en: "POLAND", icon: "pol" },
  { nation: "09芬兰", short: "芬兰", en: "FINLAND", icon: "fin" },
  { nation: "10澳新", short: "澳新", en: "ANZAC", icon: "anz" }
];
export const MAIN_NATIONS = NATIONS.slice(0, 5);

export function nationInfo(nation) {
  return NATIONS.find((n) => n.nation === nation) || null;
}

export function nationIcon(nation, variant = "k") {
  const info = nationInfo(nation);
  if (!info) return "";
  return "/assets/nations/" + info.icon + "_" + variant + ".png";
}

const DECK_ACTS = [
  { key: "edit", label: "编辑卡组", primary: true },
  { key: "cover", label: "设置封面" },
  { key: "analysis", label: "数据分析" },
  { key: "copy", label: "复制代码" },
  { key: "image", label: "导出图片" },
  { key: "clone", label: "克隆" },
  { key: "highlight", label: "高亮卡牌" },
  { key: "delete", label: "删除", danger: true }
];

const state = {
  mode: "official",
  view: "grid",
  items: [],
  selected: null,
  deleting: false,
  trashCount: 0,
  loading: false,
  // 筛选面板（客户端过滤）：主国 → 盟国两步点选；现役状态 / 张数 / 星标
  df: { main: "", ally: "", status: "", count: "", star: "" },
  covers: {},
  // 新建浮层
  dn: { open: false, mode: "official", main: null, ally: null, hq: null, saving: false }
};

let page = null;
let refs = {};
let detailsToken = 0;
let loadToken = 0;

function shortOf(nation) {
  const info = NATIONS.find((n) => n.nation === nation);
  return info ? info.short : nation;
}

function covers() {
  return store.get("deckCovers") || {};
}

async function saveCover(deckId, card) {
  const next = Object.assign({}, covers());
  next[deckId] = { id: card.id, name: card.name };
  store.set({ deckCovers: next });
  try {
    await api("/api/settings", { method: "PUT", body: { settings: { deckCovers: next } } });
    return true;
  } catch (err) {
    toast("封面保存失败：" + err.message, "bad");
    return false;
  }
}

async function load() {
  const token = ++loadToken;
  state.loading = true;
  try {
    const data = await api("/api/decks?mode=" + encodeURIComponent(state.mode));
    if (token !== loadToken) return;
    state.items = data.items || [];
    if (state.selected) {
      state.selected = state.items.find((d) => d.id === state.selected.id) || null;
    }
    try {
      const trash = await api("/api/decks/trash");
      state.trashCount = trash.total || 0;
    } catch (e) { state.trashCount = 0; }
    // 封面图：并行拉每套卡组的详情（本地接口，量小）；只取第一张有缩略图的卡
    const dtok = ++detailsToken;
    await Promise.allSettled(state.items.map(async (deck) => {
      try {
        const detail = await api("/api/decks/" + encodeURIComponent(deck.id));
        if (dtok !== detailsToken || token !== loadToken) return;
        deck._cards = (detail.cards || []).filter((c) => c.card && c.card.thumb);
      } catch (e) { deck._cards = []; }
    }));
    // 先清加载态再渲染：空状态只在「不在加载中」时才显示，顺序反了空库就成了空白页
    if (dtok === detailsToken && token === loadToken) { state.loading = false; renderAll(); }
  } catch (err) {
    toast("卡组加载失败：" + err.message, "bad");
  } finally {
    state.loading = false;
  }
}

function coverCard(deck) {
  const override = covers()[deck.id];
  if (override && deck._cards) {
    const hit = deck._cards.find((c) => c.card && c.card.id === override.id);
    if (hit) return hit.card;
  }
  if (deck._cards && deck._cards.length) return deck._cards[0].card;
  return null;
}

// ---------- 客户端筛选 ----------
function passesFilter(deck) {
  const f = state.df;
  if (f.main && deck.mainNation !== f.main) return false;
  if (f.ally && deck.allyNation !== f.ally) return false;
  if (f.status === "reserve" && !deck.hasReserve) return false;
  if (f.status === "active" && deck.hasReserve) return false;
  const total = deck.totalWithHq != null ? deck.totalWithHq : (deck.cardCount || 0) + 1;
  if (f.count === "full" && total < 40) return false;
  if (f.count === "part" && total >= 40) return false;
  if (f.star && !deck.highlighted) return false;
  return true;
}

function dfActiveCount() {
  return Object.values(state.df).filter(Boolean).length;
}

function renderDfBadge() {
  const n = dfActiveCount();
  if (refs.dfBadge) {
    refs.dfBadge.textContent = String(n);
    refs.dfBadge.hidden = n === 0;
  }
  if (refs.dfBtn) refs.dfBtn.classList.toggle("on", n > 0);
}

function renderDfNations() {
  const grid = refs.dfNations;
  if (!grid) return;
  grid.innerHTML = "";
  const main = state.df.main, ally = state.df.ally;
  for (const info of NATIONS) {
    const isMain = info.nation === main, isAlly = info.nation === ally;
    const locked = !main && MAIN_NATIONS.indexOf(info) < 0;
    const cell = el("button", "kz-nation" + (MAIN_NATIONS.indexOf(info) >= 0 ? " major" : " minor") + (isMain ? " is-main" : "") + (isAlly ? " is-ally" : "") + (locked ? " is-locked" : ""));
    cell.type = "button";
    cell.dataset.dfN = info.nation;
    cell.setAttribute("aria-pressed", isMain || isAlly ? "true" : "false");
    if (locked) cell.disabled = true;
    const img = document.createElement("img");
    img.src = nationIcon(info.nation, "k");
    img.alt = "";
    cell.appendChild(img);
    cell.appendChild(el("b", "", info.short));
    if (isMain || isAlly) cell.appendChild(el("i", "kz-dn-badge", isMain ? "主国" : "盟国"));
    grid.appendChild(cell);
  }
}

function renderDfPanel() {
  renderDfNations();
  if (refs.dfStatus) {
    for (const btn of refs.dfStatus.querySelectorAll("[data-value]")) {
      btn.classList.toggle("on", btn.dataset.value === state.df.status);
    }
  }
  if (refs.dfCountSeg) {
    for (const btn of refs.dfCountSeg.querySelectorAll("[data-value]")) {
      btn.classList.toggle("on", btn.dataset.value === state.df.count);
    }
  }
  if (refs.dfStar) {
    for (const btn of refs.dfStar.querySelectorAll("[data-value]")) {
      btn.classList.toggle("on", btn.dataset.value === state.df.star);
    }
  }
  const visible = state.items.filter(passesFilter).length;
  if (refs.dfCountText) refs.dfCountText.textContent = visible + " / " + state.items.length + " 套";
  renderDfBadge();
}

function toggleDfPanel(open) {
  const panel = refs.dfPanel;
  if (!panel) return;
  open = open === undefined ? panel.hidden : open;
  if (open === !panel.hidden) return;
  if (open) {
    renderDfNations();
    panel.hidden = false;
    const btn = refs.dfBtn;
    if (btn) {
      const r = btn.getBoundingClientRect(), w = panel.offsetWidth, h = panel.offsetHeight;
      panel.style.left = Math.max(12, Math.min(r.left, window.innerWidth - w - 12)) + "px";
      panel.style.top = (r.bottom + 8 + h > window.innerHeight ? Math.max(12, r.top - h - 8) : r.bottom + 8) + "px";
    }
    void panel.offsetWidth;
    panel.classList.add("is-in");
    if (refs.dfBtn) refs.dfBtn.setAttribute("aria-expanded", "true");
  } else {
    panel.classList.remove("is-in");
    if (refs.dfBtn) refs.dfBtn.setAttribute("aria-expanded", "false");
    setTimeout(() => { if (!panel.classList.contains("is-in")) panel.hidden = true; }, 380);
  }
}

function dfClearAll() {
  state.df = { main: "", ally: "", status: "", count: "", star: "" };
  renderDfPanel();
  renderDecks();
}

// ---------- 卡组卡 ----------
function deckCountText(deck) {
  return (deck.totalWithHq != null ? deck.totalWithHq : (deck.cardCount || 0) + 1) + " / 40";
}

function deckCard(deck) {
  const open = state.selected && state.selected.id === deck.id;
  const node = el("article", "kz-dcard" + (deck.highlighted ? " highlighted" : "") + (open ? " is-open" : "") + (deck.mode === "diy" ? " kz-dcard-diy" : ""));
  node.dataset.id = deck.id;
  node.dataset.deckCard = "";
  node.tabIndex = 0;

  const cover = coverCard(deck);
  const art = el("figure", "kz-dc-art");
  if (cover) {
    const img = document.createElement("img");
    img.src = cover.thumb;
    img.alt = "";
    img.loading = "lazy";
    art.appendChild(img);
  } else {
    const icon = document.createElement("img");
    icon.className = "kz-dc-fallback";
    icon.src = nationIcon(deck.mainNation, "w");
    icon.alt = "";
    art.appendChild(icon);
  }
  node.appendChild(art);

  const body = el("span", "kz-dc-body");
  body.appendChild(el("b", "kz-dc-name", deck.name));
  const meta = el("span", "kz-dc-meta");
  const mi = document.createElement("img");
  mi.src = nationIcon(deck.mainNation, "k");
  mi.alt = "";
  meta.appendChild(mi);
  if (deck.allyNation) {
    const ai = document.createElement("img");
    ai.src = nationIcon(deck.allyNation, "k");
    ai.alt = "";
    meta.appendChild(ai);
  }
  meta.appendChild(el("span", "", shortOf(deck.mainNation) + (deck.allyNation ? " + " + shortOf(deck.allyNation) : "")));
  body.appendChild(meta);
  const count = el("span", "kz-dc-count");
  count.appendChild(el("b", "", String(deck.totalWithHq != null ? deck.totalWithHq : (deck.cardCount || 0) + 1)));
  count.appendChild(el("span", "", " / 40"));
  count.appendChild(Object.assign(document.createElement("time"), { textContent: String(deck.updatedAt || "").slice(5, 10) }));
  body.appendChild(count);
  node.appendChild(body);

  if (deck.highlighted) node.appendChild(el("i", "kz-dc-star", "★"));

  const acts = el("span", "kz-dc-acts");
  DECK_ACTS.forEach((act, index) => {
    const btn = el("button", "kz-btn" + (act.primary ? " kz-pri" : "") + (act.danger ? " kz-danger" : ""), act.label);
    btn.type = "button";
    btn.dataset.deckAct = act.key;
    btn.style.setProperty("--n", String(index));
    acts.appendChild(btn);
  });
  node.appendChild(acts);

  node.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") { ev.preventDefault(); toggleOpen(deck); }
  });
  return node;
}

function toggleOpen(deck) {
  state.selected = state.selected && state.selected.id === deck.id ? null : deck;
  renderDecks();
}

function newTile() {
  const node = el("button", "kz-dcard kz-dc-new");
  node.type = "button";
  node.innerHTML = '<i>+</i><b>新建卡组</b><small>选主国与盟国</small>';
  node.addEventListener("click", () => openNewDeck());
  return node;
}

function renderDecks() {
  const visible = state.items.filter(passesFilter);
  refs.grid.innerHTML = "";
  refs.list.innerHTML = "";
  refs.grid.hidden = state.view !== "grid";
  refs.list.hidden = state.view !== "list";
  refs.empty.hidden = state.items.length > 0 || state.loading;
  if (refs.headCount) refs.headCount.textContent = visible.length + " / " + state.items.length + " 套";
  if (state.view === "list") {
    const head = el("div", "deck-row deck-row-head");
    head.innerHTML = '<span>#</span><span>主国</span><span class="cell-ally">盟国</span><span>名称</span><span class="cell-count">卡数</span><span class="cell-flags"></span>';
    refs.list.appendChild(head);
  }
  visible.forEach((deck, idx) => {
    if (state.view === "grid") refs.grid.appendChild(deckCard(deck));
    else {
      const row = el("div", "deck-row");
      row.appendChild(el("span", "num", String(idx + 1)));
      const main = el("span", "cell-nation");
      const mi = document.createElement("img");
      mi.src = nationIcon(deck.mainNation, "k"); mi.alt = "";
      main.appendChild(mi); main.appendChild(el("span", "", deck.mainName || ""));
      row.appendChild(main);
      const ally = el("span", "cell-nation cell-ally");
      if (deck.allyNation) {
        const ai = document.createElement("img");
        ai.src = nationIcon(deck.allyNation, "k"); ai.alt = "";
        ally.appendChild(ai); ally.appendChild(el("span", "", deck.allyName || ""));
      }
      row.appendChild(ally);
      row.appendChild(el("span", "cell-name", deck.name));
      row.appendChild(el("span", "cell-count", deckCountText(deck)));
      const flags = el("span", "cell-flags");
      if (deck.highlighted) flags.appendChild(el("span", "tag", "高亮"));
      if (deck.mode === "diy") flags.appendChild(el("span", "tag tag-diy", "DIY"));
      row.appendChild(flags);
      row.tabIndex = 0;
      row.addEventListener("dblclick", () => editDeck(deck));
      row.addEventListener("click", () => editDeck(deck));
      row.addEventListener("keydown", (ev) => { if (ev.key === "Enter") editDeck(deck); });
      refs.list.appendChild(row);
    }
  });
  if (state.view === "grid") refs.grid.appendChild(newTile());
  if (!visible.length && !state.loading) {
    refs.empty.hidden = false;
    refs.empty.innerHTML = "";
    const box = el("div", "empty");
    if (!state.items.length) {
      box.appendChild(el("div", "e-title", state.mode === "diy" ? "还没有 DIY 卡组" : "还没有卡组"));
      box.appendChild(el("div", "e-desc", "先新建一套卡组，或粘贴代码导入。"));
    } else {
      box.appendChild(el("div", "e-title", "没有匹配的卡组"));
      box.appendChild(el("div", "e-desc", "放宽筛选面板里的条件，或点「清除」。"));
    }
    refs.empty.appendChild(box);
  }
}

function renderAll() {
  renderHead();
  renderDecks();
  renderDfPanel();
}

function renderHead() {
  if (refs.trashBtn) refs.trashBtn.querySelector("span").textContent = "回收站" + (state.trashCount ? "（" + state.trashCount + "）" : "");
}

// ---------- 卡组操作 ----------
function editDeck(deck) {
  location.hash = "#/decks/" + encodeURIComponent(deck.id) + "/edit";
}

async function toggleHighlight(deck) {
  try {
    await api("/api/decks/" + encodeURIComponent(deck.id), { method: "PUT", body: { highlighted: !deck.highlighted } });
    toast(deck.highlighted ? "已取消高亮" : "已高亮并置顶");
    await load();
  } catch (err) { toast("操作失败：" + err.message, "bad"); }
}

async function deleteDeck(deck) {
  if (!deck || state.deleting) return;
  state.deleting = true;
  try {
    const needConfirm = (store.get("settings") || {}).confirmDeleteDeck !== false;
    if (needConfirm) {
      const ok = await confirmDialog({ title: "删除卡组", message: "确定删除「" + deck.name + "」？删除后进入回收站。", okText: "删除", danger: true });
      if (!ok) return;
    }
    await api("/api/decks/" + encodeURIComponent(deck.id), { method: "DELETE" });
    toast("已删除「" + deck.name + "」");
    await load();
  } catch (err) { toast("删除失败：" + err.message, "bad"); }
  finally { state.deleting = false; }
}

async function cloneDeck(deck) {
  try {
    const copy = await api("/api/decks/" + encodeURIComponent(deck.id) + "/clone", { method: "POST" });
    toast("已克隆为「" + copy.name + "」");
    await load();
  } catch (err) { toast("克隆失败：" + err.message, "bad"); }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    return false;
  }
}

async function deckExportImage(deck) {
  if (!state.items.some((d) => d.id === deck.id)) {
    toast("卡组已不存在，请刷新列表", "bad");
    await load();
    return;
  }
  const a = document.createElement("a");
  a.href = "/api/decks/" + encodeURIComponent(deck.id) + "/export?format=image";
  a.download = deck.name + "-" + new Date().toISOString().slice(0, 10) + ".png";
  document.body.appendChild(a);
  a.click();
  a.remove();
  toast("已导出卡组图片");
}

async function exportSelected(deck) {
  const mode = (store.get("settings") || {}).exportDefault || "code";
  if (mode === "image" || mode === "both") {
    await deckExportImage(deck);
  }
  try {
    if (mode === "code" || mode === "both") {
      const data = await api("/api/decks/" + encodeURIComponent(deck.id) + "/export?format=code");
      if (!data.content) throw new Error("卡组代码为空");
      const ok = await copyText(data.content);
      toast(ok ? "已复制卡组代码：" + data.content.slice(0, 18) + "…" : "复制失败，代码：" + data.content, ok ? "ok" : "warn");
    }
  } catch (err) { toast("导出失败：" + err.message, "bad"); }
}

async function deckAnalysis(deck) {
  store.set({ analysisDeckId: deck.id, analysisDeckName: deck.name });
  toast("已选择卡组「" + deck.name + "」，可在数据分析页使用");
  location.hash = "#/analysis";
}

async function deckCopyCode(deck) {
  try {
    const data = await api("/api/decks/" + encodeURIComponent(deck.id) + "/export?format=code");
    if (!data.content) throw new Error("卡组代码为空");
    const ok = await copyText(data.content);
    toast(ok ? "已复制卡组代码：" + data.content.slice(0, 18) + "…" : "复制失败，代码：" + data.content, ok ? "ok" : "warn");
  } catch (err) { toast("复制失败：" + err.message, "bad"); }
}

async function runDeckAct(key, deck) {
  if (key === "edit") editDeck(deck);
  else if (key === "cover") openCover(deck);
  else if (key === "analysis") deckAnalysis(deck);
  else if (key === "copy") deckCopyCode(deck);
  else if (key === "image") deckExportImage(deck);
  else if (key === "clone") cloneDeck(deck);
  else if (key === "highlight") toggleHighlight(deck);
  else if (key === "delete") deleteDeck(deck);
}

// ---------- 设置封面 ----------
function openCover(deck) {
  const cards = deck._cards || [];
  if (!cards.length) { toast("先在编辑器里给这套卡组加几张卡，再来设封面。", "warn"); return; }
  const current = covers()[deck.id];
  const body = el("div", "kz-cover-body");
  body.appendChild(el("p", "kz-cv-sub", shortOf(deck.mainNation) + (deck.allyNation ? " + " + shortOf(deck.allyNation) : "") + " · " + cards.length + " 种卡牌 · 按费用从低到高"));
  const sorted = cards.slice().sort((a, b) => ((a.card.cost == null ? 99 : a.card.cost) - (b.card.cost == null ? 99 : b.card.cost)) || String(a.card.name).localeCompare(String(b.card.name), "zh"));
  const grid = el("div", "kz-cv-grid");
  grid.setAttribute("data-scroll", "");
  let chosen = current ? current.id : (sorted[0].card.id);
  for (const line of sorted) {
    const on = line.card.id === chosen;
    const pick = el("button", "kz-cv-card" + (on ? " is-on" : ""));
    pick.type = "button";
    pick.dataset.cardId = line.card.id;
    pick.dataset.cardName = line.card.name;
    const img = document.createElement("img");
    img.src = line.card.thumb;
    img.alt = line.card.name;
    pick.appendChild(img);
    pick.appendChild(el("span", "kz-cv-cost", (line.card.cost == null ? "—" : line.card.cost) + "K"));
    pick.appendChild(el("span", "kz-cv-name", line.card.name));
    pick.appendChild(el("i", "kz-cv-n", "×" + line.count));
    pick.addEventListener("click", () => {
      chosen = line.card.id;
      for (const other of grid.querySelectorAll(".kz-cv-card")) other.classList.toggle("is-on", other === pick);
    });
    grid.appendChild(pick);
  }
  body.appendChild(grid);
  openModal({
    title: "设置卡组封面",
    body,
    className: "kz-cover-modal",
    footer: [
      { label: "取消", onClick: (close) => close() },
      {
        label: "确认", primary: true, onClick: async (close) => {
          const card = sorted.find((line) => line.card.id === chosen);
          if (!card) { close(); return; }
          const ok = await saveCover(deck.id, card.card);
          if (ok) {
            close();
            toast("封面已换成「" + card.card.name + "」");
            await load();
          }
        }
      }
    ]
  });
}

// ---------- 粘贴代码导入 / 回收站（保持原有行为） ----------
function openImportModal() {
  const body = el("div", "import-body");
  body.appendChild(el("p", "tiny", "支持官方卡组代码 %%…、文本卡表（Major power / Ally / 1x (3K) 名称…），可含 |DIY| 段。"));
  const ta = document.createElement("textarea");
  ta.className = "textinput import-textarea";
  ta.placeholder = "粘贴卡组代码或文本卡表…";
  body.appendChild(ta);
  const err = el("div", "import-errors");
  body.appendChild(err);
  const modal = openModal({
    title: "粘贴代码导入卡组",
    body,
    className: "import-modal",
    footer: [
      { label: "取消", onClick: (close) => close() },
      {
        label: "解析并导入", primary: true, onClick: async (close) => {
          err.textContent = "";
          const text = ta.value.trim();
          if (!text) { err.textContent = "内容为空"; return; }
          try {
            const data = await api("/api/decks/import", { method: "POST", body: { text } });
            if (!data.ok) {
              err.innerHTML = "";
              for (const line of data.errors || ["导入失败"]) err.appendChild(el("div", "import-error", line));
              return;
            }
            close();
            toast("已导入「" + data.deck.name + "」");
            location.hash = "#/decks/" + encodeURIComponent(data.deck.id) + "/edit";
          } catch (e2) { err.textContent = e2.message; }
        }
      }
    ]
  });
  ta.focus();
  modal.root.querySelector(".modal-foot .btn.primary");
}

async function openTrash() {
  try {
    const data = await api("/api/decks/trash");
    const body = el("div", "trash-list");
    if (!(data.items || []).length) {
      body.appendChild(el("div", "tiny", "回收站为空"));
    }
    for (const item of data.items || []) {
      const row = el("div", "trash-row");
      row.appendChild(el("span", "", item.name));
      row.appendChild(el("span", "tiny", (item.deletedAt || "").replace("T", " ")));
      const btn = el("button", "btn", "恢复");
      btn.type = "button";
      btn.addEventListener("click", async () => {
        try {
          await api("/api/decks/trash/restore", { method: "POST", body: { id: item.id } });
          row.remove();
          toast("已恢复「" + item.name + "」");
          await load();
        } catch (err) { toast("恢复失败：" + err.message, "bad"); }
      });
      row.appendChild(btn);
      body.appendChild(row);
    }
    openModal({
      title: "回收站",
      body,
      footer: [{ label: "关闭", onClick: (close) => close() }]
    });
  } catch (err) { toast("回收站读取失败：" + err.message, "bad"); }
}

// ---------- 新建卡组浮层（沿用产品两步点选） ----------
function defaultName() {
  if (!state.dn.main) return "";
  let max = 0;
  const prefix = shortOf(state.dn.main) + "卡组 ";
  for (const deck of state.items) {
    if (deck.mode !== state.dn.mode) continue;
    const m = String(deck.name || "").match(new RegExp("^" + prefix + "(\\d+)$"));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return prefix + (max + 1);
}

function renderNewDeck() {
  const ov = refs.dnOverlay;
  if (!ov) return;
  const main = state.dn.main, ally = state.dn.ally;
  const grid = ov.querySelector("[data-nation-grid]");
  grid.innerHTML = "";
  for (const info of NATIONS) {
    const major = MAIN_NATIONS.indexOf(info) >= 0;
    const isMain = info.nation === main, isAlly = info.nation === ally;
    const locked = !main && !major;
    const cell = el("button", "kz-dn-nation" + (isMain ? " is-main" : "") + (isAlly ? " is-ally" : "") + (locked ? " is-locked" : ""));
    cell.type = "button";
    cell.dataset.nation = info.nation;
    cell.setAttribute("aria-pressed", isMain || isAlly ? "true" : "false");
    if (locked) cell.disabled = true;
    const img = document.createElement("img");
    img.src = nationIcon(info.nation, "k");
    img.alt = "";
    cell.appendChild(img);
    cell.appendChild(el("span", "kz-dn-name", info.short));
    cell.appendChild(el("span", "kz-dn-en", info.en));
    if (isMain || isAlly) cell.appendChild(el("i", "kz-dn-badge", isMain ? "主国" : "盟国"));
    grid.appendChild(cell);
  }
  const hq = state.dn.hq;
  ov.querySelector("[data-dn-name]").textContent = defaultName() || "先选主国";
  ov.querySelector("[data-dn-hq]").textContent = hq ? hq.name + "（自动）" : "—";
  ov.querySelector("[data-dn-hint]").textContent = !main ? "请选择主国" : !ally ? "请选择盟国" : "主国：" + shortOf(main) + " · 盟国：" + shortOf(ally);
  const create = ov.querySelector("[data-dn-create]");
  const ok = !!(main && ally) && !state.dn.saving;
  create.disabled = !ok;
  create.setAttribute("aria-disabled", ok ? "false" : "true");
  const isDiy = state.dn.mode === "diy";
  ov.querySelector("[data-dn-caps]").hidden = !isDiy;
  ov.querySelector("[data-dn-mode]").textContent = isDiy ? "DIY 卡组" : "官方卡组";
}

function resetNewDeck() {
  state.dn.main = null;
  state.dn.ally = null;
  state.dn.hq = null;
  renderNewDeck();
}

async function openNewDeck() {
  state.dn.mode = state.mode;
  state.dn.open = true;
  resetNewDeck();
  const ov = refs.dnOverlay;
  ov.hidden = false;
  requestAnimationFrame(() => ov.classList.add("is-in"));
}

function closeNewDeck() {
  const ov = refs.dnOverlay;
  if (!ov || ov.hidden) return;
  ov.classList.remove("is-in");
  state.dn.open = false;
  setTimeout(() => { if (!ov.classList.contains("is-in")) ov.hidden = true; }, 380);
  if ((location.hash || "").startsWith("#/decks/new")) location.hash = "#/decks";
}

async function loadHq() {
  if (!state.dn.main) { state.dn.hq = null; return; }
  try {
    const data = await api("/api/hqs?nation=" + encodeURIComponent(state.dn.main));
    state.dn.hq = data.default || (data.items && data.items[0]) || null;
  } catch (e) { state.dn.hq = null; }
}

async function createDeck() {
  if (!state.dn.main || !state.dn.ally || state.dn.saving) return;
  state.dn.saving = true;
  renderNewDeck();
  try {
    const payload = { mode: state.dn.mode, mainNation: state.dn.main, allyNation: state.dn.ally };
    if (state.dn.mode === "diy") {
      payload.mainCap = Number(refs.dnMainCap.value) || 28;
      payload.allyCap = Number(refs.dnAllyCap.value) || 12;
    }
    const deck = await api("/api/decks", { method: "POST", body: payload });
    toast("已新建「" + deck.name + "」");
    location.hash = "#/decks/" + encodeURIComponent(deck.id) + "/edit";
  } catch (err) {
    toast("创建失败：" + err.message, "bad");
  } finally {
    state.dn.saving = false;
    renderNewDeck();
  }
}

// ---------- 装配 ----------
function bindEvents(abort) {
  refs.viewSeg.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-view]");
    if (!btn) return;
    state.view = btn.dataset.view;
    for (const b of refs.viewSeg.querySelectorAll("[data-view]")) {
      b.classList.toggle("on", b === btn);
    }
    renderDecks();
  });
  refs.modeSeg.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-mode]");
    if (!btn) return;
    state.mode = btn.dataset.mode;
    for (const b of refs.modeSeg.querySelectorAll("[data-mode]")) {
      b.classList.toggle("on", b === btn);
    }
    state.selected = null;
    load();
  });
  refs.btnImport.addEventListener("click", openImportModal);
  refs.trashBtn.addEventListener("click", openTrash);

  refs.dfBtn.addEventListener("click", () => toggleDfPanel());
  refs.dfPanel.addEventListener("click", (ev) => {
    const nation = ev.target.closest("[data-df-n]");
    if (nation && nation.closest("[data-df-nations]")) {
      const n = nation.dataset.dfN;
      if (!state.df.main) {
        if (MAIN_NATIONS.some((info) => info.nation === n)) state.df.main = n;
      } else if (n === state.df.main) {
        state.df.main = "";
        state.df.ally = "";
      } else {
        state.df.ally = state.df.ally === n ? "" : n;
      }
      renderDfPanel();
      renderDecks();
      return;
    }
    const opt = ev.target.closest("[data-df-key]");
    if (opt) {
      const key = opt.dataset.dfKey;
      const value = opt.dataset.value || "";
      state.df[key] = state.df[key] === value && value !== "" ? "" : value;
      renderDfPanel();
      renderDecks();
      return;
    }
    if (ev.target.closest("[data-df-done]")) { toggleDfPanel(false); return; }
    if (ev.target.closest("[data-df-clear-all]")) { dfClearAll(); return; }
  });
  document.addEventListener("click", (ev) => {
    if (!page || !page.isConnected) return;
    if (!ev.target.closest("[data-df-panel], [data-deck-filter]")) toggleDfPanel(false);
  }, { signal: abort.signal });

  refs.grid.addEventListener("click", (ev) => {
    const act = ev.target.closest("[data-deck-act]");
    if (act) {
      const card = act.closest("[data-deck-card]");
      const deck = state.items.find((d) => d.id === (card && card.dataset.id));
      if (deck) runDeckAct(act.dataset.deckAct, deck);
      return;
    }
    if (ev.target.closest(".kz-dc-acts")) return;
    const card = ev.target.closest("[data-deck-card]");
    if (card) {
      const deck = state.items.find((d) => d.id === card.dataset.id);
      if (deck) toggleOpen(deck);
    }
  });
  refs.grid.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter") return;
    const card = ev.target.closest("[data-deck-card]");
    if (card) {
      const deck = state.items.find((d) => d.id === card.dataset.id);
      if (deck) toggleOpen(deck);
    }
  });

  // 新建浮层
  refs.dnOverlay.addEventListener("click", (ev) => {
    if (ev.target === refs.dnOverlay || ev.target.closest("[data-overlay-close]")) { closeNewDeck(); return; }
    if (ev.target.closest("[data-dn-mode]")) {
      state.dn.mode = state.dn.mode === "diy" ? "official" : "diy";
      renderNewDeck();
      return;
    }
    const nation = ev.target.closest("[data-nation]");
    if (nation) {
      const n = nation.dataset.nation;
      if (!state.dn.main) {
        if (MAIN_NATIONS.some((info) => info.nation === n)) {
          state.dn.main = n;
          state.dn.ally = null;
          loadHq().then(renderNewDeck);
        }
      } else if (n === state.dn.main) {
        state.dn.main = null;
        state.dn.ally = null;
        state.dn.hq = null;
      } else {
        state.dn.ally = state.dn.ally === n ? null : n;
      }
      renderNewDeck();
      return;
    }
    if (ev.target.closest("[data-dn-create]")) createDeck();
  });
  refs.dnMainCap.addEventListener("change", renderNewDeck);
  refs.dnAllyCap.addEventListener("change", renderNewDeck);

  document.addEventListener("keydown", onKeydown, { signal: abort.signal });
}

function onKeydown(ev) {
  if (!page || !page.isConnected) {
    document.removeEventListener("keydown", onKeydown);
    return;
  }
  if (ev.key === "Escape") {
    const panel = refs.dfPanel;
    if (panel && !panel.hidden) { toggleDfPanel(false); return; }
    if (refs.dnOverlay && !refs.dnOverlay.hidden) { closeNewDeck(); return; }
  }
}

export default async function render({ view, path }) {
  view.innerHTML = "";
  page = el("div", "decks-page kz-decks");
  page.innerHTML = `
    <div class="kz-decks-head">
      <h1>卡组库</h1>
      <button class="kz-dfbtn" id="deckDfBtn" type="button" data-deck-filter aria-expanded="false">筛选<i data-df-badge hidden></i></button>
      <span class="kz-decks-hint">点击卡组展开操作</span>
      <span class="sp"></span>
      <span class="kz-decks-count" id="deckHeadCount">—</span>
      <div class="kz-seg" id="deckModeSeg"></div>
      <div class="kz-seg" id="deckViewSeg"></div>
      <button class="linkbtn" id="deckImport" type="button">粘贴代码导入</button>
      <button class="linkbtn" id="deckTrashBtn" type="button"><span>回收站</span></button>
    </div>
    <div class="deck-scroll" data-scroll>
      <div class="kz-dcards" id="deckGrid"></div>
      <div class="deck-list" id="deckList" hidden></div>
      <div class="cards-empty" id="deckEmpty" hidden></div>
    </div>
    <div class="kz-df" id="deckDfPanel" data-df-panel hidden>
      <section class="kz-fg">
        <h4>国家<small>先点主国，再点盟国</small></h4>
        <div class="kz-df-nations" data-df-nations id="deckDfNations"></div>
      </section>
      <section class="kz-fg">
        <h4>现役状态</h4>
        <div class="kz-df-opts" id="deckDfStatus">
          <button class="kz-df-o on" type="button" data-df-key="status" data-value="">全部</button>
          <button class="kz-df-o" type="button" data-df-key="status" data-value="active">现役</button>
          <button class="kz-df-o" type="button" data-df-key="status" data-value="reserve">预备</button>
        </div>
      </section>
      <section class="kz-fg">
        <h4>张数</h4>
        <div class="kz-df-opts" id="deckDfCount">
          <button class="kz-df-o on" type="button" data-df-key="count" data-value="">全部</button>
          <button class="kz-df-o" type="button" data-df-key="count" data-value="full">已满</button>
          <button class="kz-df-o" type="button" data-df-key="count" data-value="part">未满</button>
        </div>
      </section>
      <section class="kz-fg">
        <h4>星标</h4>
        <div class="kz-df-opts" id="deckDfStar">
          <button class="kz-df-o on" type="button" data-df-key="star" data-value="">全部</button>
          <button class="kz-df-o" type="button" data-df-key="star" data-value="on">已标星</button>
        </div>
      </section>
      <footer class="kz-df-foot"><span id="deckDfCountText">— 套</span><button class="linkbtn" id="deckDfClear" type="button" data-df-clear-all>清除</button><button class="btn primary" type="button" data-df-done>完成</button></footer>
    </div>
    <div class="kz-ov kz-dn-ov" id="deckNewOverlay" hidden>
      <div class="kz-ov-back" data-overlay-close></div>
      <section class="kz-ov-panel kz-dn" role="dialog" aria-label="新建卡组">
        <button type="button" class="kz-x" data-overlay-close aria-label="关闭">×</button>
        <header class="kz-dn-head">
          <span class="kz-eyebrow">卡组 · 新建</span>
          <h2>新建卡组 · 选择主国与盟国</h2>
          <p>点一个国家作主国，其余国家随即解锁；再点一国即作盟国。小国不能作主国，主国不能兼作盟国。</p>
          <button type="button" class="kz-dn-mode" data-dn-mode title="切换卡组类型">官方卡组</button>
        </header>
        <div class="kz-dn-grid" data-nation-grid></div>
        <footer class="kz-dn-foot">
          <div class="kz-dn-default">
            <span>默认名称 <b data-dn-name>先选主国</b></span>
            <span>HQ <b data-dn-hq>—</b></span>
            <span class="kz-dn-hint" data-dn-hint>请选择主国</span>
          </div>
          <div class="kz-dn-caps" data-dn-caps hidden>
            <label>主国上限 <input class="textinput" id="dnMainCap" type="number" min="0" max="40" value="28"></label>
            <label>盟国上限 <input class="textinput" id="dnAllyCap" type="number" min="0" max="40" value="12"></label>
          </div>
          <div class="kz-dn-actions">
            <button class="kz-btn" type="button" data-overlay-close>取消</button>
            <button class="kz-btn kz-pri" type="button" data-dn-create disabled aria-disabled="true">创建并进入编辑器</button>
          </div>
        </footer>
      </section>
    </div>`;
  view.appendChild(page);

  refs = {
    headCount: page.querySelector("#deckHeadCount"),
    modeSeg: page.querySelector("#deckModeSeg"),
    viewSeg: page.querySelector("#deckViewSeg"),
    btnImport: page.querySelector("#deckImport"),
    trashBtn: page.querySelector("#deckTrashBtn"),
    btnNew: page.querySelector("#btnNewDeck"),
    grid: page.querySelector("#deckGrid"),
    list: page.querySelector("#deckList"),
    empty: page.querySelector("#deckEmpty"),
    dfBtn: page.querySelector("#deckDfBtn"),
    dfBadge: page.querySelector("[data-df-badge]"),
    dfPanel: page.querySelector("#deckDfPanel"),
    dfNations: page.querySelector("#deckDfNations"),
    dfStatus: page.querySelector("#deckDfStatus"),
    dfCountSeg: page.querySelector("#deckDfCount"),
    dfStar: page.querySelector("#deckDfStar"),
    dfCountText: page.querySelector("#deckDfCountText"),
    dnOverlay: page.querySelector("#deckNewOverlay"),
    dnMainCap: page.querySelector("#dnMainCap"),
    dnAllyCap: page.querySelector("#dnAllyCap")
  };

  for (const item of [{ id: "official", label: "官方" }, { id: "diy", label: "DIY" }]) {
    const btn = el("button", "kz-tg" + (item.id === state.mode ? " on" : ""), item.label);
    btn.type = "button";
    btn.dataset.mode = item.id;
    refs.modeSeg.appendChild(btn);
  }
  for (const item of [{ id: "grid", label: "卡图" }, { id: "list", label: "列表" }]) {
    const btn = el("button", "kz-tg" + (item.id === state.view ? " on" : ""), item.label);
    btn.type = "button";
    btn.dataset.view = item.id;
    refs.viewSeg.appendChild(btn);
  }
  // 顶栏的「新建卡组」在本页时直接开浮层（别的页面让它跳深链 #/decks/new，进页自动开）
  // 顶栏「新建卡组」：本页时开浮层（别的页面让它跳深链 #/decks/new，进页自动开）。
  // 用 AbortController：页面卸载时一次性移除 document 级监听，防泄漏（评审 P2-3）
  const abort = new AbortController();
  const topNew = document.querySelector("#btnNewDeck");
  if (topNew) {
    topNew.addEventListener("click", (ev) => {
      if (location.hash && location.hash.startsWith("#/decks")) {
        ev.preventDefault();
        openNewDeck();
      }
    }, { signal: abort.signal });
  }

  bindEvents(abort);
  await load();
  // 深链 #/decks/new：进卡组库并自动打开浮层
  if (path === "/decks/new") openNewDeck();
  return () => abort.abort();
}
