// 临时：按模型变换后的坐标分析奶蛙网格（高度轴 = -z），找出右臂/右手范围。
import fs from "node:fs";

const buf = fs.readFileSync("src/characters/assets/milkfrog.glb");
const jsonLen = buf.readUInt32LE(12);
const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
const binStart = 20 + jsonLen + 8;

const prim = json.meshes[0].primitives[0];
const acc = json.accessors[prim.attributes.POSITION];
const bv = json.bufferViews[acc.bufferView];
const off = binStart + (bv.byteOffset || 0) + (acc.byteOffset || 0);
const n = acc.count;
const raw = new Float32Array(buf.buffer, buf.byteOffset + off, n * 3);

// 节点四元数 r = [0.7071,0,0,0.7071] → 绕 X 轴 +90°：y' = -z, z' = y
const P = [];
for (let i = 0; i < n; i++) {
  P.push([raw[i * 3], -raw[i * 3 + 2], raw[i * 3 + 1]]);
}
const H = P.map((p) => p[1]);
const ymin = Math.min(...H), ymax = Math.max(...H);
console.log("model height", ymin.toFixed(3), "..", ymax.toFixed(3));

const BINS = 24;
const rows = Array.from({ length: BINS }, () => ({ min: Infinity, max: -Infinity, c: 0, zmin: Infinity, zmax: -Infinity }));
for (const [x, y, z] of P) {
  const b = Math.min(BINS - 1, Math.floor(((y - ymin) / (ymax - ymin)) * BINS));
  const r = rows[b];
  if (x < r.min) r.min = x;
  if (x > r.max) r.max = x;
  if (z < r.zmin) r.zmin = z;
  if (z > r.zmax) r.zmax = z;
  r.c++;
}
rows.forEach((r, i) => {
  const y0 = ymin + ((ymax - ymin) * i) / BINS;
  console.log(
    `y ${y0.toFixed(3)}  x ${r.min.toFixed(3)}..${r.max.toFixed(3)}  z ${r.zmin.toFixed(3)}..${r.zmax.toFixed(3)}  n=${r.c}`,
  );
});

// 右手：x < -0.2 且高度低于 0.55 的点，取最低 5% 的中心
let hand = null;
const cand = [];
for (const p of P) if (p[0] < -0.16 && p[1] < 0.55) cand.push(p);
cand.sort((a, b) => a[1] - b[1]);
const low = cand.slice(0, Math.max(1, Math.floor(cand.length * 0.06)));
const avg = low.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map((v) => v / low.length);
console.log("cand", cand.length, "hand≈", avg.map((v) => v.toFixed(3)).join(", "));
