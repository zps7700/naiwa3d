// =============================================================================
// 鏈堟浮 路 闆ㄥ贩 鈥?the world beyond the play space.
//
// A Jiangnan canal at blue hour: bamboo groves leaning over the water, a
// far-bank village with lit lattice windows, strings of lanterns, moored
// sampans and slow river mist. Everything is procedural geometry plus
// canvas-painted foliage 鈥?no external art assets.
// =============================================================================

import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Group,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
} from "../../vendor/three-r180.js";
import { createMesh, batchStaticMeshes } from "../../core/geometry.js";

const PI = Math.PI;

function rngFrom(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function mat(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  let m = new Matrix4().makeRotationFromEuler(new Euler(rx, ry, rz, "YXZ"));
  m.scale(new Vector3(sx, sy, sz));
  m.setPosition(x, y, z);
  return m;
}

// ---------------------------------------------------------------------------
// a mesh accumulator: many primitives, one BufferGeometry, one draw call
// ---------------------------------------------------------------------------
class Batch {
  constructor() {
    this.pos = [];
    this.nrm = [];
    this.uv = [];
    this.idx = [];
    this.n = 0;
  }
  add(geo, matrix) {
    let p = geo.attributes.position,
      nr = geo.attributes.normal,
      uv = geo.attributes.uv,
      nm = matrix ? new Matrix4().copy(matrix).invert().transpose() : null,
      v = new Vector3(),
      t = new Vector3(),
      base = this.n;
    if (nm) nm.extractRotation(nm);
    for (let i = 0; i < p.count; i++) {
      v.set(p.getX(i), p.getY(i), p.getZ(i));
      if (matrix) v.applyMatrix4(matrix);
      this.pos.push(v.x, v.y, v.z);
      if (nr) {
        t.set(nr.getX(i), nr.getY(i), nr.getZ(i));
        if (nm) t.applyMatrix4(nm).normalize();
        this.nrm.push(t.x, t.y, t.z);
      }
      this.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) this.idx.push(base + geo.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    this.n += p.count;
    return this;
  }
  geometry() {
    let g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(this.nrm), 3));
    g.setAttribute("uv", new BufferAttribute(new Float32Array(this.uv), 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

// ---------------------------------------------------------------------------
// bamboo grove: a painted alpha-cut clump, crossed into a cheap volumetric card.
// Painting the stalks and leaves into one texture is what makes a grove read at
// distance; thousands of tiny blade planes just turn into visual noise.
// ---------------------------------------------------------------------------
function bambooTexture() {
  const W = 512,
    H = 1024;
  let cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  let g = cv.getContext("2d");
  g.clearRect(0, 0, W, H);
  let rnd = rngFrom(31337);

  // stalks: slightly bowed vertical culms, lighter toward the crown
  const stalks = 16;
  for (let s = 0; s < stalks; s++) {
    let x0 = 30 + rnd() * (W - 60),
      bow = (rnd() - 0.5) * 46,
      w0 = 5 + rnd() * 7,
      top = H * (0.03 + rnd() * 0.08),
      dark = 0.55 + rnd() * 0.3;
    let grad = g.createLinearGradient(0, H, 0, top);
    grad.addColorStop(0, `rgba(${Math.round(46 * dark)},${Math.round(58 * dark)},${Math.round(30 * dark)},1)`);
    grad.addColorStop(0.45, `rgba(${Math.round(72 * dark)},${Math.round(88 * dark)},${Math.round(44 * dark)},1)`);
    grad.addColorStop(1, `rgba(${Math.round(96 * dark)},${Math.round(114 * dark)},${Math.round(58 * dark)},1)`);
    g.strokeStyle = grad;
    g.lineWidth = w0;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x0, H);
    g.quadraticCurveTo(x0 + bow, H * 0.5, x0 + bow * 1.6, top);
    g.stroke();
    // node rings
    g.strokeStyle = `rgba(${Math.round(30 * dark)},${Math.round(40 * dark)},${Math.round(22 * dark)},0.85)`;
    g.lineWidth = Math.max(1.5, w0 * 0.32);
    for (let y = H * 0.96; y > top; y -= 46 + rnd() * 26) {
      let t = (H - y) / (H - top),
        cx = x0 + bow * (t * t);
      g.beginPath();
      g.moveTo(cx - w0 * 0.62, y);
      g.lineTo(cx + w0 * 0.62, y);
      g.stroke();
    }
  }

  // foliage: drooping leaf clusters hanging off the upper half of the grove
  const leafColors = [
    [88, 108, 50],
    [104, 124, 58],
    [72, 92, 42],
    [118, 136, 66],
    [64, 82, 38],
  ];
  for (let c = 0; c < 190; c++) {
    let cx = rnd() * W,
      cy = H * (0.02 + rnd() * 0.62),
      spread = 22 + rnd() * 66,
      blades = 5 + Math.floor(rnd() * 7);
    for (let b = 0; b < blades; b++) {
      let a = (rnd() - 0.5) * 2.5,
        len = 26 + rnd() * 44,
        wid = 2.4 + rnd() * 3.2,
        col = leafColors[Math.floor(rnd() * leafColors.length)];
      g.save();
      g.translate(cx + (rnd() - 0.5) * spread, cy + (rnd() - 0.5) * spread * 0.7);
      g.rotate(a);
      let lg = g.createLinearGradient(0, 0, 0, len);
      lg.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},1)`);
      lg.addColorStop(1, `rgba(${Math.round(col[0] * 0.72)},${Math.round(col[1] * 0.78)},${Math.round(col[2] * 0.7)},0.92)`);
      g.fillStyle = lg;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(wid, len * 0.45, 0, len);
      g.quadraticCurveTo(-wid, len * 0.45, 0, 0);
      g.fill();
      g.restore();
    }
  }
  let tex = new CanvasTexture(cv);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------------------
// Bamboo. A painted billboard of a whole grove reads as a dark slab the moment
// the camera gets close, so the grove is real geometry now: three to five
// tapered culms per clump, plus sprays of leaves made of two crossed cards each.
let LEAF_TEX = null;
function bambooLeafTexture() {
  if (LEAF_TEX) return LEAF_TEX;
  const S = 256;
  let c = document.createElement("canvas");
  c.width = c.height = S;
  let g = c.getContext("2d");
  g.clearRect(0, 0, S, S);
  let rnd = ((n) => () => ((n = (n * 1664525 + 1013904223) % 4294967296) / 4294967296))(4242);
  let palette = ["#5d7433", "#6f8640", "#80974b", "#4d6230", "#8d9c58", "#667d3a"];
  // Dense sprays: with only a few thin leaves the mipmaps averaged the alpha
  // channel down and alphaTest ate the whole card at any distance.
  for (let twig = 0; twig < 9; twig++) {
    let x0 = 20 + rnd() * (S - 40),
      y0 = S - 4,
      ang = -Math.PI / 2 + (rnd() - 0.5) * 1.5,
      len = 70 + rnd() * 95;
    let x1 = x0 + Math.cos(ang) * len,
      y1 = y0 + Math.sin(ang) * len;
    g.strokeStyle = "#4a5c2c";
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    let leaves = 11 + ((rnd() * 7) | 0);
    for (let i = 0; i < leaves; i++) {
      let t = 0.12 + (i / leaves) * 0.88,
        lx = x0 + (x1 - x0) * t,
        ly = y0 + (y1 - y0) * t,
        a = ang + (rnd() - 0.5) * 2.0,
        ll = 26 + rnd() * 38,
        lw = 5.0 + rnd() * 4.0;
      g.save();
      g.translate(lx, ly);
      g.rotate(a);
      g.fillStyle = palette[(rnd() * palette.length) | 0];
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(lw, -ll * 0.45, 0, -ll);
      g.quadraticCurveTo(-lw, -ll * 0.45, 0, 0);
      g.fill();
      g.restore();
    }
  }
  LEAF_TEX = new CanvasTexture(c);
  LEAF_TEX.colorSpace = SRGBColorSpace;
  LEAF_TEX.magFilter = LinearFilter;
  LEAF_TEX.minFilter = LinearFilter;
  LEAF_TEX.generateMipmaps = false;
  LEAF_TEX.needsUpdate = true;
  return LEAF_TEX;
}

function buildBambooGrove(context, runs, seed) {
  let rnd = rngFrom(seed),
    culms = new Batch(),
    leaves = new Batch(),
    quad = new PlaneGeometry(1, 1),
    culmGeo = new CylinderGeometry(0.62, 1, 1, 4, 1, true),
    beds = new Batch(),
    tileGeo = new BoxGeometry(1, 1, 1),
    bedSpots = [];

  // 落点避让：以前只按 run 矩形随机撒点，不看周围有没有房子/围墙/栏杆 ——
  // 于是竹竿从远景村屋身、南排屋脊、滨水石栏里穿出来。
  // 现在按「碰撞盒（屋体/栏杆等，台基低盒跳过）」+「远景村屋占位 farTownRects」逐棵试位，放不下就不放。
  const blockers = [];
  for (const b of (context.physics && context.physics.boxes) || [])
    if (b.max.y > 0.25) blockers.push([b.min.x, b.max.x, b.min.z, b.max.z]);
  for (const r of context.farTownRects || []) blockers.push(r);
  const CLEAR = 2.9; // 一丛竹子最大水平外伸（竿偏 ±0.75 + 斜竿 ≈0.7 + 叶簇 ≈0.7）+ 屋檐 0.7
  const spotClear = (x, z, r) => {
    for (const b of blockers) if (x + r > b[0] && x - r < b[1] && z + r > b[2] && z - r < b[3]) return false;
    return true;
  };
  let skipped = 0;
  for (let run of runs) {
    // 矮竹（滨水那几簇）不进屋檐，只需按自己的冠幅留距，可由 run.clear 单独指定
    const clear = run.clear ?? CLEAR;
    for (let i = 0; i < run.count; i++) {
      let x = run.x0 + rnd() * (run.x1 - run.x0),
        z = run.z0 + rnd() * (run.z1 - run.z0),
        h = run.h0 + rnd() * (run.h1 - run.h0),
        n = 8 + ((rnd() * 5) | 0);
      // 被挡住就重摇位置（最多 24 次），仍然挡住就跳过这一棵
      let tries = 0;
      while (!spotClear(x, z, clear) && ++tries < 24) {
        x = run.x0 + rnd() * (run.x1 - run.x0);
        z = run.z0 + rnd() * (run.z1 - run.z0);
      }
      if (!spotClear(x, z, clear)) {
        skipped++;
        continue;
      }
      for (let k = 0; k < n; k++) {
        let ox = (rnd() - 0.5) * 1.5,
          oz = (rnd() - 0.5) * 1.5,
          hh = h * (0.82 + rnd() * 0.3),
          rr = 0.013 + rnd() * 0.012,
          lean = (rnd() - 0.5) * 0.16,
          lean2 = (rnd() - 0.5) * 0.16;
        // the cylinder pivot is at its centre, so shift by half the height
        culms.add(culmGeo, mat(x + ox + lean * hh * 0.5, hh / 2, z + oz + lean2 * hh * 0.5, lean2, 0, -lean, rr * 2, hh, rr * 2));
        // 竹节：同一根竹竿上每隔 0.13h 套一圈微鼓的短环（同一 batch、同一材质，
        // 只靠加粗和明暗读出来）。没有节，整丛就是一把绿色圆棍。
        for (let nd = 0.18; nd < 0.94; nd += 0.27) {
          let ny = hh * nd,
            nx = x + ox + lean * ny,
            nz = z + oz + lean2 * ny;
          culms.add(culmGeo, mat(nx, ny, nz, lean2, 0, -lean, rr * 2.7, hh * 0.014, rr * 2.7));
        }
        // leaf sprays along the top half of each culm
        let sprays = 11 + ((rnd() * 4) | 0);
        for (let sIdx = 0; sIdx < sprays; sIdx++) {
          let f = 0.5 + (sIdx / sprays) * 0.45 + rnd() * 0.08,
            ly = hh * f,
            lx = x + ox + lean * ly,
            lz = z + oz + lean2 * ly,
            sz = 0.40 + rnd() * 0.30,
            ra = rnd() * Math.PI;
          leaves.add(quad, mat(lx, ly, lz, (rnd() - 0.5) * 0.5, ra, 0, sz * 1.35, sz, 1));
          leaves.add(quad, mat(lx, ly, lz, (rnd() - 0.5) * 0.5, ra + Math.PI / 2, 0, sz * 1.35, sz, 1));
        }
      }
      // 泥土地砖：不再做凸起的池沿/圆台（街面上就是一块突兀的底座）。
      // 直接把竹丛脚下那一块铺地换成土色方砖：与地砖同一朝向、同一平面，只高 4 cm，
      // 看上去就是"石铺装里留出来的一格泥土"。
      bedSpots.push([x, z, 0.92]);
      beds.add(tileGeo, mat(x, 0.02, z, 0, 0, 0, 1.86, 0.04, 1.86));
    }
  }

  let root = new Group();
  root.name = "bamboo-grove";
  root.userData.clumps = bedSpots.length;
  root.userData.skipped = skipped;
  context.bambooStats = { clumps: bedSpots.length, skipped };
  if (!bedSpots.length) return root;
  let bedMesh = createMesh(beds.geometry(), context.mats.get("soil_bed"), { cast: false, recv: true });
  bedMesh.name = "bamboo_beds";
  bedMesh.renderOrder = 1;
  context.scene.add(bedMesh);

  let culmMat = context.mats.get("paint_green", { color: 0x44532a });
  culmMat.name = "bamboo_culm";
  let culmMesh = createMesh(culms.geometry(), culmMat, { cast: true, recv: false });
  culmMesh.name = "bamboo_culms";

  let leafMat = new MeshStandardMaterial({
    map: bambooLeafTexture(),
    transparent: false,
    alphaTest: 0.24,
    side: DoubleSide,
    roughness: 0.88,
    metalness: 0,
    color: 0x8aa45f,
  });
  leafMat.name = "bamboo_leaf";
  // 叶簇是 alphaTest 的交叉片，进阴影 pass 既费 depth 采样又只投出一团糊影，投影关掉
  let leafMesh = createMesh(leaves.geometry(), leafMat, { cast: false, recv: false });
  leafMesh.name = "bamboo_leaves";

  root.add(culmMesh);
  root.add(leafMesh);
  return root;
}

// ---------------------------------------------------------------------------
// far-bank village: solid gabled houses with lit lattice windows
// ---------------------------------------------------------------------------
function createGablePrismGeometry() {
  // Unit triangular prism: x in [-0.5, 0.5], y in [0, 1], z in [-0.5, 0.5]
  // Closes both gable ends (x = ±0.5) under a pitched roof so no triangular hole shows.
  const pos = new Float32Array([
    // -X gable face (facing west toward the canal)
    -0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 1, 0,
    // +X gable face (facing east)
    0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 1, 0,
  ]);
  const nrm = new Float32Array([
    -1, 0, 0, -1, 0, 0, -1, 0, 0,
    1, 0, 0, 1, 0, 0, 1, 0, 0,
  ]);
  const uv = new Float32Array([
    0, 0, 1, 0, 0.5, 1,
    0, 0, 1, 0, 0.5, 1,
  ]);
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("normal", new BufferAttribute(nrm, 3));
  g.setAttribute("uv", new BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 3, 4, 5]);
  return g;
}

function buildVillage(context, opts) {
  let rnd = rngFrom(opts.seed || 99),
    walls = new Batch(),
    roofs = new Batch(),
    windows = new Batch(),
    doors = new Batch(),
    trims = new Batch(),
    unit = new BoxGeometry(1, 1, 1),
    gable = createGablePrismGeometry(),
    houseM = new Matrix4(),
    partM = new Matrix4();
  const addPart = (batch, geo, lx, ly, lz, rx, ry, rz, sx, sy, sz) => {
    partM.copy(houseM).multiply(mat(lx, ly, lz, rx, ry, rz, sx, sy, sz));
    batch.add(geo, partM);
  };
  for (let i = 0; i < opts.count; i++) {
    let x = opts.x0 + rnd() * (opts.x1 - opts.x0),
      z = opts.z0 + rnd() * (opts.z1 - opts.z0),
      w = 4.5 + rnd() * 6,
      d = 4.5 + rnd() * 5,
      h = 3.2 + rnd() * 4,
      rise = 1.5 + rnd() * 1.0,
      ry = (rnd() - 0.5) * 0.5;
    // keep a clear forecourt around the watchtower so it can be seen at all
    if (Math.hypot(x - 35.2, z + 13) < 15) continue;
    houseM.copy(mat(x, 0, z, 0, ry, 0, 1, 1, 1));
    addPart(walls, unit, 0, h / 2, 0, 0, 0, 0, w, h, d);
    // 补齐双坡山墙三角堵头：消除远景村屋檐下的三角黑洞
    addPart(walls, gable, 0, h, 0, 0, 0, 0, w - 0.04, rise, d - 0.04);
    let slopeLen = Math.hypot(d / 2, rise) + 0.5,
      ang = Math.atan2(rise, d / 2);
    for (let s of [-1, 1])
      addPart(roofs, unit, 0, h + rise / 2, (s * d) / 4, s > 0 ? ang : -ang, 0, 0, w + 1.3, 0.26, slopeLen);
    addPart(roofs, unit, 0, h + rise + 0.06, 0, 0, 0, 0, w + 1.3, 0.22, 0.4);
    // eave line: a dark beam along the canal-facing side
    addPart(trims, unit, -w / 2 - 0.04, h - 0.16, 0, 0, 0, 0, 0.16, 0.3, d + 1.2);
    // lit lattice windows, aligned to the house's local canal-facing facade
    let cols = Math.max(1, Math.round(w / 2.4));
    for (let c = 0; c < cols; c++) {
      if (rnd() < 0.28) continue;
      let wy = 1.35 + rnd() * Math.max(0.3, h - 2.1),
        wz = -d * 0.3 + (d * 0.6 * (c + 0.5)) / cols,
        ww = 0.95 + rnd() * 0.5,
        wh = 0.9 + rnd() * 0.45;
      addPart(windows, unit, -w / 2 - 0.07, wy, wz, 0, 0, 0, 0.12, wh, ww);
      addPart(trims, unit, -w / 2 - 0.12, wy, wz, 0, 0, 0, 0.1, wh + 0.16, ww + 0.16);
    }
    // 门：对岸村子门口低、开在墙根、深色木门（修复此前误写入 walls 导致门板发白与 doors 空网格）。
    if (h > 2.6) {
      let dw = 0.95 + rnd() * 0.25,
        dh = 1.9 + rnd() * 0.25,
        dz = (rnd() < 0.5 ? -1 : 1) * (d * 0.28);
      addPart(trims, unit, -w / 2 - 0.05, dh / 2 + 0.05, dz, 0, 0, 0, 0.14, dh, dw + 0.16);
      addPart(doors, unit, -w / 2 - 0.11, dh / 2 + 0.05, dz, 0, 0, 0, 0.06, dh - 0.2, dw);
    }
  }
  let wallMat = context.mats.get("plaster_stained", { color: 0x8f96a0 }),
    roofMat = context.mats.get("roof_tile"),
    winMat = context.mats.get("window_paper"),
    trimMat = context.mats.get("timber"),
    doorMat = context.mats.get("interior_dark");
  let g = new Group();
  g.name = "far-village";
  if (walls.n) g.add(createMesh(walls.geometry(), wallMat, { cast: false, recv: true }));
  if (roofs.n) g.add(createMesh(roofs.geometry(), roofMat, { cast: false, recv: true }));
  if (trims.n) g.add(createMesh(trims.geometry(), trimMat, { cast: false, recv: true }));
  if (windows.n) g.add(createMesh(windows.geometry(), winMat, { cast: false, recv: false }));
  if (doors.n) g.add(createMesh(doors.geometry(), doorMat, { cast: false, recv: false }));
  return g;
}

// ---------------------------------------------------------------------------
// river mist: soft horizontal sheets that catch the moonlight
// ---------------------------------------------------------------------------
function mistTexture() {
  let c = document.createElement("canvas");
  c.width = c.height = 128;
  let x = c.getContext("2d"),
    g = x.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, "rgba(255,255,255,0.6)");
  g.addColorStop(0.45, "rgba(255,255,255,0.28)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  let t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  return t;
}

function buildMist(seed) {
  // 14 张漂移河雾原为 14 个独立 Mesh+Material（主渲染+平面反射共 28 draw call）；
  // 合并为单个 GPU 驱动的 ShaderMaterial 网格，单次绘制完成全部飘移与透明度渐变。
  const tex = mistTexture(),
    g = new Group(),
    rnd = rngFrom(seed),
    count = 14,
    pos = new Float32Array(count * 4 * 3),
    uv = new Float32Array(count * 4 * 2),
    meta = new Float32Array(count * 4 * 3),
    idx = new Uint16Array(count * 6);
  g.name = "river-mist";
  for (let i = 0; i < count; i++) {
    const hw = (14 + rnd() * 18) * 0.5,
      hd = (7 + rnd() * 8) * 0.5,
      // 轻柔贴水薄雾：高度压回水面（seaY=-1.6）上方 0.22..0.72m，绝不穿透水榭甲板或糊住河道倒影。
      op = 0.032 + rnd() * 0.048,
      bx = 16.5 + rnd() * 14,
      by = -1.38 + rnd() * 0.50,
      bz = -34 + rnd() * 68,
      drift = 0.10 + rnd() * 0.22,
      phase = rnd() * 9,
      v0 = i * 4,
      corners = [
        [-hw, -hd, 0, 1],
        [hw, -hd, 1, 1],
        [-hw, hd, 0, 0],
        [hw, hd, 1, 0],
      ];
    for (let k = 0; k < 4; k++) {
      const vi = v0 + k;
      pos[vi * 3] = bx + corners[k][0];
      pos[vi * 3 + 1] = by;
      pos[vi * 3 + 2] = bz + corners[k][1];
      uv[vi * 2] = corners[k][2];
      uv[vi * 2 + 1] = corners[k][3];
      meta[vi * 3] = drift;
      meta[vi * 3 + 1] = phase;
      meta[vi * 3 + 2] = op;
    }
    idx[i * 6] = v0;
    idx[i * 6 + 1] = v0 + 2;
    idx[i * 6 + 2] = v0 + 1;
    idx[i * 6 + 3] = v0 + 1;
    idx[i * 6 + 4] = v0 + 2;
    idx[i * 6 + 5] = v0 + 3;
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(pos, 3));
  geo.setAttribute("uv", new BufferAttribute(uv, 2));
  geo.setAttribute("aMist", new BufferAttribute(meta, 3));
  geo.setIndex(new BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  const mistMat = new ShaderMaterial({
    name: "river-mist-merged",
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: {
      uMap: { value: tex },
      uTime: { value: 0 },
      uColor: { value: new Color(0.055, 0.085, 0.135) },
    },
    vertexShader: `
      attribute vec3 aMist;
      uniform float uTime;
      varying vec2 vUv;
      varying float vOp;
      void main() {
        vUv = uv;
        vOp = aMist.z;
        vec3 p = position;
        p.x += sin(uTime * aMist.x + aMist.y) * 1.8;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying float vOp;
      void main() {
        vec4 s = texture2D(uMap, vUv);
        gl_FragColor = vec4(uColor * s.rgb, s.a * vOp);
      }`,
  });
  const mesh = new Mesh(geo, mistMat);
  mesh.name = "river-mist-batch";
  mesh.renderOrder = 4;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  g.add(mesh);
  return {
    group: g,
    material: mistMat,
    update(t) {
      mistMat.uniforms.uTime.value = t;
    },
  };
}

// ---------------------------------------------------------------------------
// lantern strings along the far quay + a few real lights
// ---------------------------------------------------------------------------
function buildLanterns(context, root, spots, lightRoot) {
  let emissive = context.mats.emissive(0xff9550, 4.0),
    g = new Group(),
    bulb = new CylinderGeometry(0.15, 0.15, 0.32, 8),
    cap = new BoxGeometry(0.24, 0.05, 0.24),
    cord = new BoxGeometry(0.03, 1.0, 0.03),
    capped = context.mats.get("roof_ridge");
  g.name = "backdrop-lanterns";
  spots.forEach(([x, y, z], i) => {
    let b = createMesh(bulb, emissive, { cast: false, recv: false });
    b.position.set(x, y, z);
    g.add(b);
    let c = createMesh(cap, capped, { cast: false, recv: false });
    c.position.set(x, y + 0.19, z);
    g.add(c);
    let l = createMesh(cord, capped, { cast: false, recv: false });
    l.position.set(x, y + 0.7, z);
    g.add(l);
    if (i % 4 === 0) {
      // 灯单独挂在 lightRoot 上：灯具本体要进静态合批，PointLight 不能被并掉
      let pl = new PointLight(0xff9a4a, 11, 14, 2);
      pl.position.set(x, y - 0.2, z);
      (lightRoot || root).add(pl);
    }
  });
  // 灯笼之间拉一根细钢索：原来每盏只有一根 1 m 的短绳吊在半空，上方什么都没有，
  // 夜里看就是一排悬在空中的发光方块（用户截图里的"空中漂浮的灯笼"）。
  for (let i = 1; i < spots.length; i++) {
    let [x0, y0, z0] = spots[i - 1],
      [x1, y1, z1] = spots[i],
      dx = x1 - x0,
      dz = z1 - z0,
      len = Math.hypot(dx, dz);
    if (len < 0.2 || len > 14) continue;
    let wire = createMesh(new BoxGeometry(0.035, 0.035, len + 0.1), capped, { cast: false, recv: false });
    wire.position.set((x0 + x1) / 2, (y0 + y1) / 2 + 1.2, (z0 + z1) / 2);
    wire.rotation.y = Math.atan2(dx, dz);
    g.add(wire);
  }
  root.add(g);
  return g;
}

// ---------------------------------------------------------------------------
// moored sampans
// ---------------------------------------------------------------------------
function buildSampans(context, root) {
  let wood = context.mats.get("timber"),
    tarp = context.mats.get("tarp"),
    lampMat = context.mats.emissive(0xff9550, 4.0),
    capMat = context.mats.get("roof_ridge"),
    unit = new BoxGeometry(1, 1, 1),
    lanternGeo = new CylinderGeometry(0.11, 0.11, 0.24, 8),
    g = new Group();
  g.name = "sampans";
  for (let [x, z, ry, s] of [
    [19.4, -10, 0.05, 1.0],
    [26.8, 17, -0.08, 0.92],
    [18.6, 21, 0.12, 0.8],
  ]) {
    let b = new Group();
    let hull = createMesh(unit, wood, { cast: true, recv: true });
    hull.scale.set(4.4 * s, 0.34, 1.4 * s);
    hull.position.y = -0.1;
    b.add(hull);
    let canopy = createMesh(unit, tarp, { cast: true, recv: true });
    canopy.scale.set(1.9 * s, 0.5, 1.15 * s);
    canopy.position.set(-0.4, 0.32, 0);
    b.add(canopy);
    let pole = createMesh(unit, wood, { cast: true, recv: true });
    pole.scale.set(0.05, 3.0, 0.05);
    pole.position.set(1.55 * s, 1.4, 0);
    b.add(pole);
    // 乌篷船船头挑臂与暖橘渔火灯笼（复用共享自发光材质，随静态合批 0 额外 draw call）
    let arm = createMesh(unit, wood, { cast: false, recv: false });
    arm.scale.set(0.46, 0.04, 0.04);
    arm.position.set(1.78 * s, 2.75, 0);
    b.add(arm);
    let cap = createMesh(unit, capMat, { cast: false, recv: false });
    cap.scale.set(0.18, 0.04, 0.18);
    cap.position.set(1.96 * s, 2.58, 0);
    b.add(cap);
    let bulb = createMesh(lanternGeo, lampMat, { cast: false, recv: false });
    bulb.position.set(1.96 * s, 2.43, 0);
    b.add(bulb);
    b.position.set(x, -1.44, z);
    b.rotation.y = ry;
    g.add(b);
  }
  root.add(g);
  return g;
}

// ---------------------------------------------------------------------------
// entry
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Willows: the single most recognisable silhouette of a Jiangnan canal bank.
// Painted once into a canvas, then hung as two crossed cards per tree so the
// whole row costs a couple of draw calls.
let WILLOW_TEX = null;
function willowTexture() {
  if (WILLOW_TEX) return WILLOW_TEX;
  const W = 256,
    H = 512;
  let c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  let g = c.getContext("2d");
  g.clearRect(0, 0, W, H);
  let rnd = ((n) => () => ((n = (n * 1664525 + 1013904223) % 4294967296) / 4294967296))(911);
  let palette = ["#6f7f3a", "#7d8c44", "#8f9a4c", "#5d6d33", "#9aa356"];
  for (let i = 0; i < 34; i++) {
    let sx = 12 + rnd() * (W - 24),
      len = H * (0.42 + rnd() * 0.56),
      sway = 6 + rnd() * 26,
      dir = rnd() < 0.5 ? -1 : 1,
      col = palette[(rnd() * palette.length) | 0],
      wdt = 0.9 + rnd() * 1.7;
    g.strokeStyle = col;
    g.lineWidth = wdt;
    g.beginPath();
    g.moveTo(sx, 0);
    for (let t = 0; t <= 1.001; t += 0.05) {
      let y = t * len,
        x = sx + Math.sin(t * 3.1) * sway * 0.35 * dir + t * 10 * dir;
      g.lineTo(x, y);
    }
    g.stroke();
    // leaves: little tapered dashes either side of the strand
    for (let k = 0; k < 16; k++) {
      let t = 0.15 + rnd() * 0.85,
        y = t * len,
        x = sx + Math.sin(t * 3.1) * sway * 0.35 * dir + t * 10 * dir,
        ang = (rnd() - 0.5) * 1.5,
        ll = 5 + rnd() * 9;
      g.save();
      g.translate(x, y);
      g.rotate(ang);
      g.fillStyle = col;
      g.fillRect(-0.7, 0, 1.4, ll);
      g.restore();
    }
  }
  WILLOW_TEX = new CanvasTexture(c);
  WILLOW_TEX.colorSpace = SRGBColorSpace;
  WILLOW_TEX.magFilter = LinearMipmapLinearFilter;
  WILLOW_TEX.needsUpdate = true;
  return WILLOW_TEX;
}

function buildWillows(context, spots, seed) {
  spots = []; // willows are off: the drooping cards read as drifting green sheets
  if (!spots.length) return new Group();
  let rnd = rngFrom(seed),
    quad = new PlaneGeometry(1, 1),
    cards = new Batch(),
    trunks = new Batch(),
    trunkGeo = new CylinderGeometry(0.16, 0.24, 3.2, 6, 1, true);
  for (let [x, z] of spots) {
    let h = 6.0 + rnd() * 2.6,
      w = h * (0.78 + rnd() * 0.26),
      ry = rnd() * PI,
      yy = 0.6 + rnd() * 0.5;
    cards.add(quad, mat(x, yy + h / 2, z, 0, ry, 0, w, h, 1));
    cards.add(quad, mat(x, yy + h / 2, z, 0, ry + PI / 2, 0, w, h, 1));
    trunks.add(trunkGeo, mat(x, 1.5, z, 0, ry, 0, 1, 1, 1));
  }
  let matCard = new MeshStandardMaterial({
    map: willowTexture(),
    transparent: false,
    alphaTest: 0.4,
    side: DoubleSide,
    roughness: 0.95,
    metalness: 0,
    color: 0xc7d0b2,
  });
  matCard.name = "willow_card";
  let mesh = createMesh(cards.geometry(), matCard, { cast: false, recv: true });
  mesh.name = "willow_grove";
  let trunkMesh = createMesh(trunks.geometry(), context.mats.get("timber"), { cast: true, recv: true });
  trunkMesh.name = "willow_trunks";
  mesh.add(trunkMesh);
  return mesh;
}

// 月渡河灯：沿运河顺流轻漂的 18 盏莲花纸灯 + 贴水金色灯晕波圈（双 InstancedMesh，零每帧对象分配，
// 自发光与灯晕随 daycycle 自动同步——雨夜与暮色暖晕映水，白昼自动收为清雅素纸莲灯）。
function buildRiverLanterns(seed) {
  const rnd = rngFrom(seed);
  const count = 18;
  const geo = new CylinderGeometry(0.175, 0.072, 0.165, 6);
  const mat = new MeshStandardMaterial({
    name: "river_lantern",
    color: 0xffebd0,
    emissive: 0xff922e,
    emissiveIntensity: 3.6,
    roughness: 0.45,
    metalness: 0,
  });
  const mesh = new InstancedMesh(geo, mat, count);
  mesh.name = "river-lanterns";
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;

  const haloGeo = new PlaneGeometry(1.65, 1.65).rotateX(-PI / 2);
  const haloMat = new ShaderMaterial({
    name: "river-lantern-halo",
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uGlow: { value: 1.38 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        vUv = uv;
        vec4 lp = vec4(position, 1.0);
        vPhase = 0.0;
        #ifdef USE_INSTANCING
          lp = instanceMatrix * lp;
          vPhase = instanceMatrix[3][0] * 0.7 + instanceMatrix[3][2] * 0.5;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * lp;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uGlow;
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        vec2 p = vUv - 0.5;
        float r = length(p) * 2.0;
        float core = exp(-r * r * 5.2);
        float rim = smoothstep(1.0, 0.08, r);
        float rip = 0.80 + 0.20 * sin(r * 15.0 - uTime * 3.4 + vPhase);
        float a = core * rim * rip * clamp(uGlow * 0.52, 0.0, 0.85);
        if (a < 0.004) discard;
        vec3 col = mix(vec3(0.96, 0.38, 0.08), vec3(1.0, 0.78, 0.38), core);
        gl_FragColor = vec4(col * a, a);
      }`,
  });
  const haloMesh = new InstancedMesh(haloGeo, haloMat, count);
  haloMesh.name = "river-lantern-halos";
  haloMesh.renderOrder = 3;
  haloMesh.castShadow = false;
  haloMesh.receiveShadow = false;
  haloMesh.frustumCulled = false;

  const items = [];
  const arr = mesh.instanceMatrix.array;
  const harr = haloMesh.instanceMatrix.array;
  for (let i = 0; i < count; i++) {
    const x = 18.1 + rnd() * 10.3;
    const z = -34 + (i / count) * 68 + (rnd() - 0.5) * 3.0;
    const speed = 0.24 + rnd() * 0.22;
    const phase = rnd() * PI * 2;
    const scale = 0.85 + rnd() * 0.35;
    items.push({ x, z, speed, phase, scale });
    const off = i * 16;
    arr[off] = scale;
    arr[off + 5] = scale;
    arr[off + 10] = scale;
    arr[off + 12] = x;
    arr[off + 13] = -1.49;
    arr[off + 14] = z;
    arr[off + 15] = 1;
    harr[off] = scale * 1.15;
    harr[off + 5] = 1;
    harr[off + 10] = scale * 1.15;
    harr[off + 12] = x;
    harr[off + 13] = -1.485;
    harr[off + 14] = z;
    harr[off + 15] = 1;
  }
  mesh.instanceMatrix.needsUpdate = true;
  haloMesh.instanceMatrix.needsUpdate = true;

  return {
    mesh,
    haloMesh,
    haloMat,
    update(t, dt) {
      haloMat.uniforms.uTime.value = t;
      const a = mesh.instanceMatrix.array;
      const ha = haloMesh.instanceMatrix.array;
      for (let i = 0; i < count; i++) {
        const it = items[i];
        it.z -= it.speed * dt;
        if (it.z < -36) it.z += 72;
        const off = i * 16;
        const curX = it.x + Math.sin(t * 0.45 + it.phase) * 0.28;
        a[off + 12] = curX;
        a[off + 13] = -1.49 + Math.sin(t * 1.65 + it.phase) * 0.022;
        a[off + 14] = it.z;
        ha[off + 12] = curX;
        ha[off + 13] = -1.485 + Math.sin(t * 1.65 + it.phase) * 0.014;
        ha[off + 14] = it.z;
      }
      mesh.instanceMatrix.needsUpdate = true;
      haloMesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export function createTownscapeBackdrop(context) {
  let root = new Group();
  root.name = "backdrop";

  let grove = buildBambooGrove(
    context,
    [
      // behind the north row（外墙背沿 z≈-13.1、出檐到 -13.8；离檐口再留 2.9 m）
      { x0: -44, x1: -2, z0: -22.5, z1: -16.8, count: 30, h0: 6.6, h1: 9.2 },
      // behind the south row（外墙背沿 23.0、出檐 23.7 → z0 26.7；远景村屋再靠 farTownRects 避让）
      { x0: -44, x1: 16, z0: 26.7, z1: 36, count: 34, h0: 6.6, h1: 9.2 },
      // far bank, across the canal
      { x0: 38, x1: 51.5, z0: -46, z1: -22, count: 0, h0: 6.2, h1: 8.6 }, { x0: 38, x1: 51.5, z0: -2, z1: 46, count: 0, h0: 6.2, h1: 8.6 },
      // west rim, closes the street at the vanishing point
      { x0: -54, x1: -44, z0: -22, z1: 26, count: 16, h0: 6.2, h1: 8.6 },
      // 滨水三簇（恢复，2026-12-16 晚）：原来撒在 x 14.4..15.8，紧贴 x≈15.9 的石栏，
      // 竹冠盖过栏墙 → 竹竿穿石栏。现改成矮竹（3.4~4.6 m）、西移 2 m 到 x 12.4..13.5，
      // clear 2.2：冠幅最大约 2.2 m，离石栏外沿 15.79 仍有余量；桥头 z -2.7..4.5 是桥面
      // 与桥台，中间那簇改到桥北 z -9.5..-4.6。落点仍走碰撞过滤，挡住就跳过。
      { x0: 12.4, x1: 13.5, z0: -25.5, z1: -16.0, count: 4, h0: 3.4, h1: 4.6, clear: 2.2 },
      { x0: 12.4, x1: 13.5, z0: -9.5, z1: -4.6, count: 3, h0: 3.4, h1: 4.4, clear: 2.2 },
      { x0: 12.4, x1: 13.5, z0: 5.5, z1: 14.5, count: 4, h0: 3.4, h1: 4.6, clear: 2.2 },
    ],
    7,
  );
  // 远景里除了雾片都是静态的：先全放进 staticPart，最后按材质合成一小批
  // （102 → 十几），雾片保持单独建，因为 update() 要逐张漂移位置。
  let staticPart = new Group();
  staticPart.name = "backdrop-static";
  staticPart.add(grove);

  staticPart.add(
    buildWillows(
      context,
      [
        // far bank, softer and further back
        [30.9, -24.0], [31.2, -16.0], [30.8, -8.5], [31.0, 13.0], [31.1, 20.0],
      ],
      23,
    ),
  );
  // 这一段远景村原来铺在 x 38.5..47 —— 正好压在 x=45.5 那排对岸铺面（42.7..48.3）上，
  // 从运河看过去只看到一堵无门无窗的蓝灰箱子墙，铺面的门、匾、亮窗全被挡住。
  // 挪到铺面背后（x 52..64），对岸就有了「前面一排铺面 + 后面一排村屋」的层次。
  for (let seg of [[-30, -7], [15, 28]]) staticPart.add(buildVillage(context, { x0: 38.5, x1: 47, z0: seg[0], z1: seg[1], count: 6, seed: 55 + seg[0] }));
  staticPart.add(buildVillage(context, { x0: 48, x1: 64, z0: -48, z1: 42, count: 16, seed: 91 }));

  let spots = [];
  for (let z = -28; z <= 28; z += 4.6) spots.push([31.0, 3.1, z]);
  for (let x = 36; x <= 45; x += 3.4) spots.push([x, 4.2, 26.5]);
  buildLanterns(context, staticPart, spots, root);
  buildSampans(context, staticPart, root);
  root.add(batchStaticMeshes(staticPart));

  let mist = buildMist(12);
  root.add(mist.group);
  let riverLanterns = buildRiverLanterns(37);
  root.add(riverLanterns.mesh);
  root.add(riverLanterns.haloMesh);
  context.scene.add(root);

  let tris = 0,
    meshes = 0;
  root.traverse((o) => {
    if (o.isMesh) {
      meshes++;
      let g = o.geometry;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
  });

  let t = 0;
  return {
    update(dt) {
      t += dt;
      mist.update(t);
      riverLanterns.update(t, dt);
    },
    root,
    mistGroup: mist.group,
    mistMaterial: mist.material,
    riverLanterns: riverLanterns.mesh,
    riverLanternHalos: riverLanterns.haloMesh,
    riverHaloMaterial: riverLanterns.haloMat,
    boat: new Group(),
    crane: null,
    ship: null,
    skyline: root,
    gulls: null,
    lamps: null,
    colliders: [],
    spreader: null,
    boatBase: new Vector3(24, -1.4, 6),
    extractionPoint: new Vector3(34.5, 0, 4),
    shipName: "鏈堟浮",
    craneId: "闆ㄥ贩",
    stats: { tris: Math.round(tris), drawCalls: meshes },
  };
}
