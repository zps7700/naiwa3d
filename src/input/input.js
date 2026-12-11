// Original keyboard, pointer, touch and gamepad controls.

const KEY_BINDINGS = {
  KeyW: "forward",
  KeyS: "back",
  KeyA: "left",
  KeyD: "right",
  Space: "jump",
  ShiftLeft: "sprint",
  ShiftRight: "sprint",
  KeyC: "crouch",
  ControlLeft: "crouch",
  ControlRight: "crouch",
  KeyR: "reload",
  KeyE: "interact",
  KeyF: "melee",
  KeyV: "melee",
  Escape: "pause",
  KeyP: "pause",
  // Q / 数字键 / 滚轮：四槽装备切换（1 主武器 → 2 近战 → 3 投掷 → 4 特殊武器）
  KeyQ: "nextSlot",
  KeyT: "view",
  Digit1: "slot1",
  Digit2: "slot2",
  Digit3: "slot3",
  Digit4: "slot4",
  KeyG: "cycleSpecial",
  Enter: "fire",
  NumpadEnter: "fire",
  ArrowLeft: "turnL",
  ArrowRight: "turnR",
  ArrowUp: "turnU",
  ArrowDown: "turnD",
  KeyJ: "turnL",
  KeyL: "turnR",
  KeyI: "turnU",
  KeyK: "turnD",
};

const f_ = 0.0021;

const d_ = 0.0052;

const p_ = 2.1;

const m_ = 3;

const If = 58;

const g_ = {
  pause: 1,
};

function createInput(context) {
  let e =
      (context.renderer && context.renderer.domElement) ||
      document.getElementById("view"),
    t = document.getElementById("ui"),
    n = new Set(),
    s = new Set(),
    o = {
      key: new Set(),
      mouse: new Set(),
      touch: new Set(),
      pad: new Set(),
    },
    r = !1,
    a = !1,
    l = 0,
    c = 0,
    u = 0,
    h = [],
    f = {
      move: {
        x: 0,
        y: 0,
      },
      look: {
        dx: 0,
        dy: 0,
      },
      fire: !1,
      ads: !1,
      sprint: !1,
      crouch: !1,
      locked: !1,
      touch: !1,
      gamepad: !1,
      sensitivity: 1,
      invertY: !1,
      mode: "lock",
      wheelSteps: 0,
      down(P) {
        return n.has(P) && (r || g_[P] === 1);
      },
      pressed(P) {
        return s.has(P) && (r || g_[P] === 1);
      },
      update: ee,
      endFrame: B,
      requestLock: A,
      exitLock: _,
      setGameplay(P) {
        ((P = !!P),
          P !== r &&
            ((r = P),
            P || v(),
            M && M.root.classList.toggle("on", P && f.touch)));
      },
      setPrompt(P) {
        M && M.btn.interact.classList.toggle("on", !!P);
      },
      onModeChange(P) {
        h.push(P);
      },
      describeMode() {
        return f.mode === "touch"
          ? "触控操作已启用"
          : f.mode === "drag"
            ? "无法捕获鼠标 — 移动鼠标转向，停在屏幕边缘持续转向 · 点击射击 · 方向键或 IJKL 也可转向"
            : f.locked
              ? "鼠标已捕获 — Esc 释放"
              : "点击画面捕获鼠标";
      },
    };
  function p(P) {
    if (f.mode !== P) {
      f.mode = P;
      for (const V of h)
        try {
          V(P);
        } catch (Y) {
          console.error(Y);
        }
    }
  }
  function d(P, V, Y) {
    if (!V) return;
    const L = o[P];
    if (Y) {
      if (L.has(V)) return;
      (L.add(V), n.has(V) || (n.add(V), s.add(V)));
    } else {
      if (!L.delete(V)) return;
      !o.key.has(V) &&
        !o.mouse.has(V) &&
        !o.touch.has(V) &&
        !o.pad.has(V) &&
        n.delete(V);
    }
  }
  function v() {
    for (const P in o) o[P].clear();
    (n.clear(),
      (u = 0),
      (j = !1),
      M && (M.btn.ads.classList.remove("active"), ie(), (q = -1), (D = -1)));
  }
  (addEventListener("keydown", (P) => {
    const V = KEY_BINDINGS[P.code];
    if (!V) return;
    const Y = P.target;
    (Y &&
      (Y.tagName === "INPUT" ||
        Y.tagName === "SELECT" ||
        Y.tagName === "TEXTAREA")) ||
      (Y &&
        Y.tagName === "BUTTON" &&
        (P.code === "Space" ||
          P.code === "Enter" ||
          P.code === "NumpadEnter")) ||
      (r &&
        (P.code === "Space" ||
          P.code.startsWith("Arrow") ||
          P.code === "ControlLeft") &&
        P.preventDefault(),
      !P.repeat && d("key", V, !0));
  }),
    addEventListener("keyup", (P) => {
      d("key", KEY_BINDINGS[P.code], !1);
    }),
    addEventListener("blur", () => {
      v();
    }));
  const g = (P) =>
    P === 0 ? "fire" : P === 2 ? "ads" : P === 1 ? "melee" : null;
  (e.addEventListener("mousedown", (P) => {
    if (!(f.touch && performance.now() - E < 800) && r) {
      if (!f.locked && f.mode === "lock") {
        (A(), P.preventDefault());
        return;
      }
      ((u |= 1 << P.button), d("mouse", g(P.button), !0), P.preventDefault());
    }
  }),
    addEventListener("mouseup", (P) => {
      ((u &= ~(1 << P.button)), d("mouse", g(P.button), !1));
    }),
    addEventListener("contextmenu", (P) => {
      (P.target === e || r) && P.preventDefault();
    }),
    addEventListener(
      "wheel",
      (P) => {
        if (!r) return;
        const s = Math.sign(P.deltaY);
        s && (f.wheelSteps += s);
      },
      { passive: !0 },
    ),
    addEventListener("mousemove", (P) => {
      if (
        r &&
        (f.mode === "drag" &&
          ((x = P.clientX / Math.max(1, innerWidth)),
          (y = P.clientY / Math.max(1, innerHeight)),
          (b = !0)),
        f.locked || f.mode === "drag")
      ) {
        const V = P.movementX || 0,
          Y = P.movementY || 0;
        if (Math.abs(V) > 400 || Math.abs(Y) > 400) return;
        ((f.look.dx += V * f_ * f.sensitivity),
          (f.look.dy += Y * f_ * f.sensitivity * (f.invertY ? -1 : 1)));
      }
    }),
    document.addEventListener("pointerlockchange", () => {
      if (((f.locked = document.pointerLockElement === e), f.locked))
        ((a = !0), (l = 0), (c = 0), f.touch || p("lock"));
      else {
        (o.mouse.clear(), n.delete("fire"), n.delete("ads"));
        for (const P of o.key) n.add(P);
        u = 0;
      }
      context.events.emit("input:lock", {
        locked: f.locked,
      });
    }),
    document.addEventListener("pointerlockerror", () => m()));
  let x = 0.5,
    y = 0.5,
    b = !1;
  document.addEventListener("mouseleave", () => {
    b = !1;
  });
  function m() {
    ((l = 0), !(f.locked || f.touch) && (c++, a || p("drag")));
  }
  function A() {
    if (!(f.touch || f.locked)) {
      // 加载阶段不要请求锁定：此时页面往往还没有用户激活，请求会被拒，
      // 而 mousedown 在加载中会连续触发，等于把被拒的请求堆起来。
      // 实测（CDP，真实输入管线）：进场景前 2~3 秒有一次约 1 秒的着色器/资源停顿，
      // 这段时间点画面锁定会失败（pointerLockElement 仍为 null）。
      if (window.__G && typeof window.__G.bootProgress === "number" && window.__G.bootProgress < 1) return;
      if (!e.requestPointerLock) {
        m();
        return;
      }
      try {
        l = performance.now();
        // 原始手感（指针锁定），但改用 Chrome 的 raw 模式：
        // unadjustedMovement 关掉系统鼠标加速，走的是另一条输入管线；
        // 普通锁定在部分驱动上会卡住渲染线程（本机实测：锁定后一点就整页死）。
        // 不支持时静默回退到普通锁定。
        let P;
        try {
          P = e.requestPointerLock({ unadjustedMovement: true });
        } catch {
          P = e.requestPointerLock();
        }
        P && P.catch && P.catch(() => m());
      } catch {
        m();
      }
      try {
        e.focus({
          preventScroll: !0,
        });
      } catch {}
    }
  }
  function _() {
    try {
      document.pointerLockElement && document.exitPointerLock();
    } catch {}
  }
  let M = null,
    E = 0,
    w = -1,
    S = 0,
    z = 0,
    H = 0,
    O = 0,
    q = -1,
    U = 0,
    T = 0,
    D = -1,
    C = 0,
    G = 0,
    j = !1;
  function N() {
    const P = document.createElement("div");
    ((P.className = "touch"),
      (P.innerHTML =
        '<div class="t-stick"><i class="t-ring"></i><i class="t-nub"></i></div><button class="t-btn t-fire" data-a="fire" aria-label="Fire"><span>FIRE</span></button><button class="t-btn t-ads" data-a="ads" aria-label="Aim"><span>AIM</span></button><button class="t-btn t-reload" data-a="reload" aria-label="Reload"><span>RLD</span></button><button class="t-btn t-jump" data-a="jump" aria-label="Jump"><span>JUMP</span></button><button class="t-btn t-interact" data-a="interact" aria-label="Interact"><span>USE</span></button><button class="t-btn t-pause" data-a="pause" aria-label="Pause"><span>II</span></button>'),
      t.appendChild(P));
    const V = (L) => P.querySelector(L),
      Y = {
        root: P,
        stick: V(".t-stick"),
        nub: V(".t-nub"),
        btn: {
          fire: V(".t-fire"),
          ads: V(".t-ads"),
          reload: V(".t-reload"),
          jump: V(".t-jump"),
          interact: V(".t-interact"),
          pause: V(".t-pause"),
        },
      };
    for (const L in Y.btn) {
      const Z = Y.btn[L];
      Z.addEventListener(
        "touchstart",
        (oe) => {
          (oe.preventDefault(), oe.stopPropagation(), (E = performance.now()));
          const fe = oe.changedTouches[0];
          if (L === "ads") {
            ((j = !j), Z.classList.toggle("active", j));
            return;
          }
          (L === "fire" &&
            ((D = fe.identifier), (C = fe.clientX), (G = fe.clientY)),
            Z.classList.add("active"),
            d("touch", L, !0));
        },
        {
          passive: !1,
        },
      );
      const J = (oe) => {
        if ((oe.preventDefault(), oe.stopPropagation(), L !== "ads")) {
          if (L === "fire") {
            let fe = !1;
            for (const le of oe.changedTouches) le.identifier === D && (fe = !0);
            if (!fe) return;
            D = -1;
          }
          (Z.classList.remove("active"), d("touch", L, !1));
        }
      };
      (Z.addEventListener("touchend", J, {
        passive: !1,
      }),
        Z.addEventListener("touchcancel", J, {
          passive: !1,
        }),
        Z.addEventListener(
          "touchmove",
          (oe) => {
            if ((oe.preventDefault(), L === "fire"))
              for (const fe of oe.changedTouches)
                fe.identifier === D &&
                  (Q(fe.clientX - C, fe.clientY - G),
                  (C = fe.clientX),
                  (G = fe.clientY));
          },
          {
            passive: !1,
          },
        ),
        Z.addEventListener("contextmenu", (oe) => oe.preventDefault()));
    }
    return Y;
  }
  function Q(P, V) {
    ((f.look.dx += P * d_ * f.sensitivity),
      (f.look.dy += V * d_ * f.sensitivity * (f.invertY ? -1 : 1)));
  }
  function K() {
    f.touch ||
      ((f.touch = !0),
      _(),
      M || (M = N()),
      M.root.classList.toggle("on", r),
      document.documentElement.classList.add("is-touch"),
      p("touch"));
  }
  function ie() {
    ((w = -1), (H = O = 0), M && M.stick.classList.remove("on"));
  }
  (addEventListener(
    "touchstart",
    () => {
      ((E = performance.now()), K());
    },
    {
      passive: !0,
      capture: !0,
    },
  ),
    e.addEventListener(
      "touchstart",
      (P) => {
        if ((P.preventDefault(), !!r))
          for (const V of P.changedTouches)
            V.clientX < innerWidth * 0.45 && w < 0
              ? ((w = V.identifier),
                (S = V.clientX),
                (z = V.clientY),
                (H = O = 0),
                M &&
                  ((M.stick.style.transform = `translate3d(${S}px,${z}px,0)`),
                  (M.nub.style.transform = "translate3d(0,0,0)"),
                  M.stick.classList.add("on")))
              : q < 0 && ((q = V.identifier), (U = V.clientX), (T = V.clientY));
      },
      {
        passive: !1,
      },
    ),
    e.addEventListener(
      "touchmove",
      (P) => {
        if ((P.preventDefault(), !!r))
          for (const V of P.changedTouches)
            if (V.identifier === w) {
              let Y = V.clientX - S,
                L = V.clientY - z,
                Z = Math.hypot(Y, L);
              (Z > If && ((Y *= If / Z), (L *= If / Z)),
                (H = Y / If),
                (O = -L / If),
                M &&
                  (M.nub.style.transform = `translate3d(${Y.toFixed(1)}px,${L.toFixed(1)}px,0)`));
            } else
              V.identifier === q &&
                (Q(V.clientX - U, V.clientY - T),
                (U = V.clientX),
                (T = V.clientY));
      },
      {
        passive: !1,
      },
    ));
  const F = (P) => {
    for (const V of P.changedTouches)
      V.identifier === w ? ie() : V.identifier === q && (q = -1);
  };
  (e.addEventListener("touchend", F, {
    passive: !1,
  }),
    e.addEventListener("touchcancel", F, {
      passive: !1,
    }));
  let X = {
      0: "jump",
      1: "crouch",
      2: "reload",
      3: "interact",
      4: "nextSlot",
      5: "melee",
      6: "ads",
      7: "fire",
      9: "pause",
      10: "sprint",
      11: "melee",
    },
    ne = typeof navigator < "u" && !!navigator.getGamepads,
    re = 0,
    $ = 0,
    ue = (P) => {
      const V = Math.abs(P);
      return V < 0.16 ? 0 : (Math.sign(P) * (V - 0.16)) / 0.84;
    };
  function me(P) {
    if (((re = $ = 0), !ne)) return;
    let V;
    try {
      V = navigator.getGamepads();
    } catch {
      ne = !1;
      return;
    }
    let Y = null;
    for (let J = 0; V && J < V.length; J++)
      if (V[J] && V[J].connected && V[J].mapping === "standard") {
        Y = V[J];
        break;
      }
    if (!Y) {
      f.gamepad && ((f.gamepad = !1), o.pad.clear());
      return;
    }
    ((f.gamepad = !0), (re = ue(Y.axes[0] || 0)), ($ = -ue(Y.axes[1] || 0)));
    const L = ue(Y.axes[2] || 0),
      Z = ue(Y.axes[3] || 0);
    r &&
      ((f.look.dx += L * Math.abs(L) * m_ * P * f.sensitivity),
      (f.look.dy +=
        Z * Math.abs(Z) * m_ * 0.7 * P * f.sensitivity * (f.invertY ? -1 : 1)));
    for (const J in X) {
      const oe = Y.buttons[J];
      d("pad", X[J], !!oe && (oe.pressed || oe.value > 0.4));
    }
  }
  function ee(P) {
    if (
      (me(P),
      l && performance.now() - l > 1200 && !f.locked && m(),
      f.mode === "drag" && r && b && !f.locked)
    ) {
      const Z = x < 0.12 ? -(0.12 - x) / 0.12 : x > 0.88 ? (x - 0.88) / 0.12 : 0,
        J = y < 0.1 ? -(0.1 - y) / 0.1 : y > 0.9 ? (y - 0.9) / 0.1 : 0;
      ((f.look.dx += Z * 2.4 * P * f.sensitivity),
        (f.look.dy += J * 1.2 * P * f.sensitivity * (f.invertY ? -1 : 1)));
    }
    let V = 0,
      Y = 0,
      L = !1;
    if (r) {
      ((V = (n.has("right") ? 1 : 0) - (n.has("left") ? 1 : 0)),
        (Y = (n.has("forward") ? 1 : 0) - (n.has("back") ? 1 : 0)),
        (L = n.has("sprint")),
        w >= 0 &&
          ((V += H), (Y += O), Math.hypot(H, O) > 0.93 && O > 0.8 && (L = !0)),
        (V += re),
        (Y += $));
      const Z = Math.hypot(V, Y);
      Z > 1 && ((V /= Z), (Y /= Z));
      const J = (n.has("turnR") ? 1 : 0) - (n.has("turnL") ? 1 : 0),
        oe = (n.has("turnD") ? 1 : 0) - (n.has("turnU") ? 1 : 0);
      (J && (f.look.dx += J * p_ * P), oe && (f.look.dy += oe * p_ * 0.6 * P));
    }
    ((f.move.x = V),
      (f.move.y = Y),
      (f.fire = r && n.has("fire")),
      (f.ads = r && (n.has("ads") || j)),
      (f.sprint = r && L),
      (f.crouch = r && n.has("crouch")));
  }
  function B() {
    (s.clear(), (f.look.dx = 0), (f.look.dy = 0), (f.wheelSteps = 0));
  }
  return f;
}

export { createInput, KEY_BINDINGS };
