// 临时：VibeHub 投稿素材（游戏截图 + 封面合成）
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { WebSocket } from "ws";

const mode = process.argv[2];
const arg1 = process.argv[3];
const arg2 = process.argv[4];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = process.env.CDPPORT || "9263";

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
  const shot = async (file) => {
    const s = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(file, Buffer.from(s.data, "base64"));
    console.log("saved", path.basename(file));
  };

  const big = mode !== "capture";
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: big ? 1920 : 1280, height: big ? 1080 : 720, deviceScaleFactor: 1, mobile: false });

  if (mode === "cover") {
    await send("Page.navigate", { url: arg1 });
    await sleep(2500);
    await shot(arg2);
    ws.close();
    process.exit(0);
  }

  fs.mkdirSync(arg2, { recursive: true });
  await send("Page.navigate", { url: arg1 });
  for (let i = 0; i < 200; i++) {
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
    window.__hound = (pos, faceTo, r = 0.35) => G.enemies.spawn("hound", pos, { passive: true, patrolRadius: r, yaw: Math.atan2(faceTo.x - pos.x, faceTo.z - pos.z) });
    window.__cam = (pos, look, fov) => __setShot({ cam: [pos.x,pos.y,pos.z,look.x,look.y,look.z].join(","), fov: fov });
    return true;
  })()`);

  // A) 封面主视觉：奶蛙 + 噜噜 近景同框（干净画面，无 HUD）
  // 先切第三人称并等一帧，让 boom 距离算出来，否则身体不渲染。
  await evaluate(`(() => { __sweep(); __clean(true); __G.player.setView(1); return true; })()`);
  await sleep(1600);
  await evaluate(`(() => {
    const p = __G.player;
    p.yaw = Math.PI / 2 + Math.PI;
    const D = __dir(p.yaw), R = __right(p.yaw);
    const cam = p.pos.clone().addScaledVector(D, 3.0).addScaledVector(R, 0.35);
    cam.y = p.pos.y + 1.26;
    const look = p.pos.clone().addScaledVector(D, 0.1); look.y = p.pos.y + 0.92;
    __cam(cam, look, 40);
    const h1 = p.pos.clone().addScaledVector(D, -0.15).addScaledVector(R, -1.05); h1.y = p.pos.y;
    __hound(h1, cam);
    const h2 = p.pos.clone().addScaledVector(D, 4.6).addScaledVector(R, -2.4); h2.y = p.pos.y;
    __hound(h2, cam);
    // 封面里不要浮空的血条/名称牌
    for (const e of __G.enemies.list) if (e.tag && e.tag.sprite) e.tag.sprite.scale.set(0.001, 0.001, 0.001);
    return true;
  })()`);
  await sleep(2200);
  await shot(path.join(arg2, "cover-src.png"));
  if (big) {
    ws.close();
    process.exit(0);
  }

  // B) 第三人称交战（HUD 全开）
  await evaluate(`(() => {
    const p = __G.player;
    __sweep(); __clean(false); __setShot({ cam: "" });
    p.setView(1);
    p.yaw = -Math.PI / 2;
    const f = __dir(p.yaw), r = __right(p.yaw);
    __hound(p.pos.clone().addScaledVector(f, 5.6).addScaledVector(r, -1.5), p.pos);
    __hound(p.pos.clone().addScaledVector(f, 10.5).addScaledVector(r, 2.2), p.pos);
    const g = p.pos.clone().addScaledVector(f, 9).addScaledVector(r, -4.5); g.y = p.pos.y + 4.6;
    __G.enemies.spawn("gull", g, { passive: true, hover: 4.6, patrolRadius: 1.4, yaw: 0.9 });
    return true;
  })()`);
  await sleep(2400);
  await shot(path.join(arg2, "01-battle-third.png"));

  // C) 第一人称近战
  await evaluate(`(() => {
    const p = __G.player;
    __sweep(); __clean(false); __setShot({ cam: "" });
    p.setView(0);
    p.yaw = -Math.PI / 2;
    const f = __dir(p.yaw), r = __right(p.yaw);
    __hound(p.pos.clone().addScaledVector(f, 4.4).addScaledVector(r, -0.8), p.pos);
    __hound(p.pos.clone().addScaledVector(f, 7.2).addScaledVector(r, 2.2), p.pos);
    return true;
  })()`);
  await sleep(2000);
  await shot(path.join(arg2, "02-battle-first.png"));

  // D) 噜噜军团压上来
  await evaluate(`(() => {
    const p = __G.player;
    __sweep(); __clean(false); __setShot({ cam: "" });
    p.setView(1);
    p.yaw = -Math.PI / 2;
    const f = __dir(p.yaw), r = __right(p.yaw);
    __hound(p.pos.clone().addScaledVector(f, 4.2).addScaledVector(r, -1.1), p.pos);
    __hound(p.pos.clone().addScaledVector(f, 6.4).addScaledVector(r, 1.9), p.pos);
    __hound(p.pos.clone().addScaledVector(f, 8.8).addScaledVector(r, -0.4), p.pos);
    return true;
  })()`);
  await sleep(2400);
  await shot(path.join(arg2, "03-squad.png"));

  // E) 全景空镜（码头 + 敌群）
  await evaluate(`(() => {
    const p = __G.player;
    __sweep();
    const f = __dir(p.yaw), r = __right(p.yaw);
    const cam = p.pos.clone().addScaledVector(f, -4.6).addScaledVector(r, -2.6); cam.y = p.pos.y + 3.1;
    const look = p.pos.clone().addScaledVector(f, 8); look.y = p.pos.y + 1.0;
    __cam(cam, look, 62);
    __hound(p.pos.clone().addScaledVector(f, 5.5).addScaledVector(r, 1.4), cam);
    __hound(p.pos.clone().addScaledVector(f, 9.5).addScaledVector(r, -2.6), cam);
    return true;
  })()`);
  await sleep(2000);
  await shot(path.join(arg2, "04-wide.png"));

  await evaluate(`(() => { __setShot({ cam: "" }); __clean(false); __G.player.setView(0); return true; })()`);
  await sleep(300);
  ws.close();
  process.exit(0);
})().catch((e) => {
  console.error("FAIL:", e.message);
  process.exit(1);
});
