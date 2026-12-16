// ---------------------------------------------------------------------------
// 可进入建筑的构件库
// 一座能走进去的房子 = 带洞的墙 + 楼板 + 门 + 窗 + 楼梯。
// 每个构件同时产出三样东西：可见几何、玩家碰撞、导航阻挡。
// 三者一致，敌机和奶蛙才追得进去。
//
// 约定：
//   * 所有 `lx / lz` 都是所属 localFrame 的局部坐标；碰撞盒用 F.world() 换成世界坐标
//   * 楼梯几何是踏步，碰撞是一条连续斜面（physics.addRamp），顶部接 0.6 m 平台
//     所以上楼永远不需要跳
// ---------------------------------------------------------------------------
import { createMesh } from "../../core/geometry.js";

const WALL_T = 0.24;

// 把开洞数组按 c 排序，返回给调用方做门/窗用
function normOps(ops) {
  return (ops || []).slice().sort((a, b) => a.c - b.c);
}

// 一段沿 X 的墙，在 [c-w/2, c+w/2] × [y0, y0+h] 处留洞
export function wallX(F, o) {
  const mat = o.mat || "plaster",
    t = o.thick ?? WALL_T,
    y0 = o.y0 ?? 0,
    h = o.h,
    z = o.z,
    x0 = o.x0,
    x1 = o.x1,
    ops = normOps(o.openings);
  let cur = x0;
  for (const op of ops) {
    const a = op.c - op.w / 2,
      b = op.c + op.w / 2;
    if (op.y0 > y0 + 1e-3)
      F.box(mat, b - a, op.y0 - y0, t, op.c, (y0 + op.y0) / 2, z);
    const top = op.y0 + op.h;
    if (y0 + h - top > 1e-3)
      F.box(mat, b - a, y0 + h - top, t, op.c, (top + y0 + h) / 2, z);
    if (a > cur + 1e-3) F.box(mat, a - cur, h, t, (cur + a) / 2, y0 + h / 2, z);
    cur = b;
  }
  if (x1 > cur + 1e-3) F.box(mat, x1 - cur, h, t, (cur + x1) / 2, y0 + h / 2, z);
  return ops;
}

// 一段沿 Z 的墙，同上（openings 的 c 是 z 坐标）
export function wallZ(F, o) {
  const mat = o.mat || "plaster",
    t = o.thick ?? WALL_T,
    y0 = o.y0 ?? 0,
    h = o.h,
    x = o.x,
    z0 = o.z0,
    z1 = o.z1,
    ops = normOps(o.openings);
  let cur = z0;
  for (const op of ops) {
    const a = op.c - op.w / 2,
      b = op.c + op.w / 2;
    if (op.y0 > y0 + 1e-3)
      F.box(mat, t, op.y0 - y0, b - a, x, (y0 + op.y0) / 2, op.c);
    const top = op.y0 + op.h;
    if (y0 + h - top > 1e-3)
      F.box(mat, t, y0 + h - top, b - a, x, (top + y0 + h) / 2, op.c);
    if (a > cur + 1e-3) F.box(mat, t, h, a - cur, x, y0 + h / 2, (cur + a) / 2);
    cur = b;
  }
  if (z1 > cur + 1e-3) F.box(mat, t, h, z1 - cur, x, y0 + h / 2, (cur + z1) / 2);
  return ops;
}

// 楼板：局部 x/z 范围 + 可选楼梯井（hole），碰撞整块（井口由楼梯斜面接住）
export function floorSlab(t, F, o) {
  const y = o.y ?? 3.5,
    th = o.thick ?? 0.16,
    mat = o.mat || "timber",
    x0 = o.x0,
    x1 = o.x1,
    z0 = o.z0,
    z1 = o.z1,
    hole = o.hole;
  const strip = (ax0, ax1, az0, az1) => {
    if (ax1 - ax0 < 0.02 || az1 - az0 < 0.02) return;
    F.box(mat, ax1 - ax0, th, az1 - az0, (ax0 + ax1) / 2, y - th / 2, (az0 + az1) / 2);
  };
  if (!hole) strip(x0, x1, z0, z1);
  else {
    strip(x0, hole.x0, z0, z1);
    strip(hole.x1, x1, z0, z1);
    strip(hole.x0, hole.x1, z0, hole.z0);
    strip(hole.x0, hole.x1, hole.z1, z1);
  }
  // 望板：楼板底面再封一层薄板。没有它从下往上看是几条并列的板条（鱼骨），
  // 有了这层才是一整块天花。同样避开楼梯洞口。
  const soffit = (ax0, ax1, az0, az1) => {
    if (ax1 - ax0 < 0.02 || az1 - az0 < 0.02) return;
    F.box(mat, ax1 - ax0, 0.025, az1 - az0, (ax0 + ax1) / 2, y - th - 0.013, (az0 + az1) / 2, {
      cast: false,
      recv: true,
    });
  };
  if (!hole) soffit(x0, x1, z0, z1);
  else {
    soffit(x0, hole.x0, z0, z1);
    soffit(hole.x1, x1, z0, z1);
    soffit(hole.x0, hole.x1, z0, hole.z0);
    soffit(hole.x0, hole.x1, hole.z1, z1);
  }
  if (!hole) {
    const a = F.world(x0, z0),
      b = F.world(x1, z1);
    t.col(
      Math.min(a[0], b[0]),
      y - th,
      Math.min(a[1], b[1]),
      Math.max(a[0], b[0]),
      y,
      Math.max(a[1], b[1]),
      mat,
    );
  }
}

// 门：抱框 + 上槛 + 门簪 + 下槛石 + 四扇隔扇（中间两扇可开，向室内开）。
// 老版本是一块贴图平板挂在门框上，从街上只能看到一张"红纸"，看不出是门。
// 现在全部用构件拼：边梃、抹头、绦环板、裙板、格心棂条，材料用朱红木作。
export function doorSet(t, F, o) {
  const dir = o.dir ?? 1,
    w = o.w ?? 1.7,
    h = o.h ?? 2.3,
    y0 = o.y0 ?? 0,
    lx = o.lx,
    lz = o.lz,
    th = WALL_T + 0.06;
  // ---- 门框：抱框、上槛、门簪、下槛 ----
  const JW = 0.13, // 抱框宽
    JD = th + 0.06, // 抱框进深
    red = "timber_red",
    deep = "lacquer_red";
  for (const s of [-1, 1]) {
    F.box(red, JW, h + 0.3, JD, lx + (s * (w + JW)) / 2, y0 + (h + 0.3) / 2, lz);
    // 门枕石：门槛两端承门轴的石头
    F.box("stone_kerb", 0.3, 0.2, JD + 0.2, lx + (s * (w + 0.24)) / 2, y0 + 0.1, lz, {
      cast: false,
    });
  }
  F.box(red, w + 0.5, 0.15, JD, lx, y0 + h + 0.22, lz); // 上槛
  F.box(red, w + 0.34, 0.1, JD + 0.06, lx, y0 + h + 0.06, lz); // 门楣下的压条
  // 门簪去掉了：0.075 的金圆盘在这个色温下读成两颗绿点，很突兀。
  // 上槛本身已经够厚，正面不再点饰件。
  // 下槛：门洞地面的一道石条，与街面齐平（不做台阶）
  F.box("stone_paving", w + 0.3, 0.05, JD + 0.24, lx, y0 + 0.025, lz, { cast: false });

  // ---- 四扇隔扇 ----
  const nL = 4,
    leafW = (w - 0.04) / nL,
    xL = lx - w / 2 + 0.02,
    yaw = F.ry || 0,
    gy0f = (hh) => hh * 0.55, // 格心下沿
    gy1f = (hh) => hh - 0.06; // 格心上沿
  // 一扇门的构件：(mat, dx, dy, dz, cx, cy, cz) 往给定坐标系里塞方块
  const buildLeaf = (add, lwv, hh) => {
    const st = 0.052,
      dr = 0.06,
      gy0 = gy0f(hh),
      gy1 = gy1f(hh);
    add(red, st, hh, dr, st / 2, hh / 2, 0);
    add(red, st, hh, dr, lwv - st / 2, hh / 2, 0);
    add(red, lwv, 0.085, dr, lwv / 2, 0.043, 0);
    add(red, lwv, 0.07, dr, lwv / 2, hh - 0.035, 0);
    add(red, lwv, 0.06, dr, lwv / 2, hh * 0.465, 0);
    add(red, lwv, 0.055, dr, lwv / 2, gy0, 0);
    add(deep, lwv - 0.15, hh * 0.33, dr * 0.55, lwv / 2, hh * 0.235, 0.02);
    // 门钉：裙板上三排五列金钉。中式大门最认这个符号，之前裙板是两片素红板。
    // 0.042 一颗在 2 m 外读成一片黄条，收到 0.03 才像钉帽。
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 5; c++) {
        const sx2 = lwv * 0.24 + (lwv * 0.52 * c) / 4;
        add("lamp_gold", 0.03, 0.03, 0.022, sx2, hh * (0.105 + r * 0.095), 0.035);
      }
    add(deep, lwv - 0.13, 0.07, dr * 0.6, lwv / 2, hh * 0.512, 0.016);
    const nv = Math.max(2, Math.round((lwv - 2 * st) / 0.085));
    for (let i = 1; i < nv; i++)
      add(red, 0.016, gy1 - gy0, dr * 0.5, st + ((lwv - 2 * st) * i) / nv, (gy0 + gy1) / 2, 0);
    const nh = Math.max(2, Math.round((gy1 - gy0) / 0.1));
    for (let j = 1; j < nh; j++)
      add(red, lwv - 2 * st, 0.016, dr * 0.5, lwv / 2, gy0 + ((gy1 - gy0) * j) / nh, 0);
  };

  // 外墙两扇固定不动，直接合并进静态几何（零额外 draw call）
  for (const i of [0, 3])
    buildLeaf(
      (m, dx, dy, dz, x, y, z) => F.box(m, dx, dy, dz, xL + i * leafW + x, y0 + 0.01 + y, lz + z),
      leafW,
      h - 0.02,
    );

  // 中间两扇可开：各自一个 Group，挂在门框上的铰链处
  const groups = [],
    hingeL = F.world(xL + leafW, lz),
    hingeR = F.world(xL + 3 * leafW, lz);
  for (let k = 0; k < 2; k++) {
    const isLeft = k === 0,
      hp = isLeft ? hingeL : hingeR,
      g = new (t.THREE.Group)();    g.position.set(hp[0], y0 + 0.01, hp[1]);
    // 左扇从铰链向右长，右扇旋转 180° 后向左长
    g.rotation.y = yaw + (isLeft ? 0 : Math.PI);
    const leafParts = new Map();
    buildLeaf(
      (m, dx, dy, dz, x, y, z) => {
        // 每扇门按材质合并成一个几何体：一扇 15 个零件 → 1~2 个网格。
        // 动态树里这些网格不能参与静态合批，零件数直接等于 draw call。
        let arr = leafParts.get(m);
        if (!arr) leafParts.set(m, (arr = []));
        arr.push([dx, dy, dz, x, y, z]);
      },
      leafW,
      h - 0.02,
    );
    // 按材质把这一扇的零件烘成一个几何体（位置/法线/UV 直接拼接，索引偏移）
    for (const [mat, list] of leafParts) {
      const geos = list.map(([dx, dy, dz, x, y, z]) => {
        const bg = new (t.THREE.BoxGeometry)(dx, dy, dz);
        bg.translate(x, y, z);
        return bg;
      });
      const parts = geos.map((bg) => ({
        p: bg.getAttribute("position"),
        n: bg.getAttribute("normal"),
        u: bg.getAttribute("uv"),
        i: bg.getIndex(),
      }));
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
        uvs.set(q.u.array, vo * 2);
        for (let n = 0; n < q.i.count; n++) idx[io + n] = q.i.array[n] + vo;
        vo += q.p.count;
        io += q.i.count;
      }
      const geo = new (t.THREE.BufferGeometry)();
      geo.setAttribute("position", new (t.THREE.BufferAttribute)(pos, 3));
      geo.setAttribute("normal", new (t.THREE.BufferAttribute)(nor, 3));
      geo.setAttribute("uv", new (t.THREE.BufferAttribute)(uvs, 2));
      geo.setIndex(new (t.THREE.BufferAttribute)(idx, 1));
      g.add(createMesh(geo, t.M(mat), { cast: true, recv: true }));
    }
    // 铺首衔环：挂在靠中缝一侧
    const boss = createMesh(new (t.THREE.CylinderGeometry)(0.07, 0.07, 0.03, 12), t.M("lamp_gold"), {
      cast: false,
      recv: false,
    });
    boss.rotation.x = Math.PI / 2;
    boss.position.set(leafW - 0.16, h * 0.45, 0.05);
    g.add(boss);
    const ring = createMesh(new (t.THREE.TorusGeometry)(0.08, 0.013, 6, 14), t.M("lamp_gold"), {
      cast: false,
      recv: false,
    });
    ring.position.set(leafW - 0.16, h * 0.45 - 0.09, 0.055);
    g.add(ring);
    // 门已经不再开合（doors.js 的 update 是空实现，初始化后固定全开），
    // 所以门扇不必留在动态树里：跟着静态批次按材质合批，80 扇门 × 3 个材质 = 240 个 draw call → 3 个。
    (t.staticRoot || t.dynRoot).add(g);
    groups.push(g);
  }

  const rec = {
    kind: "door",
    root: groups[0],
    yaw,
    w,
    lx,
    lz,
    y0,
    h,
    open: 1.28 * dir,
    closed: 0,
    angle: 1.28 * dir,
    setAngle(a) {
      groups[0].rotation.y = yaw + a;
      if (groups[1]) groups[1].rotation.y = yaw + Math.PI - a;
    },
  };
  rec.setAngle(rec.angle);
  for (const g of groups) g.userData.door = rec;
  (t.G.doors || (t.G.doors = [])).push(rec);
  return rec;
}

// 隔扇门贴图：朱红底 + 上部菱花格心 + 中部绦环板 + 下部裙板（金线勾边）
// 整扇门只用一张贴图，开合时不会把 draw call 拉高
let LEAF_TEX = null;
function doorLeafTexture(t, aspect) {
  if (LEAF_TEX) return LEAF_TEX;
  const W = 256,
    H = Math.max(256, Math.min(704, Math.round(W * (aspect || 2.4))));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d");
  x.fillStyle = "#a03a22";
  x.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    x.fillStyle = i % 3 ? "rgba(255,190,150,0.045)" : "rgba(60,12,6,0.10)";
    x.fillRect(Math.random() * W, 0, 1 + Math.random() * 2, H);
  }
  const gold = "#c8a253";
  x.strokeStyle = gold;
  x.lineWidth = 6;
  x.strokeRect(4, 4, W - 8, H - 8);
  const gTop = Math.round(H * 0.055),
    gBot = Math.round(H * 0.46),
    dBot = Math.round(H * 0.62);
  // 上部：菱花格心
  x.save();
  x.beginPath();
  x.rect(14, gTop, W - 28, gBot - gTop);
  x.clip();
  x.fillStyle = "rgba(30,12,8,0.42)";
  x.fillRect(14, gTop, W - 28, gBot - gTop);
  x.strokeStyle = "#b8863c";
  x.lineWidth = 3;
  const step = 22;
  for (let i = -H; i < W + H; i += step) {
    x.beginPath();
    x.moveTo(i, gTop);
    x.lineTo(i + (gBot - gTop), gBot);
    x.stroke();
    x.beginPath();
    x.moveTo(i, gBot);
    x.lineTo(i + (gBot - gTop), gTop);
    x.stroke();
  }
  x.restore();
  x.strokeStyle = gold;
  x.lineWidth = 4;
  x.strokeRect(14, gTop, W - 28, gBot - gTop);
  // 中部：绦环板
  x.strokeRect(16, gBot + 6, W - 32, dBot - gBot - 12);
  x.strokeStyle = "rgba(200,162,83,0.55)";
  x.lineWidth = 2;
  x.strokeRect(26, gBot + 16, W - 52, dBot - gBot - 32);
  // 下部：裙板 + 如意纹
  const pY = dBot + 6,
    pH = H - pY - 16;
  x.strokeStyle = gold;
  x.lineWidth = 4;
  x.strokeRect(16, pY, W - 32, pH);
  x.strokeStyle = "rgba(200,162,83,0.5)";
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(W * 0.5, pY + pH * 0.16);
  x.bezierCurveTo(W * 0.86, pY + pH * 0.3, W * 0.72, pY + pH * 0.82, W * 0.5, pY + pH * 0.86);
  x.bezierCurveTo(W * 0.28, pY + pH * 0.82, W * 0.14, pY + pH * 0.3, W * 0.5, pY + pH * 0.16);
  x.stroke();
  const tex = new (t.THREE.CanvasTexture)(c);
  tex.colorSpace = t.THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  LEAF_TEX = tex;
  return tex;
}

// 窗：窗框 + 可外旋的窗扇（糊纸 + 棂条）
export function windowSet(t, F, o) {
  const dir = o.dir ?? 1,
    w = o.w ?? 1.2,
    h = o.h ?? 1.4,
    y0 = o.y0 ?? 1.0,
    lx = o.lx,
    lz = o.lz,
    th = WALL_T + 0.04;
  F.box("timber", w + 0.2, 0.11, th, lx, y0 + h + 0.055, lz);
  F.box("timber", w + 0.24, 0.12, th + 0.1, lx, y0 - 0.06, lz);
  for (const s of [-1, 1])
    F.box("timber", 0.11, h + 0.22, th, lx + (s * (w + 0.11)) / 2, y0 + h / 2, lz);

  const hinge = F.world(lx - w / 2, lz),
    g = new (t.THREE.Group)();
  g.position.set(hinge[0], y0, hinge[1]);
  g.rotation.y = F.ry || 0;
  // 纸面退到窗框里 60 mm、只留 20 mm 厚：从街上看到的是"框 — 凹进去的纸 — 凸出来的棂"。
  // 原来纸是 50 mm 厚、纸面和棂条只差 5 mm，棂条等于画在纸上的线，没有投影。
  // 有的屋子亮、有的屋子黑：整条街的窗纸都是同一种自发光，夜里像一排灯箱。
  // 由调用方按 lot 决定 o.lit，亮窗用 window_paper、空屋/打烊用 window_paper_dim。
  const lit = o.lit !== false;
  const pane = createMesh(new (t.THREE.BoxGeometry)(w - 0.06, h - 0.06, 0.02), t.M(lit ? "window_paper" : "window_paper_dim"), {
    cast: false,
    recv: true,
  });
  pane.position.set(w / 2, h / 2, -0.03);
  g.add(pane);
  const nb = Math.max(2, Math.round(w / 0.22)),
    nr = Math.max(2, Math.round(h / 0.26));
  for (let i = 1; i < nb; i++) {
    const b = createMesh(new (t.THREE.BoxGeometry)(0.03, h - 0.06, 0.05), t.M("timber"), {
      cast: true,
      recv: false,
    });
    b.position.set((i / nb) * (w - 0.06) + 0.03, h / 2, 0.045);
    g.add(b);
  }
  for (let j = 1; j < nr; j++) {
    const b = createMesh(new (t.THREE.BoxGeometry)(w - 0.06, 0.03, 0.05), t.M("timber"), {
      cast: true,
      recv: false,
    });
    b.position.set(w / 2, (j / nr) * (h - 0.06) + 0.03, 0.045);
    g.add(b);
  }
  // 内侧棂条：窗纸夹在内外两套棂条之间。原来只有外侧有棂条，站在屋里
  // 抬头看就是一整块黄纸，窗变成了"发光的洞"。
  for (let i = 1; i < nb; i++) {
    const b = createMesh(new (t.THREE.BoxGeometry)(0.026, h - 0.08, 0.03), t.M("timber"), {
      cast: false,
      recv: true,
    });
    b.position.set((i / nb) * (w - 0.06) + 0.03, h / 2, -0.062);
    g.add(b);
  }
  for (let j = 1; j < nr; j++) {
    const b = createMesh(new (t.THREE.BoxGeometry)(w - 0.08, 0.026, 0.03), t.M("timber"), {
      cast: false,
      recv: true,
    });
    b.position.set(w / 2, (j / nr) * (h - 0.06) + 0.03, -0.062);
    g.add(b);
  }
  // 窗也固定不动（doors.js 只把窗设成 closed 之后就不再更新），进静态批次合批：40 扇窗 × 2 材质 = 80 → 2。
  (t.staticRoot || t.dynRoot).add(g);
  const rec = {
    kind: "window",
    lit,
    root: g,
    yaw: F.ry || 0,
    open: 0.95 * dir,
    closed: 0,
    angle: 0,
    w,
    lx,
    lz,
    y0,
    h,
  };
  g.userData.window = rec;
  (t.G.windows || (t.G.windows = [])).push(rec);
  return rec;
}

// 楼梯：几何是踏步，碰撞是一条连续斜面 + 顶部平台
// o = { axis: "x"|"z", lu0, lv0, w, rise, run, steps, dir, y0, mat }
export function stairFlight(t, F, o) {
  const steps = o.steps ?? Math.max(4, Math.round(o.rise / 0.175)),
    rise = o.rise ?? steps * 0.175,
    run = o.run ?? 0.3,
    w = o.w ?? 1.3,
    u0 = o.lu0,
    v0 = o.lv0,
    y0 = o.y0 ?? 0,
    dir = o.dir ?? 1,
    zAxis = o.axis === "z",
    mat = o.mat || "timber";
  // 局部 (u,v) → 局部 (lx,lz)：axis=x 时 u=x / v=z；axis=z 时两者互换
  const L = (u, v) => (zAxis ? [v, u] : [u, v]);
  const put = (m, du, hh, dv, u, yy, v, op) => {
    const p = L(u, v);
    return F.box(m, zAxis ? dv : du, hh, zAxis ? du : dv, p[0], yy, p[1], op);
  };
  // 每级 = 一块从地面砌到该级踏面的实心踏步（进深就是一整步 run）。
  // 前两版都不对：踢面只做一级高、踏面更长 → 侧面看是一串悬空板；
  // 踢面做成 6 cm 薄板砌到地面 → 变成 18 片高墙。实心踏步才能真正读成楼梯，
  // 而且永远不会浮、不会戳出去。
  for (let i = 0; i < steps; i++) {
    const ua = u0 + dir * i * run,
      ub = ua + dir * run;
    const top = y0 + (i + 1) * (rise / steps) - 0.03;
    put(mat, Math.abs(run) + 0.008, Math.max(0.05, top - y0), w, (ua + ub) / 2, (y0 + top) / 2, v0);
  }
  // 楼梯上不再加任何构件。曾经在两侧放过"斜梁"（其实是水平长梁，横在墙上
  // 像一条浮空横栏）和三根望柱（竖直黑条），用户三次指出"墙上还有横栏竖栏"。
  // 踏步本身就是完整的楼梯形态，侧梁和望柱在这个尺度上只会变成碍眼的碎条。
  // 物理注册必须走 F.world()：几何是 localFrame 里的局部坐标，
  // 早先把局部数字直接喂给 addRamp/col，斜面就被扔到关卡原点附近的街面上，
  // 楼梯看得见却踩不上去（"根本上不去"的真因）。
  const a = F.world(...L(u0, v0 - w / 2)),
    b = F.world(...L(u0 + dir * run * steps, v0 + w / 2));
  t.G.physics.addRamp(
    Math.min(a[0], b[0]),
    Math.max(a[0], b[0]),
    Math.min(a[1], b[1]),
    Math.max(a[1], b[1]),
    y0 + 0.02,
    y0 + rise,
    "timber",
  );
  const pu2 = u0 + dir * (run * steps + 0.3),
    pa = F.world(...L(pu2 - 0.3, v0 - w / 2)),
    pb = F.world(...L(pu2 + 0.3, v0 + w / 2));
  put(mat, 0.62, 0.12, w, pu2, y0 + rise - 0.06, v0, { cast: false });
  t.col(
    Math.min(pa[0], pb[0]),
    y0 + rise - 0.12,
    Math.min(pa[1], pb[1]),
    Math.max(pa[0], pb[0]),
    y0 + rise,
    Math.max(pa[1], pb[1]),
    "timber",
  );
  return { topY: y0 + rise };
}

// ---------------------------------------------------------------------------
// 室内陈设。原来店里是四面墙加一块地，进屋等于进屋盒子；这里补上立柱、
// 柜台、货架、吊灯和二层楼梯井栏杆，全部用现有材质，不新增 drawcall 之外的
// 贴图资源。所有构件都按局部坐标放，再折回世界坐标注册碰撞。
// ---------------------------------------------------------------------------
export function furnish(t, F, o) {
  const w = o.w ?? 6,
    d = o.d ?? 6,
    h1 = o.h1 ?? 3.5,
    sx = o.sx ?? w / 2 - 0.78,
    // facing=-1 的屋子（街南排、对岸一类）街面在 -d/2 那一侧：
    // 原来写死 zf=d/2，整间屋子的陈设都前后装反 —— 柜台堵在门口、
    // 3 cm 的"后墙内衬"糊在临街门洞上，从街上看到的就是一块米色平板。
    zf = ((o.facing ?? 1) * d) / 2,
    y0 = o.y0 ?? 0,
    // sg = 「朝街」方向的符号。zf 会随 facing 变号，凡是拿 -zf / zf 当基准的偏移
    // 都要乘 sg 才朝屋内：不乘的话 facing=-1 的南排铺子，二层矮桌、卷席、
    // 柜台、内衬墙全都跑到墙外/门前半空（街上看就是悬空的桌椅木板）。
    sg = zf < 0 ? -1 : 1,
    M = (m) => m;
  const colLocal = (m, x0, x1, ya, yb, z0, z1, op) => {
    const a = F.world(x0, z0),
      b = F.world(x1, z1);
    t.col(
      Math.min(a[0], b[0]),
      ya,
      Math.min(a[1], b[1]),
      Math.max(a[0], b[0]),
      yb,
      Math.max(a[1], b[1]),
      m,
      op,
    );
  };
  const box = (m, dx, dy, dz, x, y, z, op) => F.box(M(m), dx, dy, dz, x, y, z, op);

  // 四根内柱 + 柱础。楼梯占了 (+, -) 那一角，那根柱子必须让开：
  // 早先四个角都立柱子，柱子正好挡在楼梯口，人根本上不去。
  for (const cx of [-1, 1])
    for (const cz of [-1, 1]) {
      // 楼梯已撤掉，四角内柱都立起来
      const px = cx * (w / 2 - 0.52),
        pz = cz * (zf - sg * 0.52);
      box("lacquer_red", 0.22, h1 - 0.12, 0.22, px, y0 + (h1 - 0.12) / 2, pz);
      box("stone_kerb", 0.34, 0.14, 0.34, px, y0 + 0.07, pz);
      colLocal("lacquer_red", px - 0.16, px + 0.16, y0, y0 + h1, pz - 0.16, pz + 0.16);
    }

  // 柜台：靠后墙，右端停在楼梯口之前（楼梯在 x>0 那一侧）
  const cw = 2.3,
    cx = -w / 4,
    cz0 = -zf + sg * 0.58;
  box("timber", cw, 0.86, 0.58, cx, y0 + 0.43, cz0);
  box("stone_paving", cw + 0.14, 0.09, 0.7, cx, y0 + 0.9, cz0, { cast: false });
  for (const s of [-1, 1]) box("timber", 0.5, 0.5, 0.62, cx + s * 0.72, y0 + 0.25, cz0);
  colLocal("timber", cx - cw / 2 - 0.1, cx + cw / 2 + 0.1, y0, y0 + 0.98, cz0 - 0.35, cz0 + 0.35);

  // 货架：靠左山墙，面朝店内（原先贴后墙右段，正好把楼梯口堵死）
  const bx = -(w / 2 - 0.3),
    bz = 0.2,
    bLen = 2.0;
  for (const sy of [0.58, 1.16, 1.74]) {
    box("timber", 0.3, 0.055, bLen, bx, y0 + sy, bz);
    for (let i = 0; i < 3; i++) {
      const bw = 0.26 + ((i * 7) % 3) * 0.08;
      box("timber", 0.2, 0.26, bw, bx, y0 + sy + 0.16, bz - 0.62 + i * 0.62);
    }
  }
  for (const s of [-1, 1]) box("timber", 0.3, 1.9, 0.06, bx, y0 + 0.95, bz + s * (bLen / 2));
  colLocal("timber", bx - 0.18, bx + 0.18, y0, y0 + 1.9, bz - bLen / 2, bz + bLen / 2);

  // 明栿：两根露明梁横跨室内压住顶棚。没有它，顶棚是一整片深木色平板，
  // 一抬头就发黑，也读不出屋架尺度。
  for (const bz2 of [-d / 6, d / 6]) {
    box("timber_red", w - 0.28, 0.2, 0.16, 0, y0 + h1 - 0.14, bz2);
    // 梁下两枚柁墩
    for (const s of [-1, 1])
      box("timber", 0.16, 0.16, 0.16, (s * (w - 0.9)) / 2, y0 + h1 - 0.32, bz2, { cast: false });
  }

  // 吊灯：三盏（两盏中间 + 一盏靠门），夜里室内有层次而不是一盏顶光
  for (const s of [-1, 1, 0]) {
    const lx = s === 0 ? 0 : (s * w) / 4,
      lz = s === 0 ? zf - sg * 1.0 : 0,
      ly = y0 + h1 - 0.66;
    box("timber", 0.03, 0.5, 0.03, lx, ly + 0.28, lz, { cast: false });
    box("window_paper", 0.26, 0.3, 0.26, lx, ly, lz);
    // 纸灯四角包木框 + 底板：只给一个发光立方体，近看就是一个纸盒子；
    // 加了边框才有"灯"的读法（和街上宫灯同一套味道）。
    for (const ex of [-1, 1])
      for (const ez of [-1, 1])
        box("timber", 0.024, 0.31, 0.024, lx + ex * 0.13, ly, lz + ez * 0.13, { cast: false });
    box("timber", 0.28, 0.022, 0.28, lx, ly - 0.155, lz, { cast: false });
    box("timber_red", 0.32, 0.05, 0.32, lx, ly + 0.17, lz, { cast: false });
    // 灯位必须是 [x,y,z] 数组：池化灯按 pick.s[0..2] 取值，
    // 早先这里推的是 {x,y,z} 对象，灯位变成 NaN，室内整片黑。
    const p = F.world(lx, lz);
    t.G.lanternSpots && t.G.lanternSpots.push([p[0], ly - 0.06, p[1]]);
  }

  // 内衬墙：店铺的三面外壳墙用的是外立面材质（带雨水痕、夜里有冷色偏移），
  // 站在店里能看到外墙的脏和蓝。贴一层 3 cm 的干净内衬，只做不朝街的三面。
  // 内衬要比净空略微"做大"一点（+0.18 m），否则外壳墙会从内衬边上露出一条
  // ——从店里看就是一块突如其来的深蓝墙板。多出来的部分藏在外壳墙的厚度里。
  box("plaster_clean", w + 0.18, h1 + 0.06, 0.03, 0, y0 + (h1 + 0.06) / 2, -zf + sg * 0.02, { cast: false });
  for (const s2 of [-1, 1])
    box("plaster_clean", 0.03, h1 + 0.06, d + 0.18, s2 * (w / 2 - 0.02), y0 + (h1 + 0.06) / 2, 0, { cast: false });

  // 踢脚线：墙地交接原来是一刀切，加一圈 9 cm 木踢脚才像屋子
  for (const s of [-1, 1]) {
    box("timber", w - 0.26, 0.09, 0.03, 0, y0 + 0.045, s * (zf - sg * 0.13), { cast: false });
    box("timber", 0.03, 0.09, d - 0.26, s * (w / 2 - 0.13), y0 + 0.045, 0, { cast: false });
  }

  // 二层补光：楼上是纯黑盒子，天花又是深木色，加一盏落地灯位照住上层地面。
  // 只登记灯位（走池化灯），不新增光源。
  if ((o.floors ?? 2) > 1) {
    const pu = F.world(-w / 4, d * 0.1);
    t.G.lanternSpots && t.G.lanternSpots.push([pu[0], y0 + h1 + 1.55, pu[1]]);
  }

  // 贴墙灯位：屋里只有吊灯时，四面墙全是冷灰（月光+天光主导），
  // 补两处近墙暖光位，墙面才有土黄暖调。
  for (const s of [-1, 1]) {
    const pw = F.world(s * (w / 2 - 0.7), 0);
    t.G.lanternSpots && t.G.lanternSpots.push([pw[0], y0 + h1 * 0.55, pw[1]]);
  }
  // 背光面（左墙）再补一处低位暖光：它只吃环境光，光靠半高灯位压不住冷灰
  {
    const pl = F.world(-(w / 2 - 0.5), -zf + sg * 1.6);
    t.G.lanternSpots && t.G.lanternSpots.push([pl[0], y0 + 1.15, pl[1]]);
  }

  // 门内侧反弹光：门洞进来的冷白天光把迎光墙染成薄荷绿，靠一处低位暖光位中和
  {
    const pd = F.world(0, zf - sg * 1.15);
    t.G.lanternSpots && t.G.lanternSpots.push([pd[0], y0 + 1.25, pd[1]]);
  }

  // 地缝：几道深色板缝，房间才不像一块整板
  for (let i = 1; i < 5; i++)
    box("timber", w - 0.5, 0.012, 0.03, 0, y0 + 0.045, -zf + sg * (0.35 + (i * (d - 0.9)) / 5), {
      cast: false,
    });

  // 二层楼梯井栏杆：不做会直接从洞口掉下去。
  // 横杆必须顶到两侧山墙（原先收到 zf-0.6，末端悬在墙面前 0.6 m 的空中）。
  const ry2 = y0 + h1,
    rz = zf - sg * 0.14;
  for (const s of [-1, 1]) {
    box("timber_red", 0.07, 0.9, 0.07, sx - 0.72, ry2 + 0.45, s * rz, { cast: false });
    // 中柱：长栏杆不加柱会明显下垂
    box("timber_red", 0.06, 0.88, 0.06, sx - 0.72, ry2 + 0.44, 0, { cast: false });
  }
  box("timber_red", 0.06, 0.07, 2 * rz, sx - 0.72, ry2 + 0.9, 0, { cast: false });
  box("timber_red", 0.06, 0.05, 2 * rz, sx - 0.72, ry2 + 0.44, 0, { cast: false });
  const ra = F.world(sx - 0.78, -rz),
    rb = F.world(sx - 0.66, rz);
  t.col(
    Math.min(ra[0], rb[0]),
    ry2,
    Math.min(ra[1], rb[1]),
    Math.max(ra[0], rb[0]),
    ry2 + 0.94,
    Math.max(ra[1], rb[1]),
    "timber_red",
  );

  // 二层陈设：空房间要有生活痕迹，否则上楼就是一间采光盒子
  if ((o.floors ?? 2) > 1) {
    const fy = ry2 + 0.02;
    // 两只货箱（叠放）
    box("timber", 0.72, 0.56, 0.6, -w / 4, fy + 0.28, -zf + sg * 0.9);
    box("timber", 0.66, 0.5, 0.56, -w / 4 + 0.02, fy + 0.81, -zf + sg * 0.92, { cast: false });
    // 矮桌 + 桌面上的陶罐
    box("timber_red", 1.15, 0.08, 0.66, -w / 4 + 0.1, fy + 0.62, zf - sg * 1.4);
    for (const cx of [-0.42, 0.42])
      for (const cz of [-0.24, 0.24])
        box("timber", 0.08, 0.6, 0.08, -w / 4 + 0.1 + cx, fy + 0.3, zf - sg * 1.4 + cz, { cast: false });
    box("stone_kerb", 0.18, 0.26, 0.18, -w / 4 + 0.24, fy + 0.79, zf - sg * 1.32, { cast: false });
    // 卷起的席子靠在左墙
    for (let i = 0; i < 3; i++)
      box("timber", 0.16, 0.16, 1.5, -w / 2 + 0.24 + i * 0.17, fy + 0.1, -zf + sg * 2.4, { cast: false });
    // 地面防滑：靠窗一块席纹地面
    box("tarp", 1.6, 0.02, 1.2, w / 4, fy + 0.012, zf - sg * 1.6, { cast: false });
  }
}

