import { Group, Vector3, defineModuleExports } from "../../vendor/three-r180.js";
import { batchStaticMeshes } from "../../core/geometry.js";
import { no, ob, rb } from "./buildings.js";
import { mt, ts } from "./placement.js";
import { TOWN_PLAN, craftTown } from "./town.js";

// =============================================================================
// 閺堝牊娴?璺?闂嗐劌璐?閳?level assembly
//
// Everything here is content assembly: the town geometry comes from town.js,
// the gameplay volumes (objectives, spawns, cover, cinematic path) are declared
// below and sampled against the physics navmesh so nothing spawns in a wall.
// =============================================================================

var levelShowcaseModule = {};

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
  [14.6, 4.0], [19.4, 4.0], [24.0, 4.0], [28.6, 4.0], [32.2, 4.0],
  [33.0, 8.0], [35.0, -4.0], [34.0, 14.0], [31.0, -10.0], [35.6, 20.0],
];

async function createLevel(context) {
  let root = new Group();
  ((root.name = "level"), context.scene.add(root));
  let stage = "loading",
    stageStart = performance.now();
  async function reportStage(message, progress) {
    let elapsed = performance.now() - stageStart;
    (elapsed > 150 &&
      console.log(`[level] ${stage} ${elapsed.toFixed(0)}ms`),
      (stage = message),
      (stageStart = performance.now()),
      context.bootProgress && (await context.bootProgress(message, progress)));
  }

  let t = ob(context);
  let town = craftTown(t);
  await reportStage("build town", 0.2);

  // --- objectives -----------------------------------------------------------
  let relayA = t.place("relay_node", TOWN_PLAN.relays[0].x, TOWN_PLAN.relays[0].z, 0.35, { seed: 1 }, 0);
  let relayB = t.place("relay_node", TOWN_PLAN.relays[1].x, TOWN_PLAN.relays[1].z, ts * 0.9, { seed: 2 }, no.FLOOR);
  let relayC = t.place("relay_node", TOWN_PLAN.relays[2].x, TOWN_PLAN.relays[2].z, -0.2, { seed: 3 }, 0);

  // --- ground dressing ------------------------------------------------------
  let nav = context.physics.nav;
  let walkable = (x, z) => !nav || !nav.isWalkable || nav.isWalkable(x, z);
  let nudge = (p) => {
    if (walkable(p.x, p.z)) return p;
    for (let r of [0.6, 1.2, 1.8, 2.6])
      for (let k = 0; k < 10; k++) {
        let a = (k / 10) * Math.PI * 2,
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
  let coverPoints = [];
  for (let i = 0; i < COVER_SPOTS.length; i++) {
    let [x, z] = COVER_SPOTS[i],
      p = nudge(mt(x, 0, z));
    coverPoints.push(p);
    streetCover(t, p.x, p.z, i);
  }

  // --- enemies --------------------------------------------------------------
  let enemySpawns = [];
  for (let i = 0; i < ENEMY_SPOTS.length; i++) {
    let [x, z, zone] = ENEMY_SPOTS[i];
    if (!walkable(x, z)) continue;
    enemySpawns.push({ pos: mt(x, 0, z), zone, type: "ground" });
  }
  for (let [x, y, z] of AIR_SPOTS) enemySpawns.push({ pos: mt(x, y, z), zone: "quay", type: "air" });

  // --- static batch ---------------------------------------------------------
  t.staticRoot.updateMatrixWorld(true);
  // props flagged noMerge (animated, lit, etc.) go to the dynamic root instead
  let moveToDyn = [];
  t.staticRoot.traverse((o) => {
    for (let p = o; p && p !== t.staticRoot; p = p.parent)
      if (p.userData && p.userData.noMerge) {
        moveToDyn.push(o);
        break;
      }
  });
  for (let o of moveToDyn) t.dynRoot.attach(o);
  await reportStage("", 0.3);
  let merged = batchStaticMeshes(t.staticRoot);
  ((merged.name = "level-merged"), root.add(merged), root.add(t.dynRoot));
  for (let node of [relayA, relayB, relayC]) {
    for (let i = node.children.length - 1; i >= 0; i--) node.remove(node.children[i]);
    t.dynRoot.add(node);
  }
  await reportStage("?", 0.4);

  let tris = 0;
  merged.traverse((o) => {
    if (o.isMesh) {
      let g = o.geometry;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
  });

  let playerStart = { pos: mt(TOWN_PLAN.playerStart.x, 0, TOWN_PLAN.playerStart.z), yaw: -ts };

  let objectives = [
    { id: "relay_a", label: "Uplink Relay A \u00b7 Lantern Street", zone: "yard", pos: mt(TOWN_PLAN.relays[0].x, 0, TOWN_PLAN.relays[0].z), object: relayA },
    { id: "relay_b", label: "Uplink Relay B \u00b7 Market Hall", zone: "shed", pos: mt(TOWN_PLAN.relays[1].x, no.FLOOR, TOWN_PLAN.relays[1].z), object: relayB },
    { id: "relay_c", label: "Uplink Relay C \u00b7 Ferry Landing", zone: "quay", pos: mt(TOWN_PLAN.relays[2].x, 0, TOWN_PLAN.relays[2].z), object: relayC },
  ];

  let interiorBoxes = [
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
function colBox(t, x, y, z, w, h, d, surface = "concrete", opts = {}) {
  return t.col(x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, surface, opts);
}

function streetCover(t, x, z, i) {
  let kind = i % 5;
  if (kind === 0) {
    // stacked timber crates
    for (let k = 0; k < 2; k++) {
      let s = 0.9 - k * 0.12,
        y = k * 0.62;
      t.box("timber", s, 0.6, s, x, y + 0.3, z, { r: [0, 0.12 * k, 0], bevel: 0.01 });
      t.box("wood_dark", s * 0.94, 0.03, s * 0.94, x, y + 0.62, z, { cast: false });
    }
    colBox(t, x, 0.5, z, 0.95, 1.2, 0.95, "concrete", { y0: 0 });
  } else if (kind === 1) {
    // a water jar and a low stool
    t.cyl("stone_kerb", 0.34, 0.62, x, 0.31, z, { seg: 12, rTop: 0.26 });
    t.cyl("timber", 0.3, 0.06, x, 0.66, z, { seg: 12 });
    colBox(t, x, 0.4, z, 0.7, 0.8, 0.7, "concrete", { y0: 0 });
  } else if (kind === 2) {
    // grain sacks: three slumped bundles
    for (let k = 0; k < 3; k++) {
      let a = (k / 3) * Math.PI * 2;
      t.box("tarp", 0.72, 0.4, 0.5, x + Math.cos(a) * 0.3, 0.2 + (k === 2 ? 0.4 : 0), z + Math.sin(a) * 0.3, {
        r: [0, a, 0.05],
      });
    }
    colBox(t, x, 0.4, z, 1.2, 0.9, 1.2, "concrete", { y0: 0 });
  } else if (kind === 3) {
    // stack of roof tiles
    for (let k = 0; k < 4; k++) t.box("roof_tile", 0.62, 0.07, 0.4, x, 0.04 + k * 0.07, z + (k % 2) * 0.02, { r: [0, 0.05 * k, 0] });
    colBox(t, x, 0.2, z, 0.7, 0.4, 0.5, "concrete", { y0: 0 });
  } else {
    // stone bollard + a coiled mooring rope
    t.cyl("stone_kerb", 0.24, 0.92, x, 0.46, z, { seg: 10, rTop: 0.2 });
    t.cyl("stone_kerb", 0.34, 0.1, x, 0.94, z, { seg: 10 });
    colBox(t, x, 0.5, z, 0.5, 1.0, 0.5, "concrete", { y0: 0 });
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
  let level = await createLevel(context);
  return {
    cam: [-39.0, 1.8, 7.0],
    target: [0, 2.6, 6.4],
    update: (dt) => level.update(dt),
  };
}

export { createLevel, levelShowcaseModule, showcaseLevel };
