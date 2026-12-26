// 材质名解析测试（无浏览器）
//
// 背景：app/src/render/materials/materials.js:262-266
//   let D = l1[O];  D || (console.warn(`[mats] unknown material "${O}" — using fallback`), D = fA);
// 材质名写错不会报错、不会崩溃，只会静默变成 fallback 材质——画面"就是有点不对"，
// 但截图里根本定位不到。这个脚本把这类错误在构建前就抓出来。
//
// 三项检查：
//   A. 网格构造调用第一个参数里的材质名，必须在 catalog.js 里定义过
//   B. catalog 里每个材质的 `set`（surface 函数名）必须在 chinese.js / surface-shaders.js
//      的 Tn 表里注册过（否则着色器生成阶段才炸）
//   C. 反向：catalog 里定义了但全工程没人用的材质（提示用，不算失败）
//
// 用法：node test-materials.mjs [--verbose]

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../src");
const verbose = process.argv.includes("--verbose");

const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

// 注释必须去掉，否则注释里举的旧例子会被当成现场代码（check-colliders 踩过这个坑）
function maskComments(s) {
  let out = "",
    i = 0,
    q = null;
  while (i < s.length) {
    const c = s[i],
      n = s[i + 1];
    if (q) {
      out += c;
      if (c === "\\") {
        out += n ?? "";
        i += 2;
        continue;
      }
      if (c === q) q = null;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      q = c;
      out += c;
      i++;
      continue;
    }
    if (c === "/" && n === "/") {
      while (i < s.length && s[i] !== "\n") {
        out += " ";
        i++;
      }
      continue;
    }
    if (c === "/" && n === "*") {
      while (i < s.length && !(s[i] === "*" && s[i + 1] === "/")) {
        out += s[i] === "\n" ? "\n" : " ";
        i++;
      }
      out += "  ";
      i += 2;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

const walk = (dir, acc = []) => {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = dir ? dir + "/" + e.name : e.name;
    if (e.isDirectory()) walk(rel, acc);
    else if (e.name.endsWith(".js")) acc.push(rel);
  }
  return acc;
};

const allFiles = walk("").filter((f) => !f.startsWith("vendor/"));

// ---- catalog 定义 ---------------------------------------------------------
const catalogSrc = maskComments(read("render/materials/catalog.js"));
const defined = new Map(); // name -> surface fn
// Nt("surface", {...}) 带 surface 名
for (const m of catalogSrc.matchAll(/^\s{2}([a-z_][a-z0-9_]*):\s*(?:Nt|Xa)\(\s*"([a-z_][a-z0-9_]*)"/gm))
  defined.set(m[1], m[2]);
// Xa(16646144) —— paint 系简写，只有一个颜色，surface 固定是 "paint"
for (const m of catalogSrc.matchAll(/^\s{2}([a-z_][a-z0-9_]*):\s*Xa\(\s*(?:0x)?[0-9a-fA-F]+\s*\)/gm))
  if (!defined.has(m[1])) defined.set(m[1], "paint");
// 少数材质直接写对象字面量（没有 Nt 包装），把 set: "xxx" 也收进来
for (const m of catalogSrc.matchAll(/^\s{2}([a-z_][a-z0-9_]*):\s*\{[^}]*?set:\s*"([a-z_][a-z0-9_]*)"/gms))
  if (!defined.has(m[1])) defined.set(m[1], m[2]);

// ---- surface 注册表 -------------------------------------------------------
const surfaces = new Set();
for (const f of allFiles) {
  const src = maskComments(read(f));
  for (const m of src.matchAll(/Tn\.([a-z_][a-z0-9_]*)\s*=/g)) surfaces.add(m[1]);
}

// ---- 用到的材质名 ---------------------------------------------------------
const CALL = /\.(?:box|geo|cyl|slab|col|plane|mesh|tube|lathe)\(\s*"([a-z_][a-z0-9_]*)"/g;
const CALL2 = /createMesh\([^,]{1,80},\s*"([a-z_][a-z0-9_]*)"/g;
const used = new Map(); // name -> [file:line]
const countLines = (src, re, file) => {
  for (const m of src.matchAll(re)) {
    const line = src.slice(0, m.index).split("\n").length;
    if (!used.has(m[1])) used.set(m[1], []);
    used.get(m[1]).push(`${file}:${line}`);
  }
};
for (const f of allFiles) {
  const src = maskComments(read(f));
  countLines(src, CALL, f);
  countLines(src, CALL2, f);
}

// 这些是合法的非材质字符串（几何类型/轴名），不是材质名误用
const NOT_MATERIAL = new Set([
  "x", "y", "z", "xy", "xz", "yz", "top", "bottom", "left", "right", "front", "back",
  "box", "cyl", "cone", "sphere", "lathe", "plane", "tube", "ring", "disc",
]);

const missing = [...used.keys()].filter((n) => !defined.has(n) && !NOT_MATERIAL.has(n));

console.log(`catalog 定义材质 ${defined.size} 个；surface 注册 ${surfaces.size} 个；代码里用到 ${used.size} 个名字`);

let fail = 0;
console.log("\n[A] 用到的材质名是否都存在");
if (!missing.length) console.log("  ✓ 全部命中 catalog");
else {
  fail++;
  for (const name of missing.sort()) {
    const w = used.get(name);
    console.log(`  ✗ "${name}" 未定义  <- ${w.slice(0, 3).join(", ")}${w.length > 3 ? ` 等 ${w.length} 处` : ""}`);
  }
}

// ---- 检查 B ---------------------------------------------------------------
console.log("\n[B] 材质引用的 surface 函数是否都注册过");
const badSurface = [...defined].filter(([, fn]) => !surfaces.has(fn));
if (!badSurface.length) console.log("  ✓ 全部注册");
else {
  fail++;
  for (const [name, fn] of badSurface) console.log(`  ✗ ${name} -> set "${fn}" 没有 Tn.${fn} 定义`);
}

// ---- 检查 C ---------------------------------------------------------------
const orphans = [...defined.keys()].filter((n) => !used.has(n));
console.log(`\n[C] 定义了但没人用的材质 ${orphans.length} 个${verbose ? "：" : "（--verbose 列出）"}`);
if (verbose) for (const n of orphans) console.log(`  · ${n}`);

console.log(fail ? `\n失败 ${fail} 项` : "\n全部通过");
process.exit(fail ? 1 : 0);
