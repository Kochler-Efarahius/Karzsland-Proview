// parity.mjs —— 部署版与批准样机的版式一致性核对（Edge headless + CDP，零依赖）
// 背景：功能探针只断言数据属性，A 的页面结构套着 E 的皮肤也能全绿。版式只能和样机逐场景比。
// 做法：同一场景分别打开样机页（design/app-shots/redesign/src/<方案>/app.html）与部署页（127.0.0.1:8787），
//       两边都屏蔽 bridge.js（它是真实数据适配层，会让卡组变成真实数据；这里只比样机运行时本身），
//       body 的 DOM 归一化后逐字比对 → 截图逐像素比对。
// 用法（在 05_KARDS 工作台 目录下，后端已在 8787 运行）：
//   node design/parity.mjs                       # 5 方案 × 4 场景全部比对（两边都禁用网络字体）
//   node design/parity.mjs --scheme=E            # 只比方案 E
//   node design/parity.mjs --scenes=home,cards   # 只比这些场景
//   node design/parity.mjs --fonts               # 带字体比对：两边读同一批字体文件（样机照常读本机字体库，部署页换成样机的字体声明、改由临时字体服务提供）
//   node design/parity.mjs --local               # 本机字体比对：两边都换成部署版的 fonts.css（fonts.css 里用 local() 引用已安装的字体）
//   node design/parity.mjs --states              # 再比「顶栏收起」后的画面、滚动后的画面和打开浮层后的画面（放大浮层 / 卡组展开 / 封面浮层 / 筛选面板 / 新建浮层）
//   node design/parity.mjs --shots               # 另存部署页截图（及差异掩膜）到 design/app-shots/parity/
//   node design/parity.mjs --real --shots        # 不屏蔽任何东西：按真实数据出图到 design/app-shots/parity-real/（只查资源一致，不比对）
// 字体说明：样机的 fonts.css 用 file:/// 绝对路径读本机字体库，网页从 http 打开时加载不了，会回退成系统字体。
//       默认模式两边都禁用网络字体，比的是「系统字体下版式是否一致」；--local 比的是部署版实际用的字体声明（用户现在看到的）；
//       --fonts 模拟「把样机用的字体文件随程序发布」时的效果。
// 口径与盲区（汇报时照实写）：视口固定 1440×900；比的是样机数据下的运行时（bridge.js 被屏蔽，永远是样机那 7 套卡组）。
//       所以「真实数据下卡组很多 / 卡名很长 / 含 DIY 卡」的版式不在这里——要用 --real --shots 出图人工过目；
//       没装本机字体的机器是什么样，只能靠 --fonts 模拟。
// 归一化只抹平四类已知差异：导航地址（app.html?p= → /?p=）、资源前缀（/common/ → ../common/）、
// 方案卡片的真实选中态（data-scheme-pick 与 .on；截图前两边都还原成样机的静态选中态）、
// 封面候选卡上的卡片 id（部署版在 data-cover-pick 后多一个 data-id，存封面要靠它）。除此之外任何不同都算不一致。
// 被归一化抹掉的两样东西里，「当前方案卡片有没有标亮」由 probe-redesign.mjs 断言；「封面候选的 data-id」目前没有守卫。
// 皮肤文件：各方案 CSS、struct.css、data.js 必须与样机逐字节一致（工具开头核对，不同即 BAD）；scenes.js 有意与样机不同，不在其内。
// 通过的条件：资源一致 + DOM 一致 + 状态脚本执行成功 + 两边都没有控制台报错 / 未捕获异常 + 像素加权合计 ≤ NOISE。
// 像素判定：差异像素按幅度加权，加权合计 ≤ NOISE 算通过——色阶差 ≥ 64 的像素算 1 个，差 2 色阶的算 1/32。
// 为什么不直接数「有多少像素不一样」：蒙层后面缩放显示的小图标（卡组卡上的国旗）会整块差一点。观察到的是：
// 只在浮层打开的状态下出现、只落在个别卡组卡上，整块图标几乎每个像素都差、幅度多在 8 个色阶以内（个别到 35，肉眼看不出）；
// 同一份代码同一状态，不同轮次 / 不同字体模式下时而 0 像素不同、时而 134–555 像素不同。
// 推测是两边图片加载时序不同（部署页走 http、样机走 file://），重新栅格化时图片解码缓存的状态不一样——原因没有查实。
// 按个数计会把这种渲染差异误判成版式差异；把上限抬到 600 以上又会放过真实差异。
// 加权之后这类差异只有个位数到几十，而真实差异很大：方案卡片选中态错位是 1,700–15,800 像素
// （多为高幅度边缘），字体没加载时一个页面差 5 万–35 万像素。加权合计超过上限会自动整套重拍一次取较小的那次，仍超才判 BAD。
// 加权带来的盲区：面积不到约 50×50、色阶差又不到 8 的色差看不出来。皮肤文件逐字节一致由本工具另行核对，
// 颜色不可能悄悄走样，所以这个盲区可以接受。每个场景的实际差异像素数、加权合计、最大色阶差都会打印，不会被上限掩盖。
// 上限或折算方式改过之后，跑一遍 design/parity-mutation.mjs（种三种差异，证明该拦的还拦得住）。
// --states：除默认状态外，再比「滚动后的画面」和「打开浮层后的画面」。首屏之外的版式问题（内滚面板下半截塌掉、
// 浮层里的卡片竖着堆）在默认状态下 DOM 和首屏像素都不变，只有滚过去 / 打开才看得见。
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from "node:fs";
import { join, dirname, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { inflateSync, deflateSync } from "node:zlib";
import { createServer } from "node:http";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = join(HERE, "..");
const MOCK = join(HERE, "app-shots", "redesign");
const BASE = "http://127.0.0.1:8787";
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const W = 1440, H = 900;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const argv = process.argv.slice(2);
const opt = (k, d) => (argv.find((a) => a.startsWith("--" + k + "=")) || "").slice(k.length + 3) || d;
const SCHEMES = opt("scheme", "A,B,C,D,E").split(",").filter((s) => /^[A-E]$/.test(s));
const SCENES = opt("scenes", "home,cards,decks,settings").split(",").filter(Boolean);
const REAL = argv.includes("--real");
const FONTS = argv.includes("--fonts");
const LOCAL = argv.includes("--local");
const STATES_ON = argv.includes("--states");
const SHOTS = argv.includes("--shots");
const OUT = join(HERE, "app-shots", REAL ? "parity-real" : "parity");
const NOISE = 300; // 像素差异加权合计的噪声上限，见文件头的「像素判定」
const FULL = 64; // 色阶差达到这个数就算一个完整的差异像素；更小的按比例折算
if (SHOTS) mkdirSync(OUT, { recursive: true });

// -- PNG 解码（Chrome 截图：8 位、非隔行；统一成 RGBA）--
function decodePNG(buf) {
  let p = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (p + 12 <= buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString("latin1", p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); ct = data[9]; if (data[8] !== 8 || data[12] !== 0) throw new Error("不支持的 PNG 位深 / 隔行"); }
    else if (type === "IDAT") idat.push(data);
    p += 12 + len;
  }
  const bpp = { 0: 1, 2: 3, 4: 2, 6: 4 }[ct];
  if (!bpp) throw new Error("不支持的 PNG 颜色类型 " + ct);
  const raw = inflateSync(Buffer.concat(idat)), stride = w * bpp, px = Buffer.alloc(w * h * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], row = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? row[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0; let v = row[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      row[x] = v & 255;
    }
    for (let x = 0; x < w; x++) {
      const s = x * bpp, d = (y * w + x) * 4;
      if (ct === 6) { px[d] = row[s]; px[d + 1] = row[s + 1]; px[d + 2] = row[s + 2]; px[d + 3] = row[s + 3]; }
      else if (ct === 2) { px[d] = row[s]; px[d + 1] = row[s + 1]; px[d + 2] = row[s + 2]; px[d + 3] = 255; }
      else { const g = ct === 4 ? row[s] : row[x]; px[d] = px[d + 1] = px[d + 2] = g; px[d + 3] = ct === 4 ? row[s + 1] : 255; }
    }
    prev = row;
  }
  return { w, h, px };
}
// 逐像素比对，返回：
//   diff   任一通道不同的像素数（不问幅度，原样计数）
//   weight 差异像素按幅度加权的合计（色阶差 ≥ FULL 算 1 个，更小的按比例折算），判定用的是它
//   max    最大的单通道色阶差
//   box    差异像素的包围盒；mask 差异掩膜（不同处标红）
function diffPixels(A, B) {
  const a = decodePNG(A), b = decodePNG(B);
  if (a.w !== b.w || a.h !== b.h) return { total: a.w * a.h, diff: a.w * a.h, weight: a.w * a.h, max: 255, box: "尺寸不同 " + a.w + "×" + a.h + " vs " + b.w + "×" + b.h, mask: null };
  let n = 0, weight = 0, max = 0, x0 = a.w, y0 = a.h, x1 = -1, y1 = -1; const mask = Buffer.alloc(a.w * a.h * 4, 255);
  for (let i = 0, m = a.w * a.h; i < m; i++) {
    const o = i * 4, d = Math.max(Math.abs(a.px[o] - b.px[o]), Math.abs(a.px[o + 1] - b.px[o + 1]), Math.abs(a.px[o + 2] - b.px[o + 2]));
    if (!d) continue;
    n++; weight += Math.min(d, FULL) / FULL; if (d > max) max = d;
    const x = i % a.w, y = (i / a.w) | 0; mask[i * 4 + 1] = 0; mask[i * 4 + 2] = 0;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { w: a.w, h: a.h, total: a.w * a.h, diff: n, weight: Math.round(weight), max, box: n ? "(" + x0 + "," + y0 + ")–(" + x1 + "," + y1 + ")" : "", mask };
}
// 差异的文字描述：像素数 / 加权合计 / 最大色阶差 / 包围盒
const pxText = (px) => "像素 " + px.diff + "/" + px.total + " 不同 · 加权 " + px.weight + " · 最大色阶差 " + px.max + (px.box ? " " + px.box : "");
// 差异掩膜存成 PNG（白底、不同处标红），用来判断差的是整块版式还是细碎噪声
const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return (buf) => { let c = -1; for (let i = 0; i < buf.length; i++) c = t[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }; })();
function encodePNG(w, h, rgba) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) raw.set(rgba.subarray((y * w + x) * 4, (y * w + x) * 4 + 3), y * (w * 3 + 1) + 1 + x * 3); }
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, "latin1"); data.copy(b, 8); b.writeUInt32BE(CRC(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 6 })), chunk("IEND", Buffer.alloc(0))]);
}
const norm = (html) => html.replace(/app\.html\?p=/g, "/?p=").replace(/(src|href)="\/common\//g, '$1="../common/').replace(/ data-scheme-pick="[A-E]"/g, "").replace(/class="kz-scheme on"/g, 'class="kz-scheme"').replace(/( data-cover-pick="") data-id="[^"]*"/g, "$1");
// DOM 不同时给出首个差异点的上下文
function firstDiff(a, b) {
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return "长度 " + a.length + " / " + b.length + "，首个差异 @ " + i + "\n      部署: …" + a.slice(Math.max(0, i - 70), i + 90) + "\n      样机: …" + b.slice(Math.max(0, i - 70), i + 90);
}

// -- 字体：--fonts 时起一个临时服务提供本机字体库（路径取自样机 fonts.css 自带的 file:/// 前缀），只在本工具内模拟「字体已发布」--
// 部署版的 fonts.css 用 local() 引用已安装的字体，里面没有字体文件地址；「随程序发布字体」模拟的是把样机用的那批字体文件发出去
const FONTS_CSS = readFileSync(join(APP, "frontend", "common", "fonts.css"), "utf8");
const MOCK_FONTS_CSS = existsSync(join(MOCK, "src", "common", "fonts.css")) ? readFileSync(join(MOCK, "src", "common", "fonts.css"), "utf8") : "";
const FONT_ROOT = (MOCK_FONTS_CSS.match(/url\("file:\/\/\/([^"]*)\/runtime\/fonts\//) || [])[1];
let fontServer = null, FONT_BASE = "";
if (FONTS) {
  if (!FONT_ROOT) { console.log("样机的 fonts.css 里找不到本机字体库路径"); process.exit(2); }
  const root = resolve(FONT_ROOT, "runtime", "fonts");
  const mime = { ".ttf": "font/ttf", ".otf": "font/otf", ".woff2": "font/woff2" };
  fontServer = createServer((req, res) => {
    const file = resolve(root, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/+/, ""));
    if (!(file + sep).startsWith(root + sep) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": mime[file.slice(file.lastIndexOf("."))] || "application/octet-stream", "Access-Control-Allow-Origin": "*" });
    res.end(readFileSync(file));
  });
  await new Promise((r) => fontServer.listen(0, "127.0.0.1", r));
  FONT_BASE = "http://127.0.0.1:" + fontServer.address().port + "/";
}

// -- 浏览器 --
const PORT = 9400 + Math.floor(Math.random() * 150);
const PROFILE = join(tmpdir(), "kz-parity-" + process.pid + "-" + Date.now());
const child = spawn(EDGE, ["--headless=new", "--disable-gpu", "--no-first-run", "--disable-extensions", "--allow-file-access-from-files", "--remote-debugging-port=" + PORT, "--user-data-dir=" + PROFILE, "--window-size=" + W + "," + H, "about:blank"], { stdio: "ignore" });
let url = null;
for (let i = 0; i < 120 && !url; i++) { try { const l = await (await fetch("http://127.0.0.1:" + PORT + "/json/list")).json(); url = (l.find((t) => t.type === "page") || {}).webSocketDebuggerUrl; } catch (e) { /* 还没起来 */ } if (!url) await sleep(250); }
if (!url) { console.log("devtools 没起来"); process.exit(2); }
const ws = new WebSocket(url);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const pending = new Map(); let problems = [];
// 每条调试指令带超时：页面被卡住时直接报出来，不让整轮核对无声无息地挂着
const send = (method, params = {}) => new Promise((resolve, reject) => { const n = ++seq; const timer = setTimeout(() => { pending.delete(n); reject(new Error("CDP 超时: " + method)); }, 20000); pending.set(n, { resolve: (r) => { clearTimeout(timer); resolve(r); }, reject: (e) => { clearTimeout(timer); reject(e); } }); ws.send(JSON.stringify({ id: n, method, params })); });
// 拦截两类请求（只在不带 --real 时启用）：
//   fonts.css：默认模式两边都换成空样式（禁用网络字体）；--fonts 模式部署页改指向临时字体服务，样机不动
//   bridge.js：部署页换成空脚本，页面保持样机的示例数据和示例行为
async function onPaused(p) {
  const url = p.request.url, rid = p.requestId || p.eventId;
  const js = [{ name: "Content-Type", value: "text/javascript; charset=utf-8" }];
  if (/\/bridge\.js$/.test(url)) { await send("Fetch.fulfillRequest", { requestId: rid, responseCode: 200, responseHeaders: js, body: Buffer.from("/* parity: 真数据桥已屏蔽 */").toString("base64") }); return; }
  // --local：两边都换成部署版的 fonts.css（让样机和部署页用同一份字体声明，比的是除此之外的一切）。
  // 环境变量 PARITY_FONTS_CSS 指向一份候选 fonts.css 时，改用它（验证新的字体声明能不能用，不必先动产品文件）。
  if (LOCAL) { const css = process.env.PARITY_FONTS_CSS ? readFileSync(process.env.PARITY_FONTS_CSS, "utf8") : FONTS_CSS; await send("Fetch.fulfillRequest", { requestId: rid, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "text/css; charset=utf-8" }], body: Buffer.from(css).toString("base64") }); return; }
  const headers = [{ name: "Content-Type", value: "text/css; charset=utf-8" }];
  if (!FONTS) { await send("Fetch.fulfillRequest", { requestId: rid, responseCode: 200, responseHeaders: headers, body: Buffer.from("/* parity: 网络字体已禁用 */").toString("base64") }); return; }
  if (!url.startsWith(BASE + "/")) { await send("Fetch.continueRequest", { requestId: rid }); return; }
  // --fonts：部署页换成样机那份 fonts.css，字体地址改指向临时服务（样机自己的 file:/// 地址不动，两边读的是同一批字体文件）
  // 环境变量 PARITY_FONTS_CSS 指向一份候选 fonts.css 时，用它原样当部署页的 fonts.css（验证新的字体声明能不能和样机对上）
  const css = process.env.PARITY_FONTS_CSS ? readFileSync(process.env.PARITY_FONTS_CSS, "utf8") : MOCK_FONTS_CSS.replace(/url\("file:\/\/\/[^"]*\/runtime\/fonts\//g, 'url("' + FONT_BASE);
  await send("Fetch.fulfillRequest", { requestId: rid, responseCode: 200, responseHeaders: headers, body: Buffer.from(css).toString("base64") });
}
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.reject(new Error(JSON.stringify(m.error))); else p.resolve(m.result); return; } if (m.method === "Fetch.requestPaused") { onPaused(m.params).catch((e) => { console.log("      拦截处理失败 " + m.params.request.url + ": " + e.message); }); return; } if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") { const text = m.params.args.map((a) => a.value ?? a.description ?? a.type).join(" ").slice(0, 300); if (!/favicon/.test(text)) problems.push(text); } if (m.method === "Runtime.exceptionThrown") problems.push("exception: " + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text).slice(0, 300)); };
const ev = async (expression) => { try { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); return r.exceptionDetails ? "[页ERR] " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 200) : r.result.value; } catch (e) { return "[CDP错误] " + e.message.slice(0, 160); } };
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
if (!REAL) await send("Fetch.enable", { patterns: [{ urlPattern: "*/common/fonts.css", requestStage: "Request" }, { urlPattern: "*/common/bridge.js", requestStage: "Request" }] });

// 每个方案换一次注入脚本：部署页按 localStorage 选方案。换了方案才重写，同一方案内页面重载不再覆盖
let injected = null;
async function inject(scheme) {
  if (injected) { await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: injected }); injected = null; }
  injected = (await send("Page.addScriptToEvaluateOnNewDocument", { source: "try { if (localStorage.getItem('kz.parity.preset') !== " + JSON.stringify(scheme) + ") { localStorage.setItem('kz.scheme', " + JSON.stringify(scheme) + "); localStorage.setItem('kz.parity.preset', " + JSON.stringify(scheme) + "); } } catch (e) {}" })).identifier;
}
// state 可选：{ prep: 截图前在页面里执行的异步脚本（字符串，可用 await w(毫秒) 等待）, scroll: 把页面和所有内滚面板滚到这个比例处 }
async function capture(pageUrl, state) {
  problems = [];
  await send("Page.navigate", { url: pageUrl });
  let ready = false;
  for (let i = 0; i < 150 && !ready; i++) { await sleep(200); ready = (await ev("window.__ready === true")) === true; }
  await sleep(1000); // 等入场动效结束
  if (state && state.scroll != null) {
    const f = Number(state.scroll);
    await ev("(() => { const set = (el) => { try { el.scrollTop = (el.scrollHeight - el.clientHeight) * " + f + "; } catch (e) {} }; document.querySelectorAll('[data-scroll]').forEach(set); set(document.scrollingElement); set(document.body); })(); 0");
  }
  let prepOk = true;
  if (state && state.prep) {
    const r = await ev("(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); " + state.prep + " return 1; })()");
    if (r !== 1) { prepOk = false; console.log("      状态脚本没有执行成功：" + state.prep.slice(0, 60) + " → " + JSON.stringify(r).slice(0, 160)); }
  }
  await sleep(800); // 等浮层 / 展开态的过渡结束
  // 方案卡片的选中态：样机写死第一张，部署版是真实选中的那张。两边都还原成样机的静态状态（放在定格动画之前，让由此触发的过渡一并结束）
  await ev("document.querySelectorAll('.kz-scheme').forEach((b, i) => b.classList.toggle('on', i === 0)); 0");
  await sleep(150);
  // 动画统一定格，消除两边启动时序的几十毫秒差：只跑一次的入场动效直接跳到结束态；循环动画（海面 / 棱镜流光）拨到 0 秒并暂停
  await ev("document.getAnimations().forEach((a) => { try { if (a.effect && a.effect.getTiming().iterations === Infinity) { a.currentTime = 0; a.pause(); } else a.finish(); } catch (e) {} }); 0");
  await sleep(400);
  const st = await ev("JSON.stringify({ ready: window.__ready === true, html: document.body.innerHTML, scene: document.body.dataset.scene || '', bar: document.body.dataset.bar || '', precise: document.body.dataset.precise || '', scheme: document.documentElement.dataset.scheme || '', fonts: [...document.fonts].filter((f) => f.status === 'loaded').length, res: performance.getEntriesByType('resource').map((e) => new URL(e.name).pathname).filter((p) => /\\/schemes\\/[A-E]\\/(scenes\\.js|[A-E]\\.css)$/.test(p)).join(' ') })");
  const shot = await send("Page.captureScreenshot", { format: "png" });
  return Object.assign(JSON.parse(st), { png: Buffer.from(shot.data, "base64"), problems: problems.slice(0, 2), prepOk });
}
const mockUrl = (s, x, extra) => pathToFileURL(join(MOCK, "src", s, "app.html")).href + "?p=" + x + "&reset=1" + (extra || "");
// --states 时额外比对的状态。首屏之外的部分（内滚面板的下半截、整页滚动的下半截）和各个浮层的内部版式，
// 光比默认状态是看不到的——折叠线以下塌掉、浮层里的卡片竖着堆，DOM 和首屏像素都不会变。
// 「顶栏收起」每个场景各比一次：收起后的细条是另一套结构，展开态一致并不代表它也没坏（对抗评审指出的盲区）。
// 点的是看得见的那个切换按钮（收起态和展开态各有一个）；地址带 reset=1，下一次打开又是展开态
const barToggle = "[...document.querySelectorAll('[data-bar-toggle]')].find((b) => b.getBoundingClientRect().width > 0).click(); await w(700);";
const STATES = [
  { scene: "home", name: "顶栏收起", prep: barToggle },
  { scene: "cards", name: "顶栏收起", prep: barToggle },
  { scene: "decks", name: "顶栏收起", prep: barToggle },
  { scene: "settings", name: "顶栏收起", prep: barToggle },
  { scene: "cards", name: "放大浮层", prep: "document.querySelector('[data-zoom]').click();" },
  { scene: "cards", name: "面板滚到底", scroll: 1 },
  { scene: "decks", name: "卡组展开", prep: "document.querySelector('[data-deck-card]').click(); await w(500);" },
  { scene: "decks", name: "封面浮层", prep: "document.querySelector('[data-deck-card]').click(); await w(500); document.querySelector('[data-deck-card] [data-deck-act=cover]').click();" },
  { scene: "decks", name: "筛选面板", prep: "document.querySelector('[data-deck-filter]').click();" },
  { scene: "decks", name: "新建浮层", q: "&new=1" },
  { scene: "home", name: "滚到底部", scroll: 1 },
  { scene: "home", name: "滚到中部", scroll: 0.5 },
  { scene: "settings", name: "面板滚到底", scroll: 1 },
  { scene: "settings", name: "面板滚到中部", scroll: 0.5 },
  { scene: "deck-edit", name: "面板滚到底", scroll: 1 },
  { scene: "boards", name: "面板滚到底", scroll: 1 },
  { scene: "analysis", name: "面板滚到底", scroll: 1 },
  { scene: "diy", name: "面板滚到底", scroll: 1 },
];

let pass = 0, fail = 0; const fails = [];
// 皮肤文件与样机逐字节一致。像素比对按幅度加权后看不出小面积的低幅度色差，颜色不会走样靠的是这一条
const SKIN = SCHEMES.map((S) => ["schemes/" + S + "/" + S + ".css", "src/" + S + "/" + S + ".css"]).concat([["common/struct.css", "src/common/struct.css"], ["common/data.js", "src/common/data.js"]]);
if (existsSync(join(MOCK, "src", "common", "struct.css"))) {
  const changed = SKIN.filter(([a, b]) => readFileSync(join(APP, "frontend", a), "utf8") !== readFileSync(join(MOCK, b), "utf8")).map(([a]) => a);
  if (changed.length) { fail++; fails.push("皮肤文件与样机不同"); console.log("BAD  皮肤文件与样机逐字节不同：" + changed.join("、")); }
  else console.log("OK   皮肤文件与样机逐字节一致：" + SKIN.map(([a]) => a.split("/").pop()).join(" "));
} else console.log("样机目录不在，皮肤文件一致性没有核对");
for (const S of SCHEMES) {
  await inject(S);
  for (const X of SCENES) {
    for (const st of [{ name: "" }].concat(STATES_ON ? STATES.filter((s) => s.scene === X) : [])) {
      const tag = "[" + S + "] " + X + (st.name ? "·" + st.name : ""), file = S + "-" + X + (st.name ? "-" + st.name : "");
      let best = null;
      // 像素差异超过噪声上限时整套重拍一次取较小的那次：旋转 / 半透明图层的抗锯齿偶尔会抖一下，不该当成版式差异
      for (let attempt = 0; attempt < 2; attempt++) {
        const dep = await capture(BASE + "/?p=" + X + "&reset=1" + (st.q || ""), st);
        // 资源一致：皮肤和页面结构都出自当前方案，且只载入这一份（渲染会清掉 body 里的 script 标签，所以查浏览器的资源加载记录）
        const resList = dep.res.split(" ").filter(Boolean);
        const resOk = dep.ready && dep.scheme === S && resList.includes("/schemes/" + S + "/" + S + ".css") && resList.includes("/schemes/" + S + "/scenes.js") && resList.every((p) => p.startsWith("/schemes/" + S + "/"));
        for (const p of dep.problems) console.log("      部署页控制台: " + p);
        // clean = 状态脚本执行成功，且页面没有控制台报错 / 未捕获异常。渲染之后才抛的异常 DOM 和像素都看不出来，所以单独判
        if (REAL) { best = { dep, resOk, clean: dep.prepOk && !dep.problems.length }; break; }
        const mock = await capture(mockUrl(S, X, st.q), st);
        for (const p of mock.problems) console.log("      样机页控制台: " + p);
        const a = norm(dep.html), b = norm(mock.html);
        const domOk = a === b && dep.scene === mock.scene && dep.bar === mock.bar && dep.precise === mock.precise;
        const clean = dep.prepOk && mock.prepOk && !dep.problems.length && !mock.problems.length;
        let px;
        try { px = diffPixels(dep.png, mock.png); } catch (e) { px = { total: 0, diff: NOISE + 1, weight: NOISE + 1, max: 255, box: "", mask: null, error: e.message }; }
        if (!best || px.weight < best.px.weight) best = { dep, mock, a, b, resOk, domOk, clean, px, retried: attempt > 0 };
        if (px.error || !resOk || !domOk || !clean || px.weight <= NOISE) break;
      }
      if (!best) continue;
      if (SHOTS) { writeFileSync(join(OUT, file + ".png"), best.dep.png); if (!REAL) writeFileSync(join(OUT, file + ".mock.png"), best.mock.png); }
      if (REAL) {
        if (best.resOk && best.clean) { pass++; console.log("OK   " + tag + " · 资源一致 · 无控制台报错"); } else { fail++; fails.push(tag); console.log("BAD  " + tag + (best.resOk ? "" : " · 资源不一致 ready=" + best.dep.ready + " scheme=" + best.dep.scheme + " 资源=" + best.dep.res) + (best.clean ? "" : " · 状态脚本失败或控制台报错")); }
      } else if (best.resOk && best.domOk && best.clean && best.px.weight <= NOISE) {
        pass++;
        console.log("OK   " + tag + " · DOM 一致 · " + pxText(best.px) + (best.px.diff ? "（噪声范围内）" : "") + (best.retried ? "（超上限后重拍）" : "") + ((FONTS || LOCAL) ? " · 已加载字体 " + best.dep.fonts + "/" + best.mock.fonts : ""));
      } else {
        fail++; fails.push(tag);
        console.log("BAD  " + tag + (best.resOk ? "" : " · 资源不一致 ready=" + best.dep.ready + " scheme=" + best.dep.scheme + " 资源=" + best.dep.res) + (best.domOk ? "" : " · DOM 不同") + (best.clean ? "" : " · 状态脚本失败或控制台报错") + (best.px.error ? " · 截图解不开：" + best.px.error : best.px.weight > NOISE ? " · " + pxText(best.px) : ""));
        if (!best.domOk) console.log("      " + firstDiff(best.a, best.b));
        if (!best.px.error && best.px.weight > NOISE && best.px.mask && SHOTS) writeFileSync(join(OUT, file + ".diff.png"), encodePNG(best.px.w, best.px.h, best.px.mask));
      }
    }
  }
}
console.log(fail ? "summary: " + pass + "/" + (pass + fail) + " passed" : "summary: " + pass + "/" + (pass + fail) + " passed; " + (REAL ? "资源全部一致、无控制台报错" : "DOM 与像素全部一致、无控制台报错" + (FONTS ? "（同一批字体文件，部署页由临时服务提供）" : LOCAL ? "（本机字体）" : "（两边均无网络字体）")));
if (fails.length) console.log("FAILED: " + fails.join(" | "));
ws.close(); child.kill();
if (fontServer) fontServer.close();
for (let i = 0; i < 8 && existsSync(PROFILE); i++) { try { rmSync(PROFILE, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 }); } catch (e) { await sleep(400); } }
process.exit(fail ? 1 : 0);
