// parity-mutation.mjs —— parity.mjs 像素判定的变异测试：往部署版皮肤里种差异，证明该拦的仍然拦得住
// 背景：parity 的像素判定按幅度加权（低幅度抖动折算得很小）。加权是启发式的，之后有人改了上限或折算方式，
//       可能把真实差异也放过去而没人发现。所以判定每次改动后都跑一遍这个：
//         M1 所有图片下移 1 像素        → 版式差异，像素必须判 BAD
//         M2 60×60 区域整体亮 10 色阶    → 大面积低幅度色差，像素必须判 BAD
//         M3 40×40 区域整体亮 10 色阶    → 加权的盲区（像素放过），必须由「皮肤文件与样机逐字节一致」拦住
// 做法：往 frontend/schemes/E/E.css 末尾追加一条规则 → 跑 parity（方案 E 首页）→ 无论结果如何都还原，
//       最后核对还原后的文件与变异前逐字节一致、git 里没有改动。
// 用法（在 05_KARDS 工作台 目录下，后端已在 8787 运行）：node design/parity-mutation.mjs
// 注意：运行期间 E.css 是被改过的，不要和别的比对 / 探针同时跑。
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const NODE = process.execPath;
const TARGET = "frontend/schemes/E/E.css";
const orig = readFileSync(TARGET);
// 色差的种法：盖一层 10% 透明度的固定定位亮层，混合模式 plus-lighter = 给底下每个像素加 10 个色阶（面积外不受影响）
const tint = (size) => "\nbody::after{content:\"\";position:fixed;left:300px;top:600px;width:" + size + "px;height:" + size + "px;z-index:2147483647;pointer-events:none;background:rgb(100 100 100);opacity:.1;mix-blend-mode:plus-lighter}\n";
const cases = [
  { name: "M1 所有图片下移 1 像素（版式差异）", css: "\nimg{transform:translateY(1px)}\n", pixelBad: true },
  { name: "M2 60×60 区域整体亮 10 色阶（大面积低幅度色差）", css: tint(60), pixelBad: true },
  { name: "M3 40×40 区域整体亮 10 色阶（盲区：像素放过，皮肤文件核对拦住）", css: tint(40), pixelBad: false },
];
const summary = [];
try {
  for (const c of cases) {
    writeFileSync(TARGET, Buffer.concat([orig, Buffer.from(c.css)]));
    let out = "";
    try { out = execFileSync(NODE, ["design/parity.mjs", "--scheme=E", "--scenes=home"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); }
    catch (e) { out = (e.stdout || "") + (e.stderr || ""); }
    const lines = out.split("\n").map((l) => l.trim()).filter(Boolean);
    const home = lines.find((l) => /\[E\] home/.test(l)) || "";
    const skin = lines.find((l) => /皮肤文件/.test(l)) || "";
    const homeBad = /^BAD/.test(home), skinBad = /^BAD/.test(skin);
    const ok = homeBad === c.pixelBad && skinBad;
    summary.push((ok ? "如预期 " : "不符预期 ") + c.name);
    console.log((ok ? "如预期 " : "不符预期 ") + c.name + "\n      " + home + "\n      " + skin + "\n      " + (lines.find((l) => /^summary/.test(l)) || ""));
  }
} finally {
  writeFileSync(TARGET, orig);
}
const restored = readFileSync(TARGET).equals(orig);
let gitClean = false;
try { execFileSync("git", ["diff", "--quiet", "--", TARGET]); gitClean = true; } catch (e) { /* 留了改动 */ }
console.log(summary.join("\n"));
console.log("还原：" + (restored && gitClean ? "E.css 与变异前逐字节一致，git 无改动" : "！！E.css 没有还原干净 restored=" + restored + " gitClean=" + gitClean));
console.log("summary: " + summary.filter((s) => s.startsWith("如预期")).length + "/" + summary.length + (restored && gitClean ? "" : " passed; 还原失败"));
process.exit(restored && gitClean && summary.every((s) => s.startsWith("如预期")) ? 0 : 1);
