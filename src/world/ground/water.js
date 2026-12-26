import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Sphere,
  Vector2,
  Vector3,
  Vector4,
} from "../../vendor/three-r180.js";
import { SKY_COLORS, SUN_LIGHT, WORLD_BOUNDS } from "../../core/config.js";
import { Li } from "./geometry.js";

const B1 = [
  [-0.92, 0.39, 9.5, 0.06],
  [-0.75, -0.66, 5.7, 0.04],
  [-0.99, 0.12, 3.3, 0.026],
  [-0.5, 0.87, 2, 0.016],
];

const Db = [
  [-0.8, 0.6, 1.31, 0.02],
  [-0.95, -0.31, 0.83, 0.014],
  [-0.35, -0.94, 0.57, 0.01],
  [-0.6, 0.8, 0.39, 0.007],
  [-1, 0.05, 0.27, 0.005],
  [0.3, 0.95, 0.47, 0.006],
  [-0.86, -0.51, 0.21, 0.0035],
];

for (const i of B1.concat(Db)) {
  const e = Math.hypot(i[0], i[1]);
  ((i[0] /= e),
    (i[1] /= e),
    (i[4] = (2 * Math.PI) / i[2]),
    (i[5] = Math.sqrt(9.81 * i[4])));
}

const fi = (i) => (Number.isInteger(i) ? i.toFixed(1) : i.toFixed(5));

function Lb(i, e, t) {
  let n = 1 - MathUtils.smoothstep(Math.hypot(i - 30, e), 50, 220),
    s = 0;
  for (const o of B1)
    s += o[3] * Math.sin(o[4] * (o[0] * i + o[1] * e) - o[5] * t);
  return WORLD_BOUNDS.seaY + s * n;
}

const CR = B1.map(
  (i) =>
    `  { float ph = ${fi(i[4])} * dot(vec2(${fi(i[0])}, ${fi(i[1])}), swp.xz) - ${fi(i[5])} * uTime; sdisp.y += ${fi(i[3])} * sin(ph); sdisp.xz += vec2(${fi(i[0])}, ${fi(i[1])}) * (${fi(i[3] * 0.6)} * cos(ph)); }`,
).join(`
`);

const PR = B1.map(
  (i) =>
    `  slopeA += vec2(${fi(i[0])}, ${fi(i[1])}) * (${fi(i[3] * i[4])} * cos(${fi(i[4])} * dot(vec2(${fi(i[0])}, ${fi(i[1])}), sxz) - ${fi(i[5])} * uTime));`,
).join(`
`);

const IR = Db.map(
  (i) =>
    `  slopeB += vec2(${fi(i[0])}, ${fi(i[1])}) * (${fi(i[3] * i[4])} * cos(${fi(i[4])} * dot(vec2(${fi(i[0])}, ${fi(i[1])}), sxz) - ${fi(i[5])} * uTime));`,
).join(`
`);

const zR = `
uniform float uTime, uRain, uReflOn, uReflLod;
uniform sampler2D uDetail, uDetailN, uRefl;
uniform vec3 uHazeA, uHazeB, uSunDirW, uZen, uHor, uHorAway;
uniform mat4 uReflMatrix;
uniform vec2 uReflScale;
varying vec3 vGWorld; varying float vSAmp;
float gRough; vec2 gNxz; float gOcc; float gSDist; float gSpark; float gFoam;
vec3 wHash3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
// 河面雨滴涟漪：每格周期随机落雨并向外扩散，34m 外淡出杜绝混叠。
vec2 wRipple(vec2 p, float t, float cell, float seed){
  vec2 q = p / cell + seed * 19.7; vec2 id = floor(q); vec2 f = fract(q);
  vec3 h0 = wHash3(id + seed);
  float tt = t * (0.58 + 0.52 * h0.x) + h0.y * 11.0;
  float cyc = floor(tt), life = fract(tt);
  vec3 h = wHash3(id + seed + cyc * 7.31);
  vec3 hc = wHash3(id.yx + cyc * 3.71 + seed * 5.0);
  float on = step(h.z, 0.22 + 0.48 * uRain);
  float rmax = mix(0.12, 0.38, h.x * h.x);
  vec2 c = mix(vec2(rmax + 0.05), vec2(0.95 - rmax), hc.xy);
  vec2 dv = (f - c) * cell; float d = length(dv);
  float r = life * rmax * cell;
  float w = 0.007 + 0.024 * life;
  float x = (d - r) / w;
  float ring = x * exp(-x * x) * 2.1;
  float amp = 1.0 - life; amp = amp * amp * on * mix(0.35, 1.0, h.y) * smoothstep(0.0, 0.07, life);
  return (dv / max(d, 1e-4)) * ring * amp;
}
`;

const DR = `
{
  vec2 sxz = vGWorld.xz;
  float sd = length(cameraPosition - vGWorld); gSDist = sd;
  // ---- 河道: the canal runs x 16.35..30.15, centre 23.25, half width 6.9.
  // Open-channel flow: fastest on the centre line, near zero against the walls.
  float mid = 23.25, halfW = 6.9;
  float uu = clamp((sxz.x - mid) / halfW, -1.0, 1.0);
  float speed = 0.28 + 0.72 * (1.0 - uu * uu);
  float dz = -sxz.y;                                  // downstream coordinate (-z)
  float ft = uTime * (0.85 + 1.45 * speed);
  // the arch throat squeezes the section, so the current picks up under the bridge
  float underArch = (1.0 - smoothstep(5.4, 7.3, abs(sxz.x - mid))) * (1.0 - smoothstep(3.0, 5.4, abs(sxz.y)));
  ft += underArch * uTime * 1.35;
  float nearB = 1.0 - smoothstep(25.0, 110.0, sd);
  // three scrolling layers, stretched along the flow: slow broad swell, mid
  // chop, and a fast fine layer that only shows near the camera
  // 三个尺度互不整除，且尽量接近各向同性 —— 原来是 0.40/0.185、0.145/0.072、
  // 1.35/0.66，全部 2:1 拉伸又互为整数比，叠起来在 15 m 内就能看出"贴图铺了几遍"，
  // 中景读成一圈圈同心环（像瓦楞纸）。现在 1.21 / 0.87 / 1.17，反向各一档。
  vec2 uvA = vec2(sxz.x * 0.26, dz * 0.215) + vec2(0.0, -ft * 0.40);
  vec2 uvB = vec2(sxz.x * 0.115, dz * 0.132) + vec2(0.0, -ft * 0.22);
  vec2 uvC = vec2(sxz.x * 1.90, dz * 1.62) + vec2(0.0, -ft * 0.92);
  vec2 nA = texture2D(uDetailN, uvA).ba - 0.5;
  vec2 nB = texture2D(uDetailN, uvB).ba - 0.5;
  vec2 nC = texture2D(uDetailN, uvC).ba - 0.5;
  // 同一张法线图再取一次、整体转 31°，两层的环纹朝向不同，叠起来就被打散成湍流；
  // 不转的话中景永远是一圈圈同心环 —— 那张程序化法线本身带环形特征，改 UV 比例治不了。
  mat2 ROT31 = mat2(0.857, 0.515, -0.515, 0.857);
  vec2 nB2 = texture2D(uDetailN, ROT31 * uvB).ba - 0.5;
  // Tangent slopes, not displacements. They were 0.15 / 0.42+0.30 / 0.10 / 0.24,
  // i.e. up to ~26 degrees of ripple, which against a 0.035-roughness mirror turned
  // every grazing view of the canal into hard red-black bands — it read as
  // corrugated iron, not water. Real ripples at this scale are a few degrees.
  // nA 这张程序化法线本身带环形特征（uRain=0 时环纹依旧），大尺度上它就是一圈圈同心弧。
  // 把它的权重压到很低，靠 B 的两层旋转采样 + 下面的谐波涌浪撑住水面。
  // 大尺度交给解析谐波（真方向浪、无平铺），法线贴图只留一点点细碎。
  vec2 slopeA = vec2(nA.x * 0.026, nA.y * 0.036 + (nB.y + nB2.y) * 0.034) * (0.55 + 0.85 * speed);
  // 河道保留细腻方向谐波；镇外远海按距离平滑收束，彻底消除俯瞰时远海斜向条纹摩尔纹。
  float inCanalMask = step(15.5, sxz.x) * step(sxz.x, 31.2) * (1.0 - smoothstep(45.0, 52.0, abs(sxz.y)));
  float farFade = mix(1.0 - smoothstep(26.0, 88.0, sd), 1.0 - 0.88 * smoothstep(38.0, 130.0, sd), inCanalMask);
  slopeA += vec2(
    0.030 * cos(dz * 0.95 + sxz.x * 0.25 + uTime * 1.35),
    0.040 * cos(sxz.x * 0.65 - dz * 0.19 + uTime * 1.75)
  ) * farFade;
  slopeA += vec2(
    0.018 * cos(dz * 1.8 - sxz.x * 0.43 + uTime * 2.35),
    0.022 * cos(sxz.x * 1.2 + dz * 0.35 + uTime * 2.95)
  ) * nearB * mix(0.32, 1.0, inCanalMask);
  vec2 slopeB = vec2(nC.x * 0.052, nC.y * 0.12) * nearB;
  // 远海：uDetailN 那张带环形特征的贴图在掠射角下仍读成一圈圈弧纹。
  // 50 m 外把整层法线扰动压掉，远海归于平静（雾本来就盖住了）。
  float nFade = 1.0 - 0.96 * smoothstep(48.0, 200.0, sd);
  gNxz = (slopeA + slopeB) * nFade;
  // a swell that travels downstream, so the surface reads as moving water even
  // when the camera is still
  // nB 是那张带环形特征的程序化法线；把它乘 4.0 塞进 sin 的相位，等于让涌浪每跨过
  // 一道环就整周期翻转一次 —— swell 再驱动 sheen / gOcc / gRough / gSpark，
  // 最终在水面上画出一圈圈同心等高线。这就是"同心环"的真凶。
  // 远处的涌浪会变成一道道平行明暗带（swell 驱动 sheen/gOcc/gSpark，而这一段在
  // 80m 外仍占满屏）；按距离把振幅收回 0.5，中远景就只剩均匀水色。
  float swellFade = 1.0 - smoothstep(65.0, 220.0, sd);
  float swell = mix(0.5, sin(dz * 0.62 + uTime * (1.1 + 1.6 * speed) + nB.y * 0.35) * 0.5 + 0.5, swellFade);
  gNxz.y += (swell - 0.5) * 0.02;
  // 近景河面雨滴涟漪：两层错相扩散环，在倒影与灯影上激起真实雨晕
  float ripFade = (1.0 - smoothstep(14.0, 42.0, sd)) * (0.38 + 0.62 * uRain);
  if (ripFade > 0.005) {
    vec2 rp2 = vec2(0.8 * sxz.x - 0.6 * sxz.y, 0.6 * sxz.x + 0.8 * sxz.y);
    vec2 r1 = wRipple(sxz, uTime * 1.05, 0.92, 1.0);
    vec2 r2 = wRipple(rp2, uTime * 0.88, 1.38, 2.0);
    gNxz += (r1 + vec2(0.8 * r2.x + 0.6 * r2.y, -0.6 * r2.x + 0.8 * r2.y) * 0.85) * ripFade * 0.34;
  }
  // ---- foam: bank line, pier wakes, and streaks in the throat
  vec4 fn = texture2D(uDetail, vec2(sxz.x * 0.17, dz * 0.075) + vec2(0.0, -ft * 0.30));
  vec4 fn2 = texture2D(uDetail, vec2(sxz.x * 0.052, dz * 0.016) + vec2(0.0, -ft * 0.10));
  // 河道内（x ∈ 16.35..30.15 且 |z| <= 47）按两侧驳岸算离岸距；镇外开阔水域按东岸岛沿算 2D 离岸距。
  float inCanalZ = 1.0 - smoothstep(45.5, 49.5, abs(sxz.y));
  float inCanal = step(15.8, sxz.x) * step(sxz.x, 30.8) * inCanalZ;
  float outerDist = sxz.x >= 30.8
    ? length(max(vec2(sxz.x - 54.0, abs(sxz.y) - 48.0), vec2(0.0)))
    : max(abs(sxz.y) - 48.0, 0.0);
  float dEdge = mix(outerDist, max(min(sxz.x - 16.35, 30.15 - sxz.x), 0.0), inCanal);
  float bankW = 0.15 + fn2.g * 0.34;
  float bank = 1.0 - smoothstep(0.0, bankW, dEdge);
  float pierD = min(length(sxz - vec2(17.7, 0.9)), length(sxz - vec2(28.8, 0.9)));
  float wake = (1.0 - smoothstep(0.0, 2.4, pierD)) * smoothstep(0.36, 0.74, fn.g) * inCanalZ;
  float streak = smoothstep(0.54, 0.86, fn2.g * 0.55 + fn.r * 0.6) * underArch;
  float foam = clamp(
    bank * smoothstep(0.32, 0.74, fn.r * 0.6 + fn2.g * 0.5 + bank * 0.28) * 0.72 + wake * 0.78 + streak * 0.7,
    0.0, 1.0) * smoothstep(2.2, 0.15, dEdge) * (inCanal + (1.0 - inCanal) * 0.35);
  float scum = (1.0 - smoothstep(0.0, 2.8, dEdge)) * smoothstep(0.45, 0.75, fn2.g) * smoothstep(3.0, 0.8, dEdge) * inCanal;
  // 江南深碧黛水：河心深幽黛绿，贴岸浅水微暖青石底色，拱桥洞下自然沉暗。
  float shallow = (1.0 - smoothstep(0.0, 2.4, dEdge)) * inCanal;
  vec3 alb = mix(vec3(0.004, 0.017, 0.021), vec3(0.011, 0.029, 0.028), shallow * 0.70);
  alb = mix(alb, vec3(0.018, 0.030, 0.025), scum * 0.45);
  alb = mix(alb, vec3(0.32, 0.37, 0.39), foam * 0.72);
  diffuseColor.rgb *= alb;
  float sheen = (0.5 + 0.5 * swell) * (0.30 + 0.70 * speed);
  diffuseColor.rgb *= 1.0 + sheen * 0.55;
  gFoam = foam;
  gRough = mix(mix(0.044, 0.095, smoothstep(14.0, 320.0, sd)), 0.48, max(foam, scum * 0.3));
  gNxz *= 1.0 - foam * 0.50;
  float archShade = mix(1.0, 0.44, underArch);
  gOcc = mix(0.46, 1.0, smoothstep(0.0, 4.5, dEdge)) * mix(0.90, 1.05, swell) * archShade;
  gSpark = mix(0.68, 1.25, swell) * mix(1.0, 0.70, foam);
}
`;

const LR = `
{
  vec3 sdir = normalize(vGWorld - cameraPosition);
  // 和 sky.js 的 horizonColor(d) 用同一套公式（同一组 uHor/uHorAway、同样的 1.15/1.25/1.9
  // 抬升和地平雾带），远海水面才会和天空无缝接上；以前是 *0.85 / *0.8 的近似色，水天之间
  // 会切出一条硬直线。
  float ts = clamp(dot(normalize(sdir.xz + vec2(1e-5)), normalize(uSunDirW.xz)) * 0.5 + 0.5, 0.0, 1.0);
  vec3 hz = mix(uHorAway, uHorAway * 1.15 + vec3(0.010, 0.014, 0.020), smoothstep(0.15, 0.8, ts));
  hz = mix(hz, uHor * vec3(1.25, 1.18, 1.12), pow(ts, 5.0));
  hz = mix(hz, uHor * vec3(1.9, 1.75, 1.6), pow(ts, 22.0));
  hz += vec3(0.050, 0.036, 0.024) * (1.0 - 0.7 * ts);
  outgoingLight = mix(outgoingLight, hz, smoothstep(220.0, 860.0, gSDist));
}
`;

function gv(i, e, t, n, s) {
  let o = [i],
    r = i,
    a = t;
  for (; r < e - 0.001;)
    ((r = Math.min(e, r + a)), o.push(r), (a = Math.min(s, a * n)));
  return o;
}

function clampZ(arr) {
  const Z = 47;
  const out = arr.filter((v) => v >= -Z && v <= Z);
  if (out[0] > -Z) out.unshift(-Z);
  if (out[out.length - 1] < Z) out.push(Z);
  // 远端补两段低面数延伸带（~480 三角），避免俯瞰时河道在 z=±47 处露出一刀切边界。
  return [-520, -160, ...out, 160, 520];
}

function kb(i, e) {
  const ZFAR = 47;
  let t = WORLD_BOUNDS.seaY,
    // 240 段是为压制掠射角插值条带才加上去的；环纹真因是 uDetail 泡沫之后（见第 23 轮），
    // 这里退回 150 段：省约 6 万三角形，且该密度下条带已不可辨。
    n = gv(16.35, 2000, 0.75, 1.045, 170),
    s = gv(48, 2000, 0.9, 1.085, 140),
    r = clampZ(
      s
        .map((M) => -M)
        .reverse()
        .concat(gv(-48 + 0.9, 48 - 0.9, 0.9, 1, 0.42), s.slice(0)),
    ),
    a = n.length,
    l = r.length,
    c = 12,
    u = new Float32Array((a * l + c) * 3),
    h = [],
    f = 0;
  for (let M = 0; M < l; M++)
    for (let E = 0; E < a; E++)
      ((u[f++] = n[E]), (u[f++] = t), (u[f++] = r[M]));
  for (let M = 0; M < l - 1; M++)
    for (let E = 0; E < a - 1; E++) {
      const w = M * a + E,
        S = w + 1,
        z = w + a,
        H = z + 1;
      h.push(w, z, S, S, z, H);
    }
  const p = (M, E, w, S) => {
    const z = f / 3;
    for (const [H, O] of [
      [M, E],
      [w, E],
      [M, S],
      [w, S],
    ])
      ((u[f++] = H), (u[f++] = t), (u[f++] = O));
    h.push(z, z + 2, z + 1, z + 1, z + 2, z + 3);
  };
  p(-2000, -520, 16.35, 520);
  const d = new BufferGeometry();
  d.setAttribute("position", new BufferAttribute(u, 3));
  const v = new Float32Array(u.length);
  for (let M = 1; M < v.length; M += 3) v[M] = 1;
  (d.setAttribute("normal", new BufferAttribute(v, 3)),
    d.setIndex(h),
    (d.boundingSphere = new Sphere(new Vector3(0, t, 0), 2800)));
  const g = SKY_COLORS.horizonAway.clone().multiplyScalar(0.85),
    x = SKY_COLORS.horizon.clone().multiplyScalar(0.8),
    y = {
      uTime: {
        value: 0,
      },
      uDetail: {
        value: e.detail,
      },
      uDetailN: {
        value: e.detailN,
      },
      uHazeA: {
        value: g,
      },
      uHazeB: {
        value: x,
      },
      uSunDirW: {
        value: SUN_LIGHT.dir.clone(),
      },
      // 远海的地平线要和天空完全同色，否则水天交界会切出一条硬直线。
      // 这三个 uniform 名字必须叫 uZen/uHor/uHorAway —— daycycle.js 就是靠它们
      // 把水面的雾色跟着昼夜一起换的。
      uZen: { value: SKY_COLORS.zenith.clone() },
      uHor: { value: SKY_COLORS.horizon.clone() },
      uHorAway: { value: SKY_COLORS.horizonAway.clone() },
      // 复用地面湿反射缓冲（0 额外 draw call），让河道实时倒映水榭、拱桥、宫灯与流云。
      uRain: (e.reflUniforms && e.reflUniforms.uRain) || { value: 0.6 },
      uRefl: (e.reflUniforms && e.reflUniforms.uRefl) || { value: e.black },
      uReflOn: (e.reflUniforms && e.reflUniforms.uReflOn) || { value: 0 },
      uReflLod: (e.reflUniforms && e.reflUniforms.uReflLod) || { value: 0 },
      uReflMatrix: (e.reflUniforms && e.reflUniforms.uReflMatrix) || { value: new Matrix4() },
      uReflScale: (e.reflUniforms && e.reflUniforms.uReflScale) || { value: new Vector2(0.5, 0.5) },
    },
    b = new MeshStandardMaterial({
      color: 16777215,
      roughness: 0.1,
      metalness: 0,
    });
  ((b.name = "sea"),
    (b.userData.dayUniforms = y),
    (b.onBeforeCompile = (M) => {
      (Object.assign(M.uniforms, y),
        (M.vertexShader =
          `uniform float uTime; varying vec3 vGWorld; varying float vSAmp;
` +
          M.vertexShader.replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
  vec3 swp = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vSAmp = 1.0 - smoothstep(50.0, 220.0, distance(swp.xz, vec2(30.2, 0.0)));
  vec3 sdisp = vec3(0.0);
${CR}
  transformed += sdisp * vSAmp;
  vGWorld = swp;`,
          )),
        (M.fragmentShader = M.fragmentShader
          .replace(
            "#include <common>",
            `#include <common>
` + zR,
          )
          .replace("#include <map_fragment>", DR)
          .replace(
            "#include <roughnessmap_fragment>",
            "float roughnessFactor = gRough;",
          )
          .replace(
            "#include <normal_fragment_maps>",
            `#include <normal_fragment_maps>
  normal = normalize(mat3(viewMatrix) * normalize(vec3(-gNxz.x, 1.0, -gNxz.y)));`,
          )
          .replace(
            "#include <lights_physical_fragment>",
            `#include <lights_physical_fragment>
  material.specularColor = vec3(0.085);`,
          )
          .replace(
            "#include <lights_fragment_maps>",
            `#include <lights_fragment_maps>
  {
    vec3 wV = normalize(cameraPosition - vGWorld);
    vec3 wN = normalize(vec3(-gNxz.x, 1.0, -gNxz.y));
    float NdotV = clamp(dot(wN, wV), 0.0, 1.0);
    // 物理 Schlick Fresnel：直视河面见深碧黛水，掠射角过渡为水榭/灯笼/拱桥实时倒影
    float fres = 0.045 + 0.955 * pow(1.0 - NdotV, 3.2);
    radiance *= gOcc * mix(0.24, 1.0, fres);
    iblIrradiance *= gOcc * mix(0.42, 0.85, fres);
    if (uReflOn > 0.5) {
      // 真实水面反射射线求交：反射相机以 y=0 为镜面且斜裁剪 y<0，直接投影 y=-1.6 会落进裁剪空洞；
      // 沿水面真实反射光线 wR 追至建筑/水榭/拱桥/灯笼典型受光高度 hRef（0.25~1.45m）再投进 uReflMatrix，
      // 0 额外 draw call 让整座朱柱水榭、石拱桥与暖灯清晰倒映并随波轻漾。
      vec3 wR = vec3(-wV.x, max(wV.y, 0.05), -wV.z);
      float hRef = mix(0.28, 1.45, smoothstep(5.0, 24.0, gSDist));
      float tRef = clamp((hRef - vGWorld.y) / wR.y, 0.0, 24.0);
      vec3 refPt = vGWorld + wR * tRef;
      vec4 rc = uReflMatrix * vec4(refPt, 1.0);
      vec2 ruv = rc.xy / max(rc.w, 1e-4);
      vec2 wf = normalize(-wV.xz + vec2(1e-5));
      vec2 ws = vec2(-wf.y, wf.x);
      float sinE = clamp(wV.y, 0.04, 1.0);
      float rAtten = 1.0 / (1.0 + gSDist * 0.028);
      // 河波扰动：横向微抖、纵向拉出宫灯倒影光柱
      vec2 tilt = vec2(dot(gNxz, ws) * sinE * 0.85, dot(gNxz, wf) * 1.55) * rAtten;
      tilt = clamp(tilt, vec2(-0.085), vec2(0.085));
      vec2 uv0 = clamp(ruv + tilt * uReflScale, vec2(0.003), vec2(0.997));
      float lod = mix(0.25, 2.2, smoothstep(10.0, 95.0, gSDist)) + uReflLod;
      vec2 st = vec2(0.0, 0.015 + (1.0 - NdotV) * 0.022);
      vec3 pr = textureLod(uRefl, uv0, lod).rgb * 0.56
              + textureLod(uRefl, clamp(uv0 + st, vec2(0.003), vec2(0.997)), lod + 0.45).rgb * 0.22
              + textureLod(uRefl, clamp(uv0 - st * 0.65, vec2(0.003), vec2(0.997)), lod + 0.45).rgb * 0.22;
      pr = min(pr, vec3(44.0));
      float inEdge = smoothstep(0.0, 0.05, min(min(uv0.x, 1.0 - uv0.x), min(uv0.y, 1.0 - uv0.y))) * step(0.01, rc.w);
      float distFade = 1.0 - smoothstep(62.0, 155.0, gSDist);
      float pw = uReflOn * inEdge * distFade * (1.0 - gFoam * 0.82) * mix(0.46, 0.96, fres);
      radiance = mix(radiance, pr * gOcc, pw);
    }
  }`,
          )
          .replace(
            "#include <lights_fragment_end>",
            `#include <lights_fragment_end>
  { // sun glitter: strongest along the sun's azimuth, calmer to the sides; broken by swell and cat's paws
    vec3 sv = normalize(vGWorld - cameraPosition);
    float az = max(dot(normalize(sv.xz + vec2(1e-5)), normalize(uSunDirW.xz)), 0.0);
    // 高光上限 40.0 太狠：法线上几度起伏就会被放大成一圈圈同心的亮带（就是那道
  // "同心环"）。压到 4.0，水面高光变成一片柔和的亮，而不是等高线。
  reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(4.0)) * gSpark * mix(0.3, 1.0, az * az * az);
  }`,
          )
          .replace(
            "#include <opaque_fragment>",
            LR +
              `
#include <opaque_fragment>`,
          )));
    }),
    (b.customProgramCacheKey = () => "saltline-sea-2"));
  const m = new Mesh(d, b);
  ((m.name = "sea"),
    (m.receiveShadow = !0),
    (m.castShadow = !1),
    (m.frustumCulled = !1),
    (m.matrixAutoUpdate = !1));
  const A = new MeshStandardMaterial({
      color: 724238,
      roughness: 0.55,
      metalness: 0,
    }),
    _ = new Mesh(
      new PlaneGeometry(96, 4.4)
        .rotateY(Math.PI / 2)
        .translate(29.88, -2.18, 0),
      A,
    );
  return (
    (_.name = "quaySkirt"),
    (_.receiveShadow = !0),
    (_.matrixAutoUpdate = !1),
    {
      mesh: m,
      skirt: _,
      uniforms: y,
      material: b,
    }
  );
}

const Ub = `
uniform vec3 uBoxMin[4]; uniform vec3 uBoxMax[4];
bool wInside(vec3 p){
  for (int i = 0; i < 4; i++) { if (all(greaterThan(p, uBoxMin[i])) && all(lessThan(p, uBoxMax[i]))) return true; }
  return false;
}
float wPhase(float c){ float g = 0.72; return (1.0 - g * g) / (12.566 * pow(1.0 + g * g - 2.0 * g * c, 1.5)); }
`;

const kR = `
uniform float uTime, uRain, uPix, uDrip; uniform vec3 uVel, uBox, uSunDir, uSunCol, uAmb;
attribute vec4 aSeed;
varying vec3 vCol; varying float vA; varying vec2 vUv;
${Ub}
uniform vec4 uSky[8];   // roof openings (x, z, half w, half d): rain falls through these into the shed
bool wSky(vec3 p){
  for (int i = 0; i < 8; i++) { if (abs(p.x - uSky[i].x) < uSky[i].z && abs(p.z - uSky[i].y) < uSky[i].w) return true; }
  return false;
}
void main(){
  vUv = position.xy;
  float sp = 0.82 + 0.36 * aSeed.w;
  vec3 vel = uVel * sp;
  vec3 p; float len; float kill = 0.0;
  if (aSeed.w < 0.0) {                       // eave drip line (shed south eave), free-fall from 7 m
    float T = 1.19; float t = fract(uTime / T * (0.9 + 0.2 * aSeed.y) + aSeed.z) * T;
    p = vec3(mix(-16.0, 12.0, aSeed.x), 7.0 - 4.9 * t * t, -10.72 + 0.05 * sin(aSeed.x * 911.0));
    vel = vec3(0.0, -9.81 * t - 0.3, 0.0); len = 0.022 * length(vel) + 0.03;
    kill = 1.0 - uDrip;
    if (fract(aSeed.x * 37.7) > 0.55 + 0.45 * uRain) kill = 1.0;
  } else {
    p = aSeed.xyz * uBox + vel * uTime;
    p = mod(p - cameraPosition + 0.5 * uBox, uBox) - 0.5 * uBox + cameraPosition;
    len = 0.03 * length(vel);
    if (fract(aSeed.w * 7.13 + aSeed.x) > uRain) kill = 1.0;
    if (wInside(p) && !wSky(p)) kill = 1.0;
  }
  if (p.y < (p.x > 30.2 ? -1.6 : 0.0)) kill = 1.0;
  vec3 dir = normalize(vel);
  vec3 toP = p - cameraPosition; float dist = length(toP);
  vec3 side = normalize(cross(dir, toP));
  float w0 = 0.005 + 0.004 * fract(aSeed.w * 3.7);
  float w = max(w0, dist * uPix * 0.75);
  vec3 wp = p + dir * (len * (position.y - 0.5)) + side * (w * position.x);
  float a = (w0 / w) * smoothstep(0.7, 2.6, dist) * (1.0 - smoothstep(0.38, 0.5, dist / uBox.x));
  float c = dot(toP / max(dist, 1e-3), uSunDir);
  vCol = uAmb + uSunCol * wPhase(c);
  vA = a * (0.55 + 0.45 * fract(aSeed.w * 13.3));
  gl_Position = kill > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const FR = `
varying vec3 vCol; varying float vA; varying vec2 vUv;
void main(){
  float x = 1.0 - abs(vUv.x) * 2.0;
  float e = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
  gl_FragColor = vec4(vCol, vA * x * e);
}`;

const UR = `
uniform float uTime, uRain; uniform vec3 uSunDir, uSunCol, uAmb, uMaskRect; uniform sampler2D uMask;
attribute vec4 aSeed;
varying vec3 vCol; varying float vA; varying vec2 vUv; varying float vLife;
${Ub}
vec2 sHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
void main(){
  vUv = position.xy;
  float period = 0.26 + 0.14 * aSeed.z;
  float tt = uTime / period + aSeed.w * 10.0; float cyc = floor(tt); float life = fract(tt);
  vec2 r = sHash(aSeed.xy * 91.7 + cyc * 0.371);
  vec2 rr = r - 0.5; rr *= 0.35 + 1.3 * abs(rr);                    // denser near the player
  vec2 snap = floor(cameraPosition.xz / 4.0) * 4.0;
  vec3 p = vec3(snap.x + rr.x * 30.0, 0.0, snap.y + rr.y * 30.0);
  float kill = 0.0;
  vec2 muv = (p.xz - uMaskRect.xy) * uMaskRect.z;
  float inM = step(0.0, muv.x) * step(muv.x, 1.0) * step(0.0, muv.y) * step(muv.y, 1.0);
  float pud = step(textureLod(uMask, muv, 0.0).r, 0.49) * inM;
  float k = fract(aSeed.w * 5.3 + cyc * 0.17);
  if (pud < 0.5 && k > 0.3) kill = 1.0;
  if (k > 0.2 + 0.8 * uRain) kill = 1.0;
  if (p.x > 30.1 || wInside(p + vec3(0.0, 0.2, 0.0))) kill = 1.0;
  float sz = mix(0.04, 0.08, aSeed.z) * mix(0.65, 1.0, pud);
  float wd = sz * (0.7 + 1.5 * life), ht = sz * (0.4 + 1.3 * sin(life * 3.14159));
  vec3 toP = p - cameraPosition; float dist = length(toP);
  vec3 side = normalize(vec3(toP.z, 0.0, -toP.x));
  vec3 wp = p + side * (wd * position.x * 2.0) + vec3(0.0, ht * position.y + 0.004, 0.0);
  float c = dot(toP / max(dist, 1e-3), uSunDir);
  vCol = uAmb * 1.4 + uSunCol * wPhase(c) * 0.8;
  vA = (1.0 - life) * (1.0 - smoothstep(11.0, 15.0, dist)) * mix(0.5, 1.0, pud);
  vLife = life;
  gl_Position = kill > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const NR = `
varying vec3 vCol; varying float vA; varying vec2 vUv; varying float vLife;
void main(){
  float x = vUv.x * 2.0, y = vUv.y;
  // little crown: a rim arc that opens outward, plus a few thrown droplets
  float dome = smoothstep(1.0, 0.25, length(vec2(x * 1.15, y * 1.5)));
  float crown = dome * (0.35 + 0.65 * smoothstep(0.25, 0.75, length(vec2(x, y * 1.4))));
  float core = smoothstep(0.5, 0.0, length(vec2(x * 1.6, (y - 0.25) * 1.6))) * (1.0 - vLife);
  float dots = smoothstep(0.16, 0.05, length(vec2(abs(x) - 0.75, y - 0.82))) + smoothstep(0.14, 0.04, length(vec2(x - 0.2, y - 0.93)));
  float a = clamp(crown * 0.5 + core * 0.8 + dots * 0.0, 0.0, 1.0) * vA * 0.6;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol, a);
}`;

function Fb(i, e, t) {
  const n = new InstancedBufferGeometry();
  (n.setAttribute(
    "position",
    new BufferAttribute(
      new Float32Array([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0]),
      3,
    ),
  ),
    n.setIndex([0, 1, 2, 2, 1, 3]));
  const s = new Float32Array((i + e) * 4);
  for (let o = 0; o < (i + e) * 4; o++) s[o] = t();
  for (let o = i; o < i + e; o++) s[o * 4 + 3] = -1;
  return (
    n.setAttribute("aSeed", new InstancedBufferAttribute(s, 4)),
    (n.instanceCount = i + e),
    (n.boundingSphere = new Sphere(new Vector3(), 1e5)),
    n
  );
}

function Nb(i, e) {
  const t = i.rng && i.rng.fork ? i.rng.fork() : Math.random,
    n = Math.max(0.15, i.quality.rain || 0.5),
    s = Math.round(9e3 * n),
    o = 260,
    r = Math.round(900 * n),
    a = [0, 1, 2, 3].map(() => new Vector3()),
    l = [0, 1, 2, 3].map(() => new Vector3()),
    c = SUN_LIGHT.color.clone().multiplyScalar(1.9),
    u = SKY_COLORS.fog.clone().multiplyScalar(0.15),
    h = {
      uTime: {
        value: 0,
      },
      uRain: {
        value: 0.6,
      },
      uBoxMin: {
        value: a,
      },
      uBoxMax: {
        value: l,
      },
      uSunDir: {
        value: SUN_LIGHT.dir.clone(),
      },
      uSunCol: {
        value: c,
      },
      uAmb: {
        value: u,
      },
    },
    f = [0, 1, 2, 3, 4, 5, 6, 7].map(() => new Vector4(0, 0, -1, -1)),
    p = {
      ...h,
      uSky: {
        value: f,
      },
      uPix: {
        value: 0.002,
      },
      uDrip: {
        value: 0,
      },
      uVel: {
        value: new Vector3(-2.6, -9.4, 1.1),
      },
      uBox: {
        value: new Vector3(26, 15, 26),
      },
    },
    d = new ShaderMaterial({
      uniforms: p,
      vertexShader: kR,
      fragmentShader: FR,
      transparent: !0,
      depthWrite: !1,
      blending: AdditiveBlending,
      side: DoubleSide,
      fog: !1,
    }),
    v = new Mesh(Fb(s, o, t), d);
  ((v.frustumCulled = !1),
    (v.renderOrder = 900),
    (v.name = "rain"),
    (v.matrixAutoUpdate = !1),
    (v.castShadow = v.receiveShadow = !1));
  const g = {
      ...h,
      uMask: {
        value: e.mask,
      },
      uMaskRect: {
        value: new Vector3(Li.x0, Li.z0, 1 / Li.size),
      },
    },
    x = new ShaderMaterial({
      uniforms: g,
      vertexShader: UR,
      fragmentShader: NR,
      transparent: !0,
      depthWrite: !1,
      blending: AdditiveBlending,
      side: DoubleSide,
      fog: !1,
    }),
    y = new Mesh(Fb(r, 0, t), x);
  ((y.frustumCulled = !1),
    (y.renderOrder = 890),
    (y.name = "rainSplash"),
    (y.matrixAutoUpdate = !1));
  let b = 0.6,
    m = 0.6,
    A = 22 + t() * 25,
    _ = 0,
    M = new Vector2();
  return {
    rain: v,
    splash: y,
    wind: p.uVel.value,
    setRain(w) {
      m = Math.min(1, Math.max(0, w));
    },
    get rainLevel() {
      return b;
    },
    update(w) {
      ((_ += w),
        (b += (m - b) * Math.min(1, w * 0.8)),
        (h.uTime.value = _),
        (h.uRain.value = b),
        (v.visible = y.visible = b > 0.01));
      const S = i.camera;
      if (S) {
        const O = i.render && i.render.resolution;
        (O && O.x > 8 ? M.copy(O) : i.renderer.getDrawingBufferSize(M),
          (p.uPix.value =
            (2 * Math.tan((S.fov * Math.PI) / 360)) / Math.max(1, M.y)));
      }
      const z = (i.level && i.level.interiorBoxes) || [];
      let slot = 0;
      for (let O = 0; O < z.length && slot < 4; O++) {
        const q = z[O];
        if (q && q.min && q.max) {
          a[slot].set(q.min.x - 0.15, q.min.y - 1, q.min.z - 0.15);
          l[slot].set(q.max.x + 0.15, q.max.y + 0.3, q.max.z + 0.15);
          slot++;
        }
      }
      // 空余槽位动态填充离相机最近的临街铺面外盒，让 9000 条 GPU 雨丝同样不穿进店铺室内
      const placed = (i.level && i.level.placed) || [];
      if (S && slot < 4 && placed.length) {
        const cx = S.position.x,
          cz = S.position.z;
        let b1 = null,
          d1 = 1e9,
          b2 = null,
          d2 = 1e9;
        for (let k = 0; k < placed.length; k++) {
          const pl = placed[k];
          if (!pl || pl.name !== "shophouse" || Math.abs(pl.yaw || 0) > 0.05) continue;
          const dx = pl.x - cx,
            dz = pl.z - cz,
            dd = dx * dx + dz * dz;
          if (dd < d1) {
            b2 = b1;
            d2 = d1;
            b1 = pl;
            d1 = dd;
          } else if (dd < d2) {
            b2 = pl;
            d2 = dd;
          }
        }
        for (const pl of [b1, b2]) {
          if (!pl || slot >= 4) break;
          a[slot].set(pl.x - pl.w * 0.52, -0.5, pl.z - pl.d * 0.52);
          l[slot].set(pl.x + pl.w * 0.52, pl.h + 0.2, pl.z + pl.d * 0.52);
          slot++;
        }
      }
      for (; slot < 4; slot++) {
        a[slot].set(0, 0, 0);
        l[slot].set(0, 0, 0);
      }
      p.uDrip.value = z.length ? 1 : 0;
      const H = (i.level && i.level.skylights) || [];
      for (let O = 0; O < 8; O++) {
        const q = H[O];
        q && q.w > 0
          ? f[O].set(q.x, q.z, q.w * 0.5, (q.d || q.w) * 0.5)
          : f[O].set(0, 0, -1, -1);
      }
      ((A -= w),
        A <= 0 &&
          ((A = 30 + t() * 30),
          i.events.emit("thunder", {
            intensity: 0.3 + 0.7 * t(),
          })));
    },
  };
}

export { Lb, kb, Nb };
