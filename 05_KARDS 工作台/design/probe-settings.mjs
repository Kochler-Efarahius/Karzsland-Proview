// 打开的是 app.html（旧前端页面）。入口页 / 在 2026-12-08 整改后换成样机代码直接部署的新前端，
// 这里验证的功能（设置页的方案切换 / 精确输入 / 导入导出 / 备份 / 回收站）目前只在旧页面里有；新前端由 probe-redesign.mjs 覆盖。
// probe-settings.mjs —— 设置页探针（重做版）：外观方案 / 精确数值输入 / 导入导出 / 导出默认 / DIY 上限 / 备份 / 回收站
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
const EDGE="C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT=9851; const PROFILE=join(tmpdir(),"kz-p8-"+Date.now()); mkdirSync(PROFILE,{recursive:true});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const child=spawn(EDGE,["--headless=new","--disable-gpu","--no-first-run","--remote-debugging-port="+PORT,"--user-data-dir="+PROFILE,"--window-size=1440,900","about:blank"],{stdio:"ignore"});
async function wsUrl(){for(let i=0;i<100;i++){try{const l=await(await fetch("http://127.0.0.1:"+PORT+"/json/list")).json();const p=l.find(t=>t.type==="page");if(p&&p.webSocketDebuggerUrl)return p.webSocketDebuggerUrl;}catch(e){}await sleep(250);}throw new Error("no devtools");}
const ws=new WebSocket(await wsUrl());await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
let id=0;const pending=new Map();const problems=[];const results=[];
ws.onmessage=(ev)=>{const m=JSON.parse(ev.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);return;}if(m.method==="Runtime.exceptionThrown")problems.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(m.method==="Runtime.consoleAPICalled"&&m.params.type==="error")problems.push("console:"+m.params.args.map(a=>a.value||a.description||a.type).join(" "));};
const send=(method,params={})=>new Promise((resolve,reject)=>{const mid=++id;pending.set(mid,{resolve,reject});ws.send(JSON.stringify({id:mid,method,params}));});
const evl=async(expression)=>{const r=await send("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
const check=(n,ok,x)=>results.push((ok?"PASS ":"FAIL ")+n+" :: "+JSON.stringify(x));
await send("Page.enable");await send("Runtime.enable");await send("Emulation.setDeviceMetricsOverride",{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await send("Page.navigate",{url:"http://127.0.0.1:8787/app.html#/settings"});await sleep(2600);
// 快照：结束时恢复，避免污染真实 user.db
const settingsBefore = await evl("fetch('/api/settings').then(r=>r.json()).then(d=>d.settings)");
const base=await evl("({page:!!document.querySelector('.kz-settings'),sets:document.querySelectorAll('.kz-set').length,schemes:document.querySelectorAll('.set-scheme').length,stats:document.querySelectorAll('.set-stat-grid [data-stat]').length,io:!!document.querySelector('[data-io]'),ioBtns:document.querySelectorAll('[data-io] .kz-io-btns .btn').length,precise:!!document.querySelector('[data-precise-toggle]'),backups:document.querySelectorAll('.set-backup-row').length})");
check("设置页结构（分区 / 外观方案 5 / io 四按钮）", base.page&&base.sets>=6&&base.schemes===5&&base.io&&base.ioBtns===4, base);
check("精确数值输入在顶栏节里", base.precise, base);
// scheme 切换
await evl("document.querySelector('[data-scheme-id=\"D\"]').click()");await sleep(900);
const scheme=await evl("({scheme:document.documentElement.dataset.scheme,href:(document.querySelector('#schemeCss')||{href:''}).href,current:document.querySelector('#setSchemeName').textContent,stored:localStorage.getItem('kz.scheme')})");
check("外观方案即时切换（D）", scheme.scheme==="D"&&scheme.href.indexOf("D.css")>=0&&scheme.stored==="D", scheme);
await evl("document.querySelector('[data-scheme-id=\"A\"]').click()");await sleep(600);
// precise toggle
await evl("document.querySelector('#setPrecise').click()");await sleep(700);
const preciseOff=await evl("document.documentElement.dataset.precise");
await evl("document.querySelector('#setPrecise').click()");await sleep(700);
const preciseOn=await evl("document.documentElement.dataset.precise");
check("精确数值输入开关生效", preciseOff==="off"&&preciseOn==="on", {preciseOff,preciseOn});
// stats
await evl("(()=>{const c=document.querySelector('[data-stat=boards]');c.checked=true;c.dispatchEvent(new Event('change',{bubbles:true}));return 1;})()");await sleep(900);
const saved=await evl("fetch('/api/settings').then(r=>r.json())");
check("顶栏统计写入设置", (saved.settings.topbarStats||[]).includes("boards"), saved.settings.topbarStats);
// export/confirm/diy
await evl("document.querySelector('#setExport').value='both';document.querySelector('#setExport').dispatchEvent(new Event('change',{bubbles:true}))");await sleep(500);
await evl("(()=>{const i=document.querySelector('#setMainCap');i.value=30;i.dispatchEvent(new Event('change',{bubbles:true}));return 1;})()");await sleep(500);
const s2=await evl("fetch('/api/settings').then(r=>r.json())");
check("导出默认/DIY 主国上限写入", s2.settings.exportDefault==="both"&&Number(s2.settings.diyMainCap)===30, {export:s2.settings.exportDefault,cap:s2.settings.diyMainCap});
// backup
await evl("document.querySelector('#setBackup').click()");await sleep(1400);
const bk=await evl("({rows:document.querySelectorAll('.set-backup-row').length,info:document.querySelector('#setInfo')?.textContent})");
check("立即备份并刷新列表", bk.rows>=1, bk);
// trash modal
await evl("document.querySelector('#setTrash').click()");await sleep(600);
const trash=await evl("({open:!!document.querySelector('.modal'),text:document.querySelector('.modal-body')?.textContent})");
check("回收站弹窗", trash.open, {open:trash.open});
await evl("document.querySelector('.modal .iconbtn').click()");await sleep(300);
// restore: 设置恢复快照
const b64 = Buffer.from(encodeURIComponent(JSON.stringify(settingsBefore)), "utf8").toString("base64");
const restored = await evl("fetch('/api/settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:decodeURIComponent(atob('" + b64 + "'))}).then(r=>r.status).catch(e=>0)");
check("设置已恢复快照", restored===200, restored);
await sleep(500);
const shot=await send("Page.captureScreenshot",{format:"png"});mkdirSync(join(process.cwd(),"design","app-shots"),{recursive:true});writeFileSync(join(process.cwd(),"design","app-shots","54-settings.png"),Buffer.from(shot.data,"base64"));
console.log(results.join("\n"));console.log("summary: "+results.filter(x=>x.startsWith("PASS")).length+"/"+results.length);
console.log(problems.length?"PROBLEMS:\n"+problems.join("\n"):"no console errors");
ws.close();child.kill();process.exit(results.some(x=>x.startsWith("FAIL"))?1:0);
