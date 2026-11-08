// 临时：只重拍封面用主视觉（奶蛙正面 + 噜噜并排）
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { WebSocket } from "ws";

const [url, out] = process.argv.slice(2);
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

  await send("Page.enable");
  await send("Page.navigate", { url });
  for (let i = 0; i < 120; i++) {
    await sleep(500);
    if (await evaluate(`!!(window.__ready && __G.game && __G.game.state === "playing")`)) break;
  }
  console.log("ready");

  await evaluate(`(() => {
    const G = window.__G, p = G.player;
    p.invulnerable = true;
    p.setView(1);
    G.enemies.clear();
    const a = G.allies && G.allies.list && G.allies.list[0];
    if (a) a.mover.pos.set(p.pos.x + 70, p.pos.y, p.pos.z + 70);
    document.getElementById("ui").style.display = "none";
    return true;
  })()`);
  await sleep(900);

  const info = await evaluate(`(() => {
    const G = window.__G, p = G.player;
    const V = (x, y, z) => new G.THREE.Vector3(x, y, z);
    p.yaw = -1.5707963 + Math.PI + 0.22;
    const D = V(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), R = V(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
    const cam = p.pos.clone().addScaledVector(D, 4.7).addScaledVector(R, -0.55); cam.y = p.pos.y + 1.6;
    const look = p.pos.clone().addScaledVector(R, -0.35); look.y = p.pos.y + 0.95;
    __setShot({ cam: cam.x + "," + cam.y + "," + cam.z + "," + look.x + "," + look.y + "," + look.z, fov: 40 });
    const hp = p.pos.clone().addScaledVector(D, 2.5).addScaledVector(R, -1.85); hp.y = p.pos.y;
    const h = G.enemies.spawn("hound", hp, { passive: true });
    if (h) {
      h.pos.copy(hp);
      h.yaw = Math.atan2(cam.x - hp.x, cam.z - hp.z) + Math.PI;
      h.wantYaw = h.yaw;
      h.scan = 0;
      h.speed = 0;
    }
    return JSON.stringify({ cam: [cam.x, cam.y, cam.z], h: [hp.x, hp.y, hp.z], has: !!h });
  })()`);
  console.log("stage", info);
  await sleep(1400);
  const s = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(out, Buffer.from(s.data, "base64"));
  console.log("saved", out);
  ws.close();
  process.exit(0);
})().catch((e) => {
  console.error("FAIL:", e.message);
  process.exit(1);
});
