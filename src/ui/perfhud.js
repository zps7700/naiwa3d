// On-screen frame stats, opt-in with ?stats=1.
//
// The sandbox renders through a software rasteriser, so whoever is looking at
// the game on real hardware needs their own readout: fps, frame time, draw
// calls, triangles and live lights, sampled once every 30 frames.
export function createPerfHud(context) {
  const params = context.params || {};
  if (!params.stats && params.stats !== "1") return null;

  const el = document.createElement("div");
  el.id = "perfhud";
  el.style.cssText = [
    "position:fixed",
    "left:10px",
    "top:10px",
    "z-index:9999",
    "padding:6px 9px",
    "font:12px/1.45 ui-monospace,Menlo,Consolas,monospace",
    "color:#d8e2ea",
    "background:rgba(6,10,14,.62)",
    "border:1px solid rgba(140,170,200,.25)",
    "border-radius:5px",
    "letter-spacing:.02em",
    "white-space:pre",
    "pointer-events:none",
  ].join(";");
  document.body.appendChild(el);

  let frames = 0;
  let acc = 0;
  let worst = 0;
  let lightCount = 0;
  let sweep = 0;

  function update(dt) {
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
    const info = context.render.renderer?.info;
    const calls = info ? info.render.calls : 0;
    const tris = info ? Math.round(info.render.triangles / 1000) : 0;
    const pool = context.lanternPool;

    el.textContent =
      `${(1000 / avg).toFixed(0)} fps  ${avg.toFixed(1)} ms  peak ${worst.toFixed(0)}\n` +
      `draws ${calls}  tris ${tris}k  lights ${lightCount}${pool ? ` (+${pool.count} pooled)` : ""}\n` +
      `quality ${context.quality?.name || "?"}  ${context.daycycle?.name || "night"}`;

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
  scanLights();

  return { el, update, scanLights };
}
