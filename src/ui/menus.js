// DOM menus, persisted settings and controls panels.
import { PLAYER_DIMENSIONS, QUALITY_PRESETS } from "../core/config.js";

const SETTINGS_KEY = "saltline.settings.v1";

const DEFAULT_SETTINGS = {
  quality: "auto",
  sens: 1,
  invertY: !1,
  volume: 0.8,
  fov: PLAYER_DIMENSIONS.fov,
  view: "first",
};

const QUALITY_NAMES = ["低", "中", "高", "极致"],
  QUALITY_IDS = ["low", "medium", "high", "ultra"],
  QUALITY_LABELS = {
    low: "低",
    medium: "中",
    high: "高",
    ultra: "极致",
  };

function loadSettings() {
  const i = {
    ...DEFAULT_SETTINGS,
  };
  try {
    const e = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null"),
      t = e && QUALITY_NAMES.indexOf(e.quality);
    e &&
      typeof e == "object" &&
      ((e.quality === "auto" || QUALITY_IDS.includes(e.quality) || t >= 0) &&
        (i.quality = t >= 0 ? QUALITY_IDS[t] : e.quality),
      Number.isFinite(e.sens) && (i.sens = Math.min(3, Math.max(0.2, e.sens))),
      (i.invertY = !!e.invertY),
      (i.view = e.view === "third" ? "third" : "first"),
      Number.isFinite(e.volume) &&
        (i.volume = Math.min(1, Math.max(0, e.volume))),
      Number.isFinite(e.fov) && (i.fov = Math.min(95, Math.max(60, e.fov))));
  } catch {}
  return i;
}

function saveSettings(i) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(i));
  } catch {}
}

const KEYBOARD_CONTROLS_HTML = `
  <dl class="keys">
    <div><dt>移动</dt><dd><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></dd></div>
    <div><dt>视角</dt><dd>鼠标</dd></div>
    <div><dt>第一 / 第三人称</dt><dd><kbd>T</kbd></dd></div>
    <div><dt>射击 / 瞄准</dt><dd>左键 / 右键</dd></div>
    <div><dt>切换装备</dt><dd><kbd>1</kbd> 主武器 <kbd>2</kbd> 近战 <kbd>3</kbd> 投掷 <kbd>4</kbd> 特殊</dd></div>
    <div><dt>循环槽位</dt><dd><kbd>Q</kbd> 或 滚轮</dd></div>
    <div><dt>换弹 / 切变体</dt><dd><kbd>R</kbd> · 匕首↔斧子 / 烟雾蛋↔手榴弹 / 榴弹炮↔激光炮</dd></div>
    <div><dt>切特殊武器</dt><dd><kbd>G</kbd></dd></div>
    <div><dt>近战重击</dt><dd><kbd>F</kbd></dd></div>
    <div><dt>点亮灯塔 / 补给</dt><dd>长按 <kbd>E</kbd> · 灯塔解锁特殊武器，金色光柱是弹药箱</dd></div>
    <div><dt>跳跃 / 冲刺 / 蹲下</dt><dd><kbd>空格</kbd> / <kbd>Shift</kbd> / <kbd>C</kbd></dd></div>
    <div><dt>昼夜切换 / 性能面板</dt><dd><kbd>F9</kbd> 切时段 · <kbd>F8</kbd> 帧率与渲染统计</dd></div>
    <div><dt>暂停</dt><dd><kbd>Esc</kbd> 或 <kbd>P</kbd></dd></div>
  </dl>`;

const TOUCH_CONTROLS_HTML = `
  <dl class="keys">
    <div><dt>移动</dt><dd>左拇指，任意位置</dd></div>
    <div><dt>视角</dt><dd>在右侧拖动</dd></div>
    <div><dt>射击 / 瞄准</dt><dd>射击按钮 / 瞄准按钮</dd></div>
    <div><dt>切换装备</dt><dd>屏幕槽位按钮 <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>4</kbd></dd></div>
    <div><dt>点亮灯塔 / 补给</dt><dd>在灯塔或弹药箱旁长按使用</dd></div>
    <div><dt>冲刺</dt><dd>摇杆推到底</dd></div>
  </dl>`;

function createMenus(context, e) {
  const t = document.getElementById("ui"),
    n = loadSettings(),
    s = document.createElement("div");
  ((s.className = "menu"),
    (s.dataset.screen = "none"),
    (s.innerHTML = `
    <div class="m-veil"></div>
    <div class="m-bars"><i></i><i></i></div>

    <section class="m-screen m-title" data-s="title" aria-label="奶蛙突击">
      <div class="m-title-main">
        <div class="m-eyebrow"><span class="m-tag">B4</span><span>奶蛙突击小队</span><span class="m-dim">月渡雨巷 · 05:42</span></div>
        <h1 class="m-word">奶蛙突击</h1>
        <p class="m-premise">10 分钟限时对抗 · 击杀 +100 / 被击杀 -60 · 点亮灯塔解锁榴弹炮、激光炮、抗伤护甲。时间到，得分最高者获胜。</p>
        <div class="m-rulebar">
          <span><b>01</b> 点亮灯塔 → 解锁特殊武器 · 每座仅一次</span>
          <span><b>02</b> 金色光柱 = 弹药箱 · 长按 E 补满弹药</span>
          <span><b>03</b> 10 分钟结束 → 统一结算总得分</span>
        </div>
        <div class="m-actions">
          <button class="btn primary" data-act="deploy">开始行动</button>
          <button class="btn" data-act="settings">设置</button>
          <button class="btn m-only-narrow" data-act="controls">操作说明</button>
        </div>
        <p class="m-note">场景与音效在浏览器中实时生成，角色模型按需加载。</p>
      </div>
      <aside class="m-legend" aria-label="快速操作">
        <div class="lg-slot"><em>装备切换</em><span><kbd>1</kbd> 主武器</span><span><kbd>2</kbd> 近战</span><span><kbd>3</kbd> 投掷</span><span><kbd>4</kbd> 特殊</span><span><kbd>Q</kbd>/滚轮 循环</span><span><kbd>G</kbd> 切特殊</span></div>
        <div><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 移动</span><span><kbd>鼠标</kbd> 视角</span><span><kbd>左键</kbd> 射击</span><span><kbd>右键</kbd> 瞄准</span><span><kbd>R</kbd> 换弹 / 切变体</span></div>
        <div><span><kbd>E</kbd> 灯塔 / 弹药箱</span><span><kbd>F</kbd> 近战</span><span><kbd>空格</kbd> 跳跃</span><span><kbd>Shift</kbd> 冲刺</span><span><kbd>T</kbd> 切视角</span><span><kbd>F9</kbd> 昼夜</span><span><kbd>F8</kbd> 性能</span><span><kbd>Esc</kbd> 暂停</span></div>
        <div class="lg-touch"><em>触控</em><span>左拇指移动</span><span>右拇指视角</span><span>射击 · 瞄准 · 换弹 · 跳跃 均在屏幕上</span></div>
      </aside>
    </section>

    <section class="m-screen m-card" data-s="paused" aria-label="已暂停">
      <div class="m-k">行动暂停</div>
      <h2 class="m-h">已暂停</h2>
      <p class="m-line" data-f="lookmode"></p>
      <div class="m-actions col">
        <button class="btn primary" data-act="resume">继续</button>
        <button class="btn" data-act="settings">设置</button>
        <button class="btn" data-act="controls">操作说明</button>
        <button class="btn" data-act="restart">重新开始任务</button>
        <button class="btn" data-act="finish">结束行动并结算</button>
      </div>
    </section>

    <section class="m-screen m-card m-dead" data-s="dead" aria-label="信号丢失">
      <div class="m-k">突击手阵亡</div>
      <h2 class="m-h">信号丢失</h2>
      <dl class="m-stats"><div><dt>存活时间</dt><dd data-f="dead-time">00:00</dd></div><div><dt>已点亮灯塔</dt><dd data-f="dead-relays">0/3</dd></div></dl>
      <div class="m-actions col"><button class="btn primary" data-act="retry">重试</button></div>
    </section>

    <section class="m-screen m-card m-debrief" data-s="complete" aria-label="任务结算">
      <div class="m-k">四号泊位 · 任务结算</div>
      <h2 class="m-h">盐线已静默</h2>
      <div class="m-rating"><span>评级</span><b data-f="rating">干净利落</b></div>
      <dl class="m-stats">
        <div><dt>用时</dt><dd data-f="time">00:00</dd></div>
        <div><dt>命中率</dt><dd data-f="acc">0%</dd></div>
        <div><dt>击毁机械</dt><dd data-f="kills">0</dd></div>
        <div><dt>重试次数</dt><dd data-f="retries">0</dd></div>
      </dl>
      <div class="m-actions col"><button class="btn primary" data-act="redeploy">再次出击</button></div>
    </section>

    <div class="panel" role="dialog" aria-modal="true" aria-label="设置与操作" tabindex="-1" hidden>
      <header class="panel-h">
        <div class="tabs" role="tablist">
          <button class="tab" role="tab" data-tab="settings" aria-selected="true">设置</button>
          <button class="tab" role="tab" data-tab="controls" aria-selected="false">操作</button>
        </div>
        <button class="btn small" data-act="close-panel">关闭</button>
      </header>
      <div class="panel-b" data-pane="settings">
        <div class="row"><label id="l-q">画面质量</label>
          <div class="seg" role="group" aria-labelledby="l-q">${QUALITY_IDS.map((U) => `<button data-q="${U}" aria-pressed="false">${QUALITY_LABELS[U]}</button>`).join("")}</div></div>
        <div class="row"><label for="s-sens">鼠标灵敏度</label><div class="slider"><input id="s-sens" type="range" min="0.2" max="3" step="0.05"><output data-o="sens"></output></div></div>
        <div class="row"><label id="l-inv">Y轴反转</label><button class="toggle" data-act="invert" aria-labelledby="l-inv" aria-pressed="false"><i></i><span>关</span></button></div>
        <div class="row"><label id="l-view">视角</label><button class="toggle" data-act="view" aria-labelledby="l-view" aria-pressed="false"><i></i><span>第一人称</span></button></div>
        <div class="row"><label for="s-vol">主音量</label><div class="slider"><input id="s-vol" type="range" min="0" max="100" step="1"><output data-o="vol"></output></div></div>
        <div class="row"><label for="s-fov">视野范围</label><div class="slider"><input id="s-fov" type="range" min="60" max="95" step="1"><output data-o="fov"></output></div></div>
        <div class="row" data-row="fs"><label id="l-fs">显示</label><button class="btn small" data-act="fullscreen" aria-labelledby="l-fs fs-t"><span id="fs-t">进入全屏</span></button></div>
        <p class="panel-note" data-f="qnote"></p>
      </div>
      <div class="panel-b" data-pane="controls" hidden>
        <h3>键盘 · 鼠标</h3>${KEYBOARD_CONTROLS_HTML}
        <p class="panel-note">若浏览器无法捕获鼠标，按住鼠标键拖动即可转向（左键同时射击，右键同时瞄准）。方向键或 <kbd>I</kbd><kbd>J</kbd><kbd>K</kbd><kbd>L</kbd> 转向，<kbd>Enter</kbd> 射击。</p>
        <h3>触控</h3>${TOUCH_CONTROLS_HTML}
        <h3>手柄</h3>
        <p class="panel-note">摇杆移动与视角 · RT 射击 · LT 瞄准 · A 跳跃 · B 蹲下 · X 换弹 · Y 点亮灯塔 · L3 冲刺 · Start 暂停。</p>
      </div>
    </div>

    <div class="loc-card" aria-hidden="true"><i></i><b>月渡雨巷 · 灯火长街 · 05:42</b><span>奶蛙突击小队 · 协同突入，点亮三座灯塔</span></div>
  `),
    t.appendChild(s));
  let o = (U) => s.querySelector(U),
    r = (U) => [...s.querySelectorAll(U)],
    a = o(".panel"),
    l = o(".loc-card"),
    c = (U) => s.querySelector(`[data-f="${U}"]`),
    u = o("#s-sens"),
    h = o("#s-vol"),
    f = o("#s-fov"),
    p = "none",
    d = null;
  function v(U) {
    if (
      ((!U || U === "sens") && (context.input.sensitivity = n.sens),
      (!U || U === "invertY") && (context.input.invertY = n.invertY),
      !U || U === "volume")
    )
      try {
        context.audio &&
          context.audio.setVolume &&
          context.audio.setVolume(n.volume);
      } catch (T) {
        console.error(T);
      }
    if (
      ((!U || U === "fov") &&
        context.player &&
        context.player.setFov &&
        context.player.setFov(n.fov),
      (!U || U === "view") &&
        context.player &&
        context.player.setView &&
        context.player.setView(n.view === "third"),
      U === "quality" ||
        (!U &&
          n.quality !== "auto" &&
          !context.params.shot &&
          !context.params.q &&
          n.quality !== (context.quality && context.quality.name)))
    ) {
      const T = QUALITY_PRESETS[n.quality];
      if (T)
        try {
          context.render && context.render.setQuality
            ? context.render.setQuality({
                ...T,
              })
            : (context.quality = {
                ...T,
              });
        } catch (D) {
          console.error("[game] setQuality failed", D);
        }
    }
  }
  function g() {
    const U =
      n.quality === "auto"
        ? context.quality && context.quality.name
        : n.quality;
    for (const D of r(".seg button"))
      D.setAttribute("aria-pressed", String(D.dataset.q === U));
    ((u.value = n.sens),
      (h.value = Math.round(n.volume * 100)),
      (f.value = n.fov),
      (o('[data-o="sens"]').textContent = n.sens.toFixed(2) + "\xD7"),
      (o('[data-o="vol"]').textContent = Math.round(n.volume * 100) + "%"),
      (o('[data-o="fov"]').textContent = Math.round(n.fov) + "\xB0"));
    const T = o('[data-act="invert"]');
    (T.setAttribute("aria-pressed", String(n.invertY)),
      (T.querySelector("span").textContent = n.invertY ? "开" : "关"));
    const D = o('[data-act="view"]');
    (D.setAttribute("aria-pressed", String(n.view === "third")),
      (D.querySelector("span").textContent =
        n.view === "third" ? "第三人称" : "第一人称"),
      (c("qnote").textContent =
        n.quality === "auto"
          ? `已根据设备自动选择画质（${QUALITY_LABELS[U] || U || "默认"}）。若帧率吃力可调低。`
          : "画质更改即时生效；阴影与反射可能需要片刻重建。"));
  }
  (u.addEventListener("input", () => {
    ((n.sens = +u.value), v("sens"), g(), saveSettings(n));
  }),
    h.addEventListener("input", () => {
      ((n.volume = +h.value / 100), v("volume"), g(), saveSettings(n));
    }),
    f.addEventListener("input", () => {
      ((n.fov = +f.value), v("fov"), g(), saveSettings(n));
    }));
  const x = o('[data-row="fs"]'),
    y = o("#fs-t"),
    b = () =>
      document.fullscreenElement || document.webkitFullscreenElement || null,
    m = document.getElementById("app") || document.documentElement;
  (m &&
    (m.requestFullscreen || m.webkitRequestFullscreen) &&
    document.fullscreenEnabled !== !1 &&
    document.webkitFullscreenEnabled !== !1) ||
    (x.hidden = !0);
  function _() {
    y.textContent = "此处无法使用全屏";
  }
  function M() {
    try {
      if (b()) {
        (document.exitFullscreen || document.webkitExitFullscreen).call(
          document,
        );
        return;
      }
      const U = (m.requestFullscreen || m.webkitRequestFullscreen).call(m);
      U && U.catch && U.catch(_);
    } catch {
      _();
    }
  }
  const E = () => {
    y.textContent = b() ? "退出全屏" : "进入全屏";
  };
  (document.addEventListener("fullscreenchange", E),
    document.addEventListener("webkitfullscreenchange", E));
  function w(U) {
    ((d = document.activeElement),
      (a.hidden = !1),
      s.classList.add("panel-open"),
      z(U || "settings"));
    try {
      a.focus({
        preventScroll: !0,
      });
    } catch {}
  }
  function S() {
    return a.hidden
      ? !1
      : ((a.hidden = !0),
        s.classList.remove("panel-open"),
        d && d.focus && s.contains(d) ? d.focus() : H(),
        !0);
  }
  function z(U) {
    for (const T of r(".tab"))
      T.setAttribute("aria-selected", String(T.dataset.tab === U));
    for (const T of r(".panel-b")) T.hidden = T.dataset.pane !== U;
  }
  function H() {
    const U = s.querySelector(`.m-screen[data-s="${p}"] .btn.primary`);
    if (U)
      try {
        U.focus({
          preventScroll: !0,
        });
      } catch {}
  }
  (s.addEventListener("click", (U) => {
    const T = U.target.closest("button");
    if (!T || !s.contains(T)) return;
    if ((context.events.emit("ui:click", {}), T.dataset.q)) {
      ((n.quality = T.dataset.q), v("quality"), g(), saveSettings(n));
      return;
    }
    if (T.dataset.tab) {
      z(T.dataset.tab);
      return;
    }
    const D = T.dataset.act;
    D === "settings"
      ? w("settings")
      : D === "controls"
        ? w("controls")
        : D === "close-panel"
          ? S()
          : D === "invert"
            ? ((n.invertY = !n.invertY), v("invertY"), g(), saveSettings(n))
            : D === "view"
              ? ((n.view = n.view === "third" ? "first" : "third"),
                v("view"),
                g(),
                saveSettings(n))
              : D === "fullscreen"
              ? M()
              : D && e[D] && e[D](U);
  }),
    s.addEventListener("mouseover", (U) => {
      const T = U.target.closest("button");
      T &&
        U.relatedTarget &&
        !T.contains(U.relatedTarget) &&
        context.events.emit("ui:hover", {});
    }),
    s.addEventListener("keydown", (U) => {
      if (
        (U.code === "Escape" &&
          !a.hidden &&
          (S(), U.stopPropagation(), U.preventDefault()),
        U.code === "Tab" && !a.hidden)
      ) {
        const T = [...a.querySelectorAll("button, input")].filter(
          (G) => G.offsetParent !== null,
        );
        if (!T.length) return;
        const D = T[0],
          C = T[T.length - 1];
        U.shiftKey && document.activeElement === D
          ? (C.focus(), U.preventDefault())
          : !U.shiftKey &&
            document.activeElement === C &&
            (D.focus(), U.preventDefault());
      }
    }));
  context.events.on("player:view", ({ third: U }) => {
    const T = U ? "third" : "first";
    T !== n.view && ((n.view = T), saveSettings(n), g());
  });
  const O = (U) => (
      (U = Math.max(0, Math.floor(U))),
      String(Math.floor(U / 60)).padStart(2, "0") +
        ":" +
        String(U % 60).padStart(2, "0")
    ),
    q = {
      root: s,
      settings: n,
      fmtTime: O,
      get screen() {
        return p;
      },
      get panelOpen() {
        return !a.hidden;
      },
      closePanel: S,
      show(U) {
        U !== p &&
          ((p = U),
          (s.dataset.screen = U),
          S(),
          s.classList.toggle("open", U !== "none"),
          U !== "none"
            ? (g(), setTimeout(H, 30))
            : document.activeElement &&
              s.contains(document.activeElement) &&
              document.activeElement.blur());
      },
      locationCard(U) {
        l.classList.toggle("on", !!U);
      },
      setLookMode(U) {
        c("lookmode").textContent = U || "";
      },
      setDead({ time: U, relays: T, total: D }) {
        ((c("dead-time").textContent = O(U)),
          (c("dead-relays").textContent = `${T}/${D}`));
      },
      setDebrief({ time: U, accuracy: T, kills: D, retries: C, rating: G }) {
        ((c("time").textContent = O(U)),
          (c("acc").textContent =
            T == null ? "\u2014" : Math.round(T * 100) + "%"),
          (c("kills").textContent = String(D)),
          (c("retries").textContent = String(C)),
          (c("rating").textContent = G));
      },
      applySettings: v,
    };
  return (g(), q);
}

export {
  createMenus,
  loadSettings,
  saveSettings,
  SETTINGS_KEY,
  DEFAULT_SETTINGS,
  QUALITY_NAMES,
  KEYBOARD_CONTROLS_HTML,
  TOUCH_CONTROLS_HTML,
};
