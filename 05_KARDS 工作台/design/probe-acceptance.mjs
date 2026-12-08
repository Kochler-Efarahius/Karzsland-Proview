// probe-acceptance.mjs —— 验收探针（重做版适配）：首页、五方案切换、顶栏数据菜单、num-field、路由、收起细条。
// 打开的是 app.html（旧前端页面）。入口页 / 在 2026-12-08 整改后换成样机代码直接部署的新前端，
// 这里验证的外壳行为（方案菜单、顶栏数据菜单、收起细条）现在只在旧页面里有；新前端由 probe-redesign.mjs 覆盖。
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const BASE = "http://127.0.0.1:8787";
const PORT = 9950 + Math.floor(Math.random() * 40);
const PROFILE = join(tmpdir(), "kz-p2-" + Date.now());
mkdirSync(PROFILE, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const child = spawn(EDGE, ["--headless=new","--disable-gpu","--hide-scrollbars","--no-first-run","--remote-debugging-port=" + PORT,"--user-data-dir=" + PROFILE,"--window-size=1440,900","about:blank"], { stdio: "ignore" });
async function wsUrl(){ for(let i=0;i<100;i++){ try{ const l=await (await fetch("http://127.0.0.1:"+PORT+"/json/list")).json(); const p=l.find(t=>t.type==="page"); if(p?.webSocketDebuggerUrl) return p.webSocketDebuggerUrl; }catch(e){} await sleep(250);} throw new Error("no devtools"); }
const ws = new WebSocket(await wsUrl());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map(); const problems = [];
ws.onmessage = (ev) => { const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); return; }
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") problems.push("console: " + m.params.args.map(a=>a.value??a.description??a.type).join(" "));
  if (m.method === "Runtime.exceptionThrown") problems.push("exception: " + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text));
};
const send = (method, params={}) => new Promise((resolve,reject)=>{ const mid=++id; pending.set(mid,{resolve,reject}); ws.send(JSON.stringify({id:mid,method,params})); });
const evaluate = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) return { __exception: r.exceptionDetails.exception?.description || r.exceptionDetails.text }; return r.result.value; };
const results = [];
const check = (name, ok, detail) => results.push((ok ? "PASS " : "FAIL ") + name + (detail !== undefined ? " :: " + JSON.stringify(detail) : ""));

// 运行前的设置：探针会切换方案、改顶栏数据和收起状态，收尾要原样写回。
// 以前这里不管运行前是什么，收尾一律写死重置成方案 A——跑一次就把用户的方案改掉
const settingsBefore = ((await (await fetch(BASE + "/api/settings")).json()).settings) || {};

await send("Page.enable"); await send("Runtime.enable");
await send("Page.navigate", { url: BASE + "/app.html#/" });
await sleep(1700);

// 1) 首页（重做版）
const home = await evaluate(`(() => ({
  title: document.querySelector(".kz-home-hero h1")?.textContent.replace(/\\s+/g, " ").trim() || "",
  meta: document.querySelector("#homeMeta")?.textContent || "",
  feats: document.querySelectorAll(".kz-home-feat").length,
  daily: !!document.querySelector("#homeDailyImg")
}))()`);
check("首页标题与今日一卡", home.title.length > 10 && home.daily, home);
check("首页数据条来自 /api/stats", /张官方卡/.test(home.meta), home.meta);
check("首页四个功能入口卡", home.feats === 4, home.feats);

// 2) 五套外观方案切换（link 换肤 + localStorage 持久化）
const themes = await evaluate(`(async () => {
  const out = [];
  for (const name of ["A","B","C","D","E"]) {
    document.querySelector("#btnScheme").click();
    document.querySelector('[data-scheme-opt="' + name + '"]').click();
    await new Promise(r => setTimeout(r, 250));
    const href = document.querySelector("#schemeCss").href;
    const cs = getComputedStyle(document.documentElement);
    out.push([name, href, cs.getPropertyValue("--bg").trim(), localStorage.getItem("kz.scheme")]);
  }
  return out;
})()`);
check("五套方案可切换且 link 各不相同", themes.length === 5 && new Set(themes.map(t => t[1])).size === 5, themes.map(t => t[0]).join(","));
check("方案持久化（localStorage）", themes.every(t => t[0] === t[3]), themes.map(t => [t[0], t[3]]));

// 3) 顶栏数据菜单
const stats = await evaluate(`(async () => {
  document.querySelector("#statsBtn").click();
  const open = !document.querySelector("#statMenu").hidden;
  const boxes = [...document.querySelectorAll("#statMenu input[data-stat]")];
  const decks = boxes.find(b => b.dataset.stat === "decks");
  decks.checked = true; decks.dispatchEvent(new Event("change", { bubbles: true }));
  await new Promise(r => setTimeout(r, 1500));
  const labels = [...document.querySelectorAll("#statSlots .stat span")].map(n => n.textContent);
  decks.checked = false; decks.dispatchEvent(new Event("change", { bubbles: true }));
  await new Promise(r => setTimeout(r, 800));
  document.body.click();
  return { open, labels, boxes: boxes.length };
})()`);
check("顶栏数据菜单可开启且有 4 项", stats.open && stats.boxes === 4, stats);
check("勾选后顶栏出现「卡组数」", stats.labels.includes("卡组数"), stats.labels);

// 4) num-field（动态挂载）
const nf = await evaluate(`(() => {
  const n = document.createElement("num-field");
  n.setAttribute("label", "费用"); n.setAttribute("value", "6");
  n.setAttribute("min", "0"); n.setAttribute("max", "12"); n.setAttribute("decimals", "2"); n.setAttribute("unit", "费");
  document.body.appendChild(n);
  const read = () => ({ v: n.value, input: n.querySelector(".nf-num").value });
  const type = (t) => { const i = n.querySelector(".nf-num"); i.focus(); i.value = t; i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); return read(); };
  const click = (d) => { n.querySelector('[data-delta="' + d + '"]').click(); return read(); };
  const a = click("-0.1"), b = click("-0.1");
  const high = type("999"), bad = type("abc");
  const slider = n.querySelector(".nf-slider"); slider.value = "3";
  slider.dispatchEvent(new Event("input", { bubbles: true })); slider.dispatchEvent(new Event("change", { bubbles: true }));
  const afterSlider = read();
  n.setAttribute("disabled", ""); const disabled = n.querySelector(".nf-num").disabled; n.removeAttribute("disabled");
  const p = document.createElement("num-field"); p.setAttribute("percent", ""); p.setAttribute("value", "0.6235");
  p.setAttribute("min", "0"); p.setAttribute("max", "1"); p.setAttribute("decimals", "2");
  document.body.appendChild(p);
  const pi = p.querySelector(".nf-num"); pi.focus(); pi.value = "62.35"; pi.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  const pct = { v: p.value, shown: pi.value };
  n.remove(); p.remove();
  return { a, b, high, bad, afterSlider, disabled, pct };
})()`);
check("num-field ±0.1 与夹取/非法回退", Math.abs(nf.a.v - 5.9) < 1e-9 && Math.abs(nf.b.v - 5.8) < 1e-9 && nf.high.v === 12 && nf.bad.v === 12, nf.high);
check("num-field 滑杆同步与 disabled", nf.afterSlider.v === 3 && nf.disabled === true, nf.afterSlider);
check("num-field 概率 62.35%", Math.abs(nf.pct.v - 0.6235) < 1e-9 && nf.pct.shown === "62.35%", nf.pct);

// 5) 路由与竞态（新外壳：导航在顶栏 nav a[data-route]，激活类 = .on）
const race = await evaluate(`(async () => {
  location.hash = "#/";
  await new Promise(r => setTimeout(r, 700));
  document.querySelector('[data-route="/cards"]').click();
  await new Promise(r => setTimeout(r, 1));
  document.querySelector('[data-route="/decks"]').click();
  await new Promise(r => setTimeout(r, 1500));
  return { hash: location.hash, active: document.querySelector(".bar nav a.on")?.dataset.route || "" };
})()`);
check("路由竞态：地址与导航一致", race.hash === "#/decks" && race.active === "/decks", race);

const demoDeck = await evaluate("fetch('/api/decks',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'official',mainNation:'04苏联',allyNation:'05美国'})}).then(r=>r.json())");
await evaluate("location.hash = '#/decks/" + demoDeck.id + "/edit'"); await sleep(1500);
const paramRoute = await evaluate("({ hash: location.hash, name: document.querySelector('#edName')?.value || '', cand: !!document.querySelector('.cand-grid') })");
check("带参路由", paramRoute.hash.includes("/edit") && paramRoute.name === demoDeck.name && paramRoute.cand, paramRoute);
// 自建的测试卡组要彻底清掉：DELETE 只是软删（进回收站），每跑一次就给用户的回收站留一条。做法同 probe-decks-zip
await fetch(BASE + "/api/decks/" + demoDeck.id, { method: "DELETE" });
await fetch(BASE + "/api/trash/purge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "deck", id: demoDeck.id }) });
await evaluate("location.hash = '#/no-such-page'"); await sleep(800);
check("未知路由回退首页", (await evaluate("document.querySelector('.kz-home-hero h1') ? 'home' : ''")) === "home");

// 6) 顶栏收起细条（重做版：文档流细条 + 面包屑，无快捷栏）
const chrome = await evaluate(`(async () => {
  const btn = [...document.querySelectorAll("[data-bar-toggle]")].find(b => b.closest(".bar-full"));
  btn.click();
  const collapsed = document.documentElement.dataset.topbar;
  const sec = document.querySelector(".bar-mini .bar-sec")?.textContent || "";
  const miniBtn = [...document.querySelectorAll("[data-bar-toggle]")].find(b => b.closest(".bar-mini"));
  const miniVisible = miniBtn && miniBtn.getClientRects().length > 0;
  miniBtn.click();
  await new Promise(r => setTimeout(r, 400));
  const restored = document.documentElement.dataset.topbar !== "collapsed";
  return { collapsed, sec, miniVisible, restored };
})()`);
check("顶栏收起成细条 + 面包屑 + 展开还原", chrome.collapsed === "collapsed" && chrome.sec.length > 0 && chrome.miniVisible && chrome.restored, chrome);

// 复位：本机记录清掉，服务端设置按运行前的快照原样写回
await evaluate("localStorage.removeItem('kz.scheme'); localStorage.removeItem('kz.ui'); document.documentElement.dataset.topbar=''; location.hash='#/';");
const restored = await fetch(BASE + "/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ settings: settingsBefore }) }).then((r) => r.status).catch(() => 0);
if (restored !== 200) { results.push("FAIL 设置已恢复运行前的快照 :: " + restored); console.log("！！设置没有写回（HTTP " + restored + "），运行前是 " + JSON.stringify(settingsBefore)); }
else results.push("PASS 设置已恢复运行前的快照");

console.log(results.join("\n"));
const failed = results.filter(r => r.startsWith("FAIL")).length;
console.log("summary: " + (results.length - failed) + "/" + results.length + " passed");
if (problems.length) console.log("PROBLEMS:\n" + problems.join("\n"));
ws.close(); child.kill(); process.exit(failed ? 1 : 0);
