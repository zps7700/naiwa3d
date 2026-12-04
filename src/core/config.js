// World dimensions, lighting, player dimensions and quality presets.
import { Color, Vector3 } from "../vendor/three-r180.js";

var WORLD_BOUNDS = {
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
var SUN_LIGHT = {
  // 32° over the canal. At the old 19° every roof slope was edge-on to the key
  // light and read as a flat black plane with a bright ridge line.
  dir: new Vector3(0.60, 0.62, 0.50).normalize(),
  color: new Color(0.66, 0.77, 1.0),
  intensity: 3.3,
};

// Blue hour over the water town: deep indigo above, steel-blue haze at the
// waterline with a faint warm lift from the lanterns.
var SKY_COLORS = {
  zenith: new Color(0.030, 0.052, 0.090),
  horizon: new Color(0.315, 0.395, 0.480),
  horizonAway: new Color(0.080, 0.105, 0.140),
  fog: new Color(0.045, 0.060, 0.078),
};

var PLAYER_DIMENSIONS = {
  eye: 1.68,
  crouchEye: 1.05,
  radius: 0.32,
  height: 1.8,
  fov: 74,
  viewFov: 54,
};

var vf = 0;

var zc = 1;

var QUALITY_PRESETS = {
  test: {
    name: "test",
    scale: 1,
    msaa: 0,
    shadow: 1024,
    tex: 256,
    volSteps: 10,
    ao: !0,
    planar: 0.5,
    bloom: !0,
    motionBlur: !1,
    rain: 0.4,
  },
  low: {
    name: "low",
    scale: 0.7,
    msaa: 0,
    shadow: 2048,
    tex: 512,
    volSteps: 12,
    ao: !1,
    planar: 0,
    bloom: !0,
    motionBlur: !1,
    rain: 0.5,
  },
  medium: {
    name: "medium",
    scale: 0.85,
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
