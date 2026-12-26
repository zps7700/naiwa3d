import {
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  RGBAFormat,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from "../../vendor/three-r180.js";
import { mergeGeometryParts } from "../../core/geometry.js";
import { Li, fa } from "./geometry.js";

const TR = `
uniform float uTime, uRain, uWetG, uReflOn, uReflLod, uMarkRes, uMaskRes;
uniform sampler2D uMask, uMarks, uDetail, uDetailN, uRefl;
uniform vec3 uMaskRect; uniform vec4 uMarkRect; uniform mat4 uReflMatrix; uniform vec2 uReflScale;
varying vec3 vGWorld;
float gRough; vec2 gNxz; float gPuddle; float gWet; float gFilm; float gSoak;
vec3 gHash3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float gH1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float gVN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gH1(i), gH1(i + vec2(1.0, 0.0)), f.x), mix(gH1(i + vec2(0.0, 1.0)), gH1(i + vec2(1.0, 1.0)), f.x), f.y); }
// 4-tap B-spline bicubic of the base level: no texel edge of a data map can ever show, however close the camera is
vec4 gBicubic(sampler2D t, vec2 uv, float res){
  vec2 p = uv * res - 0.5; vec2 i = floor(p); vec2 f = p - i; vec2 f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec2 w2 = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0, w3 = f3 / 6.0;
  vec2 g0 = w0 + w1, g1 = w2 + w3;
  vec2 h0 = (i + w1 / g0 - 0.5) / res, h1 = (i + w3 / g1 + 1.5) / res;
  return (textureLod(t, vec2(h0.x, h0.y), 0.0) * g0.x + textureLod(t, vec2(h1.x, h0.y), 0.0) * g1.x) * g0.y
       + (textureLod(t, vec2(h0.x, h1.y), 0.0) * g0.x + textureLod(t, vec2(h1.x, h1.y), 0.0) * g1.x) * g1.y;
}
// one sparse layer of rain rings: every cell gets a new drop (position, size, strength) each cycle, thin soft crest
// that fades as it expands. Returns a slope (xz) contribution.
vec2 gRipple(vec2 p, float t, float cell, float seed){
  vec2 q = p / cell + seed * 17.3; vec2 id = floor(q); vec2 f = fract(q);
  vec3 h0 = gHash3(id + seed);
  float tt = t * (0.5 + 0.55 * h0.x) + h0.y * 9.0;
  float cyc = floor(tt), life = fract(tt);
  vec3 h = gHash3(id + seed + cyc * 7.31);
  vec3 hc = gHash3(id.yx + cyc * 3.71 + seed * 5.0);
  float on = step(h.z, 0.16 + 0.5 * uRain);
  float rmax = mix(0.1, 0.36, h.x * h.x);
  vec2 c = mix(vec2(rmax + 0.05), vec2(0.95 - rmax), hc.xy);
  vec2 dv = (f - c) * cell; float d = length(dv);
  float r = life * rmax * cell;
  float w = 0.005 + 0.02 * life;
  float x = (d - r) / w;
  float ring = x * exp(-x * x) * 2.3;
  float amp = 1.0 - life; amp = amp * amp * on * mix(0.3, 1.0, h.y) * smoothstep(0.0, 0.06, life);
  return (dv / max(d, 1e-4)) * ring * amp;
}
`;

const AR = `
{
  vec2 gxz = vGWorld.xz;
  float gDist = length(cameraPosition - vGWorld);

  // ---- large-scale wetness / puddle masks (shared with the old apron) ----
  vec2 muv = (gxz - uMaskRect.xy) * uMaskRect.z;
  float mIn = smoothstep(0.0, 0.05, min(min(muv.x, 1.0 - muv.x), min(muv.y, 1.0 - muv.y)));
  vec4 mk = mix(vec4(0.66, 0.5, 0.0, 0.5), gBicubic(uMask, muv, uMaskRes), mIn);
  vec4 d1 = texture2D(uDetail, gxz * 0.21);
  vec4 d2 = texture2D(uDetail, gxz * 1.37 + 0.37);
  vec4 n1 = texture2D(uDetailN, gxz * 1.37 + 0.37);
  vec4 n0 = texture2D(uDetailN, gxz * 0.21);
  float grain = d2.r;

  // =========================================================================
  // 石板路 — long slabs laid across the lane in a running bond. One cell is a
  // slab; rows are offset by a hash so the joints never line up.
  // =========================================================================
  vec2 cs = vec2(1.22, 0.62);                       // slab cell (m)
  float row = floor(gxz.y / cs.y);
  float rowOff = gH1(vec2(row, 3.7)) * 1.9 - 0.4;
  vec2 sp = vec2(gxz.x / cs.x + rowOff, gxz.y / cs.y);
  vec2 sid = floor(sp);
  vec2 sf = fract(sp);
  vec3 hs = gHash3(sid + 19.0);
  // 远距离衰减：石板接缝是 fract/floor 解析生成的（没有 mipmap），50 m 外按透视
  // 混叠成一圈圈"指纹弧纹"。18–55 m 内把接缝对比、倒角、石面色差一起收掉，
  // 远处读作一整片均质的湿石，弧纹随之消失。
  float jFade = 1.0 - smoothstep(18.0, 55.0, gDist);
  hs = mix(vec3(0.5), hs, jFade);
  // jitter the joint line so slabs are not all the same length: the face is
  // pulled back from the cell border by up to 2 cm, per side, per row
  float jw = 0.012 + 0.008 * hs.y;                  // half joint width (m)
  float ex = min(sf.x, 1.0 - sf.x) * cs.x;          // metres to vertical joint
  float ey = min(sf.y, 1.0 - sf.y) * cs.y;
  float edge = min(ex, ey);
  float jaa = fwidth(edge) + 1e-5;
  float joint = 1.0 - smoothstep(jw - jaa, jw + jaa, edge);
  float bevel = smoothstep(jw, jw + 0.085, edge);   // 0 in the joint, 1 on the face
  // slab face: slightly domed and worn at the corners
  float dome = 1.0 - 0.55 * (pow(abs(sf.x - 0.5) * 2.0, 2.0) + pow(abs(sf.y - 0.5) * 2.0, 2.0)) * 0.5;
  dome = clamp(dome, 0.55, 1.0);
  joint *= jFade;
  bevel = mix(1.0, bevel, jFade);
  dome = mix(1.0, dome, jFade);

  // per-slab stone: cool blue-grey with a few warmer and mossier blocks
  vec3 stoneA = vec3(0.255, 0.262, 0.268);
  vec3 stoneB = vec3(0.325, 0.318, 0.298);
  vec3 stoneC = vec3(0.215, 0.238, 0.222);
  vec3 alb = mix(stoneA, stoneB, hs.x);
  alb = mix(alb, stoneC, smoothstep(0.62, 0.95, hs.z) * 0.85);
  alb *= 0.78 + 0.44 * hs.y;                        // block-to-block value
  alb *= 0.86 + 0.30 * d1.g * (1.0 - joint);        // grain within the slab
  alb *= 0.80 + 0.34 * grain;
  // the middle of the face catches the sky, the bevel toward the joint goes dark
  alb *= mix(0.55, 1.0, bevel);
  alb *= mix(0.9, 1.0, dome);

  // silted joints: dark wet earth, moss, a little standing water
  vec3 silt = vec3(0.048, 0.052, 0.044);
  float mossN = gVN(gxz * 2.7 + 4.0) * 0.62 + gVN(gxz * 9.5 + 21.0) * 0.38;
  float moss = smoothstep(0.44, 0.78, mossN * 0.75 + (1.0 - bevel) * 0.55 + d1.g * 0.18);
  vec3 mossC = mix(vec3(0.042, 0.062, 0.030), vec3(0.075, 0.098, 0.048), hs.z);
  silt = mix(silt, mossC, moss * 0.85);
  alb = mix(alb, silt, joint);

  // broad patina: damp dark patches and pale dry high spots, a few metres wide
  float pat = gVN(gxz * 0.42 + 7.0) * 0.6 + gVN(gxz * 1.3 + 3.0) * 0.4;
  alb *= mix(0.72, 1.14, smoothstep(0.32, 0.72, pat));
  // rain has run down the lane for centuries: long streaks along x
  float run = gVN(vec2(gxz.x * 0.06, gxz.y * 3.4) + 2.0);
  alb *= mix(0.94, 0.74, smoothstep(0.55, 0.85, run));

  // ---- ground cover: earth under the bamboo, stone only on the lane ----
  // the lane runs along x between the two kerbs (z = -6.3 .. 16.3); beyond them
  // the paving gives way to the leaf-littered soil the groves stand in.
  float laneT = abs(gxz.y - 5.0);
  float soilM = smoothstep(10.6, 13.4, laneT);
  soilM = max(soilM, smoothstep(-39.0, -42.0, gxz.x));
  soilM = max(soilM, smoothstep(17.4, 20.0, gxz.x) * step(29.0, gxz.x));
  // the far quay across the canal stays paved
  soilM *= 1.0 - smoothstep(29.4, 31.0, gxz.x);
  soilM = clamp(soilM, 0.0, 1.0);

  vec3 soil = mix(vec3(0.085, 0.070, 0.052), vec3(0.135, 0.110, 0.076), gVN(gxz * 0.72 + 31.0));
  soil *= 0.70 + 0.48 * gVN(gxz * 3.4 + 8.0);                       // clods and hollows
  float litter = smoothstep(0.58, 0.86, gVN(gxz * vec2(6.0, 5.0) + 52.0));
  soil = mix(soil, vec3(0.165, 0.118, 0.055), litter * 0.55);       // fallen bamboo leaves
  float grassy = smoothstep(0.52, 0.80, gVN(gxz * 1.6 + 77.0));
  soil = mix(soil, vec3(0.080, 0.112, 0.050), grassy * 0.42);       // moss and thin grass
  soil = mix(soil, vec3(0.215, 0.212, 0.198), smoothstep(0.86, 0.97, gVN(gxz * 11.0 + 5.0)) * 0.55); // grit
  soil *= mix(0.62, 1.0, bevel * 0.5 + 0.5);
  alb = mix(alb, soil, soilM);

  // ---- water: standing water -> soaked band -> damp stone ----
  float sf2 = 1.0 - smoothstep(25.0, 60.0, gDist), sf3 = 1.0 - smoothstep(8.0, 22.0, gDist);
  float sn1 = gVN(gxz * 2.5 + 3.0), sn2 = mix(0.5, gVN(gxz * 6.7 + 17.0), sf2), sn3 = mix(0.5, gVN(gxz * 20.0 + 9.0), sf3);
  float sn = sn1 * 0.5 + sn2 * 0.3 + sn3 * 0.2;
  // water sits in the joints first, then in the hollows of the mask
  float depth = 0.5 - mk.r + (sn - 0.5) * 0.10 + (d1.g - 0.5) * 0.03 + joint * 0.055 + (1.0 - dome) * 0.02;
  float puddle = smoothstep(0.0, 0.030, depth) * uWetG;
  float deep = smoothstep(0.0, 0.22, depth);
  float bandW = 0.05 + 0.14 * sn1 * sn1 + 0.05 * d1.g;
  float soak = smoothstep(-bandW, 0.0, depth) * uWetG;
  float fringe = smoothstep(-0.65, -0.02, depth);
  float dryP = 1.0 - smoothstep(0.20, 0.44, mk.g + fringe * 0.55 + (d1.g - 0.5) * 0.25 + (sn - 0.5) * 0.12);
  float damp = (1.0 - dryP) * uWetG;
  float wet = clamp(damp * 0.7 + soak * 0.3, 0.0, 1.0);
  float film = clamp(soak * (1.0 - smoothstep(0.35, 0.95, grain + (1.0 - soak) * 0.6)), 0.0, 1.0);

  // wet stone darkens and saturates
  alb *= mix(0.92, 0.58, damp);
  alb *= mix(1.0, 0.46, soak);
  alb = mix(alb, alb * mix(0.8, 0.34, deep) + vec3(0.004, 0.006, 0.007) * deep, puddle);
  // moss comes alive in the wet
  alb = mix(alb, alb * vec3(0.80, 1.02, 0.74), moss * 0.35 * uWetG);
  // soil drinks the rain but never turns into a mirror: kill the paving gloss there
  soak *= 1.0 - soilM * 0.92;
  puddle *= 1.0 - soilM;
  damp *= 1.0 - soilM * 0.45;
  diffuseColor.rgb *= alb;

  // ---- roughness ----
  float rough = mix(0.62, 0.30, damp) + (grain - 0.5) * 0.20 + (d1.g - 0.5) * 0.12;
  rough = mix(rough, 0.52, joint * (1.0 - soak) * 0.8);
  rough -= 0.06 * smoothstep(0.4, 0.9, hs.x);
  rough = mix(rough, 0.15 + (grain - 0.5) * 0.10, soak * 0.9);
  rough = mix(rough, 0.12, film * 0.8);
  rough += smoothstep(10.0, 80.0, gDist) * 0.04;
  rough = mix(clamp(rough, 0.10, 1.0), 0.055, puddle);
  rough = mix(rough, 0.90 + (grain - 0.5) * 0.08, soilM);

  // ---- normal: aggregate grain + the bevel into the joints ----
  vec2 nxz = (n1.rg - 0.5) * mix(1.9, 0.6, max(film, soak * 0.6)) + (n0.ba - 0.5) * 0.26;
  vec2 intoJoint = vec2(0.0);
  intoJoint.x = (sf.x < 0.5 ? 1.0 : -1.0) * (1.0 - smoothstep(jw, jw + 0.075, ex)) * 0.42;
  intoJoint.y = (sf.y < 0.5 ? 1.0 : -1.0) * (1.0 - smoothstep(jw, jw + 0.075, ey)) * 0.42;
  nxz += intoJoint * (1.0 - soilM * 0.85) * jFade;
  // soil: clods instead of slab bevels
  nxz = mix(nxz, (n0.ba - 0.5) * 0.85 + (n1.rg - 0.5) * 0.5, soilM * 0.85);
  nxz *= 1.0 - puddle * 0.92;
  float wsum = puddle + film * 0.22;
  vec2 wv = texture2D(uDetailN, gxz * 0.13 + uTime * vec2(0.031, 0.017)).ba - 0.5;
  vec2 wv2 = texture2D(uDetailN, gxz.yx * 0.31 - uTime * vec2(0.043, 0.027)).ba - 0.5;
  if (wsum > 0.004) {
    float rf = 1.0 - smoothstep(10.0, 34.0, gDist);
    vec2 rip = vec2(0.0);
    if (rf > 0.0) {
      vec2 gp2 = vec2(0.8 * gxz.x - 0.6 * gxz.y, 0.6 * gxz.x + 0.8 * gxz.y);
      vec2 r2 = gRipple(gp2, uTime * 0.87, 1.31, 2.0);
      rip = gRipple(gxz, uTime, 0.83, 1.0) + vec2(0.8 * r2.x + 0.6 * r2.y, -0.6 * r2.x + 0.8 * r2.y) * 0.9 + gRipple(gxz.yx, uTime * 1.13, 0.57, 3.0).yx * 0.6;
      rip *= rf * (0.3 + 0.7 * uRain) * 0.3 * smoothstep(0.0, 0.08, depth);
    }
    nxz += (rip + (wv * 0.028 + wv2 * 0.016) * (0.4 + 0.6 * deep)) * wsum;
    rough += (1.0 - rf) * 0.03 * puddle * uRain;
  }
  gSoak = soak;
  gRough = rough; gNxz = nxz; gPuddle = puddle; gWet = wet; gFilm = film;
}
`;

const RR = `
{
  vec3 gV = normalize(cameraPosition - vGWorld);
  vec4 rc = uReflMatrix * vec4(vGWorld.x, 0.0, vGWorld.z, 1.0);
  vec2 ruv = rc.xy / max(rc.w, 1e-4);
  vec2 gf = normalize(-gV.xz + vec2(1e-5)); vec2 gs = vec2(-gf.y, gf.x);
  float sinE = clamp(gV.y, 0.03, 1.0);
  float dk = (gPuddle + gFilm * 0.15 + 0.03) / (1.0 + length(cameraPosition - vGWorld) * 0.07);
  vec2 tilt = vec2(dot(gNxz, gs) * sinE, dot(gNxz, gf)) * dk;
  tilt = clamp(tilt, vec2(-0.12), vec2(0.12));
  ruv += tilt * uReflScale;
  float r = material.roughness;
  // puddles: sharp mirror. Damp asphalt: only a heavily blurred, vertically stretched reflection that tightens a
  // little at grazing angles (so it reads as a sheen, not as a second mirror)
  float graz = pow(1.0 - clamp(gV.y, 0.0, 1.0), 5.0);
  float lodP = clamp(r * 9.5 - 0.45, 0.0, 6.5) + 0.9;      // puddles: a touch soft, never razor sharp
  float lodD = clamp(3.0 + r * 6.5 - 3.4 * graz, 2.0, 7.5);
  float lod = mix(mix(lodD, min(lodD, 2.6 + r * 5.0), gSoak), lodP, gPuddle) + uReflLod;
  vec2 st = vec2(0.0, r * 0.11 + (1.0 - gPuddle) * 0.05);
  vec2 lo = vec2(0.002), hi = vec2(0.998);
  vec3 pr = textureLod(uRefl, clamp(ruv, lo, hi), lod).rgb * 0.5
          + textureLod(uRefl, clamp(ruv + st, lo, hi), lod + 0.6).rgb * 0.25
          + textureLod(uRefl, clamp(ruv - st * 0.6, lo, hi), lod + 0.6).rgb * 0.25;
  // the sky in the planar buffer is very bright at a low moon angle; damp it so the
  // slabs read as wet stone instead of a mirror of the sky
  pr = min(pr, vec3(48.0)) * 0.68;
  float pw = mix(1.0 - smoothstep(0.55, 0.9, r), 1.0, max(gPuddle, gSoak)) * uReflOn * 0.9;
  radiance = mix(radiance, pr, pw);
}
`;

function Ib(i, e) {
  const t = {
      uTime: {
        value: 0,
      },
      uRain: {
        value: 0.6,
      },
      uWetG: (i.mats && i.mats.uniforms && i.mats.uniforms.wet) || {
        value: 1,
      },
      uReflOn: {
        value: 0,
      },
      uReflLod: {
        value: 0,
      },
      uMarkRes: {
        value: e.marks.image.width,
      },
      uMaskRes: {
        value: e.mask.image.width,
      },
      uMask: {
        value: e.mask,
      },
      uMarks: {
        value: e.marks,
      },
      uDetail: {
        value: e.detail,
      },
      uDetailN: {
        value: e.detailN,
      },
      uRefl: {
        value: e.black,
      },
      uMaskRect: {
        value: new Vector3(Li.x0, Li.z0, 1 / Li.size),
      },
      uMarkRect: {
        value: new Vector4(fa.x0, fa.z0, 1 / fa.w, 1 / fa.h),
      },
      uReflMatrix: {
        value: new Matrix4(),
      },
      uReflScale: {
        value: new Vector2(0.5, 0.5),
      },
    },
    n = new MeshStandardMaterial({
      color: 16777215,
      roughness: 1,
      metalness: 0,
    });
  ((n.name = "stone_paving_wet"),
    (n.onBeforeCompile = (r) => {
      (Object.assign(r.uniforms, t),
        (r.vertexShader =
          `varying vec3 vGWorld;
` +
          r.vertexShader.replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
  vGWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
          )),
        (r.fragmentShader = r.fragmentShader
          .replace(
            "#include <common>",
            `#include <common>
` + TR,
          )
          .replace("#include <map_fragment>", AR)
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
  material.specularColor = mix(material.specularColor, vec3(0.075), max(gPuddle, gSoak * 0.5));`,
          )
          .replace(
            "#include <lights_fragment_maps>",
            `#include <lights_fragment_maps>
` + RR,
          )
          .replace(
            "#include <lights_fragment_end>",
            `#include <lights_fragment_end>
  reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(40.0));`,
          )));
    }),
    (n.customProgramCacheKey = () => "yuandeng-paving-1"));
  // near bank (the lane and the yards) and the far bank across the canal.
  // 合并两岸地面为单个网格并贴齐南北河端码头（z=±48），消除俯瞰时伸向远海 110m 的空白平板跑道。
  const parts = [];
  for (const [x0, x1, zLen, y] of [[-68, 16.45, 96, 0], [30.15, 54, 96, 0]]) {
    const w = x1 - x0;
    parts.push(
      new PlaneGeometry(w, zLen, 1, 1)
        .rotateX(-Math.PI / 2)
        .translate((x0 + x1) / 2, y, 0),
    );
  }
  const o = new Mesh(mergeGeometryParts(parts), n);
  o.receiveShadow = !0;
  o.castShadow = !1;
  o.name = "apron";
  o.matrixAutoUpdate = !1;
  o.updateMatrix();
  return (
    {
      mesh: o,
      material: n,
      uniforms: t,
    }
  );
}

function zb(i, e, t) {
  const n = new PerspectiveCamera();
  (n.layers.set(0), (n.matrixAutoUpdate = !0));
  const s = new WebGLRenderTarget(16, 16, {
    type: HalfFloatType,
    format: RGBAFormat,
    colorSpace: LinearSRGBColorSpace,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: !0,
    depthBuffer: !0,
    stencilBuffer: !1,
    samples: 0,
  });
  s.texture.name = "planarReflection";
  const o = new Vector3(),
    r = new Vector3(),
    a = new Matrix4(),
    l = new Vector2(),
    c = new Plane(),
    u = new Vector4(),
    h = new Vector4(),
    f = new Matrix4().set(
      0.5,
      0,
      0,
      0.5,
      0,
      0.5,
      0,
      0.5,
      0,
      0,
      0.5,
      0.5,
      0,
      0,
      0,
      1,
    ),
    d = {
      target: s,
      camera: n,
      enabled: !0,
      active: !1,
    };
  function v(g, x, y) {
    const b = i.quality.planar || 0;
    if (!d.enabled || b <= 0) {
      ((e.uReflOn.value = 0), (d.active = !1));
      return;
    }
    if ((o.setFromMatrixPosition(y.matrixWorld), o.y < 0.03)) {
      ((e.uReflOn.value = 0), (d.active = !1));
      return;
    }
    const m = i.render && i.render.resolution;
    m && m.x > 8 ? l.copy(m) : g.getDrawingBufferSize(l);
    const A = Math.max(64, Math.round((l.x * b) / 16) * 16),
      _ = Math.max(32, Math.round((l.y * b) / 8) * 8);
    ((s.width !== A || s.height !== _) && s.setSize(A, _),
      a.extractRotation(y.matrixWorld),
      r.set(0, 0, -1).applyMatrix4(a).add(o),
      n.position.set(o.x, -o.y, o.z),
      n.up.set(0, 1, 0).applyMatrix4(a),
      (n.up.y = -n.up.y),
      (r.y = -r.y),
      n.lookAt(r),
      (n.near = y.near),
      (n.far = y.far),
      n.updateMatrixWorld(!0),
      n.matrixWorldInverse.copy(n.matrixWorld).invert(),
      n.projectionMatrix.copy(y.projectionMatrix),
      e.uReflMatrix.value
        .copy(f)
        .multiply(n.projectionMatrix)
        .multiply(n.matrixWorldInverse),
      c.normal.set(0, 1, 0),
      (c.constant = 0.01),
      c.applyMatrix4(n.matrixWorldInverse),
      u.set(c.normal.x, c.normal.y, c.normal.z, c.constant));
    const M = n.projectionMatrix.elements;
    ((h.x = (Math.sign(u.x) + M[8]) / M[0]),
      (h.y = (Math.sign(u.y) + M[9]) / M[5]),
      (h.z = -1),
      (h.w = (1 + M[10]) / M[14]),
      u.multiplyScalar(2 / u.dot(h)),
      (M[2] = u.x),
      (M[6] = u.y),
      (M[10] = u.z + 1),
      (M[14] = u.w),
      n.projectionMatrixInverse.copy(n.projectionMatrix).invert());
    const E = y.projectionMatrix.elements;
    (e.uReflScale.value.set(E[0] * 0.5, E[5] * 0.5),
      (e.uReflLod.value = Math.log2(Math.max(_, 1) / 270)));
    const hidden = [];
    const hideObj = (obj) => {
      if (obj && obj.visible) {
        hidden.push(obj);
        obj.visible = !1;
      }
    };
    for (let w = 0; w < t.length; w++) hideObj(t[w]);
    // 湿路面平面反射采样的是半分辨率模糊 mip（LOD 2.5~7），剔除反射中不可见或
    // 会产生倒立 2D 穿帮的动态对象（雨丝/河雾/弹药箱/头顶血条与名牌 Sprite/角色与特效），
    // 完整保留天空、建筑、屋顶、灯笼、窗纸、竹林与远景村倒影。
    if (i.rain && i.rain.mesh) hideObj(i.rain.mesh);
    if (i.backdrop && i.backdrop.mistGroup) hideObj(i.backdrop.mistGroup);
    if (i.backdrop && i.backdrop.riverLanterns) hideObj(i.backdrop.riverLanterns);
    if (i.backdrop && i.backdrop.riverLanternHalos) hideObj(i.backdrop.riverLanternHalos);
    if (i.ammoCrates && i.ammoCrates.group) hideObj(i.ammoCrates.group);
    if (x && x.children) {
      for (let w = 0; w < x.children.length; w++) {
        const ch = x.children[w];
        if (!ch || !ch.visible) continue;
        if (
          ch.isSprite ||
          ch.name === "bamboo_beds" ||
          ch.name === "enemies" ||
          ch.name === "frog-ally" ||
          ch.name === "player-frog" ||
          ch.name === "fx" ||
          ch.name === "special-armor-shield"
        )
          hideObj(ch);
      }
    }
    // 剔除严格位于闭合室内或贴地被斜裁剪面切掉的合批子网格，再省 4-6 次反射调用与 ~25k 三角。
    const lvlMerged = i.level && i.level.root && i.level.root.getObjectByName("level-merged");
    if (lvlMerged && lvlMerged.children) {
      for (let w = 0; w < lvlMerged.children.length; w++) {
        const msh = lvlMerged.children[w];
        const mn = msh && msh.material && msh.material.name;
        if (mn === "plaster_clean" || mn === "wood_floor" || mn === "soil_bed") hideObj(msh);
      }
    }
    try {
      i.render.renderWorld(n, s);
    } finally {
      for (let w = 0; w < hidden.length; w++) hidden[w].visible = !0;
    }
    ((e.uRefl.value = s.texture), (e.uReflOn.value = 1), (d.active = !0));
  }
  return ((d.pass = v), d);
}

export { Ib, zb };
