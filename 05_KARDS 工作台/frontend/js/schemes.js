// schemes.js —— 五套外观方案清单（css/schemes/<id>.css 与之对应）。
// 「方案」是完整的界面设计（结构 + 配色 + 字体 + 动效），不是换色主题；旧 12 主题已退役。
export const SCHEME_LIST = [
  { id: "A", name: "黑白", tagline: "唯一黑白 · 秩序与高级感", base: "#FFFFFF", accent: "#111111" },
  { id: "B", name: "蔚蓝", tagline: "药丸 · 圆角 · 蓝色主调", base: "#0E2A5C", accent: "#2F6BFF" },
  { id: "C", name: "便签", tagline: "便利贴 · 纸胶带 · 索引卡", base: "#FFFDF7", accent: "#FFE066" },
  { id: "D", name: "鼠尾草", tagline: "莱姆 · 大圆角 · 回弹", base: "#EAF0E2", accent: "#7CB45B" },
  { id: "E", name: "棱镜", tagline: "规格纸 · 渐变 · 玻璃", base: "#F3F0FA", accent: "#7A5CF0" }
];

export const SCHEME_IDS = SCHEME_LIST.map((s) => s.id);
export const DEFAULT_SCHEME = "A";

export function schemeInfo(id) {
  return SCHEME_LIST.find((s) => s.id === id) || null;
}
