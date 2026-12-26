// Player movement, camera, health, recoil and regeneration.
import { Euler, Vector3 } from "../vendor/three-r180.js";
import { PLAYER_DIMENSIONS, WORLD_BOUNDS } from "../core/config.js";
import { clamp, damp, lerp, saturate, smoothstep } from "../core/math.js";
import { buildMilkFrog } from "../characters/milk-frog.js";

const PLAYER_MOVEMENT = {
  walk: 3.8,
  sprint: 6.4,
  crouch: 1.9,
  ads: 2.4,
  accelGround: 34,
  decelGround: 26,
  accelAir: 9,
  gravity: 21,
  jumpApex: 1,
  coyote: 0.12,
  jumpBuffer: 0.13,
  standHeight: PLAYER_DIMENSIONS.height,
  crouchHeight: 1.15,
  eyeRate: 11,
  stride: {
    walk: 1.55,
    sprint: 2.1,
    crouch: 1.05,
  },
  bobY: 0.024,
  bobX: 0.013,
  bobSprint: 1.9,
  bobAds: 0.22,
  rollStrafe: 0.02,
  landDip: 0.36,
  landDipMax: 0.2,
  fovSprint: 6,
  fovAds: 52,
  adsLook: 0.6,
  regenDelay: 4,
  regenRate: 25,
  recoilKeep: 0.35,
  recoilApply: 38,
  recoilRecover: 8.2,
  recoilHold: 0.07,
  shakeDecay: 2.0,
  shakePitch: 0.03,
  shakeYaw: 0.03,
  shakeRoll: 0.045,
  pitchLimit: 1.5,
};

const JUMP_SPEED = Math.sqrt(
  2 * PLAYER_MOVEMENT.gravity * PLAYER_MOVEMENT.jumpApex,
);

function createPlayer(context) {
  let e = context.camera,
    t = () => (context.render && context.render.post) || n,
    n = {},
    s = PLAYER_DIMENSIONS.eye,
    o = PLAYER_MOVEMENT.standHeight,
    r = 0,
    a = 0,
    l = !0,
    c = 0,
    u = 0,
    h = 0,
    f = 0,
    p = 0,
    d = 0,
    v = 0,
    g = {
      x: 0,
      v: 0,
    },
    x = 0,
    y = 0,
    b = 0,
    m = 0,
    A = 0,
    _ = 0,
    M = 0,
    E = 99,
    w = 0,
    S = 0,
    z = 0,
    flinchRoll = 0,
    hitPop = 0,
    H = PLAYER_DIMENSIONS.fov,
    O = 0,
    q = "concrete",
    U = new Vector3(),
    T = new Euler(0, 0, 0, "YXZ"),
    D = new Vector3(),
    viewBody = null,
    viewBlend = 0,
    viewBoom = 0,
    viewPhase = 0,
    viewBack = new Vector3(),
    viewPivot = new Vector3(),
    C = {
      pos: new Vector3(),
      eye: new Vector3(),
      vel: new Vector3(),
      forward: new Vector3(0, 0, -1),
      yaw: 0,
      pitch: 0,
      health: 100,
      maxHealth: 100,
      alive: !0,
      onGround: !0,
      sprinting: !1,
      crouching: !1,
      ads: 0,
      speed: 0,
      // 截图自检用：非空时用这个速度驱动第三人称步态，不改物理状态。
      gaitOverride: null,
      enabled: !0,
      invulnerable: !1,
      baseFov: PLAYER_DIMENSIONS.fov,
      hurtPulse: 0,
      lookScale: 1,
      lastSafe: D,
      view: 0,
      tuning: PLAYER_MOVEMENT,
      setView(F) {
        const X = F ? 1 : 0;
        if (C.view === X) return;
        ((C.view = X), X && ensureViewBody());
        (applyViewVisibility(), context.events.emit("player:view", { third: !!X }));
      },
      toggleView() {
        C.setView(!C.view);
      },
      reset(F) {
        const X = F ||
          (context.level && context.level.playerStart) || {
            pos: new Vector3(),
            yaw: 0,
          };
        (C.pos.copy(X.pos),
          (C.yaw = X.yaw || 0),
          (C.pitch = 0),
          C.vel.set(0, 0, 0),
          (C.health = C.maxHealth),
          (C.alive = !0),
          (C.onGround = !0),
          (C.sprinting = !1),
          (C.crouching = !1),
          (C.invulnerable = !1),
          (C.speed = 0),
          (s = PLAYER_DIMENSIONS.eye),
          (o = PLAYER_MOVEMENT.standHeight),
          (r = 0),
          (a = 0),
          (l = !0),
          (c = 0),
          (u = 0),
          (h = 0),
          (f = 0),
          (p = d = 0),
          (v = 0),
          (g.x = g.v = 0),
          (x = y = b = m = 0),
          (A = 0),
          (_ = 0),
          (E = 99),
          (w = 0),
          (S = 0),
          (z = 0),
          (flinchRoll = 0),
          (hitPop = 0),
          (C.hurtPulse = 0),
          D.copy(C.pos));
        const ne = t();
        ((ne.damage = 0), (ne.lowHealth = 0), (ne.ads = 0), K(0));
      },
      damage(F, X) {
        !C.alive ||
          C.invulnerable ||
          !(F > 0) ||
          // 抗伤护甲：先吸收 55%，再对剩余部分减伤 45%。
          ((F =
            context.special && context.special.absorb
              ? context.special.absorb(F)
              : F),
          (C.health = Math.max(0, C.health - F)),
          (E = 0),
          (w = Math.min(0.82, w + 0.24 + F / 55)),
          (() => {
            // 受击方向微倾：根据来弹方向与视角右轴点积给出瞬时侧倾，提供直观空间受击反馈
            if (X && Number.isFinite(X.x) && Number.isFinite(X.z)) {
              const dx = X.x - C.pos.x,
                dz = X.z - C.pos.z,
                dl = Math.hypot(dx, dz) || 1;
              const rx = Math.cos(C.yaw),
                rz = -Math.sin(C.yaw);
              const side = (dx * rx + dz * rz) / dl;
              flinchRoll = clamp(flinchRoll - side * (0.035 + F * 0.0012), -0.075, 0.075);
            }
          })(),
          C.addShake(0.18 + F / 75),
          context.events.emit("player:hit", {
            amount: F,
            fromPos: X,
          }),
          C.health <= 0 &&
            ((C.alive = !1),
            (z = 0),
            (C.sprinting = !1),
            context.events.emit("player:dead", {})));
      },
      heal(F) {
        C.alive && (C.health = Math.min(C.maxHealth, C.health + F));
      },
      addRecoil(F = 0, X = 0) {
        const ne = PLAYER_MOVEMENT.recoilKeep;
        ((C.pitch = clamp(
          C.pitch + F * ne,
          -PLAYER_MOVEMENT.pitchLimit,
          PLAYER_MOVEMENT.pitchLimit,
        )),
          (C.yaw += X * ne),
          (x += F * (1 - ne)),
          (y += X * (1 - ne)),
          (x = clamp(x, -0.3, 0.3)),
          (y = clamp(y, -0.2, 0.2)),
          (A = PLAYER_MOVEMENT.recoilHold));
      },
      addShake(F = 0.3) {
        _ = Math.min(1, _ + F);
      },
      setFov(F) {
        C.baseFov = clamp(+F || PLAYER_DIMENSIONS.fov, 55, 100);
      },
      update: N,
    };
  context.events.on("explosion", (F) => {
    if (!F || !F.pos) return;
    const X = C.eye.distanceTo(F.pos),
      ne = F.size || 1,
      re = saturate(1 - X / (14 + ne * 10)) * (0.35 + 0.35 * ne);
    re > 0.01 && C.addShake(re);
  });
  // 命中弱点或击杀时的瞬时手感回弹（极轻微 FOV 冲击，不眩晕、增强确认感）
  context.events.on("player:hitEnemy", (F) => {
    if (!F) return;
    if (F.killed) hitPop = Math.min(2.0, hitPop + 1.4);
    else if (F.weak || F.part === "weak") hitPop = Math.min(1.4, hitPop + 0.7);
  });
  // ---- third-person view: lazy milk-frog body + boom behind the head
  const VIEW = { dist: 2.9, lift: 0.16, blend: 9, minBody: 1.55 };

  function ensureViewBody() {
    if (viewBody) return viewBody;
    viewBody = buildMilkFrog();
    viewBody.group.name = "player-frog";
    viewBody.group.visible = !1;
    context.scene.add(viewBody.group);
    // 第一人称开火 / 近战 / 投掷时，第三人称身体同步做一拍动作反馈。
    const pulse = (kind) => viewBody && viewBody.pulse && viewBody.pulse(kind);
    (context.events.on("weapon:fire", () => pulse("fire")),
      context.events.on("special:fire", () => pulse("fire")),
      context.events.on("weapon:melee", () => pulse("melee")),
      context.events.on("weapon:throw", () => pulse("throw")));
    return viewBody;
  }

  function applyViewVisibility() {
    viewBody && (viewBody.group.visible = C.view === 1 && viewBoom > VIEW.minBody);
    const F = context.weapon;
    F && F.root && (F.root.visible = C.view === 0);
  }

  function syncViewBody(F) {
    const X = context.weapon;
    C.view && X && X.root && (X.root.visible = !1);
    if (!viewBody) return;
    // 贴墙时相机会被挤到身体里，近裁剪面会把奶蛙剖开（看起来就是“透明”），
    // 所以相机一旦进到身体附近就直接收起自己的身体。
    const show = C.view === 1 && viewBoom > VIEW.minBody;
    if (viewBody.group.visible !== show) viewBody.group.visible = show;
    if (!show) return;
    const ne = viewBody,
      re = ne.group;
    (re.position.copy(C.pos), (re.rotation.y = C.yaw));
    re.scale.y = damp(re.scale.y, C.crouching ? 0.72 : 1, 9, F);
    // 速度单独传给步态系统：走/跑由速度判定，前倾恒定、分肢摆动，
    // 静止时平滑回中，不再出现「整只左右摇 / 跑着跑着变走」。
    // 第一 / 第三人称共用同一套槽位状态：切枪时第三人称奶蛙手里也要换道具。
    if (ne.setGear && X && X.slots) {
      const n = X.slots.current | 0,
        g = X.gear || {},
        v = g.variant || [0, 0, 0, 0],
        sk = g.special && g.special.active;
      ne.setGear(n, v[n] || 0, sk || null);
    }
    const $ = C.gaitOverride != null ? C.gaitOverride : C.onGround ? C.speed : 0;
    if (ne.updateGait)
      ne.updateGait($, F, C.gaitOverride != null ? C.gaitOverride > 4.4 : C.sprinting);
    else if (ne.walk) {
      viewPhase += $ * F * (1.5 + $ * 0.3);
      ne.walk(Math.sin(viewPhase * Math.PI) * clamp($ / 6, 0.15, 0.75));
    } else
      ((ne.legL.rotation.x = damp(ne.legL.rotation.x, 0, 8, F)),
        (ne.legR.rotation.x = damp(ne.legR.rotation.x, 0, 8, F)));
  }

  function G() {
    const F = context.physics && context.physics.boxes;
    if (!F) return !0;
    const X = PLAYER_DIMENSIONS.radius * 0.9,
      ne = C.pos.y + PLAYER_MOVEMENT.crouchHeight - 0.05,
      re = C.pos.y + PLAYER_MOVEMENT.standHeight;
    for (let $ = 0; $ < F.length; $++) {
      const ue = F[$];
      if (
        !ue.bulletOnly &&
        !(
          C.pos.x + X < ue.min.x ||
          C.pos.x - X > ue.max.x ||
          C.pos.z + X < ue.min.z ||
          C.pos.z - X > ue.max.z
        ) &&
        ue.min.y < re &&
        ue.max.y > ne
      )
        return !1;
    }
    return !0;
  }
  function j() {
    const F = C.pos.x,
      X = C.pos.z;
    try {
      if (
        context.ground &&
        context.ground.isPuddle &&
        C.pos.y < 0.05 &&
        context.ground.isPuddle(F, X)
      )
        return "water";
    } catch {}
    if (q && q !== "concrete") return q;
    try {
      return (
        (context.level &&
          context.level.groundSurfaceAt &&
          context.level.groundSurfaceAt(F, X)) ||
        q ||
        "concrete"
      );
    } catch {
      return q || "concrete";
    }
  }
  function N(F) {
    const X = context.input,
      ne = context.weapon || {};
    if (
      (ne.stub || typeof ne.ads != "number"
        ? ((O = damp(O, C.enabled && X.ads ? 1 : 0, 14, F)), (C.ads = O))
        : (C.ads = saturate(ne.ads)),
      !C.alive)
    ) {
      ((z += F), Q(F), K(F), ie(F));
      return;
    }
    const re = C.enabled;
    re && X.pressed("view") && C.toggleView();
    ((C.lookScale = lerp(1, PLAYER_MOVEMENT.adsLook, C.ads)),
      re &&
        ((C.yaw -= X.look.dx * C.lookScale),
        (C.pitch = clamp(
          C.pitch - X.look.dy * C.lookScale,
          -PLAYER_MOVEMENT.pitchLimit,
          PLAYER_MOVEMENT.pitchLimit,
        )),
        (C.yaw > Math.PI * 4 || C.yaw < -Math.PI * 4) &&
          (C.yaw = C.yaw % (Math.PI * 2))),
      re && X.crouch
        ? (C.crouching = !0)
        : C.crouching && G() && (C.crouching = !1),
      (o = C.crouching
        ? PLAYER_MOVEMENT.crouchHeight
        : PLAYER_MOVEMENT.standHeight));
    const ue = re ? X.move.x : 0,
      me = re ? X.move.y : 0,
      ee = ue * ue + me * me > 0.01,
      B =
        re &&
        X.sprint &&
        me > 0.55 &&
        Math.abs(ue) < 0.6 &&
        !C.crouching &&
        C.ads < 0.35 &&
        !X.fire;
    C.sprinting =
      (B && C.onGround && C.speed > PLAYER_MOVEMENT.walk * 0.6) ||
      (B && !C.onGround && C.sprinting);
    let P = PLAYER_MOVEMENT.walk;
    (C.crouching
      ? (P = PLAYER_MOVEMENT.crouch)
      : B && (P = PLAYER_MOVEMENT.sprint),
      (P = lerp(P, Math.min(P, PLAYER_MOVEMENT.ads), C.ads)),
      me < 0 && (P *= lerp(1, 0.82, -me)));
    const V = Math.sin(C.yaw),
      Y = Math.cos(C.yaw);
    U.set(ue * Y - me * V, 0, -ue * V - me * Y).multiplyScalar(P);
    let L = C.onGround
        ? ee
          ? PLAYER_MOVEMENT.accelGround
          : PLAYER_MOVEMENT.decelGround
        : ee
          ? PLAYER_MOVEMENT.accelAir
          : 0.6,
      Z = U.x - C.vel.x,
      J = U.z - C.vel.z;
    !C.onGround && !ee && ((Z = -C.vel.x), (J = -C.vel.z));
    const oe = Math.hypot(Z, J),
      fe = L * F;
    (oe <= fe || oe < 1e-6
      ? (C.onGround || ee) && ((C.vel.x = U.x), (C.vel.z = U.z))
      : ((C.vel.x += (Z / oe) * fe), (C.vel.z += (J / oe) * fe)),
      (r = C.onGround ? PLAYER_MOVEMENT.coyote : Math.max(0, r - F)),
      (a =
        re && X.pressed("jump")
          ? PLAYER_MOVEMENT.jumpBuffer
          : Math.max(0, a - F)),
      a > 0 &&
        r > 0 &&
        (!C.crouching || G()) &&
        ((C.vel.y = JUMP_SPEED),
        (a = 0),
        (r = 0),
        (C.onGround = !1),
        (C.crouching = !1),
        (o = PLAYER_MOVEMENT.standHeight),
        context.events.emit("player:jump", {
          pos: C.pos,
        })),
      (C.vel.y -= PLAYER_MOVEMENT.gravity * F * 0.5),
      C.vel.y < -40 && (C.vel.y = -40));
    const le = C.vel.y,
      R =
        context.physics.moveCapsule(
          C.pos,
          C.vel,
          F,
          PLAYER_DIMENSIONS.radius,
          o,
          l,
        ) || {};
    R.onGround || (C.vel.y -= PLAYER_MOVEMENT.gravity * F * 0.5);
    // 玩家与友军奶蛙、地面敌人之间的实体胶囊分离：杜绝走进角色身体内部看到空心穿模，
    // 分离后立即走 resolveCircle，保证绝不会被敌人挤穿墙体。
    let pushedByChar = !1;
    const sepFrom = (ox, oy, oz, minR, maxDy) => {
      if (Math.abs(oy - C.pos.y) > maxDy) return;
      const dx = C.pos.x - ox,
        dz = C.pos.z - oz,
        d2 = dx * dx + dz * dz;
      if (d2 < minR * minR) {
        const d = Math.sqrt(d2),
          nx = d > 1e-4 ? dx / d : Math.cos(C.yaw),
          nz = d > 1e-4 ? dz / d : -Math.sin(C.yaw),
          push = minR - d;
        C.pos.x += nx * push * 0.85;
        C.pos.z += nz * push * 0.85;
        const vn = C.vel.x * nx + C.vel.z * nz;
        vn < 0 && ((C.vel.x -= nx * vn), (C.vel.z -= nz * vn));
        pushedByChar = !0;
      }
    };
    const allies = (context.allies && context.allies.list) || [];
    for (let i = 0; i < allies.length; i++) {
      const a = allies[i];
      a && a.hp > 0 && a.mover && sepFrom(a.mover.pos.x, a.mover.pos.y, a.mover.pos.z, 0.76, 1.55);
    }
    const enemies = (context.enemies && context.enemies.list) || [];
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      en && en.alive && en.type !== "gull" && en.pos && sepFrom(en.pos.x, en.pos.y, en.pos.z, 0.8, 1.35);
    }
    if (pushedByChar && context.physics && context.physics.resolveCircle) {
      context.physics.resolveCircle(C.pos, PLAYER_DIMENSIONS.radius, o);
    }
    const I = context.physics.bounds;
    if (
      (I &&
        ((C.pos.x = clamp(C.pos.x, I.min.x + 0.4, I.max.x - 0.4)),
        (C.pos.z = clamp(C.pos.z, I.min.z + 0.4, I.max.z - 0.4))),
      (C.onGround = !!R.onGround),
      R.surface && (q = R.surface),
      C.onGround)
    ) {
      if (!l && c > 0.12) {
        const ce = Math.max(0, -le, u);
        ((g.v -= Math.min(ce * PLAYER_MOVEMENT.landDip, 3.2)),
          ce > 7.5 && C.addShake(Math.min(0.5, (ce - 7.5) * 0.06)),
          context.events.emit("player:land", {
            speed: ce,
            surface: j(),
            pos: C.pos,
          }),
          ce > 13 && C.damage((ce - 13) * 7, null),
          (h = 0.35));
      }
      ((c = 0),
        (u = 0),
        (C.pos.x <= 15.6 || C.pos.x >= 30.8) && C.pos.y > -0.25 && D.copy(C.pos));
    } else ((c += F), (u = Math.max(u, -C.vel.y)));
    // 落水救援：运河河底即为 seaY(-1.6)，原先阈值 seaY-2.2(-3.8) 永远无法触发导致玩家困死水底穿模。
    ((l = C.onGround),
      C.pos.y < WORLD_BOUNDS.seaY + 0.35 &&
        (C.pos.copy(D),
        C.vel.set(0, 0, 0),
        (C.onGround = !0),
        (l = !0),
        (_ = 0.6),
        C.damage(12, null),
        context.events.emit("player:rescued", {})),
      (C.speed = Math.hypot(C.vel.x, C.vel.z)));
    const se = C.crouching
      ? PLAYER_MOVEMENT.stride.crouch
      : C.sprinting
        ? PLAYER_MOVEMENT.stride.sprint
        : PLAYER_MOVEMENT.stride.walk;
    if (C.onGround && C.speed > 0.5) {
      const ce = h;
      ((h += (C.speed * F) / se),
        Math.floor(h) > Math.floor(ce) &&
          context.events.emit("player:step", {
            surface: j(),
            sprint: C.sprinting,
            pos: C.pos,
          }));
    } else C.onGround && (h = damp(h, Math.round(h), 8, F));
    const ae = C.onGround
      ? saturate(C.speed / PLAYER_MOVEMENT.walk) *
        (C.sprinting ? PLAYER_MOVEMENT.bobSprint : 1) *
        lerp(1, PLAYER_MOVEMENT.bobAds, C.ads) *
        (C.crouching ? 0.7 : 1)
      : 0;
    ((f = damp(f, ae, 9, F)),
      (d = -Math.cos(h * Math.PI * 2) * PLAYER_MOVEMENT.bobY * f),
      (p = Math.sin(h * Math.PI) * PLAYER_MOVEMENT.bobX * f));
    const k = C.vel.x * Y - C.vel.z * V;
    ((v = damp(
      v,
      (-k / PLAYER_MOVEMENT.sprint) *
        PLAYER_MOVEMENT.rollStrafe *
        lerp(1, 0.4, C.ads),
      8,
      F,
    )),
      (E += F),
      E > PLAYER_MOVEMENT.regenDelay &&
        C.health < C.maxHealth &&
        (C.health = Math.min(
          C.maxHealth,
          C.health + PLAYER_MOVEMENT.regenRate * F,
        )),
      K(F),
      ie(F));
  }
  function Q(F) {
    ((C.vel.x = damp(C.vel.x, 0, 5, F)),
      (C.vel.z = damp(C.vel.z, 0, 5, F)),
      (C.vel.y -= PLAYER_MOVEMENT.gravity * F));
    try {
      const X = context.physics.moveCapsule(
        C.pos,
        C.vel,
        F,
        PLAYER_DIMENSIONS.radius,
        0.6,
        l,
      );
      l = !!(X && X.onGround);
    } catch {}
    (C.pos.y < WORLD_BOUNDS.seaY - 1 &&
      ((C.pos.y = WORLD_BOUNDS.seaY - 1), (C.vel.y = 0)),
      (C.speed = 0),
      (C.sprinting = !1),
      (f = damp(f, 0, 10, F)),
      (p *= 0.9),
      (d *= 0.9));
  }
  function K(F) {
    let X = C.crouching ? PLAYER_DIMENSIONS.crouchEye : PLAYER_DIMENSIONS.eye,
      ne = 0,
      re = 0;
    if (C.alive) F > 0 ? (s = damp(s, X, PLAYER_MOVEMENT.eyeRate, F)) : (s = X);
    else {
      const Z = smoothstep(0, 0.85, z),
        J = Z * Z;
      ((X = lerp(PLAYER_DIMENSIONS.eye, 0.22, J)),
        (s = damp(s, X, 18, F)),
        (ne = 1.15 * J),
        (re = -0.25 * Z + 0.12 * Math.sin(Z * Math.PI)));
    }
    if (F > 0) {
      const Z = -g.x * 150 - g.v * 17;
      ((g.v += Z * F),
        (g.x += g.v * F),
        (g.x = clamp(g.x, -PLAYER_MOVEMENT.landDipMax, 0.05)),
        (A -= F),
        A <= 0 &&
          ((x = damp(x, 0, PLAYER_MOVEMENT.recoilRecover, F)),
          (y = damp(y, 0, PLAYER_MOVEMENT.recoilRecover, F))),
        (b = damp(b, x, PLAYER_MOVEMENT.recoilApply, F)),
        (m = damp(m, y, PLAYER_MOVEMENT.recoilApply, F)),
        (_ = Math.max(0, _ - PLAYER_MOVEMENT.shakeDecay * F)),
        (flinchRoll = damp(flinchRoll, 0, 12, F)),
        (hitPop = damp(hitPop, 0, 16, F)),
        (M += F));
    }
    const $ = Math.sin(C.yaw),
      ue = Math.cos(C.yaw);
    C.eye.set(C.pos.x + p * ue, C.pos.y + s + d + g.x, C.pos.z - p * $);
    const me = clamp(C.pitch + b, -1.55, 1.55),
      ee = C.yaw + m;
    (T.set(me, ee, 0, "YXZ"), C.forward.set(0, 0, -1).applyEuler(T));
    const B = _ * _,
      P = M,
      V =
        B *
        PLAYER_MOVEMENT.shakePitch *
        (Math.sin(P * 43.1) + 0.6 * Math.sin(P * 71.7 + 1.3)),
      Y =
        B *
        PLAYER_MOVEMENT.shakeYaw *
        (Math.sin(P * 37.3 + 2.1) + 0.6 * Math.sin(P * 83.9)),
      L =
        B *
        PLAYER_MOVEMENT.shakeRoll *
        (Math.sin(P * 29.7 + 0.7) + 0.5 * Math.sin(P * 61.3 + 4));
    if (
      (e.position.copy(C.eye),
      e.rotation.set(
        me + V + re + g.x * 0.12,
        ee + Y,
        v + L + ne + flinchRoll + p * 0.35,
        "YXZ",
      ),
      !context.params || !context.params.fov)
    ) {
      const Z =
        lerp(
          C.baseFov + (C.sprinting ? PLAYER_MOVEMENT.fovSprint : 0),
          PLAYER_MOVEMENT.fovAds,
          C.ads,
        ) + hitPop;
      ((H = F > 0 ? damp(H, Z, C.ads > 0.02 && C.ads < 0.98 ? 30 : 7, F) : Z),
        Math.abs(e.fov - H) > 0.01 &&
          ((e.fov = H), e.updateProjectionMatrix()));
    }
    // third-person boom: 5 点视锥触须射线防穿墙，杜绝拐角/檐下/廊柱切进几何体内。
    viewBlend = F > 0 ? damp(viewBlend, C.view ? 1 : 0, VIEW.blend, F) : C.view;
    if (viewBlend > 0.002) {
      let Z = VIEW.dist;
      viewBack.copy(C.forward).multiplyScalar(-1);
      const rx = ue,
        rz = -$;
      try {
        for (const [ox, oy] of [
          [0, 0],
          [0.2, 0],
          [-0.2, 0],
          [0, 0.18],
          [0, -0.14],
        ]) {
          viewPivot.set(C.eye.x + rx * ox, C.eye.y + oy, C.eye.z + rz * ox);
          const J = context.physics.raycast(viewPivot, viewBack, Z + 0.45);
          J && J.dist - 0.32 < Z && (Z = Math.max(0.32, J.dist - 0.32));
        }
      } catch {}
      (Z *= viewBlend,
        (viewBoom = Z),
        e.position.copy(C.eye).addScaledVector(viewBack, Z),
        (e.position.y += VIEW.lift * viewBlend),
        e.position.y < C.pos.y + 0.42 && (e.position.y = C.pos.y + 0.42));
    }
    syncViewBody(F);
  }
  function ie(F) {
    ((w = Math.max(0, w - F * 2.85)), (C.hurtPulse = w));
    const X = C.alive ? smoothstep(0.55, 0.12, C.health / C.maxHealth) : 1;
    S = damp(S, X, 4, F);
    const ne = t();
    ((ne.damage = w), (ne.lowHealth = S), (ne.ads = C.ads));
  }
  return C;
}

export { createPlayer, PLAYER_MOVEMENT, JUMP_SPEED };
