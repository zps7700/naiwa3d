// Saltline LAN multiplayer room logic — transport agnostic.
// Attach to any `ws` WebSocketServer: relay-only, authoritative for room
// membership, scoring and win condition. Game simulation stays on clients.
//
// 规则（CF 风格，2 人对战为主）：双方从相隔很远的两个基地出发 →
// 10 秒准备 → 回到各自原位 → 3 秒无敌 → 10 分钟内击杀得分、被击杀扣分、
// 点亮灯塔获得特殊武器（不结束比赛）→ 时间到得分最高者获胜。
// 灯塔只有真人玩家可点亮，且每座全局只能点亮一次。
import os from "os";
import {
  MATCH_SECONDS,
  TOWER_COUNT,
  SCORE,
  rewardForTower,
  rankPlayers,
} from "../src/game/match-rules.js";

const KILL_TARGET = 15;
// A lobby is silent by design: clients only talk when something changes. The
// timeout must therefore be well above the heartbeat interval, otherwise
// everyone gets swept out of the room while waiting for the host to start.
const PLAYER_TIMEOUT = 45_000;
const HEARTBEAT_MS = 10_000;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_PLAYERS = 8;
const MIN_PLAYERS = 2;
const DEFAULT_SEED = 4207;
const BOTS_PER_SIDE = 1;

export function attachRoomServer(wss, opts = {}) {
  const killTarget = opts.killTarget || KILL_TARGET;
  const maxPlayers = opts.maxPlayers || MAX_PLAYERS;
  const minPlayers = opts.minPlayers || MIN_PLAYERS;
  const towerCount = opts.towerCount || TOWER_COUNT;
  const matchSeconds = opts.matchSeconds || MATCH_SECONDS;
  const botsPerSide = opts.botsPerSide == null ? BOTS_PER_SIDE : opts.botsPerSide;
  // Relay log: every host/join attempt shows up here, which is the fastest way
  // to tell "the client never reached the server" from "the server said no".
  const log = opts.log === false ? () => {} : opts.log || (() => {});
  const rooms = new Map(); // code -> room
  let nextId = 1;

  function makeCode() {
    for (;;) {
      let c = "";
      for (let i = 0; i < 4; i++)
        c += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      if (!rooms.has(c)) return c;
    }
  }

  const roomOf = (ws) => (ws.roomCode ? rooms.get(ws.roomCode) : null);

  function send(ws, msg) {
    if (ws.readyState === 1) {
      try {
        ws.send(JSON.stringify(msg));
      } catch {}
    }
  }

  function broadcast(room, msg, exceptWs = null) {
    const data = JSON.stringify(msg);
    for (const p of room.players.values())
      if (p.ws !== exceptWs && p.ws.readyState === 1) {
        try {
          p.ws.send(data);
        } catch {}
      }
  }

  function playerList(room) {
    return [...room.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      host: p.isHost,
      score: room.points[p.id] || 0,
      kills: room.kills[p.id] || 0,
      deaths: room.deaths[p.id] || 0,
    }));
  }

  const namesMap = (room) => {
    const out = {};
    for (const p of room.players.values()) out[p.id] = p.name;
    return out;
  };

  function pushRoomState(room) {
    broadcast(room, {
      t: "room",
      players: playerList(room),
      phase: room.phase,
      seed: room.seed,
      max: maxPlayers,
      min: minPlayers,
      targetKills: room.targetKills,
      towerCount,
      matchSeconds,
    });
  }

  function towerCounts(room) {
    const out = {};
    for (const id of room.towers || []) if (id) out[id] = (out[id] || 0) + 1;
    return out;
  }

  function finish(room, winnerId, reason) {
    if (!room || room.phase === "over") return;
    room.phase = "over";
    const winner = room.players.get(String(winnerId));
    const standings = ranking(room);
    broadcast(room, {
      t: "over",
      winner: winnerId == null ? "" : String(winnerId),
      winnerName: winner ? winner.name : "平局",
      reason: reason || "time",
      scores: { ...room.points },
      kills: { ...room.kills },
      deaths: { ...room.deaths },
      names: namesMap(room),
      towers: [...(room.towers || [])],
      counts: towerCounts(room),
      standings,
    });
    // 落盘：由上层注入的 onFinish（见 mp-server.mjs）写入对局与战绩存储。
    try {
      if (typeof opts.onFinish === "function")
        opts.onFinish({
          room: room.code,
          winner: winnerId == null ? "" : String(winnerId),
          winnerName: winner ? winner.name : "",
          reason: reason || "time",
          scores: { ...room.points },
          kills: { ...room.kills },
          deaths: { ...room.deaths },
          names: namesMap(room),
          at: Date.now(),
        });
    } catch (err) {
      console.warn("[mp] persist match failed:", err && err.message);
    }
  }

  // 按得分排名；分数相同 → 击杀多 → 死亡少。
  function ranking(room) {
    return rankPlayers(
      [...room.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        score: room.points[p.id] || 0,
        kills: room.kills[p.id] || 0,
        deaths: room.deaths[p.id] || 0,
      })),
    );
  }

  function topScorer(room) {
    const r = ranking(room);
    return r.length ? r[0].id : null;
  }

  function joinRoom(ws, room, asHost) {
    ws.roomCode = room.code;
    ws.isHost = asHost;
    ws.seed = room.seed;
    room.players.set(ws.id, { id: ws.id, name: ws.name, ws, isHost: asHost });
    if (room.deaths[ws.id] == null) room.deaths[ws.id] = 0;
    if (room.kills[ws.id] == null) room.kills[ws.id] = 0;
    if (room.points[ws.id] == null) room.points[ws.id] = 0;
    send(ws, {
      t: "joined",
      id: ws.id,
      room: room.code,
      host: asHost,
      seed: room.seed,
      max: maxPlayers,
      min: minPlayers,
      targetKills: room.targetKills,
      towerCount,
      matchSeconds,
    });
    pushRoomState(room);
  }

  // Treat absent seeds as the default so older clients still match a default room.
  function readSeed(raw) {
    const n = +raw;
    return Number.isFinite(n) ? Math.abs(Math.trunc(n)) : DEFAULT_SEED;
  }

  wss.on("connection", (ws, req) => {
    ws.id = String(nextId++);
    ws.roomCode = null;
    ws.name = "Breacher";
    ws.isHost = false;
    ws.alive = true;
    ws.lastSeen = Date.now();
    const ip = String((req && req.socket && req.socket.remoteAddress) || "?")
      .replace("::ffff:", "")
      .replace("::1", "localhost");
    log(`+ #${ws.id} connected from ${ip}`);

    // Browsers answer protocol-level pings automatically, even when the tab is
    // backgrounded and its JS timers are throttled — so this is what keeps a
    // quiet lobby alive.
    ws.on("pong", () => {
      ws.lastSeen = Date.now();
    });

    ws.on("message", (raw) => {
      let m;
      try {
        m = JSON.parse(String(raw));
      } catch {
        return;
      }
      ws.lastSeen = Date.now();
      const room = roomOf(ws);

      switch (m.t) {
        case "ping":
          return send(ws, { t: "pong", n: m.n });

        case "host": {
          if (typeof m.name === "string" && m.name.trim())
            ws.name = m.name.trim().slice(0, 16);
          const code = makeCode();
          const r = {
            code,
            phase: "lobby",
            targetKills: killTarget,
            seed: readSeed(m.seed),
            players: new Map(),
            scores: {},
            points: {},
            kills: {},
            deaths: {},
            towers: new Array(towerCount).fill(null),
          };
          rooms.set(code, r);
          log(`  host #${ws.id} "${ws.name}" -> room ${code} (seed ${r.seed})`);
          return joinRoom(ws, r, true);
        }

        case "join": {
          if (typeof m.name === "string" && m.name.trim())
            ws.name = m.name.trim().slice(0, 16);
          const r = rooms.get(String(m.code || "").toUpperCase());
          if (!r) {
            log(`  join #${ws.id} "${ws.name}" code=${m.code} -> not found`);
            return send(ws, { t: "error", msg: "Room not found" });
          }
          if (r.phase !== "lobby" && r.phase !== "over") {
            log(`  join #${ws.id} "${ws.name}" ${r.code} -> match in progress`);
            return send(ws, { t: "error", msg: "Match in progress" });
          }
          const already = r.players.has(ws.id);
          if (!already && r.players.size >= maxPlayers) {
            log(`  join #${ws.id} "${ws.name}" ${r.code} -> full`);
            return send(ws, {
              t: "error",
              msg: `Room is full (${maxPlayers} players max)`,
            });
          }
          const seed = readSeed(m.seed);
          if (seed !== r.seed) {
            log(
              `  join #${ws.id} "${ws.name}" ${r.code} -> seed mismatch (client ${seed}, room ${r.seed})`,
            );
            return send(ws, {
              t: "error",
              code: "seed",
              seed: r.seed,
              msg: `Map mismatch \u2014 rejoin with seed ${r.seed}`,
            });
          }
          log(
            `  join #${ws.id} "${ws.name}" ${r.code} -> ok (${r.players.size + (already ? 0 : 1)}/${maxPlayers})`,
          );
          return joinRoom(ws, r, !!(already && ws.isHost));
        }

        case "start": {
          if (!room || !ws.isHost || room.phase !== "lobby") return;
          if (room.players.size < minPlayers)
            return send(ws, {
              t: "error",
              msg: `Need at least ${minPlayers} players to start`,
            });
          room.phase = "match";
          room.scores = {};
          room.points = {};
          room.kills = {};
          room.deaths = {};
          room.towers = new Array(towerCount).fill(null);
          room.matchStart = Date.now();
          const humans = [...room.players.keys()];
          for (const p of room.players.values()) {
            room.scores[p.id] = 0;
            room.points[p.id] = 0;
            room.kills[p.id] = 0;
            room.deaths[p.id] = 0;
            p.ws.alive = true;
          }
          // 真人按入房顺序分到两端；每边补少量 AI 陪练，让场上不止两只奶蛙。
          // 陪练只是氛围/靶子，不参与灯塔归属与胜负计分。
          const sides = {};
          humans.forEach((id, i) => (sides[id] = i % 2));
          const bots = [];
          for (let i = 0; i < botsPerSide; i++)
            for (let side = 0; side < 2 && bots.length < humans.length * botsPerSide; side++)
              bots.push({
                id: `bot:${room.code}:${i}:${side}`,
                name: `奶蛙-${bots.length + 1}`,
                side,
              });
          log(
            `  start ${room.code} with ${humans.length} players + ${bots.length} escorts (${towerCount} towers / ${matchSeconds}s)`,
          );
          return broadcast(room, {
            t: "begin",
            order: humans,
            names: namesMap(room),
            sides,
            bots,
            towerCount,
            matchSeconds,
            targetKills: room.targetKills,
            seed: room.seed,
            max: maxPlayers,
            min: minPlayers,
          });
        }

        case "state":
          if (!room) return;
          ws.state = m.s;
          ws.alive = !!(m.s && m.s[7]);
          return broadcast(room, { t: "s", i: ws.id, s: m.s }, ws);

        case "shot":
          if (!room) return;
          return broadcast(room, { t: "shot", i: ws.id, o: m.o, e: m.e }, ws);

        case "hit": {
          if (!room) return;
          const target = room.players.get(String(m.target));
          if (!target) return;
          return send(target.ws, {
            t: "dmg",
            from: ws.id,
            fromName: ws.name,
            dmg: Math.max(1, Math.min(120, +m.dmg || 28)),
            head: !!m.head,
          });
        }

        case "kill": {
          if (!room || room.phase !== "match") return;
          const killerId = String(m.killer || "");
          const killer = room.players.get(killerId);
          if (!killer || killerId === ws.id) return;
          // 击杀得分 / 被击杀扣分；爆头额外加分。
          const gain = SCORE.kill + (m.head ? SCORE.headshot : 0);
          room.kills[killerId] = (room.kills[killerId] || 0) + 1;
          room.deaths[ws.id] = (room.deaths[ws.id] || 0) + 1;
          room.points[killerId] = (room.points[killerId] || 0) + gain;
          room.points[ws.id] = (room.points[ws.id] || 0) + SCORE.death;
          broadcast(room, {
            t: "score",
            scores: { ...room.points },
            kills: { ...room.kills },
            deaths: { ...room.deaths },
            names: namesMap(room),
            gain,
            feed: { k: killer.name, v: ws.name, head: !!m.head },
          });
          return;
        }

        // 灯塔被点亮：不结束比赛，只记归属、加分、给点亮者发放对应特殊武器。
        // 每座灯塔全局只能点亮一次；只有真人玩家（ws.id 在 players 中）可点亮。
        case "tower": {
          if (!room || room.phase !== "match") return;
          if (!room.players.has(ws.id)) return; // AI 陪练不具备点亮资格
          const i = +m.i;
          if (!Number.isInteger(i) || i < 0 || i >= towerCount) return;
          if (!room.towers) room.towers = new Array(towerCount).fill(null);
          if (room.towers[i]) return; // 已被点亮过，只能一次
          room.towers[i] = ws.id;
          const reward = rewardForTower(i);
          room.points[ws.id] = (room.points[ws.id] || 0) + SCORE.tower;
          const counts = towerCounts(room);
          broadcast(room, {
            t: "tower",
            owners: [...room.towers],
            counts,
            scores: { ...room.points },
            names: namesMap(room),
            by: ws.id,
            i,
            reward: reward.key,
            rewardName: reward.name,
          });
          log(`  tower ${i + 1} in ${room.code} -> #${ws.id} (+${reward.name})`);
          return;
        }

        // 10 分钟到：得分最高者获胜。
        case "timeup": {
          if (!room || room.phase !== "match") return;
          log(`  timeup ${room.code}`);
          return finish(room, topScorer(room), "time");
        }

        case "back": {
          if (!room || !ws.isHost) return;
          room.phase = "lobby";
          room.scores = {};
          room.points = {};
          room.kills = {};
          room.deaths = {};
          room.towers = new Array(towerCount).fill(null);
          broadcast(room, { t: "lobby" });
          return pushRoomState(room);
        }
      }
    });

    ws.on("close", () => {
      const room = roomOf(ws);
      log(
        `- #${ws.id} "${ws.name}" disconnected${room ? ` from ${room.code}` : ""}`,
      );
      if (!room) return;
      room.players.delete(ws.id);
      delete room.scores[ws.id];
      delete room.points[ws.id];
      delete room.kills[ws.id];
      delete room.deaths[ws.id];
      // 灯塔归还中立，避免退场玩家仍占着塔
      room.towers = (room.towers || []).map((id) => (id === ws.id ? null : id));
      if (!room.players.size) {
        rooms.delete(room.code);
        return;
      }
      if (ws.isHost) {
        const next = room.players.values().next().value;
        if (next) {
          next.isHost = true;
          send(next.ws, { t: "host-promoted" });
          if (room.phase === "match") {
            room.phase = "lobby";
            broadcast(room, { t: "lobby" });
          }
        }
      }
      // 比赛中只剩一人 → 按当前得分判定最后胜者
      if (room.phase === "match" && room.players.size === 1)
        finish(room, topScorer(room), "laststand");
      pushRoomState(room);
    });
  });

  // keep idle lobby connections alive with protocol pings
  const heartbeat = setInterval(() => {
    for (const room of rooms.values())
      for (const p of room.players.values())
        try {
          p.ws.ping();
        } catch {}
  }, HEARTBEAT_MS);
  heartbeat.unref?.();

  // prune idle players
  const prune = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) {
      let changed = false;
      for (const [id, p] of room.players)
        if (now - p.ws.lastSeen > PLAYER_TIMEOUT) {
          log(
            `  timeout #${id} "${p.name}" in ${code} (idle ${Math.round((now - p.ws.lastSeen) / 1000)}s)`,
          );
          room.players.delete(id);
          delete room.scores[id];
          delete room.points[id];
          delete room.kills[id];
          delete room.deaths[id];
          room.towers = (room.towers || []).map((o) => (o === id ? null : o));
          try {
            p.ws.terminate();
          } catch {}
          changed = true;
        }
      if (!room.players.size) rooms.delete(code);
      else if (changed) pushRoomState(room);
    }
  }, 5000);
  prune.unref?.();

  return { rooms, killTarget, towerCount, matchSeconds };
}

export function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces()))
    for (const n of list || [])
      if (n.family === "IPv4" && !n.internal) out.push(n.address);
  return out;
}
