// app.js —— 外壳装配：外观方案、顶栏（收起细条 + 面包屑）、统计、路由、设置同步
import { api, getHealth, getMeta, getSettings, putSettings } from "./api.js";
import { store } from "./store.js";
import { Router } from "./router.js";
import { toast } from "./ui/toast.js";
import { el } from "./ui/empty.js";
import { openModal } from "./ui/modal.js";
import { SCHEME_LIST, SCHEME_IDS, DEFAULT_SCHEME } from "./schemes.js";
import "./ui/num-field.js";

const UI_KEYS = ["topbarCollapsed"];
const STAT_DEFS = [
  { key: "cards", field: "cards", label: "总卡牌数" },
  { key: "diy", field: "diyCards", label: "DIY 卡牌数" },
  { key: "decks", field: "decks", label: "卡组数" },
  { key: "boards", field: "boards", label: "白板数" }
];
// 顶栏收起细条的面包屑：当前功能区名；卡牌库页多一个「N 张 · 官方」
const NAV_TITLES = { "/": "首页", "/cards": "卡牌库", "/decks": "卡组库", "/boards": "测评白板", "/analysis": "数据分析", "/diy": "DIY 编辑器", "/settings": "设置" };
const $ = (sel, root = document) => root.querySelector(sel);

let syncTimer = null;
let statusBase = { text: "本地模式 · 无网络请求", tone: "" };

function loadLocal() {
  const patch = {};
  try {
    const ui = JSON.parse(localStorage.getItem("kz.ui") || "{}");
    if (ui.topbarCollapsed) patch.topbarCollapsed = true;
  } catch (e) { /* 忽略损坏的本地数据 */ }
  try {
    const scheme = localStorage.getItem("kz.scheme");
    if (scheme && SCHEME_IDS.includes(scheme)) patch.scheme = scheme;
  } catch (e) { /* ignore */ }
  try {
    if ((localStorage.getItem("kz.precise") || "on") === "off") document.documentElement.dataset.precise = "off";
  } catch (e) { /* ignore */ }
  if (Object.keys(patch).length) store.set(patch);
}

function applyScheme(id) {
  document.documentElement.dataset.scheme = id;
  const link = $("#schemeCss");
  if (link) link.href = "/css/schemes/" + id + ".css";
  for (const btn of document.querySelectorAll("[data-scheme-opt]")) {
    btn.setAttribute("aria-checked", btn.dataset.schemeOpt === id ? "true" : "false");
  }
}

function applyDom() {
  const s = store.get();
  applyScheme(s.scheme);
  document.documentElement.dataset.topbar = s.topbarCollapsed ? "collapsed" : "";
  const toggle = $("[data-bar-toggle]");
  for (const btn of document.querySelectorAll("[data-bar-toggle]")) {
    btn.setAttribute("aria-label", s.topbarCollapsed ? "展开顶栏" : "收起顶栏");
  }
  if (toggle && !s.topbarCollapsed) toggle.title = "收起顶栏（Ctrl+Shift+B）";
}

function persist(patch) {
  try {
    if ("scheme" in patch) localStorage.setItem("kz.scheme", patch.scheme);
    const ui = {};
    for (const key of UI_KEYS) if (key in patch) ui[key] = patch[key];
    if (Object.keys(ui).length) {
      const current = JSON.parse(localStorage.getItem("kz.ui") || "{}");
      localStorage.setItem("kz.ui", JSON.stringify(Object.assign(current, ui)));
    }
  } catch (e) { /* localStorage 不可用时静默 */ }
  scheduleSync();
}

function scheduleSync() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    const s = store.get();
    try {
      await putSettings({ scheme: s.scheme, topbarCollapsed: s.topbarCollapsed, topbarStats: s.topbarStats });
    } catch (err) {
      console.warn("设置同步失败", err);
    }
  }, 500);
}

function setStatus(text, tone) {
  const node = $("#status");
  const label = $("#statusText");
  if (label) label.textContent = text;
  if (node) {
    node.classList.remove("warn", "bad");
    if (tone) node.classList.add(tone);
  }
}

function renderStatus() {
  const override = store.get("statusOverride");
  if (override) {
    setStatus(override, "");
    return;
  }
  const selected = store.get("cardsSelection") || 0;
  if (selected > 0) {
    setStatus("已选 " + selected + " 张 · 可送入测评白板");
  } else {
    setStatus(statusBase.text, statusBase.tone);
  }
}

// 面包屑：字标右侧显示当前功能区；卡牌库另带「N 张 · 官方」（只在收起细条里，页头不再重复）
function renderCrumb(nav) {
  const mini = $(".bar-mini");
  if (!mini) return;
  const brand = mini.querySelector(".brand");
  if (!brand) return;
  let crumb = mini.querySelector(".bar-sec");
  if (!crumb) {
    crumb = document.createElement("b");
    crumb.className = "bar-sec";
    brand.after(crumb);
  }
  crumb.textContent = NAV_TITLES[nav] || "";
  if (nav === "/cards") {
    let sub = mini.querySelector(".bar-sub");
    if (!sub) {
      sub = document.createElement("span");
      sub.className = "bar-sub";
      crumb.after(sub);
    }
    const stats = store.get("stats");
    sub.textContent = (stats && stats.cards ? Number(stats.cards).toLocaleString("zh") : "1,646") + " 张 · 官方";
  } else {
    const sub = mini.querySelector(".bar-sub");
    if (sub) sub.remove();
  }
}

function focusCardSearch() {
  if (location.hash === "#/cards") {
    window.dispatchEvent(new Event("kz:focus-search"));
  } else {
    store.set({ focusCardSearch: true });
    location.hash = "#/cards";
  }
}

function closeMenus() {
  for (const id of ["schemeMenu", "statMenu"]) {
    const menu = $("#" + id);
    if (menu) menu.hidden = true;
  }
  for (const id of ["btnScheme", "statsBtn"]) {
    const btn = $("#" + id);
    if (btn) btn.setAttribute("aria-expanded", "false");
  }
}

function toggleMenu(menuId, btnId) {
  const menu = $("#" + menuId);
  const btn = $("#" + btnId);
  if (!menu || !btn) return;
  const open = menu.hidden;
  closeMenus();
  menu.hidden = !open;
  btn.setAttribute("aria-expanded", open ? "true" : "false");
}

function buildSchemeMenu() {
  const menu = $("#schemeMenu");
  if (!menu) return;
  menu.innerHTML = "";
  const title = document.createElement("div");
  title.className = "menu-title";
  title.textContent = "外观方案";
  menu.appendChild(title);
  for (const scheme of SCHEME_LIST) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.schemeOpt = scheme.id;
    btn.setAttribute("role", "menuitemradio");
    btn.setAttribute("aria-checked", "false");
    const swatch = document.createElement("span");
    swatch.className = "sw";
    swatch.style.background = "linear-gradient(135deg, " + scheme.base + " 50%, " + scheme.accent + " 50%)";
    const label = document.createElement("span");
    label.textContent = scheme.name + " · " + scheme.tagline;
    btn.appendChild(swatch);
    btn.appendChild(label);
    menu.appendChild(btn);
  }
}

function buildStatMenu() {
  const menu = $("#statMenu");
  if (!menu) return;
  menu.innerHTML = "";
  const title = document.createElement("div");
  title.className = "menu-title";
  title.textContent = "顶栏数据";
  menu.appendChild(title);
  for (const def of STAT_DEFS) {
    const label = document.createElement("label");
    label.className = "menu-check";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.dataset.stat = def.key;
    const text = document.createElement("span");
    text.textContent = def.label;
    label.appendChild(box);
    label.appendChild(text);
    menu.appendChild(label);
  }
  menu.addEventListener("change", (ev) => {
    const box = ev.target.closest("input[data-stat]");
    if (!box) return;
    const key = box.dataset.stat;
    const current = new Set(store.get("topbarStats") || []);
    if (box.checked) current.add(key); else current.delete(key);
    const next = STAT_DEFS.map((d) => d.key).filter((k) => current.has(k));
    store.set({ topbarStats: next });
  });
}

function renderStats() {
  const slots = $("#statSlots");
  if (!slots) return;
  const stats = store.get("stats") || {};
  const keys = (store.get("topbarStats") || []).filter((k) => STAT_DEFS.some((d) => d.key === k));
  slots.innerHTML = "";
  if (!keys.length) {
    const hint = document.createElement("span");
    hint.className = "stat-empty";
    hint.textContent = "数据";
    slots.appendChild(hint);
    return;
  }
  for (const key of keys) {
    const def = STAT_DEFS.find((d) => d.key === key);
    const node = document.createElement("span");
    node.className = "stat";
    const value = document.createElement("b");
    value.textContent = stats[def.field] === undefined ? "—" : String(stats[def.field]);
    const label = document.createElement("span");
    label.textContent = def.label;
    node.appendChild(value);
    node.appendChild(label);
    slots.appendChild(node);
  }
  const menu = $("#statMenu");
  if (menu) {
    for (const box of menu.querySelectorAll("input[data-stat]")) {
      box.checked = keys.includes(box.dataset.stat);
    }
  }
}

function bindChrome() {
  for (const btn of document.querySelectorAll("[data-bar-toggle]")) {
    btn.addEventListener("click", () => {
      store.set({ topbarCollapsed: !store.get("topbarCollapsed") });
    });
  }

  const searchmini = $(".searchmini");
  if (searchmini) {
    searchmini.title = "搜索卡牌 / 卡组（Ctrl+K）";
    searchmini.addEventListener("click", focusCardSearch);
  }

  $("#btnScheme").addEventListener("click", (ev) => {
    ev.stopPropagation();
    toggleMenu("schemeMenu", "btnScheme");
  });
  $("#schemeMenu").addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-scheme-opt]");
    if (!btn) return;
    const info = SCHEME_LIST.find((s) => s.id === btn.dataset.schemeOpt);
    store.set({ scheme: btn.dataset.schemeOpt });
    closeMenus();
    toast("外观方案：" + (info ? info.name + " · " + info.tagline : btn.dataset.schemeOpt));
  });

  $("#statsBtn").addEventListener("click", (ev) => {
    ev.stopPropagation();
    toggleMenu("statMenu", "statsBtn");
  });

  document.addEventListener("click", (ev) => {
    if (!ev.target.closest(".menu") && !ev.target.closest("#btnScheme") && !ev.target.closest("#statsBtn")) {
      closeMenus();
    }
  });

  document.addEventListener("keydown", (ev) => {
    const mod = ev.ctrlKey || ev.metaKey;
    if (!mod && ev.key !== "Escape") return;
    if (mod && ev.key.toLowerCase() === "k") {
      ev.preventDefault();
      focusCardSearch();
    } else if (mod && ev.shiftKey && ev.key.toLowerCase() === "b") {
      ev.preventDefault();
      store.set({ topbarCollapsed: !store.get("topbarCollapsed") });
    } else if (mod && ev.key === ",") {
      ev.preventDefault();
      location.hash = "#/settings";
    } else if (ev.key === "Escape") {
      closeMenus();
    }
  });

  window.addEventListener("resize", closeMenus);
}

function updateNav(nav) {
  for (const a of document.querySelectorAll(".bar nav a[data-route]")) {
    a.classList.toggle("on", a.dataset.route === nav);
  }
  renderCrumb(nav);
}

async function loadHealth() {
  try {
    const health = await getHealth();
    store.set({ health });
    const official = health.official || {};
    if (official.ok) {
      statusBase = {
        text: "本地模式 · 127.0.0.1:" + health.port + " · 官方库 " + official.cards + " 卡 / " + official.relations + " 关系",
        tone: ""
      };
    } else {
      statusBase = { text: "官方库异常：" + (official.error || "数量与预期不符"), tone: "warn" };
    }
    if (!health.userDb || !health.userDb.exists) statusBase = { text: "用户库未就绪", tone: "bad" };
    renderStatus();
    window.dispatchEvent(new Event("kz:data"));
  } catch (err) {
    statusBase = { text: "本地服务未就绪：" + err.message, tone: "bad" };
    renderStatus();
  }
}

async function loadMeta() {
  try {
    store.set({ meta: await getMeta() });
    window.dispatchEvent(new Event("kz:data"));
  } catch (err) {
    console.warn("meta 读取失败", err);
  }
}

async function loadStats() {
  try {
    const stats = await api("/api/stats");
    store.set({ stats });
    window.dispatchEvent(new Event("kz:data"));
  } catch (err) {
    console.warn("stats 读取失败", err);
  }
}

async function loadSettings() {
  try {
    const data = await getSettings();
    const settings = (data && data.settings) || {};
    store.set({ settings });
    const patch = {};
    const localScheme = localStorage.getItem("kz.scheme");
    if (!localScheme && settings.scheme && SCHEME_IDS.includes(settings.scheme)) patch.scheme = settings.scheme;
    if (!localStorage.getItem("kz.ui")) {
      if (settings.topbarCollapsed) patch.topbarCollapsed = true;
    }
    if (Array.isArray(settings.topbarStats)) {
      patch.topbarStats = STAT_DEFS.map((d) => d.key).filter((k) => settings.topbarStats.includes(k));
    }
    if (settings.deckCovers && typeof settings.deckCovers === "object") patch.deckCovers = settings.deckCovers;
    if (Object.keys(patch).length) store.set(patch);
  } catch (err) {
    console.warn("设置读取失败", err);
  }
}

async function boot() {
  loadLocal();
  applyDom();
  buildSchemeMenu();
  buildStatMenu();
  renderStats();
  store.subscribe((_state, patch) => {
    if ("scheme" in patch || "topbarCollapsed" in patch) applyDom();
    if ("stats" in patch || "topbarStats" in patch) renderStats();
    if ("cardsSelection" in patch || "statusOverride" in patch) renderStatus();
    if ("scheme" in patch || "topbarStats" in patch || UI_KEYS.some((key) => key in patch)) persist(patch);
  });
  bindChrome();
  const router = new Router({
    view: $("#view"),
    onNavigate: (nav) => {
      updateNav(nav);
      if (store.get("cardsSelection")) store.set({ cardsSelection: 0 });
      if (store.get("statusOverride")) store.set({ statusOverride: null });
    }
  });
  router.start();
  await Promise.allSettled([loadHealth(), loadMeta(), loadStats(), loadSettings()]);
  renderCrumb(router.current ? router.current.path : "/");
  if (!router.current) updateNav("/");
}

boot();
