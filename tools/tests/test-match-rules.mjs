// 比赛规则单测：校验计分常量、灯塔奖励循环、计时格式化、排行榜排序与评级边界。
import assert from "node:assert/strict";
import {
  MATCH_SECONDS,
  TOWER_COUNT,
  TOWER_REWARDS,
  SCORE,
  rewardForTower,
  fmtClock,
  rankPlayers,
  gradeOf,
} from "../../src/game/match-rules.js";

assert.equal(MATCH_SECONDS, 600);
assert.equal(TOWER_COUNT, 3);
assert.equal(TOWER_REWARDS.length, 3);
assert.ok(SCORE.kill > 0 && SCORE.death < 0 && SCORE.tower > 0);

// 奖励循环（含越界与负索引）
assert.equal(rewardForTower(0).key, "grenade");
assert.equal(rewardForTower(1).key, "laser");
assert.equal(rewardForTower(2).key, "armor");
assert.equal(rewardForTower(3).key, "grenade");
assert.equal(rewardForTower(-1).key, "armor");

// 计时格式化边界
assert.equal(fmtClock(0), "00:00");
assert.equal(fmtClock(59.9), "00:59");
assert.equal(fmtClock(600), "10:00");
assert.equal(fmtClock(-12), "00:00");
assert.equal(fmtClock(NaN), "00:00");

// 排行榜排序：不修改原数组，同分比击杀 → 阵亡 → 名称
const raw = [
  { name: "乙", score: 400, kills: 3, deaths: 1 },
  { name: "甲", score: 400, kills: 3, deaths: 0 },
  { name: "丙", score: 400, kills: 4, deaths: 2 },
  { name: "丁", score: 700, kills: 5, deaths: 0 },
];
const ranked = rankPlayers(raw);
assert.notEqual(ranked, raw);
assert.deepEqual(
  ranked.map((p) => p.name),
  ["丁", "丙", "甲", "乙"],
);
assert.deepEqual(rankPlayers([]), []);

// 评级边界：S / A / B / C / D
assert.equal(gradeOf(1400, 0, 0).rank, "S");
assert.equal(gradeOf(900, 0, 0).rank, "A");
assert.equal(gradeOf(500, 0, 0).rank, "B");
assert.equal(gradeOf(200, 0, 0).rank, "C");
assert.equal(gradeOf(100, 0, 5).rank, "D");

console.log("[test-match-rules] 通过：奖励循环、计时边界、排行多级排序与 S-D 评级");
