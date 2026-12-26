// 装备 viewmodel 几何：匕首 / 斧子 / 烟雾蛋 / 手榴弹。
// 全部为程序化 three.js 几何，零位图、零外部资源，顶点量极小；
// 每组只有 4~8 个网格，切槽时仅切换 visible，不产生额外 draw call。
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
} from "../vendor/three-r180.js";

const mat = (color, roughness, metalness) =>
  new MeshStandardMaterial({ color, roughness, metalness });

const M = {
  steel: mat(0x9aa6ad, 0.32, 0.85),
  darkSteel: mat(0x333c42, 0.45, 0.7),
  brass: mat(0xb98b48, 0.38, 0.6),
  wood: mat(0x6b4426, 0.72, 0.05),
  grip: mat(0x20262a, 0.85, 0.05),
  smokeBody: mat(0x4b6069, 0.55, 0.35),
  smokeStripe: mat(0xe2eedd, 0.6, 0.1),
  grenBody: mat(0x4d5c39, 0.6, 0.45),
};

function mesh(geo, material) {
  const m = new Mesh(geo, material);
  m.castShadow = !1;
  m.receiveShadow = !1;
  m.frustumCulled = !1;
  return m;
}

// 战术唐横短刀：指槽橡胶握柄 + 双面护手 + 血槽精钢刀身 + 斜切战术刀锋，朝 -Z。
function buildKnife() {
  const g = new Group();
  g.name = "gear-knife";
  const grip = mesh(new CylinderGeometry(0.019, 0.023, 0.165, 10), M.grip);
  (grip.rotation.x = Math.PI / 2, g.add(grip));
  for (const z of [-0.056, -0.022, 0.012, 0.046]) {
    const r = mesh(new TorusGeometry(0.022, 0.0038, 6, 14), M.darkSteel);
    (r.position.z = z, g.add(r));
  }
  const guard = mesh(new BoxGeometry(0.118, 0.018, 0.026), M.brass);
  (guard.position.z = -0.088, g.add(guard));
  const collar = mesh(new BoxGeometry(0.046, 0.022, 0.024), M.darkSteel);
  (collar.position.z = -0.104, g.add(collar));
  const pommel = mesh(new CylinderGeometry(0.022, 0.016, 0.032, 10), M.brass);
  (pommel.rotation.x = Math.PI / 2, (pommel.position.z = 0.095), g.add(pommel));
  const spine = mesh(new BoxGeometry(0.038, 0.011, 0.275), M.darkSteel);
  (spine.position.set(0.006, 0, -0.244), g.add(spine));
  const edge = mesh(new BoxGeometry(0.024, 0.006, 0.28), M.steel);
  (edge.position.set(-0.013, 0, -0.246), g.add(edge));
  const fuller = mesh(new BoxGeometry(0.008, 0.013, 0.19), M.grip);
  (fuller.position.set(0.003, 0, -0.228), g.add(fuller));
  const tip = mesh(new ConeGeometry(0.025, 0.082, 4), M.steel);
  (tip.rotation.x = -Math.PI / 2,
    (tip.rotation.z = Math.PI / 4),
    tip.scale.set(1.08, 0.42, 1),
    (tip.position.set(-0.003, 0, -0.422)),
    g.add(tip));
  return g;
}

// 烟雾蛋：椭球罐体 + 浅色识别环 + 顶部引信与拉环。
function buildSmoke() {
  const g = new Group();
  g.name = "gear-smoke";
  const body = mesh(new SphereGeometry(0.078, 14, 12), M.smokeBody);
  (body.scale.set(1, 1.25, 1), g.add(body));
  for (const y of [-0.035, 0.035]) {
    const b = mesh(new TorusGeometry(0.078, 0.011, 6, 20), M.smokeStripe);
    (b.rotation.x = Math.PI / 2, (b.position.y = y), g.add(b));
  }
  const cap = mesh(new CylinderGeometry(0.032, 0.036, 0.04, 10), M.brass);
  (cap.position.y = 0.105, g.add(cap));
  const ring = mesh(new TorusGeometry(0.022, 0.006, 6, 14), M.brass);
  (ring.rotation.x = Math.PI / 2.4, (ring.position.y = 0.138), g.add(ring));
  return g;
}

// 手榴弹：菠萝纹球体 + 引信 + 保险握片 + 拉环。
function buildGrenade() {
  const g = new Group();
  g.name = "gear-grenade";
  const body = mesh(new SphereGeometry(0.072, 12, 10), M.grenBody);
  (body.scale.set(1, 1.14, 1), g.add(body));
  for (const y of [-0.045, 0, 0.045]) {
    const r = mesh(new TorusGeometry(0.070, 0.0055, 5, 16), M.darkSteel);
    (r.rotation.x = Math.PI / 2, (r.position.y = y), g.add(r));
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2,
      rib = mesh(new BoxGeometry(0.008, 0.11, 0.008), M.darkSteel);
    (rib.position.set(Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07), g.add(rib));
  }
  const fuse = mesh(new CylinderGeometry(0.022, 0.026, 0.036, 8), M.darkSteel);
  (fuse.position.y = 0.095, g.add(fuse));
  const lever = mesh(new BoxGeometry(0.012, 0.078, 0.026), M.brass);
  (lever.position.set(0.03, 0.07, 0), (lever.rotation.z = -0.24), g.add(lever));
  const pin = mesh(new TorusGeometry(0.017, 0.005, 6, 12), M.brass);
  (pin.rotation.y = Math.PI / 2, pin.position.set(0.046, 0.115, 0), g.add(pin));
  return g;
}

export function createGearModels() {
  const models = {
    melee: [buildKnife()],
    throwable: [buildSmoke(), buildGrenade()],
  };
  for (const list of [models.melee, models.throwable])
    for (const g of list)
      g.traverse((o) => {
        o.frustumCulled = !1;
        o.castShadow = !1;
      });
  return models;
}

// 投掷物在世界中飞行时用同一套几何的克隆（共享 geometry/material）。
export function createProjectileModels() {
  return [buildSmoke(), buildGrenade()];
}
