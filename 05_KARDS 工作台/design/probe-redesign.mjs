// probe-redesign.mjs — 前端重做验收探针 v3（样机方案适配：功能断言 + 数据属性，不依赖方案类名）
// 背景：v2 只断言数据属性，B–E 四套方案整批渲染成 A 的页面结构、bridge.js 404 时仍然是「全绿无报错」。v3 针对性补上：
//   · 控制台报错 / 未捕获异常计入失败（此前只打印不计分）
//   · 「方案资源」：皮肤与页面结构必须出自当前方案，bridge.js 必须加载
//   · 「卡牌网格」版式守卫：首行至少 4 张卡并排（页面结构塌陷时卡片会逐个堆叠）
//   · 断言不依赖卡组数量（卡组库按「卡片数 = 接口卡组数」核对，0 套也成立）
//   · 不再对真实数据库做任何写入：删掉「建演示卡组」「清理苏美小卡组」两段
//   · 分析 / 白板 / DIY 三个重度页在新前端里会转到旧前端，只在方案 A 下各验一次跳转目标。
//     进入旧前端会把本机的方案记录同步到服务端，所以探针结束前把服务端方案还原为运行前的值。
//   · 旧的 hash 路由地址（/#/cards 这些，书签和历史记录里还在用）不能落到首页，只在方案 A 下各验一次去向。
// 版式与批准样机的逐场景比对是另一个工具：design/parity.mjs。
// 用法：node design/probe-redesign.mjs [--scheme=A] [--shot]
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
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
const RES = "performance.getEntriesByType('resource').map((e) => new URL(e.name).pathname).filter((p) => /\\/schemes\\/[A-E]\\//.test(p))";
const CHECKS = [
  { route: "home", name: "方案资源", expect: "(() => { const r = " + RES + "; return document.documentElement.dataset.scheme === " + JSON.stringify(SCHEME) + " && r.includes('/schemes/" + SCHEME + "/" + SCHEME + ".css') && r.includes('/schemes/" + SCHEME + "/scenes.js') && r.every((p) => p.startsWith('/schemes/" + SCHEME + "/')) && typeof window.MZ.syncFromApi === 'function' && typeof window.MZ.api === 'object'; })()" },
  { route: "home", name: "首页", expect: "document.body.textContent.length > 200 && (document.body.textContent.includes('官方卡') || document.body.textContent.includes('1741') || document.body.textContent.includes('1,741')) // T35：战火号召入库后 1741" },
  { route: "cards", name: "卡牌库", expect: "document.querySelectorAll('[data-zoom]').length > 0" },
  { route: "cards", name: "卡牌网格", expect: "(() => { const c = [...document.querySelectorAll('.kz-card')].slice(0, 8); if (c.length < 8) return false; const tops = []; c.forEach((el) => { const t = el.getBoundingClientRect().top; if (!tops.some((x) => Math.abs(x - t) < 2)) tops.push(t); }); return tops.length >= 2 && tops.length <= 3; })()" }, // 前 8 张应排成 2–3 行；结构塌陷时会排成 8 行
  { route: "cards", name: "放大浮层", act: { click: "[data-zoom]", wait: "[data-lightbox].is-in", label: "放大浮层" } },
  { route: "cards", name: "顶栏收起", collapsed: true, expect: "document.body.dataset.bar === 'collapsed' && document.body.textContent.length > 100" },
  { route: "decks", name: "卡组库", expect: "(async () => { const cards = [...document.querySelectorAll('[data-deck-card]')]; const n = (((await (await fetch('/api/decks')).json()).items) || []).length; return cards.length === n && n === MZ.decks.length && MZ.decks.every((d) => d.main && typeof d.cards === 'number' && typeof d.name === 'string') && cards.every((c) => c.querySelectorAll('[data-deck-act]').length === 8) && /\\d+ \\/ \\d+ 套/.test((document.querySelector('[data-df-count]') || {}).textContent || ''); })()" }, // 与接口的真实数量交叉核对：桥接若静默失败（把卡组置空），0 套时也测得出来
  { route: "decks", name: "筛选面板", act: { click: "[data-deck-filter]", wait: "[data-df-panel].is-in", label: "筛选面板", after: "(() => { const t = document.querySelectorAll('[data-df-n]'); const l = document.querySelectorAll('[data-df-n].is-locked'); return t.length === 10 && l.length === 5; })()" } },
  { route: "decks", name: "新建浮层", act: { click: "[data-deck-new]", wait: "[data-nation].is-locked", label: "新建浮层", after: "(() => { const t = document.querySelectorAll('[data-nation]'); const l = document.querySelectorAll('[data-nation].is-locked'); return t.length === 10 && l.length === 5; })()" } },
  { route: "settings", name: "设置", expect: "document.querySelectorAll('[data-io]').length > 0 && document.querySelectorAll('[data-precise-toggle]').length > 0 && document.querySelectorAll('[data-scheme-pick]').length === 5 && (() => { const on = document.querySelectorAll('.kz-scheme.on'); return on.length === 1 && on[0].getAttribute('data-scheme-pick') === " + JSON.stringify(SCHEME) + "; })()" }, // 方案卡片的选中态被 parity 归一化抹掉了，所以在这里断言：标亮的必须是当前方案，且只标一张
];
// 重度页：新前端里这三个地址会转到旧前端（/app.html#/…）。旧前端与方案无关，只在一个方案下验
if (SCHEME === "A") for (const [route, name] of [["analysis", "数据分析"], ["boards", "测评白板"], ["diy", "DIY 编辑器"]]) {
  CHECKS.push({ route, name: "重度页跳转·" + name, expect: "location.pathname === '/app.html' && location.hash === '#/" + route + "' && document.body.textContent.length > 100" });
}
// 旧的 hash 路由地址（/#/cards、#/decks/new、#/settings、#/decks/{id}/edit、/#/boards）是书签和历史记录里的地址，
// 入口页换了以后不能落到首页：同样只在方案 A 下各验一次去向。期望来自 bridge.js 第 0 节
if (SCHEME === "A") for (const [url, name, expect] of [
  ["/#/cards", "旧地址·卡牌库", "location.search === '?p=cards' && !location.hash && document.body.dataset.scene === 'cards' && document.querySelectorAll('[data-zoom]').length > 0"],
  ["/#/decks/new", "旧地址·新建卡组", "location.search === '?p=decks&new=1' && !location.hash && document.body.dataset.scene === 'decks' && !!document.querySelector('[data-overlay=\"deck-new\"].is-in')"],
  ["/#/settings", "旧地址·设置", "location.search === '?p=settings' && !location.hash && document.body.dataset.scene === 'settings' && document.querySelectorAll('[data-scheme-pick]').length === 5"],
  ["/#/decks/_probe_/edit", "旧地址·卡组编辑器", "location.pathname === '/app.html' && location.hash === '#/decks/_probe_/edit' && document.body.textContent.length > 20"],
  ["/#/boards", "旧地址·测评白板", "location.pathname === '/app.html' && location.hash === '#/boards' && document.body.textContent.length > 100"],
  // 样机示例页不可达：新前端里 deck-edit 只是一个显示假卡表的示例页，直接打开要转到卡组库（点链接的拦截在 bridge.js 第 4 节，另有流程实测）
  ["/?p=deck-edit", "样机示例页·卡组编辑器", "location.pathname === '/' && location.search === '?p=decks' && !location.hash && document.body.dataset.scene === 'decks'"],
]) {
  CHECKS.push({ url, name, expect });
}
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
// 每条调试指令带超时：页面被卡住时直接报出来，不让探针无声无息地挂着
const send = (method, params = {}) => new Promise((resolve, reject) => { const n = ++seq; const timer = setTimeout(() => { pending.delete(n); reject(new Error("CDP 超时: " + method)); }, 30000); pending.set(n, { resolve: (r) => { clearTimeout(timer); resolve(r); }, reject: (e) => { clearTimeout(timer); reject(e); } }); ws.send(JSON.stringify({ id: n, method, params })); });
const ev = async (expression) => { try { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); return r.exceptionDetails ? "[页ERR] " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 200) : r.result.value; } catch (e) { return "[CDP错误] " + e.message.slice(0, 160); } };
const serverScheme = async () => { try { return (await (await fetch(BASE + "/api/settings")).json()).settings.scheme; } catch (e) { return null; } };
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await send("Page.addScriptToEvaluateOnNewDocument", { source: "try { localStorage.setItem('kz.scheme', " + JSON.stringify(SCHEME) + "); localStorage.removeItem('kz.ui'); localStorage.removeItem('kz.precise'); } catch (e) {}" });
const schemeBefore = await serverScheme();
let pass = 0, fail = 0; const fails = [];
for (const check of CHECKS) {
  problems.length = 0;
  await send("Page.navigate", { url: BASE + (check.url || "/?p=" + check.route) }); // check.url：按原样打开的地址（旧地址兼容用）
  await sleep(3000);
  let ok = true;
  if (check.collapsed) { await ev("(() => { const b = [...document.querySelectorAll('[data-bar-toggle]')].find(x => { const r = x.getBoundingClientRect(); return r.width > 0; }); if (b) b.click(); })()"); await sleep(700); }
  if (check.act) {
    const act = check.act;
    const clicked = (await ev("(() => { const el = document.querySelector(" + JSON.stringify(act.click) + "); if (!el) return false; el.click(); return true; })()")) === true;
    if (!clicked) { ok = false; fails.push(check.name + " · " + (act.label || act.click) + " · 点击失败"); }
    else { await sleep(600); const appeared = act.wait ? ((await ev("!!document.querySelector(" + JSON.stringify(act.wait) + ")")) === true) : true; const afterOk = act.after ? ((await ev(act.after)) === true) : true; if (!appeared || !afterOk) { ok = false; fails.push(check.name + " · " + (act.label || act.click) + " · " + (!appeared ? "没出现" : "断言失败")); } }
    await ev("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))"); await sleep(400);
  } else {
    ok = (await ev(check.expect)) === true;
  }
  if (check.collapsed && ok) { await ev("(() => { const b = [...document.querySelectorAll('[data-bar-toggle]')].find(x => { const r = x.getBoundingClientRect(); return r.width > 0; }); if (b) b.click(); })()"); await sleep(500); }
  if (ok && problems.length) { ok = false; fails.push(check.name + " · 控制台报错"); }
  if (ok) { pass++; console.log("PASS [" + SCHEME + "] " + check.name); } else { fail++; const tag = "FAIL [" + SCHEME + "] " + check.name; console.log(tag); if (!fails.some((f) => f.startsWith(check.name + " · "))) fails.push(tag); }
  for (const p of problems.slice(0, 2)) console.log("    " + p);
  if (SHOT) { const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(OUT, SCHEME + "-" + check.name.replace(/[·\s]/g, "-") + ".png"), Buffer.from(s.data, "base64")); }
}
// 还原服务端方案（进入旧前端时本机的方案记录会被同步过去）。还原失败要喊出来，不能让探针带着未处理异常退出
if (schemeBefore && /^[A-E]$/.test(schemeBefore) && (await serverScheme()) !== schemeBefore) {
  try {
    const r = await fetch(BASE + "/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ settings: { scheme: schemeBefore } }) });
    if (!r.ok) throw new Error("HTTP " + r.status);
  } catch (e) { fail++; fails.push("还原服务端方案失败"); console.log("FAIL 还原服务端方案失败：" + e.message + "（运行前是 " + schemeBefore + "，请手动改回）"); }
}
console.log("summary: " + pass + "/" + (pass + fail) + (fail ? " passed" : " passed; no console errors"));
if (fails.length) console.log("FAILED: " + fails.join(" | "));
ws.close(); child.kill();
for (let i = 0; i < 8 && existsSync(PROFILE); i++) { try { rmSync(PROFILE, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 }); } catch (e) { await sleep(400); } }
process.exit(fail ? 1 : 0);
