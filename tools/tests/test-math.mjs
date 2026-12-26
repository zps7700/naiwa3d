// 核心数学工具单测：clamp / lerp / saturate / smoothstep / damp。
import assert from "node:assert/strict";
import { clamp, lerp, saturate, smoothstep, damp } from "../../src/core/math.js";

assert.equal(clamp(5, 0, 10), 5);
assert.equal(clamp(-3, 0, 10), 0);
assert.equal(clamp(19, 0, 10), 10);

assert.equal(saturate(-0.5), 0);
assert.equal(saturate(0.35), 0.35);
assert.equal(saturate(2.5), 1);

assert.equal(lerp(10, 20, 0), 10);
assert.equal(lerp(10, 20, 0.5), 15);
assert.equal(lerp(10, 20, 1), 20);

assert.equal(smoothstep(2, 4, 1), 0);
assert.equal(smoothstep(2, 4, 2), 0);
assert.equal(smoothstep(2, 4, 3), 0.5);
assert.equal(smoothstep(2, 4, 4), 1);
assert.equal(smoothstep(2, 4, 6), 1);
// 单调性检查
let prev = -1;
for (let i = 0; i <= 20; i++) {
  const v = smoothstep(0, 1, i / 20);
  assert.ok(v >= prev, `smoothstep not monotonic at ${i}`);
  prev = v;
}

// 指数阻尼：dt=0 不变，dt>0 单调逼近目标
assert.equal(damp(2, 10, 5, 0), 2);
const d1 = damp(2, 10, 5, 0.1);
const d2 = damp(2, 10, 5, 0.5);
assert.ok(d1 > 2 && d2 > d1 && d2 < 10);
assert.ok(Math.abs(damp(2, 10, 5, 10) - 10) < 1e-6);

console.log("[test-math] 通过：clamp / saturate / lerp / smoothstep / damp");
