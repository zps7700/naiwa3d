// Day / night cycle for the water town.
//
// The level is authored as one night look: config.js holds SUN_LIGHT and
// SKY_COLORS, and every renderer that draws sky or water clones those colours
// into its own uniforms at build time. So a live switch has to retarget the
// uniforms and the lights it can still reach: the key light, every point light
// (lanterns), every point light's emissive material, the sky dome uniforms and
// the water uniforms. This module collects those once after the level is built
// and eases between four presets.
//
// Controls: F9 cycles night -> dawn -> day -> dusk. `?tod=day` (or dawn/dusk/
// night) starts in that phase, `?todcycle=1` runs an automatic slow loop.

import { Color, Vector3 } from "../vendor/three-r180.js";

// zenith / horizon / away-from-sun horizon / key colour / exponent scale.
// night is the authored look and must stay identical to config.js.
const PHASES = {
  night: {
    zen: [0.030, 0.052, 0.090],
    hor: [0.315, 0.395, 0.480],
    away: [0.080, 0.105, 0.140],
    sun: [0.66, 0.77, 1.0],
    sunIntensity: 3.3,
    moon: 1,
    lamps: 1,
    glow: 1,
    exposure: 1,
    saturation: 1,
    envIntensity: 1,
    fog: 1,
  },
  dawn: {
    zen: [0.075, 0.105, 0.195],
    hor: [0.700, 0.495, 0.395],
    away: [0.185, 0.180, 0.215],
    sun: [1.0, 0.66, 0.46],
    sunIntensity: 2.5,
    moon: 0,
    lamps: 0.42,
    glow: 0.42,
    exposure: 1.06,
    saturation: 1.06,
    envIntensity: 1.2,
    fog: 0.85,
  },
  day: {
    zen: [0.170, 0.320, 0.610],
    hor: [0.560, 0.680, 0.800],
    away: [0.300, 0.395, 0.500],
    sun: [1.0, 0.955, 0.885],
    sunIntensity: 4.7,
    moon: 0,
    lamps: 0.1,
    glow: 0.1,
    exposure: 1.3,
    saturation: 0.94,
    envIntensity: 2.8,
    fog: 1.35,
  },
  dusk: {
    zen: [0.048, 0.070, 0.150],
    hor: [0.560, 0.330, 0.265],
    away: [0.120, 0.120, 0.165],
    sun: [1.0, 0.545, 0.330],
    sunIntensity: 2.2,
    moon: 0,
    lamps: 0.72,
    glow: 0.72,
    exposure: 1.02,
    saturation: 1.1,
    envIntensity: 1.3,
    fog: 0.9,
  },
};

const ORDER = ["night", "dawn", "day", "dusk"];

const BLEND_SECONDS = 1.6;

function mixRow(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function createDayCycle(context) {
  const scene = context.scene;
  const render = context.render || {};
  const key = render.sun || (scene && scene.getObjectByName("sun"));
  const self = {
    phase: "night",
    from: "night",
    to: "night",
    t: 1,
    auto: false,
    autoSpeed: 1 / 90,
    update,
    set,
    cycle,
    next,
    list: () => ORDER.slice(),
    dispose,
  };

  // ---- collected targets ---------------------------------------------------
  const skyUniforms = []; // { u: {uZen,uHor,uHorAway}, water:bool }
  const glowMaterials = []; // { mat, base }
  const pointLights = []; // { light, base }
  let sunBase = key ? key.intensity : 1;
  let collectTries = 0;

  function collect() {
    if (!scene) return;
    skyUniforms.length = 0;
    glowMaterials.length = 0;
    pointLights.length = 0;
    const seenMat = new Set(),
      seenLight = new Set();
    scene.traverse((o) => {
      const mat = o.material;
      if (mat) {
        const list = Array.isArray(mat) ? mat : [mat];
        for (const m of list) {
          if (!m) continue;
          const u = m.uniforms;
          if (u && u.uZen && u.uHor && u.uHorAway && !seenMat.has(m)) {
            seenMat.add(m);
            skyUniforms.push({ u, moon: u.uMoon || null, sun: u.uSunCol || null });
          }
          if (
            !m.uniforms &&
            m.emissive &&
            m.emissiveIntensity !== undefined &&
            (m.emissive.r > 0.01 || m.emissive.g > 0.01 || m.emissive.b > 0.01) &&
            !seenMat.has(m)
          ) {
            seenMat.add(m);
            glowMaterials.push({ mat: m, base: m.emissiveIntensity });
          }
        }
      }
      // pooled lantern lights are positioned per frame by lanternpool.js; the
      // phase only feeds them a factor, so keep them out of the per-light array
      if (o.isPointLight && !o.userData?.pooled && !seenLight.has(o)) {
        seenLight.add(o);
        pointLights.push({ light: o, base: o.intensity });
      }
    });
    // the post pass owns its own copies of the sky colours; pick them up when the
    // renderer happens to expose the material.
    const postMat =
      context.postMaterial ||
      (render.postMaterial || null) ||
      (context.fx && context.fx.postMaterial) ||
      null;
    if (postMat && postMat.uniforms && postMat.uniforms.uZen) {
      skyUniforms.push({
        u: postMat.uniforms,
        moon: postMat.uniforms.uMoon || null,
        sun: postMat.uniforms.uSunCol || null,
      });
    }
    sunBase = key ? key.intensity : 1;
  }

  // ---- apply a blended state ----------------------------------------------
  const zen = new Color(),
    hor = new Color(),
    away = new Color(),
    sunC = new Color();

  function apply(a, b, t) {
    zen.setRGB(...mixRow(a.zen, b.zen, t));
    hor.setRGB(...mixRow(a.hor, b.hor, t));
    away.setRGB(...mixRow(a.away, b.away, t));
    sunC.setRGB(...mixRow(a.sun, b.sun, t));
    const sunI = a.sunIntensity + (b.sunIntensity - a.sunIntensity) * t;
    const moon = a.moon + (b.moon - a.moon) * t;
    const lamps = a.lamps + (b.lamps - a.lamps) * t;
    const glow = a.glow + (b.glow - a.glow) * t;
    const exposure = a.exposure + (b.exposure - a.exposure) * t;
    const saturation = a.saturation + (b.saturation - a.saturation) * t;
    const envIntensity = a.envIntensity + (b.envIntensity - a.envIntensity) * t;

    if (key) {
      key.color.copy(sunC);
      key.intensity = sunBase * (sunI / PHASES.night.sunIntensity);
    }
    for (const s of skyUniforms) {
      s.u.uZen.value.copy(zen);
      s.u.uHor.value.copy(hor);
      s.u.uHorAway.value.copy(away);
      if (s.moon) s.moon.value = moon;
      if (s.sun) s.sun.value.copy(sunC);
    }
    for (const p of pointLights) p.light.intensity = p.base * lamps;
    // the pooled lantern lights scale as a group
    if (context.lanternPool) context.lanternPool.setFactor(lamps);
    for (const g of glowMaterials) g.mat.emissiveIntensity = g.base * glow;
    if (scene && scene.environmentIntensity !== undefined)
      scene.environmentIntensity = envIntensity;
    render.exposure = exposure;
    if (render.post) render.post.saturation = saturation;
  }

  // ---- public -------------------------------------------------------------
  function set(name, instant) {
    const next = PHASES[name] ? name : "night";
    self.from = instant ? next : blendState();
    self.to = next;
    self.phase = next;
    self.t = instant ? 1 : 0;
    if (instant) apply(PHASES[next], PHASES[next], 0);
  }

  // the phase the look is currently closest to, so an interrupted blend still
  // starts from what is on screen
  function blendState() {
    if (self.t >= 1) return self.to;
    const a = PHASES[self.from],
      b = PHASES[self.to];
    return {
      zen: mixRow(a.zen, b.zen, self.t),
      hor: mixRow(a.hor, b.hor, self.t),
      away: mixRow(a.away, b.away, self.t),
      sun: mixRow(a.sun, b.sun, self.t),
      sunIntensity: a.sunIntensity + (b.sunIntensity - a.sunIntensity) * self.t,
      moon: a.moon + (b.moon - a.moon) * self.t,
      lamps: a.lamps + (b.lamps - a.lamps) * self.t,
      glow: a.glow + (b.glow - a.glow) * self.t,
      exposure: a.exposure + (b.exposure - a.exposure) * self.t,
      saturation: a.saturation + (b.saturation - a.saturation) * self.t,
      fog: a.fog + (b.fog - a.fog) * self.t,
    };
  }

  function update(dt) {
    // the level streams in after boot, so the first frames have no lanterns or
    // water to retarget yet: keep re-collecting until the lanterns show up, then
    // re-apply the current phase to the freshly found targets.
    if (!pointLights.length && collectTries < 400 && collectTries++ < 400) {
      const before = skyUniforms.length + pointLights.length + glowMaterials.length;
      collect();
      const after = skyUniforms.length + pointLights.length + glowMaterials.length;
      if (after !== before) apply(blendState(), blendState(), 0);
    }
    if (self.auto) {
      self.t += dt * self.autoSpeed;
      if (self.t >= 1) {
        const i = (ORDER.indexOf(self.to) + 1) % ORDER.length;
        self.from = self.to;
        self.to = ORDER[i];
        self.phase = ORDER[i];
        self.t -= 1;
      }
      apply(blendState(), blendState(), 0);
      return;
    }
    if (self.t >= 1) return;
    self.t = Math.min(1, self.t + dt / BLEND_SECONDS);
    const e = self.t * self.t * (3 - 2 * self.t);
    if (self.from === self.to) apply(PHASES[self.to], PHASES[self.to], 0);
    else apply(PHASES[self.from], PHASES[self.to], e);
    if (self.t >= 1) self.phase = self.to;
  }

  function cycle() {
    const i = (ORDER.indexOf(self.phase) + 1) % ORDER.length;
    set(ORDER[i]);
  }

  function next() {
    return ORDER[(ORDER.indexOf(self.phase) + 1) % ORDER.length];
  }

  function dispose() {
    window.removeEventListener("keydown", onKey);
  }

  function onKey(e) {
    if (e.code === "F9") {
      e.preventDefault();
      cycle();
    }
  }

  // ---- boot ---------------------------------------------------------------
  collect();
  window.addEventListener("keydown", onKey);
  const params = context.params || {},
    q = (params.tod || "").toLowerCase();
  if (params.todcycle === "1" || params.todcycle === "true") {
    self.auto = true;
    self.t = 0;
    self.phase = "night";
    self.to = "night";
  } else {
    set(PHASES[q] ? q : "night", true);
  }
  return self;
}

export { createDayCycle };
