// 屋顶几何单测：不起浏览器、不渲染，直接把 town.js 里的三个纯数学函数抠出来跑。
//
// 目的是给"举折曲线把 yE 乘进 (1-s)"那类坑加一道永久闸门。那一夜的症状是：
// 屋面中段掉到檐口以下，从上面看像个天窗，露出下面的白盒子——肉眼在低分辨率
// 截图里几乎看不出来，但一个"所有顶点 Y 必须 >= 檐口"的断言一秒钟就能抓到。
//
// 用法：node test-roof.mjs
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TOWN = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../src/world/level/town.js",
);
const src = readFileSync(TOWN, "utf8");

// 注释里出现撇号（"the roof's own underside"）会被当成字符串起始，配对就崩了。
// 所以先做一个等长的"去注释"副本用来数括号，再按同一组下标去原文里切函数。
function maskComments(s) {
  const out = s.split("");
  let i = 0;
  const blank = (from, to) => {
    for (let k = from; k < to; k++) if (out[k] !== "\n") out[k] = " ";
  };
  while (i < s.length) {
    const ch = s[i],
      nx = s[i + 1];
    if (ch === "/" && nx === "/") {
      let j = i;
      while (j < s.length && s[j] !== "\n") j++;
      blank(i, j);
      i = j;
    } else if (ch === "/" && nx === "*") {
      let j = i + 2;
      while (j < s.length && !(s[j] === "*" && s[j + 1] === "/")) j++;
      blank(i, Math.min(j + 2, s.length));
      i = j + 2;
    } else if (ch === '"' || ch === "'" || ch === "`") {
      const q = ch;
      let j = i + 1;
      while (j < s.length && s[j] !== q) {
        if (s[j] === "\\") j++;
        j++;
      }
      i = j + 1;
    } else i++;
  }
  return out.join("");
}
const masked = maskComments(src);

// ---- 从源码里抠函数（按大括号配对，跳过字符串与注释） --------------------
function grab(name) {
  const at = masked.indexOf("function " + name + "(");
  if (at < 0) throw new Error("找不到函数 " + name);
  let depth = 0;
  for (let j = masked.indexOf("{", at); j < masked.length; j++) {
    const ch = masked[j];
    if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return src.slice(at, j + 1);
  }
  throw new Error("函数 " + name + " 大括号不配对");
}

// ---- 极简 three 替身：只要 BufferGeometry / BufferAttribute / 两个向量 ----
class BufferAttribute {
  constructor(array, itemSize) {
    this.array = array;
    this.itemSize = itemSize;
    this.count = array.length / itemSize;
  }
  getX(i) {
    return this.array[i * this.itemSize];
  }
  getY(i) {
    return this.array[i * this.itemSize + 1];
  }
  getZ(i) {
    return this.array[i * this.itemSize + 2];
  }
  get needsUpdate() {
    return this._n;
  }
  set needsUpdate(v) {
    this._n = v;
  }
}
class BufferGeometry {
  constructor() {
    this.attributes = {};
    this._index = null;
  }
  setAttribute(n, a) {
    this.attributes[n] = a;
    return this;
  }
  getAttribute(n) {
    return this.attributes[n];
  }
  setIndex(a) {
    this._index = Array.isArray(a) ? { array: a, count: a.length } : a;
    return this;
  }
  getIndex() {
    return this._index;
  }
  // 与 three 一致：按面累加再归一化
  computeVertexNormals() {
    const p = this.attributes.position.array,
      n = p.length;
    const out = new Float32Array(n);
    const idx = this._index ? this._index.array : null;
    const tri = idx ? idx.length / 3 : this.attributes.position.count / 3;
    for (let t = 0; t < tri; t++) {
      const a = idx ? idx[t * 3] : t * 3,
        b = idx ? idx[t * 3 + 1] : t * 3 + 1,
        c = idx ? idx[t * 3 + 2] : t * 3 + 2;
      const ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2];
      const bx = p[b * 3], by = p[b * 3 + 1], bz = p[b * 3 + 2];
      const cx = p[c * 3], cy = p[c * 3 + 1], cz = p[c * 3 + 2];
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      for (const i of [a, b, c]) {
        out[i * 3] += nx;
        out[i * 3 + 1] += ny;
        out[i * 3 + 2] += nz;
      }
    }
    for (let i = 0; i < n; i += 3) {
      const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1;
      out[i] /= l;
      out[i + 1] /= l;
      out[i + 2] /= l;
    }
    this.attributes.normal = new BufferAttribute(out, 3);
  }
}
class V2 {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }
}

// ---- 组装沙箱并编译三个函数 ---------------------------------------------
// EDGE_P 是模块级常量，从源码里读，别在测试里硬编码（改了 town.js 也不会失配）
const edgeMatch = src.match(/const EDGE_P = ([\d.]+)/);
if (!edgeMatch) throw new Error("town.js 里找不到 EDGE_P");
const EDGE_P = Number(edgeMatch[1]);
const scope = { PI: Math.PI, EDGE_P, Vector2: V2, BufferGeometry, BufferAttribute, Math };
// 用来自证闸门有效：把 hipPoint 换回"把 yE 乘进 (1-s)"的旧版，测试必须失败。
// 一个永远绿的测试等于没有测试，所以留这条 --bug 自检。
const BUGGY_HIPPOINT = `function hipPoint(o, ex, ez, s, edge) {
  const lift = o.lift ?? 0.75, sag = o.sag ?? 0.16, yE = o.y, yA = o.y + o.rise;
  const push = lift * 0.62 * Math.pow(1 - s, 3) * edge;
  const dl = Math.hypot(ex, ez) || 1;
  const k = s * (0.6 + 0.4 * s);
  return [
    ex * (1 - s) + push * (ex / dl),
    (yE + lift * edge * Math.pow(1 - s, 2.2)) * (1 - s) + yA * k - sag * Math.sin(Math.PI * s) * (1 - edge * 0.7),
    ez * (1 - s) + push * (ez / dl),
  ];
}`;
const useBug = process.argv.includes("--bug");
const sandbox = new Function(
  ...Object.keys(scope),
  `"use strict";
   ${useBug ? BUGGY_HIPPOINT : grab("hipPoint")}
   ${grab("hipRoofGeometry")}
   ${grab("hipRidgeGeometry")}
   return { hipPoint, hipRoofGeometry, hipRidgeGeometry };`,
)(...Object.values(scope));
if (useBug) console.log("⚠ --bug 模式：hipPoint 已换回旧版，下面应当报错\n");

// ---- 四类真实调用点（与 town.js 的调用参数一致） -------------------------
const cases = [
  ["水榭 攒尖", { w: 4.6, d: 4.6, y: 5.98, rise: 1.95, lift: 0.95, sag: 0.1, n: 8, m: 14 }],
  ["望江楼 腰檐", { w: 6.9, d: 6.1, y: 4.52, rise: 1.9, lift: 0.55, sag: 0.05, n: 5, m: 12 }],
  ["望江楼 顶檐", { w: 6.1, d: 5.3, y: 8.3, rise: 2.2, lift: 0.72, sag: 0.12, n: 8, m: 14 }],
  ["高层 y=12.5", { w: 5.0, d: 5.0, y: 12.5, rise: 1.55, lift: 0.7, sag: 0.16, n: 6, m: 10 }],
];

let fails = 0;
const check = (ok, msg) => {
  if (!ok) {
    fails++;
    console.log("   ✗ " + msg);
  }
};

for (const [name, o] of cases) {
  const yE = o.y,
    yA = o.y + o.rise;
  const g = sandbox.hipRoofGeometry(o);
  const pos = g.getAttribute("position").array;
  const nrm = g.getAttribute("normal").array;
  let minY = Infinity,
    maxY = -Infinity,
    sumNy = 0,
    belowEave = 0;
  const hwIn = (o.w / 2 + (o.eaveX ?? 0.6)) * 0.88,
    hdIn = (o.d / 2 + (o.eaveZ ?? 0.6)) * 0.88;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i],
      y = pos[i + 1],
      z = pos[i + 2];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    // 只看屋面内侧（避开 0.16 m 厚的檐口板，它本来就该垂到檐口以下）
    if (Math.abs(x) < hwIn && Math.abs(z) < hdIn && y < yE - 0.02) belowEave++;
  }
  for (let i = 1; i < nrm.length; i += 3) sumNy += nrm[i];

  console.log(`\n[${name}]  yE=${yE}  yA=${yA}`);
  check(belowEave === 0, `屋面内侧有 ${belowEave} 个顶点掉到檐口以下(最低 ${minY.toFixed(3)})`);
  check(Math.abs(maxY - yA) < 1e-6, `最高点 ${maxY.toFixed(3)} 应等于 yA=${yA}`);
  check(sumNy > 0, `法线朝下(sum ny=${sumNy.toFixed(1)})，绕向反了`);
  // 檐口最外圈必须落在 yE 附近（±0.06 含瓦楞）
  const rimOuter = [];
  for (let i = 0; i < pos.length; i += 3)
    if (Math.abs(pos[i + 1] - yE) < 1e6 && Math.abs(pos[i]) + Math.abs(pos[i + 2]) > 0) rimOuter.push(pos[i + 1]);
  const lowestRing = Math.min(...rimOuter);
  check(lowestRing > yE - 0.4, `檐口环低到 ${lowestRing.toFixed(3)}，离 yE 太远`);

  // 垂脊：必须完整落在屋面体积内
  const r = sandbox.hipRidgeGeometry(o);
  const rp = r.getAttribute("position").array;
  const hw = o.w / 2 + (o.eaveX ?? 0.6),
    hd = o.d / 2 + (o.eaveZ ?? 0.6),
    push = (o.lift ?? 0.75) * 0.62;
  let outside = 0,
    rMinY = Infinity,
    rMaxY = -Infinity;
  for (let i = 0; i < rp.length; i += 3) {
    const x = rp[i],
      y = rp[i + 1],
      z = rp[i + 2];
    if (Math.abs(x) > hw + push + 0.3 || Math.abs(z) > hd + push + 0.3) outside++;
    if (y < rMinY) rMinY = y;
    if (y > rMaxY) rMaxY = y;
  }
  check(outside === 0, `垂脊有 ${outside} 个顶点跑到屋面外`);
  check(rMinY > yE - 0.3 && rMaxY < yA + 0.3, `垂脊高度区间 ${rMinY.toFixed(2)}..${rMaxY.toFixed(2)} 越界`);
  console.log(
    `   屋面 顶点${pos.length / 3} 三角形${g.getIndex().count / 3}  Y ${minY.toFixed(2)}..${maxY.toFixed(2)}  垂脊 Y ${rMinY.toFixed(2)}..${rMaxY.toFixed(2)}`,
  );
}

console.log(fails ? `\n失败 ${fails} 项` : "\n全部通过");
process.exit(fails ? 1 : 0);
