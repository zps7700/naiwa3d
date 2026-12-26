// 特殊武器系统：MGL-6 旋转榴弹炮 /「天穹」穿透脉冲激光炮 /「灵盾」抗伤能量护甲。
// 三座灯塔各对应一件奖励，点亮后发放给点亮者；纯程序化 three.js 几何与着色器，零位图。
// 榴弹炮与激光炮是可开火武器（第 4 槽），护甲是常驻被动减伤 + 第三人称六边形菲涅尔能量盾。
import {
  AdditiveBlending,
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "../vendor/three-r180.js";
import { TOWER_REWARDS } from "../game/match-rules.js";
import { batchStaticMeshes } from "../core/geometry.js";

const M = {
  gunmetal: new MeshStandardMaterial({ color: 0x353f47, roughness: 0.38, metalness: 0.82 }),
  receiver: new MeshStandardMaterial({ color: 0x262e35, roughness: 0.48, metalness: 0.72 }),
  dark: new MeshStandardMaterial({ color: 0x151a1e, roughness: 0.62, metalness: 0.58 }),
  olive: new MeshStandardMaterial({ color: 0x4b533e, roughness: 0.52, metalness: 0.42 }),
  brass: new MeshStandardMaterial({ color: 0xc9964d, roughness: 0.34, metalness: 0.82 }),
  copper: new MeshStandardMaterial({ color: 0xb8683a, roughness: 0.38, metalness: 0.78 }),
  grip: new MeshStandardMaterial({ color: 0x1e2326, roughness: 0.88, metalness: 0.06 }),
  laserHull: new MeshStandardMaterial({ color: 0x233340, roughness: 0.34, metalness: 0.84 }),
  laserTrim: new MeshStandardMaterial({ color: 0x8da4b5, roughness: 0.28, metalness: 0.88 }),
  opticGlass: new MeshBasicMaterial({
    color: 0xffb347,
    transparent: !0,
    opacity: 0.36,
    blending: AdditiveBlending,
    depthWrite: !1,
    side: DoubleSide,
    toneMapped: !1,
  }),
  laserGlass: new MeshBasicMaterial({
    color: 0x6ceeff,
    transparent: !0,
    opacity: 0.36,
    blending: AdditiveBlending,
    depthWrite: !1,
    side: DoubleSide,
    toneMapped: !1,
  }),
  glowCyan: new MeshBasicMaterial({
    color: 0x74f2ff,
    transparent: !0,
    opacity: 0.94,
    blending: AdditiveBlending,
    depthWrite: !1,
    toneMapped: !1,
  }),
  glowWarm: new MeshBasicMaterial({
    color: 0xffb04c,
    transparent: !0,
    opacity: 0.94,
    blending: AdditiveBlending,
    depthWrite: !1,
    toneMapped: !1,
  }),
  glowCore: new MeshBasicMaterial({
    color: 0xe6fdff,
    transparent: !0,
    opacity: 0.98,
    blending: AdditiveBlending,
    depthWrite: !1,
    toneMapped: !1,
  }),
};

function mesh(geo, mat) {
  const m = new Mesh(geo, mat);
  return ((m.castShadow = !1), (m.receiveShadow = !1), (m.frustumCulled = !1), m);
}

// ---------------------------------------------------------------------------
// 1. MGL-6 旋转榴弹炮：六发真沿 Z 轴旋转弹巢（可见黄铜 40mm 弹头）、
//    散热穿孔炮管护套、战术皮卡汀尼导轨、红点全息瞄具、可折叠战术枪托与前握把。
// ---------------------------------------------------------------------------
export function buildGrenadeLauncher() {
  const g = new Group();
  g.name = "special-grenade-launcher";
  const body = new Group();

  // 40mm 厚壁炮管 + 内膛黑孔 + 黄铜制退箍 + 散热护套
  const barrel = mesh(new CylinderGeometry(0.044, 0.048, 0.44, 16), M.gunmetal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.015, -0.34);
  body.add(barrel);

  const bore = mesh(new CylinderGeometry(0.033, 0.033, 0.03, 14), M.dark);
  bore.rotation.x = Math.PI / 2;
  bore.position.set(0, 0.015, -0.552);
  body.add(bore);

  const muzzleCrown = mesh(new TorusGeometry(0.046, 0.011, 8, 20), M.brass);
  muzzleCrown.position.set(0, 0.015, -0.555);
  body.add(muzzleCrown);

  // 炮管外散热护木 + 3 道加强箍
  const shroud = mesh(new BoxGeometry(0.092, 0.088, 0.28), M.olive);
  shroud.position.set(0, 0.012, -0.3);
  body.add(shroud);
  for (let i = 0; i < 3; i++) {
    const band = mesh(new BoxGeometry(0.098, 0.094, 0.018), M.dark);
    band.position.set(0, 0.012, -0.4 + i * 0.095);
    body.add(band);
  }

  // 顶部皮卡汀尼导轨 + 全息反射瞄具
  const topRail = mesh(new BoxGeometry(0.034, 0.016, 0.56), M.dark);
  topRail.position.set(0, 0.088, -0.11);
  body.add(topRail);
  for (let i = 0; i < 9; i++) {
    const notch = mesh(new BoxGeometry(0.038, 0.008, 0.022), M.gunmetal);
    notch.position.set(0, 0.098, -0.34 + i * 0.056);
    body.add(notch);
  }
  // 全息瞄具框 + 发光琥珀准星片
  const sightBase = mesh(new BoxGeometry(0.048, 0.024, 0.095), M.receiver);
  sightBase.position.set(0, 0.11, -0.15);
  body.add(sightBase);
  for (const sx of [-1, 1]) {
    const post = mesh(new BoxGeometry(0.008, 0.052, 0.068), M.dark);
    post.position.set(sx * 0.024, 0.145, -0.15);
    body.add(post);
  }
  const sightTop = mesh(new BoxGeometry(0.056, 0.009, 0.068), M.dark);
  sightTop.position.set(0, 0.172, -0.15);
  body.add(sightTop);
  const sightGlass = mesh(new BoxGeometry(0.038, 0.042, 0.004), M.opticGlass);
  sightGlass.position.set(0, 0.145, -0.15);
  body.add(sightGlass);
  const dot = mesh(new SphereGeometry(0.005, 6, 6), M.glowWarm);
  dot.position.set(0, 0.145, -0.148);
  body.add(dot);

  // 真·沿 Z 轴旋转的 6 发转轮弹巢（先独立按材质合批为 5 mesh，保留完整 Z 轴旋转动画）
  const drumRaw = new Group();
  const hub = mesh(new CylinderGeometry(0.038, 0.038, 0.18, 12), M.gunmetal);
  hub.rotation.x = Math.PI / 2;
  drumRaw.add(hub);
  const drumCore = mesh(new CylinderGeometry(0.086, 0.086, 0.145, 18), M.receiver);
  drumCore.rotation.x = Math.PI / 2;
  drumRaw.add(drumCore);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const cx = Math.sin(a) * 0.056;
    const cy = Math.cos(a) * 0.056;
    const tube = mesh(new CylinderGeometry(0.024, 0.024, 0.155, 10), M.dark);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(cx, cy, 0);
    drumRaw.add(tube);
    const shell = mesh(new CylinderGeometry(0.017, 0.019, 0.168, 8), M.brass);
    shell.rotation.x = Math.PI / 2;
    shell.position.set(cx, cy, -0.004);
    drumRaw.add(shell);
    const nose = mesh(new SphereGeometry(0.017, 8, 6), M.copper);
    nose.position.set(cx, cy, -0.085);
    drumRaw.add(nose);
  }
  const drumBandF = mesh(new TorusGeometry(0.084, 0.008, 6, 20), M.brass);
  drumBandF.position.z = -0.068;
  drumRaw.add(drumBandF);
  const drumBandB = mesh(new TorusGeometry(0.084, 0.008, 6, 20), M.brass);
  drumBandB.position.z = 0.068;
  drumRaw.add(drumBandB);
  const drumGroup = batchStaticMeshes(drumRaw, { castShadow: !1, receiveShadow: !1 });
  drumGroup.name = "gl-drum";
  drumGroup.position.set(0, -0.02, -0.02);

  // 上下机匣桥接转轮前后
  const upperBridge = mesh(new BoxGeometry(0.072, 0.042, 0.24), M.olive);
  upperBridge.position.set(0, 0.068, -0.02);
  body.add(upperBridge);
  const lowerFrame = mesh(new BoxGeometry(0.076, 0.065, 0.3), M.receiver);
  lowerFrame.position.set(0, -0.015, 0.17);
  body.add(lowerFrame);

  // 侧边余弹暖琥珀指示灯带
  for (let i = 0; i < 3; i++) {
    const led = mesh(new BoxGeometry(0.008, 0.012, 0.022), M.glowWarm);
    led.position.set(0.041, 0.022, 0.09 + i * 0.032);
    body.add(led);
  }

  // 战术前握把 + 主手枪握把 + 扳机护圈
  const fore = mesh(new CylinderGeometry(0.022, 0.026, 0.13, 10), M.grip);
  fore.position.set(0, -0.095, -0.29);
  fore.rotation.x = 0.16;
  body.add(fore);

  const grip = mesh(new BoxGeometry(0.052, 0.175, 0.068), M.grip);
  grip.position.set(0, -0.125, 0.155);
  grip.rotation.x = -0.25;
  body.add(grip);

  const trigGuard = mesh(new BoxGeometry(0.018, 0.05, 0.085), M.dark);
  trigGuard.position.set(0, -0.072, 0.085);
  body.add(trigGuard);

  // 折叠金属双杆枪托 + 橡胶托底垫
  for (const sx of [-1, 1]) {
    const rod = mesh(new CylinderGeometry(0.009, 0.009, 0.25, 8), M.gunmetal);
    rod.rotation.x = Math.PI / 2;
    rod.position.set(sx * 0.028, 0.005, 0.39);
    body.add(rod);
  }
  const buttPad = mesh(new BoxGeometry(0.078, 0.145, 0.035), M.grip);
  buttPad.position.set(0, -0.02, 0.51);
  body.add(buttPad);

  const bodyMerged = batchStaticMeshes(body, { castShadow: !1, receiveShadow: !1 });
  g.add(bodyMerged, drumGroup);

  // 枪口锚点（供第一人称火光与弹道出膛计算）
  g.userData = {
    drum: drumGroup,
    drumAngle: 0,
    drumTarget: 0,
    muzzle: [0, 0.015, -0.57],
  };
  return g;
}

// ---------------------------------------------------------------------------
// 2.「天穹」穿透脉冲激光炮：双磁轨加速槽 + 悬空双陀螺环能量晶核 +
//    两侧散热百叶 + 棱镜全息瞄具 + 能量导流光管 + 聚能聚焦枪口。
// ---------------------------------------------------------------------------
export function buildLaserCannon() {
  const g = new Group();
  g.name = "special-laser-cannon";
  const body = new Group();

  // 主机身（中段镂空让能量晶核完全外露可见）
  const rearHull = mesh(new BoxGeometry(0.118, 0.112, 0.24), M.laserHull);
  rearHull.position.set(0, 0.005, 0.14);
  body.add(rearHull);

  const frontBlock = mesh(new BoxGeometry(0.106, 0.095, 0.18), M.laserHull);
  frontBlock.position.set(0, 0.005, -0.26);
  body.add(frontBlock);

  // 上下装甲桁架桥接核心舱，留出清晰侧面视窗
  const topSpine = mesh(new BoxGeometry(0.068, 0.026, 0.62), M.laserTrim);
  topSpine.position.set(0, 0.074, -0.14);
  body.add(topSpine);
  const botSpine = mesh(new BoxGeometry(0.064, 0.028, 0.56), M.dark);
  botSpine.position.set(0, -0.062, -0.11);
  body.add(botSpine);

  // 中段悬空能量核心 + 双反向旋转黄铜陀螺约束环（保持独立节点以驱动旋转与脉动）
  const core = mesh(new OctahedronGeometry(0.044, 1), M.glowCore);
  core.position.set(0, 0.006, -0.065);
  const coreHalo = mesh(new SphereGeometry(0.056, 12, 10), M.laserGlass);
  coreHalo.position.copy(core.position);

  const ringA = mesh(new TorusGeometry(0.064, 0.007, 6, 20), M.brass);
  ringA.position.copy(core.position);
  const ringB = mesh(new TorusGeometry(0.054, 0.006, 6, 20), M.glowCyan);
  ringB.position.copy(core.position);
  ringB.rotation.y = Math.PI / 2;

  // 双平行电磁加速轨道 + 中央发光等离子导槽
  for (const sy of [-1, 1]) {
    const rail = mesh(new BoxGeometry(0.052, 0.026, 0.44), M.laserHull);
    rail.position.set(0, 0.006 + sy * 0.032, -0.54);
    body.add(rail);
    const railEdge = mesh(new BoxGeometry(0.058, 0.009, 0.41), M.laserTrim);
    railEdge.position.set(0, 0.006 + sy * 0.044, -0.54);
    body.add(railEdge);
  }
  const plasmaChannel = mesh(new BoxGeometry(0.018, 0.022, 0.44), M.glowCyan);
  plasmaChannel.position.set(0, 0.006, -0.52);
  body.add(plasmaChannel);

  // 两侧散热片 + 能量导管
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const fin = mesh(new BoxGeometry(0.024, 0.066, 0.014), M.dark);
      fin.position.set(sx * 0.066, 0.006, -0.66 + i * 0.065);
      body.add(fin);
    }
    const conduit = mesh(new BoxGeometry(0.009, 0.012, 0.46), M.glowCyan);
    conduit.position.set(sx * 0.056, 0.044, -0.2);
    body.add(conduit);
  }

  // 枪口聚能聚焦环 + 晶核发射口
  const focusRing1 = mesh(new TorusGeometry(0.042, 0.009, 8, 20), M.laserTrim);
  focusRing1.position.set(0, 0.006, -0.735);
  body.add(focusRing1);
  const focusRing2 = mesh(new TorusGeometry(0.034, 0.008, 8, 20), M.glowCyan);
  focusRing2.position.set(0, 0.006, -0.768);
  body.add(focusRing2);
  const emitter = mesh(new SphereGeometry(0.022, 10, 8), M.glowCore);
  emitter.position.set(0, 0.006, -0.755);
  body.add(emitter);

  // 顶部棱镜全息瞄具
  const opticFrame = mesh(new BoxGeometry(0.046, 0.042, 0.088), M.dark);
  opticFrame.position.set(0, 0.106, -0.14);
  body.add(opticFrame);
  const opticLens = mesh(new BoxGeometry(0.034, 0.032, 0.006), M.laserGlass);
  opticLens.position.set(0, 0.108, -0.184);
  body.add(opticLens);
  const opticDot = mesh(new BoxGeometry(0.014, 0.004, 0.004), M.glowCyan);
  opticDot.position.set(0, 0.108, -0.182);
  body.add(opticDot);

  // 握把 + 能源电池后托
  const grip = mesh(new BoxGeometry(0.052, 0.178, 0.072), M.grip);
  grip.position.set(0, -0.132, 0.15);
  grip.rotation.x = -0.22;
  body.add(grip);

  const stock = mesh(new BoxGeometry(0.086, 0.098, 0.24), M.receiver);
  stock.position.set(0, -0.012, 0.36);
  body.add(stock);
  const batteryBar = mesh(new BoxGeometry(0.092, 0.022, 0.14), M.glowCyan);
  batteryBar.position.set(0, -0.012, 0.34);
  body.add(batteryBar);

  const bodyMerged = batchStaticMeshes(body, { castShadow: !1, receiveShadow: !1 });
  g.add(bodyMerged, core, coreHalo, ringA, ringB);

  g.userData = {
    core,
    coreHalo,
    ringA,
    ringB,
    spinBoost: 0,
    muzzle: [0, 0.006, -0.78],
  };
  return g;
}

export function createSpecialModels() {
  const models = {
    grenade: buildGrenadeLauncher(),
    laser: buildLaserCannon(),
  };
  for (const g of Object.values(models))
    g.traverse((o) => {
      o.frustumCulled = !1;
      o.castShadow = !1;
    });
  return models;
}

// ---------------------------------------------------------------------------
// 3.「灵盾」抗伤护甲：六边形蜂巢菲涅尔能量护盾着色器（仅第三人称环绕角色，
//    绝不糊住第一人称视野！受击吸收伤害时亮起金青色波纹脉冲）。
// ---------------------------------------------------------------------------
export function createArmorShield() {
  const g = new Group();
  g.name = "special-armor-shield";
  const shellMat = new ShaderMaterial({
    name: "armor-hex-shield",
    transparent: !0,
    depthWrite: !1,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uStrength: { value: 1 },
      uHit: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNrm;
      varying vec3 vView;
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNrm = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uStrength;
      uniform float uHit;
      varying vec3 vNrm;
      varying vec3 vView;
      varying vec3 vLocal;
      float hexGrid(vec2 p) {
        p *= vec2(1.0, 1.73205);
        vec2 r = vec2(1.0, 1.73205);
        vec2 h = r * 0.5;
        vec2 a = mod(p, r) - h;
        vec2 b = mod(p - h, r) - h;
        vec2 gv = dot(a, a) < dot(b, b) ? a : b;
        float e = max(abs(gv.x), dot(abs(gv), normalize(r)));
        return smoothstep(0.41, 0.49, e);
      }
      void main() {
        float ndv = abs(dot(normalize(vNrm), normalize(vView)));
        float fres = pow(1.0 - ndv, 2.35);
        float ang = atan(vLocal.z, vLocal.x);
        float hex = hexGrid(vec2(ang * 3.8, vLocal.y * 5.2 + uTime * 0.25));
        float scan = smoothstep(0.75, 1.0, sin(vLocal.y * 10.0 - uTime * 3.6) * 0.5 + 0.5);
        float alpha = (fres * 0.52 + hex * (0.14 + fres * 0.42) + scan * 0.08 + uHit * 0.42) * (0.35 + 0.65 * uStrength);
        if (alpha < 0.008) discard;
        vec3 baseCol = mix(vec3(0.28, 0.92, 0.68), vec3(0.58, 1.0, 0.85), fres);
        vec3 col = mix(baseCol, vec3(1.0, 0.92, 0.55), uHit * 0.75);
        gl_FragColor = vec4(col * alpha, clamp(alpha, 0.0, 0.9));
      }`,
  });
  const shell = new Mesh(new SphereGeometry(0.82, 24, 16), shellMat);
  shell.scale.set(1, 1.32, 1);
  shell.position.y = 0.96;

  const ringMat = new MeshBasicMaterial({
    color: 0x7effc4,
    transparent: !0,
    opacity: 0.36,
    blending: AdditiveBlending,
    depthWrite: !1,
    toneMapped: !1,
  });
  const r1 = new Mesh(new TorusGeometry(0.84, 0.012, 6, 36), ringMat);
  const r2 = new Mesh(new TorusGeometry(0.68, 0.009, 6, 36), ringMat.clone());
  r1.rotation.x = Math.PI / 2;
  r2.rotation.x = Math.PI / 2.6;
  r1.position.y = r2.position.y = 0.96;
  g.add(shell, r1, r2);
  g.userData = { shell, shellMat, r1, r2, t: 0, hit: 0 };
  g.traverse((o) => (o.frustumCulled = !1));
  g.visible = !1;
  return g;
}

const AMMO = { grenade: 6, laser: 14 };
const COOLDOWN = { grenade: 0.58, laser: 0.36 };
const ARMOR_MAX = 100;
const _up = new Vector3(0, 1, 0);
const _mid = new Vector3();
const _dir = new Vector3();
const _toE = new Vector3();
const _pt = new Vector3();

export function createSpecialSystem(context, projectiles) {
  const unlocked = new Set();
  const ammo = { grenade: 0, laser: 0 };
  const shield = createArmorShield();
  context.scene.add(shield);

  let active = null,
    armorHp = 0,
    cooldown = 0,
    beamT = 0,
    beamDur = 0.32,
    beamGroup = null,
    beamCore = null,
    beamAura = null,
    impactRing = null;

  function ensureBeam() {
    if (beamGroup) return beamGroup;
    beamGroup = new Group();
    beamGroup.name = "special-laser-beam";
    beamCore = new Mesh(
      new CylinderGeometry(0.026, 0.032, 1, 10, 1, !0),
      new MeshBasicMaterial({
        color: 0xf4feff,
        transparent: !0,
        opacity: 0.98,
        blending: AdditiveBlending,
        depthWrite: !1,
        side: DoubleSide,
        toneMapped: !1,
      }),
    );
    beamAura = new Mesh(
      new CylinderGeometry(0.095, 0.125, 1, 12, 1, !0),
      new ShaderMaterial({
        transparent: !0,
        depthWrite: !1,
        side: DoubleSide,
        blending: AdditiveBlending,
        uniforms: { uAlpha: { value: 0.85 }, uTime: { value: 0 } },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNrm;
          varying vec3 vView;
          void main() {
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vNrm = normalize(normalMatrix * normal);
            vView = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform float uAlpha;
          uniform float uTime;
          varying vec2 vUv;
          varying vec3 vNrm;
          varying vec3 vView;
          void main() {
            float edge = pow(abs(dot(normalize(vNrm), normalize(vView))), 1.3);
            float pulse = 0.82 + 0.18 * sin(vUv.y * 42.0 - uTime * 38.0);
            float a = edge * pulse * uAlpha;
            vec3 col = mix(vec3(0.18, 0.78, 1.0), vec3(0.75, 0.97, 1.0), edge);
            gl_FragColor = vec4(col * a, a);
          }`,
      }),
    );
    impactRing = new Mesh(
      new RingGeometry(0.08, 0.22, 20),
      new MeshBasicMaterial({
        color: 0x7ef3ff,
        transparent: !0,
        opacity: 0.9,
        blending: AdditiveBlending,
        depthWrite: !1,
        side: DoubleSide,
        toneMapped: !1,
      }),
    );
    impactRing.visible = !1;
    impactRing.frustumCulled = !1;
    beamGroup.add(beamCore, beamAura);
    beamGroup.visible = !1;
    beamGroup.traverse((o) => (o.frustumCulled = !1));
    context.scene.add(beamGroup, impactRing);
    return beamGroup;
  }

  function grant(key) {
    const def = TOWER_REWARDS.find((r) => r.key === key);
    if (!def) return null;
    const fresh = !unlocked.has(key);
    unlocked.add(key);
    if (key === "armor") {
      armorHp = ARMOR_MAX;
    } else {
      ammo[key] = AMMO[key];
      active = key;
    }
    context.events.emit("special:granted", { key, name: def.name, fresh });
    return def;
  }

  function equip(key) {
    if (!unlocked.has(key) || key === "armor") return !1;
    return ((active = key), context.events.emit("special:equip", { key }), !0);
  }

  function cycle() {
    const list = ["grenade", "laser"].filter((k) => unlocked.has(k) && ammo[k] > 0);
    if (!list.length) return null;
    const i = list.indexOf(active);
    active = list[(i + 1) % list.length];
    context.events.emit("special:equip", { key: active });
    return active;
  }

  function refill() {
    for (const k of ["grenade", "laser"])
      unlocked.has(k) && (ammo[k] = AMMO[k]);
    armorHp = unlocked.has("armor") ? ARMOR_MAX : 0;
    context.events.emit("special:refill", {});
  }

  // 返回实际应扣的血量（护甲先吸收 55%，再减伤 45%，并触发护盾受击波纹与音效）。
  function absorb(dmg) {
    if (!unlocked.has("armor") || armorHp <= 0) return dmg * reduction();
    const absorbed = Math.min(armorHp, dmg * 0.55);
    armorHp = Math.max(0, armorHp - absorbed);
    shield.userData.hit = 1;
    context.events.emit("special:armorHit", { absorbed, left: armorHp });
    return (dmg - absorbed) * 0.55;
  }

  function reduction() {
    return unlocked.has("armor") ? 0.55 : 1;
  }

  // 贯穿激光命中判定：先按场景物理射线定最大射程，再贯穿命中沿线全部敌人（最多 6 目标）。
  function pierceLaser(origin, dir, range = 220) {
    const wallHit =
      context.physics && context.physics.raycast
        ? context.physics.raycast(origin, dir, range)
        : null;
    const maxDist = wallHit ? wallHit.dist : range;
    const endPoint = wallHit
      ? wallHit.point.clone()
      : origin.clone().addScaledVector(dir, maxDist);
    const hitNormal = wallHit ? wallHit.normal.clone() : dir.clone().negate();

    // 先走主 combat.playerShot 让第一个目标兼容联机与爆头精确判定
    const first =
      context.combat && context.combat.playerShot
        ? context.combat.playerShot(origin, dir, { damage: 95, range: maxDist })
        : null;
    const primaryEnemy = first && first.enemy ? first.enemy : null;

    // 再贯穿检测光束线上其余敌人（胶囊半径 0.72m），实现真正的「瞬发贯穿」
    const enemies = (context.enemies && context.enemies.list) || [];
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (!en || !en.alive || en === primaryEnemy || !en.pos) continue;
      _toE.set(en.pos.x, en.pos.y + 0.9, en.pos.z).sub(origin);
      const proj = _toE.dot(dir);
      if (proj < 0.4 || proj > maxDist) continue;
      _pt.copy(origin).addScaledVector(dir, proj);
      const perpSq =
        (_pt.x - en.pos.x) ** 2 +
        (_pt.y - (en.pos.y + 0.9)) ** 2 * 0.45 +
        (_pt.z - en.pos.z) ** 2;
      if (perpSq <= 0.72 * 0.72) {
        const killed = en.damage && en.damage(88, _pt.clone(), dir.clone(), "body") === !0;
        context.fx && context.fx.sparks && context.fx.sparks(_pt, dir.clone().negate(), 10);
        context.events.emit("player:hitEnemy", {
          enemy: en,
          part: "body",
          killed,
          weak: !1,
          pierce: !0,
        });
      }
    }
    return { point: endPoint, normal: hitNormal, wall: !!wallHit };
  }

  function fire(origin, dir, muzzlePos) {
    if (!active || !unlocked.has(active) || ammo[active] <= 0 || cooldown > 0)
      return !1;
    const fx = context.fx,
      player = context.player,
      lp = context.render && context.render.lightPool,
      startVisual = muzzlePos ? muzzlePos.clone() : origin.clone().addScaledVector(dir, 0.55);

    if (active === "grenade") {
      const spawnPos = origin.clone().addScaledVector(dir, 0.52);
      projectiles.spawn("shell", spawnPos, dir, { speed: 29, radius: 5.2, damage: 155 });
      fx &&
        fx.muzzleFlash &&
        fx.muzzleFlash(startVisual, dir, { scale: 1.35, color: 0xffa640 });
      fx &&
        fx.smoke &&
        fx.smoke(startVisual, { size: 0.34, life: 0.9, rise: 0.65, count: 3, alpha: 0.38 });
      lp && lp.flash && lp.flash(startVisual, 0xff9a38, 65, 11, 0.08);
      player && player.addRecoil && player.addRecoil(0.042, (Math.random() - 0.5) * 0.014);
      player && player.addShake && player.addShake(0.32);
      cooldown = COOLDOWN.grenade;
    } else {
      const hit = pierceLaser(origin, dir, 220);
      const target = hit.point;
      ensureBeam();
      _dir.copy(target).sub(startVisual);
      const len = Math.max(0.2, _dir.length());
      _dir.divideScalar(len);
      _mid.copy(startVisual).add(target).multiplyScalar(0.5);
      beamGroup.position.copy(_mid);
      beamGroup.quaternion.setFromUnitVectors(_up, _dir);
      beamCore.scale.set(1, len, 1);
      beamAura.scale.set(1, len, 1);
      beamGroup.visible = !0;
      beamT = beamDur;

      // 落点等离子冲击环 + 动态电弧闪光
      impactRing.position.copy(target).addScaledVector(hit.normal, 0.04);
      impactRing.lookAt(target.clone().add(hit.normal));
      impactRing.scale.setScalar(0.6);
      impactRing.visible = !0;

      fx &&
        fx.tracer &&
        fx.tracer(startVisual, target, {
          color: 0x8af2ff,
          intensity: 34,
          width: 0.06,
          speed: 520,
        });
      fx && fx.sparks && fx.sparks(target, hit.normal, 18);
      lp && lp.flash && lp.flash(startVisual, 0x67e8ff, 55, 10, 0.1);
      lp && lp.flash && lp.flash(target, 0x67e8ff, 70, 12, 0.14);
      player && player.addRecoil && player.addRecoil(0.022, (Math.random() - 0.5) * 0.008);
      player && player.addShake && player.addShake(0.18);
      cooldown = COOLDOWN.laser;
    }

    const firedKey = active;
    ammo[firedKey] = Math.max(0, ammo[firedKey] - 1);
    context.events.emit("special:fire", {
      key: firedKey,
      left: ammo[firedKey],
      muzzle: startVisual,
    });
    ammo[firedKey] <= 0 && cycle();
    return !0;
  }

  function update(dt) {
    if (cooldown > 0) cooldown = Math.max(0, cooldown - dt);
    if (beamGroup && beamT > 0) {
      beamT -= dt;
      const frac = Math.max(0, beamT / beamDur);
      const shrink = 0.25 + 0.75 * frac;
      beamCore.scale.x = beamCore.scale.z = shrink;
      beamAura.scale.x = beamAura.scale.z = 0.45 + 0.9 * frac;
      beamCore.material.opacity = frac * 0.98;
      beamAura.material.uniforms.uAlpha.value = frac * 0.85;
      beamAura.material.uniforms.uTime.value += dt;
      if (impactRing) {
        const ringS = 0.6 + (1 - frac) * 2.4;
        impactRing.scale.setScalar(ringS);
        impactRing.material.opacity = frac * 0.88;
      }
      if (beamT <= 0) {
        beamGroup.visible = !1;
        impactRing && (impactRing.visible = !1);
      }
    }
    const has = unlocked.has("armor"),
      p = context.player;
    // 关键修复：护盾球体仅在第三人称（p.view === 1）环绕奶蛙角色显示！
    // 原来误写成 p.view !== 1，导致第一人称下护盾糊满玩家眼球而第三人称却看不见。
    shield.visible = !!(has && p && p.alive && p.view === 1);
    shield.userData.hit = Math.max(0, (shield.userData.hit || 0) - dt * 3.8);
    if (shield.visible) {
      const ud = shield.userData;
      shield.position.set(p.pos.x, p.pos.y, p.pos.z);
      ud.t += dt;
      ud.r1.rotation.z += dt * 1.1;
      ud.r2.rotation.z -= dt * 0.82;
      ud.shellMat.uniforms.uTime.value = ud.t;
      ud.shellMat.uniforms.uStrength.value = armorHp / ARMOR_MAX;
      ud.shellMat.uniforms.uHit.value = ud.hit;
      ud.r1.material.opacity = 0.26 + 0.16 * (armorHp / ARMOR_MAX) + ud.hit * 0.4;
      ud.r2.material.opacity = 0.22 + 0.14 * (armorHp / ARMOR_MAX) + ud.hit * 0.35;
    }
  }

  function reset() {
    unlocked.clear();
    active = null;
    armorHp = 0;
    cooldown = 0;
    ammo.grenade = ammo.laser = 0;
    beamGroup && (beamGroup.visible = !1);
    impactRing && (impactRing.visible = !1);
    shield.visible = !1;
    shield.userData.hit = 0;
    beamT = 0;
  }

  return {
    grant,
    equip,
    cycle,
    fire,
    refill,
    absorb,
    reduction,
    update,
    reset,
    get unlocked() {
      return [...unlocked];
    },
    get active() {
      return active;
    },
    get ammo() {
      return { ...ammo };
    },
    get armorHp() {
      return armorHp;
    },
    get armorMax() {
      return ARMOR_MAX;
    },
    get cooldown() {
      return cooldown;
    },
    hud() {
      return {
        unlocked: [...unlocked],
        active,
        ammo: { ...ammo },
        armorHp,
        armorMax: ARMOR_MAX,
      };
    },
  };
}
