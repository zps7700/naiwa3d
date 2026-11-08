// 临时：验证高画质运动模糊是否让角色看起来透明（走动中截图）
import fs from "node:fs";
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
  console.log("ready", await evaluate(`JSON.stringify(__G.quality)`));

  // 摆一只噜噜在正前方，第三人称
  await evaluate(`(() => {
    const G = window.__G, p = G.player;
    p.invulnerable = true;
    G.enemies.clear();
    p.setView(1);
    const V = (x, y, z) => new G.THREE.Vector3(x, y, z);
    const f = V(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), r = V(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
    const hp = p.pos.clone().addScaledVector(f, 9).addScaledVector(r, 1.0); hp.y = p.pos.y;
    const h = G.enemies.spawn("hound", hp, { passive: true, yaw: Math.atan2(p.pos.x - hp.x, p.pos.z - hp.z) + Math.PI });
    if (h) { h.pos.copy(hp); h.wantYaw = h.yaw; }
    return true;
  })()`);
  await sleep(1800);
  let s = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(out.replace(".png", "-still.png"), Buffer.from(s.data, "base64"));

  // 开始平滑前进，让运动模糊生效
  await evaluate(`(() => {
    const G = window.__G, p = G.player;
    window.__stop = false;
    const f = () => new G.THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    const step = () => {
      if (window.__stop) return;
      p.pos.addScaledVector(f(), 0.05);
      requestAnimationFrame(step);
    };
    step();
    return true;
  })()`);
  await sleep(700);
  s = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(out, Buffer.from(s.data, "base64"));
  await evaluate(`(window.__stop = true, true)`);
  console.log("saved", out);
  ws.close();
  process.exit(0);
})().catch((e) => {
  console.error("FAIL:", e.message);
  process.exit(1);
});
