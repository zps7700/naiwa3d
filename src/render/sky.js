// Night-rain sky for the Yuandeng water town: moonlit cloud deck, layered
// storm clouds, distant mist band and a soft moon aureole. All procedural.
// The shader keeps the original uniform names (uSunDir/uSunCol) so the
// renderer, post processing and the water plane can share them.
import {
  BackSide,
  BoxGeometry,
  DataTexture,
  LinearFilter,
  Mesh,
  NoColorSpace,
  PMREMGenerator,
  RGBAFormat,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector3,
} from "../vendor/three-r180.js";
import { SKY_COLORS, SUN_LIGHT } from "../core/config.js";

const SKY_NOISE_GLSL = `
uniform sampler2D tNoise;
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return texture2D(tNoise, (i + f + 0.5) / 256.0).r; }
float fbm5(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.3; a *= 0.5; } return s / 0.96875; }
float fbm3(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++){ s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.3; a *= 0.5; } return s / 0.875; }
float fbm7(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 7; i++){ s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.3; a *= 0.5; } return s / 0.9921875; }
`;

const SKY_COLOR_GLSL = `
uniform vec3 uSunDir, uZen, uHor, uHorAway, uSunCol;
float skyToSun(vec3 d){ return clamp(dot(normalize(d.xz + vec2(1e-5)), normalize(uSunDir.xz)) * 0.5 + 0.5, 0.0, 1.0); }
vec3 horizonColor(vec3 d){
  float ts = skyToSun(d);
  // cool storm haze away from the break, faint warm town-glow under the moon
  vec3 c = mix(uHorAway, uHorAway * 1.15 + vec3(0.010, 0.014, 0.020), smoothstep(0.15, 0.8, ts));
  c = mix(c, uHor * vec3(1.25, 1.18, 1.12), pow(ts, 5.0));
  c = mix(c, uHor * vec3(1.9, 1.75, 1.6), pow(ts, 22.0));
  return c;
}
`;

function createNoiseTexture() {
  let e = new Uint8Array(262144),
    t = 2654435769,
    n = () => (
      (t ^= t << 13),
      (t >>>= 0),
      (t ^= t >>> 17),
      (t ^= t << 5),
      (t >>>= 0),
      t / 4294967296
    );
  for (let o = 0; o < 256 * 256; o++)
    ((e[o * 4] = n() * 256),
      (e[o * 4 + 1] = n() * 256),
      (e[o * 4 + 2] = n() * 256),
      (e[o * 4 + 3] = 255));
  const s = new DataTexture(e, 256, 256, RGBAFormat, UnsignedByteType);
  return (
    (s.wrapS = s.wrapT = RepeatWrapping),
    (s.magFilter = s.minFilter = LinearFilter),
    (s.generateMipmaps = !1),
    (s.colorSpace = NoColorSpace),
    (s.needsUpdate = !0),
    s
  );
}

const H6 = `
// YUANDENG_SKY
precision highp float;
varying vec3 vDir;
uniform float uTime, uEnv, uFlash, uMoon;
uniform vec3 uFlashDir;
${SKY_NOISE_GLSL}
${SKY_COLOR_GLSL}

void main(){
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  float mu = dot(d, uSunDir);
  float s = max(mu, 0.0);
  float ts = skyToSun(d);

  // ---- base: indigo ceiling falling to a pale steel horizon ----
  vec3 hc = horizonColor(d);
  float up = smoothstep(0.0, 0.85, h);
  vec3 col = mix(hc, uZen, pow(up, 0.66));
  // a second, warmer band just above the horizon, where the town lights sit in the haze
  col += vec3(0.050, 0.036, 0.024) * exp(-h * 26.0) * (1.0 - 0.7 * ts);

  // ---- the moon owns the sky: a wide aureole, then a tight glow ----
  col += uSunCol * (pow(s, 6.0) * 0.020 + pow(s, 40.0) * 0.085 + pow(s, 420.0) * 0.55 + pow(s, 4200.0) * 4.2);

  // ---- cloud: water-ink sheets drifting across the moon ----
  vec2 dir = d.xz / (h + 0.10);
  vec2 wind = vec2(0.0075, 0.0030) * uTime;
  vec2 q = dir * vec2(2.55, 1.85) + wind * 0.55;
  float warp = fbm3(q * 0.55 + 9.3);
  float dlow = fbm5(q + (warp - 0.5) * 1.45 + 2.0);
  vec2 q2 = dir * vec2(1.15, 0.86) + wind * 0.3 + 4.1;
  float dhigh = fbm5(q2 + (fbm3(q2 * 0.8 + 1.7) - 0.5) * 1.2);
  float cLow = smoothstep(0.50, 0.68, dlow);
  float cHigh = smoothstep(0.56, 0.78, dhigh) * 0.55;
  float cov = clamp(max(cLow, cHigh), 0.0, 1.0);
  // thin out low over the camera and open a little around the moon
  cov *= smoothstep(0.006, 0.11, h);
  float hole = smoothstep(0.955, 0.9994, mu);
  cov *= 1.0 - 0.60 * hole;

  // relief: sample the same field a step toward the moon, that difference is the slope
  vec2 sd = normalize(uSunDir.xz + vec2(1e-5));
  float densM = fbm5(q + sd * 0.26 + 2.0);
  float relief = clamp((dlow - densM) * 7.0 + 0.5, 0.0, 1.0);
  float thin = 1.0 - smoothstep(0.34, 0.72, dlow);
  // the deck is a silhouette against the sky, and its thin edges catch the moon
  vec3 darkC = col * mix(0.26, 0.62, relief);
  darkC = mix(darkC, uZen * 0.85, 0.42);
  darkC = mix(darkC, hc * 0.72, exp(-h * 4.2) * 0.7);
  vec3 litC = mix(vec3(0.105, 0.130, 0.185), uSunCol * 1.35, pow(s, 1.7));
  litC *= 0.42 + 0.78 * relief;
  vec3 cloudC = mix(darkC, litC, thin * (0.34 + 0.66 * pow(s, 1.8)) * 0.92);
  cloudC += uSunCol * pow(s, 34.0) * 2.4 * thin;
  cloudC += uSunCol * 0.06 * pow(ts, 3.0) * (1.0 - thin) * 0.6;
  // sheet lightning inside the deck (impact feedback)
  cloudC += vec3(0.42, 0.55, 0.85) * uFlash * pow(max(dot(d, uFlashDir), 0.0), 6.0) * (0.25 + 1.2 * cov);

  col = mix(col, cloudC, cov * 0.94);

  // ---- distant ink-wash Jiangnan mountain silhouettes ("远山含黛", 3 depth strata, 0 draw calls) ----
  {
    float ang = atan(d.z, d.x);
    float m0 = 0.038 + 0.068 * fbm3(vec2(ang * 1.6 + 0.5, 1.9)) + 0.018 * sin(ang * 2.0 + 0.3);
    float m1 = 0.024 + 0.052 * fbm3(vec2(ang * 2.4 + 1.8, 4.1)) + 0.014 * sin(ang * 3.0 + 0.9);
    float m2 = 0.012 + 0.032 * fbm3(vec2(ang * 4.1 - 2.3, 8.2)) + 0.008 * cos(ang * 5.0 - 1.1);
    float baseFade = smoothstep(0.0, 0.013, h);
    float r0 = (1.0 - smoothstep(m0 - 0.0045, m0 + 0.0045, h)) * baseFade;
    float r1 = (1.0 - smoothstep(m1 - 0.0038, m1 + 0.0038, h)) * baseFade;
    float r2 = (1.0 - smoothstep(m2 - 0.0028, m2 + 0.0028, h)) * baseFade;
    float envScale = 1.0 - uEnv * 0.55;
    vec3 ink0 = mix(hc * 0.72, uZen * 0.92, 0.32);
    vec3 ink1 = mix(hc * 0.50, uZen * 0.76, 0.44);
    vec3 ink2 = mix(hc * 0.28, uZen * 0.54, 0.54);
    col = mix(col, ink0, r0 * 0.66 * envScale);
    col = mix(col, ink1, r1 * 0.78 * envScale);
    col = mix(col, ink2, r2 * 0.86 * envScale);
  }

  // ---- river mist: a soft band hugging the horizon, thicker below ----
  float mist = exp(-h * 8.5);
  col = mix(col, hc * 1.04 + vec3(0.030, 0.026, 0.020), mist * 0.55);

  // ---- the moon itself, veiled by the sheets ----
  // uMoon scales the disc + aureole so the day cycle can take the moon out of
  // the sky at dawn and put it back at dusk.
  float veil = 1.0 - cov * 0.72;
  float disc = smoothstep(0.99988, 0.999955, mu);
  vec3 moonV = vec3(1.0, 0.972, 0.90);
  col += moonV * disc * 9.0 * veil * uMoon * (1.0 - uEnv);
  col += moonV * pow(s, 5200.0) * 2.2 * veil * uMoon * (1.0 - uEnv);

  // ---- below the horizon: fog over water, lit from the town ----
  // 地平线处必须和上半球连续：d.y=0 时上半球是 hc + 暖雾带 + 月亮光晕，
  // 原来这里直接跳成 hc*0.86 + 0.02，水天之间就切出一条硬直线（远海尽头更明显）。
  if (d.y < 0.0) {
    float t = clamp(-d.y * 4.0, 0.0, 1.0);
    vec3 low = mix(hc * 0.86 + vec3(0.020, 0.018, 0.016), vec3(0.012, 0.016, 0.022), uEnv);
    low += vec3(0.050, 0.034, 0.022) * exp(d.y * 7.0);
    low += uSunCol * pow(s, 40.0) * 0.35;
    vec3 seam = hc + vec3(0.050, 0.036, 0.024) * (1.0 - 0.7 * ts) + uSunCol * pow(s, 40.0) * 0.7;
    col = mix(seam, low, smoothstep(0.0, 1.0, t));
  }
  col = mix(col, min(col, vec3(6.0)), uEnv);
  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
}`;

const V6 = `
varying vec3 vDir;
void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }`;

function W6(i) {
  return {
    tNoise: {
      value: i,
    },
    uTime: {
      value: 0,
    },
    uEnv: {
      value: 0,
    },
    uFlash: {
      value: 0,
    },
    uFlashDir: {
      value: new Vector3(-0.5, 0.5, -0.7).normalize(),
    },
    uSunDir: {
      value: SUN_LIGHT.dir.clone(),
    },
    uZen: {
      value: SKY_COLORS.zenith.clone(),
    },
    uHor: {
      value: SKY_COLORS.horizon.clone(),
    },
    uHorAway: {
      value: SKY_COLORS.horizonAway.clone(),
    },
    uSunCol: {
      value: SUN_LIGHT.color.clone(),
    },
    uMoon: {
      value: 1,
    },
  };
}

function Hy(i) {
  const e = new ShaderMaterial({
      name: "yuandeng-sky",
      side: BackSide,
      depthWrite: !1,
      depthTest: !0,
      fog: !1,
      toneMapped: !1,
      uniforms: W6(i),
      vertexShader: V6,
      fragmentShader: H6,
    }),
    t = new BoxGeometry(2, 2, 2),
    n = new Mesh(t, e);
  return (
    (n.name = "sky"),
    (n.frustumCulled = !1),
    (n.renderOrder = -1e3),
    (n.castShadow = !1),
    (n.receiveShadow = !1),
    (n.matrixAutoUpdate = !1),
    {
      mesh: n,
      material: e,
      geometry: t,
    }
  );
}

function Vy(i, e) {
  const t = new PMREMGenerator(i),
    n = e.material.clone();
  ((n.uniforms.tNoise.value = e.material.uniforms.tNoise.value),
    (n.uniforms.uEnv.value = 1));
  const s = new Scene(),
    o = new Mesh(e.geometry, n);
  ((o.frustumCulled = !1), s.add(o));
  const r = t.fromScene(s, 0, 0.1, 100);
  return (n.dispose(), t.dispose(), r);
}

export { createNoiseTexture, Hy, Vy, SKY_NOISE_GLSL, SKY_COLOR_GLSL };
