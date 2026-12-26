// Weapon state, firing, reloading, view model and animation integration.
import {
  Color,
  Euler,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
  defineModuleExports,
} from "../vendor/three-r180.js";
import { vf, zc } from "../core/config.js";
import { clamp, damp, lerp, saturate } from "../core/math.js";
import { Kc, mi, w_ } from "./geometry.js";
import { Bf, F_, N_, U_, Vv, Wv } from "./rig.js";
import { createGearModels } from "./loadout-gear.js";
import { createProjectiles } from "./projectiles.js";
import {
  createSpecialModels,
  createSpecialSystem,
} from "./special-weapons.js";

const weaponShowcaseModule = {};

defineModuleExports(weaponShowcaseModule, {
  create: () => createWeapon,
  showcase: () => showcaseWeapon,
});

const gi = Vector3;

const fm = Quaternion;

const Gv = 30;

const B_ = 150;

const O_ = 720;

const H_ = 26;

const V_ = 300;

const eu = {
  p: [0.118, -0.122, -0.275],
  r: [0.034, 0.085, -0.03],
};

const qv = {
  p: [0, -mi.sightY, -0.135],
  r: [0, 0, 0],
};

const tu = {
  p: [-0.035, 0.004, 0.03],
  r: [-0.04, 0.62, 0.26],
};

const nu = {
  p: [-0.03, 0.1, -0.02],
  r: [0.46, 0.22, -0.8],
};

const W_ = 2.1;

const G_ = 2.72;

const Yo = (i) => ((i = saturate(i)), i * i * i * (i * (6 * i - 15) + 10));

// Rifle-butt melee: wind-up, hit window, recover.
const MELEE = {
  dur: 0.48,
  hit: 0.12,
  damage: 65,
  range: 2.6,
  arc: 0.55,
};

// 三槽装备：1 PAC-9 / 2 近战（匕首 ⇄ 斧子）/ 3 投掷（烟雾蛋 ⇄ 手榴弹）。
// Q 或滚轮循环 1→2→3→1，正好三次切换；数字键直选；R 在主武器槽换弹、
// 在另外两槽切换该槽的两种武器。
const GEAR = {
  switchTime: 0.26,
  throwSpeed: 12.5,
  throwLife: 2.8,
  smokeDuration: 6.5,
  // 近战只保留匕首：单手持握、动作更快，不再做斧子变体。
  melee: [{ name: "匕首", dur: 0.36, hit: 0.1, damage: 62, range: 2.2, arc: 0.62 }],
  throwable: [
    { name: "烟雾蛋", key: "smoke", count: 3 },
    { name: "手榴弹", key: "grenade", count: 3 },
  ],
  pose: [0.16, -0.16, -0.3],
};

const meleeDir = new Vector3();

const meleeOrigin = new Vector3();

const pa = (i, e) => ({
  x: 0,
  v: 0,
  k: i,
  c: e,
});

function ma(i, e, t) {
  const n = t > 0.012 ? Math.ceil(t / 0.008) : 1,
    s = t / n;
  for (let o = 0; o < n; o++)
    ((i.v += ((e - i.x) * i.k - i.v * i.c) * s), (i.x += i.v * s));
  return i.x;
}

const i0 = (i, e, t, n = "XYZ") => new fm().setFromEuler(new Euler(i, e, t, n));

async function createWeapon(context) {
  // 投掷物与特殊武器系统由武器模块统一创建并挂到 context，
  // 单机流程与联机流程共用同一套状态（灯塔发放、弹药箱补给都走这里）。
  if (!context.projectiles) context.projectiles = createProjectiles(context);
  if (!context.special)
    context.special = createSpecialSystem(context, context.projectiles);
  const projectiles = context.projectiles,
    special = context.special;
  // 第一人称手：优先用奶蛙模型裁出的真实手臂，取不到时退回程序化蛙手。
  const e = new Group();
  e.name = "viewmodel-pac9";
  const t = w_(),
    n = {
      anodized_black: 2,
      gunmetal: 2,
      brass: 4,
      glove_fabric: 3,
      rubber: 4,
    },
    s = (Me) =>
      context.mats.get(Me, {
        triplanar: !0,
        vertexColors: !0,
        scale: n[Me] || 1,
      }),
    o = (Me, we) => {
      const be = new Mesh(Me, we);
      return (
        (be.castShadow = !1),
        (be.receiveShadow = !0),
        (be.frustumCulled = !1),
        be
      );
    },
    r = new MeshStandardMaterial({
      color: new Color(0.0085, 0.009, 0.0105),
      roughness: 0.4,
      metalness: 0.45,
      vertexColors: !0,
    });
  ((r.name = "pac9_anodised"), Bf(r, 0));
  const a = new MeshStandardMaterial({
    color: 16777215,
    roughness: 0.92,
    metalness: 0,
    vertexColors: !0,
  });
  a.name = "pac9_matte";
  const l = new MeshStandardMaterial({
    color: new Color(0.016, 0.016, 0.0165),
    roughness: 0.5,
    metalness: 0.7,
    vertexColors: !0,
  });
  ((l.name = "pac9_phosphate"), Bf(l, 1));
  const c = new MeshStandardMaterial({
    color: new Color(0.0125, 0.0128, 0.0135),
    roughness: 0.62,
    metalness: 0,
    vertexColors: !0,
  });
  ((c.name = "pac9_polymer"), Bf(c, 2));
  const u = new MeshStandardMaterial({
    color: new Color(0.105, 0.08, 0.05),
    roughness: 0.62,
    metalness: 0,
    vertexColors: !0,
  });
  ((u.name = "pac9_polymer_tan"),
    Bf(u, 2),
    e.add(o(t.ano, r), o(t.gun, l), o(t.poly, c), o(t.plain, a)));
  const h = o(t.bolt, l);
  e.add(h);
  // ---- 三槽 viewmodel 根节点 ----
  // 三套装备共用同一个挂在相机上的 loadoutRoot，切槽只切子 group 的
  // visible，不新建/销毁对象，也不会多出常驻 draw call。
  const loadoutRoot = new Group();
  loadoutRoot.name = "viewmodel-loadout";
  const meleeRoot = new Group();
  meleeRoot.name = "viewmodel-melee";
  const throwRoot = new Group();
  throwRoot.name = "viewmodel-throwable";
  const specialRoot = new Group();
  specialRoot.name = "viewmodel-special";
  const specialModels = createSpecialModels();
  const gear = createGearModels();
  ((gear.throwable[1].visible = !1),
    (specialModels.grenade.visible = !1),
    (specialModels.laser.visible = !1),
    (meleeRoot.visible = !1),
    (throwRoot.visible = !1),
    (specialRoot.visible = !1));
  const f = new Group(),
    p = new gi().fromArray(mi.magPos);
  f.position.copy(p);
  const d = o(t.round, s("brass"));
  (f.add(o(t.mag, u), d), e.add(f));
  let v = null,
    g = null,
    x = null;
  try {
    ((v = F_([
      ["model", -0.0168, -0.0315, 0.064, 0.0095, "L"],
      ["maker", -0.0168, -0.042, 0.064, 0.003, "L"],
      ["cal", -0.0168, -0.0465, 0.064, 0.0028, "L"],
      ["prop", -0.0168, -0.071, 0.066, 0.0026, "L"],
      ["auto", -0.0168, -0.027, -0.0335, 0.0036, "L"],
      ["semi", -0.0168, -0.0262, -0.049, 0.0036, "L"],
      ["safe", -0.0168, -0.0362, -0.062, 0.0036, "L"],
      ["rack", -0.0168, -0.004, -0.205, 0.02, "L"],
      ["warn", -0.0181, -0.01, 0.03, 0.0062, "L"],
      ["optic", -0.0195, 0.0735, 0.021, 0.0024, "L"],
      ["model", 0.0168, -0.0315, 0.068, 0.0095, "R"],
      ["warn", 0.0168, -0.066, 0.066, 0.0075, "R"],
      ["rack", 0.0168, -0.004, -0.205, 0.02, "R"],
      ["auto", 0.0168, -0.027, -0.0335, 0.0036, "R"],
      ["safe", 0.0168, -0.0362, -0.062, 0.0036, "R"],
      ["optic", 0.0195, 0.0735, 0.021, 0.0024, "R"],
      ["cal", 0.0181, 0.0245, -0.055, 0.0026, "R"],
      ["r2", 0, 0.04365, -0.0816, 0.003, "T"],
      ["r4", 0, 0.04365, -0.0616, 0.003, "T"],
      ["r6", 0, 0.04365, 0.0584, 0.003, "T"],
      ["r8", 0, 0.04365, 0.0784, 0.003, "T"],
      ["r10", 0, 0.04365, 0.0984, 0.003, "T"],
      ["r12", 0, 0.04365, 0.1184, 0.003, "T"],
    ])),
      (v.castShadow = !1),
      (v.receiveShadow = !0),
      (v.frustumCulled = !1),
      e.add(v));
  } catch (Me) {
    console.warn("[weapon] markings skipped: " + Me);
  }
  ((g = U_(
    mi.window.map((Me) => [
      Me[0] * 1.01,
      (Me[1] - mi.sightY) * 1.01 + mi.sightY,
    ]),
    mi.lensF + 0.0025,
  )),
    (g.frustumCulled = !1),
    e.add(g),
    (x = N_()),
    x.position.fromArray(mi.muzzle),
    (x.visible = !1),
    e.add(x));
  const y = (Me, we, be) => {
      const Oe = new gi(we[0], we[1], we[2])
        .normalize()
        .applyQuaternion(Me.clone().invert());
      return (be && (Oe.x *= -1), [Oe.x, Oe.y, Oe.z]);
    },
    b = i0(-0.24, 0, 0).multiply(i0(0, 0, -Math.PI / 2)),
    m = Vv({
      mirror: !1,
      fingers: [
        null,
        [0.62, 1.72, 0.8, 0],
        [0.68, 1.7, 0.8, -0.03],
        [0.74, 1.66, 0.8, -0.09],
      ],
      indexPoses: [
        [0.1, 0.16, 0.1, 0.05],
        [0.46, 1.15, 0.5, 0],
      ],
      thumb: [
        y(b, [-0.85, 0.05, -0.5]),
        y(b, [-0.6, -0.05, -0.8]),
        y(b, [-0.05, -0.2, -0.97]),
      ],
      forearm: y(b, [0.27, -0.44, 0.86]),
      sleeve: 0.34,
      // 奶蛙裸手：不要战术手套/袖套，改生成同色蛙前臂。
      bareFrog: !0,
    }),
    A = new Group();
  (A.quaternion.copy(b),
    A.position
      .fromArray(mi.grip)
      .sub(new gi(0.006, -0.031, -0.085).applyQuaternion(b)));
  // Milk-frog skin: plain shaded material so the 5-bit vertex palette reads
  // exactly as authored (orange back, cream palm, brown toe tips).
  const fp = new MeshStandardMaterial({
    color: 16777215,
    roughness: 0.58,
    metalness: 0,
    vertexColors: !0,
    // 阴雨港区环境光偏冷，裸蛙手会被压成深蓝绿（看着像战术袖套）。
    // 给一点暖色自补光，让 5-bit 蛙皮调色板在任何光照下都读作奶蛙的橙黄皮肤。
    emissive: new Color(0x6b4212),
    emissiveIntensity: 0.72,
  });
  fp.name = "frog_skin";
  const _ = fp;
  A.add(o(m.fabric, _));
  const M = o(m.index[0].clone(), _);
  (A.add(M), e.add(A));
  let E = m.index[0].attributes,
    w = m.index[1].attributes,
    S = -1;
  function z(Me) {
    if (Math.abs(Me - S) < 0.004) return;
    S = Me;
    const we = M.geometry.attributes.position,
      be = M.geometry.attributes.normal,
      Oe = E.position.array,
      pt = w.position.array,
      ut = E.normal.array,
      nn = w.normal.array;
    for (let bt = 0; bt < Oe.length; bt++)
      ((we.array[bt] = Oe[bt] + (pt[bt] - Oe[bt]) * Me),
        (be.array[bt] = ut[bt] + (nn[bt] - ut[bt]) * Me));
    ((we.needsUpdate = !0), (be.needsUpdate = !0));
  }
  const H = i0(0, 0, Math.PI / 2).multiply(i0(0.06, 0, 0)),
    O = Vv({
      mirror: !0,
      fingers: [
        [1.27, 1.42, 0.75, 0.02],
        [1.3, 1.45, 0.75, 0],
        [1.3, 1.45, 0.75, -0.02],
        [1.33, 1.45, 0.75, -0.05],
      ],
      thumb: [
        y(H, [0, 0.25, -0.97], !0),
        y(H, [0.05, 0.1, -0.99], !0),
        y(H, [0, 0, -1], !0),
      ],
      forearm: y(H, [-0.5, -0.35, 0.79], !0),
      sleeve: 0.34,
      bareFrog: !0,
    }),
    q = new Group();
  (q.add(o(O.fabric, _)), e.add(q));
  const U = new gi(0, -0.015, -0.055),
    T = (Me, we, be = U) => ({
      q: Me.clone(),
      p: new gi(we[0], we[1], we[2]).sub(be.clone().applyQuaternion(Me)),
    }),
    D = (Me, we, be, Oe, pt = null) => ({
      q: pt ? pt.clone() : Me.q.clone(),
      p: Me.p.clone().add(new gi(we, be, Oe)),
    }),
    C = i0(0, 0, Math.PI / 2).multiply(i0(0.12, 0, 0)),
    G = T(H, [-0.015, -0.062, -0.236]),
    j = T(C, [-0.0135, -0.15, -0.0745]),
    N = D(j, -0.035, -0.02, 0.01),
    Q = D(j, -0.06, -0.3, 0.13, C.clone().multiply(i0(-0.5, 0, 0.25))),
    K = D(j, 0, -0.035, 0.004),
    ie = D(j, -0.004, -0.06, 0),
    F = D(j, 0, -0.012, 0),
    X = i0(-0.6, 0, 0).multiply(
      new fm().setFromRotationMatrix(
        new Matrix4().makeBasis(
          new gi(0, 0, 1),
          new gi(-1, 0, 0),
          new gi(0, -1, 0),
        ),
      ),
    ),
    ne = T(
      X,
      [mi.handlePos[0] - 0.004, mi.handlePos[1], mi.handlePos[2]],
      new gi(0, -0.024, -0.118),
    ),
    re = D(ne, 0, 0, mi.boltTravel),
    $ = [
      [0, G],
      [0.1, G],
      [0.36, N],
      [0.44, j],
      [0.5, j],
      [0.8, Q],
      [0.98, Q],
      [1.28, K],
      [1.35, j],
      [1.45, ie],
      [1.52, F],
      [1.62, j],
      [1.7, N],
      [2.02, G],
      [9, G],
    ],
    ue = [
      ...$.slice(0, 12),
      [1.7, N],
      [1.96, ne],
      [2.02, ne],
      [2.14, re],
      [2.19, re],
      [2.26, ne],
      [2.36, ne],
      [2.66, G],
      [9, G],
    ],
    me = 0.47,
    ee = 1.345,
    B = 2.02,
    P = 2.14,
    V = 2.19,
    Y = new gi(),
    L = new fm(),
    Z = new fm(),
    J = new gi(),
    oe = new gi(),
    fe = new gi();
  function le(Me, we) {
    let be = 0;
    for (; be < Me.length - 2 && we > Me[be + 1][0];) be++;
    const Oe = Me[be],
      pt = Me[be + 1],
      ut = Yo((we - Oe[0]) / Math.max(1e-4, pt[0] - Oe[0]));
    (Y.copy(Oe[1].p).lerp(pt[1].p, ut), L.copy(Oe[1].q).slerp(pt[1].q, ut));
  }
  (q.position.copy(G.p), q.quaternion.copy(G.q));
  const R = C.clone().invert();
  // ---- 装备槽专用「裸蛙握持手」----
  // 旧实现直接 clone 主武器那两只带枪械动画 quaternion / position 的手 (A / q)，
  // 再用 holder 的缩放与位移覆盖，于是手掌堆叠、手指翻转、前臂怼镜头，
  // 就是试玩反馈的「奶蛙拿武器时手部变形严重」。
  // 现在每槽单独用 Vv() 程序化生成姿态明确的手：四指环握柄、拇指压另一侧、
  // 前臂统一朝右下后方出画；整组只有一次「等比缩放 + 位移 + 小角度旋转」，
  // 不存在任何非等比拉伸，也不会继承枪械动画的局部变换。
  const GRIP_THUMB_R = [
    [-0.82, 0.28, -0.5],
    [-0.55, 0.08, -0.83],
    [-0.05, -0.12, -0.99],
  ];
  const GRIP_THUMB_L = GRIP_THUMB_R.map((v) => [-v[0], v[1], v[2]]);
  const FOREARM_R = [0.34, -0.72, 0.6];
  const FOREARM_L = [-0.34, -0.72, 0.6];

  function gripFingers(curl) {
    const f = (a, b, c, t) => [a * curl, b * curl, c * curl, t];
    return [
      f(1.02, 1.18, 0.7, 0.03),
      f(1.08, 1.22, 0.72, 0),
      f(1.1, 1.22, 0.72, -0.02),
      f(1.12, 1.18, 0.7, -0.05),
    ];
  }

  function makeGripHand(q, mirror, forearm, thumbs, curl) {
    const gset = Vv({
      mirror,
      fingers: gripFingers(curl),
      thumb: thumbs.map((v) => y(q, v, mirror)),
      forearm: y(q, forearm, mirror),
      sleeve: 0.34,
      bareFrog: !0,
    });
    const g = new Group();
    ((g.name = mirror ? "gear-hand-R" : "gear-hand-L"),
      g.quaternion.copy(q),
      g.add(o(gset.fabric, fp)));
    return g;
  }

  function dressGear(root, models, cfg) {
    const holder = new Group();
    ((holder.name = "gear-holder"),
      holder.scale.setScalar(cfg.scale),
      holder.position.fromArray(cfg.pos),
      holder.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]));
    const items = new Group();
    ((items.name = "gear-items"),
      items.position.fromArray(cfg.itemPos || [0, 0, 0]),
      items.rotation.set(0, 0, 0),
      holder.add(items));
    for (const m of models) (m.position.set(0, 0, 0), items.add(m));
    // 匕首与投掷物只露武器本身：没有可用的绑定手时，露出手臂反而会穿模。
    if (!cfg.hideHand) {
      const R = makeGripHand(
        i0(cfg.qR[0], cfg.qR[1], cfg.qR[2]),
        !0,
        FOREARM_R,
        GRIP_THUMB_R,
        cfg.curl || 1,
      );
      (R.position.fromArray(cfg.handR), holder.add(R));
      if (cfg.handL) {
        const L = makeGripHand(
          i0(cfg.qL[0], cfg.qL[1], cfg.qL[2]),
          !1,
          FOREARM_L,
          GRIP_THUMB_L,
          cfg.curl || 1,
        );
        (L.position.fromArray(cfg.handL), holder.add(L));
      }
    }
    root.add(holder);
    return holder;
  }
  const specialHolder =
    (dressGear(meleeRoot, gear.melee, {
      // 战术短刃斜竖于右下象限，完整展示钢刃血槽与黄铜护手且绝不遮挡准心。
      scale: 0.62,
      pos: [0.205, -0.112, -0.36],
      rot: [0.46, -0.34, 0.44],
      hideHand: !0,
      qR: [-0.16, -0.08, 0.1],
      handR: [0.012, -0.008, 0.075],
      curl: 0.92,
    }),
    dressGear(throwRoot, gear.throwable, {
      // 只露投掷物本身：弹体缩到右下角，不贴脸也不露手臂。
      scale: 0.48,
      pos: [0.245, -0.105, -0.44],
      rot: [0.02, -0.16, 0.06],
      hideHand: !0,
      qR: [0.7, 0.06, 0.12],
      handR: [-0.012, -0.03, 0.085],
      itemPos: [0.004, 0.05, -0.03],
      curl: 0.8,
    }),
    dressGear(specialRoot, Object.values(specialModels), {
      // 重型特殊武器构图：抬高视野完整展现 MGL-6 六发黄铜转轮与天穹悬空晶核，支持右键精确瞄准。
      scale: 0.56,
      pos: [0.192, -0.125, -0.5],
      rot: [0.02, -0.16, 0.02],
      qR: [-1.05, 0, 0.08],
      handR: [0.004, -0.062, 0.205],
      qL: [-0.9, -0.22, -0.1],
      handL: [0.004, -0.042, -0.24],
      curl: 1,
    }));
  (loadoutRoot.add(e, meleeRoot, throwRoot, specialRoot),
    loadoutRoot.traverse((Me) => {
      Me.layers.set(zc);
    }),
    context.camera.add(loadoutRoot));
  let I =
      Object.values(t).reduce((Me, we) => Me + Kc(we), 0) +
      Kc(m.fabric) +
      Kc(m.index[0]) +
      Kc(O.fabric) +
      (v ? Kc(v.geometry) : 0) +
      2,
    se = 0;
  (e.traverse((Me) => {
    Me.isMesh && se++;
  }),
    console.log(
      `[weapon] ${mi.name}: ${Math.round(I)} tris, ${se} meshes (flash only while firing)`,
    ));
  // ---------- 三槽装备状态（独立于枪械动画状态 k） ----------
  let slot = 0,
    variant = [0, 0, 0, 0],
    swapT = 0,
    gearBusy = !1,
    gearT = 0,
    gearHit = !1,
    // 投掷动作状态：抬起 → 前甩 → 收臂，投掷物在前甩末端才生成。
    throwT = -1,
    throwDone = !1,
    slotPrevFire = !1,
    savedAmmo = Gv,
    savedReserve = B_,
    throwCounts = {
      smoke: GEAR.throwable[0].count,
      grenade: GEAR.throwable[1].count,
    },
    smokeClouds = [];
  const ae = context.rng && context.rng.fork ? context.rng.fork() : Math.random,
    k = {
      t: 0,
      cooldown: 0,
      prevFire: !1,
      dryDone: !1,
      autoReload: -1,
      reload: null,
      burst: 0,
      lastShot: -9,
      bloom: 0,
      heat: 0,
      smoke: 0,
      smokeTick: 0,
      adsLin: 0,
      adsE: 0,
      sprintT: 0,
      reloadW: 0,
      rackW: 0,
      bobPhase: 0,
      bobAmt: 0,
      finger: 0,
      boltT: 9,
      boltLocked: !1,
      flashT: 0,
      flashDur: 0.05,
      recPhase: 0,
      wasGround: !0,
      lastVy: 0,
      spreadS: 0.0125,
      idleT: 0,
      inspect: -1,
      meleeT: -1,
      meleeHit: !1,
      kZ: pa(520, 30),
      kP: pa(380, 26),
      kY: pa(300, 22),
      kR: pa(300, 20),
      swY: pa(110, 15),
      swP: pa(110, 15),
      jY: pa(140, 13),
      jP: pa(140, 13),
      bump: pa(600, 30),
    },
    ce = {
      freeze: !1,
      reloadT: null,
      empty: !1,
      flash: !1,
      noFire: !1,
    },
    ve = {
      name: mi.name,
      ammo: Gv,
      magSize: Gv,
      reserve: B_,
      state: "idle",
      ads: 0,
      spread: 0.0125,
      damage: H_,
      rpm: O_,
      root: loadoutRoot,
      debug: ce,
      info: {
        tris: Math.round(I),
        meshes: se,
      },
      // HUD 每帧读取的槽位信息（四槽：主武器 / 近战 / 投掷 / 特殊武器）
      slots: {
        current: 0,
        names: [mi.name, GEAR.melee[0].name, GEAR.throwable[0].name, "特殊武器（未解锁）"],
        counts: [Gv, 1, 6, 0],
      },
      gear: { counts: throwCounts, special: special.hud() },
      update: Xe,
      reset: _e,
      setVisible(Me) {
        loadoutRoot.visible = !!Me;
      },
      isVisible() {
        return !!loadoutRoot.visible;
      },
      setSlot: (n) => setSlot(n),
      cycleSlot: (d) => setSlot(slot + (d || 1)),
      // 供截图自检 / 调试直选近战、投掷变体（R 键走同一套 applyVariant）。
      setVariant(n, v) {
        const s = ((Math.round(n) % 4) + 4) % 4;
        if (s !== 1 && s !== 2) return;
        if (s === 1 && GEAR.melee.length < 2) return;
        ((variant[s] = ((Math.round(v) % 2) + 2) % 2),
          applyVariant(),
          syncLoadoutHud(),
          context.events.emit("weapon:slot", { slot, name: ve.name }));
      },
      muzzleWorld: Re,
      reloadNow: Fe,
      melee: MeleeStrike,
      addAmmo(Me) {
        // 弹药箱补给：先补备弹，再顺手把当前弹匣压满，避免"备弹一堆、枪里没子弹"。
        const n = Math.max(0, Math.round(+Me || 0));
        ve.reserve += n;
        if (slot === 0) {
          const take = Math.min(Math.max(0, ve.magSize - ve.ammo), ve.reserve);
          ((ve.ammo += take), (ve.reserve -= take), (ce.empty = !1));
        }
        syncLoadoutHud();
      },
      refillThrowables() {
        refillThrowables();
      },
      get special() {
        return special;
      },
      get projectiles() {
        return projectiles;
      },
      setWetness(Me) {
        Wv.value = Math.max(0, Math.min(1, +Me || 0));
      },
      snap() {
        k.adsLin = context.input.ads ? 1 : 0;
        for (const Me of [
          "kZ",
          "kP",
          "kY",
          "kR",
          "swY",
          "swP",
          "jY",
          "jP",
          "bump",
        ])
          ((k[Me].x = 0), (k[Me].v = 0));
        k.sprintT = context.player.sprinting ? 1 : 0;
      },
    };
  function _e() {
    ((ve.ammo = Gv),
      (ve.reserve = B_),
      (ve.state = "idle"),
      (ve.ads = 0),
      Object.assign(k, {
        cooldown: 0,
        prevFire: !1,
        dryDone: !1,
        autoReload: -1,
        reload: null,
        burst: 0,
        lastShot: -9,
        bloom: 0,
        heat: 0,
        smoke: 0,
        adsLin: 0,
        adsE: 0,
        sprintT: 0,
        reloadW: 0,
        boltT: 9,
        boltLocked: !1,
        flashT: 0,
        idleT: 0,
        inspect: -1,
        meleeT: -1,
        meleeHit: !1,
      }));
    for (const Me of ["kZ", "kP", "kY", "kR", "swY", "swP", "jY", "jP", "bump"])
      ((k[Me].x = 0), (k[Me].v = 0));
    ((d.visible = !0),
      (f.visible = !0),
      f.position.copy(p),
      f.quaternion.identity(),
      q.position.copy(G.p),
      q.quaternion.copy(G.q),
      resetLoadout());
  }
  const Te = new Matrix4();
  function Pe(Me, we) {
    (e.updateMatrix(), we.fromArray(Me).applyMatrix4(e.matrix));
    const be = context.camera,
      Oe =
        Math.tan((be.fov * Math.PI) / 360) /
        Math.tan((context.viewCamera.fov * Math.PI) / 360);
    return (
      (we.x *= Oe),
      (we.y *= Oe),
      we.applyQuaternion(be.quaternion).add(be.position)
    );
  }
  function Re(Me = new gi()) {
    return Pe(mi.muzzle, Me);
  }
  // 将第一人称特殊武器枪口坐标换算到主相机世界空间，让激光束与炮口焰真正从炮管射出。
  function specialMuzzleWorld(out = new gi()) {
    const key = special.active,
      mod = key && specialModels[key],
      local = (mod && mod.userData && mod.userData.muzzle) || [0, 0.01, -0.62];
    specialHolder.updateMatrix();
    specialRoot.updateMatrix();
    out.fromArray(local).applyMatrix4(specialHolder.matrix).applyMatrix4(specialRoot.matrix);
    const be = context.camera,
      Oe =
        Math.tan((be.fov * Math.PI) / 360) /
        Math.tan((context.viewCamera.fov * Math.PI) / 360);
    return (
      (out.x *= Oe),
      (out.y *= Oe),
      out.applyQuaternion(be.quaternion).add(be.position)
    );
  }
  function Fe() {
    if (k.reload || ve.ammo >= ve.magSize || ve.reserve <= 0) return !1;
    const Me = ve.ammo <= 0;
    return (
      (k.reload = {
        t: 0,
        T: Me ? G_ : W_,
        empty: Me,
        f: {},
      }),
      (k.autoReload = -1),
      context.events.emit("weapon:reload", {
        phase: "start",
        empty: Me,
      }),
      !0
    );
  }
  const ze = new gi(),
    We = new gi(),
    Ne = new gi(),
    dt = new gi(),
    xe = new gi(),
    Ie = new gi();
  function MeleeStrike() {
    if (
      k.meleeT >= 0 ||
      k.reload ||
      k.sprintT > 0.5 ||
      (context.player && !context.player.alive)
    )
      return !1;
    return (
      (k.meleeT = 0),
      (k.meleeHit = !1),
      (k.idleT = 0),
      k.inspect >= 0 && (k.inspect = -1),
      context.events.emit("weapon:melee", {}),
      !0
    );
  }
  function meleeUpdate(Me) {
    k.meleeT += Me;
    if (!k.meleeHit && k.meleeT >= MELEE.hit) {
      k.meleeHit = !0;
      const be = context.camera,
        Oe = meleeDir.set(0, 0, -1).applyQuaternion(be.quaternion).normalize(),
        pt = meleeOrigin.copy(context.player.eye || be.position);
      try {
        context.combat.meleeAttack &&
          context.combat.meleeAttack(pt, Oe, {
            damage: MELEE.damage,
            range: MELEE.range,
            arc: MELEE.arc,
          });
      } catch {}
    }
    k.meleeT >= MELEE.dur && (k.meleeT = -1);
  }

  function Be() {
    const Me = context.player,
      we = context.camera;
    (ve.ammo--,
      k.burst++,
      (k.lastShot = k.t),
      (k.heat = Math.min(1.3, k.heat + 0.05)));
    const be = ve.spread,
      Oe = ae() * Math.PI * 2,
      pt = Math.tan(be) * Math.sqrt(ae());
    (ze
      .set(Math.cos(Oe) * pt, Math.sin(Oe) * pt, -1)
      .normalize()
      .applyQuaternion(we.quaternion),
      Ie.copy(Me.eye || we.position));
    let ut = null;
    try {
      ut = context.combat.playerShot(Ie, ze, {
        damage: H_,
        range: V_,
      });
    } catch {}
    (ut && ut.point ? Ne.copy(ut.point) : Ne.copy(Ie).addScaledVector(ze, V_),
      Re(We));
    const nn = context.fx;
    (nn &&
      (nn.tracer && nn.tracer(We, Ne),
      nn.shell &&
        (Pe(mi.eject, dt),
        xe
          .set(2 + ae() * 1.2, 1.2 + ae() * 0.8, 0.5 - ae() * 0.6)
          .applyQuaternion(we.quaternion),
        Me.vel && xe.add(Me.vel),
        nn.shell(dt, xe))),
      context.render &&
        context.render.lightPool &&
        context.render.lightPool.flash(We, 16756832, 45, 9, 0.05),
      context.events.emit("weapon:fire", {
        origin: Ie,
        dir: ze,
        muzzle: We,
        ads: k.adsE,
      }));
    const bt = lerp(1, 0.55, k.adsE) * (Me.crouching ? 0.85 : 1),
      Os = k.burst,
      pn = Os <= 9 ? 1 : 0.38,
      Ti =
        (Os < 4
          ? (ae() - 0.5) * 0.0022
          : Math.sin(Os * 0.57 + k.recPhase) * 0.0042 + (ae() - 0.5) * 0.002) *
        bt;
    (Me.addRecoil && Me.addRecoil(0.0068 * pn * bt * (0.85 + ae() * 0.3), Ti),
      Me.addShake && Me.addShake(0.12 * bt),
      (k.kZ.v += 1.5 * lerp(1, 0.6, k.adsE)),
      (k.kP.v += 1.5 * bt),
      (k.kY.v += (ae() - 0.5) * 1 * bt),
      (k.kR.v += (ae() - 0.5) * 1.8 * bt),
      (k.bloom = Math.min(1, k.bloom + 0.17)),
      (k.flashT = k.flashDur = 0.036 + ae() * 0.02));
    const ho = x.material.uniforms;
    ((ho.uSeed.value = ae() * 100),
      (ho.uJet.value = 0.6 + ae() * 0.6),
      (x.rotation.z = (ae() - 0.5) * 0.4));
    const Rs = (0.8 + ae() * 0.5) * lerp(1, 0.62, k.adsE);
    (x.scale.set(Rs, Rs, Rs * (0.8 + ae() * 0.5)),
      (k.boltT = 0),
      ve.ammo <= 0 && ((k.boltLocked = !0), (d.visible = !1)));
  }
  // ---------- 三槽切换与近战 ----------
  function slotNames() {
    const sp = special.active
      ? special.active === "grenade"
        ? "榴弹炮"
        : "激光炮"
      : "特殊武器（未解锁）";
    return [
      mi.name,
      (GEAR.melee[variant[1]] || GEAR.melee[0]).name,
      GEAR.throwable[variant[2]].name,
      sp,
    ];
  }
  function syncLoadoutHud() {
    if (slot === 0) ((ve.name = mi.name), (ve.magSize = Gv));
    else if (slot === 1)
      ((ve.name = (GEAR.melee[variant[1]] || GEAR.melee[0]).name),
        (ve.magSize = 1),
        (ve.ammo = 1),
        (ve.reserve = 0));
    else if (slot === 3) {
      const a = special.ammo,
        key = special.active;
      ((ve.name = key ? (key === "grenade" ? "榴弹炮" : "激光炮") : "特殊武器"),
        (ve.magSize = key === "grenade" ? 6 : 14),
        (ve.ammo = key ? a[key] || 0 : 0),
        (ve.reserve = 0));
    } else {
      const g = GEAR.throwable[variant[2]];
      ((ve.name = `${g.name} ×${throwCounts[g.key]}`),
        (ve.magSize = 1),
        (ve.ammo = throwCounts[g.key]),
        (ve.reserve = 0));
    }
    ((ve.slots.current = slot),
      (ve.slots.names = slotNames()),
      (ve.slots.counts = [
        ve.ammo,
        1,
        throwCounts.smoke + throwCounts.grenade,
        special.active ? special.ammo[special.active] || 0 : 0,
      ]),
      (ve.gear.counts = throwCounts),
      (ve.gear.variant = variant.slice()),
      (ve.gear.special = special.hud()));
  }
  function applyVariant() {
    gear.melee.forEach((g, i) => (g.visible = i === variant[1]));
    gear.throwable.forEach((g, i) => (g.visible = i === variant[2]));
    const key = special.active;
    (specialModels.grenade.visible = key === "grenade",
      (specialModels.laser.visible = key === "laser"));
  }
  function setSlot(n, instant) {
    n = ((Math.round(n) % 4) + 4) % 4;
    if (n === slot && !instant) return;
    slot === 0 && ((savedAmmo = ve.ammo), (savedReserve = ve.reserve));
    ((slot = n),
      (e.visible = n === 0),
      (meleeRoot.visible = n === 1),
      (throwRoot.visible = n === 2),
      (specialRoot.visible = n === 3),
      (swapT = instant ? 0 : GEAR.switchTime),
      (gearBusy = !1),
      (gearT = 0),
      (gearHit = !1),
      (throwT = -1),
      throwRoot.position.set(0, 0, 0),
      throwRoot.rotation.set(0, 0, 0),
      meleeRoot.position.set(0, 0, 0),
      meleeRoot.rotation.set(0, 0, 0),
      n === 0 && ((ve.ammo = savedAmmo), (ve.reserve = savedReserve)),
      applyVariant(),
      syncLoadoutHud(),
      context.events.emit("weapon:slot", { slot: n, name: ve.name }));
  }
  function cycleVariant() {
    if (slot === 0) return Fe();
    if (slot === 3) {
      const k = special.cycle();
      k && (applyVariant(), (swapT = 0.2));
      return syncLoadoutHud();
    }
    if (slot === 1 && GEAR.melee.length < 2) return;
    ((variant[slot] = (variant[slot] + 1) % 2),
      applyVariant(),
      (swapT = 0.2),
      syncLoadoutHud(),
      context.events.emit("weapon:slot", { slot, name: ve.name }));
  }
  function refillThrowables() {
    ((throwCounts.smoke = GEAR.throwable[0].count),
      (throwCounts.grenade = GEAR.throwable[1].count),
      syncLoadoutHud());
  }
  function resetLoadout() {
    ((slot = 0),
      (variant = [0, 0, 0, 0]),
      (swapT = 0),
      (gearBusy = !1),
      (gearT = 0),
      (gearHit = !1),
      (throwT = -1),
      (slotPrevFire = !1),
      (throwCounts = {
        smoke: GEAR.throwable[0].count,
        grenade: GEAR.throwable[1].count,
      }),
      (e.visible = !0),
      (meleeRoot.visible = !1),
      (throwRoot.visible = !1),
      (specialRoot.visible = !1),
      meleeRoot.position.set(0, 0, 0),
      meleeRoot.rotation.set(0, 0, 0),
      applyVariant(),
      special.reset(),
      projectiles.clear(),
      (smokeClouds.length = 0));
    syncLoadoutHud();
  }
  // 投掷：先抬臂蓄力，再前甩出手，投掷物在「手甩到最前」的瞬间才生成，
  // 丢完收臂归位 —— 参考 CF 的投掷节奏，而不是按一下就凭空出现。
  const THROW_DUR = 0.52;
  function beginThrow() {
    const g = GEAR.throwable[variant[2]];
    if ((throwCounts[g.key] || 0) <= 0) {
      context.hud &&
        context.hud.warn &&
        context.hud.warn("该投掷物已用尽 · 去弹药箱补给", 1.8);
      return;
    }
    ((throwT = 0), (throwDone = !1), (swapT = 0), syncLoadoutHud());
  }
  function releaseThrow(we) {
    const g = GEAR.throwable[variant[2]];
    if ((throwCounts[g.key] || 0) <= 0) return;
    throwCounts[g.key] -= 1;
    const dir = new gi(0, 0, -1)
        .applyQuaternion(context.camera.quaternion)
        .normalize(),
      org = (we.eye || context.camera.position).clone(),
      start = org.clone().addScaledVector(dir, 0.42);
    projectiles.spawn(g.key, start, dir, {
      speed: GEAR.throwSpeed,
      damage: g.key === "grenade" ? 95 : 0,
      radius: 3.8,
    });
    context.events.emit("weapon:throw", { kind: g.key, pos: start, dir });
    syncLoadoutHud();
  }

  function updateLoadout(dt, be, we) {
    const blocked = !!(ce && ce.noFire);
    // 数字键直选 / Q 循环 / 滚轮循环（1→2→3→4→1）/ R 换弹或换变体
    if (be.pressed) {
      (be.pressed("slot1") && setSlot(0),
        be.pressed("slot2") && setSlot(1),
        be.pressed("slot3") && setSlot(2),
        be.pressed("slot4") && setSlot(3));
      let steps = be.pressed("nextSlot") ? 1 : 0;
      const w = be.wheelSteps || 0;
      w && ((steps += Math.sign(w)), (be.wheelSteps = 0));
      steps && setSlot(slot + steps);
      be.pressed("reload") &&
        (slot === 0 ? Fe() : slot === 3 ? cycleVariant() : cycleVariant());
      // G：一键切到特殊武器槽，并在已解锁的榴弹炮 / 激光炮之间循环。
      be.pressed("cycleSpecial") &&
        (slot !== 3 && setSlot(3),
          special.cycle(),
          applyVariant(),
          (swapT = 0.2),
          syncLoadoutHud());
    }
    swapT > 0 && (swapT = Math.max(0, swapT - dt));
    const attackEdge =
      !blocked &&
      ((!!be.fire && !slotPrevFire) || !!(be.pressed && be.pressed("melee")));
    slotPrevFire = !!be.fire;
    if (slot === 1) {
      attackEdge &&
        !gearBusy &&
        swapT <= 0 &&
        ((gearBusy = !0), (gearT = 0), (gearHit = !1));
      if (gearBusy) {
        gearT += dt;
        const cfg = GEAR.melee[variant[1]] || GEAR.melee[0];
        if (!gearHit && gearT >= cfg.hit) {
          gearHit = !0;
          const dir = new gi(0, 0, -1)
              .applyQuaternion(context.camera.quaternion)
              .normalize(),
            org = we.eye || context.camera.position;
          try {
            context.combat.meleeAttack(org, dir, {
              damage: cfg.damage,
              range: cfg.range,
              arc: cfg.arc,
            });
          } catch {}
        }
        const t = Math.min(1, gearT / cfg.dur),
          s = Math.sin(t * Math.PI);
        (meleeRoot.position.set(-0.06 * s, 0.03 * s, -0.12 * s),
          meleeRoot.rotation.set(-0.55 * s, 0.35 * s, 0.5 * s));
        gearT >= cfg.dur &&
          ((gearBusy = !1),
            meleeRoot.position.set(0, 0, 0),
            meleeRoot.rotation.set(0, 0, 0));
      }
    } else if (slot === 2) {
      attackEdge && swapT <= 0 && throwT < 0 && beginThrow();
      if (throwT >= 0) {
        throwT += dt;
        const t = Math.min(1, throwT / THROW_DUR);
        let py = 0,
          pz = 0,
          rx = 0;
        if (t < 0.32) {
          // 抬臂蓄力
          const u = t / 0.32;
          ((py = 0.1 * u), (pz = 0.07 * u), (rx = -0.8 * u));
        } else if (t < 0.52) {
          // 前甩出手
          const u = (t - 0.32) / 0.2;
          ((py = 0.1 - 0.26 * u), (pz = 0.07 - 0.33 * u), (rx = -0.8 + 1.25 * u));
        } else {
          // 收臂归位
          const u = (t - 0.52) / 0.48;
          ((py = -0.16 * (1 - u)), (pz = -0.26 * (1 - u)), (rx = 0.45 * (1 - u)));
        }
        (throwRoot.position.set(-0.02 * Math.sin(t * Math.PI), py, pz),
          throwRoot.rotation.set(rx, 0, 0));
        if (!throwDone && throwT >= THROW_DUR * 0.38) {
          ((throwDone = !0), releaseThrow(we));
        }
        if (throwT >= THROW_DUR) {
          ((throwT = -1),
            throwRoot.position.set(0, 0, 0),
            throwRoot.rotation.set(0, 0, 0));
        }
      } else {
        const t = swapT / GEAR.switchTime;
        ((throwRoot.position.y = -0.09 * t + 0.02 * (1 - t)),
          (throwRoot.position.z = 0.04 * (1 - t)),
          (throwRoot.rotation.x = 0.25 * t - 0.35 * (1 - t)));
      }
    } else if (slot === 3) {
      // 特殊武器：支持按住半自动连发、真实枪口投影、转轮/陀螺动画与重型弹簧后坐。
      const wantFire = !blocked && !!be.fire && swapT <= 0;
      if (wantFire && (attackEdge || special.cooldown <= 0)) {
        const dir = new gi(0, 0, -1)
            .applyQuaternion(context.camera.quaternion)
            .normalize(),
          org = (we.eye || context.camera.position).clone(),
          keyBefore = special.active,
          muzzleW =
            we.view === 1
              ? org.clone().addScaledVector(dir, 0.72)
              : specialMuzzleWorld(We);
        if (special.fire(org, dir, muzzleW)) {
          if (keyBefore === "grenade") {
            k.kZ.v += 3.9;
            k.kP.v += 4.3;
            k.kR.v += (ae() - 0.5) * 2.2;
            const ud = specialModels.grenade.userData;
            ud && (ud.drumTarget = (ud.drumTarget || 0) + Math.PI / 3);
          } else {
            k.kZ.v += 2.3;
            k.kP.v += 2.1;
            k.kR.v += (ae() - 0.5) * 1.4;
            const ud = specialModels.laser.userData;
            ud && (ud.spinBoost = 14);
          }
        } else if (attackEdge && special.cooldown <= 0) {
          context.hud &&
            context.hud.warn &&
            context.hud.warn("特殊武器未解锁或弹药耗尽", 1.8);
        }
      }
      applyVariant();
    } else {
      ((throwRoot.position.y = 0),
        (throwRoot.position.z = 0),
        (throwRoot.rotation.x = 0));
    }
    syncLoadoutHud();
  }

  function Xe(Me) {
    const we = context.player,
      be = context.input;
    if (!we || !be || !we.alive) {
      ((k.prevFire = !1), x && (x.visible = !1));
      return;
    }
    k.t += Me;
    // 四槽装备（主武器 / 近战 / 投掷 / 特殊武器）的切槽、攻击与投掷物逻辑。
    // 非主武器槽时禁用枪械开火、换弹与枪托近战，避免重复伤害与误射击。
    updateLoadout(Me, be, we);
    const primary = slot === 0;
    // 第三人称会隐藏第一人称枪模，但开火逻辑不该跟着一起关掉。
    const Oe =
        !!be.fire &&
        primary &&
        (e.visible || (context.player && context.player.view === 1)) &&
        !ce.noFire,
      pt = Oe && !k.prevFire;
    ((k.prevFire = Oe), Oe || (k.dryDone = !1));
    const ut = !!we.sprinting && !Oe && !be.ads && !k.reload;
    ((k.sprintT = damp(k.sprintT, ut ? 1 : 0, 9, Me)),
      primary && be.pressed && be.pressed("reload") && Fe(),
      primary && be.pressed && be.pressed("melee") && MeleeStrike(),
      k.meleeT >= 0 && meleeUpdate(Me),
      k.autoReload >= 0 && ((k.autoReload -= Me), k.autoReload < 0 && Fe()));
    let nn = 0;
    if (
      (ce.reloadT != null &&
        !k.reload &&
        (k.reload = {
          t: 0,
          T: ce.empty ? G_ : W_,
          empty: ce.empty,
          f: {},
        }),
      k.reload)
    ) {
      const Je = k.reload;
      ce.reloadT != null ? (Je.t = ce.reloadT) : (Je.t += Me);
      const Pt = Je.t,
        Vt = (Tt, Ai) =>
          Pt >= Ai && !Je.f[Tt]
            ? ((Je.f[Tt] = 1),
              context.events.emit("weapon:reload", {
                phase: Tt,
                empty: Je.empty,
              }),
              !0)
            : !1;
      if (
        (Vt("magout", me) && (k.bump.v -= 0.25),
        Pt > 0.86 && !Je.f.fresh && ((Je.f.fresh = 1), (d.visible = !0)),
        Vt("magin", ee))
      ) {
        k.bump.v += 0.55;
        const Tt = Math.min(ve.magSize - ve.ammo, ve.reserve);
        ((ve.ammo += Tt), (ve.reserve -= Tt), Je.empty || (k.boltLocked = !1));
      }
      (Pt >= 1.5 && !Je.f.tap && ((Je.f.tap = 1), (k.bump.v += 0.4)),
        Je.empty &&
          (Pt >= B &&
            (nn =
              Pt < P
                ? Yo((Pt - B) / (P - B))
                : Pt < V
                  ? 1
                  : Math.max(0, 1 - (Pt - V) / 0.035)),
          Vt("bolt", V) &&
            ((k.boltLocked = !1), (k.bump.v += 0.3), (k.kZ.v -= 0.5))),
        le(Je.empty ? ue : $, Pt),
        q.position.copy(Y),
        q.quaternion.copy(L),
        Pt >= me && Pt < ee
          ? (Z.copy(L).multiply(R),
            f.quaternion.copy(Z),
            f.position.copy(p).sub(j.p).applyQuaternion(Z).add(Y))
          : (f.quaternion.identity(), f.position.copy(p)));
      const ss = Yo(Pt / 0.3),
        Hs = 1 - Yo((Pt - (Je.T - 0.46)) / 0.4);
      ((k.reloadW = Math.min(ss, Hs)),
        (k.rackW = Je.empty ? Yo((Pt - 1.62) / 0.3) * Hs : 0),
        Pt >= Je.T &&
          ce.reloadT == null &&
          ((k.reload = null),
          (k.reloadW = 0),
          (k.rackW = 0),
          context.events.emit("weapon:reload", {
            phase: "done",
          }),
          q.position.copy(G.p),
          q.quaternion.copy(G.q)));
    }
    k.cooldown -= Me;
    const bt = !k.reload && k.sprintT < 0.45 && k.meleeT < 0;
    if (Oe && bt)
      if (ve.ammo > 0) {
        let Je = 0;
        for (; k.cooldown <= 0 && ve.ammo > 0 && Je < 3;)
          (Be(), (k.cooldown += 60 / O_), Je++);
      } else
        k.dryDone ||
          ((k.dryDone = !0),
          context.events.emit("weapon:dry", {}),
          (k.bump.v -= 0.08),
          ve.reserve > 0 && (k.autoReload = 0.32));
    (k.cooldown < 0 && (k.cooldown = Math.max(k.cooldown, -0.001)),
      k.t - k.lastShot > 0.24 &&
        (k.burst > 0 && (k.recPhase = ae() * 6.28), (k.burst = 0)),
      (k.bloom = Math.max(0, k.bloom - Me * 1.5)),
      k.t - k.lastShot > 0.11 &&
        k.t - k.lastShot < 0.11 + Me * 1.5 &&
        k.heat > 0.4 &&
        (k.smoke = Math.min(1.6, k.heat * 1.3)),
      k.smoke > 0 &&
        ((k.smoke -= Me),
        (k.smokeTick -= Me),
        k.smokeTick <= 0 &&
          context.fx &&
          context.fx.smoke &&
          ((k.smokeTick = 0.085),
          Re(We),
          context.fx.smoke(We, {
            size: 0.1 + k.smoke * 0.06,
            life: 1.3,
            rise: 0.5,
            count: 1,
            alpha: 0.22,
          }))),
      (k.heat = Math.max(0, k.heat - Me * 0.2)));
    const Os = !!be.ads && !k.reload && k.sprintT < 0.35 && (slot === 0 || slot === 3);
    ((k.adsLin = clamp(k.adsLin + (Os ? Me : -Me) / 0.18, 0, 1)),
      (k.adsE = Yo(k.adsLin)),
      (ve.ads = k.adsE));
    const pn = we.speed || 0,
      Ti = saturate(pn / 6),
      ho =
        lerp(0.0125, 0.0012, k.adsE) +
        Ti * lerp(0.013, 0.004, k.adsE) +
        k.bloom * lerp(0.0065, 0.0022, k.adsE) +
        (we.onGround === !1 ? 0.022 : 0) -
        (we.crouching ? 0.002 * (1 - k.adsE) : 0);
    ((k.spreadS = damp(k.spreadS, ho, 18, Me)),
      (ve.spread = k.spreadS),
      Oe ||
      !!be.ads ||
      !!k.reload ||
      pn > 0.2 ||
      (be.look && Math.abs(be.look.dx) + Math.abs(be.look.dy) > 0.002) ||
      k.sprintT > 0.1
        ? ((k.idleT = 0),
          k.inspect >= 0 && (k.inspect = Math.max(k.inspect, 2.9)))
        : (k.idleT += Me),
      k.inspect < 0 && k.idleT > 24 && (k.inspect = 0));
    let Un = 0,
      zo = 0,
      $i = 0;
    if (k.inspect >= 0) {
      const Je = (k.inspect += Me);
      ((Un = Yo(Je / 0.5) * (1 - Yo((Je - 1.4) / 0.5))),
        (zo = Yo((Je - 1.5) / 0.5) * (1 - Yo((Je - 2.8) / 0.5))),
        ($i = Yo(Je / 0.5) * (1 - Yo((Je - 2.9) / 0.5))),
        Je > 3.5 && ((k.inspect = -1), (k.idleT = 0)));
    }
    ((ve.state = k.reload
      ? "reloading"
      : k.meleeT >= 0
        ? "melee"
        : k.inspect >= 0
          ? "inspect"
          : k.sprintT > 0.5
            ? "sprinting"
            : k.t - k.lastShot < 0.14
              ? "firing"
              : "idle"),
      (k.boltT += Me));
    let ya = 0.072,
      ba = k.boltT < ya ? Math.sin((Math.PI * k.boltT) / ya) : 0;
    (k.boltLocked && k.boltT > ya * 0.5 && (ba = Math.max(ba, 0.86)),
      (h.position.z = mi.boltTravel * Math.max(ba * 0.95, nn)),
      (k.finger = damp(k.finger, (Oe && bt) || ce.flash ? 1 : 0, 30, Me)),
      z(k.finger));
    const Hn = x.material.uniforms;
    if (
      (ce.flash && ((k.flashT = k.flashDur = 0.05), (Hn.uSeed.value = 3.7)),
      (k.flashT -= Me),
      (Hn.uInt.value =
        k.flashT > 0 ? 9.5 * Math.sqrt(Math.max(0, k.flashT / k.flashDur)) : 0),
      (Hn.uHeat.value = saturate((k.heat - 0.45) / 0.8) * 2.2),
      (x.visible = Hn.uInt.value > 0 || Hn.uHeat.value > 0.02),
      ce.freeze)
    )
      return;
    const fo = we.onGround !== !1,
      ln = we.vel ? we.vel.y : 0;
    ((k.bobAmt = damp(k.bobAmt, fo ? saturate(pn / 3.6) : 0, 8, Me)),
      (k.bobPhase += Me * (pn > 0.3 && fo ? 5.2 + pn * 1.55 : 0)));
    const Zo = k.bobPhase,
      yr = k.bobAmt * lerp(1, 0.12, k.adsE) * (1 + k.sprintT * 1.4),
      lu = Math.sin(Zo) * 0.006 * yr,
      de =
        (Math.sin(2 * Zo) * 0.0042 -
          Math.pow(0.5 + 0.5 * Math.cos(2 * Zo + 0.6), 4) * 0.0048) *
        yr,
      te = lerp(1, 0.3, k.adsE),
      he = k.t,
      pe = lerp(1, 0.4, k.adsE);
    if (
      ((k.swY.v += clamp(be.look ? be.look.dx : 0, -0.2, 0.2) * 3.2 * pe),
      (k.swP.v += clamp(be.look ? be.look.dy : 0, -0.2, 0.2) * 2.6 * pe),
      ma(k.swY, 0, Me),
      ma(k.swP, 0, Me),
      (k.swY.x = clamp(k.swY.x, -0.09, 0.09)),
      (k.swP.x = clamp(k.swP.x, -0.07, 0.07)),
      k.wasGround && !fo && ln > 1 && ((k.jY.v -= 0.22), (k.jP.v += 0.7)),
      !k.wasGround && fo)
    ) {
      const Je = clamp(-k.lastVy * 0.06, 0, 0.6);
      ((k.jY.v -= Je), (k.jP.v -= Je * 3.2), (k.kR.v += (ae() - 0.5) * Je * 2));
    }
    ((k.wasGround = fo),
      fo || (k.lastVy = ln),
      ma(k.jY, fo ? 0 : clamp(-ln * 0.0045, -0.02, 0.024), Me),
      ma(k.jP, fo ? 0 : clamp(ln * 0.012, -0.06, 0.06), Me),
      ma(k.kZ, 0, Me),
      ma(k.kP, 0, Me),
      ma(k.kY, 0, Me),
      ma(k.kR, 0, Me),
      ma(k.bump, 0, Me));
    const ge = be.move ? be.move.x : 0,
      ye = be.move ? be.move.y : 0,
      Le = 1 - k.adsE,
      ke = k.adsE,
      Ue = k.sprintT,
      ct = k.reloadW,
      De = k.rackW,
      it =
        lerp(eu.p[0], qv.p[0], ke) +
        tu.p[0] * Ue +
        nu.p[0] * ct +
        lu +
        Math.sin(he * 0.85 + 1) * 0.0012 * te -
        k.swY.x * 0.06 -
        ge * 0.004 * Le -
        0.035 * $i,
      gt =
        lerp(eu.p[1], qv.p[1], ke) +
        tu.p[1] * Ue +
        nu.p[1] * ct +
        de +
        Math.sin(he * 1.7) * 0.0016 * te +
        k.swP.x * 0.05 +
        k.jY.x +
        k.bump.x * 0.6 +
        0.045 * $i,
      Ot =
        lerp(eu.p[2], qv.p[2], ke) +
        tu.p[2] * Ue +
        nu.p[2] * ct +
        k.kZ.x * 0.55 +
        ye * 0.004 * Le * (1 - Ue),
      xn =
        eu.r[0] * Le +
        tu.r[0] * Ue +
        nu.r[0] * ct -
        0.16 * De +
        Math.sin(he * 1.7 + 0.8) * 0.0035 * te +
        Math.sin(2 * Zo + 0.5) * 0.008 * yr +
        k.swP.x +
        k.jP.x +
        k.kP.x +
        k.bump.x * 1.5 +
        0.3 * $i,
      $t =
        eu.r[1] * Le +
        tu.r[1] * Ue +
        nu.r[1] * ct +
        Math.sin(he * 0.6) * 0.002 * te +
        Math.sin(Zo) * 0.01 * yr +
        k.swY.x +
        k.kY.x +
        0.18 * $i +
        0.25 * zo,
      Ht =
        eu.r[2] * Le +
        tu.r[2] * Ue +
        nu.r[2] * ct +
        0.62 * De +
        Math.sin(Zo) * 0.014 * yr +
        k.swY.x * 0.7 -
        ge * 0.035 * Le +
        k.kR.x -
        0.75 * Un +
        0.55 * zo +
        Math.sin(he * 0.5) * 0.004 * te;
    (e.position.set(it, gt, Ot), e.rotation.set(xn, $t, Ht, "YXZ"));
    if (k.meleeT >= 0) {
      const Tt = Yo(k.meleeT / MELEE.dur),
        Ai = Math.sin(Tt * Math.PI),
        Ri = Math.sin(Tt * Math.PI * 2);
      ((e.position.x += -0.1 * Ai + 0.05 * Ri),
        (e.position.y += 0.03 * Ai),
        (e.position.z += -0.26 * Ai),
        (e.rotation.x += -0.5 * Ai),
        (e.rotation.y += 0.3 * Ai),
        (e.rotation.z += 0.55 * Ai));
    }
    // 非主武器槽（近战 / 投掷 / 特殊武器）共享同一套步态晃动、鼠标滞后、起跳落地惯性与举枪过渡，
    // 彻底消除副武器“钉死在屏幕角落像静态贴图”的廉价感。
    const swEase = Yo(swapT / GEAR.switchTime);
    if (slot === 3) {
      const adsX = -0.192 * ke,
        adsY = 0.026 * ke,
        adsZ = 0.06 * ke;
      specialRoot.position.set(
        adsX + lu * 1.15 - k.swY.x * 0.065 - ge * 0.005 * Le,
        adsY - 0.24 * swEase - 0.065 * Ue + de * 1.15 + Math.sin(he * 1.6) * 0.0018 * te + k.swP.x * 0.055 + k.jY.x,
        adsZ + 0.05 * swEase + k.kZ.x * 0.72,
      );
      specialRoot.rotation.set(
        -0.42 * swEase - 0.24 * Ue + k.swP.x * 0.9 + k.jP.x + k.kP.x * 1.1,
        0.16 * ke + 0.28 * Ue + k.swY.x * 0.95 + k.kY.x,
        -0.02 * ke - 0.18 * Ue + k.swY.x * 0.65 - ge * 0.035 * Le + k.kR.x,
        "YXZ",
      );
      // 榴弹炮 6 发转轮脆响旋转 + 激光炮双陀螺环加速旋转与晶核脉动
      const glU = specialModels.grenade.userData;
      if (glU && glU.drum) {
        glU.drumAngle += (glU.drumTarget - glU.drumAngle) * (1 - Math.exp(-18 * Me));
        glU.drum.rotation.z = glU.drumAngle;
      }
      const lsU = specialModels.laser.userData;
      if (lsU && lsU.ringA && lsU.ringB) {
        lsU.spinBoost = Math.max(0, (lsU.spinBoost || 0) * Math.exp(-4.2 * Me));
        const sp = 1.6 + lsU.spinBoost;
        lsU.ringA.rotation.x += Me * sp;
        lsU.ringA.rotation.y += Me * sp * 0.7;
        lsU.ringB.rotation.z -= Me * sp * 1.25;
        lsU.ringB.rotation.x += Me * sp * 0.55;
        if (lsU.core) {
          const pulse = 1 + 0.1 * Math.sin(he * 5.2) + Math.min(0.32, lsU.spinBoost * 0.025);
          lsU.core.scale.setScalar(pulse);
        }
      }
    } else if (slot === 1 && !gearBusy) {
      meleeRoot.position.set(
        lu * 1.25 - k.swY.x * 0.07,
        -0.2 * swEase - 0.035 * Ue + de * 1.2 + Math.sin(he * 1.8) * 0.002 + k.swP.x * 0.055 + k.jY.x,
        0.04 * swEase,
      );
      meleeRoot.rotation.set(
        -0.38 * swEase - 0.14 * Ue + k.swP.x * 0.85 + k.jP.x,
        k.swY.x * 0.85,
        k.swY.x * 0.55 - ge * 0.04,
        "YXZ",
      );
    } else if (slot === 2 && throwT < 0) {
      throwRoot.position.set(
        lu * 1.15 - k.swY.x * 0.06,
        -0.16 * swEase + 0.02 * (1 - swEase) - 0.04 * Ue + de * 1.1 + Math.sin(he * 1.7) * 0.002 + k.swP.x * 0.05 + k.jY.x,
        0.04 * (1 - swEase),
      );
      throwRoot.rotation.set(
        0.25 * swEase - 0.35 * (1 - swEase) - 0.16 * Ue + k.swP.x * 0.8 + k.jP.x,
        k.swY.x * 0.8,
        k.swY.x * 0.45 - ge * 0.035,
        "YXZ",
      );
    }
  }
  return (_e(), ve);
}

async function showcaseWeapon(context) {
  const e = await createWeapon(context);
  context.weapon = e;
  let t = e.root,
    n = new gi(0, 1.68, 4),
    s = {
      south: [0.28, -0.01, 1],
      east: [1, 0, 0.25],
      north: [-0.2, -0.01, -1],
      west: [-1, 0, 0.1],
      nw: [-0.75, -0.01, -0.65],
    },
    o = {
      side: [Math.PI, [1.12, 1.3, 0.11], [0, 1.235, 0.11], 30],
      right: [0, [1.12, 1.3, -0.11], [0, 1.235, -0.11], 30],
      top: [Math.PI * 0.86, [0.62, 1.8, -0.42], [0, 1.24, 0.12], 32],
      hands: [Math.PI, [0.4, 1.4, 0.02], [0.02, 1.215, 0.25], 30],
      rhand: [0, [0.36, 1.22, 0.27], [0.03, 1.16, 0.09], 30],
      muzzle: [Math.PI, [0.26, 1.37, 0.98], [0, 1.262, 0.44], 30],
      optic: [Math.PI, [0.2, 1.4, -0.26], [0, 1.31, 0.02], 30],
      lower: [Math.PI, [0.34, 1.26, 0.04], [0, 1.2, 0.03], 30],
    },
    r = window.__setShot,
    a = null;
  function l(u, h = {}) {
    a = u;
    const f = o[u],
      p = context.input,
      d = context.player;
    ((p.ads = !1),
      (p.fire = !1),
      (d.sprinting = !1),
      (d.speed = 0),
      (e.debug.reloadT = null),
      (e.debug.flash = !1),
      (e.debug.empty = !1),
      (e.debug.freeze = !!f),
      e.reset());
    let v, g, x;
    if (f)
      (context.scene.add(t),
        t.position.set(0, 1.25, 0),
        t.rotation.set(0, f[0], 0, "YXZ"),
        t.traverse((y) => y.layers.set(vf)),
        (v = f[1]),
        (g = f[2]),
        (x = f[3]),
        h.wt != null &&
          ((e.debug.reloadT = +h.wt), (e.debug.empty = !!h.wempty)));
    else {
      (context.camera.add(t), t.traverse((b) => b.layers.set(zc)));
      const y = s[h.wlook] || s.south;
      ((v = [n.x, n.y, n.z]),
        (g = [n.x + y[0] * 50, n.y + y[1] * 50, n.z + y[2] * 50]),
        (x = 74),
        u === "ads" && ((p.ads = !0), (x = 52)),
        u === "sprint" && ((d.sprinting = !0), (d.speed = 6)),
        u === "fire" &&
          ((e.debug.flash = !0), h.wads && ((p.ads = !0), (x = 52))),
        (u === "reload" || u === "empty") &&
          ((e.debug.reloadT = h.wt != null ? +h.wt : 0.62),
          (e.debug.empty = u === "empty")),
        u === "empty" && (e.ammo = 0));
    }
    return (
      e.snap(),
      e.update(0.016),
      e.snap(),
      r &&
        r({
          cam: h.cam || [...v, ...g].join(","),
          fov: h.fov || x,
          exposure: h.exposure,
        }),
      {
        cam: v,
        target: g,
      }
    );
  }
  window.__setShot = (u) => {
    u && u.wpose ? l(u.wpose, u) : r && r(u);
  };
  const c = l(context.params.wpose || "hip", context.params);
  return {
    cam: c.cam,
    target: c.target,
    update(u) {
      (e.update(u), a === "fire" && (e.debug.flash = !0));
    },
  };
}

export { createWeapon, weaponShowcaseModule, showcaseWeapon };
