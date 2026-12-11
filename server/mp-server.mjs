// 联机房间服务器：WebSocket 房间 + HTTP 数据接口（排行榜 / 最近对局 / 运行状态）。
// 开发模式配合 `npm run dev` 使用；打包后单端口运行用 `npm run lan`。
import http from "node:http";
import { WebSocketServer } from "ws";
import { attachRoomServer, lanAddresses } from "./rooms.mjs";
import { leaderboard, recentMatches, recordMatch, stats } from "./store.mjs";

const PORT = +(process.env.PORT || 8765);

function json(res, body, code = 200) {
  const text = JSON.stringify(body);
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Content-Length": Buffer.byteLength(text),
  });
  res.end(text);
}

const server = http.createServer((req, res) => {
  let url;
  try {
    url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  } catch {
    return json(res, { error: "bad request" }, 400);
  }
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,OPTIONS",
    });
    return res.end();
  }
  if (req.method !== "GET") return json(res, { error: "method not allowed" }, 405);

  const limit = Number(url.searchParams.get("limit") || 10);
  switch (url.pathname) {
    case "/api/health":
      return json(res, { ok: true, uptime: Math.round(process.uptime()), port: PORT });
    case "/api/stats":
      return json(res, stats());
    case "/api/leaderboard":
      return json(res, { updatedAt: Date.now(), rows: leaderboard(limit) });
    case "/api/matches":
      return json(res, { updatedAt: Date.now(), rows: recentMatches(limit) });
    default:
      return json(
        res,
        {
          error: "not found",
          endpoints: ["/api/health", "/api/stats", "/api/leaderboard", "/api/matches"],
        },
        404,
      );
  }
});

const wss = new WebSocketServer({ server });
// 每局结束写入磁盘：对局记录 + 玩家累计战绩，供排行榜接口读取。
attachRoomServer(wss, { onFinish: recordMatch });

server.listen(PORT, () => {
  const addrs = lanAddresses();
  console.log(`[saltline-mp] room server on port ${PORT}`);
  console.log(`[saltline-mp] LAN addresses: ${addrs.length ? addrs.join(", ") : "(none found)"}`);
  console.log(`[saltline-mp] data api: /api/leaderboard · /api/matches · /api/stats`);
  console.log(`[saltline-mp] players open the game at http://<host-ip>:5173 and join with a room code`);
});
