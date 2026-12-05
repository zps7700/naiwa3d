// 官式古建构件 — the parts that make a Qing-dynasty building read as one:
// 斗拱 (bracket sets), 彩画 (painted architraves), 挂落 (the lattice fringe under
// an architrave) and 寻杖栏杆 (a rail with posts, a top handrail and a lattice
// panel below). Everything is built from the same boxes the rest of the level
// uses, so it batches with the building it belongs to and costs no extra draw
// call. All sizes are in metres; pass a `s` scale to shrink a whole set.
//
// The reference these follow is the usual 官式 order: 柱 → 额枋 → 平板枋 → 斗拱
// → 挑檐檩 → 椽 → 瓦. Keep that stack intact and a box-built building still reads
// as timber frame architecture instead of a stack of crates.

const GOLD = "caihua_gold";
const BLUE = "caihua_blue";
const TEAL = "paint_green";
const RED = "lacquer_red";

// ---------------------------------------------------------------------------
// 彩画 architrave: 箍头 at both ends, 藻头 in between, a 枋心 panel in the middle.
// Built as stacked strips because that is exactly what the paint reads as at
// gameplay distance, and it needs no new shader.
// ---------------------------------------------------------------------------
export function caihuaBeam(F, o) {
  const w = o.w,
    h = o.h ?? 0.3,
    d = o.d ?? 0.24,
    x = o.x ?? 0,
    y = o.y ?? 0,
    z = o.z ?? 0,
    along = o.along ?? "x";
  const L = along === "x" ? [w, d] : [d, w];
  const put = (mat, lw, lh, ld, ox, oy, oz) =>
    along === "x" ? F.box(mat, lw, lh, ld, x + ox, y + oy, z + oz, { cast: false }) : F.box(mat, ld, lh, lw, x + oz, y + oy, z + ox, { cast: false });
  // body
  put(TEAL, w, h, d, 0, 0, 0);
  // 箍头: a blue block at each end, then a gold fillet
  const bh = Math.min(h * 0.86, h - 0.02),
    bw = Math.min(0.34, w * 0.09);
  put(BLUE, bw, bh, d + 0.012, -(w / 2 - bw / 2), 0, 0);
  put(BLUE, bw, bh, d + 0.012, w / 2 - bw / 2, 0, 0);
  put(GOLD, 0.03, h * 0.9, d + 0.016, -(w / 2 - bw - 0.02), 0, 0);
  put(GOLD, 0.03, h * 0.9, d + 0.016, w / 2 - bw - 0.02, 0, 0);
  // gold fillets top and bottom run the whole length
  put(GOLD, w, 0.026, d + 0.016, 0, h / 2 - 0.014, 0);
  put(GOLD, w, 0.026, d + 0.016, 0, -h / 2 + 0.014, 0);
  // 枋心: a blue panel edged in gold, centred
  const pw = Math.min(w * 0.34, w - bw * 2 - 0.4);
  if (pw > 0.2) {
    put(BLUE, pw, h * 0.62, d + 0.014, 0, 0, 0);
    put(GOLD, pw + 0.05, 0.02, d + 0.02, 0, h * 0.31, 0);
    put(GOLD, pw + 0.05, 0.02, d + 0.02, 0, -h * 0.31, 0);
    // 旋子: a few white studs down the centre of the panel
    const n = Math.max(2, Math.round(pw / 0.32));
    for (let i = 0; i < n; i++)
      put(GOLD, 0.07, 0.07, d + 0.022, -pw / 2 + (pw * (i + 0.5)) / n, 0, 0);
  }
  // 藻头 studs: the little white dots along the gold line in the reference photos
  const nd = Math.max(2, Math.round((w / 2 - bw - pw / 2) / 0.26));
  for (let i = 0; i < nd; i++) {
    const px = pw / 2 + 0.1 + i * 0.22;
    if (px > w / 2 - bw - 0.1) break;
    for (const sg of [-1, 1]) put(GOLD, 0.05, 0.05, d + 0.018, sg * px, h * 0.2, 0);
  }
  return y + h;
}

// ---------------------------------------------------------------------------
// 斗拱: 坐斗 (base block), two 横栱 arms with 升 blocks on the ends, and an 昂
// that cantilevers out over the eave. One unit per ~0.9 m of eave.
// ---------------------------------------------------------------------------
export function dougong(F, o) {
  const s = o.s ?? 1,
    x = o.x ?? 0,
    y = o.y ?? 0,
    z = o.z ?? 0,
    dir = o.dir ?? 1, // +1 = the set faces local +z
    d = (o.d ?? 0.5) * s;
  const b = (w, h, dd, ox, oy, oz, mat = "timber_red", rot) =>
    F.box(mat, w, h, dd, x + ox, y + oy, z + oz * dir, rot ? { r: rot, cast: false } : { cast: false });
  // 坐斗 — painted with the rest of the set. In plain red it fell into the eave
  // shadow and every bracket read as a black cube hanging off the beam.
  b(0.3 * s, 0.18 * s, 0.3 * s, 0, 0.09 * s, 0, TEAL);
  // first arm, across the facade — 青绿相间, the way a painted 斗拱 reads
  b(0.92 * s, 0.11 * s, 0.14 * s, 0, 0.23 * s, 0, TEAL);
  for (const sg of [-1, 1]) b(0.14 * s, 0.1 * s, 0.14 * s, sg * 0.36 * s, 0.33 * s, 0, BLUE);
  // second arm, inward, plus the outward 昂
  b(0.62 * s, 0.1 * s, 0.13 * s, 0, 0.38 * s, 0.12 * s, BLUE);
  b(0.14 * s, 0.09 * s, 0.42 * s, 0, 0.44 * s, 0.3 * s, TEAL, [dir * 0.16, 0, 0]);
  // 挑檐枋 the 昂 carries
  b(0.34 * s, 0.09 * s, 0.12 * s, 0, 0.52 * s, 0.46 * s, GOLD);
  return y + 0.56 * s;
}

// ---------------------------------------------------------------------------
// 挂落: the open lattice fringe that hangs under an architrave between columns.
// Two rails, vertical bars, and 花牙子 corner brackets.
// ---------------------------------------------------------------------------
export function hangLuo(F, o) {
  const x0 = o.x0,
    x1 = o.x1,
    y = o.y,
    z = o.z,
    h = o.h ?? 0.42,
    w = x1 - x0;
  if (w < 0.2) return;
  F.box("timber_red", w, 0.07, 0.09, (x0 + x1) / 2, y, z, { cast: false });
  F.box("timber_red", w, 0.06, 0.08, (x0 + x1) / 2, y - h, z, { cast: false });
  // 棂条: a 挂落 is a light lattice. At 0.28 m spacing in dark timber it closed
  // up into a solid black band under the brackets, so keep it open and thin.
  const n = Math.max(2, Math.round(w / 0.44));
  for (let i = 1; i < n; i++)
    F.box("timber_red", 0.042, h, 0.042, x0 + (w * i) / n, y - h / 2, z, { cast: false });
  // a mid rail ties the 棂条 together so the fringe reads as joinery, not sticks
  F.box("timber_red", w, 0.04, 0.05, (x0 + x1) / 2, y - h * 0.55, z, { cast: false });
  // 花牙子: two short braces sweeping in from the posts
  for (const sg of [-1, 1])
    F.box("timber", 0.5, 0.06, 0.05, (x0 + x1) / 2 + (sg * (w - 0.5)) / 2, y - h * 0.52, z, {
      r: [0, 0, sg * 0.42],
      cast: false,
    });
}

// ---------------------------------------------------------------------------
// 寻杖栏杆: 地栿, 望柱 with caps, 寻杖 handrail, 盆唇 and a 华板 lattice. Runs
// along X at a fixed z, so the caller can place one per open bay.
// ---------------------------------------------------------------------------
export function xunZhangRail(F, o) {
  const x0 = o.x0,
    x1 = o.x1,
    z = o.z,
    y = o.y ?? 0,
    h = o.h ?? 0.98,
    post = o.post ?? 1.15,
    mat = o.mat ?? "timber_red",
    along = o.along ?? "x";
  const w = x1 - x0;
  if (w < 0.3) return;
  // 寻杖栏杆原来没有碰撞体，玩家直接从栏杆穿进水里。这里自己补：
  // 把栏杆中线换算到世界坐标，按 0.14 m 厚的细条登记。
  // 注意：colBox 是 town.js 里的自由函数，不在 t 上；这里只做兼容处理，
  // 真正的碰撞体由调用点用 colBox() 补齐。
  if (o.t && F.world && typeof o.t.colBox === "function") {
    const c = F.world((x0 + x1) / 2, z);
    if (c) {
      if (along === "x") o.t.colBox(c[0], y + h * 0.5, c[1], Math.abs(w), h, 0.14, mat, { y0: y });
      else o.t.colBox(c[0], y + h * 0.5, c[1], 0.14, h, Math.abs(w), mat, { y0: y });
    }
  }
  // `along: "z"` runs the rail down Z at a fixed x — same stack, axes swapped.
  const put = (m, lw, lh, ld, off, oy, o2 = {}) =>
    along === "x"
      ? F.box(m, lw, lh, ld, off, oy, z, o2)
      : F.box(m, ld, lh, lw, z, oy, off, o2);
  put(mat, w, 0.09, 0.14, (x0 + x1) / 2, y + 0.045); // 地栿
  put(mat, w, 0.095, 0.11, (x0 + x1) / 2, y + h, { cast: false }); // 寻杖
  put(mat, w, 0.06, 0.08, (x0 + x1) / 2, y + h * 0.55, { cast: false }); // 盆唇
  const n = Math.max(1, Math.round(w / post));
  for (let i = 0; i <= n; i++) {
    const px = x0 + (w * i) / n;
    put(mat, 0.14, h + 0.12, 0.14, px, y + (h + 0.12) / 2);
    put("stone_kerb", 0.19, 0.07, 0.19, px, y + h + 0.155, { cast: false }); // 柱头
  }
  // 华板: short vertical bars between the 盆唇 and the 地栿. Keep them sparse —
  // a bar every 0.5 m turned the whole railing into a black grille at night.
  const nb = Math.max(2, Math.round((w / 0.82) * (o.dense ?? 1)));
  for (let i = 1; i < nb; i++)
    put(mat, 0.05, h * 0.44, 0.05, x0 + (w * i) / nb, y + h * 0.29, { cast: false });
}

// ---------------------------------------------------------------------------
// 台基: a stone platform with a recessed waist and a wide capping course — the
// 须弥座 profile. Sits under a pavilion so the timber never meets the paving.
// ---------------------------------------------------------------------------
export function stoneBase(F, o) {
  const w = o.w,
    d = o.d,
    y = o.y ?? 0,
    h = o.h ?? 0.26;
  F.box("stone_wall", w, h * 0.62, d, 0, y + h * 0.31, 0, { bevel: 0.02 });
  F.box("stone_wall", w - 0.14, h * 0.22, d - 0.14, 0, y + h * 0.73, 0, { bevel: 0.015 });
  F.box(o.top ?? "stone_paving", w + 0.16, h * 0.16, d + 0.16, 0, y + h * 0.91, 0, { bevel: 0.02 });
  return y + h;
}

// ---------------------------------------------------------------------------
// 踏跺: a short stone flight, nosing proud on every tread.
// ---------------------------------------------------------------------------
export function stoneSteps(F, o) {
  const n = o.n ?? 3,
    w = o.w ?? 1.2,
    run = o.run ?? 0.32,
    rise = o.rise ?? 0.16,
    x = o.x ?? 0,
    y = o.y ?? 0,
    z = o.z ?? 0,
    dir = o.dir ?? 1;
  for (let i = 0; i < n; i++) {
    const yy = y + (n - i) * rise,
      zz = z + dir * i * run;
    F.box("stone_wall", w, yy - y, run + 0.06, x, y + (yy - y) / 2, zz);
    F.box("stone_kerb", w, 0.04, run + 0.1, x, yy + 0.02, zz, { cast: false });
  }
  return y + n * rise;
}
