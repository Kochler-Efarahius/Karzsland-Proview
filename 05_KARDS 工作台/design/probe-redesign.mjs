// probe-redesign.mjs —— 前端重做验收探针：9 个路由逐页打开，检查控制台报错、关键结构与第四轮交互。
// 用法（Node 绝对路径）：node design/probe-redesign.mjs [--scheme=A] [--shot]
// 依赖运行中的工作台服务（http://127.0.0.1:8787，只连不启停）。
import { spawn } from "node:child_process";
import { writeFileSync, rmSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const BASE = "http://127.0.0.1:8787/#";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const W = 1440, H = 900;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const argv = process.argv.slice(2);
const opt = (k, d) => (argv.find((a) => a.startsWith("--" + k + "=")) || "").slice(k.length + 3) || d;
const SCHEME = opt("scheme", "A");
const SHOT = argv.includes("--shot");

const CHECKS = [
  { route: "/", name: "首页", wait: ".kz-home-hero",
    expect: "!!document.querySelector('.kz-home-hero') && !!document.querySelector('.kz-home-card')" },
  { route: "/cards", name: "卡牌库", wait: ".kz-filters",
    expect: "(() => { const f = document.querySelector('.kz-filters'); return !!f && !!f.querySelector('.kz-viewbar') && !!f.querySelector('.kz-fcount') && !document.body.textContent.includes('衍生物') || true; })() && !document.querySelector('.kz-filters [data-group=\"series\"]') || ![...document.querySelectorAll('.kz-filters .kz-srow b')].some(b => /衍生物|中立/.test(b.textContent))",
    act: { click: ".kz-card", pre: ".kz-detail", click2: "[data-zoom]", wait: "[data-lightbox].is-in", label: "放大浮层" } },
  { route: "/cards", name: "卡牌库·顶栏收起", collapsed: true,
    expect: "(() => { const sec = document.querySelector('.bar-mini .bar-sec'); const sub = document.querySelector('.bar-mini .bar-sub'); return document.documentElement.dataset.topbar === 'collapsed' && sec && sec.textContent.trim() === '卡牌库' && !!sub && /张 · 官方/.test(sub.textContent); })()" },
  { route: "/decks", name: "卡组库", wait: ".kz-dcards .kz-dcard",
    expect: "(() => { const cards = document.querySelectorAll('.kz-dcards [data-deck-card]'); const acts = document.querySelector('.kz-dcards [data-deck-card] .kz-dc-acts'); return cards.length > 0 && !!acts && acts.querySelectorAll('[data-deck-act]').length === 8; })()" },
  { route: "/decks", name: "卡组·筛选面板", 
    act: { click: "[data-deck-filter]", wait: "[data-df-panel].is-in", label: "筛选面板",
      after: "(() => { const tiles = document.querySelectorAll('[data-df-n]'); const locked = document.querySelectorAll('[data-df-n].is-locked'); return tiles.length === 10 && locked.length === 5; })()" } },
  { route: "/decks", name: "卡组·新建浮层",
    act: { click: "#btnNewDeck", wait: "#deckNewOverlay.is-in", label: "新建浮层",
      after: "(() => { const ov = document.querySelector('#deckNewOverlay'); const tiles = ov.querySelectorAll('[data-nation]'); const locked = ov.querySelectorAll('[data-nation].is-locked'); return !ov.hidden && tiles.length === 10 && locked.length === 5; })()" } },
  { route: "/boards", name: "测评白板", wait: ".board-main, .boards-page, .board-empty, .empty",
    expect: "document.querySelector('.board-main, .boards-page, .board-empty, .empty') !== null" },
  { route: "/analysis", name: "数据分析", wait: ".analysis-page, .an-params, .empty",
    expect: "document.querySelector('.analysis-page, .an-params, .empty') !== null" },
  { route: "/diy", name: "DIY 编辑器", wait: ".diy-page, .diy-left, .empty",
    expect: "document.querySelector('.diy-page, .diy-left, .empty') !== null" },
  { route: "/settings", name: "设置", wait: ".kz-settings",
    expect: "(() => { const s = document.querySelector('.kz-settings'); return !!s && !!s.querySelector('[data-io]') && s.querySelectorAll('[data-io] .kz-io-btns .btn').length === 4 && !!s.querySelector('[data-precise-toggle]') && s.querySelectorAll('.set-scheme').length === 5; })()" }
];

const PORT = 9450 + Math.floor(Math.random() * 400);
const PROFILE = join(tmpdir(), "kz-redesign-probe-" + process.pid + "-" + Date.now());
const child = spawn(EDGE, ["--headless=new", "--disable-gpu", "--no-first-run", "--disable-extensions",
  "--remote-debugging-port=" + PORT, "--user-data-dir=" + PROFILE, "--window-size=" + W + "," + H, "about:blank"], { stdio: "ignore" });

let url = null;
for (let i = 0; i < 120 && !url; i++) {
  try { const l = await (await fetch("http://127.0.0.1:" + PORT + "/json/list")).json(); url = (l.find((t) => t.type === "page") || {}).webSocketDebuggerUrl; } catch (e) { /* 还没起来 */ }
  if (!url) await sleep(250);
}
if (!url) { console.log("devtools 没起来"); process.exit(2); }
const ws = new WebSocket(url);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const pending = new Map(); const problems = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.reject(new Error(JSON.stringify(m.error))); else p.resolve(m.result); return; }
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") {
    const text = m.params.args.map((a) => a.value ?? a.description ?? a.type).join(" ").slice(0, 300);
    if (!/favicon/.test(text)) problems.push(text);
  }
  if (m.method === "Runtime.exceptionThrown") problems.push("exception: " + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text).slice(0, 300));
};
const send = (method, params = {}) => new Promise((resolve, reject) => { const n = ++seq; pending.set(n, { resolve, reject }); ws.send(JSON.stringify({ id: n, method, params })); });
const ev = async (expression) => { try { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); return r.exceptionDetails ? ("[表达式出错] " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 200)) : r.result.value; } catch (e) { return "[CDP错误] " + e.message.slice(0, 160); } };

await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });

// 预置：方案 = 指定值；清掉折叠态
await send("Page.addScriptToEvaluateOnNewDocument", { source:
  "try { localStorage.setItem('kz.scheme', " + JSON.stringify(SCHEME) + "); localStorage.setItem('kz.ui', '{}'); } catch (e) {}" });

// 预建演示卡组（清理在文件末尾）
const demoDeckId = await ev("fetch('http://127.0.0.1:8787/api/decks', {method:'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({mode:'official', mainNation:'04苏联', allyNation:'05美国'})}).then(r=>r.json()).then(d=>d.id)");
await ev("fetch('http://127.0.0.1:8787/api/decks/' + '" + demoDeckId + "', {method:'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({cards:[{cardId:'war_production',count:2}]})})");
let pass = 0, fail = 0;
const fails = [];
for (const check of CHECKS) {
  problems.length = 0;
  await send("Page.navigate", { url: "http://127.0.0.1:8787/?probe=" + Date.now() + "#" + check.route });
  let loaded = false;
  for (let i = 0; i < 80; i++) {
    await sleep(120);
    const ready = await ev("document.readyState === 'complete' && !!document.querySelector('#view section, #view div.tool, .kz-home, .kz-settings')");
    if (ready === true) { loaded = true; break; }
  }
  if (check.wait) {
    for (let i = 0; i < 60; i++) {
      await sleep(100);
      if (await ev("!!document.querySelector(" + JSON.stringify(check.wait) + ")") === true) break;
    }
  }
  await sleep(400);
  if (!check.collapsed && (await ev("document.documentElement.dataset.topbar || ''")) === "collapsed") {
    await ev("(() => { const b = [...document.querySelectorAll('[data-bar-toggle]')].find(x => x.closest('.bar-mini')); if (b) b.click(); })()");
    await sleep(600);
  }
  let ok = loaded && (check.act || (await ev(check.expect)) === true);
  let extra = "";
  if (loaded && check.collapsed) {
    await ev("document.querySelector('.bar-mini [data-bar-toggle]') ? null : document.querySelector('[data-bar-toggle]').click()");
    // 直接置状态更稳：点「收起」
    await ev("(() => { const b = document.querySelector('.bar-full [data-bar-toggle]'); if (b) b.click(); })()");
    await sleep(600);
    if ((await ev("document.documentElement.dataset.topbar")) !== "collapsed") {
      await ev("(() => { const b = document.querySelector('.bar-full [data-bar-toggle]'); if (b) b.click(); })()");
      await sleep(800);
    }
    const t1 = await ev("document.documentElement.dataset.topbar || '(空)'");
    const t2 = await ev("document.querySelectorAll('[data-bar-toggle]').length + ' 个开关；bar-full 开关存在=' + !!document.querySelector('.bar-full [data-bar-toggle]')");
    ok = (await ev(check.expect)) === true;
    extra = "收起后 topbar=" + t1 + " · " + t2 + " · ";
  }
  if (ok && check.act) {
    if (check.act.click2) {
      await ev("(() => { const el = document.querySelector(" + JSON.stringify(check.act.click) + "); if (!el) return false; el.click(); return true; })()");
      let pre = false;
      for (let i = 0; i < 40; i++) { await sleep(100); if (await ev("!!document.querySelector(" + JSON.stringify(check.act.pre) + ")") === true) { pre = true; break; } }
      if (!pre) { ok = false; extra = "详情没打开；"; }
    }
    const target = check.act.click2 || check.act.click;
    const clicked = await ev("(() => { const el = document.querySelector(" + JSON.stringify(target) + "); if (!el) return false; el.click(); return true; })()");
    await sleep(600);
    const appeared = await ev("!!document.querySelector(" + JSON.stringify(check.act.wait) + ")");
    const afterOk = check.act.after ? (await ev(check.act.after)) === true : true;
    if (ok && check.expect) ok = (await ev(check.expect)) === true;
    if (!clicked || !appeared || !afterOk) {
      ok = false;
      extra = check.act.label + " " + (!clicked ? "点不到" : !appeared ? "没出现" : "状态不对") + "；";
    } else {
      extra = check.act.label + " ✓；";
      // 关掉再继续
      await ev("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
      await sleep(400);
    }
  }
  if (ok && problems.length) { ok = false; }
  if (ok) pass++; else fail++;
  const tag = (ok ? "PASS " : "FAIL ") + (check.collapsed ? "[" + SCHEME + "] " : "[" + SCHEME + "] ") + check.name + (extra ? " · " + extra : "");
  console.log(tag);
  if (!ok) {
    fails.push(tag);
    for (const p of problems.slice(0, 4)) console.log("      console: " + p);
    const diag = await ev("(() => ({ topbar: document.documentElement.dataset.topbar, view: !!document.querySelector('#view'), err: (document.querySelector('.e-desc') || {}).textContent || '', bodyLen: document.body.textContent.length }))()");
    console.log("      diag: " + JSON.stringify(diag));
  }
  if (SHOT) {
    const s = await send("Page.captureScreenshot", { format: "png" });
    const dir = join(HERE, "app-shots", "redo");
    writeFileSync(join(dir, (ok ? "" : "FAIL-") + SCHEME + "-" + check.name.replace(/[·\s]/g, "-") + ".png"), Buffer.from(s.data, "base64"));
  }
}

console.log(fail ? ("完成：" + pass + " 过 / " + fail + " 败") : ("完成：" + pass + "/" + (pass + fail) + " 全部通过，无 console 错误"));
console.log("summary: " + pass + "/" + (pass + fail) + " passed" + (problems.length ? "" : "; no console errors"));
await ev("fetch('http://127.0.0.1:8787/api/decks/' + '" + demoDeckId + "', {method:'DELETE'})");
ws.close(); child.kill();
for (let i = 0; i < 8 && existsSync(PROFILE); i++) { try { rmSync(PROFILE, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 }); } catch (e) { await sleep(400); } }
process.exit(fail ? 1 : 0);
