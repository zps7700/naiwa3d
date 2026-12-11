// 对局数据持久化：零依赖 JSON 存储，供排行榜与统计接口读取。
// 写入采用「临时文件 + 重命名」的原子替换，避免进程中断留下半截文件。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.NAIWA_DATA_DIR || path.join(here, "..", "data");
const MATCH_FILE = path.join(DATA_DIR, "matches.json");
const PLAYER_FILE = path.join(DATA_DIR, "players.json");

const MAX_MATCHES = 500;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(file, value) {
  ensureDir();
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), "utf8");
  fs.renameSync(tmp, file);
}

function emptyPlayers() {
  return {};
}

// 一局的原始记录：房间、胜者、原因、各家分数/击杀/死亡、时间。
export function recordMatch(result) {
  if (!result || !result.scores) return null;
  const at = Number(result.at) || Date.now();
  const record = {
    at,
    room: String(result.room || ""),
    winner: result.winner == null ? "" : String(result.winner),
    winnerName: String(result.winnerName || ""),
    reason: String(result.reason || "time"),
    players: Object.keys(result.scores).map((id) => ({
      id: String(id),
      name: String((result.names && result.names[id]) || id),
      score: Number(result.scores[id]) || 0,
      kills: Number((result.kills && result.kills[id]) || 0),
      deaths: Number((result.deaths && result.deaths[id]) || 0),
    })),
  };

  const matches = readJson(MATCH_FILE, []);
  matches.push(record);
  while (matches.length > MAX_MATCHES) matches.shift();
  writeJson(MATCH_FILE, matches);

  const players = readJson(PLAYER_FILE, emptyPlayers());
  for (const p of record.players) {
    const key = p.name || p.id;
    const row = players[key] || { name: key, score: 0, kills: 0, deaths: 0, matches: 0, wins: 0 };
    row.score += p.score;
    row.kills += p.kills;
    row.deaths += p.deaths;
    row.matches += 1;
    if (record.winner && String(record.winner) === p.id) row.wins += 1;
    row.lastPlayed = at;
    players[key] = row;
  }
  writeJson(PLAYER_FILE, players);
  return record;
}

// 排行榜：总分优先，其次击杀，再其次胜场。
export function leaderboard(limit = 10) {
  const players = readJson(PLAYER_FILE, emptyPlayers());
  return Object.values(players)
    .sort((a, b) => b.score - a.score || b.kills - a.kills || b.wins - a.wins)
    .slice(0, Math.max(1, Math.min(100, limit | 0)))
    .map((row, i) => ({ rank: i + 1, ...row }));
}

export function recentMatches(limit = 10) {
  const matches = readJson(MATCH_FILE, []);
  return matches.slice(-Math.max(1, Math.min(50, limit | 0))).reverse();
}

export function stats() {
  const matches = readJson(MATCH_FILE, []);
  const players = readJson(PLAYER_FILE, emptyPlayers());
  return {
    matches: matches.length,
    players: Object.keys(players).length,
    lastMatchAt: matches.length ? matches[matches.length - 1].at : null,
  };
}
