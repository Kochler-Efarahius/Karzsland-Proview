// flow.mjs —— 真实流程驱动的实机检查（Edge headless + CDP，零依赖）：按顺序执行一组步骤，打印每步结果。
// 与 probe-redesign 的区别：那个是加载单个页面后做断言；这个走「点了什么 → 页面变成什么」的真实路径，
// 中间可以发生整页跳转 / 重载（换方案、进编辑器），用来验证功能接线和真实数据下的渲染。
// 用法（在 05_KARDS 工作台 目录下，后端已在 8787 运行）：
//   node design/flow.mjs --scheme=A nav=http://127.0.0.1:8787/?p=settings "click=[data-scheme-pick=B]" wait=2500 "eval=document.documentElement.dataset.scheme"
// 步骤（按出现顺序执行，可重复）：
//   nav=<地址>          打开页面，等加载完（页面置了 window.__ready 时等到它为 true）
//   click=<选择器>      点第一个匹配的元素；找不到打印「点击失败」
//   key=<按键>          按键（如 Escape）
//   wait=<毫秒>         等待
//   eval=<表达式>       在页面里求值并打印结果（支持 Promise）
//   shot=<文件>         截图存 PNG（1440×900）
//   api=<方法> <地址> [JSON]   发一个接口请求并打印响应，如 "api=DELETE /api/decks/abc"
// 选项：--scheme=<A-E> 预置本地方案记录；--width / --height 视口；--block=<子串>[,…] 拦截请求；--pre=<脚本文件> 页面代码运行前先执行的一段脚本；
//      任何一步的控制台报错都会打印。
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, rmSync, existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";

const BASE = "http://127.0.0.1:8787";
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const argv = process.argv.slice(2);
const opt = (k, d) => (argv.find((a) => a.startsWith("--" + k + "=")) || "").slice(k.length + 3) || d;
const SCHEME = opt("scheme", "");
const W = Number(opt("width", 1440)), H = Number(opt("height", 900));
const steps = argv.filter((a) => !a.startsWith("--")).map((a) => { const i = a.indexOf("="); return [a.slice(0, i), a.slice(i + 1)]; });

const PORT = 9600 + Math.floor(Math.random() * 150);
const PROFILE = join(tmpdir(), "kz-flow-" + process.pid + "-" + Date.now());
const child = spawn(EDGE, ["--headless=new", "--disable-gpu", "--no-first-run", "--disable-extensions", "--remote-debugging-port=" + PORT, "--user-data-dir=" + PROFILE, "--window-size=" + W + "," + H, "about:blank"], { stdio: "ignore" });
let url = null;
for (let i = 0; i < 120 && !url; i++) { try { const l = await (await fetch("http://127.0.0.1:" + PORT + "/json/list")).json(); url = (l.find((t) => t.type === "page") || {}).webSocketDebuggerUrl; } catch (e) { /* 还没起来 */ } if (!url) await sleep(250); }
if (!url) { console.log("devtools 没起来"); process.exit(2); }
const ws = new WebSocket(url);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const pending = new Map(); let problems = [];
// --block=<子串>[,<子串>…]：把地址里含这些子串的请求直接拦掉（模拟某个文件不存在 / 加载失败，例如 --block=common/fonts.css 模拟没装字体）。
// 子串不要以 / 开头：Git Bash 会把「--x=/path」里的值当成路径改写掉。
// 开了拦截后每个请求都要回一句：命中拦截的失败，其余放行
const BLOCK = opt("block", "").split(",").filter(Boolean);
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.reject(new Error(JSON.stringify(m.error))); else p.resolve(m.result); return; } if (m.method === "Fetch.requestPaused") { const hit = BLOCK.some((s) => (m.params.request.url || "").includes(s)); send(hit ? "Fetch.failRequest" : "Fetch.continueRequest", { requestId: m.params.requestId, errorReason: "BlockedByClient" }).catch(() => {}); return; } if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") { const text = m.params.args.map((a) => a.value ?? a.description ?? a.type).join(" ").slice(0, 300); if (!/favicon/.test(text)) problems.push(text); } if (m.method === "Runtime.exceptionThrown") problems.push("exception: " + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text).slice(0, 300)); };
const send = (method, params = {}) => new Promise((resolve, reject) => { const n = ++seq; const timer = setTimeout(() => { pending.delete(n); reject(new Error("CDP 超时: " + method)); }, 30000); pending.set(n, { resolve: (r) => { clearTimeout(timer); resolve(r); }, reject: (e) => { clearTimeout(timer); reject(e); } }); ws.send(JSON.stringify({ id: n, method, params })); });
const ev = async (expression) => { try { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); return r.exceptionDetails ? "[页ERR] " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 300) : r.result.value; } catch (e) { return "[CDP错误] " + e.message.slice(0, 160); } };
await send("Page.enable"); await send("Runtime.enable");
if (BLOCK.length) await send("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
// 预置本机方案记录。只在第一次打开时写（之后页面重载不再覆盖），否则会把「切换方案」的动作盖掉
if (SCHEME) await send("Page.addScriptToEvaluateOnNewDocument", { source: "try { if (localStorage.getItem('kz.flow.preset') !== '1') { localStorage.setItem('kz.scheme', " + JSON.stringify(SCHEME) + "); localStorage.setItem('kz.flow.preset', '1'); } } catch (e) {}" });
// --pre=<脚本文件>：页面自己的代码运行之前先执行的一段脚本（模拟接口变慢、某个接口报错等页面加载阶段才会遇到的情况）
const PRE = opt("pre", "");
if (PRE) await send("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(PRE, "utf8") });

let failed = false;
const schemeBefore = await (async () => { try { return (await (await fetch(BASE + "/api/settings")).json()).settings.scheme; } catch (e) { return null; } })();
for (const [op, arg] of steps) {
  problems = [];
  if (op === "nav") {
    await send("Page.navigate", { url: arg.startsWith("http") ? arg : BASE + arg });
    let ok = false;
    for (let i = 0; i < 100 && !ok; i++) { await sleep(150); ok = (await ev("document.readyState === 'complete' && (typeof window.__ready === 'undefined' || window.__ready === true)")) === true; }
    await sleep(600);
    console.log("nav   " + arg + (ok ? "" : " · 页面没有置就绪标记或超时"));
  } else if (op === "click") {
    const hit = await ev("(() => { const el = document.querySelector(" + JSON.stringify(arg) + "); if (!el) return false; el.click(); return true; })()");
    if (hit !== true) { failed = true; console.log("click 点击失败 " + arg); } else console.log("click " + arg);
  } else if (op === "key") {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: arg, code: arg, windowsVirtualKeyCode: arg === "Escape" ? 27 : 0 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: arg, code: arg, windowsVirtualKeyCode: arg === "Escape" ? 27 : 0 });
    console.log("key   " + arg);
  } else if (op === "wait") {
    await sleep(Number(arg) || 0);
  } else if (op === "eval") {
    const v = await ev(arg);
    console.log("eval  " + (typeof v === "string" ? v : JSON.stringify(v)));
  } else if (op === "shot") {
    const file = join(process.cwd(), arg); mkdirSync(dirname(file), { recursive: true });
    const s = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(file, Buffer.from(s.data, "base64"));
    console.log("shot  " + arg);
  } else if (op === "api") {
    const m = arg.match(/^(\S+)\s+(\S+)(?:\s+([\s\S]*))?$/);
    const v = await ev("fetch(" + JSON.stringify(m[2].startsWith("http") ? m[2] : BASE + m[2]) + ", { method: " + JSON.stringify(m[1]) + (m[3] ? ", headers: { 'Content-Type': 'application/json' }, body: " + JSON.stringify(m[3]) : "") + " }).then(async (r) => ({ status: r.status, body: (await r.text()).slice(0, 400) })).catch((e) => ({ error: String(e) }))");
    console.log("api   " + arg + " → " + JSON.stringify(v));
  } else { failed = true; console.log("未知步骤 " + op); }
  for (const p of problems.slice(0, 3)) console.log("      控制台: " + p);
}
// 还原服务端方案：步骤里只要打开过旧前端页面（/app.html#/…），旧前端就会把本机预置的方案记录同步写回服务端
try {
  const before = schemeBefore, after = (await (await fetch(BASE + "/api/settings")).json()).settings.scheme;
  if (before && /^[A-E]$/.test(before) && after !== before) {
    const r = await fetch(BASE + "/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ settings: { scheme: before } }) });
    console.log(r.ok ? "已把服务端方案从 " + after + " 还原为 " + before : "还原服务端方案失败（HTTP " + r.status + "），运行前是 " + before);
    if (!r.ok) failed = true;
  }
} catch (e) { console.log("检查 / 还原服务端方案时出错：" + e.message); }
ws.close(); child.kill();
for (let i = 0; i < 8 && existsSync(PROFILE); i++) { try { rmSync(PROFILE, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 }); } catch (e) { await sleep(400); } }
process.exit(failed ? 1 : 0);
