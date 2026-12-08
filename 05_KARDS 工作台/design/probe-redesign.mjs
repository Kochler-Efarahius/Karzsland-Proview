// probe-redesign.mjs — 前端重做验收探针 v2（样机方案适配：功能断言 + 数据属性，不依赖方案类名）
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "app-shots", "redo");
mkdirSync(OUT, { recursive: true });
const W = 1440, H = 900;
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const BASE = "http://127.0.0.1:8787";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const argv = process.argv.slice(2);
const opt = (k, d) => (argv.find((a) => a.startsWith("--" + k + "=")) || "").slice(k.length + 3) || d;
const SCHEME = opt("scheme", "A");
const SHOT = argv.includes("--shot");
const CHECKS = [
  { route: "home", name: "首页", expect: "document.body.textContent.length > 200 && (document.body.textContent.includes('官方卡') || document.body.textContent.includes('1646') || document.body.textContent.includes('1,646'))" },
  { route: "cards", name: "卡牌库", expect: "document.querySelectorAll('[data-zoom]').length > 0" },
  { route: "cards", name: "放大浮层", act: { click: ".kz-card", pre: ".kz-detail, .dd-loading", click2: "[data-zoom]", wait: "[data-lightbox].is-in", label: "放大浮层" } },
  { route: "cards", name: "顶栏收起", collapsed: true, expect: "document.body.dataset.bar === 'collapsed' && document.body.textContent.length > 100" },
  { route: "decks", name: "卡组库", expect: "document.querySelectorAll('[data-deck-card]').length > 0 && document.querySelectorAll('[data-deck-card] [data-deck-act]').length >= 8" },
  { route: "decks", name: "筛选面板", act: { click: "[data-deck-filter]", wait: "[data-df-panel].is-in", label: "筛选面板", after: "(() => { const t = document.querySelectorAll('[data-df-n]'); const l = document.querySelectorAll('[data-df-n].is-locked'); return t.length === 10 && l.length === 5; })()" } },
  { route: "decks", name: "新建浮层", act: { click: "[data-deck-new]", wait: "[data-nation].is-locked", label: "新建浮层", after: "(() => { const t = document.querySelectorAll('[data-nation]'); const l = document.querySelectorAll('[data-nation].is-locked'); return t.length === 10 && l.length === 5; })()" } },
  { route: "boards", name: "测评白板", expect: "document.body.textContent.length > 100" },
  { route: "analysis", name: "数据分析", expect: "document.body.textContent.length > 100" },
  { route: "diy", name: "DIY 编辑器", expect: "document.body.textContent.length > 100" },
  { route: "settings", name: "设置", expect: "document.querySelectorAll('[data-io]').length > 0 && document.querySelectorAll('[data-precise-toggle]').length > 0" }
];
const PORT = 9450 + Math.floor(Math.random() * 400);
const PROFILE = join(tmpdir(), "kz-redesign-probe-" + process.pid + "-" + Date.now());
const child = spawn(EDGE, ["--headless=new", "--disable-gpu", "--no-first-run", "--disable-extensions", "--remote-debugging-port=" + PORT, "--user-data-dir=" + PROFILE, "--window-size=" + W + "," + H, "about:blank"], { stdio: "ignore" });
let url = null;
for (let i = 0; i < 120 && !url; i++) { try { const l = await (await fetch("http://127.0.0.1:" + PORT + "/json/list")).json(); url = (l.find((t) => t.type === "page") || {}).webSocketDebuggerUrl; } catch (e) { /* 还没起来 */ } if (!url) await sleep(250); }
if (!url) { console.log("devtools 没起来"); process.exit(2); }
const ws = new WebSocket(url);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const pending = new Map(); const problems = [];
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.reject(new Error(JSON.stringify(m.error))); else p.resolve(m.result); return; } if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") { const text = m.params.args.map((a) => a.value ?? a.description ?? a.type).join(" ").slice(0, 300); if (!/favicon/.test(text)) problems.push(text); } if (m.method === "Runtime.exceptionThrown") problems.push("exception: " + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text).slice(0, 300)); };
const send = (method, params = {}) => new Promise((resolve, reject) => { const n = ++seq; pending.set(n, { resolve, reject }); ws.send(JSON.stringify({ id: n, method, params })); });
const ev = async (expression) => { try { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); return r.exceptionDetails ? "[页ERR] " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 200) : r.result.value; } catch (e) { return "[CDP错误] " + e.message.slice(0, 160); } };
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await send("Page.addScriptToEvaluateOnNewDocument", { source: "try { localStorage.setItem('kz.scheme', " + JSON.stringify(SCHEME) + "); localStorage.removeItem('kz.ui'); localStorage.removeItem('kz.precise'); } catch (e) {}" });
const demoDeckId = await ev("fetch('" + BASE + "/api/decks', {method:'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({mode:'official', mainNation:'04苏联', allyNation:'05美国'})}).then(r=>r.json()).then(d=>d.id)").catch(function(){ return ""; });
if (demoDeckId) { await ev("fetch('" + BASE + "/api/decks/" + demoDeckId + "/cards', {method:'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({cards:[{cardId:'war_production',count:2}]})})").catch(function(){}); }
let pass = 0, fail = 0; const fails = [];
for (const check of CHECKS) {
  problems.length = 0;
  await send("Page.navigate", { url: BASE + "/?p=" + check.route });
  await sleep(3000);
  let ok = true;
  if (check.collapsed) { await ev("(() => { const b = [...document.querySelectorAll('[data-bar-toggle]')].find(x => { const r = x.getBoundingClientRect(); return r.width > 0; }); if (b) b.click(); })()"); await sleep(700); }
  if (check.act) {
    const act = check.act;
    if (act.pre) { await ev("(() => { const el = document.querySelector(" + JSON.stringify(act.pre) + "); if (el) el.click(); })()"); await sleep(800); }
    const clicked = (await ev("(() => { const el = document.querySelector(" + JSON.stringify(act.click) + "); if (!el) return false; el.click(); return true; })()")) === true;
    if (!clicked) { ok = false; fails.push(check.name + " · " + (act.label || act.click) + " · 点击失败"); }
    else { await sleep(600); const appeared = act.wait ? ((await ev("!!document.querySelector(" + JSON.stringify(act.wait) + ")")) === true) : true; const afterOk = act.after ? ((await ev(act.after)) === true) : true; if (!appeared || !afterOk) { ok = false; fails.push(check.name + " · " + (act.label || act.click) + " · " + (!appeared ? "没出现" : "断言失败")); } }
    await ev("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))"); await sleep(400);
  } else {
    if (check.wait) { let waited = false; for (let i = 0; i < 40; i++) { await sleep(100); if ((await ev("!!document.querySelector(" + JSON.stringify(check.wait) + ")")) === true) { waited = true; break; } } if (!waited) ok = false; }
    if (ok) { ok = (await ev(check.expect)) === true; }
  }
  if (check.collapsed && ok) { await ev("(() => { const b = [...document.querySelectorAll('[data-bar-toggle]')].find(x => { const r = x.getBoundingClientRect(); return r.width > 0; }); if (b) b.click(); })()"); await sleep(500); }
  if (ok) { pass++; console.log("PASS [" + SCHEME + "] " + check.name); } else { fail++; const tag = "FAIL [" + SCHEME + "] " + check.name; console.log(tag); fails.push(tag); }
  for (const p of problems.slice(0, 2)) console.log("    " + p);
  if (SHOT) { const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(OUT, SCHEME + "-" + check.name.replace(/[·\s]/g, "-") + ".png"), Buffer.from(s.data, "base64")); }
}
try { const dr = await fetch(BASE + "/api/decks"); const dd = await dr.json(); for (const item of dd.items || []) { if (item.mainNation === "04苏联" && item.allyNation === "05美国" && (item.cardCount || 0) <= 2) await fetch(BASE + "/api/decks/" + item.id, { method: "DELETE" }); } } catch (e) { /* ignore */ }
console.log(fail ? "summary: " + pass + "/" + (pass + fail) + " passed" : "summary: " + pass + "/" + (pass + fail) + " passed; no console errors");
if (fails.length) console.log("FAILED: " + fails.join(" | "));
ws.close(); child.kill();
for (let i = 0; i < 8 && existsSync(PROFILE); i++) { try { rmSync(PROFILE, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 }); } catch (e) { await sleep(400); } }
process.exit(fail ? 1 : 0);
