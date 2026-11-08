// 临时：用真实 GPU（非无头）检查角色渲染 + 打印 WebGL 渲染器
import fs from "node:fs";
import http from "node:http";
import { WebSocket } from "ws";

const [url, outPrefix] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = process.env.CDPPORT || "9223";

function getJson(u) {
  return new Promise((res, rej) => {
    http.get(u, (r) => {
      let d = "";
      r.on("data", (c) => (d += c));
      r.on("end", () => res(JSON.parse(d)));
    }).on("error", rej);
  });
}

(async () => {
  const list = await getJson(`http://127.0.0.1:${port}/json`);
  const page = list.find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
  await new Promise((res, rej) => {
    ws.once("open", res);
    ws.once("error", rej);
  });
  let seq = 0;
  const pending = new Map();
  ws.on("message", (d) => {
    const m = JSON.parse(d);
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (e) => {
    const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) console.log("EXC", JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result && r.result.value;
  };
  const shot = async (name) => {
    const s = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(outPrefix.replace(/\.png$/, "") + "-" + name, Buffer.from(s.data, "base64"));
    console.log("saved", name);
  };

  await send("Page.enable");
  await send("Page.navigate", { url });
  for (let i = 0; i < 300; i++) {
    await sleep(500);
    if (await evaluate(`!!(window.__ready && window.__G && window.__G.game && __G.game.state === "playing")`)) break;
  }
  console.log("state:", await evaluate(`JSON.stringify({ ready: !!window.__ready, st: window.__G && __G.game && __G.game.state })`));
  console.log(
    "renderer:",
    await evaluate(`(() => {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl2") || c.getContext("webgl");
      const d = gl && gl.getExtension("WEBGL_debug_renderer_info");
      return gl ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) + " | " + gl.getParameter(d.UNMASKED_VENDOR_WEBGL) : "no-webgl";
    })()`),
  );
  console.log("quality:", await evaluate(`JSON.stringify(__G.quality)`));

  // 第三人称 + 前方噜噜
  await evaluate(`(() => {
    const G = window.__G, p = G.player;
    p.invulnerable = true;
    G.enemies.clear();
    p.setView(1);
    const V = (x, y, z) => new G.THREE.Vector3(x, y, z);
    const f = V(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), r = V(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
    const hp = p.pos.clone().addScaledVector(f, 7).addScaledVector(r, 1.2); hp.y = p.pos.y;
    const h = G.enemies.spawn("hound", hp, { passive: true, yaw: Math.atan2(p.pos.x - hp.x, p.pos.z - hp.z) + Math.PI });
    if (h) { h.pos.copy(hp); h.wantYaw = h.yaw; }
    return true;
  })()`);
  await sleep(2200);
  await shot("tp.png");

  console.log(
    "mats:",
    await evaluate(`(() => {
      const G = window.__G, out = [];
      G.scene.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) {
          if (!m) continue;
          if (m.type === "MeshPhysicalMaterial" || m.type === "MeshStandardMaterial") {
            if (!m.map) continue;
            out.push({ mesh: o.name, type: m.type, t: m.transparent, o: m.opacity, dw: m.depthWrite, side: m.side,
              metal: m.metalness, rough: m.roughness, spec: m.specularColor ? m.specularColor.toArray() : null,
              env: m.envMapIntensity, vis: o.visible });
          }
        }
      });
      return JSON.stringify(out);
    })()`),
  );

  // 第一人称
  await evaluate(`(window.__G.player.setView(0), true)`);
  await sleep(1500);
  await shot("fp.png");
  ws.close();
  process.exit(0);
})().catch((e) => {
  console.error("FAIL:", e.message);
  process.exit(1);
});
