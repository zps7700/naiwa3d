// 世界空间雨丝：实例化的细长竖片，参与深度测试，所以屋檐/墙体会正确遮挡它。
// 之前的"雨"其实是后处理的镜头脏污条纹（铺满全屏、不受遮挡），看起来像雨被墙切断。
import {
  MeshBasicMaterial,
  InstancedMesh,
  PlaneGeometry,
  Object3D,
  DoubleSide,
  Vector3,
} from "../vendor/three-r180.js";

export function createRain(context) {
  const COUNT = 4200,
    SPAN = 17, // 竖直循环高度
    RADIUS = 14, // 覆盖半径（跟随相机）
    FALL = 13.5; // m/s
  // 0.62 m × 1.4 cm at additive 0.3 read as white scratches on every dark roof.
  // A real drop's visible streak is a few dozen centimetres and very faint.
  const geo = new PlaneGeometry(0.006, 0.34);
  const mat = new MeshBasicMaterial({
    color: 0x9fb6cc,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    blending: 2, // AdditiveBlending
    side: DoubleSide,
    fog: false,
  });
  const mesh = new InstancedMesh(geo, mat, COUNT);
  mesh.name = "world-rain";
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  const drops = [];
  const dummy = new Object3D();
  // 预写入每滴雨丝的固定风倾旋转与高度缩放矩阵，每帧只需写 3 个平移浮点，避免 4200 次四元数组装。
  dummy.rotation.set(0.10, 0, 0.14);
  for (let i = 0; i < COUNT; i++) {
    const s = 0.7 + Math.random() * 0.7;
    drops.push({
      x: (Math.random() * 2 - 1) * RADIUS,
      y: Math.random() * SPAN,
      z: (Math.random() * 2 - 1) * RADIUS,
      s,
    });
    dummy.position.set(0, 0, 0);
    dummy.scale.set(1, s, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  context.scene.add(mesh);

  const activeCount = () => {
    const q = context.quality && typeof context.quality.rain === "number" ? context.quality.rain : 1;
    return Math.max(400, Math.min(COUNT, Math.round(COUNT * q)));
  };

  const place = (cam, n) => {
    const arr = mesh.instanceMatrix.array;
    const cx = cam.x,
      cz = cam.z;
    for (let i = 0; i < n; i++) {
      const d = drops[i];
      const off = i * 16;
      arr[off + 12] = cx + d.x;
      arr[off + 13] = d.y;
      arr[off + 14] = cz + d.z;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
  };

  // 屋里的雨：优先检查室内包围盒（集市大厅 + 所有临街/对岸铺面 OBB），再辅以向上射线探测
  // 屋顶/楼板碰撞体（修复原代码误传数组被 physics.raycast 静默忽略及无碰撞屋面漏雨问题）。
  let frame = 0,
    under = false,
    lastPx = 1e9,
    lastPy = 1e9,
    lastPz = 1e9;
  const rayOrig = new Vector3(),
    rayUp = new Vector3(0, 1, 0);
  const probeRoof = () => {
    const c = context.camera.position;
    lastPx = c.x;
    lastPy = c.y;
    lastPz = c.z;
    let covered = false;
    const boxes = (context.level && context.level.interiorBoxes) || [];
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (!b || !b.min || !b.max || b.max.y <= 2.0) continue;
      if (
        c.x >= b.min.x &&
        c.x <= b.max.x &&
        c.z >= b.min.z &&
        c.z <= b.max.z &&
        c.y >= b.min.y - 0.5 &&
        c.y <= b.max.y
      ) {
        covered = true;
        break;
      }
    }
    if (!covered) {
      const placed = (context.level && context.level.placed) || [];
      for (let i = 0; i < placed.length; i++) {
        const pl = placed[i];
        if (!pl || pl.name !== "shophouse") continue;
        if (c.y < (pl.y || 0) - 0.5 || c.y > (pl.y || 0) + (pl.h || 6.5)) continue;
        const dx = c.x - pl.x,
          dz = c.z - pl.z;
        const yaw = pl.yaw || 0;
        let lx = dx,
          lz = dz;
        if (yaw) {
          const cs = Math.cos(-yaw),
            sn = Math.sin(-yaw);
          lx = dx * cs - dz * sn;
          lz = dx * sn + dz * cs;
        }
        if (Math.abs(lx) <= pl.w * 0.52 && Math.abs(lz) <= pl.d * 0.52) {
          covered = true;
          break;
        }
      }
    }
    if (!covered) {
      const ph = context.physics;
      if (ph && ph.raycast) {
        try {
          rayOrig.set(c.x, c.y + 0.15, c.z);
          covered = !!ph.raycast(rayOrig, rayUp, 12.0);
        } catch {
          covered = false;
        }
      }
    }
    under = covered;
  };
  const api = {
    mesh,
    get underRoof() {
      return under;
    },
    update(p) {
      const rawDt = typeof p === "number" ? p : p && typeof p.dt === "number" ? p.dt : 0.016;
      const dt = Math.min(0.05, Math.max(0, rawDt));
      const cam = context.camera.position;
      const dx = cam.x - lastPx,
        dy = cam.y - lastPy,
        dz = cam.z - lastPz;
      if (frame++ % 4 === 0 || dx * dx + dy * dy + dz * dz > 0.09) probeRoof();
      mesh.visible = !under;
      if (under) return;
      const n = activeCount();
      for (let i = 0; i < n; i++) {
        const d = drops[i];
        d.y -= FALL * dt * d.s;
        if (d.y < -1) {
          d.y += SPAN;
          d.x = (Math.random() * 2 - 1) * RADIUS;
          d.z = (Math.random() * 2 - 1) * RADIUS;
        }
      }
      place(cam, n);
    },
  };
  place(context.camera.position, activeCount());
  return api;
}
