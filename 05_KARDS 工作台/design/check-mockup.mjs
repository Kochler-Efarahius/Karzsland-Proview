// check-mockup.mjs —— 快速验证：加载首页，检查 mockup 的标志性元素是否存在
import { spawn } from "node:child_process";
import { writeFileSync, rmSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
const OUT = join(import.meta.dirname, "app-shots", "redo");
mkdirSync(OUT, { recursive: true });
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = 9720;
const PROFILE = join(tmpdir(), "kz-check-" + Date.now());
const child = spawn(EDGE, ["--headless=new", "--disable-gpu", "--no-first-run", "--allow-file-access-from-files", "--remote-debugging-port=" + PORT, "--user-data-dir=" + PROFILE, "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
let url = null;
for (let i = 0; i < 100; i++) { try { const l = await (await fetch("http://127.0.0.1:" + PORT + "/json/list")).json(); url = (l.find((t) => t.type === "page") || {}).webSocketDebuggerUrl; } catch (e) {} if (!url) await sleep(250); }
const ws = new WebSocket(url);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const pending = new Map(); const errors = [];
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p.resolve(m.result); return; }
  if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails?.exception?.description?.slice(0, 200) || "unknown");
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map(a=>a.value||a.description||a.type).join(" ").slice(0, 200));
};
const send = (method, params = {}) => new Promise((res, rej) => { const n = ++seq; pending.set(n, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id: n, method, params })); });
const ev = async (expression) => { try { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); return r.exceptionDetails ? "[ERR] " + (r.exceptionDetails.exception?.description || "").slice(0, 200) : r.result.value; } catch (e) { return "[CDP] " + e.message.slice(0, 120); } };
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

for (const route of ["home", "cards", "decks", "settings"]) {
  errors.length = 0;
  await send("Page.navigate", { url: "http://127.0.0.1:8787/?p=" + route });
  await sleep(3000);
  const state = await ev(`JSON.stringify({
    bodyLen: document.body.textContent.length,
    barExists: !!document.querySelector('.bar'),
    schemeCss: (document.querySelector('#schemeCss') || {}).href || '',
    scripts: [...document.querySelectorAll('script[src]')].map(s => s.src.split('/').pop()).join(','),
    cssLinks: [...document.querySelectorAll('link[rel=stylesheet]')].map(l => l.href.split('/').slice(-2).join('/')).join(','),
    scenes: typeof window.SCENES !== 'undefined' ? Object.keys(window.SCENES).join(',') : 'undefined',
    mz: typeof window.MZ !== 'undefined' ? Object.keys(window.MZ).slice(0, 10).join(',') : 'undefined',
    mzCards: typeof window.MZ !== 'undefined' ? (window.MZ.cards || []).length : 0,
    errors: ${JSON.stringify(errors)}.length
  })`);
  console.log(route + ":", state);
  const s = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(OUT, "mockup-" + route + ".png"), Buffer.from(s.data, "base64"));
}
console.log("errors:", errors.slice(0, 4).join(" | ") || "none");
ws.close(); child.kill();
for (let i = 0; i < 6 && existsSync(PROFILE); i++) { try { rmSync(PROFILE, { recursive: true, force: true }); } catch (e) { await sleep(300); } }
process.exit(0);
