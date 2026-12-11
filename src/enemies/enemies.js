import {
  AdditiveBlending,
  BackSide,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  ShaderMaterial,
  SkinnedMesh,
  Vector3,
  defineModuleExports,
} from "../vendor/three-r180.js";
import { createRandom } from "../core/random.js";
import { mergeGeometries } from "../core/geometry.js";
import { createDroneModel, createLuluModel } from "./models.js";
import { buildMilkFrog } from "../characters/milk-frog.js";
import { createHealthBar, createNameTag } from "../ui/health-bar.js";
import { WALKER_TUNING, createWalker } from "./walker.js";
import { DRONE_TUNING, createDrone } from "./drone.js";

const enemiesShowcaseModule = {};

defineModuleExports(enemiesShowcaseModule, {
  TUNE: () => ENEMY_TUNING,
  create: () => createEnemies,
  showcase: () => showcaseEnemies,
});

const ENEMY_TUNING = {
  gull: WALKER_TUNING,
  hound: DRONE_TUNING,
  sightRange: 45,
  sightCone: 200,
  loseSight: 4,
  searchTime: 8,
  hearRadius: 45,
  maxTokens: 2,
  maxTokensCrowd: 3,
  tokenGap: 1.25,
  exposureUp: 0.1,
  exposureDown: 0.45,
  poolGulls: 10,
  poolHounds: 8,
  maxWrecks: 5,
  maxBolts: 32,
};

const BC = Math.cos(((ENEMY_TUNING.sightCone / 2) * Math.PI) / 180);

const oM = new Vector3();

const pz = new Vector3();

const Qv = new Vector3();

const rM = new Quaternion();

const aM = new Matrix4();

const lM = new Vector3(1, 1, 1);

const OC = new Vector3(0, 0, 1);

const mz = new Vector3(0, -1, 0);

const cM = new Vector3();

const uM = new Vector3();

async function createEnemies(context) {
  const e = createRandom(+((context.params && context.params.eseed) || 9001)),
    t = [],
    n = [],
    s = new Group();
  ((s.name = "enemies"), context.scene.add(s));
  const o = context.mats.emissive(16777215, 1),
    r = o && o.isMeshBasicMaterial ? o.clone() : new MeshBasicMaterial();
  (r.color.setRGB(1, 1, 1), (r.vertexColors = !0), (r.needsUpdate = !0));
  const a = context.mats.emissive(16752704, 11),
    l =
      a && a.isMeshBasicMaterial
        ? a
        : new MeshBasicMaterial({
            color: 16752704,
          }),
    c = o && o.toneMapped !== void 0 ? o.toneMapped : !0,
    u = {
      shell: context.mats.get("armor_white", {
        triplanar: !0,
        vertexColors: !0,
      }),
      metal: context.mats.get("gunmetal", {
        triplanar: !0,
        vertexColors: !0,
      }),
      glow: r,
      lensBase: l,
      disc: new MeshBasicMaterial({
        color: 789775,
        transparent: !0,
        opacity: 0.42,
        depthWrite: !1,
        side: DoubleSide,
        toneMapped: c,
      }),
      cone: new ShaderMaterial({
        uniforms: {
          uColor: {
            value: new Color(1, 0.9, 0.74),
          },
          uGain: {
            value: 0.085,
          },
        },
        vertexShader: `
        #include <common>
        #include <skinning_pars_vertex>
        varying float vT; varying vec3 vN; varying vec3 vV;
        void main() {
          #include <beginnormal_vertex>
          #include <skinbase_vertex>
          #include <skinnormal_vertex>
          #include <begin_vertex>
          #include <skinning_vertex>
          vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
          vN = normalMatrix * objectNormal; vV = -mv.xyz; vT = 1.0 - uv.y;
          gl_Position = projectionMatrix * mv;
        }`,
        fragmentShader: `
        uniform vec3 uColor; uniform float uGain;
        varying float vT; varying vec3 vN; varying vec3 vV;
        void main() {
          float f = abs(dot(normalize(vN), normalize(vV)));
          f = f * f * (3.0 - 2.0 * f);
          float t = clamp(vT, 0.0, 1.0);
          float k = pow(1.0 - t, 1.7) * (0.35 + 0.65 * smoothstep(0.0, 0.06, t));
          gl_FragColor = vec4(uColor * (uGain * f * k), 1.0);
        }`,
        transparent: !0,
        blending: AdditiveBlending,
        depthWrite: !1,
        side: DoubleSide,
        fog: !1,
      }),
    },
    // 噜噜 (Lulu): pumpkin-hatted biped, same flat toy-plastic palette as the
    // milk frog player so the roster reads as one art direction.
    // Every Lulu surface colour is baked into the mesh, so the coat material is
    // a plain white vertex-colour receiver and only the eyes keep their own
    // glossy response.
    luluMats = {
      coat: new MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.55,
        metalness: 0,
        vertexColors: !0,
      }),
      eye: new MeshStandardMaterial({
        color: 0x171310,
        roughness: 0.16,
        metalness: 0,
        vertexColors: !0,
      }),
      eyeHi: new MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.06,
        metalness: 0,
        vertexColors: !0,
      }),
    },
    h = {
      G: context,
      rng: e,
      list: t,
      t: 0,
      playerSpeed: 0,
      tokens: 0,
      tokenT: -9,
      lastType: "",
      wantT: {
        gull: -9,
        hound: -9,
      },
      mergeSimple: (T) => mergeGeometries(T, !1),
      requestToken(T) {
        if (T.hasToken) return !0;
        let D = 0;
        for (const Q of t) Q.alive && D++;
        const C = D > 5 ? ENEMY_TUNING.maxTokensCrowd : ENEMY_TUNING.maxTokens,
          G = h.t - h.tokenT,
          j = T.type === "gull" ? "hound" : "gull",
          N =
            h.lastType === T.type &&
            h.t - h.wantT[j] < 0.5 &&
            G < ENEMY_TUNING.tokenGap * 2.2;
        return h.tokens >= C || G < ENEMY_TUNING.tokenGap || N
          ? ((h.wantT[T.type] = h.t), !1)
          : (h.tokens++,
            (h.tokenT = h.t),
            (h.lastType = T.type),
            (T.hasToken = !0),
            !0);
      },
      releaseToken(T) {
        T.hasToken &&
          ((T.hasToken = !1), (h.tokens = Math.max(0, h.tokens - 1)));
      },
      think(T, D, C) {
        const G = context.player;
        if (T.passive || !G) {
          T.los = !1;
          return;
        }
        if (((T.senseT -= D), T.senseT <= 0)) {
          T.senseT = 0.11 + e() * 0.08;
          let j = !1;
          if (G.alive !== !1) {
            const N = G.eye || G.pos,
              Q = N.x - T.sensor.x,
              K = N.y - T.sensor.y,
              ie = N.z - T.sensor.z,
              F = Math.hypot(Q, K, ie);
            if (F < ENEMY_TUNING.sightRange) {
              const X = Math.hypot(Q, ie) || 1e-4,
                ne = (Q * T.fwd.x + ie * T.fwd.z) / X;
              (T.mode === "engage" || ne > BC || F < 3.5) &&
                (j = context.physics.lineOfSight(T.sensor, N));
            }
          }
          T.los = j;
        }
        (T.los
          ? ((T.seeT += D),
            (T.noSeeT = 0),
            T.lastKnown.copy(G.pos),
            (T.exposure = Math.min(
              1,
              T.exposure + D * ENEMY_TUNING.exposureUp,
            )))
          : ((T.noSeeT += D),
            (T.seeT = Math.max(0, T.seeT - D * 0.6)),
            (T.exposure = Math.max(
              0,
              T.exposure - D * ENEMY_TUNING.exposureDown,
            ))),
          T.mode === "engage"
            ? (T.noSeeT > ENEMY_TUNING.loseSight || G.alive === !1) &&
              ((T.mode = "search"),
              (T.modeT = ENEMY_TUNING.searchTime + e() * 3),
              h.releaseToken(T))
            : T.los && T.seeT > (T.mode === "patrol" ? C : C * 0.45)
              ? ((T.mode = "engage"),
                (T.noSeeT = 0),
                context.events.emit("enemy:alert", {
                  enemy: T,
                }),
                h.rally(T.pos, 18, G.pos, T))
              : T.mode !== "patrol" &&
                ((T.modeT -= D),
                T.modeT <= 0 &&
                  ((T.mode = "patrol"),
                  (T.home.x = T.pos.x),
                  (T.home.z = T.pos.z))));
      },
      rally(T, D, C, G) {
        for (const j of t)
          j === G ||
            !j.alive ||
            j.passive ||
            j.mode === "engage" ||
            j.pos.distanceToSquared(T) > D * D ||
            (j.lastKnown.copy(C),
            (j.mode = "investigate"),
            (j.modeT = 9 + e() * 4));
      },
      provoke(T) {
        const D = context.player;
        !D ||
          T.passive ||
          !T.alive ||
          (T.mode !== "engage" &&
            (T.lastKnown.copy(D.pos),
            (T.mode = "investigate"),
            (T.modeT = 10),
            (T.seeT = 1),
            (T.senseT = 0)),
          h.rally(T.pos, 20, D.pos, T));
      },
      fireBolt(T, D, C) {
        let G = null;
        for (let j = 0; j < g.length; j++)
          if (!g[j].on) {
            G = g[j];
            break;
          }
        G &&
          ((G.on = !0),
          (G.life = 1.3),
          G.pos.copy(T),
          G.dir.copy(D),
          G.from.copy(T),
          (G.len = 0));
      },
      addWreck(T) {
        for (n.push(T); n.length > ENEMY_TUNING.maxWrecks;) {
          const D = n.shift();
          D.active && (D.sink = 0.001);
        }
      },
      retire(T) {
        T._deactivate();
        let D = t.indexOf(T);
        (D >= 0 && t.splice(D, 1),
          (D = n.indexOf(T)),
          D >= 0 && n.splice(D, 1));
      },
    },
    f = createDroneModel(),
    p = createLuluModel(),
    d = [],
    v = [],
    // Hostiles are dark gunmetal on a dark quay, so they vanish at range. A
    // back-face shell pushed out a few percent gives every unit a cool rim that
    // reads instantly against containers, sky and water without changing the art.
    rimMat = new MeshBasicMaterial({
      color: 11591423,
      side: BackSide,
      transparent: !0,
      opacity: 0.72,
      depthWrite: !1,
      toneMapped: !1,
    }),
    addRim = (T) => {
      if (!T || !T.mesh || T.rim) return;
      const D = new SkinnedMesh(T.mesh.geometry, rimMat);
      (D.bind(T.skeleton, T.mesh.bindMatrix),
        D.scale.setScalar(1.07),
        (D.castShadow = !1),
        (D.receiveShadow = !1),
        // 实测：31 个描边壳整批隐藏前后，单帧 6.13 ms → 6.18 ms，省下 ~0。
        // 说明描边壳不是瓶颈（顶点量小、填充面积小），所以保持原样，
        // 不做视锥裁剪（避免贴近敌人时壳被裁掉出现闪烁）。
        (D.frustumCulled = !1),
        (D.renderOrder = 4),
        T.group.add(D),
        (T.rim = D));
    };
  for (let T = 0; T < ENEMY_TUNING.poolGulls; T++) {
    const D = createWalker(h, f, u, T);
    (d.push(D), s.add(D.rig.group), addRim(D.rig));
  }
  for (let T = 0; T < ENEMY_TUNING.poolHounds; T++) {
    const D = createDrone(h, p, luluMats, T);
    (v.push(D), s.add(D.rig.group));
  }
  const g = [];
  for (let T = 0; T < ENEMY_TUNING.maxBolts; T++)
    g.push({
      on: !1,
      life: 0,
      len: 0,
      pos: new Vector3(),
      dir: new Vector3(),
      from: new Vector3(),
    });
  const x = new CylinderGeometry(0.016, 0.03, 1, 6, 1);
  (x.rotateX(Math.PI / 2), x.translate(0, 0, -0.5));
  const y = context.mats.emissive(16738858, 14),
    b =
      y && y.isMeshBasicMaterial
        ? y
        : new MeshBasicMaterial({
            color: new Color(16738858).multiplyScalar(14),
          }),
    m = new InstancedMesh(x, b, ENEMY_TUNING.maxBolts);
  ((m.frustumCulled = !1),
    (m.castShadow = !1),
    (m.receiveShadow = !1),
    (m.count = 0),
    m.instanceMatrix.setUsage(DynamicDrawUsage),
    s.add(m));
  const A = {
    point: new Vector3(),
    normal: new Vector3(),
    dist: 0,
    surface: "concrete",
    enemy: null,
    part: null,
    dir: new Vector3(),
    from: "enemy",
  };
  function _(T) {
    let D = context.player,
      C = 0;
    for (let G = 0; G < g.length; G++) {
      const j = g[G];
      if (!j.on) continue;
      const N = ENEMY_TUNING.gull.boltSpeed * T;
      j.life -= T;
      let Q = context.physics.raycast(j.pos, j.dir, N),
        K = Q ? Q.dist : N,
        ie = !1;
      if (
        (D &&
          D.alive !== !1 &&
          (oM.copy(j.pos).addScaledVector(j.dir, K),
          cM.set(D.pos.x, D.pos.y + 0.35, D.pos.z),
          uM.set(D.pos.x, D.pos.y + (D.crouching ? 1 : 1.5), D.pos.z),
          HC(j.pos, oM, cM, uM) < 0.36 * 0.36 && (ie = !0)),
        ie)
      ) {
        (D.damage(ENEMY_TUNING.gull.boltDamage, j.from), (j.on = !1));
        continue;
      }
      if (Q) {
        (A.point.copy(Q.point),
          A.normal.copy(Q.normal),
          (A.dist = Q.dist),
          (A.surface = Q.surface),
          A.dir.copy(j.dir),
          context.events.emit("impact", A),
          (j.on = !1));
        continue;
      }
      if (j.life <= 0) {
        j.on = !1;
        continue;
      }
      (j.pos.addScaledVector(j.dir, N),
        (j.len = Math.min(1.5, j.len + N)),
        rM.setFromUnitVectors(OC, j.dir),
        lM.set(1, 1, Math.max(0.2, j.len)),
        aM.compose(j.pos, rM, lM),
        m.setMatrixAt(C++, aM));
    }
    (C || m.count) && ((m.count = C), (m.instanceMatrix.needsUpdate = !0));
  }
  let M = null,
    E = !1,
    w = 0,
    S = new Vector3(),
    z = 0;
  function H(T) {
    if (!E) {
      E = !0;
      try {
        M =
          context.render &&
          context.render.lightPool &&
          context.render.lightPool.acquire
            ? context.render.lightPool.acquire()
            : null;
      } catch {
        M = null;
      }
      M &&
        M.light &&
        (M.light.color.setRGB(1, 0.9, 0.75), (M.light.distance = 9));
    }
    if (!M || !M.light) return;
    let D = null,
      C = 3600,
      G = context.camera ? context.camera.position : null;
    for (const N of t) {
      if (N.type !== "gull" || !N.alive) continue;
      const Q = G ? N.pos.distanceToSquared(G) : 0;
      Q < C && ((C = Q), (D = N));
    }
    let j = 0;
    if (D) {
      if (((w -= T), w <= 0)) {
        w = 0.1;
        const N = D.yaw + D.gy,
          Q = Math.cos(D.gp);
        Qv.set(Math.sin(N) * Q, -Math.sin(D.gp), Math.cos(N) * Q).normalize();
        const K = context.physics.raycast(D.sensor, Qv, 14);
        (S.copy(D.sensor).addScaledVector(Qv, (K ? K.dist : 8) - 0.6),
          (z = K ? 1 : 0.3));
      }
      ((j = 26 * z), M.light.position.lerp(S, 1 - Math.exp(-12 * T)));
    }
    M.light.intensity += (j - M.light.intensity) * (1 - Math.exp(-8 * T));
  }
  // ---- 敌军阵亡后延迟增援（复活）----
  // 死亡单位会先播放倒地/坠毁动画，几秒后 retire 回对象池；这里在它阵亡时
  // 记下一次「增援」，等动画走完再在远离玩家的环带上重新 spawn。
  // 这样清完一波后战场会重新热闹起来，而不是越打越空。
  const RESPAWN = {
    enabled: !0,
    minDelay: 6.5,
    maxDelay: 10,
    minPlayerDist: 16,
    maxAlive: 12,
    ringMin: 10,
    ringMax: 22,
  };
  const respawnQueue = [];
  function farFromPlayer(p) {
    const pl = context.player;
    if (!pl || !pl.pos) return !0;
    const dx = p.x - pl.pos.x,
      dz = p.z - pl.pos.z;
    return dx * dx + dz * dz > RESPAWN.minPlayerDist * RESPAWN.minPlayerDist;
  }
  function respawnPoint(type, origin) {
    const hover = type === "gull" ? 4.2 : 0;
    for (let i = 0; i < 12; i++) {
      const a = e() * Math.PI * 2,
        r = RESPAWN.ringMin + e() * (RESPAWN.ringMax - RESPAWN.ringMin),
        p = new Vector3(
          origin.x + Math.cos(a) * r,
          hover + (type === "gull" ? e() * 1.6 : 0),
          origin.z + Math.sin(a) * r,
        );
      if (farFromPlayer(p)) return p;
    }
    // 兜底：沿「出生点远离玩家」的方向推到环带外沿。
    const pl = (context.player && context.player.pos) || origin,
      d = new Vector3(origin.x - pl.x, 0, origin.z - pl.z);
    (d.lengthSq() < 1e-4 && d.set(1, 0, 0),
      d.normalize().multiplyScalar(RESPAWN.ringMax));
    return new Vector3(origin.x + d.x, hover, origin.z + d.z);
  }
  function queueRespawn(m) {
    if (!RESPAWN.enabled) return;
    const en = m && m.enemy,
      type = (m && m.type) || (en && en.type);
    if (type !== "gull" && type !== "hound") return;
    if (en && en.passive) return; // 展示/静默单位不参与复活
    const p = (m && m.pos) || (en && en.pos) || null;
    if (!p) return;
    respawnQueue.push({
      t: RESPAWN.minDelay + e() * (RESPAWN.maxDelay - RESPAWN.minDelay),
      type,
      origin: p.clone(),
    });
  }
  function tickRespawn(T) {
    if (!respawnQueue.length) return;
    for (let i = respawnQueue.length - 1; i >= 0; i--) {
      const r = respawnQueue[i];
      r.t -= T;
      if (r.t > 0) continue;
      respawnQueue.splice(i, 1);
      if (t.length >= RESPAWN.maxAlive) continue;
      const p = respawnPoint(r.type, r.origin),
        ok = U.spawn(r.type, p, {
          state: "alert",
          target: (context.player && context.player.pos) || p,
        });
      // 对象池暂时没空位：稍后重试，别把这次增援丢掉。
      !ok &&
        respawnQueue.length < 24 &&
        respawnQueue.push({ t: 1.5 + e() * 2, type: r.type, origin: r.origin });
    }
  }
  // ---- 头顶血条：按需创建，跟随敌人位置
  const bars = new Map();
  function barOf(N) {
    let b = bars.get(N);
    if (!b) {
      const hound = N.type === "hound";
      b = {
        bar: createHealthBar({ width: hound ? 0.9 : 0.62 }),
        tag: createNameTag({
          text: "敌军",
          color: "#ff6b52",
          width: hound ? 1 : 0.84,
        }),
        h: hound ? 2.05 : 1.15,
      };
      (context.scene.add(b.bar.sprite),
        context.scene.add(b.tag.sprite),
        bars.set(N, b));
    }
    return b;
  }

  let O = 1,
    q = 0,
    U = {
      list: t,
      TUNE: ENEMY_TUNING,
      spawn(T, D, C = {}) {
        const G = T === "gull" ? d : T === "hound" ? v : null;
        if (!G) return null;
        let j = null;
        for (const N of G)
          if (!N.active) {
            j = N;
            break;
          }
        if (!j && T === "hound" && n.length) {
          const N = n[0];
          (h.retire(N), (j = N));
        }
        return j
          ? ((j.id = O++),
            t.push(j),
            j._activate(D, C),
            context.events.emit("enemy:spawn", {
              enemy: j,
            }),
            j)
          : null;
      },
      raycast(T, D, C = 300) {
        let G = null;
        for (let j = 0; j < t.length; j++) {
          const N = t[j];
          if (!N.alive) continue;
          const Q = N.pos.x - T.x,
            K = N.pos.y + (N.type === "hound" ? 0.6 : 0) - T.y,
            ie = N.pos.z - T.z,
            F = Q * D.x + K * D.y + ie * D.z;
          F < -1.5 ||
            F > C + 1.5 ||
            Q * Q + K * K + ie * ie - F * F > 1.7 ||
            (G ||
              (G = {
                dist: 1 / 0,
                point: new Vector3(),
                normal: new Vector3(),
                enemy: null,
                part: "body",
              }),
            N._raycast(T, D, C, G));
        }
        return G && G.enemy ? G : null;
      },
      aliveCount() {
        let T = 0;
        for (const D of t) D.alive && T++;
        return T;
      },
      clear() {
        for (const T of d) T.active && T._deactivate();
        for (const T of v) T.active && T._deactivate();
        ((t.length = 0), (n.length = 0), (h.tokens = 0), (respawnQueue.length = 0));
        for (const T of g) T.on = !1;
        ((m.count = 0), M && M.light && (M.light.intensity = 0));
      },
      alert(T, D = 40) {
        for (const C of t)
          !C.alive ||
            C.passive ||
            C.mode === "engage" ||
            C.pos.distanceToSquared(T) > D * D ||
            (C.lastKnown.copy(T),
            (C.lastKnown.y = Math.max(0, T.y - 1.6)),
            C.mode === "patrol" &&
              context.events.emit("enemy:alert", {
                enemy: C,
                noise: !0,
              }),
            (C.mode = "investigate"),
            (C.modeT = 9 + e() * 4));
      },
      update(T) {
        if (T <= 0) return;
        (T > 0.05 && (T = 0.05), (h.t += T), (q -= T));
        const D = context.player;
        if (D) {
          const C = D.vel ? Math.hypot(D.vel.x, D.vel.z) : D.speed || 0;
          h.playerSpeed += (C - h.playerSpeed) * (1 - Math.exp(-6 * T));
        }
        // 视距裁剪：19 具 rig 每具都带一个同样面数的描边壳（13376×2 面），
        // 全都在渲染队列里 → 敌人部分就吃掉 62 万三角形（全场 41%）。
        // 这里只做两件"只会少画、不会多画"的事，绝不改可见性开关的语义：
        //   ① 距离 >55 m 的 rig 整只不画，并记住是"我关的"；
        //   ② 描边壳（近距离才有意义）>15 m 关掉。
        // 之前踩过坑：直接把 group.visible 设成 true 会把池子里未激活的 rig 复活到出生点。
        const __cp = (context.render && context.render.camera && context.render.camera.position) || null;
        for (let C = t.length - 1; C >= 0; C--) {
          const N = t[C];
          if (__cp && N.rig && N.rig.group) {
            const dx = N.rig.group.position.x - __cp.x,
              dy = N.rig.group.position.y - __cp.y,
              dz = N.rig.group.z - __cp.z;
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 > 3025) {
              if (N.rig.group.visible) {
                N.rig.group.visible = false;
                N.__lodHidden = true;
              }
            } else if (N.__lodHidden) {
              N.__lodHidden = false;
              N.rig.group.visible = true;
            }
            if (N.rig.rim) N.rig.rim.visible = d2 < 225;
          }
          N._update(T);
        }
        (_(T), H(T), tickRespawn(T));
        // 血条跟人走；死亡或已回收的把条收起来
        for (let C = 0; C < t.length; C++) {
          const N = t[C],
            b = barOf(N),
            max = (ENEMY_TUNING[N.type] && ENEMY_TUNING[N.type].hp) || 1;
          (b.bar.sprite.position.set(N.pos.x, N.pos.y + b.h, N.pos.z),
            b.bar.set(N.hp / max, N.alive && N.hp > 0),
            b.tag.sprite.position.set(N.pos.x, N.pos.y + b.h + 0.18, N.pos.z),
            (b.tag.sprite.visible = !!(N.alive && N.hp > 0)));
        }
        bars.forEach((b, N) => {
          N.alive && t.indexOf(N) >= 0 ||
            (b.bar.set(0, !1), (b.tag.sprite.visible = !1));
        });
      },
      setRespawn(V) {
        // 联机模式下关掉单人增援，避免 PvP 里凭空刷敌人。
        RESPAWN.enabled = !!V;
        !V && (respawnQueue.length = 0);
      },
      debug: {
        ctx: h,
        gulls: d,
        hounds: v,
        wrecks: n,
        bolts: g,
        mats: u,
        respawn: RESPAWN,
        respawnQueue,
        tris: {
          gull: f.tris + f.extra.tris,
          hound: p.tris,
        },
      },
    };
  return (
    context.events.on("enemy:killed", queueRespawn),
    context.events.on("weapon:fire", (T) => {
      if (q > 0) return;
      q = 0.3;
      const D =
        (T && (T.origin || T.muzzle)) || (context.player && context.player.pos);
      D && U.alert(D, ENEMY_TUNING.hearRadius);
    }),
    context.events.on("explosion", (T) => {
      T && T.pos && U.alert(T.pos, 30);
    }),
    context.events.on("game:state", (T) => {
      T && T.state === "title" && U.clear();
    }),
    U
  );
}

const o0 = new Vector3();

const r0 = new Vector3();

const a0 = new Vector3();

function HC(i, e, t, n) {
  (o0.copy(e).sub(i), r0.copy(n).sub(t), a0.copy(i).sub(t));
  let s = o0.dot(o0),
    o = r0.dot(r0),
    r = r0.dot(a0),
    a,
    l;
  if (s <= 1e-9 && o <= 1e-9) return a0.dot(a0);
  if (s <= 1e-9) ((a = 0), (l = Math.min(1, Math.max(0, r / o))));
  else {
    const f = o0.dot(a0);
    if (o <= 1e-9) ((l = 0), (a = Math.min(1, Math.max(0, -f / s))));
    else {
      const p = o0.dot(r0),
        d = s * o - p * p;
      ((a = d > 1e-9 ? Math.min(1, Math.max(0, (p * r - f * o) / d)) : 0),
        (l = (p * a + r) / o),
        l < 0
          ? ((l = 0), (a = Math.min(1, Math.max(0, -f / s))))
          : l > 1 && ((l = 1), (a = Math.min(1, Math.max(0, (p - f) / s)))));
    }
  }
  const c = a0.x + o0.x * a - r0.x * l,
    u = a0.y + o0.y * a - r0.y * l,
    h = a0.z + o0.z * a - r0.z * l;
  return c * c + u * u + h * h;
}

async function showcaseEnemies(context) {
  const e = await createEnemies(context);
  context.enemies = e;
  let t = (l, c, u) => new Vector3(l, c, u),
    n = context.params.eshow || "both",
    s = [3, 1.45, 3.9],
    o = [0.5, 0.95, 0],
    r = 2.6,
    pin = null;
  if (n === "gull")
    (e.spawn("gull", t(0, 1.6, 0), {
      passive: !0,
      hover: 1.6,
      patrolRadius: 0.02,
      yaw: 0.7,
    }),
      (s = [1.25, 1.95, 1.45]),
      (o = [0, 1.52, 0]),
      (r = 1.2));
  else if (n === "hound")
    ((pin = e.spawn("hound", t(0, 0, 0), {
      passive: !0,
      yaw: 0.74,
      patrolRadius: 0.05,
    })),
      (s = [1.42, 1.06, 1.6]),
      (o = [0, 0.82, 0]),
      (r = 0.3));
  else if (n === "frog") {
    const f = buildMilkFrog();
    (f.group.rotation.y = 3.86), context.scene.add(f.group);
    (s = [1.15, 1.0, 1.3]), (o = [0, 0.88, 0]), (r = 0.2);
  } else if (n === "fight")
    (e.spawn("hound", t(-7, 0, -9), {
      state: "alert",
    }),
      e.spawn("hound", t(8, 0, -7), {
        state: "alert",
      }),
      e.spawn("hound", t(0, 0, -14), {
        state: "alert",
      }),
      e.spawn("gull", t(-5, 6, -13), {
        state: "alert",
      }),
      e.spawn("gull", t(9, 6, -11), {
        state: "alert",
      }),
      (s = [5, 2.6, 10]),
      (o = [0, 2.2, -5]),
      (r = 7));
  else if (n === "dead") {
    const l = e.spawn("hound", t(0, 0, 0), {
        passive: !0,
        yaw: 0.8,
      }),
      c = e.spawn("gull", t(-1.6, 3.4, -0.5), {
        passive: !0,
        hover: 3.4,
        patrolRadius: 0.02,
      });
    e.spawn("hound", t(2.2, 0, -1.6), {
      passive: !0,
      yaw: -0.6,
      patrolLine: [t(2.2, 0, -1.6), t(3.4, 0, -3)],
    });
    for (let u = 0; u < 30; u++) e.update(1 / 60);
    l.damage(999, l.pos, t(0.6, 0, -0.8), "body");
    for (let u = 0; u < 110; u++) e.update(1 / 60);
    (c.damage(999, c.pos, t(0, 0, 1), "body"),
      (s = [2.6, 1.3, 3.2]),
      (o = [0, 0.5, 0]),
      (r = 0.42));
  } else
    (e.spawn("gull", t(-0.9, 2.2, -0.2), {
      passive: !0,
      hover: 2.2,
      patrolRadius: 0.25,
      yaw: 0.5,
    }),
      e.spawn("hound", t(0.2, 0, 0.6), {
        passive: !0,
        yaw: 1.2,
        patrolLine: [t(2.6, 0, 1.2), t(-1.8, 0, 0.2)],
      }));
  context.params.epre != null && (r = +context.params.epre);
  for (let l = 0, c = Math.round(r * 60); l < c; l++) e.update(1 / 60);
  const a = !!context.params.efreeze;
  return {
    cam: s,
    target: o,
    update(l) {
      a || e.update(l);
      // studio mode: hold the pose facing the camera so the model can be judged
      if (pin) {
        pin.rig.group.rotation.y = 0.74;
        pin.rig.bones.head.rotation.set(0, 0, 0);
      }
    },
  };
}

export { createEnemies, enemiesShowcaseModule, showcaseEnemies, ENEMY_TUNING };
