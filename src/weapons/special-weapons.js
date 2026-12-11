// 特殊武器系统：榴弹炮 / 激光炮 / 抗伤护甲。
// 三座灯塔各对应一件奖励，点亮后发放给点亮者；纯程序化 three.js 几何，零位图。
// 榴弹炮与激光炮是可开火武器（第 4 槽），护甲是常驻被动减伤 + 护盾视觉。
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  AdditiveBlending,
  DoubleSide,
} from "../vendor/three-r180.js";
import { TOWER_REWARDS } from "../game/match-rules.js";

const M = {
  body: new MeshStandardMaterial({ color: 0x30383d, roughness: 0.5, metalness: 0.72 }),
  dark: new MeshStandardMaterial({ color: 0x151b1f, roughness: 0.62, metalness: 0.6 }),
  brass: new MeshStandardMaterial({ color: 0xb9884a, roughness: 0.4, metalness: 0.7 }),
  grip: new MeshStandardMaterial({ color: 0x22282b, roughness: 0.86, metalness: 0.05 }),
  glBody: new MeshStandardMaterial({ color: 0x4a4132, roughness: 0.52, metalness: 0.55 }),
  laserBody: new MeshStandardMaterial({ color: 0x22303a, roughness: 0.42, metalness: 0.78 }),
  glow: new MeshBasicMaterial({
    color: 0x67e8ff,
    transparent: !0,
    opacity: 0.9,
    blending: AdditiveBlending,
    depthWrite: !1,
    toneMapped: !1,
  }),
  glowWarm: new MeshBasicMaterial({
    color: 0xffab52,
    transparent: !0,
    opacity: 0.9,
    blending: AdditiveBlending,
    depthWrite: !1,
    toneMapped: !1,
  }),
};

function mesh(geo, mat) {
  const m = new Mesh(geo, mat);
  return ((m.castShadow = !1), (m.receiveShadow = !1), (m.frustumCulled = !1), m);
}

// 榴弹炮：短粗发射管 + 转轮弹仓 + 前握把 + 顶部照门。
export function buildGrenadeLauncher() {
  const g = new Group();
  g.name = "special-grenade-launcher";
  const tube = mesh(new CylinderGeometry(0.062, 0.07, 0.62, 16), M.glBody);
  (tube.rotation.x = Math.PI / 2, (tube.position.z = -0.24), g.add(tube));
  const muzzle = mesh(new TorusGeometry(0.064, 0.014, 8, 20), M.brass);
  (muzzle.position.z = -0.55, g.add(muzzle));
  const drum = mesh(new CylinderGeometry(0.098, 0.098, 0.15, 12), M.dark);
  (drum.rotation.z = Math.PI / 2, (drum.position.set(0, -0.035, 0.02)), g.add(drum));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2,
      chamber = mesh(new CylinderGeometry(0.022, 0.022, 0.16, 8), M.brass);
    (chamber.rotation.z = Math.PI / 2,
      chamber.position.set(0.09, -0.035 + Math.cos(a) * 0.062, 0.02 + Math.sin(a) * 0.062),
      g.add(chamber));
  }
  const body = mesh(new BoxGeometry(0.13, 0.12, 0.34), M.body);
  (body.position.set(0, 0.01, 0.2), g.add(body));
  const grip = mesh(new BoxGeometry(0.062, 0.19, 0.075), M.grip);
  (grip.position.set(0, -0.14, 0.19), (grip.rotation.x = -0.22), g.add(grip));
  const fore = mesh(new BoxGeometry(0.075, 0.1, 0.16), M.grip);
  (fore.position.set(0, -0.09, -0.22), g.add(fore));
  const sight = mesh(new BoxGeometry(0.02, 0.055, 0.03), M.brass);
  (sight.position.set(0, 0.1, -0.34), g.add(sight));
  const led = mesh(new SphereGeometry(0.018, 8, 6), M.glowWarm);
  (led.position.set(0.07, 0.045, 0.12), g.add(led));
  return g;
}

// 激光炮：长机身 + 能量核心 + 双侧散热片 + 聚焦枪口。
export function buildLaserCannon() {
  const g = new Group();
  g.name = "special-laser-cannon";
  const hull = mesh(new BoxGeometry(0.15, 0.13, 0.52), M.laserBody);
  (hull.position.z = -0.14, g.add(hull));
  const rail = mesh(new BoxGeometry(0.035, 0.03, 0.66), M.body);
  (rail.position.set(0, 0.082, -0.2), g.add(rail));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const fin = mesh(new BoxGeometry(0.055, 0.075, 0.014), M.dark);
      (fin.position.set(s * 0.095, 0.005, -0.38 + i * 0.075), g.add(fin));
    }
    const strip = mesh(new BoxGeometry(0.008, 0.012, 0.42), M.glow);
    (strip.position.set(s * 0.079, 0.045, -0.16), g.add(strip));
  }
  const core = mesh(new SphereGeometry(0.052, 12, 10), M.glow);
  (core.position.set(0, 0.005, 0.02), g.add(core));
  const coreRing = mesh(new TorusGeometry(0.068, 0.009, 6, 20), M.brass);
  (coreRing.position.set(0, 0.005, 0.02), g.add(coreRing));
  const barrel = mesh(new CylinderGeometry(0.032, 0.045, 0.44, 12), M.body);
  (barrel.rotation.x = Math.PI / 2, (barrel.position.z = -0.55), g.add(barrel));
  const focus = mesh(new TorusGeometry(0.038, 0.012, 8, 18), M.glow);
  (focus.position.z = -0.77, g.add(focus));
  const emitter = mesh(new SphereGeometry(0.026, 10, 8), M.glow);
  (emitter.position.z = -0.77, g.add(emitter));
  const grip = mesh(new BoxGeometry(0.06, 0.2, 0.08), M.grip);
  (grip.position.set(0, -0.15, 0.16), (grip.rotation.x = -0.2), g.add(grip));
  const stock = mesh(new BoxGeometry(0.1, 0.09, 0.2), M.dark);
  (stock.position.set(0, -0.01, 0.28), g.add(stock));
  return g;
}

export function createSpecialModels() {
  const models = {
    grenade: buildGrenadeLauncher(),
    laser: buildLaserCannon(),
  };
  for (const g of Object.values(models))
    g.traverse((o) => {
      o.frustumCulled = !1;
      o.castShadow = !1;
    });
  return models;
}

// 护盾视觉（抗伤护甲）：单层球壳 + 双环，仅在装备护甲时常驻。
export function createArmorShield() {
  const g = new Group();
  g.name = "special-armor-shield";
  const mat = new MeshBasicMaterial({
    color: 0x9dff9a,
    transparent: !0,
    opacity: 0.085,
    side: DoubleSide,
    depthWrite: !1,
    blending: AdditiveBlending,
    toneMapped: !1,
  });
  const shell = new Mesh(new SphereGeometry(1, 18, 12), mat);
  (shell.scale.set(1, 1.28, 1), (shell.position.y = 0.94));
  const ringMat = mat.clone();
  ringMat.opacity = 0.42;
  const r1 = new Mesh(new TorusGeometry(1, 0.018, 6, 36), ringMat),
    r2 = new Mesh(new TorusGeometry(0.8, 0.012, 6, 36), ringMat.clone());
  (r1.rotation.x = Math.PI / 2,
    (r2.rotation.x = Math.PI / 2.5),
    (r1.position.y = r2.position.y = 0.94),
    g.add(shell, r1, r2),
    (g.userData = { shell, r1, r2, t: 0 }),
    g.traverse((o) => (o.frustumCulled = !1)),
    (g.visible = !1));
  return g;
}

const AMMO = { grenade: 6, laser: 14 };
const ARMOR_MAX = 100;

export function createSpecialSystem(context, projectiles) {
  const unlocked = new Set();
  const ammo = { grenade: 0, laser: 0 };
  const shield = createArmorShield();
  context.scene.add(shield);
  let active = null,
    armorHp = 0,
    beamT = 0,
    beam = null;

  function ensureBeam() {
    if (beam) return beam;
    beam = new Mesh(
      new CylinderGeometry(0.028, 0.028, 1, 8, 1, !0),
      new MeshBasicMaterial({
        color: 0x8af2ff,
        transparent: !0,
        opacity: 0.85,
        blending: AdditiveBlending,
        depthWrite: !1,
        side: DoubleSide,
        toneMapped: !1,
      }),
    );
    (beam.visible = !1, (beam.frustumCulled = !1), context.scene.add(beam));
    return beam;
  }

  function grant(key) {
    const def = TOWER_REWARDS.find((r) => r.key === key);
    if (!def) return null;
    const fresh = !unlocked.has(key);
    unlocked.add(key);
    if (key === "armor") {
      armorHp = ARMOR_MAX;
    } else {
      ammo[key] = AMMO[key];
      active = key; // 获得武器后自动装备，给玩家即时反馈
    }
    context.events.emit("special:granted", { key, name: def.name, fresh });
    return def;
  }

  function equip(key) {
    if (!unlocked.has(key) || key === "armor") return !1;
    return ((active = key), context.events.emit("special:equip", { key }), !0);
  }

  function cycle() {
    const list = ["grenade", "laser"].filter((k) => unlocked.has(k) && ammo[k] > 0);
    if (!list.length) return null;
    const i = list.indexOf(active);
    active = list[(i + 1) % list.length];
    context.events.emit("special:equip", { key: active });
    return active;
  }

  function refill() {
    for (const k of ["grenade", "laser"])
      unlocked.has(k) && (ammo[k] = AMMO[k]);
    armorHp = unlocked.has("armor") ? ARMOR_MAX : 0;
    context.events.emit("special:refill", {});
  }

  // 返回实际应扣的血量（护甲先吸收）。
  function absorb(dmg) {
    if (!unlocked.has("armor") || armorHp <= 0) return dmg * reduction();
    const absorbed = Math.min(armorHp, dmg * 0.55);
    armorHp = Math.max(0, armorHp - absorbed);
    return (dmg - absorbed) * 0.55;
  }

  function reduction() {
    return unlocked.has("armor") ? 0.55 : 1;
  }

  function fire(origin, dir) {
    if (!active || !unlocked.has(active) || ammo[active] <= 0) return !1;
    const fx = context.fx,
      target = new Vector3();
    if (active === "grenade") {
      const p = origin.clone().addScaledVector(dir, 0.5);
      projectiles.spawn("shell", p, dir, { speed: 27, radius: 4.8, damage: 135 });
    } else {
      const hit = context.combat.playerShot(origin, dir, { damage: 82, range: 220 });
      target.copy(hit && hit.point ? hit.point : origin).addScaledVector(dir, hit && hit.point ? 0 : 220);
      const b = ensureBeam(),
        mid = origin.clone().add(target).multiplyScalar(0.5),
        len = origin.distanceTo(target);
      (b.position.copy(mid),
        b.scale.set(1, len, 1),
        b.quaternion.setFromUnitVectors(
          new Vector3(0, 1, 0),
          target.clone().sub(origin).normalize(),
        ),
        (b.visible = !0),
        (beamT = 0.09));
      fx && fx.tracer && fx.tracer(origin, target, {
        color: 0x8af2ff,
        intensity: 26,
        width: 0.05,
        speed: 400,
      });
      fx && fx.sparks && hit && hit.point && fx.sparks(hit.point, hit.normal, 12);
    }
    (ammo[active] = Math.max(0, ammo[active] - 1),
      context.events.emit("special:fire", { key: active, left: ammo[active] }));
    ammo[active] <= 0 && cycle();
    return !0;
  }

  function update(dt) {
    if (beam && beamT > 0) {
      beamT -= dt;
      beam.material.opacity = Math.max(0, beamT / 0.09) * 0.85;
      beamT <= 0 && (beam.visible = !1);
    }
    const has = unlocked.has("armor"),
      p = context.player;
    shield.visible = !!(has && p && p.alive && p.view !== 1);
    if (shield.visible) {
      (shield.position.set(p.pos.x, p.pos.y, p.pos.z),
        (shield.userData.t += dt),
        (shield.userData.r1.rotation.z += dt * 0.9),
        (shield.userData.r2.rotation.z -= dt * 0.65),
        (shield.userData.shell.material.opacity =
          (0.08 + 0.06 * (0.5 + 0.5 * Math.sin(shield.userData.t * 3.2))) *
          (0.35 + 0.65 * (armorHp / ARMOR_MAX))));
    }
  }

  function reset() {
    (unlocked.clear(),
      (active = null),
      (armorHp = 0),
      (ammo.grenade = ammo.laser = 0),
      beam && (beam.visible = !1),
      (shield.visible = !1),
      (beamT = 0));
  }

  return {
    grant,
    equip,
    cycle,
    fire,
    refill,
    absorb,
    reduction,
    update,
    reset,
    get unlocked() {
      return [...unlocked];
    },
    get active() {
      return active;
    },
    get ammo() {
      return { ...ammo };
    },
    get armorHp() {
      return armorHp;
    },
    get armorMax() {
      return ARMOR_MAX;
    },
    hud() {
      return {
        unlocked: [...unlocked],
        active,
        ammo: { ...ammo },
        armorHp,
        armorMax: ARMOR_MAX,
      };
    },
  };
}
