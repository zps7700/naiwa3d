// 统一比赛状态：单机与联机共用的 10 分钟计时、得分、灯塔奖励与结算数据。
// 联机时分数以服务端广播为准（applyServerState），本地只管计时与特殊武器。
import {
  MATCH_SECONDS,
  TOWER_COUNT,
  SCORE,
  rewardForTower,
  fmtClock,
  rankPlayers,
  gradeOf,
} from "./match-rules.js";

export function createMatchState(context) {
  let mode = "solo",
    running = !1,
    timeLeft = MATCH_SECONDS,
    elapsed = 0,
    score = 0,
    kills = 0,
    deaths = 0,
    headshots = 0,
    shots = 0,
    hits = 0,
    towers = new Array(TOWER_COUNT).fill(null),
    rewards = [],
    over = !1,
    result = null,
    lastClock = -1;

  const myId = () => (context.mp && context.mp.myId) || "local";

  function reset(nextMode) {
    ((mode = nextMode || "solo"),
      (running = !1),
      (timeLeft = MATCH_SECONDS),
      (elapsed = 0),
      (score = 0),
      (kills = 0),
      (deaths = 0),
      (headshots = 0),
      (shots = 0),
      (hits = 0),
      (towers = new Array(TOWER_COUNT).fill(null)),
      (rewards = []),
      (over = !1),
      (result = null),
      (lastClock = -1));
    try {
      context.special && context.special.reset && context.special.reset();
    } catch {}
    emit();
  }

  function start(nextMode) {
    reset(nextMode);
    running = !0;
    context.events.emit("match:start", { mode });
  }

  function emit() {
    context.events.emit("match:state", snapshot());
  }

  function snapshot() {
    return {
      mode,
      running,
      over,
      timeLeft,
      elapsed,
      clock: fmtClock(timeLeft),
      score,
      kills,
      deaths,
      headshots,
      towers: [...towers],
      litCount: towers.filter(Boolean).length,
      rewards: [...rewards],
      accuracy: shots > 0 ? hits / shots : null,
    };
  }

  // 点亮灯塔：全局只能一次；返回该塔对应的特殊武器奖励。
  function lightTower(i, ownerId, ownerName) {
    const n = ((+i % TOWER_COUNT) + TOWER_COUNT) % TOWER_COUNT;
    if (towers[n]) return null;
    const reward = rewardForTower(n);
    towers[n] = { owner: ownerId || myId(), name: ownerName || "我", reward: reward.key };
    (rewards.push({ tower: n, ...reward }),
      (score += SCORE.tower),
      context.events.emit("match:tower", {
        index: n,
        owner: towers[n],
        reward,
        score,
      }),
      emit());
    return reward;
  }

  function grantReward(key, ownerId) {
    // 只有点亮者本人获得特殊武器；联机由服务端广播后在此判断 id。
    const self = !ownerId || ownerId === myId();
    if (self && context.special && context.special.grant)
      context.special.grant(key);
    context.events.emit("match:reward", { key, self });
  }

  function addKill(kind = "player", head = !1) {
    const base =
      kind === "bot" ? SCORE.botKill : kind === "special" ? SCORE.specialKill : SCORE.kill;
    ((kills += 1),
      head && (headshots += 1),
      (score += base + (head ? SCORE.headshot : 0)),
      emit());
  }

  function addScore(v) {
    score += Math.round(+v || 0);
    emit();
  }

  function addDeath() {
    ((deaths += 1), (score += SCORE.death), emit());
  }

  function addShot(hit) {
    ((shots += 1), hit && (hits += 1));
  }

  // 只记 K/D 次数、不重复加分：分数由 score.js（单机）/ 服务端（联机）统一维护。
  function noteKill(head) {
    ((kills += 1), head && (headshots += 1), emit());
  }

  function noteDeath() {
    ((deaths += 1), emit());
  }

  function update(dt) {
    if (!running || over) return;
    ((timeLeft = Math.max(0, timeLeft - dt)), (elapsed += dt));
    const c = Math.ceil(timeLeft);
    c !== lastClock &&
      ((lastClock = c), context.events.emit("match:clock", { left: timeLeft, clock: fmtClock(timeLeft) }));
    if (timeLeft <= 0) finish("time");
  }

  function finish(reason, extra) {
    if (over) return result;
    ((over = !0), (running = !1));
    const acc = shots > 0 ? hits / shots : null;
    result = {
      ...snapshot(),
      reason: reason || "time",
      grade: gradeOf(score, kills, deaths),
      accuracy: acc,
      ...(extra || {}),
    };
    context.events.emit("match:over", result);
    return result;
  }

  // 联机：用服务端权威分数覆盖本地分数（不覆盖计时与灯塔奖励）。
  function applyServerState(s) {
    if (!s) return;
    score = +s.score || 0;
    kills = +s.kills || 0;
    deaths = +s.deaths || 0;
    towers = (s.towers || towers).slice(0, TOWER_COUNT);
    while (towers.length < TOWER_COUNT) towers.push(null);
    emit();
  }

  function standings(players) {
    return rankPlayers(players);
  }

  return {
    reset,
    start,
    update,
    finish,
    lightTower,
    grantReward,
    addKill,
    addScore,
    addDeath,
    addShot,
    noteKill,
    noteDeath,
    applyServerState,
    standings,
    get state() {
      return snapshot();
    },
    get result() {
      return result;
    },
    get over() {
      return over;
    },
    get mode() {
      return mode;
    },
    set mode(v) {
      mode = v;
    },
    set timeLeft(v) {
      timeLeft = v;
    },
    fmtClock,
  };
}
