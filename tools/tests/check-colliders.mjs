// 碰撞体体检器：把源码里每一处 colBox(...) 的占位体积算出来，标出三类可疑情况。
//
//   SOLID  顶面 >= 2.5 m 且地面覆盖 >= 6 m²   —— 一整块实心，玩家从旁边根本进不去
//                                                （长廊那次就是这么错的）
//   WALL   最薄边 <= 0.5 m 且顶面 >= 0.8 m    —— 正常栏杆/墙，不用管
//   THIN   厚度 <= 0.45 m                     —— 地面板/台明，正常
//   DYN    参数不是数字字面量（带变量/表达式） —— 算不出来，只列出来人工看
//
// 用法：node check-colliders.mjs [文件...]   默认扫 src/world/level/*.js
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const LEVEL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../src/world/level");

function findCalls(src, name) {
  const out = [];
  let i = 0;
  while ((i = src.indexOf(name + "(", i)) >= 0) {
    if (i > 0 && /[\w$.]/.test(src[i - 1])) {
      i += name.length;
      continue;
    }
    let j = i + name.length + 1,
      depth = 1;
    while (j < src.length && depth > 0) {
      const ch = src[j];
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      else if (ch === '"' || ch === "'" || ch === "`") {
        const q = ch;
        j++;
        while (j < src.length && src[j] !== q) {
          if (src[j] === "\\") j++;
          j++;
        }
      }
      j++;
    }
    out.push({ start: i, body: src.slice(i + name.length + 1, j - 1) });
    i = j;
  }
  return out;
}

function splitArgs(body) {
  const args = [];
  let depth = 0,
    cur = "";
  for (let k = 0; k < body.length; k++) {
    const ch = body[k];
    if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth--;
    if (ch === "," && depth === 0) {
      args.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) args.push(cur.trim());
  return args;
}

const num = (s) => {
  if (s === undefined) return NaN;
  const t = s.replace(/_/g, "").trim();
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
};

function lineOf(src, pos) {
  let n = 1;
  for (let k = 0; k < pos; k++) if (src.charCodeAt(k) === 10) n++;
  return n;
}

// 注释里的示例调用不算数 —— 上一次差点把注释里写着的旧代码当成现场代码报了警。
function inComment(src, pos) {
  const lineStart = src.lastIndexOf("\n", pos) + 1;
  const before = src.slice(lineStart, pos);
  if (before.includes("//")) return true;
  const open = src.lastIndexOf("/*", pos),
    close = src.lastIndexOf("*/", pos);
  return open > close;
}

function report(file) {
  const src = readFileSync(file, "utf8");
  const rows = [];
  for (const call of findCalls(src, "colBox")) {
    if (inComment(src, call.start)) continue;
    const a = splitArgs(call.body);
    const line = lineOf(src, call.start);
    // 两种签名：colBox(t, x,y,z,w,h,d, ...) / colBox(x,y,z,w,h,d, ...)
    const off = a.length >= 7 && !/^-?\d/.test(a[1] ?? "") ? 1 : 0;
    const nums = [1, 2, 3, 4, 5, 6].map((k) => num(a[k + off]));
    const tag = `town.js:${line}`;
    if (nums.slice(2).some(Number.isNaN)) {
      rows.push({ tag, kind: "DYN", desc: a.slice(off, off + 6).join(", ") });
      continue;
    }
    const [x, y, z, w, h, d] = nums;
    const top = y + h / 2,
      bottom = y - h / 2,
      area = w * d,
      thin = Math.min(w, d);
    let kind = "OK";
    if (top >= 2.5 && area >= 6) kind = "SOLID";
    else if (h <= 0.45) kind = "THIN";
    else if (thin <= 0.5 && top >= 0.8) kind = "WALL";
    rows.push({
      tag,
      kind,
      desc: `x${x} y${y} z${z}  ${w}×${d} 底面${bottom.toFixed(2)} 顶面${top.toFixed(2)} 面积${area.toFixed(1)}m²`,
    });
  }
  return rows;
}

const files = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const showAll = process.argv.includes("--all");
if (!files.length) {
  for (const f of readdirSync(LEVEL_DIR))
    if (f.endsWith(".js")) files.push(join(LEVEL_DIR, f));
}
let bad = 0;
for (const f of files) {
  const rows = report(f);
  const shot = rows.filter((r) => r.kind === "SOLID");
  bad += shot.length;
  console.log(`\n== ${f}  共 ${rows.length} 处，SOLID ${shot.length}`);
  for (const r of rows) {
    if (r.kind === "SOLID" || showAll)
      console.log(`  ${r.kind === "SOLID" ? "✗" : " "} ${r.kind.padEnd(5)} ${r.tag}  ${r.desc}`);
  }
  const dyn = rows.filter((r) => r.kind === "DYN").length;
  if (dyn) console.log(`  （另有 ${dyn} 处参数是表达式，需人工看）`);
}
console.log(`\nSOLID 合计 ${bad} 处`);
