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

import { Color } from "../vendor/three-r180.js";

// zenith / horizon / away-from-sun horizon / key colour / atmosphere & auto-exposure targets.
// night is tuned for Jiangnan rainy blue-hour ("月渡雨巷"): deep indigo sky & shadows,
// crisp cold moon rim, and warm glowing lanterns/windows rather than washed-out overcast grey.
const PHASES = {
  night: {
    zen: [0.014, 0.028, 0.062],
    hor: [0.115, 0.170, 0.255],
    away: [0.036, 0.056, 0.092],
    sun: [0.56, 0.71, 1.0],
    sunIntensity: 2.35,
    hemiSky: [0.26, 0.38, 0.58],
    hemiGround: [0.28, 0.20, 0.14],
    hemiIntensity: 0.31,
    fillColor: [0.50, 0.62, 0.78],
    fillIntensity: 0.27,
    moon: 1,
    lamps: 1.52,
    glow: 1.38,
    exposure: 1.04,
    autoKey: 0.112,
    maxExposure: 1.32,
    saturation: 1.12,
    envIntensity: 0.80,
    fog: 1.12,
    fogColor: [0.028, 0.045, 0.072],
    fogTint: [0.76, 0.92, 1.22],
    aerialAmt: 0.28,
    // 线性 HDR 空间的轻柔水雾色（与天际雾带同量级，避免高值线性白雾把整条运河糊成灰塑料）。
    mistColor: [0.055, 0.085, 0.135],
  },
  dawn: {
    zen: [0.075, 0.105, 0.195],
    hor: [0.700, 0.495, 0.395],
    away: [0.185, 0.180, 0.215],
    sun: [1.0, 0.66, 0.46],
    sunIntensity: 2.6,
    hemiSky: [0.68, 0.62, 0.72],
    hemiGround: [0.42, 0.30, 0.24],
    hemiIntensity: 0.46,
    fillColor: [0.85, 0.74, 0.68],
    fillIntensity: 0.36,
    moon: 0,
    lamps: 0.42,
    glow: 0.42,
    exposure: 1.08,
    autoKey: 0.132,
    maxExposure: 1.48,
    saturation: 1.06,
    envIntensity: 1.25,
    fog: 0.92,
    fogColor: [0.14, 0.11, 0.10],
    fogTint: [1.08, 0.96, 0.88],
    aerialAmt: 0.26,
    mistColor: [0.18, 0.14, 0.13],
  },
  day: {
    zen: [0.170, 0.320, 0.610],
    hor: [0.520, 0.650, 0.780],
    away: [0.280, 0.380, 0.490],
    sun: [1.0, 0.955, 0.885],
    sunIntensity: 4.7,
    hemiSky: [0.66, 0.78, 0.94],
    hemiGround: [0.44, 0.41, 0.37],
    hemiIntensity: 0.70,
    fillColor: [0.78, 0.86, 0.96],
    fillIntensity: 0.54,
    moon: 0,
    lamps: 0.06,
    glow: 0.08,
    exposure: 1.26,
    autoKey: 0.155,
    maxExposure: 1.55,
    saturation: 0.96,
    envIntensity: 2.6,
    fog: 1.05,
    fogColor: [0.20, 0.26, 0.33],
    fogTint: [0.88, 0.96, 1.08],
    aerialAmt: 0.26,
    mistColor: [0.28, 0.35, 0.42],
  },
  dusk: {
    zen: [0.056, 0.060, 0.145],
    hor: [0.640, 0.315, 0.225],
    away: [0.165, 0.115, 0.165],
    sun: [1.0, 0.535, 0.310],
    sunIntensity: 2.35,
    hemiSky: [0.58, 0.42, 0.54],
    hemiGround: [0.38, 0.22, 0.15],
    hemiIntensity: 0.40,
    fillColor: [0.80, 0.58, 0.52],
    fillIntensity: 0.32,
    moon: 0.25,
    lamps: 0.92,
    glow: 0.92,
    exposure: 1.04,
    autoKey: 0.120,
    maxExposure: 1.40,
    saturation: 1.14,
    envIntensity: 1.18,
    fog: 0.96,
    fogColor: [0.125, 0.080, 0.082],
    fogTint: [1.14, 0.88, 0.84],
    aerialAmt: 0.28,
    mistColor: [0.15, 0.098, 0.098],
  },
};

const ORDER = ["night", "dawn", "day", "dusk"];
const PHASE_LABELS = {
  night: "江南雨夜",
  dawn: "晨雾微光",
  day: "清明烟雨",
  dusk: "暮色渔火",
};

const BLEND_SECONDS = 1.6;

function mixRow(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function mixPhase(a, b, t) {
  const lerp = (x, y) => x + (y - x) * t;
  return {
    zen: mixRow(a.zen, b.zen, t),
    hor: mixRow(a.hor, b.hor, t),
    away: mixRow(a.away, b.away, t),
    sun: mixRow(a.sun, b.sun, t),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity),
    hemiSky: mixRow(a.hemiSky, b.hemiSky, t),
    hemiGround: mixRow(a.hemiGround, b.hemiGround, t),
    hemiIntensity: lerp(a.hemiIntensity, b.hemiIntensity),
    fillColor: mixRow(a.fillColor, b.fillColor, t),
    fillIntensity: lerp(a.fillIntensity, b.fillIntensity),
    moon: lerp(a.moon, b.moon),
    lamps: lerp(a.lamps, b.lamps),
    glow: lerp(a.glow, b.glow),
    exposure: lerp(a.exposure, b.exposure),
    autoKey: lerp(a.autoKey, b.autoKey),
    maxExposure: lerp(a.maxExposure, b.maxExposure),
    saturation: lerp(a.saturation, b.saturation),
    envIntensity: lerp(a.envIntensity, b.envIntensity),
    fog: lerp(a.fog, b.fog),
    fogColor: mixRow(a.fogColor, b.fogColor, t),
    fogTint: mixRow(a.fogTint, b.fogTint, t),
    aerialAmt: lerp(a.aerialAmt, b.aerialAmt),
    mistColor: mixRow(a.mistColor, b.mistColor, t),
  };
}

function createDayCycle(context) {
  const scene = context.scene;
  const render = context.render || {};
  const key = render.sun || (scene && scene.getObjectByName("sun"));
  const hemi = render.hemi || null;
  const skyFill = render.skyFill || context.skyFill || null;
  let fromState = PHASES.night;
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
    refresh,
    list: () => ORDER.slice(),
    dispose,
  };

  // ---- collected targets ---------------------------------------------------
  const skyUniforms = []; // { u, moon, sun }
  const glowMaterials = []; // { mat, base }
  const pointLights = []; // { light, base }
  const sunBase = key ? key.intensity : PHASES.night.sunIntensity;
  let collectTries = 0;
  let worldReady = false;

  function collect() {
    if (!scene) return;
    // 收集前先按之前记录的 base 归还自发光与灯光基准值，避免多次 refresh 时叠乘衰减。
    for (const g of glowMaterials) g.mat.emissiveIntensity = g.base;
    for (const p of pointLights) p.light.intensity = p.base;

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
          const u = m.uniforms || (m.userData && m.userData.dayUniforms);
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
      // pooled lantern / flash lights are driven by their own pools
      if (o.isPointLight && !o.userData?.pooled && !seenLight.has(o)) {
        seenLight.add(o);
        pointLights.push({ light: o, base: o.intensity });
      }
    });
    const postList = Array.isArray(render.postMaterials)
      ? render.postMaterials
      : [
          context.postMaterial ||
            render.postMaterial ||
            (context.fx && context.fx.postMaterial) ||
            null,
        ];
    for (const pm of postList) {
      if (!pm || !pm.uniforms || seenMat.has(pm)) continue;
      seenMat.add(pm);
      if (pm.uniforms.uZen && pm.uniforms.uHor && pm.uniforms.uHorAway) {
        skyUniforms.push({
          u: pm.uniforms,
          moon: pm.uniforms.uMoon || null,
          sun: pm.uniforms.uSunCol || null,
        });
      } else if (pm.uniforms.uSunCol) {
        skyUniforms.push({ u: null, moon: null, sun: pm.uniforms.uSunCol });
      }
    }
    worldReady = !!(context.level && context.ground && context.backdrop);
  }

  function refresh() {
    collect();
    const cur = blendState();
    apply(cur, cur, 0);
  }

  // ---- apply a blended state ----------------------------------------------
  const zen = new Color(),
    hor = new Color(),
    away = new Color(),
    sunC = new Color();

  function apply(a, b, t) {
    const cur = t > 0 ? mixPhase(a, b, t) : a;
    zen.setRGB(...cur.zen);
    hor.setRGB(...cur.hor);
    away.setRGB(...cur.away);
    sunC.setRGB(...cur.sun);

    if (key) {
      key.color.copy(sunC);
      key.intensity = sunBase * (cur.sunIntensity / PHASES.night.sunIntensity);
    }
    if (hemi) {
      hemi.color.setRGB(...cur.hemiSky);
      hemi.groundColor.setRGB(...cur.hemiGround);
      hemi.intensity = cur.hemiIntensity;
    }
    if (skyFill) {
      skyFill.color.setRGB(...cur.fillColor);
      skyFill.intensity = cur.fillIntensity;
    }
    for (const s of skyUniforms) {
      if (s.u) {
        s.u.uZen.value.copy(zen);
        s.u.uHor.value.copy(hor);
        s.u.uHorAway.value.copy(away);
      }
      if (s.moon) s.moon.value = cur.moon;
      if (s.sun) s.sun.value.copy(sunC);
    }
    if (render.tune) {
      render.tune.key = cur.autoKey;
      render.tune.maxExposure = cur.maxExposure;
      render.tune.volFogScale = cur.fog;
      render.tune.aerialAmt = cur.aerialAmt;
      if (render.tune.fogColor) render.tune.fogColor.setRGB(...cur.fogColor);
      if (render.tune.fogTint) render.tune.fogTint.set(...cur.fogTint);
    }
    if (context.backdrop && context.backdrop.mistMaterial) {
      context.backdrop.mistMaterial.uniforms.uColor.value.setRGB(...cur.mistColor);
    }
    if (context.backdrop && context.backdrop.riverHaloMaterial) {
      context.backdrop.riverHaloMaterial.uniforms.uGlow.value = cur.glow;
    }
    for (const p of pointLights) p.light.intensity = p.base * cur.lamps;
    // the pooled lantern lights scale as a group
    if (context.lanternPool) context.lanternPool.setFactor(cur.lamps);
    for (const g of glowMaterials) g.mat.emissiveIntensity = g.base * cur.glow;
    if (scene && scene.environmentIntensity !== undefined)
      scene.environmentIntensity = cur.envIntensity;
    render.exposure = cur.exposure;
    if (render.post) render.post.saturation = cur.saturation;
  }

  // ---- public -------------------------------------------------------------
  function set(name, instant) {
    const next = PHASES[name] ? name : "night";
    fromState = instant ? PHASES[next] : blendState();
    self.from = instant ? next : self.phase;
    self.to = next;
    self.phase = next;
    self.t = instant ? 1 : 0;
    if (instant) apply(PHASES[next], PHASES[next], 0);
  }

  // Always returns a complete phase object (safe when set() interrupts an active blend)
  function blendState() {
    if (self.t >= 1) return PHASES[self.to] || PHASES.night;
    return mixPhase(fromState, PHASES[self.to] || PHASES.night, self.t);
  }

  function update(dt) {
    // 关卡/水面/远景是在 createDayCycle 之后异步构建的，确保构建完毕后完整收齐一次。
    if (!worldReady && collectTries < 400 && collectTries++ < 400) {
      const before = skyUniforms.length + pointLights.length + glowMaterials.length;
      collect();
      const after = skyUniforms.length + pointLights.length + glowMaterials.length;
      if (after !== before || worldReady) {
        const cur = blendState();
        apply(cur, cur, 0);
      }
    }
    if (self.auto) {
      self.t += dt * self.autoSpeed;
      if (self.t >= 1) {
        const i = (ORDER.indexOf(self.to) + 1) % ORDER.length;
        fromState = PHASES[self.to];
        self.from = self.to;
        self.to = ORDER[i];
        self.phase = ORDER[i];
        self.t -= 1;
      }
      const cur = blendState();
      apply(cur, cur, 0);
      return;
    }
    if (self.t >= 1) return;
    self.t = Math.min(1, self.t + dt / BLEND_SECONDS);
    const e = self.t * self.t * (3 - 2 * self.t);
    apply(fromState, PHASES[self.to] || PHASES.night, e);
    if (self.t >= 1) {
      fromState = PHASES[self.to] || PHASES.night;
      self.phase = self.to;
    }
  }

  function cycle() {
    const i = (ORDER.indexOf(self.phase) + 1) % ORDER.length;
    const target = ORDER[i];
    set(target);
    context.events && context.events.emit && context.events.emit("daycycle:phase", { phase: target });
    return target;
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
      const phase = cycle();
      if (context.hud && context.hud.message) {
        context.hud.message(`时段切换 · ${PHASE_LABELS[phase] || phase}（F9）`, 2.2);
      }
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
