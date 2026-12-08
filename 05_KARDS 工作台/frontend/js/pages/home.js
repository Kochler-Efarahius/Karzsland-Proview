// home.js —— 首页：横幅 + 今日一卡 + 我的卡组 + 功能入口（全部真实数据，无外链）
import { api } from "../api.js";
import { store } from "../store.js";
import { nationIcon } from "./decks.js";

export default async function render({ view }) {
  view.innerHTML = "";
  const page = document.createElement("section");
  page.className = "kz-home";
  page.innerHTML = `
    <header class="kz-home-hero">
      <div class="kz-home-copy">
        <div class="kz-home-eyebrow">本地离线 · 无账号 · 无外网请求</div>
        <h1>把 1741 张卡，放进你自己的桌面。</h1>
        <p class="kz-home-sub">官方卡库、卡组编辑、测评白板、概率分析与 DIY 制卡，全部在本机运行；数据只留在你自己的硬盘上。</p>
        <div class="kz-home-cta">
          <a class="kz-btn kz-pri" href="#/cards">进入卡牌库</a>
          <a class="kz-btn" href="#/decks">打开卡组库</a>
        </div>
        <div class="kz-home-meta" id="homeMeta">— 张官方卡 · — 条关系 · 15 个总部</div>
      </div>
      <figure class="kz-home-card" id="homeDaily" title="">
        <span class="kz-home-card-tag">今日一卡</span>
        <img id="homeDailyImg" alt=""> 
        <figcaption>
          <b id="homeDailyName">读取中…</b>
          <span id="homeDailyMeta"></span>
          <a id="homeDailyLink" href="#/cards">看详情</a>
        </figcaption>
      </figure>
    </header>
    <section class="kz-home-block">
      <div class="kz-home-head"><h2>我的卡组</h2><span class="kz-home-hint">在卡组库点击卡组可展开操作</span><a class="kz-link" href="#/decks">打开卡组库</a></div>
      <div class="kz-home-decks" id="homeDecks"></div>
    </section>
    <section class="kz-home-block">
      <div class="kz-home-head"><h2>继续上次</h2></div>
      <div class="kz-home-feats">
        <a class="kz-home-feat" href="#/cards"><b>卡牌库</b><span>1,646 张官方卡，按费用、套装、国家、稀有度与关系筛选。</span></a>
        <a class="kz-home-feat" href="#/analysis"><b>数据分析</b><span>起手、达标回合、风险率与瓶颈，F1–F36 全在本机计算。</span></a>
        <a class="kz-home-feat" href="#/diy"><b>DIY 制卡</b><span>四类卡模板、13 个字族，出图与原版版式一致。</span></a>
        <a class="kz-home-feat" href="#/settings"><b>设置与备份</b><span>外观方案、导入导出与本地备份，都集中在这里。</span></a>
      </div>
    </section>
    <footer class="kz-home-foot">
      <span id="homeFootStats">本地离线</span><span class="kz-dot-sep">·</span><span>无需账号</span><span class="kz-dot-sep">·</span>
      <span>user.db 自带每日备份</span><span class="kz-dot-sep">·</span><span>五套外观方案</span>
      <a class="kz-link" href="#/diy">去看看 DIY 制卡 →</a>
    </footer>`;
  view.appendChild(page);

  const refreshMeta = () => {
    const stats = store.get("stats");
    if (!stats) return;
    page.querySelector("#homeMeta").textContent =
      stats.cards + " 张官方卡 · " + stats.relations + " 条关系 · 15 个总部";
    page.querySelector("#homeFootStats").textContent =
      stats.cards + " 张官方卡 · " + stats.relations + " 条关系";
  };
  refreshMeta();

  // 今日一卡：真实随机卡
  (async () => {
    try {
      const data = await api("/api/cards/random?count=8");
      const item = (data.items || [])[0];
      if (!item || !page.isConnected) return;
      page.querySelector("#homeDailyImg").src = item.thumb;
      page.querySelector("#homeDailyImg").alt = item.name;
      page.querySelector("#homeDailyName").textContent = item.name;
      page.querySelector("#homeDailyMeta").textContent =
        (item.nationName || "") + " · " + (item.typeName || "") + " · " + (item.cost == null ? "—" : item.cost) + " 费";
      page.querySelector("#homeDailyLink").href = "#/cards";
      page.querySelector("#homeDaily").title = item.name + "，点击看详情";
      page.querySelector("#homeDaily").addEventListener("click", () => { location.hash = "#/cards"; });
    } catch (e) { /* 随机卡失败就留空，横幅其余部分不受影响 */ }
  })();

  // 我的卡组：最近更新的前 6 套，卡牌比例缩略（真实卡组没有封面卡，用主国徽标 + 名称）
  (async () => {
    const box = page.querySelector("#homeDecks");
    try {
      const data = await api("/api/decks");
      const items = (data.items || []).slice(0, 6);
      if (!items.length) {
        box.innerHTML = '<a class="kz-home-deck kz-home-deck-new" href="#/decks"><span>＋</span><b>新建第一套卡组</b></a>';
        return;
      }
      for (const deck of items) {
        const a = document.createElement("a");
        a.className = "kz-home-deck" + (deck.highlighted ? " kz-home-deck-hi" : "");
        a.href = "#/decks/" + encodeURIComponent(deck.id) + "/edit";
        const icon = document.createElement("img");
        icon.src = nationIcon(deck.mainNation, "k");
        icon.alt = "";
        icon.onerror = () => icon.remove();
        a.appendChild(icon);
        a.appendChild(Object.assign(document.createElement("b"), { textContent: deck.name }));
        a.appendChild(Object.assign(document.createElement("span"), {
          textContent: (deck.totalWithHq != null ? deck.totalWithHq : (deck.cardCount || 0) + 1) + " / 40 · " + String(deck.updatedAt || "").slice(5, 10)
        }));
        box.appendChild(a);
      }
    } catch (e) {
      box.innerHTML = '<span class="kz-home-hint">卡组读取失败，进卡组库看看。</span>';
    }
  })();

  const onData = () => refreshMeta();
  window.addEventListener("kz:data", onData);
  return () => window.removeEventListener("kz:data", onData);
}
