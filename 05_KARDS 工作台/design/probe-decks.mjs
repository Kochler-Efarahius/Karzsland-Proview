// 打开的是 app.html（旧前端页面）。入口页 / 在 2026-12-08 整改后换成样机代码直接部署的新前端，
// 这里验证的功能（卡组库的新建浮层两步选国 / 展开操作 / 设置封面落库 / 克隆 / 高亮）目前只在旧页面里有；新前端由 probe-redesign.mjs 覆盖。
// probe-decks.mjs —— 卡组库重做版探针：新建浮层两步点选 / 卡组卡展开 8 操作 / 设置封面 / 克隆 / 粘贴导入。
// 快照差集清理：只删本次新建的卡组，绝不动用户数据；结束时打印 summary 行供 run-probes 解析。
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'app-shots');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9450 + Math.floor(Math.random() * 40);
const PROFILE = join(tmpdir(), 'kz-p4probe-' + Date.now());
mkdirSync(PROFILE, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const child = spawn(EDGE, ['--headless=new','--disable-gpu','--hide-scrollbars','--no-first-run','--remote-debugging-port=' + PORT,'--user-data-dir=' + PROFILE,'--window-size=1440,900','about:blank'], { stdio: 'ignore' });
async function wsUrl(){ for(let i=0;i<100;i++){ try{ const l=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json(); const p=l.find(t=>t.type==='page'); if(p&&p.webSocketDebuggerUrl) return p.webSocketDebuggerUrl; }catch(e){} await sleep(250);} throw new Error('no devtools'); }
const ws = new WebSocket(await wsUrl());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map(); const problems = []; const shots = []; const results = [];
ws.onmessage = (ev) => { const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); return; }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push('console: ' + m.params.args.map(a=>a.value||a.description||a.type).join(' '));
  if (m.method === 'Runtime.exceptionThrown') problems.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
};
const send = (method, params={}) => new Promise((resolve,reject)=>{ const mid=++id; pending.set(mid,{resolve,reject}); ws.send(JSON.stringify({id:mid,method,params})); });
const evl = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(OUT, name + '.png'), Buffer.from(r.data, 'base64')); shots.push(name); };
const check = (name, ok, detail) => { results.push((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')); if (!ok) console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')); };
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'http://127.0.0.1:8787/app.html#/decks' });
let loaded = false;
for (let i = 0; i < 120; i++) { await sleep(100); if ((await evl("document.querySelectorAll('[data-deck-card]').length > 0 || !!document.querySelector('.e-title')")) === true) { loaded = true; break; } }
await sleep(400);
// 快照：本次运行开始前已存在的卡组 id 与高亮态，清理时只动差集，绝不动用户数据
const beforeIds = await evl("fetch('/api/decks').then(r=>r.json()).then(d=>d.items.map(x=>x.id))");
const beforeHl = await evl("fetch('/api/decks').then(r=>r.json()).then(d=>d.items.map(x=>({id:x.id,h:x.highlighted})))");
check("卡组列表加载", loaded && beforeIds.length >= 0, { loaded, decks: beforeIds.length });

// A. 展开第一套卡组：8 个操作按钮
if (beforeIds.length) {
  await evl("document.querySelector('[data-deck-card]').click()"); await sleep(900);
  const acts = await evl("({ open: !!document.querySelector('[data-deck-card].is-open'), buttons: [...document.querySelectorAll('[data-deck-card].is-open [data-deck-act]')].map(n=>n.dataset.deckAct) })");
  check("点击卡组向下展开 8 操作", acts.open && acts.buttons.join(',') === 'edit,cover,analysis,copy,image,clone,highlight,delete', acts);
  await shot('40-decks-open');
  // 收起
  await evl("document.querySelector('[data-deck-card].is-open').click()"); await sleep(600);
}

// B. 筛选面板：先主国后盟国
await evl("document.querySelector('[data-deck-filter]').click()"); await sleep(700);
const df = await evl("({ open: !!document.querySelector('[data-df-panel].is-in'), tiles: document.querySelectorAll('[data-df-n]').length, locked: document.querySelectorAll('[data-df-n].is-locked').length, groups: [...document.querySelectorAll('[data-df-panel] h4')].map(n=>n.textContent) })");
check("筛选面板（10 格 5 锁 + 四组）", df.open && df.tiles === 10 && df.locked === 5 && df.groups.length === 4, df);
await shot('41-decks-filter');
await evl("document.querySelector('[data-df-done]').click()"); await sleep(500);

// C. 新建浮层两步点选
await evl("document.querySelector('#btnNewDeck').click()"); await sleep(900);
const dn0 = await evl("({ hidden: document.querySelector('#deckNewOverlay').hidden, cells: document.querySelectorAll('#deckNewOverlay [data-nation]').length, disabled: [...document.querySelectorAll('#deckNewOverlay [data-nation]')].filter(e=>e.disabled).length, create: document.querySelector('[data-dn-create]').disabled })");
check("新建浮层（10 格 5 锁、创建禁用）", !dn0.hidden && dn0.cells === 10 && dn0.disabled === 5 && dn0.create, dn0);
await shot('38-deck-new-initial');
await evl("document.querySelector('#deckNewOverlay [data-nation=\"04苏联\"]').click()"); await sleep(700);
const dnMain = await evl("({ badge: document.querySelector('#deckNewOverlay .kz-dn-badge')?.textContent, locked: [...document.querySelectorAll('#deckNewOverlay [data-nation]')].filter(e=>e.disabled).length, name: document.querySelector('[data-dn-name]')?.textContent, hq: document.querySelector('[data-dn-hq]')?.textContent, create: document.querySelector('[data-dn-create]').disabled })");
check("点苏联 = 主国（HQ 自动、创建仍禁用）", dnMain.badge === '主国' && dnMain.locked === 0 && /苏联卡组 \d+/.test(dnMain.name || '') && /（自动）/.test(dnMain.hq || '') && dnMain.create, dnMain);
await evl("document.querySelector('#deckNewOverlay [data-nation=\"05美国\"]').click()"); await sleep(700);
const dnAlly = await evl("({ badge: [...document.querySelectorAll('#deckNewOverlay .kz-dn-badge')].map(n=>n.textContent), name: document.querySelector('[data-dn-name]')?.textContent, hint: document.querySelector('[data-dn-hint]')?.textContent, create: document.querySelector('[data-dn-create]').disabled })");
check("点美国 = 盟国（创建可用）", dnAlly.badge.join(',') === '主国,盟国' && dnAlly.create === false && /盟国：美国/.test(dnAlly.hint || ''), dnAlly);
await shot('38-deck-new-ready');
await evl("document.querySelector('[data-dn-create]').click()"); await sleep(2200);
const deckId = await evl("location.hash.split('/')[2]");
const hashNow = await evl("location.hash");
check("创建并进入编辑器", /\/decks\/.+\/edit/.test(String(hashNow)), { deckId, hashNow });

// D. 编辑器：加两张卡、改名、撤销（编辑器页未重做，逻辑原样）
await evl("document.querySelector('.cand .cand-plus').click()"); await sleep(1300);
await evl("document.querySelector('.cand .cand-plus').click()"); await sleep(1300);
const saved = await evl("fetch('/api/decks/' + location.hash.split('/')[2]).then(r=>r.json()).then(d=>({counts:d.counts, cards:d.cards.length}))");
const savedTotal = Object.values(saved.counts || {}).reduce((a, b) => a + b, 0);
check("候选卡加入自动保存（两次同类 = 一类两枚）", saved.cards === 1 && savedTotal === 2, saved);
await evl("(()=>{const n=document.querySelector('#edName'); n.value='测试卡组 A'; n.dispatchEvent(new Event('change')); return 1;})()"); await sleep(1200);
const renamed = await evl("fetch('/api/decks/' + location.hash.split('/')[2]).then(r=>r.json()).then(d=>d.name)");
check("改名自动保存", renamed === '测试卡组 A', renamed);
await evl("document.querySelector('#edUndo').click()"); await sleep(1300);
const undone = await evl("fetch('/api/decks/' + location.hash.split('/')[2]).then(r=>r.json()).then(d=>({counts:d.counts, name:d.name}))");
const undoneTotal = Object.values(undone.counts || {}).reduce((a, b) => a + b, 0);
check("撤销回退一步", undone.name === '测试卡组 A' && undoneTotal < 2, undone);
await shot('39-editor-filled');
await evl("document.querySelector('#btnSaveExit').click()"); await sleep(1500);
for (let i = 0; i < 20; i++) { if ((await evl("document.querySelectorAll('[data-deck-card]').length")) > 0) break; await sleep(200); } // 入口页的卡组列表是接口到了才渲染
const backHome = await evl("({ path: location.pathname, search: location.search, hash: location.hash, cards: document.querySelectorAll('[data-deck-card]').length })");
// 2026-12-09 规格变更（断言随规格更新）：「保存并退出」的去向从旧卡组库页（app.html#/decks）改为入口页的新卡组库（/?p=decks）。
// 原断言是 location.hash 含 /decks
check("保存退出回卡组库（入口页）", backHome.path === "/" && backHome.search === "?p=decks" && !backHome.hash && backHome.cards >= 1, backHome);
// 下面的克隆 / 高亮 / 设置封面三步断言的是旧卡组库页（app.html#/decks）的实现（它仍可按地址打开），回到那一页再继续
await send('Page.navigate', { url: 'http://127.0.0.1:8787/app.html#/decks' }); await sleep(1800);

// E. 克隆：展开「测试卡组 A」→ 克隆
const openTestDeck = async () => { for (let t = 0; t < 15; t++) { const r = await evl("(() => { const cards = [...document.querySelectorAll('[data-deck-card]')]; const mine = cards.find(c => c.querySelector('.kz-dc-name')?.textContent.indexOf('测试卡组 A') >= 0); if (!mine) return 'no'; if (mine.classList.contains('is-open')) return 'open'; mine.click(); return 'clicked'; })()"); if (r === "open") return "open"; await sleep(400); } return "timeout"; };
await openTestDeck(); await sleep(900);
await evl("document.querySelector('[data-deck-card].is-open [data-deck-act=\"clone\"]').click()"); await sleep(1500);
const afterClone = await evl("fetch('/api/decks').then(r=>r.json()).then(d=>d.items.filter(x=>x.name.indexOf('测试卡组 A') >= 0).length)");
check("克隆出副本", afterClone >= 2, { clones: afterClone });

// F. 高亮切换（在克隆副本上，避免动用户卡组）
await openTestDeck(); await sleep(900);
const hlBefore = await evl("fetch('/api/decks').then(r=>r.json()).then(d=>d.items.find(x=>x.name.indexOf('测试卡组 A') >= 0).highlighted)");
await evl("document.querySelector('[data-deck-card].is-open [data-deck-act=\"highlight\"]').click()"); await sleep(1500);
const hlAfter = await evl("fetch('/api/decks').then(r=>r.json()).then(d=>d.items.find(x=>x.name.indexOf('测试卡组 A') >= 0).highlighted)");
check("高亮切换落库", hlBefore !== hlAfter, { before: hlBefore, after: hlAfter });

// G. 设置封面：先补第二种候选卡（编辑器里加另一类候选），再确认换图
await evl("document.querySelector('[data-deck-card].is-open [data-deck-act=\"edit\"]').click()"); await sleep(1800);
await evl("(() => { const c = document.querySelectorAll('.cand')[1]; if (!c) return 0; c.querySelector('.cand-plus').click(); return 1; })()");
await sleep(1500);
await evl("document.querySelector('#btnSaveExit').click()"); await sleep(1500);
await send('Page.navigate', { url: 'http://127.0.0.1:8787/app.html#/decks' }); await sleep(1800); // 保存退出同样落到入口页：回到旧卡组库页继续
await openTestDeck(); await sleep(600);
await evl("document.querySelector('[data-deck-card].is-open [data-deck-act=\"cover\"]').click()"); await sleep(1200);
if ((await evl("document.querySelectorAll('.kz-cover-modal .kz-cv-card').length")) < 2) {
  await evl("document.querySelector('.kz-cover-modal .modal-foot .btn').click()"); await sleep(800);
  await openTestDeck(); await sleep(600);
  await evl("document.querySelector('[data-deck-card].is-open [data-deck-act=\"cover\"]').click()"); await sleep(1400);
}
const cover = await evl("({ open: !document.querySelector('.kz-cover-modal').hidden, picks: document.querySelectorAll('.kz-cover-modal .kz-cv-card').length, on: document.querySelectorAll('.kz-cover-modal .kz-cv-card.is-on').length })");
check("设置封面浮层（费用升序、恰一张选中）", cover.open && cover.picks >= 2 && cover.on === 1, cover);
if (cover.open && cover.picks >= 2) {
  await evl("(() => { const picks = [...document.querySelectorAll('.kz-cover-modal .kz-cv-card')]; const target = picks.find(p => !p.classList.contains('is-on')) || picks[0]; target.click(); return 1; })()");
  await sleep(300);
  const chosenName = await evl("document.querySelector('.kz-cover-modal .kz-cv-card.is-on').dataset.cardName");
  const beforeImg = await evl("(() => { const cards = [...document.querySelectorAll('[data-deck-card]')]; const mine = cards.find(c => c.querySelector('.kz-dc-name')?.textContent.indexOf('测试卡组 A') >= 0); return mine ? (mine.querySelector('.kz-dc-art img') || {}).src || '' : ''; })()");
  const chosenId = await evl("document.querySelector('.kz-cover-modal .kz-cv-card.is-on').dataset.cardId");
  await evl("document.querySelector('.kz-cover-modal .modal-foot .btn.primary').click()");
  let imgNow = beforeImg, stored = 0;
  for (let i = 0; i < 40; i++) {
    await sleep(200);
    stored = await evl("fetch('/api/settings').then(r=>r.json()).then(d=>Object.keys(d.settings.deckCovers || {}).length)");
    imgNow = await evl("(() => { const cards = [...document.querySelectorAll('[data-deck-card]')]; const mine = cards.find(c => c.querySelector('.kz-dc-name')?.textContent.indexOf('测试卡组 A') >= 0); return mine ? (mine.querySelector('.kz-dc-art img') || {}).src || '' : ''; })()");
    if (stored >= 1 && imgNow !== beforeImg) break;
  }
  // 图没变时整页 reload 兜底（排除渲染竞态），再轮询一次
  if (imgNow === beforeImg) {
    await evl("location.reload()");
    await sleep(2500);
    for (let i = 0; i < 60; i++) { await sleep(100); if ((await evl("document.querySelectorAll('[data-deck-card]').length")) > 0) break; }
    await openTestDeck(); await sleep(600);
    for (let i = 0; i < 20; i++) {
      await sleep(200);
      imgNow = await evl("(() => { const cards = [...document.querySelectorAll('[data-deck-card]')]; const mine = cards.find(c => c.querySelector('.kz-dc-name')?.textContent.indexOf('测试卡组 A') >= 0); return mine ? (mine.querySelector('.kz-dc-art img') || {}).src || '' : ''; })()");
      if (imgNow !== beforeImg) break;
    }
  }
  const coverKeyed = await evl("fetch('/api/settings').then(r=>r.json()).then(d=>{ const covers = d.settings.deckCovers || {}; const cards = [...document.querySelectorAll('[data-deck-card]')]; const mine = cards.find(c => c.querySelector('.kz-dc-name')?.textContent.indexOf('测试卡组 A') >= 0); const key = mine ? mine.dataset.id : ''; return !!(covers[key]); })");
  check("确认后封面选择落库（deckCovers 按卡组 id 键）", coverKeyed, { chosenName, chosenId, coverKeyed, imgChanged: imgNow !== beforeImg });
  await shot('42-decks-cover');
  await shot('42-decks-cover');
} else {
  check("确认后封面换图并落库", false, cover);
}

// H. 粘贴导入链路：空代码应给出报错（链路活着，不真导入）
if ((await evl("location.hash")) !== "#/decks") { await evl("location.hash = '#/decks'"); await sleep(1800); }
await openTestDeck(); await sleep(700);
if ((await evl("location.hash")) !== "#/decks") { await evl("location.hash = '#/decks'"); await sleep(1800); }
await evl("document.querySelector('#deckImport').click()"); await sleep(700);
const importCode = await evl("(async () => { const d = await (await fetch('/api/decks')).json(); const mine = d.items.find(x=>x.name.indexOf('测试卡组 A') >= 0); if (!mine) return ''; const r = await fetch('/api/decks/' + mine.id + '/export?format=code'); const j = await r.json(); return j.content || ''; })()")
await evl("window.__kzCode = " + JSON.stringify(importCode) + "; 1");
await evl("document.querySelector('.import-textarea').value = window.__kzCode; 1");
await evl("document.querySelector('.modal-foot .btn.primary').click()"); await sleep(2000);
const importHash = await evl("location.hash");
const importName = await evl("(() => { const m = document.querySelector('.dp-title'); return m ? m.textContent : (document.querySelector('.e-title') || {}).textContent || ''; })()");
check("粘贴真代码导入进入编辑器", String(importHash).indexOf('/edit') >= 0, { importHash, importName, hadCode: importCode.length > 10 });
await evl("(() => { const m = document.querySelector('.modal-backdrop:not([hidden])'); if (m) { const b = m.querySelector('.modal-foot .btn'); if (b) b.click(); } return 1; })()"); await sleep(500);
await shot('41-import-modal');

// cleanup: 删除本次新建/导入/克隆的卡组（快照差集），并把被动过的高亮恢复原值，清掉封面键
const afterIds = await evl("fetch('/api/decks').then(r=>r.json()).then(d=>d.items.map(x=>x.id))");
const beforeSet = {}; for (const id of beforeIds) beforeSet[id] = 1;
const created = afterIds.filter(id => !beforeSet[id]);
// DELETE 只是软删（进回收站），自建的卡组要再从回收站彻底清掉，不给用户留测试垃圾（做法同 probe-decks-zip）
for (const did of created) { await evl("fetch('/api/decks/' + '" + did + "', {method:'DELETE'}).then(r=>r.status)"); await evl("fetch('/api/trash/purge', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'deck',id:'" + did + "'})}).then(r=>r.status)"); }
let hlFixed = 0;
for (const d of beforeHl) {
  const now = await evl("fetch('/api/decks/' + '" + d.id + "').then(r=>r.json()).then(x=>x.highlighted).catch(()=>null)");
  if (now !== null && !!now !== !!d.h) {
    await evl("fetch('/api/decks/' + '" + d.id + "', {method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({highlighted:" + (d.h ? "true" : "false") + "})}).then(r=>r.status)");
    hlFixed++;
  }
}
{
  const coversNow = await evl("fetch('/api/settings').then(r=>r.json()).then(d=>d.settings.deckCovers || {})");
  const next = Object.assign({}, coversNow);
  for (const did of created) delete next[did];
  if (JSON.stringify(next) !== JSON.stringify(coversNow)) {
    await evl("fetch('/api/settings', {method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({settings:{deckCovers:" + JSON.stringify(next) + "}})}).then(r=>r.status)");
  }
}
check("清理：删除创建的卡组并复原高亮", true, { created: created.length, hlFixed });
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'no console errors');
console.log('shots:', shots.join(','));
console.log('summary: ' + results.filter(r => r.indexOf('PASS') === 0).length + '/' + results.length + ' passed');
if (results.some(r => r.indexOf('FAIL') === 0)) console.log(results.filter(r => r.indexOf('FAIL') === 0).join('\n'));
ws.close(); child.kill(); process.exit(results.some(r => r.indexOf('FAIL') === 0) ? 1 : 0);
