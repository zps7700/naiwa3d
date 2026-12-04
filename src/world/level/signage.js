// 招牌（横匾）与幌子（竖招）：把汉字画进 canvas 贴图。
// 整条街的"信息量"几乎全靠招牌 —— 之前街上的幌子只是纯色布片、门楣上一块红板，
// 看上去像还没做完的场景。这里给两种最常用的：横匾、竖幌。
// 贴图按文字缓存，同一条街几十块牌子不会各建一张 canvas。
const CACHE = new Map();

const FONT = (px) => `700 ${px}px "Microsoft YaHei","Noto Sans SC","PingFang SC",serif`;

function canvas2d(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")];
}

function toTexture(t, c) {
  const tex = new (t.THREE.CanvasTexture)(c);
  tex.colorSpace = t.THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function materialFor(t, tex) {
  return new (t.THREE.MeshStandardMaterial)({
    map: tex,
    roughness: 0.78,
    metalness: 0.0,
    side: t.THREE.DoubleSide,
  });
}

// 横匾：近黑漆底 + 双金边 + 横排金字
export function plaqueMaterial(t, chars) {
  const key = "p:" + chars;
  if (CACHE.has(key)) return CACHE.get(key);
  // 640×160 在 1 m 内读得出锯齿，字缘是硬的。放大到 1024×256（仍是 4:1，
  // 贴图只多这几 KB，但近景匾额的笔画从"糊"变"清"）。
  const W = 1024,
    H = 256;
  const [c, x] = canvas2d(W, H);
  x.fillStyle = "#241a14";
  x.fillRect(0, 0, W, H);
  // 木纹
  for (let i = 0; i < 96; i++) {
    x.fillStyle = i % 3 ? "rgba(120,90,60,0.05)" : "rgba(0,0,0,0.12)";
    x.fillRect(0, Math.random() * H, W, 1 + Math.random() * 2);
  }
  x.strokeStyle = "#c8a253";
  x.lineWidth = 13;
  x.strokeRect(8, 8, W - 16, H - 16);
  x.strokeStyle = "rgba(200,162,83,0.45)";
  x.lineWidth = 3;
  x.strokeRect(28, 28, W - 56, H - 56);
  // 匾额是 3~4 字的雅号，字号跟着字数收，否则会顶到边框。
  // 画布留边：整串字最多占 76% 宽度，任何字数都不会顶到金边。
  const fs = Math.min(196, Math.floor((W * 0.76) / chars.length));
  x.fillStyle = "#f7d98f";
  x.font = FONT(fs);
  x.textAlign = "center";
  x.textBaseline = "middle";
  const n = chars.length;
  const stepX = (W * 0.88) / n;
  for (let i = 0; i < n; i++) x.fillText(chars[i], W * 0.06 + stepX * (i + 0.5), H * 0.54);
  const mat = materialFor(t, toTexture(t, c));
  CACHE.set(key, mat);
  return mat;
}

// 竖幌：布底色 + 深色包边 + 竖排墨字（上端留出穿杆的空白）
export function bannerMaterial(t, chars, cloth = 0) {
  const key = "b:" + chars + ":" + cloth;
  if (CACHE.has(key)) return CACHE.get(key);
  const W = 160,
    H = 512;
  const [c, x] = canvas2d(W, H);
  const base = cloth ? "#8d3a2a" : "#2f3f66";
  x.fillStyle = base;
  x.fillRect(0, 0, W, H);
  // 布纹
  for (let i = 0; i < 220; i++) {
    x.fillStyle = i % 4 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.06)";
    x.fillRect(Math.random() * W, 0, 1, H);
  }
  x.strokeStyle = "rgba(20,16,12,0.75)";
  x.lineWidth = 10;
  x.strokeRect(5, 5, W - 10, H - 10);
  x.fillStyle = "#f6ecd8";
  x.font = FONT(94);
  x.textAlign = "center";
  x.textBaseline = "middle";
  const n = chars.length;
  const y0 = H * 0.26,
    y1 = H * 0.9;
  for (let i = 0; i < n; i++) {
    const y = n === 1 ? H * 0.58 : y0 + ((y1 - y0) * i) / (n - 1);
    x.fillText(chars[i], W / 2, y);
  }
  const mat = materialFor(t, toTexture(t, c));
  CACHE.set(key, mat);
  return mat;
}
