// Mission progression, relay objectives, waves, extraction and game states.
// CF 风格规则：10 分钟限时；点亮灯塔不结束游戏，而是发放特殊武器；
// 时间到 / 阵亡 / 主动退出统一统计总得分并进入结算画面。
import { Vector3 } from "../vendor/three-r180.js";
import { clamp, damp, saturate, smoothstep } from "../core/math.js";
import { createMenus } from "../ui/menus.js";
import { MATCH_SECONDS, fmtClock } from "./match-rules.js";

const GAME_FLOW = {
  introSeconds: 2.5,
  retryIntroSeconds: 1.1,
  interactRange: 2.2,
  interactFacing: 0.45,
  cutSeconds: 2.4,
  patrol: {
    gull: 2,
    hound: 1,
  },
  waves: [
    {
      gull: 3,
      hound: 1,
    },
    {
      gull: 3,
      hound: 2,
    },
    {
      gull: 4,
      hound: 3,
    },
  ],
  maxAlive: 9,
  spawnStagger: 0.85,
  spawnFar: 18,
  pursuitEvery: 7,
  pursuitMinAlive: 4,
  pursuitExtra: 5,
  titleSpeed: 1.15,
  titleFov: 50,
};

const jC = [
  "北",
  "东北",
  "东",
  "东南",
  "南",
  "西南",
  "西",
  "西北",
];

const _l = {
  intro:
    "突击手，10 分钟限时作战。点亮灯塔不会结束战斗，而是解锁榴弹炮、激光炮、抗伤护甲。击杀与点亮都计分。",
  contact: "露露和敌机已出动。它们无法点亮灯塔，只有你能。把它们全部干掉。",
  cut: [
    "灯塔点亮，特殊武器已解锁。河雾里的机械被惊动，正在逼近。",
    "第二件特殊武器到手。它把剩下的全部家当都砸向你了。",
  ],
  all: "三座灯塔全部点亮，全部特殊武器已解锁。继续作战，把分数刷到最高。",
  low: "你受了重伤。躲到钢板后面喘口气，或去找弹药箱。",
  done: "时间到。突击手，来看看这局的战果。",
};

function createGameFlow(context) {
  const e = (context.render && context.render.post) || {},
    t = typeof e.saturation == "number" ? e.saturation : 1,
    n = context.player,
    s = context.level,
    o = context.hud,
    r = context.input,
    a = (P, V, ...Y) => {
      try {
        if (P && typeof P[V] == "function") return P[V](...Y);
      } catch (L) {
        console.error(`[game] ${V} threw`, L);
      }
    },
    l = createMenus(context, {
      deploy() {
        (a(context.audio, "resume"), r.requestLock(), U({}));
      },
      resume() {
        j(!0);
      },
      restart() {
        (a(context.audio, "resume"),
          r.requestLock(),
          c.retries++,
          U({
            quick: !0,
            keepRetries: !0,
          }));
      },
      retry() {
        (a(context.audio, "resume"),
          r.requestLock(),
          c.retries++,
          U({
            quick: !0,
            keepRetries: !0,
          }));
      },
      redeploy() {
        (a(context.audio, "resume"),
          r.requestLock(),
          U({
            quick: !0,
          }));
      },
      // 主动退出：统计总得分并进入结算画面（CF 风格）。
      finish() {
        ((r.setGameplay && r.setGameplay(!1)),
          r.exitLock(),
          showResult("quit"));
      },
    });
  l.applySettings();
  let c = {
      time: 0,
      retries: 0,
      relays: [],
      cut: 0,
      allCut: !1,
      queue: [],
      waveHot: 0,
      alertT: 0,
      pursuitT: 0,
      pursuitLeft: 0,
      contactSaid: !1,
      lowSaid: !1,
      extractHint: 0,
      onboardT: 0,
      intensity: 0.15,
      used: new Map(),
    },
    u = 0,
    h = GAME_FLOW.introSeconds,
    f = !1,
    p = !1,
    d = 0,
    v = 0,
    g = !1,
    x = "",
    y = 0.8,
    b = new Vector3(),
    m = new Vector3(),
    A = () => (s && s.objectives) || [],
    _ = {
      state: "title",
      flow: GAME_FLOW,
      run: c,
      menus: l,
      start(P = {}) {
        U({
          skipIntro: !!P.skipIntro,
          quick: !!P.quick,
        });
      },
      pause() {
        G();
      },
      resume() {
        j(!1);
      },
      update: B,
      debugCut() {
        const P = c.relays.find((V) => !V.cut);
        P && me(P);
      },
    };
  function M(P) {
    const V = _.state;
    P !== V &&
      ((_.state = P),
      (u = 0),
      context.events.emit("game:state", {
        state: P,
        prev: V,
      }));
  }
  const E = {
    pos: [],
    look: [],
    len: 1,
    t: 0,
  };
  const resCam = {
    active: !1,
    reason: "time",
    blend: 0,
    pathT: 0,
    startPos: new Vector3(),
    startLook: new Vector3(),
    curPos: new Vector3(),
    curLook: new Vector3(),
  };
  function w() {
    const P = (s && s.cinematicPath) || [];
    if (
      ((E.pos = P.map((Y) => new Vector3(...Y.pos))),
      (E.look = P.map((Y) => new Vector3(...Y.look))),
      E.pos.length < 2)
    ) {
      const Y = (s && s.playerStart && s.playerStart.pos) || new Vector3();
      ((E.pos = [new Vector3(Y.x, 2.2, Y.z), new Vector3(Y.x + 8, 2, Y.z)]),
        (E.look = [
          new Vector3(Y.x + 30, 2.5, Y.z - 2),
          new Vector3(Y.x + 40, 3, Y.z - 2),
        ]));
    }
    let V = 0;
    for (let Y = 1; Y < E.pos.length; Y++)
      V += E.pos[Y].distanceTo(E.pos[Y - 1]);
    E.len = Math.max(V, 4);
  }
  function S(P, V, Y) {
    const L = P.length - 1,
      Z = clamp(V, 0, 1) * L,
      J = Math.min(L - 1, Math.floor(Z)),
      oe = Z - J,
      fe = P[Math.max(0, J - 1)],
      le = P[J],
      R = P[J + 1],
      I = P[Math.min(L, J + 2)],
      se = oe * oe,
      ae = se * oe,
      k = (ce, ve, _e, Te) =>
        0.5 *
        (2 * ve +
          (-ce + _e) * oe +
          (2 * ce - 5 * ve + 4 * _e - Te) * se +
          (-ce + 3 * ve - 3 * _e + Te) * ae);
    return Y.set(
      k(fe.x, le.x, R.x, I.x),
      k(fe.y, le.y, R.y, I.y),
      k(fe.z, le.z, R.z, I.z),
    );
  }
  function z(P) {
    const V = Math.max(26, E.len / GAME_FLOW.titleSpeed);
    ((E.t += P), E.t >= V && (E.t = 0));
    const Y = E.t / V,
      L = Y * Y * (3 - 2 * Y) * 0.25 + Y * 0.75,
      Z = context.camera,
      J = context.time.t;
    (S(E.pos, L, b),
      S(E.look, L, m),
      (b.x += Math.sin(J * 0.31) * 0.05),
      (b.y += Math.sin(J * 0.43 + 1.7) * 0.035),
      (b.z += Math.sin(J * 0.27 + 0.6) * 0.05),
      (m.y += Math.sin(J * 0.19) * 0.12),
      (m.x += Math.sin(J * 0.13 + 2) * 0.2),
      Z.position.copy(b),
      Z.lookAt(m),
      (Z.rotation.z += Math.sin(J * 0.21) * 0.006),
      !context.params.fov &&
        Math.abs(Z.fov - GAME_FLOW.titleFov) > 0.01 &&
        ((Z.fov = GAME_FLOW.titleFov), Z.updateProjectionMatrix()),
      (e.fade = Math.max(
        1 - smoothstep(0, 1.8, E.t),
        smoothstep(V - 1.6, V, E.t),
      )));
  }
  function beginResultCam(reason) {
    const Z = context.camera;
    resCam.active = !0;
    resCam.reason = reason || "time";
    resCam.blend = 0;
    resCam.pathT = 0;
    if (Z) {
      resCam.startPos.copy(Z.position);
      Z.getWorldDirection(resCam.startLook).multiplyScalar(12).add(Z.position);
    }
  }
  function stepResultCam(P) {
    if (!resCam.active) return;
    const Z = context.camera;
    if (!Z) return;
    resCam.blend = Math.min(1, resCam.blend + P / 1.35);
    resCam.pathT += P;
    const J = (context.time && context.time.t) || 0,
      k = resCam.blend * resCam.blend * (3 - 2 * resCam.blend),
      // 围绕灯火水榭、石拱桥与运河灯影做缓慢往复移镜，取代旧版冻结黑屏
      sway = 0.5 - 0.5 * Math.cos(resCam.pathT * 0.14);
    b.set(
      27.4 + (16.8 - 27.4) * sway + Math.sin(J * 0.25) * 0.12,
      5.3 + (4.4 - 5.3) * sway + Math.sin(J * 0.33 + 1.2) * 0.06,
      -5.6 + (6.6 - -5.6) * sway + Math.cos(J * 0.21) * 0.12,
    );
    m.set(
      21.8 + (24.6 - 21.8) * sway,
      4.2 + (2.6 - 4.2) * sway,
      -12.4 + (-3.2 - -12.4) * sway,
    );
    resCam.curPos.lerpVectors(resCam.startPos, b, k);
    resCam.curLook.lerpVectors(resCam.startLook, m, k);
    Z.position.copy(resCam.curPos);
    Z.lookAt(resCam.curLook);
    Z.rotation.z += Math.sin(J * 0.18) * 0.004 * k;
    if (!context.params.fov && Math.abs(Z.fov - 54) > 0.02) {
      Z.fov = damp(Z.fov, 54, 4, P);
      Z.updateProjectionMatrix();
    }
  }
  const introCam = {
    fromPos: new Vector3(),
    toPos: new Vector3(),
    lookAt: new Vector3(),
    curPos: new Vector3(),
    weaponShown: !1,
    patrolQueue: [],
  };
  function beginIntroCam() {
    const start = (s && s.playerStart) || { pos: n.pos, yaw: n.yaw || 0 };
    const px = start.pos.x,
      py = start.pos.y + 1.68,
      pz = start.pos.z,
      yaw = start.yaw || 0;
    const fx = -Math.sin(yaw),
      fz = -Math.cos(yaw);
    introCam.toPos.set(px, py, pz);
    // 开场推镜：从出生点后上方 1.55m 处缓缓落入第一人称视点，取代生硬黑屏瞬切。
    introCam.fromPos.set(px - fx * 1.55, py + 0.48, pz - fz * 1.55);
    introCam.lookAt.set(px + fx * 14, py - 0.15, pz + fz * 14);
    introCam.weaponShown = !1;
    const Z = context.camera;
    if (Z) {
      Z.position.copy(introCam.fromPos);
      Z.lookAt(introCam.lookAt);
      if (!context.params.fov) {
        Z.fov = 62;
        Z.updateProjectionMatrix();
      }
    }
  }
  function stepIntroCam(dt) {
    const Z = context.camera;
    if (!Z) return;
    const prog = smoothstep(0.08, Math.max(0.5, h - 0.12), u);
    introCam.curPos.lerpVectors(introCam.fromPos, introCam.toPos, prog);
    Z.position.copy(introCam.curPos);
    Z.lookAt(introCam.lookAt);
    if (!context.params.fov) {
      const targetFov = 62 + (74 - 62) * prog;
      if (Math.abs(Z.fov - targetFov) > 0.02) {
        Z.fov = damp(Z.fov, targetFov, 8, dt);
        Z.updateProjectionMatrix();
      }
    }
    if (!introCam.weaponShown && u >= h - 0.5) {
      introCam.weaponShown = !0;
      a(context.weapon, "setVisible", !0);
    }
    while (introCam.patrolQueue.length && u >= introCam.patrolQueue[0].at) {
      const job = introCam.patrolQueue.shift();
      K(job.type, job.pos, { state: "patrol" });
    }
  }
  function H(staggerPatrol = !1) {
    (a(context.enemies, "clear"),
      a(context.fx, "clear"),
      a(context.combat, "reset"),
      a(context.weapon, "reset"),
      a(context.ammoCrates, "reset"),
      context.projectiles && context.projectiles.clear(),
      context.match && context.match.reset("solo"),
      (c.time = 0),
      (c.cut = 0),
      (c.allCut = !1),
      (c.queue.length = 0),
      (c.waveHot = 0),
      (c.alertT = 0),
      (c.onboardT = 0),
      (c.pursuitT = 0),
      (c.pursuitLeft = 0),
      (c.contactSaid = !1),
      (c.lowSaid = !1),
      (c.extractHint = 0),
      c.used.clear(),
      (c.relays = A().map((P, V) => {
        const Y = (/([a-z0-9])$/i.exec(String(P.id || "")) || [
          0,
          String.fromCharCode(65 + V),
        ])[1].toUpperCase();
        return (
          O(P, "live"),
          {
            o: P,
            id: P.id || "relay_" + V,
            short: Y,
            t: 0,
            cut: !1,
            cutting: !1,
          }
        );
      })),
      n.reset(s.playerStart),
      o.reset && o.reset(),
      (e.saturation = t),
      (e.flash = 0),
      q(),
      o.setRelays && o.setRelays(0, c.relays.length),
      ie(staggerPatrol));
  }
  function O(P, V) {
    try {
      const Y = P && P.object && P.object.userData;
      Y && typeof Y.setState == "function" && Y.setState(V);
    } catch (Y) {
      console.error("[game] relay setState threw", Y);
    }
  }
  function q() {
    if (!o.setMarkers) return;
    const P = c.relays
      .filter((V) => !V.cut)
      .map((V) => ({
        id: V.id,
        short: V.short,
        label: V.o.label || "Relay " + V.short,
        pos: V.o.pos,
        kind: "relay",
      }));
    o.setMarkers(P);
  }
  function U({ skipIntro: P = !1, quick: V = !1, keepRetries: Y = !1 } = {}) {
    if (
      (Y || (c.retries = 0),
      l.show("none"),
      l.locationCard(!1),
      a(context.audio, "setPaused", !1),
      H(!P),
      (g = !1),
      P)
    ) {
      (a(context.weapon, "setVisible", !0), (e.fade = 0), T());
      return;
    }
    (a(context.weapon, "setVisible", !1),
      (h = V ? GAME_FLOW.retryIntroSeconds : GAME_FLOW.introSeconds),
      (f = V),
      (p = V),
      (n.enabled = !1),
      r.setGameplay && r.setGameplay(!1),
      o.show(!1),
      (e.fade = 1),
      beginIntroCam(),
      a(context.audio, "setIntensity", 0.15),
      M("intro"));
  }
  function T() {
    ((n.enabled = !0),
      o.show(!0),
      r.setGameplay && r.setGameplay(!0),
      o.setObjective(D()),
      context.match && context.match.start("solo"),
      o.message("10 分钟限时 · 点亮灯塔解锁特殊武器 · 击杀与点亮均计分", 4.5),
      M("playing"),
      C(!0));
  }
  function D() {
    const st = context.match && context.match.state,
      left = st ? st.clock : fmtClock(MATCH_SECONDS),
      score = st ? st.score : 0;
    const lit = c.cut;
    return lit >= c.relays.length
      ? `全部特殊武器已解锁 · ${score} 分 · ${left}`
      : `点亮灯塔解锁特殊武器 (${lit}/${c.relays.length}) · ${score} 分 · ${left}`;
  }
  function updateClockHud() {
    const st = context.match && context.match.state;
    if (!st) return;
    o.setTimer && o.setTimer(st.clock, st.timeLeft <= 30);
  }
  function C(P) {
    const V = r.describeMode ? r.describeMode() : "";
    (l.setLookMode(V),
      !(!P && V === x) &&
        ((x = V),
        _.state === "playing" &&
        (r.mode === "drag" ||
          (r.mode === "lock" &&
            !r.locked &&
            !context.params.shot &&
            !context.params.autostart))
          ? o.message(V, r.mode === "drag" ? 7 : 4)
          : _.state === "playing" && r.locked && o.message("", 0)));
  }
  (r.onModeChange && r.onModeChange(() => C(!1)),
    context.events.on("input:lock", (P) => {
      if (P.locked) {
        ((g = !0), C(!1));
        return;
      }
      (_.state === "playing" && g && G(), (g = !1));
    }),
    document.addEventListener("visibilitychange", () => {
      document.hidden && _.state === "playing" && G();
    }),
    addEventListener("keydown", (P) => {
      _.state !== "title" ||
        l.panelOpen ||
        (P.code !== "Enter" && P.code !== "NumpadEnter") ||
        (P.target && P.target.tagName === "BUTTON") ||
        (a(context.audio, "resume"), r.requestLock(), U({}));
    }));
  function G() {
    _.state === "playing" &&
      (r.setGameplay && r.setGameplay(!1),
      r.exitLock(),
      a(context.audio, "setPaused", !0),
      l.setLookMode(
        r.mode === "drag"
          ? r.describeMode()
          : r.touch
            ? ""
            : "继续后将重新捕获鼠标。",
      ),
      o.show(!1),
      l.show("paused"),
      (d = 0.35),
      M("paused"));
  }
  function j(P) {
    _.state === "paused" &&
      (l.show("none"),
      a(context.audio, "setPaused", !1),
      o.show(!0),
      r.setGameplay && r.setGameplay(!0),
      (g = !1),
      r.requestLock(),
      M("playing"),
      setTimeout(() => C(!0), 700));
  }
  function N(P) {
    const V = P === "gull" ? "air" : "ground",
      Y = (s && s.enemySpawns) || [],
      L = Y.filter((Z) => Z.type === V);
    return L.length ? L : Y;
  }
  function Q(
    P,
    {
      minDist: V = GAME_FLOW.spawnFar,
      from: Y = n.pos,
      preferHidden: L = !0,
    } = {},
  ) {
    let Z = N(P),
      J = null,
      oe = -1e9;
    for (const le of Z) {
      let R = Math.hypot(le.pos.x - Y.x, le.pos.z - Y.z),
        I = context.rng() * 1.5;
      if (
        ((I += R >= V ? 2 + Math.min(1, (R - V) / 30) * 0.5 : -(V - R) / 4), L)
      ) {
        (b.copy(le.pos), (b.y += P === "gull" ? 0 : 1));
        let ae = !0;
        try {
          ae = context.physics.lineOfSight(b, n.eye);
        } catch {}
        ae || (I += 2.5);
      }
      const se = c.used.get(le);
      (se !== void 0 && c.time - se < 6 && (I -= 3),
        I > oe && ((oe = I), (J = le)));
    }
    const fe = new Vector3();
    if (J) {
      (c.used.set(J, c.time), fe.copy(J.pos));
      let le = (context.rng() - 0.5) * 2.4,
        R = (context.rng() - 0.5) * 2.4,
        I = P === "gull";
      try {
        I || (I = context.physics.nav.isWalkable(fe.x + le, fe.z + R));
      } catch {
        I = !1;
      }
      I && ((fe.x += le), (fe.z += R));
    } else {
      const le = context.rng() * Math.PI * 2;
      fe.set(
        clamp(Y.x + Math.cos(le) * 26, -34, 26),
        0,
        clamp(Y.z + Math.sin(le) * 26, -26, 24),
      );
    }
    return (P === "gull" && fe.y < 2.5 && (fe.y = 6 + context.rng() * 3), fe);
  }
  function K(P, V, Y) {
    let L = null;
    try {
      L = context.enemies.spawn(P, V, Y);
    } catch (Z) {
      console.error("[game] enemies.spawn threw", Z);
    }
    return L;
  }
  function ie(staggered = !1) {
    const P = (s.playerStart && s.playerStart.pos) || n.pos;
    introCam.patrolQueue.length = 0;
    let idx = 0;
    for (const V of ["gull", "hound"])
      for (let Y = 0; Y < GAME_FLOW.patrol[V]; Y++) {
        const pos = Q(V, {
          minDist: 32,
          from: P,
          preferHidden: !0,
        });
        if (staggered) {
          introCam.patrolQueue.push({ type: V, pos, at: 0.12 + idx * 0.14 });
        } else {
          K(V, pos, { state: "patrol" });
        }
        idx++;
      }
  }
  function F(P) {
    const V = GAME_FLOW.waves[Math.min(P, GAME_FLOW.waves.length - 1)],
      Y = [];
    for (let oe = 0; oe < V.gull; oe++) Y.push("gull");
    for (let oe = 0; oe < V.hound; oe++)
      Y.splice(Math.min(Y.length, 1 + oe * 2), 0, "hound");
    let L = 0,
      Z = 0;
    (Y.forEach((oe, fe) => {
      const le = Q(oe);
      ((L += le.x - n.pos.x),
        (Z += le.z - n.pos.z),
        c.queue.push({
          type: oe,
          pos: le,
          at: c.time + 1.6 + fe * GAME_FLOW.spawnStagger,
        }));
    }),
      (c.waveHot = 30));
    const J = ((Math.atan2(L, -Z) * 180) / Math.PI + 360) % 360;
    o.warn && o.warn("接敌 — " + jC[Math.round(J / 45) % 8], 3.4);
  }
  function X(P) {
    const V = ne();
    for (let Y = 0; Y < c.queue.length; Y++) {
      const L = c.queue[Y];
      if (c.time < L.at) continue;
      if (V >= GAME_FLOW.maxAlive) {
        L.at = c.time + 1;
        continue;
      }
      if (
        !K(L.type, L.pos, {
          state: "alert",
          target: n.pos,
        }) &&
        !context.enemies.stub &&
        (L.tries = (L.tries || 0) + 1) < 6
      ) {
        L.at = c.time + 1.5;
        continue;
      }
      (c.queue.splice(Y, 1), a(context.enemies, "alert", n.pos, 60));
      break;
    }
    if (c.allCut) {
      if (
        ((c.pursuitT -= P),
        c.pursuitT <= 0 &&
          c.pursuitLeft > 0 &&
          !c.queue.length &&
          V < GAME_FLOW.pursuitMinAlive)
      ) {
        ((c.pursuitT = GAME_FLOW.pursuitEvery), c.pursuitLeft--);
        const Y = context.rng() < 0.6 ? "gull" : "hound";
        c.queue.push({
          type: Y,
          pos: Q(Y),
          at: c.time + 0.5,
        });
      }
      c.pursuitT <= 0 &&
        ((c.pursuitT = 4), a(context.enemies, "alert", n.pos, 90));
    }
  }
  function ne() {
    try {
      return context.enemies.aliveCount
        ? context.enemies.aliveCount()
        : context.enemies.list.filter((P) => P.alive).length;
    } catch {
      return 0;
    }
  }
  function re(P) {
    const V = (context.enemies && context.enemies.list) || [];
    for (let Y = 0; Y < V.length; Y++) {
      const L = V[Y];
      if (
        L &&
        L.alive &&
        L.pos &&
        Math.hypot(L.pos.x - n.pos.x, L.pos.z - n.pos.z) < P
      )
        return !0;
    }
    return !1;
  }
  (context.events.on("enemy:alert", () => {
    ((c.alertT = 10),
      _.state === "playing" &&
        !c.contactSaid &&
        ((c.contactSaid = !0), o.radio && o.radio(_l.contact, 3.2)));
  }),
    context.events.on("player:hit", () => {
      c.alertT = Math.max(c.alertT, 8);
    }),
    context.events.on("player:rescued", () => {
      _.state === "playing" && o.message("已从水中救起", 2.5);
    }));
  function $() {
    let P = null,
      V = GAME_FLOW.interactRange;
    for (const Y of c.relays) {
      if (Y.cut) continue;
      const L = Y.o.pos.x - n.pos.x,
        Z = Y.o.pos.z - n.pos.z,
        J = Math.hypot(L, Z);
      J > V ||
        Math.abs((Y.o.pos.y || 0) - n.pos.y) > 2.5 ||
        (J > 0.9 &&
          (L * n.forward.x + Z * n.forward.z) /
            (J * Math.max(0.2, Math.hypot(n.forward.x, n.forward.z))) <
            GAME_FLOW.interactFacing) ||
        ((P = Y), (V = J));
    }
    return P;
  }
  function ue(P) {
    const V = n.alive ? $() : null;
    for (const L of c.relays)
      L.cut ||
        (L === V && r.down("interact")
          ? (L.cutting || ((L.cutting = !0), O(L.o, "cutting")),
            (L.t += P / GAME_FLOW.cutSeconds),
            context.events.emit("objective:progress", {
              id: L.id,
              t: Math.min(1, L.t),
            }),
            L.t >= 1 && me(L))
          : L.t > 0 &&
            ((L.t = Math.max(0, L.t - P * 1.6)),
            L.cutting &&
              ((L.cutting = !1),
              O(L.o, "live"),
              context.events.emit("objective:progress", {
                id: L.id,
                t: 0,
              }))));
    V && !V.cut
      ? o.setPrompt && o.setPrompt("点亮灯塔 " + V.short, saturate(V.t))
      : o.setPrompt && o.setPrompt(null);
    // 逃生船不再是结束条件：靠近只给一句氛围提示，比赛继续到 10 分钟。
    const Y = s.extraction;
    if (Y && Y.pos) {
      const L = Math.hypot(Y.pos.x - n.pos.x, Y.pos.z - n.pos.z),
        Z = L < (Y.radius || 2.5) && Math.abs(Y.pos.y - n.pos.y) < 3.5;
      (Z &&
        c.extractHint <= 0 &&
        ((c.extractHint = 12),
        o.message("码头只是补给点 · 时间结束才结算总得分", 3.2)),
        (c.extractHint = Math.max(0, c.extractHint - P)));
    }
  }
  function me(P) {
    ((P.cut = !0),
      (P.cutting = !1),
      (P.t = 1),
      c.cut++,
      O(P.o, "cut"));
    const V = c.relays.length,
      idx = c.cut - 1;
    (context.events.emit("objective:done", {
      id: P.id,
      index: c.cut,
      total: V,
    }),
      o.setRelays && o.setRelays(c.cut, V),
      o.setPrompt && o.setPrompt(null),
      n.addShake(0.18),
      F(c.cut - 1));
    // 点亮灯塔不再结束游戏：按塔序号发放特殊武器，并计入总分。
    const reward =
      context.match && context.match.lightTower(idx, "local", "我");
    if (reward) {
      context.match.grantReward(reward.key, "local");
      o.radio &&
        o.radio(`灯塔 ${idx + 1} 点亮 · 获得【${reward.name}】 ${reward.desc}`, 4.2);
      o.warn && o.warn(`★ 获得 ${reward.name}`, 2.6);
      context.events.emit("match:reward-hud", { reward, tower: idx });
    }
    if (c.cut >= V) {
      // 全部点亮后继续作战：不再触发逃生船 / 不再结束比赛，
      // 但开启追击增强，让后半场有更多敌人可以刷分。
      ((c.allCut = !0),
        (c.pursuitLeft = GAME_FLOW.pursuitExtra),
        (c.pursuitT = 12),
        context.events.emit("objective:all", {}),
        o.radio && o.radio(_l.all, 4.5));
    } else
      o.radio &&
        o.radio(_l.cut[Math.min(c.cut - 1, _l.cut.length - 1)], 3.6);
    (o.setObjective(D()), q());
  }
  context.events.on("player:dead", () => {
    if (_.state !== "playing" && _.state !== "paused") return;
    context.match && context.match.noteDeath && context.match.noteDeath();
    showResult("dead");
  });
  // 统一结算：时间到 / 阵亡 / 主动退出都统计总得分并进入 CF 风格结算画面。
  function showResult(reason) {
    if (_.state === "complete" || _.state === "result") return;
    // 联机时 flow 已被 mp controller 接管（state = "mp"），这里不抢结算。
    if (_.state !== "playing" && _.state !== "paused") return;
    ((n.invulnerable = !0),
      (n.enabled = !1),
      a(context.weapon, "setVisible", !1),
      beginResultCam(reason),
      r.setGameplay && r.setGameplay(!1),
      r.exitLock(),
      o.setPrompt && o.setPrompt(null),
      o.show(!1),
      o.clearRadio && o.clearRadio(),
      a(context.audio, "setIntensity", 0.15));
    const st = (context.match && context.match.finish(reason)) || {
        score: 0,
        kills: 0,
        deaths: 0,
        accuracy: null,
        elapsed: c.time,
        clock: fmtClock(MATCH_SECONDS - c.time),
        litCount: c.cut,
        rewards: [],
        towers: [],
        headshots: 0,
        grade: { rank: "D", label: "新兵" },
      },
      stats = (context.combat && context.combat.stats) || {
        shots: 0,
        hits: 0,
        kills: 0,
      };
    const kills = st.kills || stats.kills || 0,
      accuracy =
        st.accuracy != null
          ? st.accuracy
          : stats.shots > 0
            ? stats.hits / stats.shots
            : null;
    context.events.emit("extraction:reached", {});
    M("result");
    context.cfHud && context.cfHud.show && context.cfHud.show(!1);
    if (context.result && context.result.show)
      context.result.show({
        mode: "solo",
        reason,
        score: st.score,
        kills,
        deaths: st.deaths,
        accuracy,
        time: st.elapsed,
        towers: st.litCount != null ? st.litCount : c.cut,
        headshots: st.headshots || 0,
        rewards: (st.rewards || []).map((rw) => rw.name),
        grade: st.grade,
        players: [
          { name: "我", score: st.score, kills, deaths: st.deaths, self: !0 },
        ],
        actions: {
          primary: { label: "再来一局", fn: () => U({ quick: !0 }) },
          secondary: {
            label: "返回主菜单",
            fn: () => {
              (l.show("title"), M("title"), o.show(!1));
            },
          },
        },
      });
  }
  function ee() {
    showResult("time");
  }
  function B(P) {
    switch (((u += P), _.state)) {
      case "title":
        return (z(P), !1);
      case "intro": {
        const idt = Math.min(P, 0.033);
        u = u - P + idt;
        stepIntroCam(idt);
        e.fade = 1 - smoothstep(0.15, Math.min(h, 1.9), u);
        !f && u > 0.35 && ((f = !0), l.locationCard(!0));
        !p && u > 0.95 && ((p = !0), o.radio && o.radio(_l.intro, 4.2));
        u > h - 0.5 &&
          !o.root?.classList.contains("on") &&
          (o.show(!0), o.setObjective(D()));
        if (u >= h) {
          while (introCam.patrolQueue.length) {
            const job = introCam.patrolQueue.shift();
            K(job.type, job.pos, { state: "patrol" });
          }
          a(context.weapon, "setVisible", !0);
          l.locationCard(!1);
          e.fade = 0;
          T();
        }
        return !1;
      }
      case "playing": {
        if (
          ((c.time += P),
          (e.fade = damp(e.fade || 0, 0, 6, P)),
          d > 0 && (d -= P),
          r.pressed("pause"))
        )
          return (G(), !1);
        // 10 分钟限时：时间到自动进入结算（不再靠逃生船）。
        if (context.match) {
          context.match.update(P);
          updateClockHud();
          if (context.match.over) return (showResult("time"), !0);
        }
        if (c.onboardT >= 0) {
          c.onboardT += P;
          c.onboardT > 1.2 &&
            ((c.onboardT = -1),
            o.onboard(
              "靠近灯塔长按 <b>E</b> 点亮解锁特殊武器<br><b>1</b> 主武器 · <b>2</b> 近战 · <b>3</b> 投掷 · <b>4</b> 特殊 · <b>Q</b>/滚轮 循环 · <b>R</b> 换弹/切变体<br>金色光柱是<b>弹药箱</b>，长按 E 补给 · <b>Shift</b> 冲刺 · <b>T</b> 切视角",
              13,
            ));
        }
        if ((ue(P), _.state !== "playing")) return !0;
        (X(P),
          (c.alertT = Math.max(0, c.alertT - P)),
          (c.waveHot = Math.max(0, c.waveHot - P)));
        const V = ne();
        c.waveHot > 0 &&
          V === 0 &&
          !c.queue.length &&
          c.waveHot < 24 &&
          (c.waveHot = 0);
        const Y =
          c.allCut || c.queue.length || (c.waveHot > 0 && V > 0)
            ? 1
            : c.alertT > 0 || (V > 0 && re(26))
              ? 0.6
              : 0.15;
        return (
          Y !== c.intensity &&
            ((c.intensity = Y), a(context.audio, "setIntensity", Y)),
          r.mode === "lock" &&
          !r.locked &&
          !r.touch &&
          !context.params.shot &&
          !context.params.autostart
            ? ((y -= P), y <= 0 && ((y = 2), o.message(r.describeMode(), 2.6)))
            : (y = 0.8),
          !c.lowSaid &&
            n.alive &&
            n.health < 30 &&
            ((c.lowSaid = !0), o.radio && o.radio(_l.low, 3)),
          !0
        );
      }
      case "paused":
        return (
          d > 0 ? (d -= P) : r.pressed("pause") && (l.closePanel() || j(!1)),
          !1
        );
      case "dead":
        return (
          (e.saturation = damp(e.saturation ?? 1, 0.12, 2.2, P)),
          (e.fade = damp(e.fade || 0, 0.55, 1.4, P)),
          u > 1.5 &&
            l.screen !== "dead" &&
            (l.show("dead"), a(context.audio, "setIntensity", 0.15)),
          !0
        );
      case "complete":
      case "result":
        return (
          stepResultCam(P),
          (e.fade = damp(e.fade || 0, 0.06, 2.5, P)),
          (e.damage = damp(e.damage || 0, 0, 3.5, P)),
          (e.lowHealth = damp(e.lowHealth || 0, 0, 3.5, P)),
          (e.saturation = damp(
            e.saturation ?? 1,
            t * (resCam.reason === "dead" ? 0.78 : 0.94),
            1.6,
            P,
          )),
          u > 0.85 && a(context.audio, "setIntensity", 0.15),
          !1
        );
    }
    return !1;
  }
  return (
    w(),
    (n.enabled = !1),
    o.show(!1),
    a(context.weapon, "setVisible", !1),
    r.setGameplay && r.setGameplay(!1),
    a(context.audio, "setIntensity", 0.15),
    context.params.shot || context.params.autostart || l.show("title"),
    _
  );
}

export { createGameFlow, GAME_FLOW };
