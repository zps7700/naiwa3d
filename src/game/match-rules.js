// 比赛规则常量（前后端共用，纯数据，无 DOM / three 依赖）。
// CF 风格：10 分钟限时、灯塔发放特殊武器、击杀得分 / 被击杀扣分、最高分获胜。
export const MATCH_SECONDS = 600;
export const TOWER_COUNT = 3;

// 三座灯塔各自的奖励：按点亮顺序固定对应，不随机，便于玩家记忆。
export const TOWER_REWARDS = [
  {
    key: "grenade",
    name: "榴弹炮",
    short: "GL",
    desc: "范围爆炸 · 一发清场",
    color: 0xffab52,
    css: "#ffab52",
  },
  {
    key: "laser",
    name: "激光炮",
    short: "LS",
    desc: "高能光束 · 瞬发贯穿",
    color: 0x67e8ff,
    css: "#67e8ff",
  },
  {
    key: "armor",
    name: "抗伤护甲",
    short: "AR",
    desc: "吸收伤害 · 减伤 45%",
    color: 0x9dff9a,
    css: "#9dff9a",
  },
];

export const SCORE = {
  kill: 100,
  headshot: 40,
  botKill: 40,
  specialKill: 30,
  death: -60,
  tower: 300,
  win: 500,
};

export function rewardForTower(i) {
  return TOWER_REWARDS[((i % TOWER_REWARDS.length) + TOWER_REWARDS.length) %
    TOWER_REWARDS.length];
}

export function fmtClock(sec) {
  const s = Math.max(0, Math.floor(+sec || 0));
  return (
    String(Math.floor(s / 60)).padStart(2, "0") +
    ":" +
    String(s % 60).padStart(2, "0")
  );
}

// 按得分排名（得分相同 → 击杀多 → 死亡少 → 名称）。
export function rankPlayers(list) {
  return [...(list || [])].sort(
    (a, b) =>
      (b.score || 0) - (a.score || 0) ||
      (b.kills || 0) - (a.kills || 0) ||
      (a.deaths || 0) - (b.deaths || 0) ||
      String(a.name || "").localeCompare(String(b.name || "")),
  );
}

export function gradeOf(score, kills, deaths) {
  const v = (score || 0) + (kills || 0) * 20 - (deaths || 0) * 15;
  return v >= 1400
    ? { rank: "S", label: "战场统治者" }
    : v >= 900
      ? { rank: "A", label: "精英突击手" }
      : v >= 500
        ? { rank: "B", label: "熟练射手" }
        : v >= 200
          ? { rank: "C", label: "合格队员" }
          : { rank: "D", label: "新兵" };
}
