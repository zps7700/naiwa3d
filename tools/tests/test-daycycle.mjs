// 昼夜循环单测：验证 4 时段切换、水面 dayUniforms/窗纸自发光/池化灯同步与快速打断无 NaN。
import assert from "node:assert/strict";
import { Color, Vector3 } from "../../src/vendor/three-r180.js";
import { createDayCycle } from "../../src/render/daycycle.js";

// 轻量模拟浏览器全局事件监听
const listeners = new Map();
globalThis.window = {
  addEventListener(type, fn) {
    listeners.set(type, fn);
  },
  removeEventListener(type) {
    listeners.delete(type);
  },
};

const seaUniforms = {
  uZen: { value: new Color() },
  uHor: { value: new Color() },
  uHorAway: { value: new Color() },
};
const windowPaperMat = {
  emissive: new Color(1, 0.72, 0.35),
  emissiveIntensity: 0.85,
};
const staticLantern = { isPointLight: true, intensity: 10, userData: {} };
const pooledFlash = { isPointLight: true, intensity: 99, userData: { pooled: true } };

const children = [
  { material: { userData: { dayUniforms: seaUniforms } } },
  { material: windowPaperMat },
  staticLantern,
  pooledFlash,
];

const emitted = [];
const messages = [];
const context = {
  params: {},
  scene: {
    environmentIntensity: 1,
    traverse(fn) {
      for (const c of children) fn(c);
    },
  },
  render: {
    sun: { color: new Color(), intensity: 2.35 },
    hemi: { color: new Color(), groundColor: new Color(), intensity: 0.3 },
    skyFill: { color: new Color(), intensity: 0.25 },
    exposure: 1,
    post: { saturation: 1 },
    tune: {
      key: 0.1,
      maxExposure: 1.3,
      volFogScale: 1,
      aerialAmt: 0.28,
      fogColor: new Color(),
      fogTint: new Vector3(1, 1, 1),
    },
    postMaterials: [],
  },
  level: {},
  ground: {},
  backdrop: {
    mistMaterial: { uniforms: { uColor: { value: new Color() } } },
  },
  lanternPool: {
    factor: 1,
    setFactor(v) {
      this.factor = v;
    },
  },
  events: {
    emit(name, payload) {
      emitted.push({ name, payload });
    },
  },
  hud: {
    message(text) {
      messages.push(text);
    },
  },
};

const dc = createDayCycle(context);
assert.deepEqual(dc.list(), ["night", "dawn", "day", "dusk"]);

// 切白天与黑夜：校验窗纸自发光与水面地平色同步，且 pooled 闪光灯不被篡改
dc.set("day", true);
const wpDay = windowPaperMat.emissiveIntensity;
const seaDayR = seaUniforms.uHor.value.r;
assert.equal(pooledFlash.intensity, 99);

dc.set("night", true);
const wpNight = windowPaperMat.emissiveIntensity;
const seaNightR = seaUniforms.uHor.value.r;
assert.ok(wpNight > wpDay * 10, `expected wpNight (${wpNight}) >> wpDay (${wpDay})`);
assert.ok(seaDayR > seaNightR * 3, `expected seaDayR (${seaDayR}) >> seaNightR (${seaNightR})`);

// 快速中途打断压力测试（不得出现 NaN）
dc.set("day", false);
dc.update(0.35);
dc.set("dusk", false);
dc.update(0.4);
dc.set("dawn", false);
dc.update(0.25);
assert.ok(Number.isFinite(context.scene.environmentIntensity));
assert.ok(Number.isFinite(context.render.sun.intensity));
assert.ok(Number.isFinite(context.render.exposure));

// 模拟 F9 按键：触发时段切换、事件派发与中文提示
const onKey = listeners.get("keydown");
assert.equal(typeof onKey, "function");
onKey({ code: "F9", preventDefault() {} });
assert.equal(emitted.length, 1);
assert.equal(emitted[0].name, "daycycle:phase");
assert.equal(messages.length, 1);
assert.ok(messages[0].includes("时段切换"));

dc.dispose();
assert.equal(listeners.size, 0);

console.log("[test-daycycle] 通过：4 时段全链路同步、快速打断防 NaN 与 F9 事件播报");
