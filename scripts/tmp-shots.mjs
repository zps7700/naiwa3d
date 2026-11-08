// 临时：为投稿页拍游戏截图（第二版：清场、噜噜面向镜头）
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { WebSocket } from "ws";

const [url, outDir] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = process.env.CDPPORT || "9223";
fs.mkdirSync(outDir, { recursive: true });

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
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) console.log("EXC", JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result && r.result.value;
  };
  const shot = async (name) => {
    const s = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outDir, name), Buffer.from(s.data, "base64"));
    console.log("saved", name);
  };

  await send("Page.enable");
  await send("Page.navigate", { url });
  for (let i = 0; i < 120; i++) {
    await sleep(500);
    if (await evaluate(`!!(window.__ready && window.__G && window.__G.game && __G.game.state === "playing")`)) break;
  }
  console.log("ready");

  await evaluate(`(() => {
    const G = window.__G;
    G.player.invulnerable = true;
    window.__V = (x, y, z) => new G.THREE.Vector3(x, y, z);
    window.__dir = (yaw) => __V(-Math.sin(yaw), 0, -Math.cos(yaw));
    window.__right = (yaw) => __V(Math.cos(yaw), 0, -Math.sin(yaw));
    window.__clean = (on) => { document.getElementById("ui").style.display = on ? "none" : ""; };
    window.__sweep = () => {
      G.enemies.clear();
      const a = G.allies && G.allies.list && G.allies.list[0];
      if (a) a.mover.pos.set(G.player.pos.x + 60, G.player.pos.y, G.player.pos.z + 60);
    };
    window.__hound = (pos, faceTo) => G.enemies.spawn("hound", pos, { passive: true, yaw: Math.atan2(faceTo.x - pos.x, faceTo.z - pos.z) });
    return true;
  })()`);

  const p0 = await evaluate(`JSON.stringify({ pos: [__G.player.pos.x, __G.player.pos.y, __G.player.pos.z], yaw: __G.player.yaw })`);
  console.log("player", p0);

  // ---- 1) 第一人称交战（含 HUD）
  await evaluate(`(() => {
    const p = __G.player;
    __sweep();
    p.setView(0);
    p.yaw = -1.5707963267948966;
    const f = __dir(p.yaw), r = __right(p.yaw);
    const a = p.pos.clone().addScaledVector(f, 9.5).addScaledVector(r, -2.2);
    const b = p.pos.clone().addScaledVector(f, 13.5).addScaledVector(r, 2.0);
    const g = p.pos.clone().addScaledVector(f, 15).addScaledVector(r, -5.5);
    __hound(a, p.pos);
    __hound(b, p.pos);
    g.y = p.pos.y + 5.5;
    __G.enemies.spawn("gull", g, { passive: true, hover: 5.5, patrolRadius: 1.2, yaw: 0.8 });
    return true;
  })()`);
  await sleep(2400);
  await shot("01-first-person.png");

  // ---- 2) 第三人称（默认 boom，含 HUD）
  await evaluate(`(() => { __G.player.setView(1); return true; })()`);
  await sleep(1700);
  await shot("02-third-person.png");

  // ---- 3) 奶蛙 + 噜噜 合影（干净画面）
  await evaluate(`(() => {
    const p = __G.player;
    __sweep();
    __clean(true);
    p.yaw = -1.5707963267948966 + Math.PI;      // 面向镜头
    const D = __dir(p.yaw), R = __right(p.yaw);
    const cam = p.pos.clone().addScaledVector(D, 3.9).addScaledVector(R, 0.85); cam.y = p.pos.y + 1.45;
    const look = p.pos.clone(); look.y = p.pos.y + 0.92;
    __setShot({ cam: cam.x + "," + cam.y + "," + cam.z + "," + look.x + "," + look.y + "," + look.z, fov: 44 });
    const h = p.pos.clone().addScaledVector(D, 2.15).addScaledVector(R, -1.15);
    h.y = p.pos.y;
    __hound(h, cam);
    const g = p.pos.clone().addScaledVector(D, 9).addScaledVector(R, -4); g.y = p.pos.y + 5;
    __G.enemies.spawn("gull", g, { passive: true, hover: 5, patrolRadius: 1.5, yaw: 0.9 });
    return true;
  })()`);
  await sleep(2000);
  await shot("03-hero.png");

  // ---- 4) 港口全景（第三人称背影 + 噜噜）
  await evaluate(`(() => {
    const p = __G.player;
    __sweep();
    __setShot({ cam: "" });
    p.yaw = -1.5707963267948966;
    const f = __dir(p.yaw), r = __right(p.yaw);
    const cam = p.pos.clone().addScaledVector(f, -5.0).addScaledVector(r, -2.8); cam.y = p.pos.y + 3.3;
    const look = p.pos.clone().addScaledVector(f, 7); look.y = p.pos.y + 1.0;
    __setShot({ cam: cam.x + "," + cam.y + "," + cam.z + "," + look.x + "," + look.y + "," + look.z, fov: 62 });
    const a = p.pos.clone().addScaledVector(f, 6).addScaledVector(r, 1.6);
    const b = p.pos.clone().addScaledVector(f, 10).addScaledVector(r, -2.4);
    a.y = b.y = p.pos.y;
    __hound(a, cam);
    __hound(b, cam);
    return true;
  })()`);
  await sleep(1800);
  await shot("04-wide.png");

  // ---- 5) 友军 + 敌军标识
  await evaluate(`(() => {
    const p = __G.player;
    __sweep();
    __setShot({ cam: "" });
    p.setView(1);
    p.yaw = -1.5707963267948966 + Math.PI;
    const D = __dir(p.yaw), R = __right(p.yaw);
    const cam = p.pos.clone().addScaledVector(D, 5.2).addScaledVector(R, 1.6); cam.y = p.pos.y + 2.3;
    const look = p.pos.clone(); look.y = p.pos.y + 1.0;
    __setShot({ cam: cam.x + "," + cam.y + "," + cam.z + "," + look.x + "," + look.y + "," + look.z, fov: 52 });
    const a = __G.allies && __G.allies.list && __G.allies.list[0];
    if (a) { a.mover.pos.set(p.pos.x - 1.9, p.pos.y, p.pos.z + 1.3); a.mover.yaw = Math.atan2(cam.x - a.mover.pos.x, cam.z - a.mover.pos.z); }
    const h = p.pos.clone().addScaledVector(D, 3.4).addScaledVector(R, -2.6); h.y = p.pos.y;
    __hound(h, cam);
    return true;
  })()`);
  await sleep(1500);
  await shot("05-allies.png");

  await evaluate(`(() => { __setShot({ cam: "" }); __clean(false); __G.player.setView(0); return true; })()`);
  await sleep(300);
  ws.close();
  process.exit(0);
})().catch((e) => {
  console.error("FAIL:", e.message);
  process.exit(1);
});
