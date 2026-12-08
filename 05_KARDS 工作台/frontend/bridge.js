// bridge.js —— 真数据桥：让样机代码跑在工作台真实 API 上。
// 加载顺序：data.js（静态卡库）→ base.js（生成器+事件）→ bridge.js（本文件）→ scenes.js（渲染）
// 职责：
//   1. 从 /api/decks 拉真实用户卡组 → 替换 MZ.decks
//   2. 从 /api/settings 拉设置 → 同步外观方案 / 顶栏折叠 / deckCovers
//   3. 暴露 MZ.api = { save, del, highlight, cover } 给方案 scenes.js 里的操作调用
//   4. 重度页（分析/白板/DIY/编辑器）跳转到 /app.html#/route（旧 ES 模块前端）
(function () {
  "use strict";
  var API = "";

  // -- 1. 拉取并注入真实数据 --
  window.MZ.syncFromApi = async function () {
    try {
      var dr = await fetch(API + "/api/decks");
      var dd = await dr.json();
      if (dd.items) {
        // API deck 格式已与样机一致（id/name/mode/mainNation/mainName/allyNation/allyName/
        // hqName/highlighted/hasReserve/cardCount/totalWithHq/updatedAt）
        // 补充样机需要的 _cards（封面图取首卡缩略图）
        var detailPromises = dd.items.map(function (deck) {
          return fetch(API + "/api/decks/" + deck.id).then(function (r) { return r.json(); }).then(function (det) {
            deck._cards = (det.cards || []).filter(function (c) { return c.card && c.card.thumb; });
          }).catch(function () { deck._cards = []; });
        });
        await Promise.allSettled(detailPromises);
        window.MZ.decks = dd.items;
      }

      var sr = await fetch(API + "/api/settings");
      var sd = await sr.json();
      var st = sd.settings || {};
      if (st.scheme && /^[A-E]$/.test(st.scheme)) {
        localStorage.setItem("kz.scheme", st.scheme);
      }
      if (st.deckCovers) {
        window.MZ.cover = st.deckCovers;
      }
      if (st.topbarCollapsed) {
        document.documentElement.dataset.topbar = "collapsed";
      }
    } catch (e) {
      console.warn("bridge: API sync failed, using mock data", e);
    }
  };

  // -- 2. 持久化操作（方案 scenes.js 可调 MZ.api.*）--
  window.MZ.api = {
    saveDeck: function (deckId, patch) {
      return fetch(API + "/api/decks/" + deckId, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch)
      }).then(function (r) { return r.json(); });
    },
    createDeck: function (payload) {
      return fetch(API + "/api/decks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }).then(function (r) { return r.json(); });
    },
    deleteDeck: function (deckId) {
      return fetch(API + "/api/decks/" + deckId, { method: "DELETE" });
    },
    cloneDeck: function (deckId) {
      return fetch(API + "/api/decks/" + deckId + "/clone", { method: "POST" }).then(function (r) { return r.json(); });
    },
    highlight: function (deckId, on) {
      return fetch(API + "/api/decks/" + deckId, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ highlighted: on })
      });
    },
    cover: function (deckId, cardId, cardName) {
      return fetch(API + "/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: { deckCovers: (function () { var c = JSON.parse(localStorage.getItem("kz.coverData") || "{}"); c[deckId] = { id: cardId, name: cardName }; localStorage.setItem("kz.coverData", JSON.stringify(c)); return c; })() } })
      });
    },
    saveSettings: function (patch) {
      return fetch(API + "/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: patch })
      });
    },
    reloadDecks: function () {
      return fetch(API + "/api/decks").then(function (r) { return r.json(); }).then(function (d) {
        window.MZ.decks = d.items || [];
      });
    },
    exportCode: function (deckId) {
      return fetch(API + "/api/decks/" + deckId + "/export?format=code").then(function (r) { return r.json(); });
    },
    exportImage: function (deckId, deckName) {
      var a = document.createElement("a");
      a.href = "/api/decks/" + deckId + "/export?format=image";
      a.download = (deckName || "deck") + ".png";
      document.body.appendChild(a);
      a.click();
      a.remove();
    },
    // 导航到重度页
    gotoHeavy: function (route) {
      window.location.href = "/app.html#/" + route;
    }
  };

  // -- 3. 同步启动 --
  // bridge.js 是同步脚本（在 base.js 之后、scenes.js 之前）。
  // syncFromApi 是异步的——首次渲染仍用 data.js 的 mock decks。
  // syncFromApi 完成后重调 boot 以刷新为真实数据。
  // 但 MZ.boot 是通过 DOMContentLoaded 触发的，fetch 在那之前无法完成。
  // 所以改为：DOMContentLoaded 后先 sync 再重新渲染当前场景。
  document.addEventListener("DOMContentLoaded", function () {
    window.MZ.syncFromApi().then(function () {
      // 数据到了，重新渲染当前场景
      var params = new URLSearchParams(location.search);
      var hp = new URLSearchParams(location.hash.slice(1));
      var scene = params.get("p") || hp.get("p") || "home";
      if (window.SCENES && window.SCENES[scene]) {
        document.body.innerHTML = window.SCENES[scene]() || "";
      }
    });
  });

  // -- 4. 重度页跳转：拦截导航链接 --
  document.addEventListener("click", function (ev) {
    var link = ev.target.closest("a[href]");
    if (!link) return;
    var href = link.getAttribute("href") || "";
    if (/p=(analysis|boards|diy)/.test(href)) {
      ev.preventDefault();
      window.location.href = "/app.html#/" + href.match(/p=(analysis|boards|diy)/)[1];
    }
  }, true);
})();
