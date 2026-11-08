// 临时：记录启动各阶段耗时（每 400ms 采样启动页进度）
import http from "node:http";
import { WebSocket } from "ws";

const url = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = process.env.CDPPORT || "9280";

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
  await new Promise((res, rej) => { ws.once("open", res); ws.once("error", rej); });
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
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    return r.result && r.result.value;
  };

  await send("Page.enable");
  await send("Page.navigate", { url });
  const t0 = Date.now();
  let last = "";
  for (let i = 0; i < 300; i++) {
    await sleep(400);
    const s = await evaluate(`(() => { const p = document.getElementById("boot-percent"), m = document.getElementById("boot-msg"); return (p?p.textContent:"?") + "|" + (m?m.textContent:"?") + "|" + (window.__ready ? "ready" : "-") + "|" + (window.__G && window.__G.game ? __G.game.state : "-"); })()`);
    if (s && s !== last) {
      console.log(String(Date.now() - t0).padStart(6), "ms", s);
      last = s;
    }
    if (s && s.endsWith("|ready|playing")) break;
  }
  const res = await evaluate(`JSON.stringify(performance.getEntriesByType("resource").filter(r => /glb|fps-assets/.test(r.name)).map(r => [r.name.split("/").pop(), Math.round(r.startTime), Math.round(r.duration)]))`);
  console.log("resources", res);
  ws.close();
  process.exit(0);
})().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
