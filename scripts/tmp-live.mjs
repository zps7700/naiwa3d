// 临时：抓线上页面的控制台错误与网络失败
import http from "node:http";
import { WebSocket } from "ws";

const [url] = process.argv.slice(2);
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
      console.log("[console." + m.params.type + "]", String(a).slice(0, 300));
    }
    if (m.method === "Runtime.exceptionThrown") {
      const e = m.params.exceptionDetails;
      console.log("[exception]", (e.exception && (e.exception.description || e.exception.value)) || e.text);
    }
    if (m.method === "Network.loadingFailed") {
      console.log("[net-fail]", m.params.errorText, m.params.type, m.params.blockedReason || "");
    }
    if (m.method === "Network.responseReceived") {
      const r = m.params.response;
      if (r.status >= 400) console.log("[http " + r.status + "]", r.url.slice(0, 160));
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  await send("Runtime.enable");
  await send("Network.enable");
  await send("Page.enable");
  await send("Page.navigate", { url });
  await sleep(20000);
  const r = await send("Runtime.evaluate", {
    expression: `JSON.stringify({ ready: !!window.__ready, G: typeof window.__G, frames: window.__frames || 0, progress: (document.querySelector('[data-progress]')||{}).textContent || "" })`,
    returnByValue: true,
  });
  console.log("state:", r.result && r.result.value);
  ws.close();
  process.exit(0);
})().catch((e) => {
  console.error("FAIL:", e.message);
  process.exit(1);
});
