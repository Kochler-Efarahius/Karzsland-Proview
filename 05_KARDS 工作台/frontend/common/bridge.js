// bridge.js —— 真数据桥：让样机代码跑在工作台真实 API 上。
// 加载顺序：data.js（静态卡库）→ base.js（生成器 + 事件）→ bridge.js（本文件）→ 当前方案的 scenes.js（渲染）
// 职责：
//   1. 卡组：从 /api/decks 拉真实卡组，整理成页面代码认的结构后放进 MZ.decks
//   2. 设置：从 /api/settings 读卡组封面；本机没有方案记录时沿用服务端保存的方案
//   3. 给 base.js 里的操作提供接口：MZ.api = { createDeck, setCover, saveSettings }
//   4. 设置页切换外观方案
//   5. 样机示例页都转到真实页面——点链接和直接打开地址都转，不停在示例页：分析 / 白板 / DIY 转到旧前端 /app.html#/…（功能完整），
//      样机示例的卡组编辑器转到卡组库
//   6. 旧的 hash 路由地址（/#/cards、#/decks/new、#/decks/{id}/edit、#/settings …）不落到首页：轻页面改写成 ?p= 形式，其余转到旧前端
// 启动：本文件加载后先告诉 base.js「先别启动」（MZ.deferBoot），等接口数据到齐再 MZ.boot()，整页只渲染一次。
//       没有 bridge.js 时（样机、或本文件没加载成功）base.js 照常在 DOMContentLoaded 启动。
// 还没接接口的（仍是样机的演示行为：点了没效果，或只改当前页面 / 本机记录）——最要紧的是卡牌库：
// 不能搜索、筛选、排序，固定显示 66 张卡（点筛选只加标签，命中数是写死的），也没有 DIY 卡。
// 其余：卡组的复制代码 / 导出图片 / 克隆 / 高亮 / 删除 / 粘贴代码导入、卡牌详情和首页的「加入卡组 / 送入白板」、
// 从卡组卡进「数据分析」、设置页里除方案外的功能、界面上标的快捷键。
// 首页的「继续上次 / 最近动态 / 测评白板」等栏目显示的仍是样机的示例条目（base.js 里的 MZ.recent / MZ.activity / MZ.boards
// 以及各方案 scenes.js 里写死的几条），不是真实数据。
(function () {
  "use strict";
  var MZ = window.MZ;
  var API = "";
  var TIMEOUT = 15000; // 单个接口请求的超时（毫秒）。本地服务正常是几十毫秒，超时只为防止请求挂起把页面卡死

  // -- 0. 旧地址兼容与重度页直达 --
  // 入口页以前是 hash 路由（/#/cards、#/decks/new、#/decks/{id}/edit、#/settings 和三个重度页），书签和历史记录里还是这些地址。
  // 入口页现在按 ?p= 取场景，不能让旧地址落到首页：轻页面把地址改写成 ?p= 形式再启动（这时还没启动，不用多加载一次），
  // 卡组编辑器和三个重度页在新前端里还只是样机示例页，直接打开时转到旧前端的真实页面。
  // 旧前端的路由对地址做精确匹配，不能把其余参数拼进去
  var q0 = new URLSearchParams(location.search), h0 = new URLSearchParams(location.hash.slice(1));
  var scene0 = q0.get("p") || h0.get("p") || "", openNew = q0.get("new") || h0.get("new") || "";
  var legacy = (location.hash || "").match(/^#\/(cards|decks|settings|analysis|boards|diy)(\/[^?]*)?$/);
  if (legacy) {
    scene0 = legacy[1];
    var rest = legacy[2] || "";
    if (legacy[1] === "decks" && /^\/[^/]+\/edit$/.test(rest)) { location.replace("/app.html#/decks" + rest); return; }
    if (legacy[1] === "decks" && rest === "/new") openNew = "1"; // 旧深链：进卡组库并打开「新建卡组」浮层
  }
  if (/^(analysis|boards|diy)$/.test(scene0)) { location.replace("/app.html#/" + scene0); return; }
  // 样机示例的卡组编辑器没有对应的真实页面（真实编辑器要先有一套卡组）：直接打开这个地址时转到卡组库
  if (scene0 === "deck-edit") { location.replace("/?p=decks"); return; }
  if (legacy) { try { history.replaceState(null, "", "/?p=" + scene0 + (openNew ? "&new=1" : "")); } catch (err) { /* 地址改不了就按默认场景启动 */ } }

  MZ.deferBoot = true; // 等 syncFromApi 之后再启动
  MZ.decks = []; // 样机 data.js 自带 7 套示例卡组，真实数据到达前先清空，不拿示例卡组冒充真实数据

  var covers = {}; // 卡组 id → { id: 卡牌 id, name: 卡名 }，与设置里的 deckCovers 同构
  var pickSeq = 0; // 方案卡片的点击序号：连点两张时只有最后一张生效

  // 接口的卡组 → 页面代码认的结构。样机卡组是 { name, main, ally, cards, cap, star, updated, status }，
  // 接口给的是 { mainNation, allyNation, cardCount, updatedAt, highlighted, hasReserve }，字段名对不上，必须在这里对齐。
  function toDeck(item, detail) {
    var lines = [];
    (detail && detail.cards || []).forEach(function (line) {
      var card = MZ.find(line.cardId); // 只收静态卡库里有的卡（DIY 卡不在里面，封面浮层暂时选不到）
      if (card) lines.push({ c: card, n: line.count });
    });
    lines.sort(function (a, b) { return a.c.cost - b.c.cost || a.c.name.localeCompare(b.c.name, "zh"); });
    var cap = detail ? (Number(detail.mainCap) || 0) + (Number(detail.allyCap) || 0) : 0;
    var updated = String(item.updatedAt || "").match(/^\d{4}-(\d{2}-\d{2})/);
    return {
      id: item.id, name: item.name, mode: item.mode || "official",
      main: item.mainNation, ally: item.allyNation,
      cards: Number(item.cardCount) || 0, cap: cap || 40,
      star: !!item.highlighted, updated: updated ? updated[1] : "",
      status: item.hasReserve ? "预备" : "现役",
      _updated: String(item.updatedAt || ""), _lines: lines
    };
  }

  // -- 1. 拉取并注入真实数据 --
  // 两块各自兜错：卡组读不到就显示为空（不拿样机示例冒充），设置读不到就按默认处理，不让整个启动失败
  var softFail = function (label) { return function (err) { console.warn("bridge: " + label + "失败", err); return err; }; };
  var loadDecks = function () {
    return fetch(API + "/api/decks").then(function (r) { return r.json(); }).then(function (dd) {
      var items = Array.isArray(dd.items) ? dd.items : [];
      return Promise.all(items.map(function (item) {
        return fetch(API + "/api/decks/" + encodeURIComponent(item.id)).then(function (r) { return r.json(); }).catch(function () { return null; });
      })).then(function (details) {
        // 与样机一致：按更新时间倒序（同一时刻的保持接口顺序，高亮的在前）
        MZ.decks = items.map(function (item, i) { return toDeck(item, details[i]); })
          .sort(function (a, b) { return b._updated.localeCompare(a._updated); });
      });
    });
  };
  var loadSettings = function () {
    return fetch(API + "/api/settings").then(function (r) { return r.json(); }).then(function (sd) {
      var st = sd.settings || {};
      covers = st.deckCovers && typeof st.deckCovers === "object" ? st.deckCovers : {};
      MZ.cover = {};
      Object.keys(covers).forEach(function (id) { if (covers[id] && covers[id].id) MZ.cover[id] = String(covers[id].id); });
      return st;
    });
  };
  MZ.syncFromApi = async function () {
    var results = await Promise.all([loadDecks().catch(softFail("卡组加载")), loadSettings().catch(softFail("设置加载"))]);
    if (results[0] instanceof Error) MZ.decks = [];
    var st = results[1] instanceof Error ? {} : results[1];

    // 方案：以本机记录为准（与重页面的旧前端同一规矩），本机没有记录时才沿用服务端保存的方案。
    // 入口页是按本机记录载入皮肤和页面结构的，运行中换不了，所以沿用时要整页重载一次。
    // 返回 false 表示「正在重载」，调用方不要再启动。
    var local = "";
    try { local = localStorage.getItem("kz.scheme") || ""; } catch (err) { /* 读不到按没有记录处理 */ }
    if (!/^[A-E]$/.test(local) && /^[A-E]$/.test(st.scheme || "")) {
      try { localStorage.setItem("kz.scheme", st.scheme); } catch (err) { return true; } // 写不进去就别重载，免得死循环
      location.reload();
      return false;
    }
    return true;
  };

  // -- 2. 持久化操作（base.js 通过 MZ.api.* 调用；样机里没有 MZ.api，对应的分支就不走接口）--
  // 接口出错时后端返回 { error: { code, message } }，统一转成带 message 的 Error 抛出；超时同样按失败处理
  function request(path, options, body) {
    options = options || {};
    var ctrl = new AbortController(); // 超时保护：请求挂起时按失败处理，不让页面一直等着
    options.signal = ctrl.signal;
    var timer = setTimeout(function () { ctrl.abort(); }, TIMEOUT);
    if (body !== undefined) { options.headers = { "Content-Type": "application/json" }; options.body = JSON.stringify(body); }
    return fetch(API + path, options).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) throw new Error((data && data.error && data.error.message) || "请求失败（" + r.status + "）");
        return data;
      });
    }, function (err) {
      throw new Error(err && err.name === "AbortError" ? "请求超时" : "网络请求失败");
    }).finally(function () { clearTimeout(timer); });
  }
  // 设置写入排队执行：连点两张方案卡片时会有两次写入，不排队的话到达顺序没有保证，服务端可能停在先点的那张。
  // keepalive 让请求在随后的整页重载里继续发完（默认情况下重载会中断还在路上的请求）
  var saving = Promise.resolve();
  function saveSettings(patch) {
    var run = function () { return request("/api/settings", { method: "PUT", keepalive: true }, { settings: patch }); };
    var next = saving.then(run, run);
    saving = next.catch(function () { /* 失败由调用方处理；这里只保证队列不断 */ });
    return next;
  }
  MZ.api = {
    createDeck: function (payload) { return request("/api/decks", { method: "POST" }, payload); },
    setCover: function (deckId, cardId, cardName) {
      // 设置是按顶层键整值覆盖的：必须先取服务端最新的 deckCovers 再合并写回，
      // 拿页面加载时的旧缓存整体写会把别的标签页（或旧前端页面）刚存的封面冲掉
      return request("/api/settings").then(function (data) {
        var latest = Object.assign({}, (data.settings || {}).deckCovers);
        latest[deckId] = { id: cardId, name: cardName };
        covers = latest;
        return request("/api/settings", { method: "PUT" }, { settings: { deckCovers: latest } });
      });
    },
    saveSettings: saveSettings
  };

  // -- 3. 同步启动 --
  var booted = function () { return !!document.body.dataset.scene; };
  document.addEventListener("DOMContentLoaded", function () {
    MZ.syncFromApi().then(function (applied) {
      if (applied) MZ.boot(); // 整页只渲染这一次：各方案自己的挂载逻辑（window.MOUNT）和筛选状态同步都在 boot 里
    }).catch(function (err) {
      console.warn("bridge: 同步出错，按空数据启动", err);
      if (!booted()) MZ.boot();
    });
    // 接口迟迟不回时不能让页面一直空着：到点先启动，数据到了会再渲染一次
    setTimeout(function () { if (!booted()) MZ.boot(); }, 3000);
  });

  // -- 4. 样机示例页的链接：点链接时转到真实页面（页面上写的是 /?p=分析 这类站内地址）--
  // 三个重度页转到旧前端；样机示例的卡组编辑器转到卡组库。C 方案首页的「加入卡组」就指向后者，
  // 不拦的话会进到样机那个显示假卡表的示例编辑器
  document.addEventListener("click", function (ev) {
    var link = ev.target.closest("a[href]");
    if (!link || link.hasAttribute("data-dn-create")) return; // 「创建并进入编辑器」的默认地址也是 deck-edit，它由 base.js 接管（真的去建卡组）
    var hit = (link.getAttribute("href") || "").match(/p=(analysis|boards|diy|deck-edit)/);
    if (hit) { ev.preventDefault(); window.location.href = hit[1] === "deck-edit" ? "/?p=decks" : "/app.html#/" + hit[1]; }
  }, true);

  // -- 5. 设置页切换外观方案 --
  // 皮肤和页面结构都随方案整页更换，运行中的页面换不了：记到本机 → 存进设置 → 整页重载。
  document.addEventListener("click", function (ev) {
    var btn = ev.target.closest ? ev.target.closest("[data-scheme-pick]") : null;
    if (!btn) return;
    var scheme = btn.getAttribute("data-scheme-pick") || "";
    if (!/^[A-E]$/.test(scheme)) return;
    ev.preventDefault();
    if (scheme === document.documentElement.dataset.scheme) return;
    var my = ++pickSeq; // 连点了两张：前一张的保存即使先回来也不重载，等最后一张存完再走
    try { localStorage.setItem("kz.scheme", scheme); } catch (err) { /* 写不进本机：重载后仍是原方案 */ }
    var done = false;
    var reload = function () { if (done || my !== pickSeq) return; done = true; location.reload(); };
    MZ.api.saveSettings({ scheme: scheme }).then(reload, reload);
    setTimeout(reload, 1500); // 存不进或卡住也不能让点击没反应
  });
})();
