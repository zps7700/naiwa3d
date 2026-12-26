// 世界空间投掷物系统：烟雾蛋 / 手榴弹 / 40mm 榴弹炮专享流线弹丸。
// 全部程序化几何 + 对象池，零位图；爆炸与烟雾复用现成 fx 粒子池，不新建粒子系统。
// 支持单机与联机：detonate 会广播 aoe:explode 事件，联机层据此结算远程目标。
import {
  AdditiveBlending,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from "../vendor/three-r180.js";
import { WORLD_BOUNDS } from "../core/config.js";
import { createProjectileModels } from "./loadout-gear.js";

const GRAVITY = 15.5;
const DOWN = new Vector3(0, -1, 0);
const UP = new Vector3(0, 1, 0);
const _dir = new Vector3();
const _hit = new Vector3();
const _velDir = new Vector3();

// 专用 40mm 榴弹炮弹丸（黄铜弹壳 + 暗绿弹体 + 橙红曳光尾焰），不再拿巨大手榴弹充数。
function buildShellModel() {
  const g = new Group();
  g.name = "proj-40mm-shell";
  const body = new Mesh(
    new CylinderGeometry(0.036, 0.038, 0.14, 10),
    new MeshStandardMaterial({ color: 0x455239, roughness: 0.48, metalness: 0.55 }),
  );
  const nose = new Mesh(
    new SphereGeometry(0.036, 10, 8),
    new MeshStandardMaterial({ color: 0xc9964d, roughness: 0.34, metalness: 0.82 }),
  );
  nose.scale.set(1, 1.35, 1);
  nose.position.y = 0.07;
  const band = new Mesh(
    new CylinderGeometry(0.04, 0.04, 0.022, 10),
    new MeshStandardMaterial({ color: 0xd4a455, roughness: 0.3, metalness: 0.85 }),
  );
  band.position.y = -0.02;
  const glow = new Mesh(
    new SphereGeometry(0.032, 8, 6),
    new MeshBasicMaterial({
      color: 0xff9a38,
      transparent: !0,
      opacity: 0.92,
      blending: AdditiveBlending,
      depthWrite: !1,
      toneMapped: !1,
    }),
  );
  glow.position.y = -0.085;
  g.add(body, nose, band, glow);
  g.traverse((o) => {
    o.frustumCulled = !1;
    o.castShadow = !1;
  });
  return g;
}

export function createProjectiles(context) {
  const scene = context.scene;
  const models = createProjectileModels(); // [smoke, grenade]
  const shellModel = buildShellModel();
  const live = [];
  const pool = { smoke: [], grenade: [], shell: [] };
  const clouds = [];
  let smokeTick = 0;

  function acquire(kind) {
    let m = pool[kind].pop();
    if (!m) {
      m = (kind === "shell" ? shellModel : models[kind === "smoke" ? 0 : 1]).clone(!0);
      m.traverse((o) => {
        o.frustumCulled = !1;
        o.castShadow = !1;
      });
      scene.add(m);
    }
    return ((m.visible = !0), m);
  }

  function release(p) {
    (p.mesh.visible = !1, pool[p.kind].push(p.mesh));
  }

  function spawn(kind, origin, dir, opts = {}) {
    const speed = opts.speed || (kind === "shell" ? 29 : 13.5),
      mesh = acquire(kind),
      vel = new Vector3().copy(dir).normalize().multiplyScalar(speed);
    (vel.y += kind === "shell" ? 1.35 : 2.6,
      context.player &&
        context.player.vel &&
        vel.addScaledVector(context.player.vel, 0.25));
    mesh.position.copy(origin);
    mesh.rotation.set(0, 0, 0);
    if (kind === "shell") {
      _velDir.copy(vel).normalize();
      mesh.quaternion.setFromUnitVectors(UP, _velDir);
    }
    live.push({
      kind,
      mesh,
      pos: origin.clone(),
      vel,
      t: 0,
      life: opts.life || 3.4,
      spin: 5 + Math.random() * 4,
      radius: opts.radius || (kind === "shell" ? 5.2 : 4.0),
      damage: opts.damage || (kind === "shell" ? 155 : 105),
      smoke: opts.smoke !== !1,
    });
    return live[live.length - 1];
  }

  function makeCloud(pos, duration) {
    let shell = null;
    try {
      shell = new Mesh(
        new SphereGeometry(1, 14, 10),
        new MeshBasicMaterial({
          color: 0x9aa8a2,
          transparent: !0,
          opacity: 0.11,
          side: DoubleSide,
          depthWrite: !1,
          toneMapped: !1,
        }),
      );
      (shell.position.copy(pos), (shell.position.y += 1.05), scene.add(shell));
    } catch {}
    clouds.push({ pos: pos.clone(), t: 0, duration, tick: 0, shell, r: 0.8 });
  }

  function detonate(p) {
    const pos = p.pos.clone(),
      fx = context.fx;
    if (p.kind === "smoke") {
      makeCloud(pos, 6.5);
      try {
        fx &&
          fx.smoke &&
          fx.smoke(pos, {
            size: 1.5,
            life: 2.2,
            rise: 0.7,
            count: 8,
            alpha: 0.42,
            color: 0xb9c8c0,
          });
      } catch {}
    } else {
      const scale = p.kind === "shell" ? 1.75 : 1.15;
      try {
        fx && fx.explosion && fx.explosion(pos, scale);
      } catch {}
      try {
        fx && fx.sparks && fx.sparks(pos, null, p.kind === "shell" ? 28 : 20);
      } catch {}
      try {
        context.render &&
          context.render.lightPool &&
          context.render.lightPool.flash(pos, 0xff9a38, p.kind === "shell" ? 110 : 75, 16, 0.18);
      } catch {}
      try {
        context.combat &&
          context.combat.explode &&
          context.combat.explode(pos, p.radius, p.damage, "player");
      } catch {}
      context.events.emit("aoe:explode", {
        pos,
        radius: p.radius,
        damage: p.damage,
        kind: p.kind,
      });
      context.events.emit("weapon:explosion", { pos, radius: p.radius });
    }
    release(p);
  }

  function update(dt) {
    if (!live.length && !clouds.length) return;
    const physics = context.physics;
    const minWaterY = (WORLD_BOUNDS ? WORLD_BOUNDS.seaY : -1.6) + 0.08;
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i];
      p.t += dt;
      p.vel.y -= GRAVITY * dt;
      _dir.copy(p.vel).multiplyScalar(dt);
      const step = _dir.length();
      let landed = !1;
      // 沿速度矢量精确扫掠防穿墙；仅当真实贴地（<0.18m）或触及水面（seaY）才引爆，避免过河空中误炸。
      try {
        if (step > 1e-4 && physics && physics.raycast) {
          _hit.copy(_dir).divideScalar(step);
          const wall = physics.raycast(p.pos, _hit, step + 0.14);
          if (wall && wall.dist < step + 0.14) {
            p.pos.addScaledVector(_hit, Math.max(0, wall.dist - 0.05));
            landed = !0;
          }
        }
        if (!landed && p.vel.y < 0 && physics && physics.raycast) {
          const ground = physics.raycast(p.pos, DOWN, 0.2);
          ground && ground.dist < 0.18 && (landed = !0);
        }
      } catch {}
      !landed && p.pos.y <= minWaterY && ((p.pos.y = minWaterY), (landed = !0));
      !landed && p.pos.add(_dir);
      p.mesh.position.copy(p.pos);
      if (p.kind === "shell") {
        if (p.vel.lengthSq() > 0.01) {
          _velDir.copy(p.vel).normalize();
          p.mesh.quaternion.setFromUnitVectors(UP, _velDir);
        }
      } else {
        p.mesh.rotation.x += dt * p.spin;
        p.mesh.rotation.z += dt * p.spin * 0.7;
      }
      if (p.smoke && p.kind !== "smoke") {
        smokeTick -= dt;
        if (smokeTick <= 0) {
          smokeTick = p.kind === "shell" ? 0.045 : 0.09;
          try {
            context.fx &&
              context.fx.smoke &&
              context.fx.smoke(p.pos, {
                size: p.kind === "shell" ? 0.2 : 0.16,
                life: 0.65,
                rise: 0.45,
                count: 1,
                alpha: p.kind === "shell" ? 0.34 : 0.26,
              });
          } catch {}
        }
      }
      if (landed || p.t >= p.life) {
        (detonate(p), live.splice(i, 1));
      }
    }

    for (let i = clouds.length - 1; i >= 0; i--) {
      const c = clouds[i];
      c.t += dt;
      c.tick -= dt;
      c.r = Math.min(3.1, 0.8 + c.t * 0.55);
      if (c.shell) {
        (c.shell.scale.setScalar(c.r),
          (c.shell.material.opacity =
            0.11 *
            Math.min(1, c.t / 0.8) *
            Math.max(0, 1 - Math.max(0, c.t - c.duration + 1.2) / 1.2)));
      }
      if (c.tick <= 0) {
        c.tick = 0.14;
        try {
          context.fx &&
            context.fx.smoke &&
            context.fx.smoke(c.pos, {
              size: c.r * 0.95,
              life: 2.4,
              rise: 0.55,
              count: 3,
              alpha: 0.3,
              color: 0xb9c8c0,
            });
        } catch {}
      }
      if (c.t >= c.duration) {
        c.shell &&
          (scene.remove(c.shell),
          c.shell.geometry.dispose(),
          c.shell.material.dispose());
        clouds.splice(i, 1);
      }
    }
  }

  function clear() {
    for (const p of live) release(p);
    live.length = 0;
    for (const c of clouds) {
      c.shell &&
        (scene.remove(c.shell),
        c.shell.geometry.dispose(),
        c.shell.material.dispose());
    }
    clouds.length = 0;
  }

  return {
    spawn,
    update,
    clear,
    get live() {
      return live;
    },
    get clouds() {
      return clouds;
    },
  };
}
