// Implicit-surface character mesh builder.
//
// Characters are modelled as smooth signed-distance blobs (ellipsoids and
// capsules fused with a smooth union) and tessellated with Surface Nets. The
// result is one continuous, watertight mesh with per-vertex colours instead of
// a pile of intersecting primitives, which is what gives the toys their soft,
// moulded-plastic silhouette.
import {
  BufferGeometry,
  BufferAttribute,
  Color,
} from "../vendor/three-r180.js";

export function ellipsoid(cx, cy, cz, rx, ry, rz) {
  const r0 = Math.min(rx, ry, rz);
  return {
    box: [cx - rx, cy - ry, cz - rz, cx + rx, cy + ry, cz + rz],
    d: (x, y, z) => {
      const a = (x - cx) / rx,
        b = (y - cy) / ry,
        c = (z - cz) / rz;
      return (Math.sqrt(a * a + b * b + c * c) - 1) * r0;
    },
  };
}

export function capsule(ax, ay, az, bx, by, bz, r) {
  const ux = bx - ax,
    uy = by - ay,
    uz = bz - az,
    len2 = ux * ux + uy * uy + uz * uz || 1;
  return {
    box: [
      Math.min(ax, bx) - r,
      Math.min(ay, by) - r,
      Math.min(az, bz) - r,
      Math.max(ax, bx) + r,
      Math.max(ay, by) + r,
      Math.max(az, bz) + r,
    ],
    d: (x, y, z) => {
      const px = x - ax,
        py = y - ay,
        pz = z - az;
      let t = (px * ux + py * uy + pz * uz) / len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = px - ux * t,
        dy = py - uy * t,
        dz = pz - uz * t;
      return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
    },
  };
}

function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

const CO = [
    [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
    [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
  ],
  EDGES = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];

// blend: soft-union radius between parts; res: target edge length in metres.
export function blob(prims, opt = {}) {
  const res = opt.res || 0.02,
    k = opt.blend == null ? 0.05 : opt.blend,
    margin = res * 2 + k;
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  for (const p of prims) {
    (x0 = Math.min(x0, p.box[0])), (y0 = Math.min(y0, p.box[1])),
      (z0 = Math.min(z0, p.box[2])), (x1 = Math.max(x1, p.box[3])),
      (y1 = Math.max(y1, p.box[4])), (z1 = Math.max(z1, p.box[5]));
  }
  x0 -= margin; y0 -= margin; z0 -= margin;
  x1 += margin; y1 += margin; z1 += margin;
  const nx = Math.max(3, Math.ceil((x1 - x0) / res) + 1),
    ny = Math.max(3, Math.ceil((y1 - y0) / res) + 1),
    nz = Math.max(3, Math.ceil((z1 - z0) / res) + 1),
    nxy = nx * ny,
    vals = new Float32Array(nxy * nz);

  for (let z = 0, i = 0; z < nz; z++) {
    const wz = z0 + z * res;
    for (let y = 0; y < ny; y++) {
      const wy = y0 + y * res;
      for (let x = 0; x < nx; x++, i++) {
        const wx = x0 + x * res;
        let d = 1e9;
        for (const p of prims) {
          const pd = p.d(wx, wy, wz);
          d = d === 1e9 ? pd : smin(d, pd, k);
        }
        vals[i] = d;
      }
    }
  }

  const cells = (nx - 1) * (ny - 1) * (nz - 1),
    cellIndex = new Int32Array(cells).fill(-1),
    pos = [];
  const cellAt = (x, y, z) => (z * (ny - 1) + y) * (nx - 1) + x;
  for (let z = 0; z < nz - 1; z++)
    for (let y = 0; y < ny - 1; y++)
      for (let x = 0; x < nx - 1; x++) {
        let neg = 0;
        const v = new Float32Array(8);
        for (let c = 0; c < 8; c++)
          ((v[c] =
            vals[(z + CO[c][2]) * nxy + (y + CO[c][1]) * nx + x + CO[c][0]]),
            v[c] < 0 && neg++);
        if (neg === 0 || neg === 8) continue;
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (const [a, b] of EDGES) {
          if (v[a] < 0 === v[b] < 0) continue;
          const t = v[a] / (v[a] - v[b]);
          ((sx += CO[a][0] + (CO[b][0] - CO[a][0]) * t),
            (sy += CO[a][1] + (CO[b][1] - CO[a][1]) * t),
            (sz += CO[a][2] + (CO[b][2] - CO[a][2]) * t),
            n++);
        }
        if (!n) continue;
        pos.push(
          x0 + (x + sx / n) * res,
          y0 + (y + sy / n) * res,
          z0 + (z + sz / n) * res,
        );
        cellIndex[cellAt(x, y, z)] = pos.length / 3 - 1;
      }

  const faces = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) faces.push(a, c, b, a, d, c);
    else faces.push(a, b, c, a, c, d);
  };
  const at = (x, y, z) => vals[(z * ny + y) * nx + x];
  const ci = (x, y, z) => cellIndex[cellAt(x, y, z)];
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const v = at(x, y, z);
        // Each cell order winds counter-clockwise when seen from the positive
        // side of its axis, so only flip when the edge starts outside.
        // x edge
        if (x < nx - 1 && y > 0 && z > 0 && v < 0 !== at(x + 1, y, z) < 0)
          quad(ci(x, y - 1, z - 1), ci(x, y, z - 1), ci(x, y, z), ci(x, y - 1, z), v > 0);
        // y edge (cell order below already winds towards -y)
        if (y < ny - 1 && x > 0 && z > 0 && v < 0 !== at(x, y + 1, z) < 0)
          quad(ci(x - 1, y, z - 1), ci(x, y, z - 1), ci(x, y, z), ci(x - 1, y, z), v < 0);
        // z edge
        if (z < nz - 1 && x > 0 && y > 0 && v < 0 !== at(x, y, z + 1) < 0)
          quad(ci(x - 1, y - 1, z), ci(x, y - 1, z), ci(x, y, z), ci(x - 1, y, z), v > 0);
      }

  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  geo.setIndex(new BufferAttribute(new Uint32Array(faces), 1));
  geo.computeVertexNormals();

  // bake per-vertex colour (soft regions, gradients, painted patches)
  const nv = pos.length / 3,
    cols = new Float32Array(nv * 3),
    tmp = new Color();
  for (let i = 0; i < nv; i++) {
    const c = opt.color
      ? opt.color(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], tmp)
      : null;
    const col = c || tmp.setRGB(1, 1, 1);
    ((cols[i * 3] = col.r), (cols[i * 3 + 1] = col.g), (cols[i * 3 + 2] = col.b));
  }
  geo.setAttribute("color", new BufferAttribute(cols, 3));
  geo.computeBoundingSphere();
  return geo;
}

// helpers for painting regions
export function mixColor(a, b, t, out) {
  return out.copy(a).lerp(b, t < 0 ? 0 : t > 1 ? 1 : t);
}

export function softMask(q, edge = 0.05) {
  // q: 0 at the region centre, 1 at its border
  const t = (1 - q) / edge;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}
