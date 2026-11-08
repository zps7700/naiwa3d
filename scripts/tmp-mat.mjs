// 临时：对比角色材质“金属度/粗糙度”修正前后的观感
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
    fs.writeFileSync(outPrefix + "-" + name, Buffer.from(s.data, "base64"));
    console.log("saved", name);
  };

  await send("Page.enable");
  await send("Page.navigate", { url });
  for (let i = 0; i < 120; i++) {
    await sleep(500);
    if (await evaluate(`!!(window.__ready && __G.game && __G.game.state === "playing")`)) break;
  }

  await evaluate(`(() => {
    const G = window.__G, p = G.player;
    p.invulnerable = true;
    G.enemies.clear();
    p.setView(1);
    const V = (x, y, z) => new G.THREE.Vector3(x, y, z);
    const f = V(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), r = V(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
    const hp = p.pos.clone().addScaledVector(f, 6).addScaledVector(r, 1.4); hp.y = p.pos.y;
    const h = G.enemies.spawn("hound", hp, { passive: true, yaw: Math.atan2(p.pos.x - hp.x, p.pos.z - hp.z) });
    if (h) { h.pos.copy(hp); h.wantYaw = h.yaw; }
    return true;
  })()`);
  await sleep(2200);
  await shot("before.png");

  // 采样贴图 R 通道（金属度贴图）判断实际金属度
  console.log(
    "metal-sample:",
    await evaluate(`(() => {
      const out = [];
      __G.scene.traverse((o) => {
        if (!o.isMesh || o.name !== "node_0") return;
        const m = o.material;
        if (!m || !m.metalnessMap || !m.metalnessMap.image) return;
        const img = m.metalnessMap.image;
        const c = document.createElement("canvas");
        c.width = c.height = 8;
        const g = c.getContext("2d");
        g.drawImage(img, 0, 0, 8, 8);
        const d = g.getImageData(0, 0, 8, 8).data;
        let r = 0, gg = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; n++; }
        out.push({ w: img.width, h: img.height, metalR: Math.round(r / n), roughG: Math.round(gg / n), mf: m.metalness, rf: m.roughness });
      });
      return JSON.stringify(out);
    })()`),
  );

  // 修正：去掉金属度，改成哑光漆面
  await evaluate(`(() => {
    let n = 0;
    __G.scene.traverse((o) => {
      if (!o.isMesh || o.name !== "node_0") return;
      const m = o.material;
      if (!m) return;
      m.metalness = 0.06;
      m.roughness = 0.82;
      m.metalnessMap = null;
      m.envMapIntensity = 0.35;
      m.transparent = false;
      m.opacity = 1;
      m.depthWrite = true;
      m.needsUpdate = true;
      n++;
    });
    return "patched " + n;
  })()`);
  await sleep(1200);
  await shot("after.png");
  ws.close();
  process.exit(0);
})().catch((e) => {
  console.error("FAIL:", e.message);
  process.exit(1);
});
