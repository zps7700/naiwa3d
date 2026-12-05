// =============================================================================
// 鏈堟浮 路 闆ㄥ贩 鈥?the world beyond the play space.
//
// A Jiangnan canal at blue hour: bamboo groves leaning over the water, a
// far-bank village with lit lattice windows, strings of lanterns, moored
// sampans and slow river mist. Everything is procedural geometry plus
// canvas-painted foliage 鈥?no external art assets.
// =============================================================================

import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  ConeGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from "../../vendor/three-r180.js";
import { createMesh } from "../../core/geometry.js";

const PI = Math.PI;

function rngFrom(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function mat(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new Matrix4().makeRotationFromEuler(new Euler(rx, ry, rz, "YXZ"));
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
    const p = geo.attributes.position,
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
    const g = new BufferGeometry();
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
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const g = cv.getContext("2d");
  g.clearRect(0, 0, W, H);
  const rnd = rngFrom(31337);

  // stalks: slightly bowed vertical culms, lighter toward the crown
  const stalks = 16;
  for (let s = 0; s < stalks; s++) {
    const x0 = 30 + rnd() * (W - 60),
      bow = (rnd() - 0.5) * 46,
      w0 = 5 + rnd() * 7,
      top = H * (0.03 + rnd() * 0.08),
      dark = 0.55 + rnd() * 0.3;
    const grad = g.createLinearGradient(0, H, 0, top);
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
      const t = (H - y) / (H - top),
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
    const cx = rnd() * W,
      cy = H * (0.02 + rnd() * 0.62),
      spread = 22 + rnd() * 66,
      blades = 5 + Math.floor(rnd() * 7);
    for (let b = 0; b < blades; b++) {
      const a = (rnd() - 0.5) * 2.5,
        len = 26 + rnd() * 44,
        wid = 2.4 + rnd() * 3.2,
        col = leafColors[Math.floor(rnd() * leafColors.length)];
      g.save();
      g.translate(cx + (rnd() - 0.5) * spread, cy + (rnd() - 0.5) * spread * 0.7);
      g.rotate(a);
      const lg = g.createLinearGradient(0, 0, 0, len);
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
  const tex = new CanvasTexture(cv);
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
  // 512 才够近看：256 在 0.3~0.5 m 的卡片上等于把每片叶放大了 3 倍。
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d");
  g.clearRect(0, 0, S, S);
  const rnd = ((n) => () => ((n = (n * 1664525 + 1013904223) % 4294967296) / 4294967296))(4242);
  const palette = ["#5d7433", "#6f8640", "#80974b", "#4d6230", "#8d9c58", "#667d3a"];
  // Dense sprays: with only a few thin leaves the mipmaps averaged the alpha
  // channel down and alphaTest ate the whole card at any distance.
  for (let twig = 0; twig < 9; twig++) {
    const x0 = 20 + rnd() * (S - 40),
      y0 = S - 4,
      ang = -Math.PI / 2 + (rnd() - 0.5) * 1.5,
      len = 70 + rnd() * 95;
    const x1 = x0 + Math.cos(ang) * len,
      y1 = y0 + Math.sin(ang) * len;
    g.strokeStyle = "#4a5c2c";
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    const leaves = 16 + ((rnd() * 10) | 0);
    for (let i = 0; i < leaves; i++) {
      const t = 0.12 + (i / leaves) * 0.88,
        lx = x0 + (x1 - x0) * t,
        ly = y0 + (y1 - y0) * t,
        a = ang + (rnd() - 0.5) * 2.0,
        ll = 20 + rnd() * 30,
        lw = 3.6 + rnd() * 3.0;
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
  // 之前为了不让 mipmap 把 alpha 平均掉就关掉 mip，代价是远处整片闪；512 + 更密的叶让 mip 有东西可平均。
  LEAF_TEX.minFilter = LinearMipmapLinearFilter;
  LEAF_TEX.generateMipmaps = true;
  LEAF_TEX.anisotropy = 4;
  LEAF_TEX.needsUpdate = true;
  return LEAF_TEX;
}

function buildBambooGrove(context, runs, seed) {
  const rnd = rngFrom(seed),
    culms = new Batch(),
    leaves = new Batch(),
    // 竹丛下部的叶按更暗的一档单独成一批：光从上面来，下半截本来就该压暗，
    // 否则整丛是一块均匀的荧光绿，远看像塑料。
    leavesLow = new Batch(),
    quad = new PlaneGeometry(1, 1),
    culmGeo = new CylinderGeometry(0.62, 1, 1, 4, 1, true),
    beds = new Batch(),
    disc = new CircleGeometry(1, 16).rotateX(-Math.PI / 2),
    mound = new ConeGeometry(1, 1, 16, 1, true),
    bedSpots = [];

  for (const run of runs) {
    for (let i = 0; i < run.count; i++) {
      const x = run.x0 + rnd() * (run.x1 - run.x0),
        z = run.z0 + rnd() * (run.z1 - run.z0),
        h = run.h0 + rnd() * (run.h1 - run.h0),
        n = 5 + ((rnd() * 4) | 0);
      for (let k = 0; k < n; k++) {
        const ox = (rnd() - 0.5) * 1.5,
          oz = (rnd() - 0.5) * 1.5,
          hh = h * (0.82 + rnd() * 0.3),
          rr = 0.022 + rnd() * 0.016,
          lean = (rnd() - 0.5) * 0.16,
          lean2 = (rnd() - 0.5) * 0.16;
        // the cylinder pivot is at its centre, so shift by half the height
        culms.add(culmGeo, mat(x + ox + lean * hh * 0.5, hh / 2, z + oz + lean2 * hh * 0.5, lean2, 0, -lean, rr * 2, hh, rr * 2));
        // 竹节：同一根竹竿上每隔 0.13h 套一圈微鼓的短环（同一 batch、同一材质，
        // 只靠加粗和明暗读出来）。没有节，整丛就是一把绿色圆棍。
        for (let nd = 0.18; nd < 0.94; nd += 0.20) {
          const ny = hh * nd,
            nx = x + ox + lean * ny,
            nz = z + oz + lean2 * ny;
          culms.add(culmGeo, mat(nx, ny, nz, lean2, 0, -lean, rr * 2.7, hh * 0.014, rr * 2.7));
        }
        // leaf sprays along the top half of each culm
        const sprays = 13 + ((rnd() * 5) | 0);
        for (let sIdx = 0; sIdx < sprays; sIdx++) {
          const f = 0.5 + (sIdx / sprays) * 0.45 + rnd() * 0.08,
            ly = hh * f,
            lx = x + ox + lean * ly,
            lz = z + oz + lean2 * ly,
            sz = 0.30 + rnd() * 0.24,
            ra = rnd() * Math.PI;
          const bucket = f < 0.72 ? leavesLow : leaves;
          // 每处叶簇三片交叉卡：两片正交的宽叶 + 一片略小、转 45° 的补片，
          // 只两片时从侧后方看会变薄片，三片之后各个角度都有体积。
          bucket.add(quad, mat(lx, ly, lz, (rnd() - 0.5) * 0.5, ra, (rnd() - 0.5) * 0.35, sz * 2.0, sz * 1.0, 1));
          bucket.add(quad, mat(lx, ly, lz, (rnd() - 0.5) * 0.5, ra + Math.PI / 2, (rnd() - 0.5) * 0.35, sz * 2.0, sz * 1.0, 1));
          bucket.add(quad, mat(lx, ly - sz * 0.08, lz, (rnd() - 0.5) * 0.4, ra + Math.PI / 4, (rnd() - 0.5) * 0.3, sz * 1.5, sz * 0.78, 1));
        }
      }
      const br = 1.7 + rnd() * 1.0;
      bedSpots.push([x, z, br]);
      beds.add(disc, mat(x, 0.09, z, 0, rnd() * PI, 0, br, 1, br));
      beds.add(mound, mat(x, 0.06, z, 0, rnd() * PI, 0, br * 0.9, 0.3, br * 0.9));
    }
  }

  const bedMesh = createMesh(beds.geometry(), context.mats.get("soil_bed"), { cast: false, recv: true });
  bedMesh.name = "bamboo_beds";
  bedMesh.renderOrder = 1;
  context.scene.add(bedMesh);

  const culmMat = context.mats.get("paint_green", { color: 0x44532a });
  culmMat.name = "bamboo_culm";
  const culmMesh = createMesh(culms.geometry(), culmMat, { cast: true, recv: false });
  culmMesh.name = "bamboo_culms";

  const leafMat = new MeshStandardMaterial({
    map: bambooLeafTexture(),
    transparent: false,
    alphaTest: 0.24,
    side: DoubleSide,
    roughness: 0.88,
    metalness: 0,
    color: 0x7f9459,
  });
  leafMat.name = "bamboo_leaf";
  const leafMesh = createMesh(leaves.geometry(), leafMat, { cast: true, recv: false });
  leafMesh.name = "bamboo_leaves";

  const leafLowMat = leafMat.clone();
  leafLowMat.color = new Color(0x4c6236);
  leafLowMat.name = "bamboo_leaf_low";
  const leafLowMesh = createMesh(leavesLow.geometry(), leafLowMat, { cast: false, recv: false });
  leafLowMesh.name = "bamboo_leaves_low";

  const root = new Group();
  root.name = "bamboo-grove";
  root.add(culmMesh);
  root.add(leafMesh);
  root.add(leafLowMesh);
  return root;
}

// ---------------------------------------------------------------------------
// far-bank village: solid gabled houses with lit lattice windows
// ---------------------------------------------------------------------------
function buildVillage(context, opts) {
  const rnd = rngFrom(opts.seed || 99),
    walls = new Batch(),
    roofs = new Batch(),
    windows = new Batch(),
    trims = new Batch(),
    unit = new BoxGeometry(1, 1, 1);
  for (let i = 0; i < opts.count; i++) {
    const x = opts.x0 + rnd() * (opts.x1 - opts.x0),
      z = opts.z0 + rnd() * (opts.z1 - opts.z0),
      w = 4.5 + rnd() * 6,
      d = 4.5 + rnd() * 5,
      h = 3.2 + rnd() * 4,
      rise = 1.5 + rnd() * 1.0,
      ry = (rnd() - 0.5) * 0.5;
    // keep a clear forecourt around the watchtower so it can be seen at all
    if (Math.hypot(x - 35.2, z + 13) < 15) continue;
    walls.add(unit, mat(x, h / 2, z, 0, ry, 0, w, h, d));
    const slopeLen = Math.hypot(d / 2, rise) + 0.5,
      ang = Math.atan2(rise, d / 2);
    for (const s of [-1, 1])
      roofs.add(
        unit,
        mat(x, h + rise / 2, z + (s * d) / 4, s > 0 ? ang : -ang, ry, 0, w + 1.3, 0.26, slopeLen),
      );
    roofs.add(unit, mat(x, h + rise + 0.06, z, 0, ry, 0, w + 1.3, 0.22, 0.4));
    // eave line: a dark beam along the canal-facing side
    trims.add(unit, mat(x - w / 2 - 0.04, h - 0.16, z, 0, ry, 0, 0.16, 0.3, d + 1.2));
    // lit lattice windows, larger and brighter than street lights
    const cols = Math.max(1, Math.round(w / 2.4));
    for (let c = 0; c < cols; c++) {
      if (rnd() < 0.28) continue;
      const wy = 1.35 + rnd() * Math.max(0.3, h - 2.1),
        wz = z - d * 0.3 + (d * 0.6 * (c + 0.5)) / cols,
        ww = 0.95 + rnd() * 0.5,
        wh = 0.9 + rnd() * 0.45;
      windows.add(unit, mat(x - w / 2 - 0.07, wy, wz, 0, 0, 0, 0.12, wh, ww));
      trims.add(unit, mat(x - w / 2 - 0.12, wy, wz, 0, 0, 0, 0.1, wh + 0.16, ww + 0.16));
    }
  }
  const wallMat = context.mats.get("plaster_stained", { color: 0x8f96a0 }),
    roofMat = context.mats.get("roof_tile"),
    winMat = context.mats.get("window_paper"),
    trimMat = context.mats.get("timber");
  const g = new Group();
  g.name = "far-village";
  g.add(createMesh(walls.geometry(), wallMat, { cast: false, recv: true }));
  g.add(createMesh(roofs.geometry(), roofMat, { cast: false, recv: true }));
  g.add(createMesh(trims.geometry(), trimMat, { cast: false, recv: true }));
  g.add(createMesh(windows.geometry(), winMat, { cast: false, recv: false }));
  return g;
}

// ---------------------------------------------------------------------------
// river mist: soft horizontal sheets that catch the moonlight
// ---------------------------------------------------------------------------
function mistTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d"),
    g = x.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, "rgba(255,255,255,0.6)");
  g.addColorStop(0.45, "rgba(255,255,255,0.28)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  return t;
}

function buildMist(seed) {
  const tex = mistTexture(),
    g = new Group(),
    sheets = [],
    rnd = rngFrom(seed);
  g.name = "river-mist";
  for (let i = 0; i < 14; i++) {
    const m = new Mesh(
      new PlaneGeometry(20 + rnd() * 24, 9 + rnd() * 9),
      new MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        color: 0xa8bccd,
        opacity: 0.10 + rnd() * 0.16,
      }),
    );
    m.rotation.x = -PI / 2;
    m.position.set(15 + rnd() * 18, 0.25 + rnd() * 1.5, -30 + rnd() * 60);
    m.renderOrder = 4;
    m.userData = { drift: 0.10 + rnd() * 0.22, baseX: m.position.x, phase: rnd() * 9 };
    sheets.push(m);
    g.add(m);
  }
  return {
    group: g,
    update(t) {
      for (const m of sheets)
        m.position.x = m.userData.baseX + Math.sin(t * m.userData.drift + m.userData.phase) * 1.8;
    },
  };
}

// ---------------------------------------------------------------------------
// lantern strings along the far quay + a few real lights
// ---------------------------------------------------------------------------
function buildLanterns(context, root, spots) {
  const emissive = context.mats.emissive(0xff9550, 4.0),
    g = new Group(),
    bulb = new CylinderGeometry(0.15, 0.15, 0.32, 8),
    cap = new BoxGeometry(0.24, 0.05, 0.24),
    cord = new BoxGeometry(0.03, 1.0, 0.03),
    capped = context.mats.get("roof_ridge");
  g.name = "backdrop-lanterns";
  spots.forEach(([x, y, z], i) => {
    const b = createMesh(bulb, emissive, { cast: false, recv: false });
    b.position.set(x, y, z);
    g.add(b);
    const c = createMesh(cap, capped, { cast: false, recv: false });
    c.position.set(x, y + 0.19, z);
    g.add(c);
    const l = createMesh(cord, capped, { cast: false, recv: false });
    l.position.set(x, y + 0.7, z);
    g.add(l);
    if (i % 4 === 0) {
      const pl = new PointLight(0xff9a4a, 11, 14, 2);
      pl.position.set(x, y - 0.2, z);
      g.add(pl);
    }
  });
  // 灯笼之间拉一根细钢索：原来每盏只有一根 1 m 的短绳吊在半空，上方什么都没有，
  // 夜里看就是一排悬在空中的发光方块（用户截图里的"空中漂浮的灯笼"）。
  for (let i = 1; i < spots.length; i++) {
    const [x0, y0, z0] = spots[i - 1],
      [x1, y1, z1] = spots[i],
      dx = x1 - x0,
      dz = z1 - z0,
      len = Math.hypot(dx, dz);
    if (len < 0.2 || len > 14) continue;
    const wire = createMesh(new BoxGeometry(0.035, 0.035, len + 0.1), capped, { cast: false, recv: false });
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
  const wood = context.mats.get("timber"),
    tarp = context.mats.get("tarp"),
    unit = new BoxGeometry(1, 1, 1),
    g = new Group();
  g.name = "sampans";
  for (const [x, z, ry, s] of [
    [19.4, -10, 0.05, 1.0],
    [26.8, 17, -0.08, 0.92],
    [18.6, 21, 0.12, 0.8],
  ]) {
    const b = new Group();
    const hull = createMesh(unit, wood, { cast: true, recv: true });
    hull.scale.set(4.4 * s, 0.34, 1.4 * s);
    hull.position.y = -0.1;
    b.add(hull);
    const canopy = createMesh(unit, tarp, { cast: true, recv: true });
    canopy.scale.set(1.9 * s, 0.5, 1.15 * s);
    canopy.position.set(-0.4, 0.32, 0);
    b.add(canopy);
    const pole = createMesh(unit, wood, { cast: true, recv: true });
    pole.scale.set(0.05, 3.4, 0.05);
    pole.position.set(1.5, 1.6, 0);
    b.add(pole);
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
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  g.clearRect(0, 0, W, H);
  const rnd = ((n) => () => ((n = (n * 1664525 + 1013904223) % 4294967296) / 4294967296))(911);
  const palette = ["#6f7f3a", "#7d8c44", "#8f9a4c", "#5d6d33", "#9aa356"];
  for (let i = 0; i < 34; i++) {
    const sx = 12 + rnd() * (W - 24),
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
      const y = t * len,
        x = sx + Math.sin(t * 3.1) * sway * 0.35 * dir + t * 10 * dir;
      g.lineTo(x, y);
    }
    g.stroke();
    // leaves: little tapered dashes either side of the strand
    for (let k = 0; k < 16; k++) {
      const t = 0.15 + rnd() * 0.85,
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
  const rnd = rngFrom(seed),
    quad = new PlaneGeometry(1, 1),
    cards = new Batch(),
    trunks = new Batch(),
    trunkGeo = new CylinderGeometry(0.16, 0.24, 3.2, 6, 1, true);
  for (const [x, z] of spots) {
    const h = 6.0 + rnd() * 2.6,
      w = h * (0.78 + rnd() * 0.26),
      ry = rnd() * PI,
      yy = 0.6 + rnd() * 0.5;
    cards.add(quad, mat(x, yy + h / 2, z, 0, ry, 0, w, h, 1));
    cards.add(quad, mat(x, yy + h / 2, z, 0, ry + PI / 2, 0, w, h, 1));
    trunks.add(trunkGeo, mat(x, 1.5, z, 0, ry, 0, 1, 1, 1));
  }
  const matCard = new MeshStandardMaterial({
    map: willowTexture(),
    transparent: false,
    alphaTest: 0.4,
    side: DoubleSide,
    roughness: 0.95,
    metalness: 0,
    color: 0xc7d0b2,
  });
  matCard.name = "willow_card";
  const mesh = createMesh(cards.geometry(), matCard, { cast: false, recv: true });
  mesh.name = "willow_grove";
  const trunkMesh = createMesh(trunks.geometry(), context.mats.get("timber"), { cast: true, recv: true });
  trunkMesh.name = "willow_trunks";
  mesh.add(trunkMesh);
  return mesh;
}

export function createTownscapeBackdrop(context) {
  const root = new Group();
  root.name = "backdrop";

  const grove = buildBambooGrove(
    context,
    [
      // behind the north row
      { x0: -44, x1: -2, z0: -21, z1: -14, count: 30, h0: 6.6, h1: 9.2 },
      // behind the south row
      { x0: -44, x1: 16, z0: 24, z1: 34, count: 34, h0: 6.6, h1: 9.2 },
      // far bank, across the canal
      { x0: 38, x1: 51.5, z0: -46, z1: -22, count: 0, h0: 6.2, h1: 8.6 }, { x0: 38, x1: 51.5, z0: -2, z1: 46, count: 0, h0: 6.2, h1: 8.6 },
      // west rim, closes the street at the vanishing point
      { x0: -54, x1: -44, z0: -22, z1: 26, count: 16, h0: 6.2, h1: 8.6 },
      // the near quay: a low grove right behind the west bank railing, so the
      // canal edge is not a bare strip of stone. Kept short (4.2~6.0 m) on
      // purpose: tall bamboo here would wall off the water from the street.
      { x0: 14.4, x1: 15.8, z0: -25.5, z1: -15.5, count: 4, h0: 3.4, h1: 4.6 },
      { x0: 14.4, x1: 15.8, z0: -8.5, z1: -1.5, count: 3, h0: 3.4, h1: 4.4 },
      { x0: 14.4, x1: 15.8, z0: 5.5, z1: 14.5, count: 4, h0: 3.4, h1: 4.6 },
    ],
    7,
  );
  root.add(grove);

  root.add(
    buildWillows(
      context,
      [
        // far bank, softer and further back
        [30.9, -24.0], [31.2, -16.0], [30.8, -8.5], [31.0, 13.0], [31.1, 20.0],
      ],
      23,
    ),
  );
  for (const seg of [[-30, -7], [15, 28]]) root.add(buildVillage(context, { x0: 38.5, x1: 47, z0: seg[0], z1: seg[1], count: 6, seed: 55 + seg[0] }));
  root.add(buildVillage(context, { x0: 48, x1: 64, z0: -48, z1: 42, count: 16, seed: 91 }));

  const spots = [];
  for (let z = -28; z <= 28; z += 4.6) spots.push([31.0, 3.1, z]);
  for (let x = 36; x <= 45; x += 3.4) spots.push([x, 4.2, 26.5]);
  buildLanterns(context, root, spots);
  buildSampans(context, root);

  const mist = buildMist(12);
  root.add(mist.group);
  context.scene.add(root);

  let tris = 0,
    meshes = 0;
  root.traverse((o) => {
    if (o.isMesh) {
      meshes++;
      const g = o.geometry;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
  });

  let t = 0;
  return {
    update(dt) {
      t += dt;
      mist.update(t);
    },
    root,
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
