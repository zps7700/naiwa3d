// =============================================================================
// 月渡雨巷 (Yue Du - Rain Lane)
//
// The map that replaced the harbour: a canal town at night. A shop-house street
// runs east, a covered timber market hall sits over objective B, and an arched
// stone bridge crosses the canal to the east quay.
//
// Everything is authored through the level builder's primitive vocabulary
// (box / slab / cyl / rod / add / col / place) so that the merged static batch,
// the collider registration and the placed-prop bookkeeping all keep working.
// =============================================================================

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  LinearMipmapLinearFilter,
  PlaneGeometry,
  PointLight,
  Shape,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from "../../vendor/three-r180.js";
import { createMesh } from "../../core/geometry.js";
import { plaqueMaterial, bannerMaterial } from "./signage.js";
import {
  caihuaBeam,
  dougong,
  hangLuo,
  stoneBase,
  stoneSteps,
  xunZhangRail,
} from "./classical.js";
import {
  wallX,
  wallZ,
  floorSlab,
  doorSet,
  windowSet,
  stairFlight,
  furnish,
} from "./interior.js";

const PI = Math.PI;

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
// 招牌用字：只挑单字，横匾与布幡共用
// 店铺雅号：单字行业名（茶/酒/酱…）摆在门楣上太丑，换成两三字的匾额名。
const SHOP_CHARS = ["听风阁", "奶蛙学府", "月渡书斋", "雨巷茶寮", "临水酒家", "青瓦堂", "石桥坊", "半塘米行"];
const BANNER_CHARS = ["茶寮", "酒家", "书斋", "米行", "布庄"];

function rngFrom(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// A proxy that authors children in a local frame and bakes them into the world
// immediately: add() transforms the geometry once, then parents it to the
// static root. Keeps house code readable without nested groups to merge later.
// 自动补碰撞的材质白名单：只有承重/墙体/栏杆/石作这些"人撞上去该被挡住"的东西。
const COL_MATS = {
  plaster: 1, plaster_stained: 1, plaster_clean: 1, plaster_inner: 1,
  stone_wall: 1, stone_kerb: 1, stone_deck: 1, stone_paving: 1, stone_bridge: 1,
  timber: 1, timber_red: 1, lacquer_red: 1, bamboo_culm: 1,
};

function localFrame(t, ox, oy, oz, ry) {
  const c = Math.cos(ry),
    s = Math.sin(ry),
    buf = new Group();
  buf.name = "house-block";
  buf.position.set(ox, oy, oz);
  buf.rotation.y = ry;
  t.staticRoot.add(buf);
  const put = (mesh) => {
    // bake the local transform into the geometry, then hand it to the builder's
    // own add() at world origin so batching sees a plain mesh. The frame group
    // carries the world placement, so the mesh itself must stay at identity:
  // setting it to the frame origin as well would move every building twice.
    mesh.updateMatrix();
    mesh.geometry.applyMatrix4(mesh.matrix);
    mesh.position.set(0, 0, 0);
    mesh.rotation.set(0, 0, 0);
    buf.add(mesh);
    return mesh;
  };
  return {
    group: buf,
    box(mat, w, h, d, x, y, z, o = {}) {
      const m = createMesh(new (t.THREE.BoxGeometry)(w, h, d), t.M(mat), {
        cast: o.cast !== false,
        recv: o.recv !== false,
      });
      m.position.set(x, y, z);
      if (o.r) m.rotation.set(o.r[0] || 0, o.r[1] || 0, o.r[2] || 0);
      // 结构件自动补碰撞体：全场原来只有 530 个手写 colBox，绝大多数墙面、栏杆、
      // 柱脚都没有碰撞。只给"墙/石/漆木"这几类结构材质补，瓦面、纸灯、彩画、
      // 五金一律不加（否则屋檐会变成天花板）。o.col === false 可关掉。
      // 注意：addBox 的两个端点必须是 Vector3，传数组会被静默忽略。
      if (o.col !== false && COL_MATS[mat] && t.G && t.G.physics) {
        const cw = Math.abs(w * 0.5 * c) + Math.abs(d * 0.5 * s);
        const cd = Math.abs(w * 0.5 * s) + Math.abs(d * 0.5 * c);
        const wx = ox + x * c + z * s;
        const wz = oz - x * s + z * c;
        const y0 = oy + y - h * 0.5;
        const y1 = oy + y + h * 0.5;
        // 只收"落地的结构件"：窗台、腰枋这类高处薄板不加，否则会把空间封死。
        if (Math.abs(o.r ? 0 : 1) && y0 <= 0.40 && h >= 0.8 && y1 <= oy + 6.5) {
          t.G.physics.addBox(
            new (t.THREE.Vector3)(wx - cw, Math.max(0, y0), wz - cd),
            new (t.THREE.Vector3)(wx + cw, y1, wz + cd),
            { surface: mat, tag: "auto" },
          );
        }
      }
      return put(m);
    },
    geo(mat, g, x, y, z, o = {}) {
      const m = createMesh(g, t.M(mat), { cast: o.cast !== false, recv: o.recv !== false });
      m.position.set(x || 0, y || 0, z || 0);
      if (o.r) m.rotation.set(o.r[0] || 0, o.r[1] || 0, o.r[2] || 0);
      return put(m);
    },
    world(lx, lz) {
      return [ox + lx * c + lz * s, oz - lx * s + lz * c];
    },
    ry,
  };
}

// ---------------------------------------------------------------------------
// roof geometry
//
// One slope = a grid sampled along the fall. The eave is lifted and kicked out,
// the ridge is straight, and a small sag curves the profile between them. UVs
// are in world metres so the pantile pattern keeps its size on every roof.
// ---------------------------------------------------------------------------
function roofSlope(p) {
  const n = p.n || 12,
    m = p.m || 6,
    span = Math.max(p.x1 - p.x0, 0.001),
    pos = [],
    uv = [],
    idx = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n,
      e = (s - 1) * (s - 1),
      w = Math.max(0, 1 - s * 2.6),
      kick = p.lift * (e * 0.72 + w * w * 0.55),
      sag = Math.sin(PI * s) * p.sag,
      z = p.zEave + (p.zRidge - p.zEave) * s,
      y = p.yEave + (p.yRidge - p.yEave) * s + kick - sag,
      wob = Math.sin(s * 21.3 + p.seed) * 0.008;
    for (let j = 0; j <= m; j++) {
      const f = j / m,
        x = p.x0 + span * f,
        // slight barrel across the slope so it is not a flat plane
        b = Math.sin(f * PI) * 0.05;
      pos.push(x, y + b + wob, z);
      uv.push(x, Math.sqrt((z - p.zEave) ** 2 + (y - p.yEave) ** 2) * 0.86);
    }
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const a = i * (m + 1) + j,
        b = a + 1,
        c = a + m + 1,
        d = c + 1;
      // faces must point up: with s running eave->ridge the cross product flips
      // sign with the travel direction in z, so pick the winding per slope
      if (p.zRidge > p.zEave) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Tile course across the slope: a real roof is a row of round 筒瓦, not a plane.
// Displacing the surface with a cosine in X costs only vertices, and the relief
// is what makes the roof read as tile under a raking moon instead of as card.
function roofSlopeTiled(p) {
  const pitch = p.pitch ?? 0.26,
    span = Math.max(p.x1 - p.x0, 0.001),
    // v2 性能轮：行 10→8、每垄采样 1.6→1.25（瓦垄凹凸仍在，三角形再降一档）
    n = p.n ?? Math.max(6, Math.ceil(p.pitch ? 6 : 8)),
    // 列数原来按"每垄 4 个采样点"给（span/pitch*4），一块 5 m 的坡面就是 77 列 × 11 行，
    // 瓦垄的起伏全靠这些顶点撑出来 —— 196 万三角形里屋面占大头就是这里。
    // 收到每垄 1.6 个采样点，配合略大的 amp，垄沟还在，三角形掉到四成左右。
    m = Math.max(6, Math.round((span / pitch) * 1.0)),
    amp = p.tileAmp ?? 0.016,
    pos = [],
    uv = [],
    idx = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n,
      e = (s - 1) * (s - 1),
      w = Math.max(0, 1 - s * 2.6),
      kick = p.lift * (e * 0.72 + w * w * 0.55),
      sag = Math.sin(PI * s) * p.sag,
      z = p.zEave + (p.zRidge - p.zEave) * s,
      y0 = p.yEave + (p.yRidge - p.yEave) * s + kick - sag,
      wob = Math.sin(s * 21.3 + p.seed) * 0.006;
    for (let j = 0; j <= m; j++) {
      const f = j / m,
        x = p.x0 + span * f,
        // two tile pitches of relief, tapering to nothing at the very edge so the
        // eave line stays straight
        corr = Math.cos((x / pitch) * PI * 2) * amp * Math.min(1, s * 6);
      pos.push(x, y0 + corr + wob, z);
      uv.push(x, Math.sqrt((z - p.zEave) ** 2 + (y0 - p.yEave) ** 2) * 0.86);
    }
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const a = i * (m + 1) + j,
        b = a + 1,
        c = a + m + 1,
        d = c + 1;
      if (p.zRidge > p.zEave) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  // 瓦当: a stud at every tile ridge on the eave edge, baked into the same mesh
  const capR = pitch * 0.34,
    zEdge = p.zEave,
    yEdge = p.yEave,
    k0 = Math.ceil(p.x0 / pitch),
    k1 = Math.floor(p.x1 / pitch);
  for (let k = k0; k <= k1; k++) {
    const x = k * pitch;
    if (x < p.x0 + 0.02 || x > p.x1 - 0.02) continue;
    const t = Math.sign(p.zRidge - p.zEave) * 0.055,
      base = pos.length / 3;
    // a low 6-gon disc facing down the slope
    for (let q = 0; q < 6; q++) {
      const a1 = (q / 6) * PI * 2,
        a2 = ((q + 1) / 6) * PI * 2;
      pos.push(x + Math.cos(a1) * capR, yEdge + Math.sin(a1) * capR, zEdge + t, x + Math.cos(a2) * capR, yEdge + Math.sin(a2) * capR, zEdge + t, x, yEdge, zEdge - t * 0.6);
      uv.push(0.5, 0.5, 0.5, 0.5, 0.5, 0.5);
    }
    for (let q = 0; q < 6; q++) {
      const a = base + q * 3;
      if (p.zRidge > p.zEave) idx.push(a, a + 2, a + 1);
      else idx.push(a, a + 1, a + 2);
    }
  }
  // 檐口厚度: extrude the eave row straight down by `rim`. A single-sided tile
  // sheet has a zero-thickness edge, and from any distance that edge is a black
  // knife line against the sky ???which is exactly what "房顶上的黑条" looks like.
  // A real eave is one tile course plus a drip lip, so give it 0.15 m of depth.
  const rim = p.rim ?? 0.15,
    // row 0 is the eave: s=0 puts z at zEave, and the 瓦当 studs are hung there too
    eaveRow = 0;
  for (let j = 0; j < m; j++) {
    const a = eaveRow * (m + 1) + j,
      b = a + 1,
      ax = pos[a * 3],
      ay = pos[a * 3 + 1],
      az = pos[a * 3 + 2],
      bx = pos[b * 3],
      by = pos[b * 3 + 1],
      bz = pos[b * 3 + 2];
    const top = pos.length / 3;
    pos.push(ax, ay, az, bx, by, bz, ax, ay - rim, az, bx, by - rim, bz);
    uv.push(ax, ay, bx, by, ax, ay - rim, bx, by - rim);
    if (p.zRidge > p.zEave) idx.push(top, top + 1, top + 2, top + 1, top + 3, top + 2);
    else idx.push(top, top + 2, top + 1, top + 1, top + 2, top + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // A roof must face the sky. Winding depends on which side the eave is on, and
  // when it came out backwards the whole slope lit only from ambient ???which is
  // what made every tiled roof read as a black plane with a bright rim.
  let nrm = g.getAttribute("normal"),
    ny = 0;
  for (let i = 0; i < nrm.count; i++) ny += nrm.getY(i);
  if (ny < 0) {
    const ia = g.getIndex().array;
    for (let i = 0; i < ia.length; i += 3) {
      const t = ia[i + 1];
      ia[i + 1] = ia[i + 2];
      ia[i + 2] = t;
    }
    g.getIndex().needsUpdate = true;
    g.computeVertexNormals();
  }
  return g;
}

// Triangle wall that closes the end of a gable roof (山墙). Without it the roof
// reads as an open lid: you see straight into the roof void from the ends.
function gableEndGeometry(w, d, yEave, yRidge) {
  const hw = w / 2,
    hd = d / 2,
    pos = [-hw, yEave, -hd, -hw, yEave, hd, -hw, yRidge, 0, hw, yEave, -hd, hw, yEave, hd, hw, yRidge, 0];
  const uv = [0, yEave, d, yEave, d / 2, yRidge, 0, yEave, d, yEave, d / 2, yRidge];
  const idx = [0, 1, 2, 5, 4, 3];
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Two-slope 硬山 roof in the local frame: ridge along X.
function addRoof(F, o) {
  const halfW = o.w / 2 + (o.eaveX ?? 0.55),
    zF = o.d / 2 + (o.eaveZ ?? 0.7),
    // 脊线必须在 z=0（屋脊就在中间）。原来写成
    // `o.d/2 - inset`，两片瓦面各自到 z=±(d/2-inset) 就停下，
    // 中间留出 2*(d/2-inset) 宽的空档：廊棚下抬头看到的那条
    // 透光黑缝就是它（店铺因为 inset 小、又被脊瓦压着，才不明显）。
    // 现在过中心 5 cm 彼此压住。
    zR = -0.05,
    lift = o.lift ?? 0.42,
    // `roofSlopeTiled` lifts its s=0 row by the 翼角 kick, which is 1.27*lift at
    // the eave, so the eave LINE only lands on the wall head if yEave is that much
    // lower. Dropping the compensation (an earlier "fix" here) raised every roof
    // by 1.27*lift: invisible on a shop, where the gap hides behind the 0.13 m
    // eave board, but on the far village ???short walls, lift 0.3 ???it read as dark
    // slabs hovering over white boxes.
    yE = o.y + 0.05 - 1.27 * lift,
    yR = o.y + o.rise;
  for (const side of [1, -1]) {
    const g = roofSlopeTiled({
      x0: -halfW,
      x1: halfW,
      zEave: side * zF,
      zRidge: side * zR,
      yEave: yE,
      yRidge: yR,
      lift,
      sag: o.sag ?? 0.1,
      seed: o.seed || 0,
      pitch: o.pitch ?? 0.34,
    });
    F.geo("roof_tile", g);
  }
  // gable in-fill: plaster triangle from eave line to ridge at both ends
  for (const sx of [-1, 1]) if (o.gable !== false) F.geo(o.gableMat || "plaster_stained", gableEndGeometry(o.w - 0.02, o.d - 0.02, o.y, yR - 0.02), sx * (o.w / 2 - 0.01), 0, 0);
  // ridge: a low capping course that stays inside the roof plank width. Anything
  // that overhangs the gable or stands taller than 0.15 m reads as a black bar
  // lying on the tiles from street level.
  F.box("roof_ridge", o.w - 0.3, 0.13, 0.34, 0, yR + 0.05, 0, { cast: false });
  // eave fascia: a slim board along the tile edge. It used to be a 0.2 m timber
  // board plus two 0.44 m tall band boards at the gable ends, and from any
  // distance those read as black planks floating off the roof.
  for (const side of [1, -1])
    F.box("roof_ridge", o.w + 0.6, 0.13, 0.1, 0, o.y + 0.02, side * (zF + 0.01), { cast: false });
  // exposed rafter tails under the eave
  const nb = Math.max(3, Math.round(o.w / 0.85));
  for (let i = 0; i <= nb; i++)
    for (const side of [1, -1])
      F.box("timber", 0.07, 0.09, 0.5, -o.w / 2 + (i / nb) * o.w, o.y - 0.12, side * (zF - 0.22), { cast: false });
  // purlin + brackets: the tails used to end in mid-air, which read as loose
  // planks stacked under the tile. A beam the tails sit on, plus a 檐檩 from the
  // wall face up to it, ties the roof to the building at no distance cost.
  for (const side of [1, -1]) {
    F.box("timber_red", o.w + 1.2, 0.17, 0.19, 0, o.y - 0.23, side * (zF - 0.3), { cast: false });
    const nq = Math.max(2, Math.round(o.w / 1.6));
    for (let i = 0; i <= nq; i++) {
      const x = -o.w / 2 + (i / nq) * o.w;
      F.box("timber", 0.13, 0.44, 0.13, x, o.y - 0.43, side * (o.d / 2 + 0.14), {
        r: [side * 0.62, 0, 0],
        cast: false,
      });
    }
  }
}

// 花窗: recessed warm paper behind a timber lattice. `f` = direction of the
// facade normal (+1 / -1) along local Z.
function addWindow(F, x, y, w, h, zf, f) {
  const z = zf + f * 0.03,
    paper = "window_paper";
  // sill + head
  F.box("timber", w + 0.22, 0.1, 0.16, x, y + h / 2 + 0.05, z);
  F.box("timber", w + 0.22, 0.1, 0.16, x, y - h / 2 - 0.05, z);
  F.box("timber", 0.1, h + 0.2, 0.16, x - w / 2 - 0.05, y, z);
  F.box("timber", 0.1, h + 0.2, 0.16, x + w / 2 + 0.05, y, z);
  // glow
  F.box(paper, w, h, 0.015, x, y, zf + f * 0.005, { cast: false, recv: false });
  // lattice
  const cols = Math.max(2, Math.round(w / 0.2)),
    rows = Math.max(2, Math.round(h / 0.26));
  for (let i = 1; i < cols; i++)
    F.box("timber", 0.022, h, 0.05, x - w / 2 + (i / cols) * w, y, z + f * 0.04, { cast: false });
  for (let j = 1; j < rows; j++)
    F.box("timber", w, 0.022, 0.05, x, y - h / 2 + (j / rows) * h, z + f * 0.04, { cast: false });
  // a diagonal in the top corners
  F.box("timber", 0.022, w * 0.72, 0.045, x - w / 2, y + h / 2, z + f * 0.04, { r: [0, 0, PI / 4], cast: false });
  F.box("timber", 0.022, w * 0.72, 0.045, x + w / 2, y + h / 2, z + f * 0.04, { r: [0, 0, -PI / 4], cast: false });
}

// ---------------------------------------------------------------------------
// 亭台连廊：水榭原来只能看不能上。东西两岸各接一条带栏杆的木廊，
// 岸端做成连续斜面???.16 ???1.17），走上去不需要跳???
// ---------------------------------------------------------------------------
function buildPavilionWalk(t) {
  const cz = -13.2; // 水榭中线
  const PY = 1.17; // 水榭台面
  const BY = 0.16; // 岸面
  const hw = 0.8; // 廊宽的一???
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 16.45 : 23.7,
      x1 = side === 0 ? 19.1 : 30.1,
      len = x1 - x0,
      cx = (x0 + x1) / 2,
      dir = side === 0 ? 1 : -1; // 1 = 由西向东上岸
    // 廊板 + 板缝
    t.box("timber", len, 0.16, hw * 2, cx, PY - 0.08, cz);
    const nPlank = Math.max(2, Math.round(len / 0.42));
    for (let i = 1; i < nPlank; i++)
      t.box("timber_red", 0.03, 0.02, hw * 2 - 0.1, x0 + (i * len) / nPlank, PY + 0.005, cz, {
        cast: false,
      });
    // 桥墩：落到河???
    for (let x = x0 + 1.2; x < x1 - 0.6; x += 2.6)
      for (const s of [-1, 1])
        t.box("timber", 0.24, PY + 2.4, 0.24, x, (PY - 2.4) / 2, cz + s * (hw - 0.24));
    // 两侧栏杆
    for (const s of [-1, 1]) {
      const rz = cz + s * hw;
      t.box("lacquer_red", len, 0.08, 0.1, cx, PY + 0.92, rz);
      t.box("lacquer_red", len, 0.06, 0.08, cx, PY + 0.42, rz);
      for (let x = x0 + 0.3; x <= x1 - 0.2; x += 1.15) {
        t.box("lacquer_red", 0.1, 0.98, 0.1, x, PY + 0.49, rz);
        t.box("stone_kerb", 0.16, 0.06, 0.16, x, PY + 1.0, rz, { cast: false });
      }
      colBox(t, cx, PY + 0.5, rz, len, 1.0, 0.14, "lacquer_red");
    }
    colBox(t, cx, PY - 0.08, cz, len, 0.16, hw * 2, "timber");
    // 岸端踏跺：踏步必须贴在斜面本身的高度上，只是视觉上的防滑齿???
    // 原来这里是三级实体石阶，h=0.34/0.68/1.02 逐个加高、位置却从岸侧往廊侧排，
    // 于是最高那???1.18)正好落在岸端、最低一级落在廊端：整段路变成一???
    // 0???.5???.84???.18???掉回)1.17 的锯齿，44° 斜面中间还立着 0.56 m 的坎???
    // 胶囊根本上不???—???玩家"看得见廊、走不上???就是这个坎???
    const sx = dir > 0 ? x0 : x1,
      rampA = sx - dir * 1.05, // 岸端 (y=BY)
      rampB = sx, // 廊端 (y=PY)
      rampY = (x) => BY + ((PY - BY) * (x - rampA)) / (rampB - rampA || 1e-9);
    for (let i = 0; i < 3; i++) {
      const bx = sx - dir * (0.18 + i * 0.34),
        ty = rampY(bx);
      t.box("stone_paving", 0.36, 0.08, hw * 2 + 0.1, bx, ty - 0.04, cz);
    }
    // addRamp 只认 min/max X，所???y0/y1 必须???x 的先后给，不能按"岸端/廊端"给???
    // 东侧连廊 dir=-1，sx ???x 小的一端，照原写法反了：斜面在廊端(1.17)起步???
    // 到岸端升???1.17 就成???0.87 m 的悬崖，玩家从岸上走上来先撞墙???
    t.G.physics.addRamp(
      Math.min(sx, rampA),
      Math.max(sx, rampA),
      cz - hw,
      cz + hw,
      dir > 0 ? BY : PY,
      dir > 0 ? PY : BY,
      "stone_paving",
    );
  }
}

// ---------------------------------------------------------------------------
// shop house
//
// lot: { x, z, w, d, facing: 1 (along Z), floors, h1, seed, lanterns,
//        sign, stained }
// ---------------------------------------------------------------------------
function shopHouse(t, lot) {
  let { x, z, w, d } = lot,
    facing = lot.facing ?? 1,
    floors = lot.floors ?? 2,
    h1 = lot.h1 ?? 3.5,
    h = h1 + (floors - 1) * 2.62,
    ry = lot.ry || 0,
    F = localFrame(t, x, 0, z, ry),
    rnd = rngFrom(lot.seed || 3),
    zf = (facing * d) / 2,
    back = -zf;
  // ---- 可进入的房体：四面墙留门窗洞，楼???+ 楼梯，全部同步注册碰???----
  const shellMat = lot.stained ? "plaster_stained" : "plaster";
  // 室内面用细颗粒抹灰：外墙那支???3 m 视距上是一大片墨渍
  const innerMat = "plaster_clean";
  let bays = Math.max(2, Math.round(w / 2.5)),
    bay = w / bays,
    doorW = Math.min(1.9, Math.max(1.7, bay * 0.85)),
    doorH = Math.min(2.35, h1 * 0.78),
    winW = Math.min(1.3, bay - 0.55),
    winH = 1.32,
    winY = 1.12,
    upperFloorY = h1;
  // 台基四片，前后留门洞
  wallX(F, { x0: -w / 2 - 0.15, x1: w / 2 + 0.15, z: zf + 0.15, h: 0.62, mat: "stone_wall",
    openings: [{ c: 0, w: doorW + 0.3, y0: 0, h: 0.62 }] });
  // 后沿不再留门洞：铺子只留临街一道门（用户要求：不要把屋子做成前后两个门）
  wallX(F, { x0: -w / 2 - 0.15, x1: w / 2 + 0.15, z: -zf - 0.15, h: 0.62, mat: "stone_wall" });
  wallZ(F, { x: -w / 2 - 0.15, z0: -zf - 0.3, z1: zf + 0.3, h: 0.62, mat: "stone_wall" });
  wallZ(F, { x: w / 2 + 0.15, z0: -zf - 0.3, z1: zf + 0.3, h: 0.62, mat: "stone_wall" });
  F.box("stone_kerb", w + 0.42, 0.08, d + 0.42, 0, 0.04, 0, { cast: false });
  // 外墙：前墙（???+ 两窗）、后墙（门）、两侧山???
  // 门窗洞：门居中，两侧按剩余宽度塞槛窗。原来用 w/4 定位并要???
  // fx-winW/2 > doorW/2+0.3??? m 面宽时几乎必然不成立 ???整排店铺没有窗???
  const sideRoom = w / 2 - doorW / 2 - 0.42,
    winOpen = sideRoom > 0.78,
    winW2 = winOpen ? Math.min(1.02, sideRoom - 0.34) : 0,
    // 窗要紧贴山墙侧，不能挤在门洞边上——贴着门就成了"门口堵窗???
    fx = winOpen ? w / 2 - 0.42 - winW2 / 2 : w / 4,
    winH2 = Math.min(winH, doorH - winY - 0.12),
    frontOps = [{ c: 0, w: doorW, y0: 0, h: doorH }];
  if (winOpen && winH2 > 0.55) {
    frontOps.push(
      { c: fx, w: winW2, y0: winY, h: winH2 },
      { c: -fx, w: winW2, y0: winY, h: winH2 },
    );
  }
  winW = winW2;
  winH = winH2;
  //  前立面只留一道墙。之前这里多叠了一???0.98 m 的石槛墙，它的洞口比门窄???
  // 就在门洞里多出两根石垛子，像石头把门堵住???
  wallX(F, { x0: -w / 2, x1: w / 2, z: zf, h, mat: shellMat, openings: frontOps });
  // 立面木构：额枋一???+ 两根檐柱（带石柱础）???
  // 没有这两样，整个铺面就是一块白墙开三个洞，看不出是木构建筑???
  caihuaBeam(F, { w: w - 0.12, h: 0.34, d: 0.22, x: 0, y: h1 - 0.62, z: zf - 0.04, along: "x" });
  // 门罩：一道小瓦顶出挑在门洞上方，替掉原来那块光板额枋???
  // 屋面朝街下坡（facing 决定旋转符号），下皮加两根挑檐木与一条瓦当???
  {
    const hy = doorH + 0.34,
      sw = doorW + 1.15;
    F.box("roof_tile", sw, 0.075, 0.66, 0, hy + 0.2, zf + facing * 0.3, {
      r: [-facing * 0.34, 0, 0],
    });
    F.box("roof_ridge", sw + 0.04, 0.09, 0.1, 0, hy + 0.05, zf + facing * 0.6, { cast: false });
    for (const s of [-1, 1]) {
      F.box("timber", 0.12, 0.12, 0.5, (s * (doorW - 0.5)) / 2, hy - 0.02, zf + facing * 0.22, {
        r: [-facing * 0.22, 0, 0],
        cast: false,
      });
    }
  }
  for (const s of [-1, 1]) {
    const px = s * (w / 2 - 0.22);
    F.box("timber", 0.28, h1 - 0.95, 0.26, px, 0.16 + (h1 - 0.95) / 2, zf - 0.05);
    F.box("stone_kerb", 0.42, 0.18, 0.42, px, 0.25, zf - 0.05, { cast: false });
  }
  // 门前不做踏跺，也不再???找平???：那???0.02 厚的板原来放???y=0.012???
  // 比街面铺装顶面（0.16）低 15 cm，等于在门口挖了一道暗槽???
  // 街面本身已经与室内地坪齐平，直接推门进去即可???
  wallX(F, { x0: -w / 2, x1: w / 2, z: -zf, h, mat: shellMat });
  wallZ(F, { x: -w / 2, z0: -zf, z1: zf, h, mat: shellMat });
  wallZ(F, { x: w / 2, z0: -zf, z1: zf, h, mat: shellMat });
  // 铺子之间留了 0.7 m 间距，两片山墙之间会透出一条竖直暗缝。各向外???0.3 m
  // 填充墙（只补在院内深度，不侵占街道），缝就堵上了???
  for (const sgn of [-1, 1])
    F.box(shellMat, 0.3, h - 0.1, d - 0.4, sgn * (w / 2 + 0.15), (h - 0.1) / 2, 0, { cast: false });
  // 前后墙的室内内皮：只贴三面侧墙会让前墙敞开???
  // 于是门罩、挂落、横披的背面直接从屋里透出来（截图里那些横竖栏杆）???
  // 内皮按同一套洞口切段，既能挡住外檐构件，又不挡门窗洞???
  // 内皮必须朝屋内偏：zf 的符号跟着 facing 走，写死 `zf - 0.19` 的话
  // 南排（facing=-1）的"室内"内皮会落到临街一侧、浮在门窗外 19 cm。
  wallX(F, { x0: -w / 2, x1: w / 2, z: zf - facing * 0.19, h: h - 0.1, y0: 0.02, mat: innerMat, openings: frontOps });
  wallX(F, {
    x0: -w / 2,
    x1: w / 2,
    z: -zf + facing * 0.19,
    h: h - 0.1,
    y0: 0.02,
    mat: innerMat,
  });
  // 室内抹灰内皮：三面各???2 cm 细颗粒抹灰，屋里近看不再是大块墨渍???
  // 必须凸出墙内表面 1 cm，否则和墙皮共面直接 z-fighting???
  for (const sgn of [-1, 1])
    F.box(innerMat, 0.02, h - 0.1, d - 0.3, sgn * (w / 2 - 0.12 - 0.011), (h - 0.1) / 2, 0, {
      cast: false,
    });
  // 后墙内皮已由上面???wallX（带后门洞）负责。原先这里又叠了一块整片实墙内皮，
  // 既把后门糊死，又和前一块几乎共??????看到的就是那层条纹冷调的外壳色???
  // 墙体碰撞：门洞两侧各一片，山墙整片
  const wallCol = (lx0, lz0, lx1, lz1, y0, y1, m) => {
    const a = F.world(lx0, lz0),
      b = F.world(lx1, lz1);
    t.col(Math.min(a[0], b[0]), y0, Math.min(a[1], b[1]), Math.max(a[0], b[0]), y1, Math.max(a[1], b[1]), m);
  };
  const ht = 0.28;
  wallCol(-w / 2, zf - ht / 2, -doorW / 2, zf + ht / 2, 0, h, shellMat);
  wallCol(doorW / 2, zf - ht / 2, w / 2, zf + ht / 2, 0, h, shellMat);
  wallCol(-w / 2, -zf - ht / 2, w / 2, -zf + ht / 2, 0, h, shellMat);
  wallCol(-w / 2 - ht / 2, -zf, -w / 2 + ht / 2, zf, 0, h, shellMat);
  wallCol(w / 2 - ht / 2, -zf, w / 2 + ht / 2, zf, 0, h, shellMat);
  // 室内地坪
  // 室内地坪用木地板：青灰石板在室内反光发蓝，整间屋子像水面???
  // 高度必须与街面持平（街面???0.16），压在下面会被室外铺装整块盖住???
  F.box("timber_red", w - 0.2, 0.04, d - 0.2, 0, 0.14, 0, { cast: false });
  // ---- 楼板 + 楼梯：楼梯贴右山墙沿 Z 上行，楼板在楼梯上方开???----
  // 楼梯紧贴右山墙：墙内表面???w/2-0.12，梯???1.15 ???半边 0.575???
  // ???0.70 让梯子外侧离墙只???5 cm，不再读???悬在墙边的一叠板"???
  const sx = w / 2 - 0.7,
    stairW = 1.15,
    zA = -zf + 0.45,
    zB = zf - 1.35,
    runLen = zB - zA,
    steps = Math.max(6, Math.ceil(upperFloorY / 0.19)),
    run = runLen / steps;
  for (let i = 1; i < floors; i++) {
    const fy = upperFloorY + (i - 1) * 2.62;
    floorSlab(t, F, {
      x0: -w / 2 + 0.12,
      x1: w / 2 - 0.12,
      z0: -zf + 0.12,
      z1: zf - 0.12,
      y: fy,
      mat: "timber_red",
      // 没有楼梯就不开洞，二层是一整块楼板
    });
  }
  // 楼梯先撤掉：四版都做不好（悬空板 → 高墙 → 斜梁戳出 → 实心阶梯体），
  // 与其留一个丑东西，不如先把梯段拿掉，楼板封死。梯段代码在 interior.js 里保留。
  //   stairFlight(t, F, {
  //     axis: "z",
  //     lu0: zA,
  //     lv0: sx,
  //     w: stairW,
  //     rise: upperFloorY,
  //     run,
  //     steps,
  //     dir: 1,
  //     y0: 0,
  //     mat: "timber",
  //   });
  // ---- 门与可开???----
  doorSet(t, F, { lx: 0, lz: zf, dir: facing, w: doorW, h: doorH, mat: "timber_red" });
  // ---- 室内陈设 ----
  furnish(t, F, { w, d, h1, sx, y0: 0, floors, facing });
  // 60% 的铺子点灯、40% 打烊（窗纸暗）。整条街不再是清一色的亮灯箱。
  const litShop = rnd() < 0.6;
  if (frontOps.length > 1) {
    for (const s of [-1, 1])
      windowSet(t, F, { lx: s * fx, lz: zf, dir: facing, w: winW, h: winH, y0: winY, lit: litShop });
  }
  // 立面装饰：门框上的招子与檐下挂落（原有部分保留）
  const openW = doorW;
  // ---- facade ----
  // floor bands + corner posts
  for (let i = 1; i < floors; i++) F.box("timber", w + 0.12, 0.2, d + 0.12, 0, h1 + (i - 1) * 2.62, 0);
  // 官式檐口: 彩画额枋 + 平板???+ 斗拱, tucked under the roof so the eave reads as
  // a bracket-bearing frame instead of a box with a hat
  const eY = h - 0.62;
  caihuaBeam(F, { w: w + 0.06, h: 0.32, d: 0.2, z: zf + facing * 0.04, y: eY - 0.2, along: "x" });
  caihuaBeam(F, { w: w + 0.06, h: 0.32, d: 0.2, z: -zf - facing * 0.04, y: eY - 0.2, along: "x" });
  for (const sx of [-1, 1])
    caihuaBeam(F, { w: d, h: 0.3, d: 0.18, x: (sx * w) / 2, y: eY - 0.2, along: "z" });
  F.box("timber", w + 0.18, 0.1, d + 0.18, 0, eY - 0.02, 0, { cast: false });
  const nb = Math.max(3, Math.round(w / 1.06));
  for (let i = 0; i <= nb; i++) {
    const dx = -w / 2 + (w * i) / nb;
    dougong(F, { x: dx, y: eY + 0.03, z: zf + facing * 0.02, dir: facing, s: 0.85, d: 0.4 });
    dougong(F, { x: dx, y: eY + 0.03, z: -zf - facing * 0.02, dir: -facing, s: 0.85, d: 0.4 });
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      F.box("timber", 0.26, h, 0.26, (sx * w) / 2 - sx * 0.03, h / 2, (sz * d) / 2 - sz * 0.03);
  // ---- facade ----
  // 开间分界柱。bays 为双数时分界柱正好落???x=0，而门洞也在正中，
  // 于是柱子竖在门洞中央，从外面看就是一???T"字。落在门洞里的柱位跳过???
  for (let i = 0; i <= bays; i++) {
    const px = -w / 2 + i * bay;
    if (Math.abs(px) < doorW / 2 + 0.14) continue;
    // 檐柱：保持灰木本色（红漆柱在灰白立面上太跳，用户不要墙上的红???
    F.box("timber", 0.24, h1 + 0.4, 0.22, px, (h1 + 0.4) / 2, zf + facing * 0.08);
    F.box("stone_kerb", 0.36, 0.14, 0.32, px, 0.07, zf + facing * 0.08, { cast: false });
  }
  // 台明：立面根部一???0.12 高的石活，替掉光秃秃的白墙脚（不是台阶，不挡人）
  F.box("stone_paving", w + 0.3, 0.12, 0.34, 0, 0.06, zf + facing * 0.15, { cast: false });
  // 槛墙压条：木格心与下部墙身之间的石压线——门洞两侧各一段，不横穿门???
  for (const s of [-1, 1]) {
    const pw = w / 2 - doorW / 2 - 0.05;
    F.box("stone_kerb", pw, 0.07, 0.1, s * (doorW / 2 + 0.05 + pw / 2), 1.0, zf + facing * 0.2, {
      cast: false,
    });
  }
  // the doorway is a real opening now: only the threshold strip stays
  F.box("stone_kerb", openW + 0.24, 0.07, 0.3, 0, 0.035, zf + facing * 0.14, { cast: false });
  // 旧版 addWindow 铺满立面，窗框正好落在门洞正中，把门堵成"格栅"???
  // 现在窗由 windowSet 建（可开），这里不再画???
  // 门楣：只保留一道薄楣，招牌红板与两道横杆都撤掉—???
  // 它们从门洞里看正好拼成一???T"，挡视线也挡采光???
  F.box("timber", openW + 0.3, 0.16, 0.26, 0, doorH + 0.08, zf + facing * 0.08);
  // 挂落 over the shopfront, one per bay ???the lattice fringe a real shopfront
  // hangs under its lintel
  // 挂落只挂在窗楣上方，横跨门洞的那一段直接跳过—???
  // 它正好横在门前，把门切成两半，还挡视线???
  for (let i = 0; i < bays; i++) {
    const hx0 = -w / 2 + i * bay + 0.16,
      hx1 = -w / 2 + (i + 1) * bay - 0.16;
    if (hx0 < doorW / 2 + 0.05 && hx1 > -doorW / 2 - 0.05) continue; // 与门洞相???
    hangLuo(F, { x0: hx0, x1: hx1, y: doorH + 0.04, z: zf + facing * 0.14, h: 0.34 });
  }
  // 招牌红板与两道横杆已删除（用户要求：门洞上方那块红板去掉???
  // 匾额：每间铺子门楣正上方一块横匾，字由 canvas 贴图画，按 lot 挑一个行业字。
  // 原来这里只有 bays>2 的铺子才有、而且是偏在一侧的一块空白红板。
  {
    // 匾额整体下移 0.14 m：原来 pb=doorH+0.34，匾顶被门头出檐压住，字上半截看不全。
    const pb = doorH + 0.20;
    F.box("lacquer_red", 1.72, 0.52, 0.07, 0, pb, zf + facing * 0.23);
    const pw = F.world(0, zf + facing * 0.315);
    const pm = createMesh(new PlaneGeometry(1.58, 0.42), plaqueMaterial(t, SHOP_CHARS[Math.floor(rnd() * SHOP_CHARS.length)]), {
      cast: false,
      recv: true,
    });
    pm.position.set(pw[0], pb, pw[1]);
    pm.rotation.y = (F.ry || 0) + (facing > 0 ? 0 : Math.PI);
    t.staticRoot.add(pm);
  }
  // upper floors: lit lattice windows behind a timber rail
  for (let fl = 1; fl < floors; fl++) {
    const y0 = h1 + (fl - 1) * 2.62;
    for (let i = 0; i < bays; i++) {
      const cx = -w / 2 + (i + 0.5) * bay;
      if (fl > 1 && i % 2 === 1) continue; // top floor is sparser
      addWindow(F, cx, y0 + 1.32, bay - 0.66, 1.2, zf, facing);
    }
    F.box("timber", w + 0.16, 0.1, 0.2, 0, y0 + 0.28, zf + facing * 0.14);
    F.box("timber", w + 0.16, 0.07, 0.14, 0, y0 + 1.0, zf + facing * 0.14);
    const rails = Math.max(4, Math.round(w / 0.55));
    for (let i = 0; i <= rails; i++)
      F.box("timber", 0.06, 0.72, 0.06, -w / 2 + (i / rails) * w, y0 + 0.64, zf + facing * 0.14, { cast: false });
  }
  // ---- side walls: one window per floor so alleys are not dead ----
  for (const sx of [-1, 1]) {
    for (let fl = 0; fl < Math.min(floors, 2); fl++) {
      const y = fl === 0 ? h1 * 0.58 : h1 + 1.3;
      F.box("window_paper", 0.03, 1.05, Math.min(1.5, d * 0.3), (sx * w) / 2 + sx * 0.05, y, 0.4, {
        cast: false,
        recv: false,
      });
      F.box("timber", 0.06, 1.2, 0.1, (sx * w) / 2 + sx * 0.07, y, 0.4 - Math.min(1.5, d * 0.3) / 2 - 0.05, { cast: false });
      F.box("timber", 0.06, 1.2, 0.1, (sx * w) / 2 + sx * 0.07, y, 0.4 + Math.min(1.5, d * 0.3) / 2 + 0.05, { cast: false });
      F.box("timber", 0.06, 0.1, Math.min(1.5, d * 0.3) + 0.2, (sx * w) / 2 + sx * 0.07, y + 0.6, 0.4, { cast: false });
      F.box("timber", 0.06, 0.1, Math.min(1.5, d * 0.3) + 0.2, (sx * w) / 2 + sx * 0.07, y - 0.6, 0.4, { cast: false });
    }
  }
  // 雨棚: a tiled canopy over the shopfront. It narrows the lane visually,
  // casts the eave shadow that makes a facade read, and keeps the rain off.
  {
    // 雨棚原来比立面窄 0.15 m、脊端只压进墙 0.02 m，转角处漏出细缝，
    // 从下往上看是一条亮线。这里两侧各外扩 0.1 m、脊端压进墙里 0.12 m。
    const cw = w + 0.2,
      zE = zf + facing * 1.5,
      zR = zf - facing * 0.12;
    F.geo(
      "roof_tile",
      roofSlope({
        x0: -cw / 2,
        x1: cw / 2,
        zEave: zE,
        zRidge: zR,
        yEave: h1 - 0.62,
        yRidge: h1 - 0.02,
        lift: 0.14,
        sag: 0.03,
        seed: rnd() * 5,
        n: 4,
        m: 5,
      }),
    );
    F.box("timber", cw + 0.1, 0.12, 0.14, 0, h1 - 0.66, zE - facing * 0.05, { cast: false });
    F.box("timber", cw + 0.1, 0.14, 0.16, 0, h1 - 0.06, zR, { cast: false });
    for (let i = 0; i <= 3; i++)
      F.box("timber", 0.1, 0.5, 0.1, -cw / 2 + (i * cw) / 3, h1 - 0.4, zE - facing * 0.10, { cast: false });
  }



  // ---- roof ----
  // No 望板 plate here any more. The tile bed is double sided (catalog roof_tile),
  // so the underside of the roof is already a dark ceiling. The old plank sat at
  // h-0.04 while addRoof puts the eave at h-0.48, so it stood 0.44 m proud of the
  // tiles and 0.25 m wider than the roof: every shop wore a flat plank shelf
  // sticking out of its roof, which is what read as "看不明白做的???.
  // 店铺屋面不要翼角上翻：原来没传 lift，默认 0.75 会把山面那一角连同瓦面一起推成一个尖角，
  // 从街上仰视就是一片斜插在空中的薄板。平檐口反而干净。
  addRoof(F, { w, d, y: h, rise: 2.05 + rnd() * 0.5, inset: 0.45, lift: 0, seed: rnd() * 6, gable: false });
  // gable ends: stepped plaster wedges under the tiles
  for (const sx of [-1, 1]) {
    const x = (sx * w) / 2;
    for (let k = 0; k < 4; k++) {
      const f = k / 4,
        ww = d * (1 - f) * 0.9,
        yy = h + 0.15 + f * 1.35;
      if (ww < 0.3) break;
      F.box("plaster", 0.16, 0.4, ww, x, yy, 0);
    }
    F.box("roof_ridge", 0.2, 0.24, d * 0.3, x, h + 0.42, 0);
  }
  // 前后左右四面墙碰撞已由上方 wallCol 按 localFrame 精确旋转注册（并留出门洞）；
  // 原先此处残留的未旋转 colBox 会把东岸 6 间旋转 90° 的铺子前门彻底封死成空气墙，现已移除。
  t.placed.push({ name: "shophouse", x, y: 0, z, yaw: ry, w, d, h: h + 2.3 });
  return F;
}

// ---------------------------------------------------------------------------
// lantern (world space), with an optional real light
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// 灯笼: an octagonal paper lantern. The body is built from an eight-sided
// cylinder with a slight barrel so it catches a rim of light, closed by a timber
// cap and foot, with a short tassel under it. A cube, which is what this used to
// be, reads as a red box at any distance.
// ---------------------------------------------------------------------------
function addLantern(t, x, y, z, s = 1, light = false, o = {}) {
  const T = t.THREE;
  // 吊绳必须真的连到???横杆上。以前绳长固???0.26*s，绳顶停???y+0.49*s —???半空???
  // 什么都没接住，灯笼看起来是"挂在天上"；而灯笼位置给高了的时候，绳顶又会???
  // 横杆里穿出去（bridge landing 那对就是绳穿木、灯顶卡进横杆）???
  // 现在把支撑面高度 o.top 传进来，灯笼会自己下移，绳顶正好压在它下???2 cm???
  // o.hang 只用来指定绳长（默认 0.30*s）???
  const hang = (o.hang ?? 0.3) * s;
  // 灯顶（宝盖顶上的小珠）相对灯心的高度；吊绳从这里起，o.top 也按它反推。
  const yCrown = 0.386 * s;
  if (o.top != null) y = o.top - 0.02 - hang - yCrown;
  const put = (geo, mat, yy, extra, scaleY) => {
    const m = createMesh(geo, t.M(mat), { cast: false, recv: false });
    m.position.set(x, yy, z);
    if (scaleY) m.scale.y = scaleY;
    if (extra) extra(m);
    // 灯笼零件没有动画（全场无摆动），挂静态根才能被 batchStaticMeshes 按材质并掉。
  // 之前并失败是因为每盏灯各自 clone 了一份材质；材质共用之后这一步才有效。
  t.staticRoot.add(m);
  };
  // 一盏宫灯的完整结构：吊绳 → 上宝盖 → 上金口 → 灯身 → 腰箍 → 下金口 → 穗座 → 六股穗
  // 吊绳：原来 0.011*s 粗、只有 4 个侧面的棱柱，在灯笼顶上就是一根木签。
  // 真灯绳是 3~4 mm 的细绳，这里给 0.0042*s、6 个侧面，远看才是一条线。
  put(new T.CylinderGeometry(0.0042 * s, 0.0042 * s, hang, 6, 1), "timber", y + yCrown + hang / 2);
  // 铁环只挂在长吊绳上；短绳（檐下、灯柱横臂）用不着，多一个环反而像钉了个钉子。
  if (hang >= 0.5 * s) {
    put(new T.TorusGeometry(0.022 * s, 0.0055 * s, 4, 8), "timber", y + yCrown + hang, (m) => {
      m.rotation.x = Math.PI / 2;
    });
  }
  put(new T.CylinderGeometry(0.062 * s, 0.05 * s, 0.042 * s, 10, 1), "lamp_gold", y + 0.205 * s, null);
  // 灯身??? 边车削的宫灯剖面（上收口窄、中段最鼓、下收口更窄），flatShading ???
  // 每个棱面各自受光，远看就是纸灯的分瓣???
  // 原来???压扁的球 + 8 根竖红条"：球???y 方向被压???0.168，而竖条做???±0.17???
  // 条子从球的上下两端戳出去，悬在轮廓外，看上去就是灯笼上插了几根红木棍???
  const lampProf = [
    new Vector2(0.0, 0.19),
    new Vector2(0.062, 0.178),
    new Vector2(0.118, 0.134),
    new Vector2(0.156, 0.066),
    new Vector2(0.166, 0.0),
    new Vector2(0.156, -0.066),
    new Vector2(0.118, -0.134),
    new Vector2(0.062, -0.178),
    new Vector2(0.0, -0.19),
  ].map((v) => new Vector2(v.x * s, v.y * s));
  put(new T.LatheGeometry(lampProf, 8), "lantern_red", y, (m) => {
    // 以前每盏灯都 clone 一份材质（只为设 side/flatShading/emissive），
    // 结果 82 盏 = 82 个 material.uuid → batchStaticMeshes 分不出桶，一盏一次 draw。
    // 参数其实完全一样，改成全场共用一份缓存材质，灯笼才能被并成 1 个网格。
    let mat = t.__lanternBodyMat;
    if (!mat) {
      mat = m.material.clone();
      mat.side = DoubleSide;
      mat.flatShading = true;
      mat.emissiveIntensity = 0.9;
      mat.needsUpdate = true;
      t.__lanternBodyMat = mat;
    }
    m.material = mat;
  }, 1);
  // 腰箍：一道细金环卡在最鼓处，棱面之间的接缝才有收束???
  put(new T.TorusGeometry(0.168 * s, 0.007 * s, 4, 16), "lamp_gold", y, (m) => {
    m.rotation.x = Math.PI / 2;
  });
  put(new T.CylinderGeometry(0.05 * s, 0.062 * s, 0.042 * s, 10, 1), "lamp_gold", y - 0.205 * s, null);
  // 上宝盖：车削的小挑檐（六角灯常见???宝盖"），顶上再压一枚小珠，
  // 直接从吊绳接到灯身是光秃秃一根柱，看着像没做完???
  put(
    new T.LatheGeometry(
      [
        new Vector2(0.0, 0.352),
        new Vector2(0.026, 0.338),
        new Vector2(0.05, 0.312),
        new Vector2(0.082, 0.262),
        new Vector2(0.086, 0.248),
        new Vector2(0.058, 0.238),
      ].map((v) => new Vector2(v.x * s, v.y * s)),
      8,
    ),
    "lamp_gold",
    y,
    null,
  );
  put(new T.SphereGeometry(0.024 * s, 8, 6), "lamp_gold", y + 0.362 * s, null);
  // 穗座：托???+ 收颈，穗线从托盘垂下???
  put(new T.CylinderGeometry(0.046 * s, 0.03 * s, 0.028 * s, 10, 1), "lamp_gold", y - 0.242 * s, null);
  put(new T.CylinderGeometry(0.026 * s, 0.026 * s, 0.05 * s, 8, 1), "lamp_gold", y - 0.278 * s, null);
  put(new T.SphereGeometry(0.03 * s, 8, 6), "lamp_gold", y - 0.312 * s, null);
  // 穗：7 股丝绦，上粗下细、根部收紧成一把，末端各挂一粒小金珠。
  // 0.0045 的等径细杆在 3 m 距离上就是几根红铁丝，必须根部粗、末端细才像绦子。
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + 0.22;
    const dx = Math.cos(a),
      dz = Math.sin(a);
    const seg = new T.CylinderGeometry(0.011 * s, 0.0055 * s, 0.15 * s, 5, 1);
    put(seg, "lantern_red", y - 0.395 * s, (m) => {
      m.position.x = x + dx * 0.022 * s;
      m.position.z = z + dz * 0.022 * s;
      m.rotation.z = -dx * 0.1;
      m.rotation.x = dz * 0.1;
    }, 1);
    put(new T.SphereGeometry(0.0095 * s, 6, 4), "lamp_gold", y - 0.472 * s, (m) => {
      m.position.x = x + dx * 0.03 * s;
      m.position.z = z + dz * 0.03 * s;
    }, 1);
  }
  addSpill(t, x, z, 2.2 + s * 2.1, 0.34 + s * 0.08);
  if (light) {
    // Register the spot instead of owning a light: a handful of pooled lights
    // follows the player (see render/lanternpool.js), so 30 lanterns no longer
    // mean 30 lights in every fragment shader.
    const spots = t.G.lanternSpots || (t.G.lanternSpots = []);
    spots.push([x, y - 0.06 * s, z]);
  }
}

// ---------------------------------------------------------------------------
// the map
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// pavilion roof: a four-sided pyramid (攒尖??? with flying corners.
//
// The eave ring is lifted at the corners and pushed outward along the diagonal;
// between the eave and the apex the surface follows 举折 ???shallow at the eave,
// steep at the ridge ???so the silhouette is concave the whole way up.
// ---------------------------------------------------------------------------
// 翼角 corner weight: 1 at a corner, 0 at mid-side. The exponent sets how far
// along the eave the up-sweep reaches ???at 3.0 the lift collapsed into a spike
// right at the corner and the whole eave between the spikes stayed dead flat
// (which is what put the "horns on a plate" look on the tower). 2.2 spreads it
// over roughly the outer third of each side, the way 起翘 actually reads.
const EDGE_P = 2.2;

// The parametric surface, kept in ONE place: the tile bed, the eave fascia and
// the four hip ridges all sample it, so they can never drift apart.
//   s = 0 at the eave ring, 1 at the apex; edge = 1 at a corner, 0 mid-side.
function hipPoint(o, ex, ez, s, edge) {
  const lift = o.lift ?? 0.75,
    sag = o.sag ?? 0.16,
    yE = o.y,
    yA = o.y + o.rise,
    push = lift * 0.62 * Math.pow(1 - s, 3) * edge,
    dl = Math.hypot(ex, ez) || 1,
    // 举折: k goes 0 -> 1 with dy/ds shallow at the eave and steep at the ridge.
    // The apex term has to be (yA - yE), NOT yA: yE is an absolute world height
    // (11 m up here), so multiplying it by (1 - s) made the surface dive below
    // its own eave in the middle and spike back up to the apex ???seen from above
    // it opened a hole the attic box showed through.
    k = s * (0.6 + 0.4 * s);
  return [
    ex * (1 - s) + push * (ex / dl),
    yE +
      (yA - yE) * k +
      lift * edge * Math.pow(1 - s, 2.2) -
      sag * Math.sin(PI * s) * (1 - edge * 0.7),
    ez * (1 - s) + push * (ez / dl),
  ];
}

function hipRoofGeometry(o) {
  const n = o.n || 9,
    m = o.m || 16,
    hw = o.w / 2 + (o.eaveX ?? 0.6),
    hd = o.d / 2 + (o.eaveZ ?? 0.6),
    yE = o.y,
    yA = o.y + o.rise,
    lift = o.lift ?? 0.75,
    sag = o.sag ?? 0.16;
  const pos = [],
    uv = [],
    idx = [];
  // eave ring in order: the four corners with the segment between them
  const corners = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];
  const C = corners.length,
    pitch = o.pitch ?? 0.27,
    tileAmp = o.tileAmp ?? 0.015;
  for (let side = 0; side < C; side++) {
    const a = corners[side],
      b = corners[(side + 1) % C];
    // tile courses: one ridge per `pitch`, so the segment count follows the side
    // length instead of the old fixed `m`
    const sideLen = Math.hypot(b[0] - a[0], b[1] - a[1]),
      per = Math.max(6, Math.min(56, Math.round(sideLen / (pitch * 0.5))));
    const base = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      for (let j = 0; j <= per; j++) {
        const t = j / per,
          // corner weighting: 1 at the ends of this side, 0 in the middle
          edge = Math.pow(Math.abs(t * 2 - 1), EDGE_P),
          ex = a[0] + (b[0] - a[0]) * t,
          ez = a[1] + (b[1] - a[1]) * t;
        // outward diagonal push only matters at the eave, fades by the apex
        let pt = hipPoint(o, ex, ez, s, edge),
          px = pt[0],
          py = pt[1],
          pz = pt[2];
        // 筒瓦 corrugation, running up the slope and dying out at the apex. It
        // must reach exactly zero at the corners, otherwise the four slopes
        // split apart along the hips and leave a hole.
        const arc = t * sideLen;
        py += tileAmp * Math.cos((arc / pitch) * PI * 2) * Math.pow(1 - s, 1.15) * (1 - edge);
        pos.push(px, py, pz);
        uv.push(px, pz + Math.sqrt(px * px + pz * pz) * 0.35);
      }
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < per; j++) {
        const p = base + i * (per + 1) + j,
          q = p + 1,
          r = p + per + 1,
          w = r + 1;
        idx.push(p, r, q, q, r, w);
      }
  }
  // 檐口: the eave ring is the only place where the tile sheet is a naked edge,
  // so give it real depth by extruding the s=0 ring down. Without this the roof
  // reads as a black blade from below and from across the canal.
  const rim = o.rim ?? 0.16;
  for (let side = 0; side < C; side++) {
    const a = corners[side],
      b = corners[(side + 1) % C],
      sideLen = Math.hypot(b[0] - a[0], b[1] - a[1]),
      per = Math.max(6, Math.min(56, Math.round(sideLen / (pitch * 0.5))));
    for (let j = 0; j < per; j++) {
      let p1 = [],
        p2 = [],
        d1 = 0,
        d2 = 0;
      for (let k = 0; k < 2; k++) {
        const t = (j + k) / per,
          edge = Math.pow(Math.abs(t * 2 - 1), EDGE_P),
          ex = a[0] + (b[0] - a[0]) * t,
          ez = a[1] + (b[1] - a[1]) * t,
          push = lift * 0.62 * edge,
          dl = Math.hypot(ex, ez) || 1,
          px = ex + push * (ex / dl),
          pz = ez + push * (ez / dl),
          // 翼角 thickens toward the corner: a fascia of constant depth leaves the
          // up-swept tip as a knife blade. Depth must be evaluated PER VERTEX ???
          // taking it per segment turned the bottom edge into a staircase of
          // 0.16 ???0.35 m steps, which read as a jagged comb along the eave.
          rd = rim * (1 + 1.2 * edge),
          py =
            yE +
            lift * edge +
            // match the tile bed's own corrugation on the s = 0 ring exactly; any
            // offset here makes the per-segment rim top stand proud of the bed as
            // a row of tabs along the eave
            tileAmp * Math.cos(((t * sideLen) / pitch) * PI * 2) * (1 - edge);
        if (k) {
          p2.push(px, py, pz);
          d2 = rd;
        } else {
          p1.push(px, py, pz);
          d1 = rd;
        }
      }
      const base = pos.length / 3,
        mx = (p1[0] + p2[0]) / 2,
        mz = (p1[2] + p2[2]) / 2,
        rd = (d1 + d2) / 2;
      pos.push(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p1[0], p1[1] - d1, p1[2], p2[0], p2[1] - d2, p2[2]);
      // Fixed UV on the barrel valley of the pantile pattern. Sampling the fascia
      // by world position landed on the barrel crowns, whose low roughness turned
      // the whole eave into a mirror of the sky ???a pale cyan stripe all the way
      // round. A valley sample is dark and matte, which is what 檐口???should be.
      uv.push(0.0, 0.6, 0.0, 0.6, 0.0, 0.6, 0.0, 0.6);
      // winding: outward is away from the roof axis, so test the quad normal
      const nx = (p2[1] - p1[1]) * rd,
        nz = (p2[0] - p1[0]) * rd;
      const outward = nx * mx + nz * mz;
      if (outward >= 0) idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      else idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // parametric winding is easy to get backwards: flip if the surface faces down
  let nrm = g.getAttribute("normal"),
    sum = 0;
  for (let i = 0; i < nrm.count; i++) sum += nrm.getY(i);
  if (sum < 0) {
    const ind = g.getIndex().array;
    for (let i = 0; i < ind.length; i += 3) {
      const t = ind[i];
      ind[i] = ind[i + 2];
      ind[i + 2] = t;
    }
    g.getIndex().needsUpdate = true;
    g.computeVertexNormals();
  }
  return g;
}

// 垂脊（戗脊）: the four hip ridges. Without them the four tile fields meet along
// a razor line and the pyramid reads as a folded paper hat. Each ridge is a small
// triangular prism swept along the SAME corner curve as the tile bed, tapering
// from a 0.15 m cap at the eave to a stub at the apex (the 宝顶 covers the top).
// One geometry for all four hips = one draw call per roof.
function hipRidgeGeometry(o) {
  const hw = o.w / 2 + (o.eaveX ?? 0.6),
    hd = o.d / 2 + (o.eaveZ ?? 0.6),
    K = o.ridgeSeg ?? 10,
    w0 = o.ridgeW ?? 0.15,
    h0 = o.ridgeH ?? 0.17,
    pos = [],
    uv = [],
    idx = [];
  for (const cx of [-1, 1])
    for (const cz of [-1, 1]) {
      let dl = Math.hypot(cx * hw, cz * hd) || 1,
        // horizontal perpendicular to this corner's radial direction
        nx = (-cz * hd) / dl,
        nz = (cx * hw) / dl,
        pts = [],
        len = 0,
        prev = null;
      for (let k = 0; k <= K; k++) {
        // denser near the eave, where the corner lift makes the curve turn hardest
        const s = Math.pow(k / K, 0.85),
          p = hipPoint(o, cx * hw, cz * hd, s, 1),
          w = w0 * (1 - 0.55 * s) + 0.015,
          hh = h0 * (1 - 0.6 * s) + 0.015;
        if (prev) len += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
        prev = p;
        pts.push({ p, w, hh, len });
      }
      const base = pos.length / 3;
      for (let k = 0; k <= K; k++) {
        const q = pts[k],
          p = q.p,
          // bury the foot a little so the 筒瓦 corrugation never pokes through it
          yb = p[1] - 0.035;
        pos.push(
          p[0] + nx * q.w,
          yb,
          p[2] + nz * q.w,
          p[0],
          p[1] + q.hh,
          p[2],
          p[0] - nx * q.w,
          yb,
          p[2] - nz * q.w,
        );
        uv.push(0, q.len * 0.9, 0.07, q.len * 0.9, 0.14, q.len * 0.9);
      }
      for (let k = 0; k < K; k++) {
        const a = base + k * 3,
          b = a + 3;
        idx.push(a, b, a + 1, a + 1, b, b + 1); // left slope
        idx.push(a + 1, b + 1, a + 2, a + 2, b + 1, b + 2); // right slope
      }
      idx.push(base, base + 1, base + 2); // eave end cap
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  let nrm = g.getAttribute("normal"),
    sum = 0;
  for (let i = 0; i < nrm.count; i++) sum += nrm.getY(i);
  if (sum < 0) {
    const ind = g.getIndex().array;
    for (let i = 0; i < ind.length; i += 3) {
      const t = ind[i];
      ind[i] = ind[i + 2];
      ind[i + 2] = t;
    }
    g.getIndex().needsUpdate = true;
    g.computeVertexNormals();
  }
  return g;
}

// A pavilion roof plus the trim that makes it read at a distance: eave fascia,
// rafter tails, ridge caps along the four hips and a gilt finial on top.
function addPavilionRoof(F, o) {
  F.geo("roof_tile", hipRoofGeometry(o));
  // 檐口环的内侧面是瓦材质的背面，夜里被灯笼照成一条橙色的发光带；
  // 沿四边在檐下补一道深色压边板，从下往上看就是正常的暗檐底。
  {
    const hw2 = o.w / 2 + (o.eaveX ?? 0.6),
      hd2 = o.d / 2 + (o.eaveZ ?? 0.6),
      by2 = o.y - 0.10;
    F.box("roof_ridge", hw2 * 2 - 0.10, 0.16, 0.10, 0, by2, -hd2 + 0.05, { cast: false });
    F.box("roof_ridge", hw2 * 2 - 0.10, 0.16, 0.10, 0, by2, hd2 - 0.05, { cast: false });
    F.box("roof_ridge", 0.10, 0.16, hd2 * 2 - 0.10, -hw2 + 0.05, by2, 0, { cast: false });
    F.box("roof_ridge", 0.10, 0.16, hd2 * 2 - 0.10, hw2 - 0.05, by2, 0, { cast: false });
  }
  // 垂脊 / 戗脊: the four hips get a real cap. A bare tile bed folds along a razor
  // line at each corner, which at any distance reads as origami, not as 攒尖.
  F.geo("roof_ridge", hipRidgeGeometry(o));
  const hw = o.w / 2 + (o.eaveX ?? 0.6),
    hd = o.d / 2 + (o.eaveZ ?? 0.6),
    yE = o.y,
    yA = o.y + o.rise;
  // No eave fascia band. The tile shell is a solid surface with a real thickness,
  // so a separate board along the edge only ever poked out of it as a bar
  // silhouetted against the sky.
  // No 望板 plate here: the tile bed itself is double-sided (catalog roof_tile),
  // so its own underside already closes the pavilion. A flat board at the eave
  // level only ever stuck out of the roof as a pale plate and poked through the
  // 举折 curve wherever the bed sat low.
  // 望板: a dark board just under the eave ring, closing the roof from below.
  // Earlier attempts failed for two reasons: it was pale `timber` (a luminous flat
  // plate over the whole pavilion) and it sat level with the tile bed, so the bed
  // poked through it. The 举折 curve now rises monotonically from yE, so a plate
  // 3 cm under the ring can never be pierced ???and dark (roof_ridge, same family as
  // the tiles) is what a soffit actually looks like. Without it the double-sided
  // tile shell shows its unlit backface and every ceiling reads as a black void.
  // 望板???timber（暖木色）而不???roof_ridge：这块板只在檐下看得见，深色瓦料???
  // 没有 GI 的引擎里就是一整片死黑，抬头看亭内等于看一个洞。板仍然压在檐环以下
  // 3 cm，从外面看不到???
  // 板往下降 0.22 m、幅面放到檐口以内 2 cm：原来平齐檐口时，
  // 从正下方仰视会从板边与檐环之间的缝里看到瓦面背面被灯照亮的橙色内壁。
  F.box("timber", hw * 2 - 0.02, 0.05, hd * 2 - 0.02, 0, yE - 0.22, 0, { cast: false });
  // 宝顶: turned on a lathe ???须弥???(drum) / 宝瓶 (bulging body) / ???(bead) /
  // 刹尖 (spike). It replaced three stacked boxes, which read as a box on a stick
  // from every angle, and it is the thing that signs the roof as 攒尖.
  const fs = Math.min(1.2, Math.max(0.72, (o.w + o.d) * 0.1)),
    prof = [
      [0.0, 0.0], [0.3, 0.0], [0.33, 0.06], [0.3, 0.12], [0.18, 0.17],
      [0.15, 0.23], [0.22, 0.34], [0.24, 0.42], [0.19, 0.52], [0.11, 0.6],
      [0.08, 0.65], [0.12, 0.69], [0.1, 0.73], [0.05, 0.81], [0.026, 0.9],
      [0.0, 1.0],
    ].map((q) => new Vector2(q[0] * fs, q[1] * fs));
  F.geo("brass", new LatheGeometry(prof, 14), 0, yA - 0.03, 0, { cast: false });
}

// ---------------------------------------------------------------------------
// 水榭: an open pavilion standing in the canal, reached by a short stone step
// off the near bank. Four timber columns carry a pyramid roof with a gilt finial.
// ---------------------------------------------------------------------------
function buildWaterPavilion(t) {
  const cx = 21.4,
    cz = -13.2,
    w = 4.6,
    d = 4.6,
    hw = w / 2,
    hd = d / 2,
    F = localFrame(t, cx, 0, cz, -PI / 2);
  // stone deck on piers, just above the water line
  F.box("stone_wall", w + 0.9, 0.34, d + 0.9, 0, 0.62, 0);
  F.box("stone_paving", w + 0.7, 0.08, d + 0.7, 0, 0.83, 0);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) F.box("stone_wall", 0.5, 1.6, 0.5, (sx * w) / 2, -0.2, (sz * d) / 2);
  // 台基 with a 须弥???waist, then the timber frame stacked the way a 官式
  // pavilion actually is: ??????额枋 ???平板??????斗拱 ???挑檐?????????
  const yBase = stoneBase(F, { w: w + 0.36, d: d + 0.36, y: 0.87, h: 0.3, top: "stone_deck" });
  const colH = 2.92,
    yTop = yBase + colH; // top of the columns = underside of the architrave
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const px = sx * hw,
        pz = sz * hd;
      // 柱础: a square 柱顶???with a stepped drum under each column
      F.box("stone_kerb", 0.4, 0.16, 0.4, px, yBase + 0.08, pz, { bevel: 0.03 });
      F.box("stone_kerb", 0.3, 0.06, 0.3, px, yBase + 0.19, pz, { cast: false });
      F.box("lacquer_red", 0.3, colH, 0.3, px, yBase + 0.18 + colH / 2, pz);
    }
  // 额枋 on all four sides, 平板???above it
  for (const sz of [-1, 1]) caihuaBeam(F, { w: w, h: 0.32, d: 0.22, z: sz * hd, y: yTop + 0.16, along: "x" });
  for (const sx of [-1, 1]) caihuaBeam(F, { w: d, h: 0.32, d: 0.22, x: sx * hw, y: yTop + 0.16, along: "z" });
  for (const sz of [-1, 1]) F.box("lacquer_red", w + 0.06, 0.14, 0.3, 0, yTop + 0.39, sz * hd);
  for (const sx of [-1, 1]) F.box("lacquer_red", 0.3, 0.14, d + 0.06, sx * hw, yTop + 0.39, 0);
  // 斗拱 every ~0.92 m, facing out of each side
  const nd = Math.max(3, Math.round(w / 0.92));
  for (const sz of [-1, 1])
    for (let i = 0; i <= nd; i++) {
      const px = -hw + (w * i) / nd;
      dougong(F, { x: px, y: yTop + 0.46, z: sz * (hd + 0.02), dir: sz, s: 1, d: 0.44 });
    }
  for (const sx of [-1, 1])
    for (let i = 0; i <= nd; i++) {
      // the z-facing sets are the same unit turned a quarter turn; build them by
      // rotating the frame's boxes around the column line
      const pz = -hd + (d * i) / nd;
      dougong(F, { x: sx * (hw + 0.02), y: yTop + 0.46, z: pz, dir: 1, s: 1, d: 0.44 });
    }
  // 挑檐??? the purlin the bracket sets carry
  for (const sz of [-1, 1]) F.box("lacquer_red", w + 0.52, 0.15, 0.17, 0, yTop + 1.02, sz * (hd + 0.24));
  for (const sx of [-1, 1]) F.box("lacquer_red", 0.17, 0.15, d + 0.52, sx * (hw + 0.24), yTop + 1.02, 0);
  // 挂落 under the architrave on the two long sides
  for (const sz of [-1, 1])
    hangLuo(F, { x0: -hw + 0.16, x1: hw - 0.16, y: yTop - 0.06, z: sz * (hd - 0.04), h: 0.44 });
  // 寻杖栏杆只该在临水的南北两侧（世???±z），东西两侧必须留空给连廊登台???
  // 这里原来有三层错误叠在一起：
  //   1) 栏杆建在转了 -90° ???F 里，local z 落到世界 x ???—???于是栏杆正好横在
  //      两条连廊的落点（x=19.1 / 23.7）上，看得见的栏杆把入口挡了???
  //   2) 碰撞体却用世界坐标写???z=cz±2.64 上，即南北两???—???玩家撞到的是
  //      "没有栏杆的地???，会看见的栏杆反而能穿过去，视觉与碰撞错开 90°???
  //   3) 栏杆???y 写成 `1.17 - yBase + h`，yBase 本身就是 1.17，结果整排栏???
  //      沉到台面以下，只有碰撞体浮在半空???
  // 现在统一在一个不旋转???world-aligned ???Fr 里按台面 RY 重建???
  const Fr = localFrame(t, cx, 0, cz, 0),
    RY = 1.17;
  for (const s of [-1, 1]) {
    const rz = s * (d / 2 + 0.34);
    Fr.box("lacquer_red", w + 0.7, 0.08, 0.1, 0, RY + 0.95, rz, { cast: false });
    Fr.box("lacquer_red", w + 0.7, 0.06, 0.08, 0, RY + 0.44, rz, { cast: false });
    for (let xx = -w / 2 - 0.3; xx <= w / 2 + 0.31; xx += 1.1) {
      Fr.box("lacquer_red", 0.1, 1.04, 0.1, xx, RY + 0.52, rz, { cast: false });
      Fr.box("stone_kerb", 0.16, 0.06, 0.16, xx, RY + 1.06, rz, { cast: false });
    }
    colBox(t, cx, RY + 0.45, cz + rz, w + 0.7, 0.9, 0.14, "lacquer_red", { y0: RY });
  }
  // 条凳靠北侧栏杆，别摆在东西登台的通道???
  Fr.box("timber", w - 1.3, 0.12, 0.44, 0, RY + 0.44, -(d / 2) - 0.1);
  // roof: tiled hip with sweat-up corners. No 望板 plate: the tile bed is double
  // sided now, so the ceiling is closed by the roof itself. The old plank sat at
  // yTop+1.1 ???more than a metre ABOVE the eave line (addPavilionRoof puts the
  // eave at y-1.27*lift) and only 0.3 m wider than the wall, so it stuck out under
  // the tiles as a flat pale shelf, which is the "檐下一大片浅色平板".
  addPavilionRoof(F, { w, d, y: yTop + 1.18, rise: 1.95, lift: 0.95, sag: 0.1, n: 8, m: 14 });
  // 没有独立踏跺：东西两条连廊已经把台面???1.17 m 的廊面接平了。原来那三级
  // stoneSteps 落在世界 (20.4,-16.1)，是从南侧临水边直接走进河里的???
  // a lantern hung under the roof
  // 亭内立杆灯：挪到北侧角上。原来立???cx-0.2/cz+0.2，正好压在西连廊登台的落点上???
  // 亭内那盏：挂???*亭心**，绳接望板（望板???yTop+1.15）。原来挂在角???
  // (cx+1.5, cz-1.5)，正好落在挂落格子后面，几根横竖棂条从灯身前面穿过去???
  // 看起来就???灯笼被木头穿???。亭心没有任何构件，只有头顶那块望板???
  addLantern(t, cx, 0, cz, 1.05, true, { top: yTop + 1.15, hang: 0.6 });
  // 台明碰撞顶面必须与廊道面（y=1.17）齐平：原来???0.9，玩家从廊道踏上亭台会掉 27 cm
  colBox(t, cx, 0.585, cz, w + 0.9, 1.17, d + 0.9, "concrete", { y0: 0 });
}

// ---------------------------------------------------------------------------
// 望江??? the two-storey tower on the far quay, doubling the skyline over the
// water. Base hall, balcony, upper hall and two pagoda roofs with swept eaves.
// ---------------------------------------------------------------------------
function buildTower(t) {
  const x = 35.2,
    z = -13.0,
    w = 7.2,
    d = 6.4,
    h1 = 4.0,
    h2 = 3.3,
    F = localFrame(t, x, 0, z, PI / 2);
  // stone plinth
  F.box("stone_paving", w + 1.2, 0.36, d + 1.2, 0, 0.18, 0);
  F.box("stone_wall", w + 0.9, 0.5, d + 0.9, 0, 0.62, 0);
  // ground hall
  F.box("plaster", w, h1, d, 0, 0.86 + h1 / 2, 0);
  for (let i = 0; i <= 3; i++) F.box("timber", 0.24, h1, 0.24, -w / 2 + (i * w) / 3, 0.86 + h1 / 2, d / 2);
  for (let i = 0; i < 3; i++)
    addWindow(F, -w / 2 + (i + 0.5) * (w / 3), 3.0, w / 5, 1.5, d / 2, 1);
  // shopfront opening at the quay side
  F.box("interior_dark", 2.0, 2.3, 0.4, 0, 1.9, d / 2 - 0.2, { cast: false });
  F.box("window_paper", 1.84, 2.1, 0.03, 0, 1.85, d / 2 - 0.34, { cast: false, recv: false });
  F.box("lacquer_red", 2.4, 0.55, 0.08, 0, 3.5, d / 2 + 0.12);
  // 官式外檐: 彩画额枋 + 平板???on all four sides, right under the skirt roof
  const eaveY = 0.86 + h1;
  for (const sz of [-1, 1])
    caihuaBeam(F, { w, h: 0.34, d: 0.2, z: (sz * d) / 2, y: eaveY - 0.19, along: "x" });
  for (const sx of [-1, 1])
    caihuaBeam(F, { w: d, h: 0.34, d: 0.2, x: (sx * w) / 2, y: eaveY - 0.19, along: "z" });
  for (const sz of [-1, 1]) F.box("lacquer_red", w + 0.04, 0.12, 0.24, 0, eaveY + 0.02, (sz * d) / 2);
  for (const sx of [-1, 1]) F.box("lacquer_red", 0.24, 0.12, d + 0.04, (sx * w) / 2, eaveY + 0.02, 0);
  // balcony slab + 寻杖栏杆 (waist-high timber rail, the way a tower gallery is railed)
  F.box("timber", w + 1.0, 0.22, d + 1.0, 0, 0.86 + h1, 0);
  const bw = (w + 1.0) / 2,
    bd = (d + 1.0) / 2,
    by = 0.86 + h1 + 0.11;
  for (const sz of [-1, 1]) {
    xunZhangRail(F, { x0: -bw + 0.1, x1: bw - 0.1, z: sz * bd, y: by, h: 0.94, post: 1.05 });
    // F 旋转了 PI/2：局部 X 沿世界 Z、局部 Z 沿世界 X，碰撞盒尺寸必须对应互换，杜绝 90° 错位穿模。
    const rc = F.world(0, sz * bd);
    colBox(t, rc[0], by + 0.47, rc[1], 0.3, 0.94, (bw - 0.1) * 2, "timber_red", { y0: by });
  }
  for (const sx of [-1, 1]) {
    xunZhangRail(F, { x0: -bd + 0.1, x1: bd - 0.1, z: sx * bw, y: by, h: 0.94, post: 1.05, along: "z" });
    const rc2 = F.world(sx * bw, 0);
    colBox(t, rc2[0], by + 0.47, rc2[1], (bd - 0.1) * 2, 0.94, 0.3, "timber_red", { y0: by });
  }
  // upper hall, narrower so the balcony reads
  F.box("plaster", w - 1.4, h2, d - 1.4, 0, 0.86 + h1 + 0.11 + h2 / 2, 0);
  for (let i = 0; i < 3; i++)
    addWindow(F, -w / 2 + 0.7 + (i + 0.5) * ((w - 1.4) / 3), 0.86 + h1 + 1.5, (w - 1.4) / 3 - 0.35, 1.3, (d - 1.4) / 2, 1);
  F.box("timber", w - 1.2, 0.2, d - 1.2, 0, 0.86 + h1 + 0.2, 0);
  F.box("timber", w - 1.2, 0.22, d - 1.2, 0, 0.86 + h1 + h2 + 0.1, 0);
  // 腰檐 (skirt roof) between the floors and 顶檐 above them. The skirt wants a
  // steeper rise than a shop roof does: at rise 1.5 the whole slope hid behind
  // the balcony and only a pair of thin horns showed.
  // Eave height matters more than the rise: the eave ring is lifted by the 翼角
  // kick (1.27*lift = 0.70 m here), so with y at 0.86+h1-0.34 the ring reached
  // 5.22 m while the balcony deck top is 4.97 ???the 寻杖栏杆 was founding itself
  // on the tiles. The ring now tops out just under the deck.
  addPavilionRoof(F, { w: w - 0.3, d: d - 0.3, y: 0.86 + h1 - 0.84, rise: 1.9, lift: 0.55, sag: 0.05, n: 5, m: 12 });
  addPavilionRoof(F, { w: w - 1.1, d: d - 1.1, y: 0.86 + h1 + h2 + 0.12, rise: 2.2, lift: 0.72, sag: 0.12, n: 8, m: 14 });
  // No third tier. A 阁楼 box whose floor sits on the apex of the 顶檐 cone is
  // physically impossible ???nothing can stand on a point ???and at eye level it
  // read as a white crate dropped on the roof, with the cone spearing its floor.
  // The tower now closes with the 顶檐 + the gilt finial, like a real 楼阁.
  // lanterns on the balcony corners
  // 角上各挂一盏：原来挂在 ±1.2（大厅内侧），整个灯笼被上层厅的抹灰墙吞掉???
  // 第一???修好"是挂到阳台外???±3.55、绳接角柱柱???by+1.05 —???结果灯身???
  // by+0.13…by+0.65，而阳台寻杖栏杆的中枋正好???by+0.42???*中枋从灯身中???
  // 横穿过去**（用户截图里那盏被横杆穿了的灯就是它）。栏杆是一条连续构件，
  // 灯挂在栏杆内侧的任何高度都会被穿。改成挂到腰檐底下、栏杆平面以外：
  // 檐口???= (0.86+h1-0.84) + 1.27*0.55，灯身垂在檐下、墙外，四周只有空气???
  const skirtEave = 0.86 + h1 - 0.84 + 1.27 * 0.55;
  for (const sx of [-1, 1])
    addLantern(t, x + sx * 3.9, 0, z, 1.25, sx > 0, { top: skirtEave, hang: 0.34 });
  // 望江楼 F 旋转了 PI/2：世界 X 跨度为 d+0.9，世界 Z 跨度为 w+0.9（原先 w/d 写反造成两侧空气墙、两侧穿墙）。
  colBox(t, x, (0.86 + h1 + h2) / 2, z, d + 0.9, h1 + h2 + 0.9, w + 0.9, "concrete", { y0: 0 });
}

// ---------------------------------------------------------------------------
// 长廊: a roofed timber walk along the far bank, opening toward the water.
// ---------------------------------------------------------------------------
function buildCorridor(t) {
  // one frame for the whole run: local +x is the length (world +z), local +z is
  // the width (world +x), so every part shares the same axis as the roof
  const LEN = 17.4,
    WID = 3.2,
    F = localFrame(t, 32.4, 0, 17.3, PI / 2),
    bays = 5,
    bayW = LEN / bays,
    colH = 2.45,
    hw = WID / 2;
  const posts = [];
  for (let i = 0; i <= bays; i++) posts.push(-LEN / 2 + i * bayW);
  // ???+ 柱础
  for (const px of posts)
    for (const sz of [-1, 1]) {
      F.box("stone_kerb", 0.36, 0.14, 0.36, px, 0.07, sz * (hw - 0.12), { bevel: 0.02 });
      F.box("lacquer_red", 0.24, colH, 0.24, px, 0.14 + colH / 2, sz * (hw - 0.12));
    }
  // 彩画额枋 + 平板???along both long sides
  for (const sz of [-1, 1]) {
    caihuaBeam(F, { w: LEN + 0.3, h: 0.3, d: 0.18, z: sz * (hw - 0.12), y: colH - 0.15, along: "x" });
    F.box("lacquer_red", LEN + 0.3, 0.11, 0.22, 0, colH + 0.05, sz * (hw - 0.12));
  }
  for (const sx of [-1, 1])
    caihuaBeam(F, { w: WID, h: 0.3, d: 0.18, x: sx * (LEN / 2), y: colH - 0.15, along: "z" });
  // 斗拱 row on both long sides, then 挑檐???
  const nd = Math.round(LEN / 0.87);
  for (const sz of [-1, 1])
    for (let i = 0; i <= nd; i++)
      dougong(F, { x: -LEN / 2 + (LEN * i) / nd, y: colH + 0.12, z: sz * (hw - 0.1), dir: sz, s: 0.92, d: 0.4 });
  for (const sz of [-1, 1]) F.box("lacquer_red", LEN + 0.44, 0.14, 0.16, 0, colH + 0.66, sz * (hw + 0.14));
  // 挂落 between the posts + 寻杖栏杆 along the water side only, so the street
  // side stays open to walk through
  for (let i = 0; i < bays; i++) {
    const x0 = posts[i] + 0.14,
      x1 = posts[i + 1] - 0.14;
    hangLuo(F, { x0, x1, y: colH - 0.3, z: -(hw - 0.1), h: 0.38 });
  }
  xunZhangRail(F, { x0: -LEN / 2 + 0.1, x1: LEN / 2 - 0.1, z: -(hw - 0.1), y: 0, h: 0.86, post: bayW / 2 });
  // 东岸长廊临水栏杆碰撞已由下方 colBox(30.95, ..., 0.16, 0.9, 17.2) 精确注册；
  // 原先此处误把 LEN(17.2) 填进世界 X 宽，导致一道 17m 空气墙横穿整条运河，现已删除并补齐街侧 6 根廊柱碰撞。
  for (const px of posts) {
    const pc = F.world(px, hw - 0.12);
    colBox(t, pc[0], colH / 2, pc[1], 0.36, colH, 0.36, "lacquer_red", { y0: 0 });
  }
  // bench facing the water
  F.box("timber", LEN - 0.6, 0.12, 0.46, 0, 0.55, -(hw - 0.5));
  for (let i = 0; i <= bays; i++) F.box("timber", 0.14, 0.5, 0.14, posts[i] * 0.92, 0.27, -(hw - 0.5), { cast: false });
  // continuous tiled roof sitting on the bracket sets. No 望板 plate: the tile bed
  // is double sided, so the ceiling is already closed ???and the old plank at
  // colH+0.70 stood 0.4 m above the eave line and poked out past the tiles as a
  // flat board, which is what made the arcade roof look like a plate on a stick.
  // lift 归零：起翘在山面端头会把瓦面推成一个尖角，
  // 廊下仰头看就是一片斜插的板。廊棚本来就该是平檐。
  // 廊棚两端的山面原来用 plaster_stained，从廊下仰视是一块发白的三角板；
  // 换 timber，读作木板封山。
  addRoof(F, { w: LEN + 0.5, d: WID + 0.5, y: colH + 0.78, rise: 1.85, inset: 0.3, lift: 0, sag: 0.08, seed: 3, gableMat: 'timber' });

  // 碰撞：只给临水一侧的寻杖栏杆一根细条。这里原来是一整块实心
  // `colBox(32.4, 1.5, 17.3, 3.4, 3.0, 17.4)` —???3.4 × 17.4 m 的地面到 3 m 高全???
  // 实心，玩家从街市侧根本进不来；可里面的长凳、临水栏杆、连"街市侧留空给???
  // 穿行"的注释都说明它该是能进去坐的。实心块和设计意图正好相反???
  // local +z 是街市内侧（world +x），local -z 是临水侧（world x = 32.4 - 1.48）???
  colBox(t, 30.95, 0.45, 17.3, 0.16, 0.9, 17.2, "lacquer_red", { y0: 0 });
}

// ---------------------------------------------------------------------------
// 石台: the raised terrace at the east end of the bridge. Low enough to walk up,
// ringed by a stone balustrade that frames the canal on the extraction side.
// ---------------------------------------------------------------------------
function buildTerrace(t) {
  const x0 = 30.4,
    x1 = 37.4,
    z0 = 4.6,
    z1 = 13.6,
    h = 0.34;
  t.slab("stone_paving", x0, 0, z0, x1, h, z1, { bevel: 0.04 });
  t.slab("stone_kerb", x0 - 0.12, 0, z0 - 0.12, x1 + 0.12, h + 0.02, z0, {});
  // steps down to the bridge on the west side: two treads, each set back and up.
  // The old pair of slabs was nested the wrong way round, so the outer slab was
  // buried inside the inner one and the stair read as one crude 0.34 m face.
  const sdz = z1 - z0 - 3.2,
    sdc = (z0 + z1) / 2;
  for (let i = 0; i < 2; i++) {
    const xa = x0 - 0.72 + i * 0.36,
      yt = 0.16 + (i + 1) * 0.09;
    t.slab("stone_paving", xa, 0, z0 + 1.6, xa + 0.36, yt, z1 - 1.6, {});
    // 滴水???nosing: a proud strip on the tread edge, so the riser catches a
    // highlight instead of being a flat band with no material read
    t.box("stone_kerb", 0.11, 0.055, sdz, xa + 0.035, yt + 0.005, sdc, { bevel: 0.01 });
  }
  // balustrade: posts + rails along the canal edge and the far side
  for (let x = x0; x <= x1 + 0.01; x += 1.75) {
    t.box("stone_kerb", 0.3, 1.0, 0.3, x, h + 0.5, z0 + 0.15);
    t.box("stone_kerb", 0.26, 0.9, 0.26, x, h + 0.45, z1 - 0.15);
    // 柱头 caps
    t.box("stone_kerb", 0.4, 0.06, 0.4, x, h + 1.03, z0 + 0.15);
    t.box("stone_kerb", 0.22, 0.06, 0.22, x, h + 1.09, z0 + 0.15);
    t.box("stone_kerb", 0.36, 0.06, 0.36, x, h + 0.93, z1 - 0.15);
    t.box("stone_kerb", 0.2, 0.06, 0.2, x, h + 0.99, z1 - 0.15);
  }
  for (let z = z0 + 1.75; z < z1; z += 1.75) {
    t.box("stone_kerb", 0.28, 0.95, 0.28, x1 - 0.15, h + 0.47, z);
    t.box("stone_kerb", 0.38, 0.06, 0.38, x1 - 0.15, h + 0.98, z);
    t.box("stone_kerb", 0.2, 0.06, 0.2, x1 - 0.15, h + 1.04, z);
  }
  for (const [y, thick] of [
    [h + 0.92, 0.16],
    [h + 0.52, 0.1],
  ]) {
    t.box("stone_kerb", x1 - x0 + 0.3, thick, 0.16, (x0 + x1) / 2, y, z0 + 0.15);
    t.box("stone_kerb", x1 - x0 + 0.3, thick, 0.16, (x0 + x1) / 2, y, z1 - 0.15);
    t.box("stone_kerb", 0.16, thick, z1 - z0, x1 - 0.15, y, (z0 + z1) / 2);
  }
  // a pair of lantern posts at the bridge landing. The comment promised posts but
  // there were none ???the lanterns hung off nothing, so give them a real post with
  // a short cross arm and hang the lantern under it.
  for (const dz of [1.2, 6.0]) {
    t.cyl("timber", 0.075, 2.9, x0 + 1.0, 1.45, z0 + dz, { seg: 7 });
    t.box("timber", 0.86, 0.08, 0.08, x0 + 0.66, 2.9, z0 + dz, { cast: false });
    addLantern(t, x0 + 0.36, 0, z0 + dz, 1.05, dz < 2, { top: 2.9 });
    colBox(t, x0 + 1.0, 1.45, z0 + dz, 0.24, 2.9, 0.24, "timber", { y0: 0 });
  }
  colBox(t, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, x1 - x0, h, z1 - z0, "concrete", { y0: 0 });
  // 补齐石台三面石栏杆实体碰撞（北侧 z0、南侧 z1、东侧 x1），保留西侧下桥台阶畅通，杜绝穿栏杆。
  colBox(t, (x0 + x1) / 2, h + 0.52, z0 + 0.15, x1 - x0 + 0.2, 1.05, 0.3, "stone_kerb", { y0: h });
  colBox(t, (x0 + x1) / 2, h + 0.52, z1 - 0.15, x1 - x0 + 0.2, 1.05, 0.3, "stone_kerb", { y0: h });
  colBox(t, x1 - 0.15, h + 0.52, (z0 + z1) / 2, 0.3, 1.05, z1 - z0, "stone_kerb", { y0: h });
}


// 马头? the stepped white gable that separates neighbouring shop houses. Rising
// in three runs above the tile line, it is the silhouette that makes a Jiangnan
// street read as one at a glance.
function addHorseHeadGable(t, x, zc, d, hEave, rise, stained) {
  const wall = stained ? "plaster_stained" : "plaster";
  for (let k = 0; k < 3; k++) {
    const f = k / 3,
      hh = hEave + rise * (1 - f * 0.72),
      dz = d * (1 - f * 0.42);
    t.box(wall, 0.46, hh, dz, x, hh / 2, zc, { cast: true });
    // tile coping: a dark cap that turns a white blob into a silhouette
    t.box("roof_ridge", 0.66, 0.15, dz + 0.08, x, hh + 0.07, zc, { cast: false });
    t.box("roof_ridge", 0.58, 0.1, dz + 0.02, x, hh + 0.17, zc, { cast: false });
  }
}


// ---------------------------------------------------------------------------
// lantern light pool: an additive radial decal on the ground. A real point light
// alone leaves stone looking flat because the falloff is broad and the paving is
// glossy; this carries the warm core so each lamp reads as a pool of firelight.
// ---------------------------------------------------------------------------
let SPILL_TEX = null;
function spillTexture() {
  if (SPILL_TEX) return SPILL_TEX;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d"),
    grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0.0, "rgba(255,214,150,0.95)");
  grad.addColorStop(0.28, "rgba(255,168,84,0.55)");
  grad.addColorStop(0.62, "rgba(232,120,52,0.16)");
  grad.addColorStop(1.0, "rgba(200,90,40,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  SPILL_TEX = new CanvasTexture(c);
  SPILL_TEX.colorSpace = SRGBColorSpace;
  SPILL_TEX.magFilter = LinearMipmapLinearFilter;
  return SPILL_TEX;
}

// 光晕面片原来每张一个材质（透明度各不相同）→ 50 个 draw call。
// 按透明度分 3 档共享材质，静态批次就能把它们合成 3 个网格。
function spillMaterial(t, opacity) {
  const o = opacity ?? 0.42;
  const key = "__spillMat_" + o.toFixed(2);
  if (!t[key]) {
    const m = new (t.THREE.MeshBasicMaterial)({
      map: spillTexture(),
      transparent: true,
      opacity: o,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: true,
    });
    m.name = "lantern_spill";
    t[key] = m;
  }
  return t[key];
}

function addSpill(t, x, z, r, opacity) {
  const m = spillMaterial(t, opacity);
  const mesh = createMesh(new PlaneGeometry(r * 2, r * 2), m, { cast: false, recv: false });
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.018 + Math.random() * 0.004, z);
  mesh.renderOrder = 3;
  (t.staticRoot || t.dynRoot).add(mesh);
  return mesh;
}

// ---------------------------------------------------------------------------
// Street haze: a handful of soft billboard sheets lying across the lane. The
// canal already gets drifting mist from the backdrop, but the lane itself kept
// reading as a clean studio floor; these cheap quads put the far end of the
// street behind a breath of river fog and hide the hard edges of distant roofs.
let MIST_TEX = null;
function mistTexture() {
  if (MIST_TEX) return MIST_TEX;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d"),
    grad = g.createRadialGradient(128, 64, 0, 128, 64, 126);
  grad.addColorStop(0.0, "rgba(196,214,230,0.85)");
  grad.addColorStop(0.45, "rgba(176,198,220,0.42)");
  grad.addColorStop(0.78, "rgba(160,186,210,0.12)");
  grad.addColorStop(1.0, "rgba(150,180,205,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 128);
  MIST_TEX = new CanvasTexture(c);
  MIST_TEX.colorSpace = SRGBColorSpace;
  MIST_TEX.magFilter = LinearMipmapLinearFilter;
  return MIST_TEX;
}

function buildStreetMist(t) {
  const spots = [
    [-26, 6.0, 9, 0.10],
    [-18, 5.2, 11, 0.12],
    [-9, 5.0, 13, 0.10],
    [1.5, 5.4, 12, 0.09],
    [8.6, 5.8, 10, 0.11],
    [13.4, 4.6, 8, 0.10],
    [-30, 3.0, 7, 0.13],
  ];
  for (const [x, z, w, op] of spots) {
    // 共享材质（同雾气压同一档），7 张雾片才能并进静态批次
    const key = "__mistMat_" + op.toFixed(2);
    if (!t[key]) {
      const m = new (t.THREE.MeshBasicMaterial)({
        map: mistTexture(),
        transparent: true,
        opacity: op,
        depthWrite: false,
        toneMapped: true,
        side: 2,
      });
      m.name = "street_mist";
      t[key] = m;
    }
    const mesh = createMesh(new PlaneGeometry(w + 8, 5.2), t[key], { cast: false, recv: false });
    mesh.position.set(x, 2.1, z);
    mesh.renderOrder = 4;
    (t.staticRoot || t.dynRoot).add(mesh);
  }
}

// t.col takes two opposite corners. Wrap it so the rest of this file can keep
// thinking in centre + size, which is how the geometry is authored.
function colBox(t, x, y, z, w, h, d, surface = "concrete", opts = {}) {
  return t["col"](x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, surface, opts);
}

function* craftTownProps(t) {
  // banner flags: cheap vertical colour that breaks up the long empty lane
  const flags = [
    [-24.5, 2.4, 0],
    [-15.0, 8.2, 1],
    [-4.0, 2.0, 0],
    [6.0, 11.4, 1],
    [11.6, 4.2, 0],
  ];
  for (let i = 0; i < flags.length; i++) {
    const [x, z, alt] = flags[i];
    t.cyl("timber", 0.075, 4.4, x, 2.2, z, { seg: 8 });
    t.box("timber", 0.07, 0.07, 0.86, x, 4.1, z + 0.43, { cast: true });
    t.box(alt ? "lacquer_red" : "paint_orange", 0.035, 1.55, 0.6, x, 3.24, z + 0.66, { cast: false });
    // 布幡正面贴一张写字贴图：整条街的"信息量"全靠招牌。
    const bm = createMesh(new PlaneGeometry(0.58, 1.5), bannerMaterial(t, BANNER_CHARS[i % BANNER_CHARS.length], alt), {
      cast: false,
      recv: false,
    });
    bm.position.set(x - 0.025, 3.24, z + 0.665);
    bm.rotation.y = -Math.PI / 2;
    t.staticRoot.add(bm);
    t.box("roof_ridge", 0.05, 0.06, 0.66, x, 4.05, z + 0.66, { cast: false });
    t.box("roof_ridge", 0.05, 0.5, 0.16, x, 2.28, z + 0.66, { cast: false });
    colBox(t, x, 1.1, z, 0.24, 2.2, 0.24, "concrete");
    yield;
  }

  // a stone well under the old wall
  const wx = -6.4,
    wz = 15.4;
  t.cyl("stone_kerb", 0.82, 0.86, wx, 0.43, wz, { seg: 14 });
  t.cyl("steel_dark", 0.7, 0.05, wx, 0.87, wz, { seg: 14 });
  for (const sx of [-1, 1]) t.box("timber", 0.12, 1.9, 0.12, wx + sx * 0.72, 1.5, wz - 0.6, { cast: true });
  t.box("roof_tile", 1.9, 0.12, 0.95, wx, 2.5, wz - 0.6, { cast: true });
  t.box("timber", 1.5, 0.07, 0.07, wx, 2.2, wz - 0.6, { cast: false });
  colBox(t, wx, 0.5, wz, 1.7, 1.0, 1.7, "concrete");
  yield;

  // planters with clipped shrubs, flanking the lane
  const pots = [
    [-19.0, 1.6],
    [-2.2, 16.4],
    [8.4, 1.8],
    [13.0, 17.0],
  ];
  for (let pi = 0; pi < pots.length; pi++) {
    const [x, z] = pots[pi];
    t.box("stone_kerb", 1.05, 0.62, 1.05, x, 0.31, z, { cast: true });
    // a soil pan inside the rim, then the shrub: two stacked green boxes read as
    // a cube, so the clump is built from cones with leaf cards breaking the line
    t.box("soil_bed", 0.92, 0.09, 0.92, x, 0.65, z, { cast: false });
    plantClump(t, x, 0.68, z, 0.92, pi * 1.7);
    colBox(t, x, 0.5, z, 1.1, 1.0, 1.1, "concrete");
    yield;
  }
  buildBankDressing(t);
  yield;
}

// =============================================================================
// planting dressing: shrubs in pots, earth heaps and weeds along the banks.
// Everything is deterministic (angles derive from the position), so the level
// builds the same way on every load.
// =============================================================================
function plantClump(t, x, y, z, w, spin) {
  // a clipped box shrub: wide and squat, three tiers so the profile rolls over
  // the rim instead of standing up as a cone, in two greens so the one cold key
  // light still gives it volume
  const layers = [
    ["shrub_leaf_dark", 1.12, 0.2, 0.0],
    ["shrub_leaf", 0.95, 0.2, 0.16],
    ["shrub_leaf", 0.68, 0.19, 0.31],
  ];
  for (const [m, k, hh, off] of layers) {
    const r = (w / 2) * k;
    t.cyl(m, r, hh, x, y + off + hh / 2, z, { seg: 10, rTop: r * 0.8 });
  }
  // leaf cards around the shoulder, angled down, so the top edge is broken up
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + spin,
      r = w * 0.34;
    t.box(
      "shrub_leaf",
      0.26 + (i % 3) * 0.05,
      0.05,
      0.13,
      x + Math.cos(a) * r,
      y + 0.28 + (i % 2) * 0.06,
      z + Math.sin(a) * r,
      { r: [0.26 + (i % 3) * 0.07, a, 0], cast: false },
    );
  }
}

function buildBankDressing(t) {
  // earth heaps where the paving meets the banks: soil shoved up against the
  // plinth over the years, with weeds holding it together.
  const heaps = [
    [14.85, -8.6, 0.92],
    [14.7, 12.6, 0.72],
    [-21.5, -5.72, 0.8],
    [-33.2, 15.4, 0.62],
    [31.3, -13.2, 0.78],
    [33.9, 18.9, 0.66],
    [-11.4, -5.5, 0.7],
    [3.2, 15.2, 0.64],
  ];
  for (const [x, z, r] of heaps) {
    t.cyl("soil_bed", r, 0.24, x, 0.12, z, { seg: 11, rTop: r * 0.54 });
    t.cyl("soil_bed", r * 0.62, 0.15, x + r * 0.22, 0.26, z - r * 0.16, {
      seg: 9,
      rTop: r * 0.28,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + x * 0.31 + z * 0.17,
        rr = r * 0.34;
      t.box(
        "shrub_leaf_dark",
        0.16,
        0.26 + (i % 3) * 0.08,
        0.05,
        x + Math.cos(a) * rr,
        0.32,
        z + Math.sin(a) * rr,
        { r: [0.18, a, 0.1 * (i % 2 ? 1 : -1)], cast: false },
      );
    }
  }
}


// =============================================================================
// 朱漆木栏?the long red rails along the water in every Jiangnan canal photo.
// Runs along the near quay edge, with stone kerbs and lantern posts breaking it
// every few bays.
// =============================================================================
function buildRedRailing(t) {
  // 岸沿朱漆栏杆：水榭连廊在 z=-13.2 上岸，这一段必须断开???
  // 原来 bays 是连续的两段，第一???[-26.5,-6.2] 正好横过连廊落点，而它???
  // colBox ???1.2 m 高的整条???—???玩家走上斜面就被这道"看得见的栏杆???
  // 看不见的???顶回来，这就???根本没连接好、进不去"???
  const bays = [
    [-26.5, -14.45],
    [-11.95, -6.2],
    [10.4, 26.4],
  ];
  for (const [z0, z1] of bays) {
    const x = 16.05;
    const len = z1 - z0,
      n = Math.max(2, Math.round(len / 1.9));
    // top and bottom rails follow the quay in long sticks
    for (let i = 0; i < n; i++) {
      const za = z0 + (i * len) / n,
        zb = z0 + ((i + 1) * len) / n,
        zc = (za + zb) / 2,
        w = zb - za - 0.16;
      t.box("lacquer_red", 0.11, 0.1, w, x, 1.02, zc, { cast: false });
      t.box("lacquer_red", 0.09, 0.07, w, x, 0.44, zc, { cast: false });
      // three balusters per bay
      for (let k = 1; k <= 3; k++) {
        const zz = za + ((zb - za) * k) / 4;
        t.box("lacquer_red", 0.055, 0.56, 0.055, x, 0.72, zz, { cast: false });
      }
    }
    // newel posts
    for (let i = 0; i <= n; i++) {
      const z = z0 + (i * len) / n;
      t.box("stone_kerb", 0.26, 0.22, 0.26, x, 0.11, z, { cast: false });
      t.box("lacquer_red", 0.14, 1.06, 0.14, x, 0.62, z, { cast: false });
      // ?ͷ: a stepped cap. It used to be one flat 7 cm slab, which vanished at
      // any distance and left the posts looking cut off.
      t.box("roof_ridge", 0.22, 0.05, 0.22, x, 1.17, z, { cast: false });
      t.box("roof_ridge", 0.15, 0.05, 0.15, x, 1.22, z, { cast: false });
      t.box("roof_ridge", 0.08, 0.05, 0.08, x, 1.27, z, { cast: false });
    }
    // 栏杆碰撞：整条 bay 用一条薄壁（0.30 m 厚）。0.24 时 moveCapsule 每步 0.1 m
    // 能擦着过去，实测玩家直接穿过朱漆栏杆掉进运河。
    colBox(t, x, 0.90, (z0 + z1) / 2, 0.30, 1.80, len, 'lacquer_red', { y0: 0 });
  }
}


// the canal must read as a bend, not as a strip of open sea: cap both ends with
// a dark embankment and a roofline so the eye stops inside the town.
function buildCanalEnds(t) {
  for (const zEnd of [-46.5, 46.5]) {
    const dir = zEnd < 0 ? -1 : 1;
    t.box("stone_wall", 15.4, 3.2, 2.6, 23.4, 1.6, zEnd, { cast: true, recv: true });
    // plinth: sinks to the canal bed so the bank grows out of the water (grounded stone_wall)
    t.box("stone_wall", 15.9, 3.0, 3.1, 23.4, -1.0, zEnd, { cast: false, recv: true });
    t.box("stone_paving", 15.9, 0.16, 3.4, 23.4, 3.28, zEnd, { cast: false, recv: true });
    // three steps down to the water on the town side
    for (let k = 0; k < 3; k++) {
      t.box("stone_kerb", 4.2, 0.2, 0.7, 20.2, 2.9 - k * 0.22, zEnd - dir * (1.6 + k * 0.62), { cast: false, recv: true });
    }
    // ferry lanterns: the cross arm has to cantilever off the post, otherwise the
    // lantern hangs straight through the post it was meant to hang from
    for (const lx of [17.6, 29.2]) {
      t.box("timber", 0.16, 2.6, 0.16, lx, 4.5, zEnd - dir * 1.2, { cast: true });
      t.box("lacquer_red", 0.56, 0.07, 0.07, lx + 0.28, 5.72, zEnd - dir * 1.2, { cast: false });
      addLantern(t, lx + 0.46, 0, zEnd - dir * 1.2, 0.85, true, { top: 5.75 });
    }
    t.box("timber", 14.6, 0.5, 2.9, 23.4, 3.35, zEnd, { cast: false });
    // 木板缝：整块 15 m 的木甲板在远处是一块橙色平板，加一排板缝才读得出是木铺装
    for (let g = 0; g < 26; g++) {
      t.box("interior_dark", 0.028, 0.02, 2.9, 16.34 + g * 0.56, 3.605, zEnd, { cast: false });
    }
    // 码头正面的壁柱：5 m 高的素混凝土墙是整片空白，加几道竖线才有尺度。
    // 注意朝向——墙面朝镇子一侧（zEnd - dir*1.3），写在 +dir 侧会贴到背面去。
    for (const px of [15.6, 19.2, 22.8, 26.4, 30.0]) {
      t.box("stone_kerb", 0.34, 3.04, 0.12, px, 1.62, zEnd - dir * 1.30, { cast: false });
    }
    // 水线：贴真实水面（seaY=-1.6）上方一圈深色湿石压脚，彻底消除码头基座生硬插入水面的割裂感
    t.box("interior_dark", 15.95, 0.42, 0.12, 23.4, -1.42, zEnd - dir * 1.56, { cast: false });
    // 远景小屋：原来是一块 3.5×3.2 的平瓦片扣在盒子上，从水面看就是一块浮板。
    // 改成台基 + 真坡顶（addRoof），屋脊压在墙顶，出檐也按小镇尺度收窄。
    for (let i = 0; i < 5; i++) {
      const bx = 17.5 + i * 3.1,
        bh = 3.4 + ((i * 37) % 11) * 0.28,
        bz = zEnd + dir * (3.4 + (i % 2) * 1.2);
      t.box("stone_kerb", 3.2, 0.3, 3.0, bx, 0.15, bz, { cast: false });
      t.box("plaster_stained", 3.0, bh, 2.8, bx, 0.3 + bh / 2, bz, { cast: false });
      const vf = localFrame(t, bx, 0, bz, 0);
      addRoof(vf, {
        w: 3.0,
        d: 2.8,
        y: 0.3 + bh,
        rise: 0.95,
        inset: 0.22,
        lift: 0.22,
        sag: 0.04,
        seed: i * 1.7,
        eaveX: 0.34,
        eaveZ: 0.34,
      });
      // 门窗：小屋是 3×2.8 的 plaster 盒子，从码头看就是一排没开洞的墙。
      // 朝码头的一面是局部 z = -dir*1.4（dir 是码头朝向），跟着码头方向定正负。
      {
        const f = -dir,
          zz = f * 1.4;
        vf.box("stone_paving", 1.1, 0.2, 0.4, -0.75, 0.4, zz + f * 0.12, { cast: false });
        vf.box("timber", 1.0, 1.95, 0.1, -0.75, 0.3 + 0.98, zz + f * 0.02, { cast: false });
        vf.box("interior_dark", 0.86, 1.8, 0.05, -0.75, 0.3 + 0.92, zz + f * 0.08, { cast: false, recv: false });
        vf.box("timber", 1.1, 0.12, 0.14, -0.75, 0.3 + 2.0, zz + f * 0.04, { cast: false });
        addWindow(vf, 0.75, 0.3 + Math.min(1.5, bh * 0.55), 0.85, 0.9, zz, f);
      }
    }
    // 码头面碰撞必须和木板面齐平：木板???`t.box(..., 0.5, ..., y=3.35)`，即
    // 3.1???.6；原???colBox 顶面只到 3.2，玩家站上去会陷进板???40 cm???
    colBox(t, 23.4, 3.35, zEnd, 15.4, 0.5, 2.9, "timber", { y0: 3.1 });
  }
}

// 建城分步表：[进度标签, 构建函数]。顺序与原 craftTown 的调用顺序一致。
// createLevel 会逐段 await（每段之间把主线程让给浏览器重绘），
// 原来是一次同步调用把所有片区全建完，主线程被钉死好几秒——
// 启动屏上的动画、时钟、进度条和左边的奶蛙半身像就跟着一起冻住。
const TOWN_STEPS = [
  ["街巷", buildStreet],
  ["集市", buildMarketHall],
  ["运河", buildCanal],
  ["栏杆", buildRedRailing],
  ["码头", buildCanalEnds],
  ["石桥", buildBridge],
  ["牌坊", buildGate],
  ["远景村", buildFarTown],
  ["水榭", buildWaterPavilion],
  ["水榭栈道", buildPavilionWalk],
  ["望江楼", buildTower],
  ["长廊", buildCorridor],
  ["石台", buildTerrace],
  ["灯", buildLamps],
  ["街面道具", craftTownProps],
];

export { TOWN_STEPS };

export function craftTown(t) {
  const town = new Group();
  town.name = "water-town";
  t.staticRoot.add(town);
  const before = t.staticRoot.children.length;

  // 兼容旧调用：TOWN_STEPS 里部分条目是生成器（buildStreet / craftTownProps），
  // 这里同步把它们抽干；createLevel 走的是逐段 await 的异步驱动。
  for (const [, fn] of TOWN_STEPS) {
    const r = fn(t);
    if (r && typeof r.next === "function") while (!r.next().done) {}
  }

  // anything the builders parented straight onto staticRoot stays there; the
  // frame groups are collected under `town` for tidiness
  return {
    town,
    added: t.staticRoot.children.length - before,
  };
}

// ---------------------------------------------------------------------------
// street: two rows of shop houses facing each other across a stone lane
// ---------------------------------------------------------------------------
function* buildStreet(t) {
  const north = [
    { x: -31.0, w: 5.4, d: 6.2, floors: 2, h1: 3.4 },
    { x: -24.6, w: 6.0, d: 6.8, floors: 3, h1: 3.7 },
    { x: -17.6, w: 6.2, d: 6.0, floors: 2, h1: 3.3, stained: 1 },
    { x: -10.4, w: 6.6, d: 7.0, floors: 2, h1: 3.6 },
    { x: -3.0, w: 6.0, d: 6.4, floors: 3, h1: 3.5 },
    { x: 4.0, w: 6.2, d: 6.6, floors: 2, h1: 3.4, stained: 1 },
    { x: 10.8, w: 5.6, d: 6.0, floors: 2, h1: 3.2 },
  ];
  for (let i = 0; i < north.length; i++) {
    shopHouse(t, { ...north[i], z: -9.6, facing: 1, seed: 11 + i * 17 });
    yield; // 一间铺子建完，把主线程还给启动屏
  }

  const south = [
    { x: -32.0, w: 5.0, d: 5.8, floors: 2, h1: 3.3, stained: 1 },
    { x: -25.8, w: 5.8, d: 6.4, floors: 2, h1: 3.5 },
    { x: -18.8, w: 6.4, d: 6.2, floors: 2, h1: 3.4 },
    { x: -11.2, w: 6.0, d: 6.8, floors: 3, h1: 3.6 },
    { x: -3.8, w: 6.2, d: 6.2, floors: 2, h1: 3.3, stained: 1 },
    { x: 3.2, w: 6.0, d: 6.4, floors: 2, h1: 3.4 },
    { x: 10.2, w: 5.2, d: 5.8, floors: 2, h1: 3.1, stained: 1 },
  ];
  for (let i = 0; i < south.length; i++) {
    shopHouse(t, { ...south[i], z: 19.6, facing: -1, seed: 41 + i * 23 });
    yield;
  }

  // stepped gables at every party wall: the street's skyline
  for (const row of [
    { list: north, z: -9.6, f: 1 },
    { list: south, z: 19.6, f: -1 },
  ])
    for (let i = 0; i < row.list.length - 1; i++) {
      const a = row.list[i],
        b = row.list[i + 1],
        hA = (a.h1 ?? 3.4) + ((a.floors ?? 2) - 1) * 2.62,
        hB = (b.h1 ?? 3.4) + ((b.floors ?? 2) - 1) * 2.62;
      addHorseHeadGable(t, (a.x + a.w / 2 + b.x - b.w / 2) / 2 + 0.02, row.z, Math.max(a.d, b.d) * 0.92, Math.max(hA, hB), 0.95, i % 3 === 1);
      yield;
    }

  // kerbs along the lane
  for (const z of [-6.3, 16.3]) t.slab("stone_kerb", -40, 0, z - 0.16, 16, 0.14, z + 0.16, { bevel: 0.02 });
  // a shallow step along one side, for the rain to catch
  t.slab("stone_wall", -40, 0, 16.6, 16, 0.1, 17.2, { bevel: 0.01 });

  // ---- quay parapets ---------------------------------------------------
  // The canal was walk-in: step off either bank and the capsule settles on the
  // water plane at seaY and wades the whole cut (probe: 31.2 -> 16.8 at y=-1.6).
  // The east quay carried only a 0.14 m kerb (inside the 0.42 step tolerance)
  // and the west railing stopped either side of the bridge, so both sides were
  // open at the water. Low stone parapets close the gaps and give the quay the
  // edge it was missing visually.
  const qy = 0.56,
    qw = 0.42;
  for (const [z0, z1] of [
    [-30, -2.9],
    [4.7, 30],
  ]) {
    const zc = (z0 + z1) / 2,
      zd = z1 - z0;
    t.box("stone_wall", qw, qy, zd, 30.05, 0.22 + qy / 2, zc, { bevel: 0.01 });
    t.box("stone_paving", qw + 0.18, 0.13, zd, 30.05, 0.22 + qy + 0.065, zc, { bevel: 0.02 });
    colBox(t, 30.05, 0.22 + qy / 2, zc, qw, qy, zd, "stone_wall", { y0: 0.22 });
  }
  for (const [z0, z1] of [
    [-6.2, -2.9],
    [4.7, 10.4],
  ]) {
    const zc = (z0 + z1) / 2,
      zd = z1 - z0;
    t.box("stone_wall", qw, qy, zd, 16.0, qy / 2, zc, { bevel: 0.01 });
    t.box("stone_paving", qw + 0.18, 0.13, zd, 16.0, qy + 0.065, zc, { bevel: 0.02 });
    colBox(t, 16.0, qy / 2, zc, qw, qy, zd, "stone_wall", { y0: 0 });
  }

  // ---- lane terminus ---------------------------------------------------
  // The lane used to run west to the world bound (x=-40) with nothing there:
  // the capsule walked 54 m past the spawn and off the paving into the void,
  // because the boundary existed only as a number in WORLD_BOUNDS. The street
  // now ends in a courtyard wall with a tiled coping and a blind gate, so the
  // limit is something you can see and lean on.
  const ex = -39.6,
    ez0 = -14.4,
    ez1 = 19.0,
    ezc = (ez0 + ez1) / 2,
    ezd = ez1 - ez0;
  t.box("stone_wall", 0.6, 3.0, ezd, ex, 1.5, ezc, { bevel: 0.01 });
  t.box("stone_paving", 0.94, 0.16, ezd, ex, 3.08, ezc, { bevel: 0.02 });
  t.box("roof_tile", 1.14, 0.12, ezd + 0.2, ex, 3.22, ezc, { bevel: 0.01 });
  // blind gate: a timber door recessed into the street face, clear of the
  // freestanding paifang at x=-37.2 (buildGate), whose opening spans z 0.9..9.5
  t.box("timber", 0.1, 2.3, 1.7, ex + 0.33, 1.15, -2.2, { bevel: 0.01 });
  t.box("lacquer_red", 0.06, 0.12, 1.9, ex + 0.38, 2.42, -2.2, { bevel: 0.01 });
  for (const sz of [-1, 1])
    t.box("stone_paving", 0.5, 0.34, 0.34, ex + 0.55, 0.17, -2.2 + sz * 1.05, { bevel: 0.02 });
  // stone bench and a planter, so the terminus reads as a lived-in corner
  t.box("stone_paving", 0.7, 0.36, 2.4, ex + 0.9, 0.18, -5.0, { bevel: 0.02 });
  t.cyl("stone_kerb", 0.46, 0.62, ex + 1.2, 0.31, 13.4, { seg: 12, rTop: 0.38 });
  colBox(t, ex, 1.5, ezc, 0.6, 3.0, ezd, "stone_wall", { y0: 0 });
}

// ---------------------------------------------------------------------------
// market hall over objective B: a timber colonnade with a tiled roof
// ---------------------------------------------------------------------------
function buildMarketHall(t) {
  const x0 = -1.0,
    x1 = 12.4,
    z0 = -30,
    z1 = -11.4,
    cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2,
    eave = 5.6,
    ridge = 7.6,
    w = x1 - x0,
    d = z1 - z0;
  // raised stone floor + 实体踏步碰撞（0.14m 低于 0.38m 抬腿高度，玩家/友军/B灯塔平稳落脚不陷地）
  t.slab("stone_paving", x0 - 0.6, 0, z0 - 0.6, x1 + 0.6, 0.14, z1 + 0.6, { bevel: 0.02 });
  colBox(t, cx, 0.07, cz, w + 1.2, 0.14, d + 1.2, "stone_paving", { y0: 0 });
  // rows of columns along both long sides, plus interior columns
  for (let i = 0; i <= 4; i++) {
    const z = z0 + 0.9 + (i / 4) * (d - 1.8);
    for (const x of [x0 + 0.35, cx, x1 - 0.35]) {
      t.box("stone_wall", 0.46, 0.38, 0.46, x, 0.19, z, { bevel: 0.03 });
      t.box("timber_red", 0.34, eave, 0.34, x, eave / 2, z, { bevel: 0.02 });
      colBox(t, x, eave / 2, z, 0.48, eave, 0.48, "timber_red", { y0: 0 });
    }
    // cross beam + tie rod
    t.box("timber_red", w, 0.3, 0.26, cx, eave - 0.15, z);
    t.box("timber", w, 0.16, 0.14, cx, eave - 0.75, z, { cast: false });
    // bracket blocks
    for (const x of [x0 + 0.35, cx, x1 - 0.35])
      t.box("timber_red", 0.7, 0.18, 0.3, x, eave - 0.32, z);
  }
  // long walls on the short ends, with a big doorway through each
  for (const side of [-1, 1]) {
    const zz = side > 0 ? z1 : z0;
    t.box("plaster", w, eave, 0.4, cx, eave / 2, zz);
    t.box("interior_dark", 4.2, 3.4, 0.5, cx, 1.7, zz, { cast: false, recv: false });
    t.box("window_paper", 3.8, 3.0, 0.03, cx, 1.7, zz - side * 0.16, { cast: false, recv: false });
    colBox(t, cx, eave / 2, zz, w, eave, 0.46, "plaster", { y0: 0 });
  }
  // the roof shell is a single-sided surface, so from inside the hall you look
  // straight through it into the sky. Give the market a boarded ceiling with
  // exposed rafters so the interior reads as an interior.
  t.box("timber", w + 0.4, 0.14, d + 0.4, cx, eave + 0.02, cz, { cast: false, recv: true });
  for (let i = 0; i <= 8; i++) {
    const z = z0 + (i / 8) * d;
    t.box("timber", w + 0.2, 0.18, 0.14, cx, eave - 0.12, z, { cast: false });
  }
  for (let k = -1; k <= 1; k++) {
    t.box("timber_red", 0.2, 0.22, d, cx + k * 3.4, eave - 0.26, cz, { cast: false });
  }
  // the roof itself: two long slopes
  const F = localFrame(t, cx, 0, cz, 0);
  addRoof(F, { w: w + 1.6, d: d + 1.6, y: eave, rise: ridge - eave, inset: 0.7, lift: 0, sag: 0.14, seed: 3.3, eaveX: 0.8, eaveZ: 0.95 });
  // ridge finials
  for (const s of [-1, 1]) F.box("roof_ridge", 0.5, 0.9, 0.5, s * (w / 2 + 0.8), ridge + 0.6, 0);
  // hanging lanterns down the centre line
  for (let i = 0; i < 5; i++) {
    const z = z0 + 2.2 + (i / 4) * (d - 4.4);
    t.box("timber", 0.03, 0.9, 0.03, cx, eave - 1.25, z, { cast: false });
    addLantern(t, cx, eave - 1.9, z, 1.25, true, { top: eave - 0.8 });
    addSpill(t, cx, z, 3.4, 0.30);
  }
  // market stalls: low tables with baskets, adding cover inside
  const rnd = rngFrom(77);
  for (let i = 0; i < 6; i++) {
    const x = x0 + 2.0 + (i % 3) * 3.6,
      z = z0 + 3.2 + Math.floor(i / 3) * 5.6;
    t.box("timber", 2.0, 0.12, 1.0, x, 0.86, z);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        t.box("timber", 0.1, 0.86, 0.1, x + sx * 0.9, 0.43, z + sz * 0.42, { cast: false });
    t.box("tarp", 1.6, 0.5, 0.7, x, 1.15, z, { r: [0.08, rnd() * 0.3, 0] });
    colBox(t, x, 0.5, z, 2.0, 1.4, 1.0, "concrete", { y0: 0 });
    // a small oil lamp on every stall so the goods read at eye level
    t.box("timber", 0.14, 0.16, 0.14, x + 0.62, 1.0, z + 0.3, { cast: false });
    t.box("window_paper", 0.11, 0.2, 0.11, x + 0.62, 1.17, z + 0.3, { cast: false, recv: false });
    addSpill(t, x + 0.62, z + 0.3, 1.5, 0.22);
  }
  for (const side of [-1, 1]) {
    const zz = side > 0 ? z1 - 1.6 : z0 + 1.6;
    t.cyl("timber_red", 0.11, 2.6, cx + side * 1.2, 1.3, zz, { seg: 8 });
    colBox(t, cx + side * 1.2, 1.3, zz, 0.28, 2.6, 0.28, "timber_red", { y0: 0 });
    // 灯笼原来就挂在柱子正上方（同一???x/z），柱顶从灯身收口处戳出来一截，
    // 看上去就???灯笼上插了根小木???。改成柱子挑一条横臂，灯笼挂在臂端???
    // 离柱???0.6 m，柱顶留在臂后面???
    t.box("timber_red", 0.74, 0.07, 0.07, cx + side * 1.2 + 0.28, 2.55, zz, { cast: false });
    addLantern(t, cx + side * 1.2 + 0.6, 0, zz, 1.1, true, { top: 2.55, hang: 0.26 });
  }
}

// ---------------------------------------------------------------------------
// canal: quay wall, water, far bank
// ---------------------------------------------------------------------------
function buildCanal(t) {
  // water surface is provided by the world water pass; here we only shape the
  // banks so the channel reads as a canal and not as a harbour basin.
  // 驳岸石墙沿运河南北完整延展至 z=±47.6 与南北码头闭环衔接，并补齐半岛外缘石砌护岸，
  // 消除俯瞰时地坪如薄纸悬空于水面之上的穿帮（全部随静物合批，0 额外 draw call）。
  t.slab("stone_wall", 15.4, -3.6, -47.6, 16.6, 0.18, 47.6, { bevel: 0.02 });
  t.slab("stone_kerb", 15.2, 0.18, -47.6, 16.8, 0.42, 47.6, { bevel: 0.02 });
  t.slab("stone_wall", 29.2, -3.6, -47.6, 30.4, 0.22, 47.6, { bevel: 0.02 });
  t.slab("stone_paving", 30.2, 0, -30, 40, 0.16, 30, { bevel: 0.02 });
  // the paving is 0.16 above the base plane, so without this the capsule walks
  // 16 cm sunk into it and every step off the bridge is a 20 cm snap; TOWN_PLAN
  // already places relay_c at y=0.16, i.e. the bank was always meant to be here
  t.col(30.2, 0, -30, 40, 0.16, 30, "stone_paving_dry");
  t.slab("stone_kerb", 30.0, 0.16, -47.6, 30.6, 0.3, 47.6, { bevel: 0.02 });
  // 半岛外围青石护岸与压顶（东岸 x=54 与南北端 z=±48），让水镇像真正从碧水中长出的江南石岛
  t.slab("stone_wall", 53.5, -2.5, -48.0, 54.15, 0.08, 48.0, { cast: false, recv: true });
  t.slab("stone_kerb", 53.35, 0.08, -48.0, 54.25, 0.28, 48.0, { cast: false, recv: true });
  for (const zRim of [-47.85, 47.85]) {
    t.slab("stone_wall", 30.1, -2.5, zRim - 0.35, 54.15, 0.08, zRim + 0.35, { cast: false, recv: true });
    t.slab("stone_kerb", 30.0, 0.08, zRim - 0.42, 54.25, 0.28, zRim + 0.42, { cast: false, recv: true });
    t.slab("stone_wall", -46.0, -2.5, zRim - 0.35, 16.5, 0.08, zRim + 0.35, { cast: false, recv: true });
    t.slab("stone_kerb", -46.0, 0.08, zRim - 0.42, 16.6, 0.28, zRim + 0.42, { cast: false, recv: true });
  }
  // east edge of the bank: the paving stops at x=40 and so did the physics,
  // which meant the far edge was an invisible plane. A parapet makes it real.
  t.box("stone_wall", 0.5, 0.92, 60, 39.6, 0.62, 0, { bevel: 0.01 });
  t.box("stone_paving", 0.82, 0.14, 60, 39.6, 1.15, 0, { bevel: 0.02 });
  colBox(t, 39.6, 0.62, 0, 0.5, 0.92, 60, "stone_wall", { y0: 0.16 });
  for (let z = -27; z <= 27; z += 6) {
    // clear of the bridge head: a stone post right at the arch springing read as
    // a lump standing in the water, so the two by the bridge are left out
    if (Math.abs(z - BR.cz) < 6) continue;
    // 系船???rather than a bolted post: a low stone with a hole, the way a canal
    // bank is actually rigged. Tall square posts read as harbour furniture.
    t.box("stone_kerb", 0.36, 0.3, 0.5, 16.0, 0.62, z, { bevel: 0.05 });
    t.box("stone_kerb", 0.16, 0.34, 0.16, 16.0, 0.86, z, { r: [0, 0, 0.12], bevel: 0.03 });
    t.cyl("stone_kerb", 0.14, 0.3, 30.1, 0.3, z, { seg: 8, rTop: 0.11 });
  }
  // nothing is moored in the reach under the bridge: a boat sitting in the
  // waterline either hangs in the air (if it is placed on y=0) or hides the
  // arch, so the water is left empty for now.

  // lantern posts along the near quay: the warm line that makes the water read
  for (let z = -25; z <= 25; z += 8.4) {
    if (Math.abs(z - BR.cz) < 5.5) continue; // leave the bridge landing clear
    if (Math.abs(z + 13.2) < 5.4) continue; // 水榭连廊（z=-13.2）两侧各 5 m 清空灯柱
    t.cyl("timber", 0.07, 2.5, 15.9, 1.25, z, { seg: 7 });
    colBox(t, 15.9, 1.25, z, 0.24, 2.5, 0.24, "timber", { y0: 0 });
    // 横臂要伸得比灯身半径更长，否则臂端压在灯帽上、灯柱紧贴灯身轮廓，
    // 看上去就???灯笼被灯柱穿???。臂 1.15 m???4.80..15.95），灯挂 14.90???
    // 灯身外缘 14.69，离柱轴 1.0 m???
    t.box("timber", 1.15, 0.07, 0.07, 15.375, 2.5, z, { cast: false });
    addLantern(t, 14.9, 2.32, z, 1.05, true, { top: 2.5 });
  }
}

// ---------------------------------------------------------------------------
// stone arch bridge
//
// The first pass was a 0.22 m slab on 26 boxes, one per deck segment: the arch
// was a painted band on a solid wall, so from the bank the bridge read as a
// weir, and every box top was a 0.22 m riser, so walking up it was jumping.
// Both faults come from the same decision, so both are fixed here:
//
//   * the masonry body is ONE extruded profile and the 12 m / 3.2 m arch is a
//     notch cut through it: real void, real intrados, you can see the far bank
//     and the sampan through the opening;
//   * the walkable surface is a ramp collider (physics.addRamp) sampled every
//     0.5 m, so the capsule sees one continuous height instead of 46 risers.
//
// ?12 m, ʸ? 3.2 m; deck 0.20 at both feet, 2.30 over the crown.
// ---------------------------------------------------------------------------
const BR = {
  cx: 23.25, // canal centre: the arch is symmetric about it
  cz: 0.9, // deck centre line, north of the terrace so the two never touch
  halfW: 3.6, // 7.2 m wide deck
  x0: 11.85, // west foot, on the lane
  x1: 34.65, // east foot, over the quay paving
  archHalf: 6.0, // ?12 m
  springY: -1.55, // the arch springs just above the waterline
  rise: 3.2, // ʸ?: the soffit crown sits at 1.65
  bedY: -3.9, // abutments run down past the canal bed
  endY: 0.2, // deck height at both feet
  crownY: 2.3, // deck height at the crown
};

// deck profile: sin^1.25 keeps the crown round while the approaches stay under
// ~15 degrees, the grade a capsule climbs without snapping to a step.
function bridgeDeckY(x) {
  const u = (x - BR.x0) / (BR.x1 - BR.x0);
  if (!(u > 0)) return BR.endY;
  if (u >= 1) return BR.endY;
  return BR.endY + (BR.crownY - BR.endY) * Math.pow(Math.sin(PI * u), 1.25);
}

function buildBridge(t) {
  const cx = BR.cx,
    cz = BR.cz,
    hw = BR.halfW,
    x0 = BR.x0,
    x1 = BR.x1,
    ah = BR.archHalf,
    sy = BR.springY,
    rise = BR.rise,
    bedY = BR.bedY,
    span = x1 - x0,
    SEG = 46, // 0.5 m: deck samples, kerbs and the collider all share this
    deck = bridgeDeckY;

  // ---- masonry body ------------------------------------------------------
  // outline: up the deck curve, down the east end, back along the bed, up and
  // over the arch, back along the bed, up the west end. The arch is a notch in
  // the outline (not a hole) so the soffit and the abutment faces come out of
  // the same extrusion and the opening is genuinely open underneath.
  const prof = new Shape();
  prof.moveTo(x0, deck(x0));
  for (let i = 1; i <= SEG; i++) {
    const x = x0 + (span * i) / SEG;
    prof.lineTo(x, deck(x));
  }
  prof.lineTo(x1, bedY);
  prof.lineTo(cx + ah, bedY);
  for (let i = 0; i <= 30; i++) {
    const a = (PI * i) / 30;
    prof.lineTo(cx + ah * Math.cos(a), sy + rise * Math.sin(a));
  }
  prof.lineTo(cx - ah, bedY);
  prof.lineTo(x0, bedY);
  prof.closePath();
  t.add(
    new ExtrudeGeometry(prof, {
      depth: hw * 2,
      bevelEnabled: false,
      steps: 1,
      curveSegments: 1,
    }),
    "stone_wall",
    { p: [0, 0, cz - hw] },
  );

  // ---- deck paving -------------------------------------------------------
  // rides the same curve as the collider, 5 mm proud of the masonry, with a
  // slight camber so the moon lays a highlight down the middle of the deck
  // instead of a flat grey ribbon.
  const paveHalf = hw - 0.48,
    COLS = 4,
    pos = [],
    uv = [],
    idx = [];
  for (let i = 0; i <= SEG; i++) {
    const x = x0 + (span * i) / SEG,
      y = deck(x) + 0.005;
    for (let j = 0; j <= COLS; j++) {
      const v = (j / COLS - 0.5) * 2 * paveHalf,
        camber = 0.05 * (1 - (v / paveHalf) ** 2);
      pos.push(x, y + camber, cz + v);
      uv.push(x, cz + v);
    }
  }
  for (let i = 0; i < SEG; i++)
    for (let j = 0; j < COLS; j++) {
      const a = i * (COLS + 1) + j;
      idx.push(a, a + 1, a + COLS + 1, a + 1, a + COLS + 2, a + COLS + 1);
    }
  const pgeo = new BufferGeometry();
  pgeo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  pgeo.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  pgeo.setIndex(idx);
  pgeo.computeVertexNormals();
  t.add(pgeo, "stone_bridge");

  // ---- ѹ? + ʯ? + ? ------------------------------------------------
  // both sides, every piece rotated to the deck slope, so the parapet follows
  // the hump instead of leaving a staircase of horizontal boxes.
  for (const side of [-1, 1]) {
    const zk = cz + side * (hw - 0.23),
      zr = cz + side * 3.37,
      zs = cz + side * (hw + 0.1);
    for (let i = 0; i < SEG; i++) {
      const xa = x0 + (span * i) / SEG,
        xb = x0 + (span * (i + 1)) / SEG,
        ya = deck(xa),
        yb = deck(xb),
        ang = Math.atan2(yb - ya, xb - xa),
        dy = Math.hypot(xb - xa, yb - ya),
        xm = (xa + xb) / 2,
        ym = (ya + yb) / 2;
      // kerb: caps the spandrel wall and carries the parapet
      t.box("stone_kerb", dy + 0.02, 0.4, 0.54, xm, ym + 0.1, zk, {
        r: [0, 0, ang],
        bevel: 0.02,
      });
      // string course, a hand below the kerb: breaks up 3.6 m of bare wall
      t.box("stone_kerb", dy + 0.02, 0.16, 0.2, xm, ym - 0.34, zs, {
        r: [0, 0, ang],
        cast: false,
      });
      // balustrade panel: solid stone, not an open fence
      t.box("stone_kerb", xb - xa + 0.01, 0.82, 0.17, xm, ym + 0.73, zr, {
        r: [0, 0, ang],
        cast: false,
      });
      // capping rail
      t.box("stone_kerb", dy + 0.02, 0.14, 0.3, xm, ym + 1.21, zr, {
        r: [0, 0, ang],
        cast: false,
      });
    }
  }

  // ---- ?: newel posts every ~1.58 m, plus the four at the feet ---------
  // 1.58 m 一根望柱 + 0.4 m 宽的柱帽，从岸上看是一排"城垛"。收到 2.2 m 一根、
  // 柱帽 0.36×0.40，柱间的栏板才读得出来。
  const nPost = Math.max(2, Math.round((span - 0.84) / 2.2)),
    step = (span - 0.84) / nPost;
  for (const side of [-1, 1]) {
    const zr = cz + side * 3.37;
    for (let i = 0; i <= nPost; i++) {
      const x = x0 + 0.42 + step * i,
        y = deck(x) + 0.3;
      t.box("stone_kerb", 0.3, 1.06, 0.36, x, y + 0.53, zr, { bevel: 0.02 });
      t.box("stone_kerb", 0.36, 0.09, 0.4, x, y + 1.1, zr, { bevel: 0.02 });
      t.cyl("stone_kerb", 0.13, 0.14, x, y + 1.2, zr, { seg: 8 });
    }
  }

  // ?ȯ?ȯ?ʯ?Ȧ͹?ʯש?κνǶȿ?Ų?һ?ש????
  // ?ļ?Ѿ?Ĺ?ɾ?ʯ?

  // ---- ?ͷ: lantern posts on the two west newels ------------------------
  for (const side of [-1, 1]) {
    const zr = cz + side * 3.37,
      y = deck(x0 + 0.42) + 0.3; // newel cap height
    // post, cantilever arm, and a short hanger: the lantern has to hang from
    // something, otherwise it is one more thing floating in mid air
    t.box("timber", 0.1, 1.55, 0.1, x0 + 0.42, y + 1.84, zr);
    t.box("timber_red", 0.94, 0.1, 0.12, x0 + 0.44, y + 2.6, zr);
    t.box("timber", 0.06, 0.3, 0.06, x0 + 0.74, y + 2.45, zr, { cast: false });
    addLantern(t, x0 + 0.74, y + 2.18, zr, 0.85, false, { top: y + 2.6 });
  }

  // ---- collision ---------------------------------------------------------
  // walkable: one ramp per 0.5 m, continuous across every join. Nothing here
  // produces a riser, so the capsule never enters the step-climb branch, which
  // is what the old per-segment boxes were doing 46 times on the way up.
  const zIn = 3.18;
  for (let i = 0; i < SEG; i++) {
    const xa = x0 + (span * i) / SEG,
      xb = x0 + (span * (i + 1)) / SEG;
    t.G.physics.addRamp(
      xa,
      xb,
      cz - zIn,
      cz + zIn,
      deck(xa),
      deck(xb),
      "stone_paving",
    );
  }
  // west apron: the lane sits at y=0 and the deck foot at 0.20
  t.G.physics.addRamp(x0 - 1.1, x0, cz - zIn, cz + zIn, 0.02, deck(x0), "stone_paving");
  t.box("stone_paving", 1.12, 0.16, zIn * 2, x0 - 0.55, 0.1, cz, {
    r: [0, 0, Math.atan2(0.18, 1.1)],
  });
  // The two abutments are solid masonry from the bed up to the springing. The
  // deck ramps only describe the walking surface, so without these the capsule
  // walks straight through the stone mass when it comes at the bridge from the
  // water. Tops stop just under the lowest deck point so they never lift a step.
  for (const [ax0, ax1] of [
    [x0, cx - ah],
    [cx + ah, x1],
  ]) {
    const aw = ax1 - ax0;
    if (aw < 0.4) continue;
    colBox(t, (ax0 + ax1) / 2, -1.88, cz, aw, 4.04, zIn * 2, "stone_wall", { y0: -3.9 });
  }

  // balustrade: a wall you lean on, not a fence you walk through
  for (const side of [-1, 1]) {
    const zc = cz + side * 3.37;
    for (let i = 0; i < SEG; i++) {
      const xa = x0 + (span * i) / SEG,
        xb = x0 + (span * (i + 1)) / SEG;
      colBox(
        t,
        (xa + xb) / 2,
        (deck(xa) + deck(xb)) / 2 + 0.9,
        zc,
        xb - xa + 0.02,
        1.8,
        0.34,
        "stone_kerb",
        { noNav: true },
      );
    }
  }
  // The AI navmesh keeps treating the deck the way the box colliders did: this
  // bridge is a player route, and every prop and enemy spawn is placed at y=0
  // from the nav grid, so opening the cells would drop crates into the water.
  // Air walls are the next item on the list; the deck opens up then.
  t.col(
    x0 + 0.5,
    0.5,
    cz - hw,
    x1 - 0.2,
    1.5,
    cz + hw,
    "stone_paving",
    { navOnly: true },
  );
}


// ---------------------------------------------------------------------------
// gate: 石牌?at the west end, behind the player's spawn
// ---------------------------------------------------------------------------
function buildGate(t) {
  const cx = -37.2,
    cz = 5.2,
    w = 9.4,
    h = 6.0;
  for (const s of [-1, 1]) {
    const z = cz + s * (w / 2 - 0.4);
    t.box("stone_wall", 1.0, h, 1.0, cx, h / 2, z, { bevel: 0.05 });
    t.box("stone_kerb", 1.7, 0.4, 1.7, cx, 0.2, z, { bevel: 0.04 });
    t.box("stone_kerb", 1.4, 0.2, 1.4, cx, h - 0.1, z, { bevel: 0.03 });
    colBox(t, cx, h / 2, z, 1.4, h, 1.4, "stone_wall", { y0: 0 });
  }
  t.box("stone_wall", 1.0, 0.75, w - 0.4, cx, h - 0.9, cz, { bevel: 0.04 });
  t.box("timber_red", 0.8, 0.4, w - 1.0, cx, h - 1.45, cz, { bevel: 0.02 });
  // ???
  t.box("lacquer_red", 0.12, 0.72, 2.4, cx + 0.52, h - 1.0, cz, { bevel: 0.01 });
  // the roof is a ridge along Z here, so build it in a rotated frame
  const F = localFrame(t, cx, 0, cz, PI / 2);
  addRoof(F, { w: w - 1.0, d: 2.2, y: h + 0.05, rise: 1.5, inset: 0.3, lift: 0.4, sag: 0.06, seed: 4.4, eaveX: 0.55, eaveZ: 0.5 });
}

// ---------------------------------------------------------------------------
// far town: silhouette layers beyond the playable edge
// ---------------------------------------------------------------------------
function buildFarTown(t) {
  const rnd = rngFrom(2468);
  for (let i = 0; i < 40; i++) {
    const x = -44 + rnd() * 58,
      z = 27 + rnd() * 26,
      w = 3 + rnd() * 4.5,
      h = 3.5 + rnd() * 4.5,
      dep = 3 + rnd() * 3.5;
    if (x > 36 || x < -40) continue;
    t.box("plaster_stained", w, h, dep, x, h / 2, z, { cast: false });
    // 远景村 40 间占位（含出檐 0.7 m）：townscape 的竹丛落点要避开它们
    (t.G.farTownRects || (t.G.farTownRects = [])).push([x - w / 2 - 0.7, x + w / 2 + 0.7, z - dep / 2 - 0.7, z + dep / 2 + 0.7]);
    const F = localFrame(t, x, 0, z, 0);
    // far town silhouette: at 17 degrees of pitch these read as flat lids with a
    // bar on top, so the pitch is pushed to something a roof can be seen through.
    // The roof depth has to be the BOX's depth: a fixed d:3.5 on a 3..6.5 m deep
    // wall left the wall's top face sticking out past the eaves on both sides, and
    // from above the whole village read as slabs hovering over white boxes.
    addRoof(F, { w, d: dep, y: h, rise: 1.55 + rnd() * 0.5, inset: 0.3, lift: 0.3, sag: 0.05, seed: rnd() * 9 });
    // 门窗：这些远景屋原来只是「盒子 + 屋顶」，没有门也没有窗，走近一看像没盖完。
    // 朝镇子的一面（局部 -z）补一扇门 + 门两侧的花窗；矮屋只放窗不放门。
    {
      const fz = -dep / 2,
        dw = Math.min(1.05, w * 0.3),
        dh = Math.min(2.0, h - 1.1),
        dx = (rnd() - 0.5) * Math.max(0, w - dw - 1.2);
      if (dh > 1.2) {
        const dxo = dx - dw / 2 - 0.1;
        F.box("timber", dw + 0.18, dh + 0.14, 0.1, dxo + (dw + 0.18) / 2, (dh + 0.14) / 2, fz - 0.03, { cast: false });
        F.box("interior_dark", dw, dh, 0.05, dxo + (dw + 0.18) / 2, dh / 2, fz - 0.09, { cast: false, recv: false });
      }
      // 窗：门两侧能放几扇放几扇，窗高不超过层高
      const wy = Math.min(1.55 + 0.35 * rnd(), Math.max(1.2, h - 0.9)),
        wh = Math.min(1.05, Math.max(0.6, h - wy - 0.35)),
        ww = Math.min(0.95, Math.max(0.6, w * 0.22));
      for (const wx of [dx - dw / 2 - ww / 2 - 0.35, dx + dw / 2 + ww / 2 + 0.35])
        if (Math.abs(wx) + ww / 2 < w / 2 - 0.25 && wh > 0.55) addWindow(F, wx, wy, ww, wh, fz, -1);
    }
  }
  // far bank houses across the canal: proper shop houses turned to face the water
  for (let i = 0; i < 9; i++) {
    const z = -27 + i * 6.4,
      _skip = Math.abs(z + 13) < 11,
      h = 4.5 + ((i * 7) % 5);
    if (_skip) continue;
    shopHouse(t, {
      x: 45.5,
      z,
      w: 6.0,
      d: 5.6,
      ry: -Math.PI / 2,
      facing: 1,
      floors: h > 6 ? 3 : 2,
      h1: 3.3,
      seed: 700 + i * 13,
      stained: i % 3 === 1,
    });
    // the two nearest the bridge landing now hang over the new deck: skip them
    // rather than leave them floating in the middle of the shot
    const lz = z - 2.0;
    if (lz < BR.cz - BR.halfW - 1 || lz > BR.cz + BR.halfW + 1) {
      // these used to hang at x=30.6 with nothing above them: the shop houses
      // they belong to stand 15 m further east, so over the canal they read as
      // lanterns floating in mid air. Each gets a post on the near quay.
      t.cyl("timber", 0.08, 3.44, 30.95, 1.88, lz, { seg: 8 });
      t.box("timber", 0.92, 0.09, 0.09, 30.55, 3.62, lz, { cast: false });
      t.box("timber", 0.05, 0.3, 0.05, 30.6, 3.44, lz, { cast: false });
      addLantern(t, 30.6, 3.14, lz, 0.9, false, { top: 3.59 });
    }
  }
  // no pagoda: at this distance a stacked-box silhouette only reads as noise.
  // The far bank is carried by the bamboo grove and the village roofline instead.
}

// ---------------------------------------------------------------------------
// street lamps: the map's real light sources
// ---------------------------------------------------------------------------
function buildLamps(t) {
  const spots = [
    [-33.0, 12.6], [-27.0, 1.4], [-20.4, 11.8], [-14.0, 2.2],
    [-7.4, 12.4], [-1.0, 1.0], [7.8, 15.8], [11.4, 2.8],
    [3.0, -15.0], [10.0, -23.0], [3.0, -27.0],
    [17.2, 10.4], [30.6, -8.4], [30.6, 12.0],
  ];
  for (let i = 0; i < spots.length; i++) {
    const [x, z] = spots[i];
    // stone foot, square timber post, carved bracket arm and a hanging lantern
    t.box("stone_kerb", 0.52, 0.26, 0.52, x, 0.13, z, { bevel: 0.03 });
    colBox(t, x, 1.8, z, 0.54, 3.6, 0.54, "stone_kerb", { y0: 0 });
    t.box("stone_kerb", 0.42, 0.14, 0.42, x, 0.32, z, { bevel: 0.02 });
    t.box("timber_red", 0.17, 3.3, 0.17, x, 2.0, z, { bevel: 0.02 });
    // bracket: a diagonal brace up to a short cross arm
    t.box("timber", 0.09, 1.0, 0.09, x + 0.4, 3.28, z, { r: [0, 0, -0.72], cast: false });
    t.box("timber_red", 1.0, 0.1, 0.12, x + 0.46, 3.62, z);
    t.box("timber", 0.1, 0.34, 0.1, x + 0.86, 3.46, z, { cast: false });
    addLantern(t, x + 0.86, 3.3, z, 1.0, i % 2 === 0, { top: 3.63 });
  }
}

// ---------------------------------------------------------------------------
// plan data the level uses
// ---------------------------------------------------------------------------
export const TOWN_PLAN = {
  playerStart: { x: 4.0, z: 12.6 },
  extraction: { x: 33.4, z: 9.0 },
  relays: [
    { id: "relay_a", x: -1.0, z: 8.2, y: 0 },
    // 集市中继点避开中轴红柱(5.7,-20.7)与 4 号货摊(4.6,-21.2)，稳落于 0.14m 石台面正中。
    { id: "relay_b", x: 5.7, z: -18.6, y: 0.14 },
    // 东岸石台中继点齐平石台面 y=0.34（原先 y=0 导致底座深陷石台 34cm 穿模）。
    { id: "relay_c", x: 32.4, z: 10.0, y: 0.34 },
  ],
};
