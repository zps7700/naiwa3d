// 临时：线上页卡在 0% 时，报告启动进度与资源加载耗时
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
      return;
    }
    if (m.method === "Runtime.consoleAPICalled") {
      const a = (m.params.args || []).map((x) => x.value ?? x.description ?? x.type).join(" ");
      console.log("[c]", String(a).slice(0, 200));
    }
    if (m.method === "Runtime.exceptionThrown") {
      const e = m.params.exceptionDetails;
      console.log("[exc]", (e.exception && (e.exception.description || e.exception.value)) || e.text);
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
    if (r.exceptionDetails) console.log("EXC", JSON.stringify(r.exceptionDetails).slice(0, 200));
    return r.result && r.result.value;
  };

  await send("Runtime.enable");
  await send("Page.enable");
  await send("Page.navigate", { url });
  for (let i = 0; i < 12; i++) {
    await sleep(5000);
    console.log(
      i,
      await evaluate(`JSON.stringify({
        pct: (document.getElementById("boot-percent")||{}).textContent,
        msg: (document.getElementById("boot-msg")||{}).textContent,
        hidden: document.hidden,
        ready: !!window.__ready,
        frames: window.__frames || 0,
        G: typeof window.__G
      })`),
    );
  }
  console.log(
    "res:",
    await evaluate(`JSON.stringify(performance.getEntriesByType("resource").filter(e => /\\.(glb|js|css|mp3|ogg|woff2)$/.test(e.name)).map(e => ({ n: e.name.split("/").pop(), d: Math.round(e.duration), s: e.transferSize, sz: e.decodedBodySize })))`),
  );
  const s = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(out, Buffer.from(s.data, "base64"));
  ws.close();
  process.exit(0);
})().catch((e) => {
  console.error("FAIL:", e.message);
  process.exit(1);
});
