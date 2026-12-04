// 世界空间雨丝：实例化的细长竖片，参与深度测试，所以屋檐/墙体会正确遮挡它。
// 之前的"雨"其实是后处理的镜头脏污条纹（铺满全屏、不受遮挡），看起来像雨被墙切断。
import {
  MeshBasicMaterial,
  InstancedMesh,
  PlaneGeometry,
  Object3D,
  DoubleSide,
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
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  const drops = [];
  for (let i = 0; i < COUNT; i++)
    drops.push({
      x: (Math.random() * 2 - 1) * RADIUS,
      y: Math.random() * SPAN,
      z: (Math.random() * 2 - 1) * RADIUS,
      s: 0.7 + Math.random() * 0.7,
    });
  const dummy = new Object3D();
  context.scene.add(mesh);

  const place = (cam) => {
    for (let i = 0; i < COUNT; i++) {
      const d = drops[i];
      dummy.position.set(cam.x + d.x, d.y, cam.z + d.z);
      dummy.rotation.set(0.10, 0, 0.14); // 轻微倾斜，风感
      dummy.scale.set(1, d.s, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  // 屋里的雨：雨盒是跟着相机走的，人一进店，屋里照样在下雨（截图里就是一片
  // 斜白划痕）。每 12 帧从相机往上打一条射线，头顶 6 m 内有东西就当"室内"，
  // 直接把雨盒关掉；出了屋檐再打开。比每帧都打射线便宜，也够稳。
  let frame = 0,
    under = false;
  const probeRoof = () => {
    const ph = context.physics;
    if (!ph || !ph.raycast) return;
    const c = context.camera.position;
    try {
      const r = ph.raycast([c.x, c.y + 0.15, c.z], [0, 1, 0], 6.0);
      under = !!(r && r.hit);
    } catch (e) {
      under = false;
    }
  };
  const api = {
    mesh,
    update(p) {
      const dt = Math.min(0.05, p.dt || 0.016);
      const cam = context.camera.position;
      for (let i = 0; i < COUNT; i++) {
        const d = drops[i];
        d.y -= FALL * dt * d.s;
        if (d.y < -1) {
          d.y += SPAN;
          d.x = (Math.random() * 2 - 1) * RADIUS;
          d.z = (Math.random() * 2 - 1) * RADIUS;
        }
      }
      place(cam);
      if ((frame++ & 11) === 0) probeRoof();
      mesh.visible = !under;
    },
  };
  place(context.camera.position);
  return api;
}
