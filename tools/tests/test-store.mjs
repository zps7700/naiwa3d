// 存储层单元测试：排行榜排序、累计战绩与统计口径。
// 用临时目录隔离，不污染真实 data/。
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "naiwa-store-"));
process.env.NAIWA_DATA_DIR = tmp;

const { recordMatch, leaderboard, recentMatches, stats } = await import("../../server/store.mjs");

function reset() {
  for (const f of ["matches.json", "players.json"]) {
    const p = path.join(tmp, f);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
}

reset();

// 1. 一场两人对局：胜者加分、胜场 +1
const first = recordMatch({
  room: "T1",
  winner: "p1",
  winnerName: "奶蛙甲",
  reason: "kills",
  scores: { p1: 12, p2: 7 },
  kills: { p1: 12, p2: 7 },
  deaths: { p1: 3, p2: 9 },
  names: { p1: "奶蛙甲", p2: "噜噜乙" },
  at: 1000,
});
assert.equal(first.players.length, 2, "应写入两名玩家");
assert.equal(stats().matches, 1, "对局数应为 1");

let board = leaderboard(10);
assert.equal(board[0].name, "奶蛙甲", "总分高者排第一");
assert.equal(board[0].wins, 1, "胜者胜场为 1");
assert.equal(board[1].wins, 0, "败者胜场为 0");
assert.equal(board[0].rank, 1, "rank 从 1 开始");

// 2. 第二场：总分累计，排序随累计分变化
recordMatch({
  room: "T2",
  winner: "p2",
  winnerName: "噜噜乙",
  reason: "time",
  scores: { p1: 1, p2: 20 },
  kills: { p1: 1, p2: 20 },
  deaths: { p1: 6, p2: 1 },
  names: { p1: "奶蛙甲", p2: "噜噜乙" },
  at: 2000,
});
board = leaderboard(10);
assert.equal(board[0].name, "噜噜乙", "累计分反超后应排第一");
assert.equal(board[0].score, 27, "总分应累计");
assert.equal(board[0].wins, 1, "第二场胜者胜场 +1");

// 3. 最近对局倒序
const recent = recentMatches(5);
assert.equal(recent.length, 2, "应返回两场");
assert.equal(recent[0].at, 2000, "最近一场在最前");

// 4. 缺字段不崩、不写入
assert.equal(recordMatch(null), null, "空结果应忽略");
assert.equal(recordMatch({ room: "T3" }), null, "缺 scores 应忽略");
assert.equal(stats().matches, 2, "非法输入不应改变对局数");

// 5. 排行榜 limit 边界
assert.ok(leaderboard(1).length <= 1, "limit 生效");
assert.ok(leaderboard(0).length >= 1, "limit 最小为 1");

fs.rmSync(tmp, { recursive: true, force: true });
console.log("[test-store] 通过：排序、累计、胜场、倒序、非法输入、limit 边界");
