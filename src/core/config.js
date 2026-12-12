// World dimensions, lighting, player dimensions and quality presets.
import { Color, Vector3 } from "../vendor/three-r180.js";

const WORLD_BOUNDS = {
  min: new Vector3(-40, 0, -30),
  max: new Vector3(40, 30, 30),
  groundY: 0,
  seaY: -1.6,
  quayX: 30,
};

// "Moon over the drowned town" lighting: a low, cold key from the south-east
// over the river, warm vermilion lantern bounce everywhere else. The shader
// uniforms keep the uSun* names, but the key light is the moon now.
// The moon sits low over the canal mouth, ahead and a little to the right of
// the spawn view, so wet paving and the canal carry its reflection.
const SUN_LIGHT = {
  // 32° over the canal. At the old 19° every roof slope was edge-on to the key
  // light and read as a flat black plane with a bright ridge line.
  dir: new Vector3(0.60, 0.62, 0.50).normalize(),
  color: new Color(0.66, 0.77, 1.0),
  intensity: 3.3,
};

// Blue hour over the water town: deep indigo above, steel-blue haze at the
// waterline with a faint warm lift from the lanterns.
const SKY_COLORS = {
  zenith: new Color(0.030, 0.052, 0.090),
  horizon: new Color(0.315, 0.395, 0.480),
  horizonAway: new Color(0.080, 0.105, 0.140),
  fog: new Color(0.045, 0.060, 0.078),
};

const PLAYER_DIMENSIONS = {
  eye: 1.68,
  crouchEye: 1.05,
  radius: 0.32,
  height: 1.8,
  fov: 74,
  viewFov: 54,
};

const vf = 0;

const zc = 1;

const QUALITY_PRESETS = {
  // "test" 改成低配机档：给集显/笔记本用的最低可玩配置。
  // 关键是把渲染分辨率降到 0.6（填充率是这类机器的瓶颈），
  // 再关掉 bloom / AO / 平面反射，雨量减半。
  test: {
    name: "test",
    scale: 0.6,
    msaa: 0,
    shadow: 1024,
    lights: 3,
    tex: 256,
    volSteps: 6,
    ao: !1,
    planar: 0,
    bloom: !1,
    motionBlur: !1,
    rain: 0.25,
  },
  low: {
    name: "low",
    lights: 4,
    // 0.7 → 0.75：锯齿和远景糊主要来自这里，抬一点仍比 medium 省 30% 像素
    scale: 0.75,
    // 0 → 2：4× 太贵，2× 就能把屋檐、栏杆的阶梯边压掉，这是"和几猫看感差距"里最扎眼的一项
    msaa: 2,
    // 1024 足够覆盖 40 米街区，2048 在集显上只是白烧填充率
    shadow: 1024,
    tex: 512,
    volSteps: 12,
    // 接触阴影：墙根、柱脚、台阶根现在没有暗部，整片建筑像贴在地面上
    ao: !0,
    planar: 0,
    bloom: !0,
    motionBlur: !1,
    rain: 0.5,
  },
  medium: {
    name: "medium",
    scale: 0.85,
    lights: 5,
    msaa: 2,
    shadow: 2048,
    tex: 1024,
    volSteps: 16,
    ao: !0,
    planar: 0.5,
    bloom: !0,
    motionBlur: !1,
    rain: 0.8,
  },
  high: {
    name: "high",
    scale: 1,
    lights: 6,
    msaa: 4,
    shadow: 4096,
    tex: 1024,
    volSteps: 24,
    ao: !0,
    planar: 0.5,
    bloom: !0,
    motionBlur: !0,
    rain: 1,
  },
  ultra: {
    name: "ultra",
    scale: 1,
    lights: 8,
    msaa: 4,
    shadow: 4096,
    tex: 2048,
    volSteps: 40,
    ao: !0,
    planar: 1,
    bloom: !0,
    motionBlur: !0,
    rain: 1,
  },
};

export {
  SUN_LIGHT,
  PLAYER_DIMENSIONS,
  vf,
  zc,
  QUALITY_PRESETS,
  WORLD_BOUNDS,
  SKY_COLORS,
};
