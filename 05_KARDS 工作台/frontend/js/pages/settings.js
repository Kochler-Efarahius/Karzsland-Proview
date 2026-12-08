// settings.js —— 设置：外观方案 / 顶栏 / 导入与导出 / 导出与删除 / DIY 上限 / 数据与备份 / 说明 / 关于
import { api } from "../api.js";
import { store } from "../store.js";
import { toast } from "../ui/toast.js";
import { el } from "../ui/empty.js";
import { openModal, confirmDialog } from "../ui/modal.js";
import { SCHEME_LIST } from "../schemes.js";

const STAT_DEFS = [
  { key: "cards", label: "总卡牌数" },
  { key: "diy", label: "DIY 卡牌数" },
  { key: "decks", label: "卡组数" },
  { key: "boards", label: "白板数" }
];
const DEFAULT_SETTINGS = {
  scheme: "A", topbarCollapsed: false, topbarStats: ["cards", "diy"],
  confirmDeleteDeck: true, confirmDeleteBoard: true, exportDefault: "code",
  diyMainCap: 28, diyAllyCap: 12, diyAllyGoldAllowed: false
};

let page = null;
let refs = {};
const state = { settings: Object.assign({}, DEFAULT_SETTINGS), info: null, health: null, backups: [], trashCount: 0, saving: false };

async function savePatch(patch) {
  state.settings = Object.assign({}, state.settings, patch);
  store.set({ settings: state.settings });
  // 与外壳共享的键即时生效
  if ("scheme" in patch) store.set({ scheme: patch.scheme });
  if ("topbarStats" in patch) store.set({ topbarStats: patch.topbarStats });
  if ("topbarCollapsed" in patch) store.set({ topbarCollapsed: patch.topbarCollapsed });
  if ("preciseInput" in patch) {
    document.documentElement.dataset.precise = patch.preciseInput ? "on" : "off";
    try { localStorage.setItem("kz.precise", patch.preciseInput ? "on" : "off"); } catch (e) { /* ignore */ }
  }
  try {
    await api("/api/settings", { method: "PUT", body: { settings: patch } });
    if (refs.status) refs.status.textContent = "已保存 · " + new Date().toLocaleTimeString();
  } catch (err) {
    toast("设置保存失败：" + err.message, "bad");
  }
}

function renderScheme() {
  if (!refs.schemes) return;
  refs.schemes.innerHTML = "";
  for (const s of SCHEME_LIST) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "set-scheme" + (state.settings.scheme === s.id ? " on" : "");
    b.dataset.schemeId = s.id;
    b.title = s.tagline;
    const sw = document.createElement("span");
    sw.className = "set-swatch";
    sw.style.background = "linear-gradient(135deg," + s.base + " 50%," + s.accent + " 50%)";
    b.appendChild(sw);
    b.appendChild(el("span", "set-scheme-name", s.name));
    b.appendChild(el("span", "set-scheme-tag", s.id + " · " + s.tagline));
    refs.schemes.appendChild(b);
  }
  if (refs.schemeName) {
    const cur = SCHEME_LIST.find((s) => s.id === state.settings.scheme) || {};
    refs.schemeName.textContent = (cur.name || state.settings.scheme) + " · " + (cur.tagline || "");
  }
}

function renderStats() {
  if (!refs.stats) return;
  refs.stats.innerHTML = "";
  const chosen = new Set(state.settings.topbarStats || []);
  for (const item of STAT_DEFS) {
    const label = el("label", "set-check");
    const cb = document.createElement("input");
    cb.type = "checkbox"; cb.checked = chosen.has(item.key); cb.dataset.stat = item.key;
    label.appendChild(cb); label.appendChild(el("span", "", item.label));
    refs.stats.appendChild(label);
  }
}

function renderMain() {
  renderScheme();
  renderStats();
  if (refs.collapsed) refs.collapsed.checked = !!state.settings.topbarCollapsed;
  if (refs.precise) refs.precise.checked = (document.documentElement.dataset.precise || "on") !== "off";
  if (refs.confirm) refs.confirm.checked = state.settings.confirmDeleteDeck !== false;
  if (refs.confirmBoard) refs.confirmBoard.checked = state.settings.confirmDeleteBoard !== false;
  if (refs.export) refs.export.value = state.settings.exportDefault || "code";
  if (refs.mainCap) refs.mainCap.value = state.settings.diyMainCap;
  if (refs.allyCap) refs.allyCap.value = state.settings.diyAllyCap;
  if (refs.allyGold) refs.allyGold.checked = !!state.settings.diyAllyGoldAllowed;
  if (refs.status) refs.status.textContent = "设置修改即时保存";
}

function renderBackups() {
  if (!refs.backups) return;
  refs.backups.innerHTML = "";
  if (!state.backups.length) {
    refs.backups.appendChild(el("div", "set-empty", "暂无手动备份"));
    return;
  }
  for (const b of state.backups.slice(0, 6)) {
    const row = el("div", "set-backup-row");
    row.appendChild(el("span", "", b.name));
    row.appendChild(el("i", "", (b.kind === "daily" ? "每日" : "手动") + " · " + (b.modified || "").replace("T", " ").slice(0, 16) + " · " + (b.size / 1024).toFixed(0) + "KB · " + (b.images ? "含图片" : "仅数据库")));
    const btn = el("button", "btn", "恢复");
    btn.type = "button";
    btn.addEventListener("click", () => restoreBackup(b.name, !!b.images));
    row.appendChild(btn);
    refs.backups.appendChild(row);
  }
}

function renderDataInfo() {
  if (!refs.info) return;
  const info = state.info || {};
  const backup = info.backups || {};
  refs.info.innerHTML =
    "<div><span>数据文件</span><b>" + (info.userDb ? (info.userDb.size / 1024 / 1024).toFixed(2) + " MB" : "—") + "</b></div>" +
    "<div><span>备份</span><b>" + (backup.count || 0) + " 份" + (backup.last ? " · " + backup.last : "") + "</b></div>" +
    "<div><span>回收站</span><b id=setTrashCount>" + state.trashCount + " 项</b></div>";
}

async function refreshData() {
  try {
    const info = await api("/api/data/info");
    state.info = info;
  } catch (e) { state.info = null; }
  try {
    const backups = await api("/api/backups");
    state.backups = backups.items || [];
  } catch (e) { state.backups = []; }
  try {
    const trash = await api("/api/trash");
    state.trashCount = (trash.items || []).length;
  } catch (e) { state.trashCount = 0; }
  renderBackups(); renderDataInfo();
}

async function createBackup() {
  try {
    await api("/api/backups", { method: "POST" });
    toast("已创建手动备份");
    await refreshData();
  } catch (err) { toast("备份失败：" + err.message, "bad"); }
}

async function restoreBackup(name, hasImages) {
  const extra = hasImages ? "" : "\n注意：该备份不含图片 zip，恢复后 user-images 不会回滚。";
  const ok = await confirmDialog({
    title: "恢复备份",
    message: "恢复会用备份数据库覆盖当前 user.db（当前数据会先自动备份）。确定恢复 " + name + "？" + extra,
    okText: "恢复", cancelText: "取消", danger: true
  });
  if (!ok) return;
  try {
    const data = await api("/api/backups/restore", { method: "POST", body: { name } });
    if (data.imageError) {
      toast("数据库已恢复，但图片恢复失败：" + data.imageError, "bad", 6000);
    } else if (data.imagesIncluded === false) {
      toast("已恢复数据库；该备份不含图片，图片未回滚", "bad", 6000);
    } else {
      toast("已恢复备份（图片 " + (data.imagesRestored || 0) + " 个），页面即将刷新");
    }
    setTimeout(() => location.reload(), 1200);
  } catch (err) { toast("恢复失败：" + err.message, "bad"); }
}

async function openTrash() {
  let items = [];
  try { items = (await api("/api/trash")).items || []; } catch (e) { toast("读取回收站失败：" + e.message, "bad"); return; }
  const body = el("div", "set-trash-list");
  if (!items.length) body.appendChild(el("div", "set-empty", "回收站为空"));
  for (const item of items) {
    const row = el("div", "set-trash-row");
    row.appendChild(el("b", "", item.name || item.id));
    row.appendChild(el("span", "tiny", (item.type === "deck" ? "卡组" : item.type === "board" ? "白板" : "DIY") + " · " + (item.deletedAt || "").replace("T", " ")));
    const restore = el("button", "btn", "恢复");
    restore.type = "button";
    restore.addEventListener("click", async () => {
      try { await api("/api/trash/restore", { method: "POST", body: { type: item.type, id: item.id } }); row.remove(); toast("已恢复"); await refreshData(); }
      catch (err) { toast("恢复失败：" + err.message, "bad"); }
    });
    const purge = el("button", "btn danger", "彻底删除");
    purge.type = "button";
    purge.addEventListener("click", async () => {
      const ok = await confirmDialog({ title: "彻底删除", message: "删除后不可恢复，继续？", okText: "删除", cancelText: "取消", danger: true });
      if (!ok) return;
      try { await api("/api/trash/purge", { method: "POST", body: { type: item.type, id: item.id } }); row.remove(); toast("已彻底删除"); await refreshData(); }
      catch (err) { toast("删除失败：" + err.message, "bad"); }
    });
    row.appendChild(restore); row.appendChild(purge); body.appendChild(row);
  }
  openModal({ title: "回收站", body, footer: [{ label: "关闭", onClick: (close) => close() }] });
}

// ---------- 导入与导出（第三轮起集中在这里；快捷栏已退役） ----------
// 直接锚点下载：必须在点击手势内同步触发（fetch→blob 的程序化下载会被
// 浏览器「自动下载多个文件」拦截）；文件名取服务端 Content-Disposition。
function downloadPack(path) {
  const a = document.createElement("a");
  a.href = path;
  a.download = "kards-pack.zip";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function showPackReport(data) {
  const body = el("div", "trash-list");
  const groups = [
    ["已导入（" + ((data.decks || []).length) + "）", data.decks || [], (d) => [d.name, d.cards + " 张"]],
    ["跳过（" + ((data.skipped || []).length) + "）", data.skipped || [], (s) => [s.name || "（未命名）", s.reason || ""]],
    ["失败（" + ((data.errors || []).length) + "）", data.errors || [], (e) => [e.name || "（未命名）", e.error || ""]]
  ];
  for (const [heading, rows, fmt] of groups) {
    if (!rows.length) continue;
    body.appendChild(el("div", "menu-title", heading));
    for (const row of rows) {
      const [left, right] = fmt(row);
      const line = el("div", "trash-row");
      line.appendChild(el("span", "", left));
      line.appendChild(el("span", "tiny", right));
      body.appendChild(line);
    }
  }
  openModal({
    title: "卡组库导入报告",
    body,
    footer: [{ label: "关闭", onClick: (close) => close() }]
  });
}

function importPack(kind, file) {
  if (!file) return;
  if (!/\.zip$/i.test(file.name)) { toast("请选择 .zip 压缩包", "warn"); return; }
  const reader = new FileReader();
  reader.onload = async () => {
    const data = String(reader.result || "").split(",")[1] || "";
    try {
      if (kind === "decks") {
        const result = await api("/api/import/decks", { method: "POST", body: { data } });
        const skipped = result.skipped || [];
        const errors = result.errors || [];
        toast(
          "已导入 " + result.imported + " 套卡组"
          + (skipped.length ? "，跳过 " + skipped.length + " 条" : "")
          + (errors.length ? "，失败 " + errors.length + " 条" : ""),
          result.imported ? "ok" : "warn"
        );
        if (skipped.length || errors.length) showPackReport(result);
        window.dispatchEvent(new Event("kz:data"));
      } else {
        const result = await api("/api/import/diy", { method: "POST", body: { data } });
        toast("已导入 " + result.imported + " 张，跳过 " + (result.skipped || []).length + " 条" + (result.templatesImported ? "，预设 " + result.templatesImported : ""));
        window.dispatchEvent(new Event("kz:data"));
      }
    } catch (err) { toast("导入失败：" + err.message, "bad"); }
  };
  reader.readAsDataURL(file);
}

function bindPackButtons() {
  const decksFile = page.querySelector("#setDecksPackFile");
  const diyFile = page.querySelector("#setDiyPackFile");
  page.querySelector("#setDecksImport").addEventListener("click", () => decksFile.click());
  page.querySelector("#setDecksExport").addEventListener("click", () => downloadPack("/api/export/decks"));
  page.querySelector("#setDiyImport").addEventListener("click", () => diyFile.click());
  page.querySelector("#setDiyExport").addEventListener("click", () => downloadPack("/api/export/diy"));
  decksFile.addEventListener("change", () => {
    const file = decksFile.files && decksFile.files[0];
    decksFile.value = "";
    importPack("decks", file);
  });
  diyFile.addEventListener("change", () => {
    const file = diyFile.files && diyFile.files[0];
    diyFile.value = "";
    importPack("diy", file);
  });
}

function bind() {
  refs.schemes.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-scheme-id]");
    if (!b) return;
    savePatch({ scheme: b.dataset.schemeId });
    renderScheme();
  });
  refs.stats.addEventListener("change", () => {
    const chosen = [...refs.stats.querySelectorAll("input[data-stat]:checked")].map((x) => x.dataset.stat);
    savePatch({ topbarStats: chosen });
  });
  refs.collapsed.addEventListener("change", () => savePatch({ topbarCollapsed: refs.collapsed.checked }));
  refs.precise.addEventListener("change", () => savePatch({ preciseInput: refs.precise.checked }));
  refs.confirm.addEventListener("change", () => savePatch({ confirmDeleteDeck: refs.confirm.checked }));
  refs.confirmBoard.addEventListener("change", () => savePatch({ confirmDeleteBoard: refs.confirmBoard.checked }));
  refs.export.addEventListener("change", () => savePatch({ exportDefault: refs.export.value }));
  refs.mainCap.addEventListener("change", () => savePatch({ diyMainCap: Math.max(0, Math.min(40, Number(refs.mainCap.value) || 0)) }));
  refs.allyCap.addEventListener("change", () => savePatch({ diyAllyCap: Math.max(0, Math.min(40, Number(refs.allyCap.value) || 0)) }));
  refs.allyGold.addEventListener("change", () => savePatch({ diyAllyGoldAllowed: refs.allyGold.checked }));
  refs.backupBtn.addEventListener("click", createBackup);
  refs.trashBtn.addEventListener("click", openTrash);
  bindPackButtons();
}

function renderShell() {
  page = el("section", "kz-settings");
  page.innerHTML = [
    '<header class="kz-set-head"><div><span class="kz-set-eyebrow">本地工作台</span><h1>设置</h1><p>外观、导入导出、默认行为与本地数据维护；修改即时保存。</p></div><span class="set-status" id="setStatus">设置修改即时保存</span></header>',
    '<div class="kz-set-grid">',
      '<section class="kz-set kz-set-scheme"><h2>外观方案<span>五套完整设计 · 即时切换</span></h2><div class="set-schemes" id="setSchemes"></div><div class="set-current">当前方案：<b id="setSchemeName"></b></div></section>',
      '<section class="kz-set"><h2>顶栏</h2><div class="set-stat-grid" id="setStats"></div><label class="set-check"><input type="checkbox" id="setCollapsed"> 顶栏默认收起</label><label class="set-check" data-precise-toggle><input type="checkbox" id="setPrecise"> 精确数值输入<span class="tiny">滑杆旁显示数值框和 0.1 加减小按钮</span></label></section>',
      '<section class="kz-set wide kz-io" data-io><h2>导入与导出<span>卡组、DIY 的导入导出都集中在这里</span></h2><div class="kz-io-grid">' +
        '<div class="kz-io-card"><header><b>卡组</b><span>zip 包 · 官方卡组整包迁移</span></header><p>导出全部官方卡组为 zip；导入按代码解析，同名自动改名。</p><div class="kz-io-btns"><button class="btn" id="setDecksImport" type="button">导入卡组 zip</button><button class="btn" id="setDecksExport" type="button">导出卡组 zip</button></div><input type="file" id="setDecksPackFile" accept=".zip" hidden></div>' +
        '<div class="kz-io-card"><header><b>DIY 卡牌</b><span>zip 包 · 卡面与模板</span></header><p>DIY 压缩包可以整包导入另一台电脑的 DIY 库，编号重复的卡会跳过。</p><div class="kz-io-btns"><button class="btn" id="setDiyImport" type="button">导入 DIY zip</button><button class="btn" id="setDiyExport" type="button">导出 DIY zip</button></div><input type="file" id="setDiyPackFile" accept=".zip" hidden></div>' +
      '</div></section>',
      '<section class="kz-set"><h2>导出与删除</h2><label class="set-field">卡组导出默认<select id="setExport"><option value="code">仅代码</option><option value="image">仅图片</option><option value="both">代码 + 图片</option></select></label><label class="set-check"><input type="checkbox" id="setConfirm"> 删除卡组前二次确认</label><label class="set-check"><input type="checkbox" id="setConfirmBoard"> 删除白板前二次确认</label></section>',
      '<section class="kz-set"><h2>DIY 上限<span>新建 DIY 卡组默认</span></h2><div class="set-grid2"><label class="set-field">主国上限<input type="number" id="setMainCap" min="0" max="40"></label><label class="set-field">盟国上限<input type="number" id="setAllyCap" min="0" max="40"></label></div><label class="set-check"><input type="checkbox" id="setAllyGold"> 盟国允许金卡</label></section>',
      '<section class="kz-set wide set-data-card"><h2>数据与备份<span>本地 user.db</span></h2><div class="set-info" id="setInfo"></div><div class="set-actions"><button class="btn primary" id="setBackup" type="button">立即备份</button><button class="btn" id="setTrash" type="button">打开回收站</button></div><div class="set-backups" id="setBackups"></div></section>',
      '<section class="kz-set wide set-doc-card"><h2>数据分析说明<span>口径与公式来源 · 配合分析页「怎么调参数」使用</span></h2><div class="set-doc">' +
        '<p><b>数据分析的数是怎么算的</b></p>' +
        '<p>全部指标来自 <span class="set-file">03_系统/计算公式/变量说明.md</span> 与 <span class="set-file">公式速查.md</span>（你的公式原文），引擎按它逐条实现。这里只讲口径，不重复推导：</p>' +
        '<p>1、达标概率 S_t：从起手（先手 4 张 / 后手 5 张）开始，按调度策略留牌，之后每回合按 k 张摸牌，累计「手里已有每类目标 ≥ c_i」的概率。摸完整个卡组必然达标，所以曲线最后到 100%。</p>' +
        '<p>2、E[D] 期望回合：对 f_t（恰好在第 t 回合达标）加权平均，外加没达标部分的截断补偿。</p>' +
        '<p>3、t_q / CTE：分位回合与条件尾部期望，q 默认 0.9。</p>' +
        '<p>4、η、C_b：抽牌效率与过滤成本，分「净摸牌」和「物理手牌」两种口径，后者计入手牌里目标牌的沉没数量 E[d]。</p>' +
        '<p>5、β_i 瓶颈：把某类目标的 c_i 加 1 后期望回合变慢多少，占总变慢的比例。</p>' +
        '<p>6、多路线 F36：每条路线各自定 c，任一条凑齐即算达标，容斥并集。</p>' +
        '<p class="set-doc-rule">两条会自动改你输入的规则：目标总张数 Y 超过 M 时，M 按 Y 抬升；窗口 t1 &gt; t2 时自动交换。c_i 超过 y_i 时按公式截到 y_i 并提示。</p>' +
      '</div></section>',
      '<section class="kz-set"><h2>关于</h2><div class="set-about"><div><span>版本</span><b>v0.6.0 / P9</b></div><div><span>卡库</span><b>1646 张官方卡</b></div><div><span>网络</span><b>0 外网请求</b></div><div><span>数据</span><b>data/user.db</b></div></div><p class="set-note">备份与恢复会先保护当前数据；恢复前请确认。DIY 上限写入设置，供新建 DIY 卡组使用。</p></section>',
    '</div>'
  ].join("");
  return page;
}

export default async function render({ view }) {
  view.innerHTML = "";
  const shell = renderShell();
  view.appendChild(shell);
  refs = {
    schemes: shell.querySelector("#setSchemes"), stats: shell.querySelector("#setStats"),
    collapsed: shell.querySelector("#setCollapsed"), precise: shell.querySelector("#setPrecise"),
    confirm: shell.querySelector("#setConfirm"), confirmBoard: shell.querySelector("#setConfirmBoard"), export: shell.querySelector("#setExport"),
    mainCap: shell.querySelector("#setMainCap"), allyCap: shell.querySelector("#setAllyCap"), allyGold: shell.querySelector("#setAllyGold"),
    schemeName: shell.querySelector("#setSchemeName"), status: shell.querySelector("#setStatus"),
    info: shell.querySelector("#setInfo"), backups: shell.querySelector("#setBackups"),
    backupBtn: shell.querySelector("#setBackup"), trashBtn: shell.querySelector("#setTrash")
  };
  try {
    const data = await api("/api/settings");
    state.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
  } catch (e) {
    state.settings = Object.assign({}, DEFAULT_SETTINGS, (store.get("settings") || {}));
  }
  if (!SCHEME_LIST.some((s) => s.id === state.settings.scheme)) state.settings.scheme = (store.get("scheme")) || "A";
  try { state.health = await api("/api/health"); } catch (e) { state.health = null; }
  renderMain();
  bind();
  await refreshData();
  return () => {};
}
