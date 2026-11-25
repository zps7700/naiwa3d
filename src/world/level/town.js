// =============================================================================
// 鏈堟浮 路 闆ㄥ贩  (Yue Du 路 Rain Lane)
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
  Group,
  LinearMipmapLinearFilter,
  PlaneGeometry,
  PointLight,
  SRGBColorSpace,
  Vector3,
} from "../../vendor/three-r180.js";
import { createMesh } from "../../core/geometry.js";

const PI = Math.PI;

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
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
function localFrame(t, ox, oy, oz, ry) {
  let c = Math.cos(ry),
    s = Math.sin(ry),
    buf = new Group();
  buf.name = "house-block";
  buf.position.set(ox, oy, oz);
  buf.rotation.y = ry;
  t.staticRoot.add(buf);
  let put = (mesh) => {
    // bake the local transform into the geometry, then hand it to the builder's
    // own add() at world origin so batching sees a plain mesh. The frame group
    // carries the world placement, so the mesh itself must stay at identity 鈥?    // setting it to the frame origin as well would move every building twice.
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
      let m = createMesh(new (t.THREE.BoxGeometry)(w, h, d), t.M(mat), {
        cast: o.cast !== false,
        recv: o.recv !== false,
      });
      m.position.set(x, y, z);
      if (o.r) m.rotation.set(o.r[0] || 0, o.r[1] || 0, o.r[2] || 0);
      return put(m);
    },
    geo(mat, g, x, y, z, o = {}) {
      let m = createMesh(g, t.M(mat), { cast: o.cast !== false, recv: o.recv !== false });
      m.position.set(x || 0, y || 0, z || 0);
      if (o.r) m.rotation.set(o.r[0] || 0, o.r[1] || 0, o.r[2] || 0);
      return put(m);
    },
    world(lx, lz) {
      return [ox + lx * c + lz * s, oz - lx * s + lz * c];
    },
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
  let n = p.n || 12,
    m = p.m || 6,
    span = Math.max(p.x1 - p.x0, 0.001),
    pos = [],
    uv = [],
    idx = [];
  for (let i = 0; i <= n; i++) {
    let s = i / n,
      e = (s - 1) * (s - 1),
      w = Math.max(0, 1 - s * 2.6),
      kick = p.lift * (e * 0.72 + w * w * 0.55),
      sag = Math.sin(PI * s) * p.sag,
      z = p.zEave + (p.zRidge - p.zEave) * s,
      y = p.yEave + (p.yRidge - p.yEave) * s + kick - sag,
      wob = Math.sin(s * 21.3 + p.seed) * 0.008;
    for (let j = 0; j <= m; j++) {
      let f = j / m,
        x = p.x0 + span * f,
        // slight barrel across the slope so it is not a flat plane
        b = Math.sin(f * PI) * 0.05;
      pos.push(x, y + b + wob, z);
      uv.push(x, Math.sqrt((z - p.zEave) ** 2 + (y - p.yEave) ** 2) * 0.86);
    }
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      let a = i * (m + 1) + j,
        b = a + 1,
        c = a + m + 1,
        d = c + 1;
      // faces must point up: with s running eave->ridge the cross product flips
      // sign with the travel direction in z, so pick the winding per slope
      if (p.zRidge > p.zEave) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  let g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Triangle wall that closes the end of a gable roof (灞卞). Without it the roof
// reads as an open lid: you see straight into the roof void from the ends.
function gableEndGeometry(w, d, yEave, yRidge) {
  let hw = w / 2,
    hd = d / 2,
    pos = [-hw, yEave, -hd, -hw, yEave, hd, -hw, yRidge, 0, hw, yEave, -hd, hw, yEave, hd, hw, yRidge, 0];
  let uv = [0, yEave, d, yEave, d / 2, yRidge, 0, yEave, d, yEave, d / 2, yRidge];
  let idx = [0, 1, 2, 5, 4, 3];
  let g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Two-slope 纭北 roof in the local frame: ridge along X.
function addRoof(F, o) {
  let halfW = o.w / 2 + (o.eaveX ?? 0.55),
    zF = o.d / 2 + (o.eaveZ ?? 0.7),
    zR = o.d / 2 - (o.inset ?? 0.5),
    lift = o.lift ?? 0.42,
    // the eave tip is lifted by 1.27*lift, so the base has to start that much
    // lower: otherwise the tiles float above the wall and read as an open lid
    yE = o.y - lift * 1.27 + 0.05,
    yR = o.y + o.rise;
  for (let side of [1, -1]) {
    let g = roofSlope({
      x0: -halfW,
      x1: halfW,
      zEave: side * zF,
      zRidge: side * zR,
      yEave: yE,
      yRidge: yR,
      lift,
      sag: o.sag ?? 0.1,
      seed: o.seed || 0,
    });
    F.geo("roof_tile", g);
  }
  // gable in-fill: plaster triangle from eave line to ridge at both ends
  for (let sx of [-1, 1]) if (o.gable !== false) F.geo(o.gableMat || "plaster_stained", gableEndGeometry(o.w - 0.02, o.d - 0.02, o.y, yR - 0.02), sx * (o.w / 2 - 0.01), 0, 0);
  // ridge capping + swept ends
  F.box("roof_ridge", o.w + 0.5, 0.16, 0.4, 0, yR + 0.08, 0);
  F.box("roof_ridge", o.w + 0.2, 0.12, 0.22, 0, yR + 0.2, 0);
  for (let s of [-1, 1]) {
    F.box("roof_ridge", 0.46, 0.22, 0.44, s * (halfW - 0.02), yR + 0.14, 0, { r: [0, 0, s * 0.36] });
    F.box("roof_ridge", 0.3, 0.46, 0.3, s * (halfW + 0.18), yR + 0.4, 0, { r: [0, 0, s * 0.72] });
  }
  // eave fascia: a solid board along the tile edge, which also hides the void
  for (let side of [1, -1])
    F.box("timber", o.w + 1.1, 0.2, 0.12, 0, o.y + 0.02, side * (zF + 0.02), { cast: false });
  // eave band that closes the wall-to-tile gap on all four sides: without it
  // you can see sky between the roof underside and the wall top in a night shot.
  for (let side of [1, -1]) {
    F.box("timber", 0.14, 0.44, zF * 2 + 1.0, side * (o.w / 2 + 0.46), o.y + 0.08, 0, { cast: false, recv: false });
    F.box("timber", o.w + 1.0, 0.44, 0.14, 0, o.y + 0.04, side * (zF + 0.46), { cast: false, recv: false });
  }
  // exposed rafter tails under the eave
  let nb = Math.max(3, Math.round(o.w / 0.85));
  for (let i = 0; i <= nb; i++)
    for (let side of [1, -1])
      F.box("timber", 0.07, 0.09, 0.5, -o.w / 2 + (i / nb) * o.w, o.y - 0.12, side * (zF - 0.22), { cast: false });
}

// 鑺辩獥: recessed warm paper behind a timber lattice. `f` = direction of the
// facade normal (+1 / -1) along local Z.
function addWindow(F, x, y, w, h, zf, f) {
  let z = zf + f * 0.03,
    paper = "window_paper";
  // sill + head
  F.box("timber", w + 0.22, 0.1, 0.16, x, y + h / 2 + 0.05, z);
  F.box("timber", w + 0.22, 0.1, 0.16, x, y - h / 2 - 0.05, z);
  F.box("timber", 0.1, h + 0.2, 0.16, x - w / 2 - 0.05, y, z);
  F.box("timber", 0.1, h + 0.2, 0.16, x + w / 2 + 0.05, y, z);
  // glow
  F.box(paper, w, h, 0.015, x, y, zf + f * 0.005, { cast: false, recv: false });
  // lattice
  let cols = Math.max(2, Math.round(w / 0.2)),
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
// shop house
//
// lot: { x, z, w, d, facing: 卤1 (along Z), floors, h1, seed, lanterns,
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
  // body: plaster over a stone plinth
  F.box(lot.stained ? "plaster_stained" : "plaster", w, h, d, 0, h / 2, 0);
  F.box("stone_wall", w + 0.3, 0.62, d + 0.3, 0, 0.31, 0);
  F.box("stone_kerb", w + 0.42, 0.1, d + 0.42, 0, 0.05, 0);
  // floor bands + corner posts
  for (let i = 1; i < floors; i++) F.box("timber", w + 0.12, 0.2, d + 0.12, 0, h1 + (i - 1) * 2.62, 0);
  F.box("timber", w + 0.1, 0.22, d + 0.1, 0, h - 0.11, 0);
  for (let sx of [-1, 1])
    for (let sz of [-1, 1])
      F.box("timber", 0.26, h, 0.26, (sx * w) / 2 - sx * 0.03, h / 2, (sz * d) / 2 - sz * 0.03);
  // ---- facade ----
  let bays = Math.max(2, Math.round(w / 2.5)),
    bay = w / bays,
    openW = Math.min(bay * 1.5, 3.2),
    doorH = Math.min(2.45, h1 * 0.72);
  for (let i = 0; i <= bays; i++) F.box("timber", 0.22, h1 + 0.4, 0.2, -w / 2 + i * bay, (h1 + 0.4) / 2, zf + facing * 0.06);
  // shop opening: dark interior + warm paper at the back of the recess
  F.box("interior_dark", openW, doorH, 0.06, 0, doorH / 2, zf - facing * 1.15, { cast: false, recv: false });
  F.box("window_paper", openW - 0.16, doorH - 0.28, 0.02, 0, doorH / 2, zf - facing * 0.46, { cast: false, recv: false });
  // counter + goods: a low timber bar so the opening reads as a shop
  F.box("timber", openW - 0.3, 0.14, 0.42, 0, 0.95, zf - facing * 0.12);
  F.box("timber", 0.12, 0.9, 0.36, -openW / 2 + 0.2, 0.47, zf - facing * 0.12);
  F.box("timber", 0.12, 0.9, 0.36, openW / 2 - 0.2, 0.47, zf - facing * 0.12);
  // lattice windows on the remaining ground-floor bays
  for (let i = 0; i < bays; i++) {
    let cx = -w / 2 + (i + 0.5) * bay;
    if (Math.abs(cx) < openW / 2 + 0.2) continue;
    addWindow(F, cx, doorH * 0.56, bay - 0.62, Math.min(1.45, doorH * 0.62), zf, facing);
  }
  // lintel + 鎷涚墝
  F.box("timber", openW + 1.1, 0.24, 0.34, 0, doorH + 0.12, zf + facing * 0.12);
  F.box("lacquer_red", 2.0, 0.5, 0.07, 0, doorH + 0.6, zf + facing * 0.2);
  F.box("timber", 2.2, 0.09, 0.12, 0, doorH + 0.32, zf + facing * 0.16);
  F.box("timber", 2.2, 0.09, 0.12, 0, doorH + 0.88, zf + facing * 0.16);
  if (bays > 2) {
    let sx = (w / 2 - 0.9) * -1;
    F.box("lacquer_red", 1.3, 0.4, 0.06, sx, doorH + 0.62, zf + facing * 0.2);
  }
  // upper floors: lit lattice windows behind a timber rail
  for (let fl = 1; fl < floors; fl++) {
    let y0 = h1 + (fl - 1) * 2.62;
    for (let i = 0; i < bays; i++) {
      let cx = -w / 2 + (i + 0.5) * bay;
      if (fl > 1 && i % 2 === 1) continue; // top floor is sparser
      addWindow(F, cx, y0 + 1.32, bay - 0.66, 1.2, zf, facing);
    }
    F.box("timber", w + 0.16, 0.1, 0.2, 0, y0 + 0.28, zf + facing * 0.14);
    F.box("timber", w + 0.16, 0.07, 0.14, 0, y0 + 1.0, zf + facing * 0.14);
    let rails = Math.max(4, Math.round(w / 0.55));
    for (let i = 0; i <= rails; i++)
      F.box("timber", 0.06, 0.72, 0.06, -w / 2 + (i / rails) * w, y0 + 0.64, zf + facing * 0.14, { cast: false });
  }
  // ---- side walls: one window per floor so alleys are not dead ----
  for (let sx of [-1, 1]) {
    for (let fl = 0; fl < Math.min(floors, 2); fl++) {
      let y = fl === 0 ? h1 * 0.58 : h1 + 1.3;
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
  // 闆ㄦ: a tiled canopy over the shopfront. It narrows the lane visually,
  // casts the eave shadow that makes a facade read, and keeps the rain off.
  {
    let cw = w - 0.15,
      zE = zf + facing * 1.5,
      zR = zf + facing * 0.02;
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
  addRoof(F, { w, d, y: h, rise: 2.05 + rnd() * 0.5, inset: 0.45, seed: rnd() * 6, gable: false });
  // gable ends: stepped plaster wedges under the tiles
  for (let sx of [-1, 1]) {
    let x = (sx * w) / 2;
    for (let k = 0; k < 4; k++) {
      let f = k / 4,
        ww = d * (1 - f) * 0.9,
        yy = h + 0.15 + f * 1.35;
      if (ww < 0.3) break;
      F.box("plaster", 0.16, 0.4, ww, x, yy, 0);
    }
    F.box("roof_ridge", 0.2, 0.24, d * 0.3, x, h + 0.42, 0);
  }
  // ---- collisions: rotate the footprint for the water-facing rows
  {
    let quarter = Math.abs(Math.sin(ry)) > 0.5,
      cw = quarter ? d + 0.24 : w + 0.24,
      cd = quarter ? w + 0.24 : d + 0.24;
    // back wall + party walls instead of one solid block
  colBox(t, x, h / 2, z - facing * (cd / 2 - 0.2), cw, h, 0.4, "concrete");
  colBox(t, x - cw / 2 + 0.2, h / 2, z, 0.4, h, cd, "concrete");
  colBox(t, x + cw / 2 - 0.2, h / 2, z, 0.4, h, cd, "concrete");
  }
  t.placed.push({ name: "shophouse", x, y: 0, z, yaw: ry, w, d, h: h + 2.3 });
  return F;
}

// ---------------------------------------------------------------------------
// lantern (world space), with an optional real light
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// 鐏: an octagonal paper lantern. The body is built from an eight-sided
// cylinder with a slight barrel so it catches a rim of light, closed by a timber
// cap and foot, with a short tassel under it. A cube, which is what this used to
// be, reads as a red box at any distance.
// ---------------------------------------------------------------------------
function addLantern(t, x, y, z, s = 1, light = false) {
  let T = t.THREE,
    body = new T.CylinderGeometry(0.19 * s, 0.15 * s, 0.30 * s, 8, 1),
    capT = new T.CylinderGeometry(0.13 * s, 0.17 * s, 0.06 * s, 8, 1),
    foot = new T.CylinderGeometry(0.16 * s, 0.12 * s, 0.05 * s, 8, 1),
    cord = new T.CylinderGeometry(0.012 * s, 0.012 * s, 0.22 * s, 4, 1),
    tassel = new T.ConeGeometry(0.035 * s, 0.17 * s, 5, 1);
  // suspension cord into the eave, then cap, body, foot, tassel
  let put = (geo, mat, yy, extra) => {
    let m = createMesh(geo, t.M(mat), { cast: false, recv: false });
    m.position.set(x, yy, z);
    if (extra) extra(m);
    (t.dynRoot || t.staticRoot).add(m);
  };
  put(cord, "timber", y + 0.30 * s);
  put(capT, "roof_ridge", y + 0.17 * s);
  put(body, "lantern_paper", y - 0.02 * s, (m) => {
    m.material = m.material.clone();
    m.material.side = DoubleSide;
    m.material.emissiveIntensity = 3.4;
  });
  put(foot, "roof_ridge", y - 0.19 * s);
  put(tassel, "lacquer_red", y - 0.30 * s);
  // a hairline rim so the silhouette is not a smooth blob against the sky
  for (let k = 0; k < 8; k++) {
    let a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    t.box("timber", 0.018 * s, 0.30 * s, 0.018 * s, x + Math.cos(a) * 0.176 * s, y - 0.02 * s, z + Math.sin(a) * 0.176 * s, {
      cast: false,
      r: [0, -a, 0],
    });
  }
  addSpill(t, x, z, 2.2 + s * 1.6, 0.44 + s * 0.1);
  if (light) {
    let l = new PointLight(0xffa24a, 26, 19, 2);
    l.position.set(x, y - 0.06 * s, z);
    l.castShadow = false;
    (t.dynRoot || t.staticRoot).add(l);
  }
}

// ---------------------------------------------------------------------------
// the map
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// pavilion roof: a four-sided pyramid (鏀掑皷椤? with flying corners.
//
// The eave ring is lifted at the corners and pushed outward along the diagonal,
// the apex sits above the centre, and the faces sag slightly between the two so
// the tile bed reads as curved rather than as a cone. Normals are checked after
// building because a parametric surface is easy to wind inside-out.
// ---------------------------------------------------------------------------
function hipRoofGeometry(o) {
  let n = o.n || 9,
    m = o.m || 16,
    hw = o.w / 2 + (o.eaveX ?? 0.6),
    hd = o.d / 2 + (o.eaveZ ?? 0.6),
    yE = o.y,
    yA = o.y + o.rise,
    lift = o.lift ?? 0.75,
    sag = o.sag ?? 0.16;
  let pos = [],
    uv = [],
    idx = [];
  // eave ring in order: the four corners with the segment between them
  let corners = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];
  let C = corners.length,
    per = m;
  for (let side = 0; side < C; side++) {
    let a = corners[side],
      b = corners[(side + 1) % C];
    let base = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      let s = i / n;
      for (let j = 0; j <= per; j++) {
        let t = j / per,
          // corner weighting: 1 at the ends of this side, 0 in the middle
          edge = Math.pow(Math.abs(t * 2 - 1), 3),
          ex = a[0] + (b[0] - a[0]) * t,
          ez = a[1] + (b[1] - a[1]) * t;
        // outward diagonal push only matters at the eave, fades by the apex
        let push = lift * 0.62 * Math.pow(1 - s, 3) * edge,
          dl = Math.hypot(ex, ez) || 1;
        let px = ex * (1 - s) + push * (ex / dl),
          pz = ez * (1 - s) + push * (ez / dl),
          py =
            (yE + lift * edge * Math.pow(1 - s, 2.2)) * (1 - s) +
            yA * s +
            Math.sin(Math.PI * s) * sag * (1 - edge * 0.7);
        pos.push(px, py, pz);
        uv.push(px, pz + Math.sqrt(px * px + pz * pz) * 0.35);
      }
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < per; j++) {
        let p = base + i * (per + 1) + j,
          q = p + 1,
          r = p + per + 1,
          w = r + 1;
        idx.push(p, r, q, q, r, w);
      }
  }
  let g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // parametric winding is easy to get backwards: flip if the surface faces down
  let nrm = g.getAttribute("normal"),
    sum = 0;
  for (let i = 0; i < nrm.count; i++) sum += nrm.getY(i);
  if (sum < 0) {
    let ind = g.getIndex().array;
    for (let i = 0; i < ind.length; i += 3) {
      let t = ind[i];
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
  let hw = o.w / 2 + (o.eaveX ?? 0.6),
    hd = o.d / 2 + (o.eaveZ ?? 0.6),
    yE = o.y,
    yA = o.y + o.rise;
  // fascia: a dark band that separates tiles from the bracket set
  for (let [px, pz, w, d] of [
    [0, -hd, hw * 2, 0.1],
    [0, hd, hw * 2, 0.1],
    [-hw, 0, 0.1, hd * 2],
    [hw, 0, 0.1, hd * 2],
  ])
    F.box("timber", w + 0.06, 0.16, d + 0.06, px, yE - 0.02, pz, { cast: false });
  // corner sweeps, kept short so they read as upturned eaves and never spike
  for (let [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    let dx = sx * hw,
      dz = sz * hd,
      ang = Math.atan2(dz, dx);
    F.box("roof_ridge", 0.9, 0.18, 0.24, dx * 0.94, yE + (o.lift ?? 0.75) * 0.55, dz * 0.94, {
      r: [0, -ang, 0.42],
    });
  }
  // finial
  F.box("roof_ridge", 0.34, 0.34, 0.34, 0, yA + 0.14, 0);
  F.box("roof_ridge", 0.16, 0.5, 0.16, 0, yA + 0.5, 0);
  F.box("brass", 0.3, 0.3, 0.3, 0, yA + 0.78, 0, { r: [0, PI / 4, 0] });
}

// ---------------------------------------------------------------------------
// 姘存Ν浜? an open pavilion standing in the canal, reached by a short stone step
// off the near bank. Four timber columns carry a pyramid roof with a gilt finial.
// ---------------------------------------------------------------------------
function buildWaterPavilion(t) {
  let cx = 21.4,
    cz = -13.2,
    w = 4.6,
    d = 4.6,
    F = localFrame(t, cx, 0, cz, -PI / 2);
  // stone deck on piers, just above the water line
  F.box("stone_wall", w + 0.9, 0.34, d + 0.9, 0, 0.62, 0);
  F.box("stone_paving", w + 0.7, 0.08, d + 0.7, 0, 0.83, 0);
  for (let sx of [-1, 1])
    for (let sz of [-1, 1]) F.box("stone_wall", 0.5, 1.6, 0.5, (sx * w) / 2, -0.2, (sz * d) / 2);
  // columns + bracket blocks + railings
  for (let sx of [-1, 1])
    for (let sz of [-1, 1]) {
      F.box("timber_red", 0.26, 2.7, 0.26, (sx * w) / 2, 2.2, (sz * d) / 2);
      F.box("timber", 0.5, 0.16, 0.5, (sx * w) / 2, 3.48, (sz * d) / 2);
    }
  for (let sz of [-1, 1]) {
    F.box("timber_red", w, 0.2, 0.18, 0, 3.2, (sz * d) / 2);
    F.box("timber", w - 0.3, 0.1, 0.14, 0, 1.5, (sz * d) / 2);
    for (let i = 0; i <= 6; i++)
      F.box("timber", 0.07, 0.72, 0.07, -w / 2 + 0.3 + ((w - 0.6) * i) / 6, 1.08, (sz * d) / 2, {
        cast: false,
      });
  }
  for (let sx of [-1, 1]) F.box("timber_red", 0.18, 0.2, d, (sx * w) / 2, 3.2, 0);
  // a bench seat facing the water
  F.box("timber", w - 0.6, 0.12, 0.5, 0, 1.02, -d / 2 + 0.55);
  addPavilionRoof(F, { w, d, y: 3.56, rise: 1.85, lift: 0.85, sag: 0.1, n: 8, m: 14 });
  // steps down to the near bank
  for (let i = 0; i < 3; i++)
    F.box("stone_paving", 1.1, 0.2, 0.9, -w / 2 - 0.55, 0.72 - i * 0.22, 0.9 - i * 0.9);
  // a lantern hung under the roof
  addLantern(t, cx - 0.2, 2.86, cz + 0.2, 1.35, true);
  colBox(t, cx, 0.45, cz, w + 0.9, 0.9, d + 0.9, "concrete", { y0: 0 });
}

// ---------------------------------------------------------------------------
// 鏈涙睙妤? the two-storey tower on the far quay, doubling the skyline over the
// water. Base hall, balcony, upper hall and two pagoda roofs with swept eaves.
// ---------------------------------------------------------------------------
function buildTower(t) {
  let x = 35.2,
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
  // balcony slab + railing + bracket set
  F.box("timber", w + 1.0, 0.22, d + 1.0, 0, 0.86 + h1, 0);
  for (let sx of [-1, 1]) {
    F.box("timber", 0.12, 0.1, d + 1.0, (sx * (w + 1.0)) / 2, 1.58, 0);
    F.box("timber", w + 1.0, 0.1, 0.12, 0, 1.58, (sx * (d + 1.0)) / 2);
    for (let i = 0; i <= 5; i++)
      F.box("timber", 0.07, 0.6, 0.07, (sx * (w + 1.0)) / 2, 1.26, -(d + 1.0) / 2 + (i * (d + 1.0)) / 5, {
        cast: false,
      });
  }
  // upper hall, narrower so the balcony reads
  F.box("plaster", w - 1.4, h2, d - 1.4, 0, 0.86 + h1 + 0.11 + h2 / 2, 0);
  for (let i = 0; i < 3; i++)
    addWindow(F, -w / 2 + 0.7 + (i + 0.5) * ((w - 1.4) / 3), 0.86 + h1 + 1.5, (w - 1.4) / 3 - 0.35, 1.3, (d - 1.4) / 2, 1);
  F.box("timber", w - 1.2, 0.2, d - 1.2, 0, 0.86 + h1 + 0.2, 0);
  F.box("timber", w - 1.2, 0.22, d - 1.2, 0, 0.86 + h1 + h2 + 0.1, 0);
  // 鑵版獝 (skirt roof) between the floors and 椤舵獝 above them
  addPavilionRoof(F, { w: w + 0.4, d: d + 0.4, y: 0.86 + h1 + 0.16, rise: 0.9, lift: 0.62, sag: 0.06, n: 5, m: 12 });
  addPavilionRoof(F, { w: w - 1.1, d: d - 1.1, y: 0.86 + h1 + h2 + 0.12, rise: 2.2, lift: 0.95, sag: 0.12, n: 8, m: 14 });
  // third tier: a smaller attic with its own eaves, so the tower reads 重檐三叠
  F.box("plaster", w - 3.2, 1.5, d - 3.2, 0, 0.86 + h1 + h2 + 1.55, 0);
  addPavilionRoof(F, { w: w - 2.8, d: d - 2.8, y: 0.86 + h1 + h2 + 2.3, rise: 1.3, lift: 0.7 });
  // lanterns on the balcony corners
  for (let sx of [-1, 1]) addLantern(t, x + sx * 1.2, 0.86 + h1 + 0.62, z, 1.25, sx > 0);
  colBox(t, x, (0.86 + h1 + h2) / 2, z, w + 0.6, h1 + h2 + 0.9, d + 0.6, "concrete", { y0: 0 });
}

// ---------------------------------------------------------------------------
// 闀垮粖: a roofed timber walk along the far bank, opening toward the water.
// ---------------------------------------------------------------------------
function buildCorridor(t) {
  for (let z0 = 8.6; z0 < 26; z0 += 4.0) {
    let zc = z0 + 2.0,
      F = localFrame(t, 32.4, 0, zc, 0);
    for (let sx of [-1, 1]) F.box("timber_red", 0.24, 3.0, 0.24, sx * 1.5, 1.5, 0);
    F.box("timber", 3.4, 0.18, 0.2, 0, 3.0, 0);
    F.box("timber", 3.4, 0.18, 0.2, 0, 3.0, -2.0);
    F.box("timber", 0.2, 0.18, 4.0, -1.5, 3.0, 0);
    F.box("timber", 0.2, 0.18, 4.0, 1.5, 3.0, 0);
    // bench between the columns
    F.box("timber", 0.5, 0.12, 3.2, -1.15, 0.55, 0);
  }
  // continuous tiled roof: ridge runs along Z, so build it in a rotated frame
  let R = localFrame(t, 32.4, 0, 17.3, PI / 2);
  addRoof(R, { w: 17.4, d: 3.2, y: 3.2, rise: 1.15, inset: 0.3, lift: 0.4, sag: 0.08, seed: 3 });
  colBox(t, 32.4, 1.5, 17.3, 3.4, 3.0, 17.4, "concrete", { y0: 0 });
}

// ---------------------------------------------------------------------------
// 鐭冲彴: the raised terrace at the east end of the bridge. Low enough to walk up,
// ringed by a stone balustrade that frames the canal on the extraction side.
// ---------------------------------------------------------------------------
function buildTerrace(t) {
  let x0 = 30.4,
    x1 = 37.4,
    z0 = 4.6,
    z1 = 13.6,
    h = 0.34;
  t.slab("stone_paving", x0, 0, z0, x1, h, z1, { bevel: 0.04 });
  t.slab("stone_kerb", x0 - 0.12, 0, z0 - 0.12, x1 + 0.12, h + 0.02, z0, {});
  // steps down to the bridge on the west side
  for (let i = 0; i < 2; i++)
    t.slab("stone_paving", x0 - 0.72 + i * 0.36, 0, z0 + 1.6, x0 + 0.1, h - i * 0.16, z1 - 1.6, {});
  // balustrade: posts + rails along the canal edge and the far side
  for (let x = x0; x <= x1 + 0.01; x += 1.75) {
    t.box("stone_kerb", 0.3, 1.0, 0.3, x, h + 0.5, z0 + 0.15);
    t.box("stone_kerb", 0.26, 0.9, 0.26, x, h + 0.45, z1 - 0.15);
  }
  for (let z = z0 + 1.75; z < z1; z += 1.75) t.box("stone_kerb", 0.28, 0.95, 0.28, x1 - 0.15, h + 0.47, z);
  for (let [y, thick] of [
    [h + 0.92, 0.16],
    [h + 0.52, 0.1],
  ]) {
    t.box("stone_kerb", x1 - x0 + 0.3, thick, 0.16, (x0 + x1) / 2, y, z0 + 0.15);
    t.box("stone_kerb", x1 - x0 + 0.3, thick, 0.16, (x0 + x1) / 2, y, z1 - 0.15);
    t.box("stone_kerb", 0.16, thick, z1 - z0, x1 - 0.15, y, (z0 + z1) / 2);
  }
  // a pair of lantern posts at the bridge landing
  for (let dz of [1.2, 6.0]) addLantern(t, x0 + 1.0, 2.5, z0 + dz, 1.4, dz < 2);
  colBox(t, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, x1 - x0 + 0.3, h, z1 - z0 + 0.3, "concrete", { y0: 0 });
}


// 椹ご澧? the stepped white gable that separates neighbouring shop houses. Rising
// in three runs above the tile line, it is the silhouette that makes a Jiangnan
// street read as one at a glance.
function addHorseHeadGable(t, x, zc, d, hEave, rise, stained) {
  let wall = stained ? "plaster_stained" : "plaster";
  for (let k = 0; k < 3; k++) {
    let f = k / 3,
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
  let c = document.createElement("canvas");
  c.width = c.height = 128;
  let g = c.getContext("2d"),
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

function addSpill(t, x, z, r, opacity) {
  let m = new (t.THREE.MeshBasicMaterial)({
    map: spillTexture(),
    transparent: true,
    opacity: opacity ?? 0.42,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: true,
  });
  m.name = "lantern_spill";
  let mesh = createMesh(new PlaneGeometry(r * 2, r * 2), m, { cast: false, recv: false });
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.018 + Math.random() * 0.004, z);
  mesh.renderOrder = 3;
  (t.dynRoot || t.staticRoot).add(mesh);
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
  let c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  let g = c.getContext("2d"),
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
  let spots = [
    [-26, 6.0, 9, 0.10],
    [-18, 5.2, 11, 0.12],
    [-9, 5.0, 13, 0.10],
    [1.5, 5.4, 12, 0.09],
    [8.6, 5.8, 10, 0.11],
    [13.4, 4.6, 8, 0.10],
    [-30, 3.0, 7, 0.13],
  ];
  for (let [x, z, w, op] of spots) {
    let m = new (t.THREE.MeshBasicMaterial)({
      map: mistTexture(),
      transparent: true,
      opacity: op,
      depthWrite: false,
      toneMapped: true,
      side: 2,
    });
    m.name = "street_mist";
    let mesh = createMesh(new PlaneGeometry(w + 8, 5.2), m, { cast: false, recv: false });
    mesh.position.set(x, 2.1, z);
    mesh.renderOrder = 4;
    (t.dynRoot || t.staticRoot).add(mesh);
  }
}

// t.col takes two opposite corners. Wrap it so the rest of this file can keep
// thinking in centre + size, which is how the geometry is authored.
function colBox(t, x, y, z, w, h, d, surface = "concrete", opts = {}) {
  return t["col"](x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, surface, opts);
}

function craftTownProps(t) {
  // banner flags: cheap vertical colour that breaks up the long empty lane
  let flags = [
    [-24.5, 2.4, 0],
    [-15.0, 8.2, 1],
    [-4.0, 2.0, 0],
    [6.0, 11.4, 1],
    [11.6, 4.2, 0],
  ];
  for (let i = 0; i < flags.length; i++) {
    let [x, z, alt] = flags[i];
    t.cyl("timber", 0.075, 4.4, x, 2.2, z, { seg: 8 });
    t.box("timber", 0.07, 0.07, 0.86, x, 4.1, z + 0.43, { cast: true });
    t.box(alt ? "lacquer_red" : "paint_orange", 0.035, 1.55, 0.6, x, 3.24, z + 0.66, { cast: false });
    t.box("roof_ridge", 0.05, 0.06, 0.66, x, 4.05, z + 0.66, { cast: false });
    t.box("roof_ridge", 0.05, 0.5, 0.16, x, 2.28, z + 0.66, { cast: false });
    colBox(t, x, 1.1, z, 0.24, 2.2, 0.24, "concrete");
  }

  // a stone well under the old wall
  let wx = -6.4,
    wz = 15.4;
  t.cyl("stone_kerb", 0.82, 0.86, wx, 0.43, wz, { seg: 14 });
  t.cyl("steel_dark", 0.7, 0.05, wx, 0.87, wz, { seg: 14 });
  for (let sx of [-1, 1]) t.box("timber", 0.12, 1.9, 0.12, wx + sx * 0.72, 1.5, wz - 0.6, { cast: true });
  t.box("roof_tile", 1.9, 0.12, 0.95, wx, 2.5, wz - 0.6, { cast: true });
  t.box("timber", 1.5, 0.07, 0.07, wx, 2.2, wz - 0.6, { cast: false });
  colBox(t, wx, 0.5, wz, 1.7, 1.0, 1.7, "concrete");

  // planters with clipped shrubs, flanking the lane
  let pots = [
    [-19.0, 1.6],
    [-2.2, 16.4],
    [8.4, 1.8],
    [13.0, 17.0],
  ];
  for (let [x, z] of pots) {
    t.box("stone_kerb", 1.05, 0.62, 1.05, x, 0.31, z, { cast: true });
    t.box("paint_green", 0.86, 0.5, 0.86, x, 0.78, z, { cast: true });
    t.box("paint_green", 0.6, 0.34, 0.6, x, 1.16, z, { cast: false });
    colBox(t, x, 0.5, z, 1.1, 1.0, 1.1, "concrete");
  }
}


// =============================================================================
// 鏈辨紗鏈ㄦ爮鏉?鈥?the long red rails along the water in every Jiangnan canal photo.
// Runs along the near quay edge, with stone kerbs and lantern posts breaking it
// every few bays.
// =============================================================================
function buildRedRailing(t) {
  const bays = [
    [-26.5, -6.2],
    [10.4, 26.4],
  ];
  for (const [z0, z1] of bays) {
    const x = 16.05;
    let len = z1 - z0,
      n = Math.max(2, Math.round(len / 1.9));
    // top and bottom rails follow the quay in long sticks
    for (let i = 0; i < n; i++) {
      let za = z0 + (i * len) / n,
        zb = z0 + ((i + 1) * len) / n,
        zc = (za + zb) / 2,
        w = zb - za - 0.16;
      t.box("lacquer_red", 0.11, 0.1, w, x, 1.02, zc, { cast: false });
      t.box("lacquer_red", 0.09, 0.07, w, x, 0.44, zc, { cast: false });
      // three balusters per bay
      for (let k = 1; k <= 3; k++) {
        let zz = za + ((zb - za) * k) / 4;
        t.box("lacquer_red", 0.055, 0.56, 0.055, x, 0.72, zz, { cast: false });
      }
    }
    // newel posts
    for (let i = 0; i <= n; i++) {
      let z = z0 + (i * len) / n;
      t.box("stone_kerb", 0.26, 0.22, 0.26, x, 0.11, z, { cast: false });
      t.box("lacquer_red", 0.14, 1.06, 0.14, x, 0.62, z, { cast: false });
      t.box("roof_ridge", 0.18, 0.07, 0.18, x, 1.19, z, { cast: false });
    }
    colBox(t, x, 0.6, (z0 + z1) / 2, 0.24, 1.2, len);
  }
}


// the canal must read as a bend, not as a strip of open sea: cap both ends with
// a dark embankment and a roofline so the eye stops inside the town.
function buildCanalEnds(t) {
  for (const zEnd of [-46.5, 46.5]) {
    const dir = zEnd < 0 ? -1 : 1;
    t.box("stone_wall", 15.4, 3.2, 2.6, 23.4, 1.6, zEnd, { cast: true, recv: true });
    // plinth: sinks to the canal bed so the bank grows out of the water
    t.box("stone_kerb", 15.9, 3.0, 3.1, 23.4, -1.0, zEnd, { cast: false, recv: true });
    t.box("stone_paving", 15.9, 0.16, 3.4, 23.4, 3.28, zEnd, { cast: false, recv: true });
    // three steps down to the water on the town side
    for (let k = 0; k < 3; k++) {
      t.box("stone_kerb", 4.2, 0.2, 0.7, 20.2, 2.9 - k * 0.22, zEnd - dir * (1.6 + k * 0.62), { cast: false, recv: true });
    }
    // ferry lanterns
    for (const lx of [17.6, 29.2]) {
      t.box("timber", 0.16, 2.6, 0.16, lx, 4.5, zEnd - dir * 1.2, { cast: true });
      t.box("lacquer_red", 0.5, 0.07, 0.07, lx, 5.75, zEnd - dir * 1.2, { cast: false });
      addLantern(t, lx, 5.4, zEnd - dir * 1.2, 0.85, true);
    }
    t.box("timber", 14.6, 0.5, 2.9, 23.4, 3.35, zEnd, { cast: false });
    // a low village silhouette behind the bank
    for (let i = 0; i < 5; i++) {
      const bx = 17.5 + i * 3.1,
        bh = 3.4 + ((i * 37) % 11) * 0.28,
        bz = zEnd + dir * (3.4 + (i % 2) * 1.2);
      t.box("plaster_stained", 3.0, bh, 2.8, bx, bh / 2, bz, { cast: false });
      t.box("roof_tile", 3.5, 0.26, 3.2, bx, bh + 0.13, bz, { cast: false });
    }
    colBox(t, 23.4, 1.6, zEnd, 15.4, 3.2, 2.6);
  }
}

export function craftTown(t) {
  let town = new Group();
  town.name = "water-town";
  t.staticRoot.add(town);
  let before = t.staticRoot.children.length;

  buildStreet(t);
  buildMarketHall(t);
  buildCanal(t);
  buildRedRailing(t);
  buildCanalEnds(t);
  buildBridge(t);
  buildGate(t);
  buildFarTown(t);
  buildWaterPavilion(t);
  buildTower(t);
  buildCorridor(t);
  buildTerrace(t);
  buildLamps(t);
  buildStreetMist(t);
  craftTownProps(t);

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
function buildStreet(t) {
  let north = [
    { x: -31.0, w: 5.4, d: 6.2, floors: 2, h1: 3.4 },
    { x: -24.6, w: 6.0, d: 6.8, floors: 3, h1: 3.7 },
    { x: -17.6, w: 6.2, d: 6.0, floors: 2, h1: 3.3, stained: 1 },
    { x: -10.4, w: 6.6, d: 7.0, floors: 2, h1: 3.6 },
    { x: -3.0, w: 6.0, d: 6.4, floors: 3, h1: 3.5 },
    { x: 4.0, w: 6.2, d: 6.6, floors: 2, h1: 3.4, stained: 1 },
    { x: 10.8, w: 5.6, d: 6.0, floors: 2, h1: 3.2 },
  ];
  for (let i = 0; i < north.length; i++)
    shopHouse(t, { ...north[i], z: -9.6, facing: 1, seed: 11 + i * 17 });

  let south = [
    { x: -32.0, w: 5.0, d: 5.8, floors: 2, h1: 3.3, stained: 1 },
    { x: -25.8, w: 5.8, d: 6.4, floors: 2, h1: 3.5 },
    { x: -18.8, w: 6.4, d: 6.2, floors: 2, h1: 3.4 },
    { x: -11.2, w: 6.0, d: 6.8, floors: 3, h1: 3.6 },
    { x: -3.8, w: 6.2, d: 6.2, floors: 2, h1: 3.3, stained: 1 },
    { x: 3.2, w: 6.0, d: 6.4, floors: 2, h1: 3.4 },
    { x: 10.2, w: 5.2, d: 5.8, floors: 2, h1: 3.1, stained: 1 },
  ];
  for (let i = 0; i < south.length; i++)
    shopHouse(t, { ...south[i], z: 19.6, facing: -1, seed: 41 + i * 23 });

  // stepped gables at every party wall: the street's skyline
  for (let row of [
    { list: north, z: -9.6, f: 1 },
    { list: south, z: 19.6, f: -1 },
  ])
    for (let i = 0; i < row.list.length - 1; i++) {
      let a = row.list[i],
        b = row.list[i + 1],
        hA = (a.h1 ?? 3.4) + ((a.floors ?? 2) - 1) * 2.62,
        hB = (b.h1 ?? 3.4) + ((b.floors ?? 2) - 1) * 2.62;
      addHorseHeadGable(t, (a.x + a.w / 2 + b.x - b.w / 2) / 2 + 0.02, row.z, Math.max(a.d, b.d) * 0.92, Math.max(hA, hB), 0.95, i % 3 === 1);
    }

  // kerbs along the lane
  for (let z of [-6.3, 16.3]) t.slab("stone_kerb", -40, 0, z - 0.16, 16, 0.14, z + 0.16, { bevel: 0.02 });
  // a shallow step along one side, for the rain to catch
  t.slab("stone_wall", -40, 0, 16.6, 16, 0.1, 17.2, { bevel: 0.01 });
}

// ---------------------------------------------------------------------------
// market hall over objective B: a timber colonnade with a tiled roof
// ---------------------------------------------------------------------------
function buildMarketHall(t) {
  let x0 = -1.0,
    x1 = 12.4,
    z0 = -30,
    z1 = -11.4,
    cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2,
    eave = 5.6,
    ridge = 7.6,
    w = x1 - x0,
    d = z1 - z0;
  // raised stone floor
  t.slab("stone_paving", x0 - 0.6, 0, z0 - 0.6, x1 + 0.6, 0.14, z1 + 0.6, { bevel: 0.02 });
  // rows of columns along both long sides, plus interior columns
  for (let i = 0; i <= 4; i++) {
    let z = z0 + 0.9 + (i / 4) * (d - 1.8);
    for (let x of [x0 + 0.35, cx, x1 - 0.35]) {
      t.box("stone_wall", 0.46, 0.38, 0.46, x, 0.19, z, { bevel: 0.03 });
      t.box("timber_red", 0.34, eave, 0.34, x, eave / 2, z, { bevel: 0.02 });
    }
    // cross beam + tie rod
    t.box("timber_red", w, 0.3, 0.26, cx, eave - 0.15, z);
    t.box("timber", w, 0.16, 0.14, cx, eave - 0.75, z, { cast: false });
    // bracket blocks
    for (let x of [x0 + 0.35, cx, x1 - 0.35])
      t.box("timber_red", 0.7, 0.18, 0.3, x, eave - 0.32, z);
  }
  // long walls on the short ends, with a big doorway through each
  for (let side of [-1, 1]) {
    let zz = side > 0 ? z1 : z0;
    t.box("plaster", w, eave, 0.4, cx, eave / 2, zz);
    t.box("interior_dark", 4.2, 3.4, 0.5, cx, 1.7, zz, { cast: false, recv: false });
    t.box("window_paper", 3.8, 3.0, 0.03, cx, 1.7, zz - side * 0.16, { cast: false, recv: false });
  }
  // the roof shell is a single-sided surface, so from inside the hall you look
  // straight through it into the sky. Give the market a boarded ceiling with
  // exposed rafters so the interior reads as an interior.
  t.box("timber", w + 0.4, 0.14, d + 0.4, cx, eave + 0.02, cz, { cast: false, recv: true });
  for (let i = 0; i <= 8; i++) {
    let z = z0 + (i / 8) * d;
    t.box("timber", w + 0.2, 0.18, 0.14, cx, eave - 0.12, z, { cast: false });
  }
  for (let k = -1; k <= 1; k++) {
    t.box("timber_red", 0.2, 0.22, d, cx + k * 3.4, eave - 0.26, cz, { cast: false });
  }
  // the roof itself: two long slopes
  let F = localFrame(t, cx, 0, cz, 0);
  addRoof(F, { w: w + 1.6, d: d + 1.6, y: eave, rise: ridge - eave, inset: 0.7, lift: 0.55, sag: 0.14, seed: 3.3, eaveX: 0.8, eaveZ: 0.95 });
  // ridge finials
  for (let s of [-1, 1]) F.box("roof_ridge", 0.5, 0.9, 0.5, s * (w / 2 + 0.8), ridge + 0.6, 0);
  // hanging lanterns down the centre line
  for (let i = 0; i < 5; i++) {
    let z = z0 + 2.2 + (i / 4) * (d - 4.4);
    t.box("timber", 0.03, 0.9, 0.03, cx, eave - 1.25, z, { cast: false });
    addLantern(t, cx, eave - 1.9, z, 1.25, true);
    addSpill(t, cx, z, 3.4, 0.30);
  }
  // market stalls: low tables with baskets, adding cover inside
  let rnd = rngFrom(77);
  for (let i = 0; i < 6; i++) {
    let x = x0 + 2.0 + (i % 3) * 3.6,
      z = z0 + 3.2 + Math.floor(i / 3) * 5.6;
    t.box("timber", 2.0, 0.12, 1.0, x, 0.86, z);
    for (let sx of [-1, 1])
      for (let sz of [-1, 1])
        t.box("timber", 0.1, 0.86, 0.1, x + sx * 0.9, 0.43, z + sz * 0.42, { cast: false });
    t.box("tarp", 1.6, 0.5, 0.7, x, 1.15, z, { r: [0.08, rnd() * 0.3, 0] });
    colBox(t, x, 0.5, z, 2.0, 1.4, 1.0, "concrete", { y0: 0 });
    // a small oil lamp on every stall so the goods read at eye level
    t.box("timber", 0.14, 0.16, 0.14, x + 0.62, 1.0, z + 0.3, { cast: false });
    t.box("window_paper", 0.11, 0.2, 0.11, x + 0.62, 1.17, z + 0.3, { cast: false, recv: false });
    addSpill(t, x + 0.62, z + 0.3, 1.5, 0.22);
  }
  for (let side of [-1, 1]) {
    let zz = side > 0 ? z1 - 1.6 : z0 + 1.6;
    t.cyl("timber_red", 0.11, 2.6, cx + side * 1.2, 1.3, zz, { seg: 8 });
    addLantern(t, cx + side * 1.2, 2.5, zz + side * 0.5, 1.1, true);
  }
}

// ---------------------------------------------------------------------------
// canal: quay wall, water, far bank
// ---------------------------------------------------------------------------
function buildCanal(t) {
  // water surface is provided by the world water pass; here we only shape the
  // banks so the channel reads as a canal and not as a harbour basin
  t.slab("stone_wall", 15.4, -3.6, -30, 16.6, 0.18, 30, { bevel: 0.02 });
  t.slab("stone_kerb", 15.2, 0.18, -30, 16.8, 0.42, 30, { bevel: 0.02 });
  t.slab("stone_wall", 29.2, -3.6, -30, 30.4, 0.22, 30, { bevel: 0.02 });
  t.slab("stone_paving", 30.2, 0, -30, 40, 0.16, 30, { bevel: 0.02 });
  t.slab("stone_kerb", 30.0, 0.16, -30, 30.6, 0.3, 30, { bevel: 0.02 });
  for (let z = -27; z <= 27; z += 6) {
    t.box("stone_kerb", 0.32, 0.8, 0.32, 16.0, 0.62, z, { bevel: 0.04 });
    t.cyl("stone_kerb", 0.17, 0.55, 30.1, 0.44, z, { seg: 8 });
  }
  // a moored sampan on the far side
  let bx = 24.5,
    bz = -6;
  t.box("timber", 4.6, 0.42, 1.5, bx, -0.25, bz, { bevel: 0.06 });
  t.box("timber", 3.4, 0.1, 1.1, bx, 0.02, bz);
  t.box("timber", 0.9, 0.06, 1.2, bx + 1.4, 0.06, bz);
  t.cyl("timber", 0.06, 4.2, bx, 0.85, bz, { axis: "x", seg: 6 });
  t.box("tarp", 2.2, 0.9, 1.2, bx - 0.6, 0.42, bz, { r: [0, 0, 0.04] });

  // lantern posts along the near quay: the warm line that makes the water read
  for (let z = -25; z <= 25; z += 8.4) {
    if (Math.abs(z - 4) < 5) continue; // leave the bridge landing clear
    t.cyl("timber", 0.07, 2.5, 15.9, 1.25, z, { seg: 7 });
    t.box("timber", 0.9, 0.07, 0.07, 15.5, 2.5, z, { cast: false });
    addLantern(t, 15.15, 2.32, z, 1.05, true);
  }
}

// ---------------------------------------------------------------------------
// arched stone bridge: the landmark, and the way to objective C
// ---------------------------------------------------------------------------
function buildBridge(t) {
  let x0 = 12.0,
    x1 = 33.6,
    z = 4.0,
    width = 7.6,
    span = x1 - x0,
    deck = 0.22,
    rise = 2.15,
    N = 26,
    M = 6,
    shape = (s) => deck + Math.sin(s * PI) * rise;
  // deck
  let pos = [],
    uv = [],
    idx = [];
  for (let i = 0; i <= N; i++) {
    let s = i / N,
      x = x0 + span * s,
      y = shape(s);
    for (let j = 0; j <= M; j++) {
      let v = (j / M - 0.5) * width;
      pos.push(x, y, z + v);
      uv.push(x, z + v);
    }
  }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < M; j++) {
      let a = i * (M + 1) + j,
        b = a + 1,
        c = a + M + 1,
        d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  let g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  t.add(g, "stone_paving");
  // Spandrel = the band between the deck curve and the arch line only. Fill it
  // all the way down to the water and the bridge reads as a weir with a curved
  // top, which is exactly how it looked from the bank.
  const springY = -0.9,
    crownY = shape(0.5) - 0.55,
    archLine = (s) => springY + (crownY - springY) * Math.pow(Math.sin(Math.PI * s), 1.35);
  for (let side of [-1, 1]) {
    let zc = z + side * (width / 2);
    for (let i = 0; i < N; i++) {
      let s0 = i / N,
        s1 = (i + 1) / N,
        xA = x0 + span * s0,
        xB = x0 + span * s1,
        yA = shape(s0),
        yB = shape(s1),
        aA = archLine(s0),
        aB = archLine(s1),
        q = new BufferGeometry();
      q.setAttribute("position", new BufferAttribute(new Float32Array([xA, yA, zc, xB, yB, zc, xB, aB, zc, xA, aA, zc]), 3));
      q.setAttribute("uv", new BufferAttribute(new Float32Array([xA, yA, xB, yB, xB, aB, xA, aA]), 2));
      q.setIndex(side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
      q.computeVertexNormals();
      t.add(q, "stone_wall", { cast: false });
      // archivolt: a proud ring of voussoirs chasing the arch line
      let mx = (xA + xB) * 0.5,
        ma = (aA + aB) * 0.5,
        len = Math.hypot(xB - xA, aB - aA),
        ang = Math.atan2(aB - aA, xB - xA);
      t.box("stone_kerb", len + 0.03, 0.26, 0.36, mx, ma - 0.03, zc + side * 0.02, {
        r: [0, 0, ang],
        bevel: 0.02,
        cast: false,
      });
    }
  }
  // curb stones along both deck edges: without them the 0.22 m deck reads as a
  // bare concrete slab laid over a ditch.
  for (let side of [-1, 1]) {
    let zc = z + side * (width / 2 - 0.09);
    for (let i = 0; i < N; i++) {
      let s = i / N,
        s2 = (i + 1) / N,
        xm = x0 + span * (s + s2) * 0.5,
        ym = shape((s + s2) * 0.5) - 0.15,
        ang = Math.atan2(shape(s2) - shape(s), span / N);
      t.box("stone_kerb", span / N + 0.04, 0.2, 0.19, xm, ym, zc, { r: [0, 0, ang], bevel: 0.02 });
    }
  }
  // balustrade
  for (let side of [-1, 1]) {
    let zc = z + side * (width / 2 - 0.2);
    for (let i = 0; i < N; i++) {
      let s = i / N,
        s2 = (i + 1) / N,
        x = x0 + span * s,
        y = shape(s);
      if (i % 2 === 0) {
        t.box("stone_wall", 0.2, 1.0, 0.2, x, y + 0.5, zc, { bevel: 0.02 });
        t.box("stone_wall", 0.14, 0.42, 0.14, x, y + 1.2, zc, { bevel: 0.015 });
      }
      let xm = x0 + span * (s + s2) * 0.5,
        ym = shape((s + s2) * 0.5) + 1.05,
        ang = Math.atan2(shape(s2) - shape(s), span / N);
      t.box("stone_kerb", span / N + 0.02, 0.13, 0.26, xm, ym, zc, { r: [0, 0, ang], bevel: 0.02 });
    }
    // end posts
    for (let s of [0, 1]) {
      let x = x0 + span * s;
      t.box("stone_kerb", 0.42, 1.7, 0.42, x, shape(s) + 0.85, zc, { bevel: 0.04 });
    }
  }
  // walkable collider ramp approximated by segments
  // 26 short boxes instead of 8: a 2.15 m rise over 8 steps left ~0.8 m risers,
  // which is why the bridge had to be jumped onto.
  for (let i = 0; i < 26; i++) {
    let s = i / 26,
      x = x0 + span * (s + 0.5 / 26),
      y = shape(s + 0.5 / 26);
    colBox(t, x, y - 0.3, z, span / 26 + 0.06, 0.6, width - 0.2, "stone_paving");
  }
  // landing stones so the first riser reads as a step, not a wall
  colBox(t, x0 - 0.5, 0.11, z, 1.2, 0.22, width - 0.2, "stone_paving");
  colBox(t, x1 + 0.5, 0.11, z, 1.2, 0.22, width - 0.2, "stone_paving");
}

// ---------------------------------------------------------------------------
// gate: 鐭崇墝鍧?at the west end, behind the player's spawn
// ---------------------------------------------------------------------------
function buildGate(t) {
  let cx = -37.2,
    cz = 5.2,
    w = 9.4,
    h = 6.0;
  for (let s of [-1, 1]) {
    let z = cz + s * (w / 2 - 0.4);
    t.box("stone_wall", 1.0, h, 1.0, cx, h / 2, z, { bevel: 0.05 });
    t.box("stone_kerb", 1.7, 0.4, 1.7, cx, 0.2, z, { bevel: 0.04 });
    t.box("stone_kerb", 1.4, 0.2, 1.4, cx, h - 0.1, z, { bevel: 0.03 });
  }
  t.box("stone_wall", 1.0, 0.75, w - 0.4, cx, h - 0.9, cz, { bevel: 0.04 });
  t.box("timber_red", 0.8, 0.4, w - 1.0, cx, h - 1.45, cz, { bevel: 0.02 });
  // 鍖鹃
  t.box("lacquer_red", 0.12, 0.72, 2.4, cx + 0.52, h - 1.0, cz, { bevel: 0.01 });
  // the roof is a ridge along Z here, so build it in a rotated frame
  let F = localFrame(t, cx, 0, cz, PI / 2);
  addRoof(F, { w: w - 1.0, d: 2.2, y: h + 0.05, rise: 1.5, inset: 0.3, lift: 0.4, sag: 0.06, seed: 4.4, eaveX: 0.55, eaveZ: 0.5 });
}

// ---------------------------------------------------------------------------
// far town: silhouette layers beyond the playable edge
// ---------------------------------------------------------------------------
function buildFarTown(t) {
  let rnd = rngFrom(2468);
  for (let i = 0; i < 40; i++) {
    let x = -44 + rnd() * 58,
      z = 27 + rnd() * 26,
      w = 3 + rnd() * 4.5,
      h = 3.5 + rnd() * 4.5;
    if (x > 36 || x < -40) continue;
    t.box("plaster_stained", w, h, 3 + rnd() * 3.5, x, h / 2, z, { cast: false });
    let F = localFrame(t, x, 0, z, 0);
    addRoof(F, { w, d: 3.5, y: h, rise: 1.1 + rnd() * 0.5, inset: 0.3, lift: 0.3, sag: 0.05, seed: rnd() * 9 });
  }
  // far bank houses across the canal: proper shop houses turned to face the water
  for (let i = 0; i < 9; i++) {
    let z = -27 + i * 6.4,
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
    addLantern(t, 30.6, 3.4, z - 2.0, 0.9, false);
  }
  // no pagoda: at this distance a stacked-box silhouette only reads as noise.
  // The far bank is carried by the bamboo grove and the village roofline instead.
}

// ---------------------------------------------------------------------------
// street lamps: the map's real light sources
// ---------------------------------------------------------------------------
function buildLamps(t) {
  let spots = [
    [-33.0, 12.6], [-27.0, 1.4], [-20.4, 11.8], [-14.0, 2.2],
    [-7.4, 12.4], [-1.0, 1.0], [7.8, 15.8], [11.4, 2.8],
    [3.0, -15.0], [10.0, -23.0], [3.0, -27.0],
    [17.2, 10.4], [30.6, -2.0], [30.6, 12.0],
  ];
  for (let i = 0; i < spots.length; i++) {
    let [x, z] = spots[i];
    // stone foot, square timber post, carved bracket arm and a hanging lantern
    t.box("stone_kerb", 0.52, 0.26, 0.52, x, 0.13, z, { bevel: 0.03 });
    t.box("stone_kerb", 0.42, 0.14, 0.42, x, 0.32, z, { bevel: 0.02 });
    t.box("timber_red", 0.17, 3.3, 0.17, x, 2.0, z, { bevel: 0.02 });
    // bracket: a diagonal brace up to a short cross arm
    t.box("timber", 0.09, 1.0, 0.09, x + 0.4, 3.28, z, { r: [0, 0, -0.72], cast: false });
    t.box("timber_red", 1.0, 0.1, 0.12, x + 0.46, 3.62, z);
    t.box("timber", 0.1, 0.34, 0.1, x + 0.86, 3.46, z, { cast: false });
    addLantern(t, x + 0.86, 3.3, z, 1.0, i % 2 === 0);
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
    { id: "relay_b", x: 5.6, z: -20.6, y: 0.14 },
    { id: "relay_c", x: 32.4, z: 10.0, y: 0.16 },
  ],
};
