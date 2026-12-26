import { Group, Vector3, defineModuleExports } from "../../vendor/three-r180.js";
import { batchStaticMeshes } from "../../core/geometry.js";
import { no, ob, rb } from "./buildings.js";
import { mt, ts } from "./placement.js";
import { TOWN_PLAN, craftTown, TOWN_STEPS } from "./town.js";

// =============================================================================
// 閺堝牊娴?璺?闂嗐劌璐?閳?level assembly
//
// Everything here is content assembly: the town geometry comes from town.js,
// the gameplay volumes (objectives, spawns, cover, cinematic path) are declared
// below and sampled against the physics navmesh so nothing spawns in a wall.
// =============================================================================

const levelShowcaseModule = {};

defineModuleExports(levelShowcaseModule, {
  create: () => createLevel,
  showcase: () => showcaseLevel,
});

const ZONES = [
  { name: "gate", min: [-40, -30], max: [-24, 30] },
  { name: "yard", min: [-24, -10], max: [16, 30] },
  { name: "shed", min: [-24, -30], max: [16, -10] },
  { name: "quay", min: [16, -30], max: [40, 30] },
];

// candidate enemy positions: street, market hall, quay and bridge approaches.
// They are filtered against the navmesh at build time, so a hand-authored list
// only has to be roughly right.
const ENEMY_SPOTS = [
  // street, west
  [-30, 3, "gate"], [-28.4, 10.4, "gate"], [-25.0, 4.6, "gate"], [-23.2, 12.6, "gate"],
  // street, middle
  [-20.0, 2.0, "yard"], [-18.2, 9.0, "yard"], [-16.0, 5.0, "yard"], [-12.4, 11.0, "yard"],
  [-10.0, 3.0, "yard"], [-7.0, 9.4, "yard"], [-4.6, 1.6, "yard"], [-2.0, 11.4, "yard"],
  [0.6, 4.0, "yard"], [3.4, 9.6, "yard"], [6.2, 2.0, "yard"], [9.0, 10.8, "yard"],
  [11.4, 4.6, "yard"], [13.2, 12.4, "yard"], [-29.0, 13.6, "yard"], [-1.0, 1.2, "yard"],
  // market hall
  [1.2, -14.0, "shed"], [3.4, -17.4, "shed"], [6.0, -13.2, "shed"], [8.4, -16.6, "shed"],
  [10.6, -19.0, "shed"], [2.0, -21.0, "shed"], [5.2, -24.0, "shed"], [9.2, -26.4, "shed"],
  [3.0, -27.4, "shed"], [7.0, -20.4, "shed"], [-0.4, -23.4, "shed"], [11.4, -23.0, "shed"],
  [-3.0, -16.0, "shed"], [-4.6, -24.6, "shed"],
  // bridge + far bank
  [14.4, 4.0, "quay"], [18.0, 4.0, "quay"], [22.0, 4.0, "quay"], [26.0, 4.0, "quay"],
  [30.0, 4.0, "quay"], [32.6, 9.0, "quay"], [34.6, -2.0, "quay"], [33.8, 16.0, "quay"],
  [36.0, -10.0, "quay"], [36.0, 22.0, "quay"], [31.4, -14.0, "quay"], [31.0, 24.0, "quay"],
];

const AIR_SPOTS = [
  [-16.0, 11.5, 6.0], [-6.0, 12.5, 8.0], [4.0, 10.5, 5.0], [12.0, 12.0, 9.0],
  [2.0, 11.5, -18.0], [8.0, 10.5, -23.0], [-2.0, 12.5, -26.0],
  [20.0, 9.0, 4.0], [28.0, 11.0, 8.0], [34.0, 9.5, -6.0], [33.0, 11.5, 18.0],
];

// the cinematic fly-through: up the street, into the market, out over the canal
const CINEMATIC_PATH = [
  { pos: [-39.5, 2.1, 7.4], look: [-20, 3.0, 6.4] },
  { pos: [-33.0, 1.7, 6.2], look: [-12, 2.6, 7.0] },
  { pos: [-24.0, 2.4, 5.6], look: [-4, 2.4, 7.4] },
  { pos: [-14.0, 2.0, 7.2], look: [2, 2.2, 6.8] },
  { pos: [-6.0, 2.6, 5.2], look: [4, 3.0, -2.0] },
  { pos: [-2.0, 3.4, 0.4], look: [4, 3.2, -14.0] },
  { pos: [2.0, 3.0, -8.0], look: [6, 3.4, -22.0] },
  { pos: [5.0, 3.6, -16.0], look: [8, 4.6, -27.0] },
  { pos: [9.0, 4.2, -26.0], look: [20, 4.0, -12.0] },
  { pos: [16.0, 3.6, -4.0], look: [28, 5.0, 6.0] },
  { pos: [22.0, 5.2, 4.0], look: [34, 3.0, 2.0] },
  { pos: [31.0, 3.4, 3.0], look: [36, 9.0, -12.0] },
];

// hand-placed cover along the lane and inside the hall; nudged to the navmesh
const COVER_SPOTS = [
  [-31.2, 10.2], [-27.0, 3.2], [-22.4, 11.4], [-17.0, 3.0], [-12.0, 11.6],
  [-7.4, 1.4], [-3.0, 10.0], [1.6, 3.4], [6.0, 11.2], [10.4, 2.6], [13.4, 10.0],
  [-29.0, 4.0], [-20.0, 7.4], [-9.0, 6.0], [4.0, 6.2], [12.0, 6.6],
  [0.6, -12.6], [6.4, -13.4], [10.4, -17.0], [2.6, -18.6], [8.0, -21.6],
  [4.4, -26.0], [10.0, -27.4], [-1.6, -22.0], [11.0, -12.0],
  // these five used to sit at z=4.0, x 14.6..32.2 — the deck line of the old
  // bridge. With the arch bridge rebuilt across the canal they stood on the new
  // deck (a mooring bollard and a water jar on a bridge deck, seen from the
  // water as posts poking through the parapet). Moved back onto the lane.
  [-8.0, -4.2], [2.4, 4.6], [8.6, 8.4], [-4.6, 4.8], [-14.6, 8.6],
  [33.0, 8.0], [35.0, -4.0], [34.0, 14.0], [31.0, -10.0], [35.6, 20.0],
];

async function createLevel(context) {
  const root = new Group();
  ((root.name = "level"), context.scene.add(root));
  let stage = "loading",
    stageStart = performance.now();
  async function reportStage(message, progress) {
    const elapsed = performance.now() - stageStart;
    (elapsed > 150 &&
      console.log(`[level] ${stage} ${elapsed.toFixed(0)}ms`),
      (stage = message),
      (stageStart = performance.now()),
      context.bootProgress && (await context.bootProgress(message, progress)));
  }

  const t = ob(context);
  // 建城分步做：每建完一个片区就 await 一次（setBootProgress 内部会等一帧），
  // 这样启动屏在整段建城期间仍能逐帧重绘、进度条从 14% 一路爬到 20%。
  // 之前是 craftTown(t) 一次同步跑完（本机实测 7 秒），主线程整个冻住，
  // 加载界面看起来就像卡死在「调配涂料、锈迹与雨水 12%」。
  const townGroup = new Group();
  townGroup.name = "water-town";
  t.staticRoot.add(townGroup);
  const townBefore = t.staticRoot.children.length;
  let townStep = 0;
  for (const [label, build] of TOWN_STEPS) {
    const tt = performance.now();
    const base = 0.14 + (0.055 * townStep) / TOWN_STEPS.length;
    const slice = 0.055 / TOWN_STEPS.length;
    const r = build(t);
    if (r && typeof r.next === "function") {
      // 生成器型片区（街巷 14 间铺子、街面道具）：每 yield 一次就是一小段活，
      // 段与段之间把一帧让给启动屏，动画/时钟/进度条就不会冻住。
      let k = 0;
      let it = r.next();
      while (!it.done) {
        k++;
        if (context.bootProgress) {
          await context.bootProgress(
            `营造 · ${label} ${k}`,
            base + slice * (k / (k + 2)),
          );
        }
        it = r.next();
      }
    }
    townStep++;
    const dt = performance.now() - tt;
    if (dt > 120) console.log(`[town] ${label} ${dt.toFixed(0)}ms`);
    if (context.bootProgress) {
      await context.bootProgress(
        `营造 · ${label}`,
        0.14 + (0.055 * townStep) / TOWN_STEPS.length,
      );
    }
  }
  const town = {
    town: townGroup,
    added: t.staticRoot.children.length - townBefore,
  };
  await reportStage("build town", 0.2);

  // --- objectives -----------------------------------------------------------
  const relayA = t.place("relay_node", TOWN_PLAN.relays[0].x, TOWN_PLAN.relays[0].z, 0.35, { seed: 1 }, TOWN_PLAN.relays[0].y || 0);
  const relayB = t.place("relay_node", TOWN_PLAN.relays[1].x, TOWN_PLAN.relays[1].z, ts * 0.9, { seed: 2 }, TOWN_PLAN.relays[1].y || 0.14);
  const relayC = t.place("relay_node", TOWN_PLAN.relays[2].x, TOWN_PLAN.relays[2].z, -0.2, { seed: 3 }, TOWN_PLAN.relays[2].y || 0.34);

  // --- ground dressing ------------------------------------------------------
  const nav = context.physics.nav;
  const walkable = (x, z) => !nav || !nav.isWalkable || nav.isWalkable(x, z);
  const nudge = (p) => {
    if (walkable(p.x, p.z)) return p;
    for (const r of [0.6, 1.2, 1.8, 2.6])
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2,
          x = p.x + Math.cos(a) * r,
          z = p.z + Math.sin(a) * r;
        if (walkable(x, z)) {
          p.x = x;
          p.z = z;
          return p;
        }
      }
    return p;
  };

  // cover props: crates, barrels, sandbags and barriers along the lane
  const coverPoints = [];
  for (let i = 0; i < COVER_SPOTS.length; i++) {
    const [x, z] = COVER_SPOTS[i],
      p = nudge(mt(x, 0, z));
    coverPoints.push(p);
    streetCover(t, p.x, p.z, i);
  }

  // --- enemies --------------------------------------------------------------
  const enemySpawns = [];
  for (let i = 0; i < ENEMY_SPOTS.length; i++) {
    const [x, z, zone] = ENEMY_SPOTS[i];
    if (!walkable(x, z)) continue;
    enemySpawns.push({ pos: mt(x, 0, z), zone, type: "ground" });
  }
  for (const [x, y, z] of AIR_SPOTS) enemySpawns.push({ pos: mt(x, y, z), zone: "quay", type: "air" });

  // --- static batch ---------------------------------------------------------
  t.staticRoot.updateMatrixWorld(true);
  // props flagged noMerge (animated, lit, etc.) go to the dynamic root instead
  const moveToDyn = [];
  t.staticRoot.traverse((o) => {
    for (let p = o; p && p !== t.staticRoot; p = p.parent)
      if (p.userData && p.userData.noMerge) {
        moveToDyn.push(o);
        break;
      }
  });
  for (const o of moveToDyn) t.dynRoot.attach(o);
  // 动态树里的"整扇"构件（门扇、窗扇、灯笼）内部零件是静止的，
  // 只有外层 Group 会转；把它们按材质烘成一个网格，能省掉大量 draw call。
  bakeDynamicGroups(t);
  await reportStage("", 0.3);
  const cnt = (o) => {
    let n = 0;
    o.traverse((c) => {
      if (c.isMesh) n++;
    });
    return n;
  };
  const beforeN = cnt(t.staticRoot),
    beforeD = cnt(t.dynRoot);
  const merged = batchStaticMeshes(t.staticRoot);
  console.log(
    "[merge] before " + beforeN + " -> after " + cnt(merged) + " | dyn " + beforeD,
  );
  ((merged.name = "level-merged"), root.add(merged), root.add(t.dynRoot));
  // 静态树每帧仍在走 updateMatrixWorld（真机 CPU profile 里它是最大单项，29 ms/s）。
  // 合成之后静态网格的矩阵永远不会再变：关掉自动更新，只算一次世界矩阵。
  merged.traverse((o) => {
    o.matrixAutoUpdate = false;
    o.updateMatrix();
  });
  merged.updateMatrixWorld(true);
  merged.matrixWorldAutoUpdate = false;
  // 石沿（stone_kerb）是贴地的小件，几乎投不出可辨的影子，却占 ~3.9 万三角每帧进阴影 pass；关掉投影。
  merged.traverse((o) => {
    if (o.isMesh && o.material && o.material.name === "stone_kerb") o.castShadow = false;
  });
  for (const node of [relayA, relayB, relayC]) {
    for (let i = node.children.length - 1; i >= 0; i--) node.remove(node.children[i]);
    t.dynRoot.add(node);
  }
  await reportStage("?", 0.4);

  let tris = 0;
  merged.traverse((o) => {
    if (o.isMesh) {
      const g = o.geometry;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
  });

  const playerStart = { pos: mt(TOWN_PLAN.playerStart.x, 0, TOWN_PLAN.playerStart.z), yaw: -ts };

  const objectives = [
    { id: "relay_a", label: "Uplink Relay A \u00b7 Lantern Street", zone: "yard", pos: mt(TOWN_PLAN.relays[0].x, TOWN_PLAN.relays[0].y || 0, TOWN_PLAN.relays[0].z), object: relayA },
    { id: "relay_b", label: "Uplink Relay B \u00b7 Market Hall", zone: "shed", pos: mt(TOWN_PLAN.relays[1].x, TOWN_PLAN.relays[1].y || 0.14, TOWN_PLAN.relays[1].z), object: relayB },
    { id: "relay_c", label: "Uplink Relay C \u00b7 Ferry Landing", zone: "quay", pos: mt(TOWN_PLAN.relays[2].x, TOWN_PLAN.relays[2].y || 0.34, TOWN_PLAN.relays[2].z), object: relayC },
  ];

  const interiorBoxes = [
    { min: mt(-12.0, 0, -30.0), max: mt(12.4, 7.6, -11.4) },
    { min: mt(15.4, -3.6, -30.0), max: mt(30.4, 0.4, 30.0) },
  ];

  return {
    root,
    playerStart,
    objectives,
    extraction: { pos: mt(TOWN_PLAN.extraction.x, 0, TOWN_PLAN.extraction.z), radius: 2.6 },
    enemySpawns,
    zones: ZONES,
    interiorBoxes,
    cinematicPath: CINEMATIC_PATH,
    coverPoints,
    skylights: [],
    shedLights: [],
    vantage: { stairsFoot: mt(-9.0, 0, -8.0), roof: mt(-1.0, 5.4, -12.4) },
    town,
    stats: {
      labelsAtlased: 0,
      containers: 0,
      props: t.placed.length,
      tris: Math.round(tris),
      meshes: merged.children.length + countMeshes(t.dynRoot),
    },
    placed: t.placed,
    groundSurfaceAt() {
      return "concrete";
    },
    update(dt) {
      for (let i = 0; i < t.updaters.length; i++)
        try {
          t.updaters[i](dt);
        } catch (e) {
          console.error("[level] prop update threw", e);
        }
    },
  };
}

// street furniture that doubles as cover: grain sacks, crates, water jars,
// stacked roof tiles and a stone bollard. Hand-built rather than registry props
// so the town's own material palette applies.
// 把 dynRoot 下每个 Group 的直接网格子节点按材质烘成单个网格。
// 只处理"整扇构件内部静止"的情况（门扇/窗扇/灯笼），外层 Group 仍可整体旋转。
function bakeDynamicGroups(t) {
  const T = t.THREE;
  const bake = (list) => {
    const geos = list.map((m) => {
      m.updateMatrix();
      const g = m.geometry.clone();
      g.applyMatrix4(m.matrix);
      return g;
    });
    const parts = geos.map((g) => ({
      p: g.getAttribute("position"),
      n: g.getAttribute("normal"),
      u: g.getAttribute("uv"),
      i: g.getIndex(),
    }));
    if (parts.some((q) => !q.p || !q.n || !q.i)) return null;
    const vc = parts.reduce((a, b) => a + b.p.count, 0),
      ic = parts.reduce((a, b) => a + b.i.count, 0);
    const pos = new Float32Array(vc * 3),
      nor = new Float32Array(vc * 3),
      uvs = new Float32Array(vc * 2),
      idx = new Uint32Array(ic);
    let vo = 0,
      io = 0;
    for (const q of parts) {
      pos.set(q.p.array, vo * 3);
      nor.set(q.n.array, vo * 3);
      if (q.u) uvs.set(q.u.array, vo * 2);
      for (let n = 0; n < q.i.count; n++) idx[io + n] = q.i.array[n] + vo;
      vo += q.p.count;
      io += q.i.count;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new T.BufferAttribute(nor, 3));
    geo.setAttribute("uv", new T.BufferAttribute(uvs, 2));
    geo.setIndex(new T.BufferAttribute(idx, 1));
    return geo;
  };
  t.dynRoot.traverse((grp) => {
    if (!grp.isGroup || grp.children.length < 2) return;
    const kids = grp.children.filter((c) => c.isMesh && !c.userData.keep);
    if (kids.length < 2) return;
    const byMat = new Map();
    for (const k of kids) {
      const key = k.material.uuid;
      if (!byMat.has(key)) byMat.set(key, []);
      byMat.get(key).push(k);
    }
    for (const [, list] of byMat) {
      if (list.length < 2) continue;
      const geo = bake(list);
      if (!geo) continue;
      const mesh = new T.Mesh(geo, list[0].material);
      mesh.castShadow = list[0].castShadow;
      mesh.receiveShadow = list[0].receiveShadow;
      grp.add(mesh);
      for (const k of list) grp.remove(k);
    }
  });
}

function colBox(t, x, y, z, w, h, d, surface = "concrete", opts = {}) {
  return t.col(x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, surface, opts);
}

// A clump of leaves rather than a cone: three squat layers with the shoulders
// cut by flat cards, so the silhouette breaks up against a wall.
function leafClump(t, x, y, z, r, seed) {
  const rnd = mulberry(seed || 1);
  for (let k = 0; k < 3; k++) {
    const rr = r * (1 - k * 0.22),
      yy = y + 0.06 + k * 0.26 * r * 1.6;
    t.cyl(k === 0 ? "shrub_leaf_dark" : "shrub_leaf", rr, 0.3 * r, x, yy, z, { seg: 7, rTop: rr * 0.74 });
  }
  for (let k = 0; k < 10; k++) {
    const a = rnd() * Math.PI * 2,
      d = r * (0.3 + rnd() * 0.55),
      len = r * (0.42 + rnd() * 0.3);
    t.box("shrub_leaf", len, 0.02, 0.1, x + Math.cos(a) * d, y + 0.16 + rnd() * 0.3, z + Math.sin(a) * d, {
      r: [0.18 + rnd() * 0.22, -a, 0],
      cast: false,
    });
  }
}

function mulberry(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// street furniture that doubles as cover. The old set (crates, grain sacks,
// stacked tiles, a mooring bollard) read as a harbour yard; this one is the
// stone kit of a canal town: 石灯笼, 井栏, 花池, a stele and a stone table.
function streetCover(t, x, z, i) {
  const kind = i % 5;
  if (kind === 0) {
    // 石灯笼: base, plinth, shaft, light box, swept cap and a finial. Boxes only
    // on purpose: a rotated cylinder cap under this light read as a black flag.
    t.box("stone_kerb", 0.52, 0.12, 0.52, x, 0.06, z, { bevel: 0.02 });
    t.box("stone_kerb", 0.4, 0.1, 0.4, x, 0.17, z, { bevel: 0.02 });
    t.box("stone_kerb", 0.17, 0.66, 0.17, x, 0.55, z, { bevel: 0.015 });
    t.box("stone_kerb", 0.32, 0.07, 0.32, x, 0.91, z, { bevel: 0.015 });
    for (let k = 0; k < 4; k++) {
      const sx = k < 2 ? -1 : 1,
        sz = k % 2 ? -1 : 1;
      t.box("stone_kerb", 0.07, 0.32, 0.07, x + sx * 0.145, 1.1, z + sz * 0.145, { cast: false, bevel: 0.01 });
    }
    t.box("window_paper", 0.26, 0.26, 0.26, x, 1.1, z, { cast: false });
    t.box("stone_kerb", 0.44, 0.06, 0.44, x, 1.28, z, { bevel: 0.02 });
    t.box("stone_kerb", 0.34, 0.08, 0.34, x, 1.34, z, { bevel: 0.02 });
    t.box("roof_ridge", 0.2, 0.09, 0.2, x, 1.42, z, { bevel: 0.02 });
    t.box("brass", 0.08, 0.14, 0.08, x, 1.53, z, { bevel: 0.01 });
    colBox(t, x, 0.85, z, 0.54, 1.7, 0.54, "concrete", { y0: 0 });
  } else if (kind === 1) {
    // 井栏: an octagonal stone well head with a rope post
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      t.box("stone_kerb", 0.46, 0.4, 0.14, x + Math.cos(a) * 0.52, 0.2, z + Math.sin(a) * 0.52, {
        r: [0, -a, 0],
        bevel: 0.01,
      });
    }
    t.cyl("wood_dark", 0.5, 0.02, x, 0.03, z, { seg: 12 });
    t.box("timber", 0.12, 0.62, 0.12, x + 0.72, 0.31, z + 0.1, { bevel: 0.01 });
    t.box("timber", 0.5, 0.09, 0.09, x + 0.5, 0.6, z + 0.1);
    colBox(t, x, 0.25, z, 1.2, 0.5, 1.2, "concrete", { y0: 0 });
  } else if (kind === 2) {
    // 花池: a low stone kerb with soil and a clump of leaves
    t.box("stone_kerb", 1.5, 0.34, 1.06, x, 0.17, z, { bevel: 0.02 });
    t.box("soil_bed", 1.34, 0.06, 0.9, x, 0.35, z, { cast: false });
    leafClump(t, x, 0.36, z, 0.5, i * 1.31);
    colBox(t, x, 0.3, z, 1.5, 0.6, 1.06, "concrete", { y0: 0 });
  } else if (kind === 3) {
    // 石碑: plinth, stele body and a cap, the way a lane end is marked
    t.box("stone_kerb", 0.94, 0.22, 0.62, x, 0.11, z, { bevel: 0.02 });
    t.box("stone_wall", 0.56, 1.34, 0.2, x, 0.89, z, { bevel: 0.02 });
    t.box("stone_kerb", 0.7, 0.12, 0.28, x, 1.62, z, { bevel: 0.02 });
    colBox(t, x, 0.85, z, 0.72, 1.7, 0.5, "concrete", { y0: 0 });
  } else {
    // 石案 and two drum stools
    for (const sx of [-1, 1]) t.box("stone_kerb", 0.18, 0.6, 0.5, x + sx * 0.42, 0.3, z, { bevel: 0.01 });
    t.box("stone_paving", 1.24, 0.12, 0.66, x, 0.66, z, { bevel: 0.02 });
    for (const sx of [-1, 1]) {
      t.cyl("stone_kerb", 0.21, 0.4, x + sx * 0.95, 0.2, z + 0.1, { seg: 10, rTop: 0.22 });
      t.cyl("stone_kerb", 0.23, 0.05, x + sx * 0.95, 0.42, z + 0.1, { seg: 10 });
    }
    colBox(t, x, 0.36, z, 1.3, 0.72, 0.7, "concrete", { y0: 0 });
  }
}

function countMeshes(o) {
  let n = 0;
  return (
    o.traverse((c) => {
      c.isMesh && n++;
    }),
    n
  );
}

async function showcaseLevel(context) {
  const level = await createLevel(context);
  return {
    cam: [-39.0, 1.8, 7.0],
    target: [0, 2.6, 6.4],
    update: (dt) => level.update(dt),
  };
}

export { createLevel, levelShowcaseModule, showcaseLevel };
