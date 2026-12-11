// 世界空间投掷物系统：烟雾蛋 / 手榴弹 / 榴弹炮弹丸。
// 全部程序化几何 + 对象池，零位图；爆炸与烟雾复用现成 fx 粒子池，不新建粒子系统。
// 支持单机与联机：detonate 会广播 aoe:explode 事件，联机层据此结算远程目标。
import {
  AdditiveBlending,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  Vector3,
} from "../vendor/three-r180.js";
import { createProjectileModels } from "./loadout-gear.js";

const GRAVITY = 15.5;
const DOWN = new Vector3(0, -1, 0);
const _dir = new Vector3();
const _hit = new Vector3();

export function createProjectiles(context) {
  const scene = context.scene;
  const models = createProjectileModels(); // [smoke, grenade]
  const live = [];
  const pool = { smoke: [], grenade: [], shell: [] };
  const clouds = [];
  let smokeTick = 0;

  function acquire(kind) {
    let m = pool[kind].pop();
    if (!m) {
      m = models[kind === "smoke" ? 0 : 1].clone(!0);
      kind === "shell" && m.scale.setScalar(1.35);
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
    const speed = opts.speed || (kind === "shell" ? 26 : 12.5),
      mesh = acquire(kind),
      vel = new Vector3().copy(dir).normalize().multiplyScalar(speed);
    (vel.y += kind === "shell" ? 1.1 : 2.4,
      context.player &&
        context.player.vel &&
        vel.addScaledVector(context.player.vel, 0.3));
    mesh.position.copy(origin);
    mesh.rotation.set(0, 0, 0);
    live.push({
      kind,
      mesh,
      pos: origin.clone(),
      vel,
      t: 0,
      life: opts.life || 3.2,
      spin: 5 + Math.random() * 4,
      radius: opts.radius || (kind === "shell" ? 4.6 : 3.8),
      damage: opts.damage || (kind === "shell" ? 130 : 95),
      smoke: opts.smoke !== !1,
    });
    return live[live.length - 1];
  }

  function makeCloud(pos, duration) {
    let shell = null;
    try {
      shell = new Mesh(
        new SphereGeometry(1, 12, 10),
        new MeshBasicMaterial({
          color: 0x9aa8a2,
          transparent: !0,
          opacity: 0.13,
          side: DoubleSide,
          depthWrite: !1,
          toneMapped: !1,
        }),
      );
      (shell.position.copy(pos), (shell.position.y += 1.1), scene.add(shell));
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
      const scale = p.kind === "shell" ? 1.55 : 1.1;
      try {
        fx && fx.explosion && fx.explosion(pos, scale);
      } catch {}
      try {
        fx && fx.sparks && fx.sparks(pos, null, 20);
      } catch {}
      try {
        context.combat &&
          context.combat.explode &&
          context.combat.explode(pos, p.radius, p.damage, "player");
      } catch {}
      // 联机层监听此事件，对远程玩家 / AI 陪练结算范围伤害。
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
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i];
      p.t += dt;
      p.vel.y -= GRAVITY * dt;
      _dir.copy(p.vel).multiplyScalar(dt);
      const step = _dir.length();
      let landed = !1;
      // 前方短射线：撞墙立即引爆；向下短射线：贴地立即引爆。
      try {
        if (step > 1e-4 && physics && physics.raycast) {
          _hit.copy(_dir).divideScalar(step);
          const wall = physics.raycast(p.pos, _hit, step + 0.12);
          if (wall && wall.dist < step + 0.12) {
            p.pos.addScaledVector(_hit, Math.max(0, wall.dist - 0.05));
            landed = !0;
          }
        }
        if (!landed && physics && physics.raycast) {
          const ground = physics.raycast(p.pos, DOWN, 0.42);
          ground && ground.dist < 0.4 && (landed = !0);
        }
      } catch {}
      !landed && p.pos.y <= 0.1 && (landed = !0);
      !landed && p.pos.add(_dir);
      (p.mesh.position.copy(p.pos),
        (p.mesh.rotation.x += dt * p.spin),
        (p.mesh.rotation.z += dt * p.spin * 0.7));
      // 飞行中的引信拖烟（低频，避免每帧发射粒子）
      if (p.smoke && p.kind !== "smoke") {
        smokeTick -= dt;
        if (smokeTick <= 0) {
          smokeTick = 0.09;
          try {
            context.fx &&
              context.fx.smoke &&
              context.fx.smoke(p.pos, {
                size: 0.16,
                life: 0.7,
                rise: 0.5,
                count: 1,
                alpha: 0.28,
              });
          } catch {}
        }
      }
      if (landed || p.t >= p.life) {
        (detonate(p), live.splice(i, 1));
      }
    }

    // 烟雾云：持续发烟 + 体积球缓慢膨胀，用于遮挡视线。
    for (let i = clouds.length - 1; i >= 0; i--) {
      const c = clouds[i];
      c.t += dt;
      c.tick -= dt;
      c.r = Math.min(3.1, 0.8 + c.t * 0.55);
      if (c.shell) {
        (c.shell.scale.setScalar(c.r),
          (c.shell.material.opacity =
            0.13 * Math.min(1, c.t / 0.8) *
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
        c.shell && (scene.remove(c.shell), c.shell.geometry.dispose(), c.shell.material.dispose());
        clouds.splice(i, 1);
      }
    }
  }

  function clear() {
    for (const p of live) release(p);
    live.length = 0;
    for (const c of clouds) {
      c.shell && (scene.remove(c.shell), c.shell.geometry.dispose(), c.shell.material.dispose());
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
