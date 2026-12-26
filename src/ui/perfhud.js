// On-screen frame stats: enabled via ?stats=1 or toggled live with F8.
export function createPerfHud(context) {
  const params = context.params || {};
  let visible = !!(params.stats || params.stats === "1");
  let el = null;

  function ensureEl() {
    if (el) return el;
    el = document.createElement("div");
    el.id = "perfhud";
    el.style.cssText = [
      "position:fixed",
      "left:10px",
      "top:10px",
      "z-index:9999",
      "padding:6px 9px",
      "font:12px/1.45 ui-monospace,Menlo,Consolas,monospace",
      "color:#d8e2ea",
      "background:rgba(6,10,14,.68)",
      "border:1px solid rgba(140,170,200,.28)",
      "border-radius:5px",
      "letter-spacing:.02em",
      "white-space:pre",
      "pointer-events:none",
    ].join(";");
    document.body.appendChild(el);
    return el;
  }

  let frames = 0;
  let acc = 0;
  let worst = 0;
  let lightCount = 0;
  let sweep = 0;

  function toggle(force) {
    visible = typeof force === "boolean" ? force : !visible;
    if (visible) {
      ensureEl().style.display = "block";
      scanLights();
      frames = 0;
      acc = 0;
      worst = 0;
    } else if (el) {
      el.style.display = "none";
    }
  }

  function onKey(e) {
    if (e.code === "F8") {
      e.preventDefault();
      toggle();
    }
  }
  window.addEventListener("keydown", onKey);
  if (visible) ensureEl();

  function update(dt) {
    if (!visible) return;
    const ms = dt * 1000;
    frames++;
    sweep++;
    acc += ms;
    if (ms > worst) worst = ms;
    // refresh on a cadence rather than every frame: a DOM write per frame is
    // free on fast hardware and misery on slow hardware
    if (frames < 6) return;
    if (sweep > 240) {
      sweep = 0;
      scanLights();
    }

    const avg = acc / frames;
    const st = context.render && context.render.stats ? context.render.stats() : null;
    const info = context.render.renderer?.info;
    const calls = st ? st.calls : info ? info.render.calls : 0;
    const tris = Math.round((st ? st.tris : info ? info.render.triangles : 0) / 1000);
    const pool = context.lanternPool;
    const phase = context.daycycle?.phase || "night";

    ensureEl().textContent =
      `${(1000 / avg).toFixed(0)} fps  ${avg.toFixed(1)} ms  peak ${worst.toFixed(0)}\n` +
      `draws ${calls}  tris ${tris}k  lights ${lightCount}${pool ? ` (+${pool.count} pooled)` : ""}\n` +
      `quality ${context.quality?.name || "?"}  ${phase}  [F8]`;

    frames = 0;
    acc = 0;
    worst = 0;
  }

  function scanLights() {
    let n = 0;
    context.render.scene.traverse((o) => {
      if (o.isLight && o.isPointLight && !o.userData?.pooled) n++;
    });
    lightCount = n;
  }
  if (visible) scanLights();

  return {
    get el() {
      return el;
    },
    update,
    scanLights,
    toggle,
    dispose() {
      window.removeEventListener("keydown", onKey);
    },
  };
}
