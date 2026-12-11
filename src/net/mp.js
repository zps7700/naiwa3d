// LAN multiplayer orchestrator: lobby UI, match lifecycle, state sync,
// shooter-side hit detection, victim-authoritative damage, deathmatch scoring.
import {
  AdditiveBlending,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "../vendor/three-r180.js";
import { clamp } from "../core/math.js";
import { createNet, wsUrl } from "./net.js";
import { createAvatars } from "./avatars.js";
import {
  MATCH_SECONDS,
  TOWER_COUNT,
  fmtClock,
} from "../game/match-rules.js";

const KILL_TARGET = 15;
const MAX_PLAYERS = 8;
const MIN_PLAYERS = 2;
const STATE_HZ = 20;
const RESPAWN_SECONDS = 3;
const SPAWN_INVULN = 2;
const INTERP_DELAY = 0.12;
const DEFAULT_SEED = 4207;
const REJOIN_KEY = "saltline.mp.rejoin";
// 比赛规则：两端基地 → 10 秒准备 → 回原位 → 3 秒无敌 →
// 10 分钟击杀得分 / 被击杀扣分 / 点亮灯塔拿特殊武器 → 得分最高者获胜。
const PREP_SECONDS = 10;
const INVULN_SECONDS = 3;
const CAPTURE_SECONDS = 1.6;
const BOT_MAX_HP = 100;
const BOT_RESPAWN = 3;

const MP_STYLE = `
.menu[data-screen="mp"] [data-s="mp"],
.menu[data-screen="mp-result"] [data-s="mp-result"] { display: block; }
.m-card[data-s="mp"], .m-card[data-s="mp-result"] { width: min(480px, calc(100vw - var(--gl) - var(--gr))); }
.mp-wrap { width: 100%; max-width: 520px; box-sizing: border-box; }
.mp-row { display: flex; gap: 10px; margin: 10px 0; align-items: center; min-width: 0; }
.mp-row label { flex: 0 0 110px; font-size: 13px; letter-spacing: .08em; text-transform: uppercase; opacity: .75; }
.mp-row input { flex: 1 1 auto; min-width: 0; width: 100%; box-sizing: border-box; background: rgba(10,14,18,.8); border: 1px solid rgba(255,255,255,.22); color: #e8eef2; padding: 10px 12px; font: inherit; letter-spacing: .06em; }
.mp-row input.code { text-transform: uppercase; letter-spacing: .35em; font-weight: 700; }
.mp-status { min-height: 1.4em; font-size: 13px; opacity: .7; margin: 4px 0 10px; }
.mp-status.err { color: #ff9d7a; opacity: 1; }
.mp-code-big { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; border: 1px solid rgba(255,255,255,.14); padding: 10px 12px; margin: 6px 0 8px; box-sizing: border-box; }
.mp-code-big span { font-size: 12px; letter-spacing: .14em; text-transform: uppercase; opacity: .6; }
.mp-code-big b { font-size: 26px; letter-spacing: .28em; color: #ffc46b; font-weight: 700; }
.mp-roommeta { font-size: 12px; letter-spacing: .06em; opacity: .65; margin: 0 0 10px; }
.mp-players { border: 1px solid rgba(255,255,255,.14); margin: 8px 0 14px; max-height: 180px; overflow: auto; }
.mp-players .mp-p { display: flex; justify-content: space-between; gap: 10px; padding: 7px 12px; border-bottom: 1px solid rgba(255,255,255,.07); font-size: 14px; }
.mp-players .mp-p:last-child { border-bottom: none; }
.mp-players .mp-p b.host { color: #ffc46b; }
.mp-players .mp-p .kd { opacity: .6; font-size: 12px; white-space: nowrap; }
.mp-wrap .btn:disabled { opacity: .38; cursor: default; pointer-events: none; }
.mp-note { font-size: 13px; line-height: 1.5; opacity: .62; margin-top: 12px; }
.mp-board { position: absolute; top: calc(74px + var(--sab, 0px)); right: 18px; min-width: 230px; background: rgba(8,12,16,.62); border: 1px solid rgba(255,255,255,.12); padding: 8px 0; display: none; z-index: 5; pointer-events: none; backdrop-filter: blur(2px); }
.mp-board.on { display: block; }
.mp-board h4 { margin: 0 12px 6px; font-size: 11px; letter-spacing: .18em; text-transform: uppercase; opacity: .6; font-weight: 600; }
.mp-board .mp-b-head { display: flex; gap: 10px; padding: 0 12px 4px; font-size: 10px; letter-spacing: .16em; text-transform: uppercase; opacity: .45; }
.mp-board .mp-b-row { display: flex; gap: 10px; padding: 3px 12px; font-size: 13px; }
.mp-board .mp-b-row.me { background: rgba(255,255,255,.08); }
.mp-board .mp-b-row .n, .mp-board .mp-b-head .n { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-board .mp-b-row .k, .mp-board .mp-b-head .k { width: 30px; text-align: right; font-weight: 700; color: #ffc46b; }
.mp-board .mp-b-row .d, .mp-board .mp-b-head .d { width: 30px; text-align: right; opacity: .55; }
.mp-feed { position: absolute; top: calc(74px + var(--sab, 0px)); left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; gap: 4px; align-items: center; z-index: 5; pointer-events: none; }
.mp-feed .mp-f { background: rgba(8,12,16,.66); border: 1px solid rgba(255,255,255,.12); padding: 4px 12px; font-size: 13px; animation: mpFeed 4s forwards; }
.mp-feed .mp-f b { color: #ffc46b; }
.mp-feed .mp-f .v { opacity: .75; }
@keyframes mpFeed { 0% { opacity: 0; transform: translateY(-6px);} 8% { opacity: 1; transform: none;} 80% { opacity: 1;} 100% { opacity: 0; } }
body.mp-on .hud .h-relays { display: flex !important; }
body.mp-on .hud .h-relays span { opacity: .82; }
.mp-board .mp-b-head .t, .mp-board .mp-b-row .t { width: 30px; text-align: right; color: #6cf0a8; font-weight: 700; }
`;

function createMultiplayer(context) {
  const menus = context.game && context.game.menus;
  if (!menus) return null;

  const flow = context.game;
  const events = context.events;
  const V = (x, y, z) => new Vector3(x, y, z);

  // ---------- style + screens ----------
  const style = document.createElement("style");
  style.textContent = MP_STYLE;
  document.head.appendChild(style);

  const root = menus.root;
  const sec = document.createElement("section");
  sec.className = "m-screen m-card";
  sec.dataset.s = "mp";
  sec.setAttribute("aria-label", "多人联机");
  sec.innerHTML = `
    <div class="mp-wrap">
      <div class="m-k">局域网联机 · 自由混战</div>
      <h2 class="m-h">多人联机</h2>
      <div data-f="mp-idle">
        <div class="mp-row"><label for="mp-name">代号</label><input id="mp-name" maxlength="16" autocomplete="off"></div>
        <div class="mp-row"><label for="mp-code">房间号</label><input id="mp-code" class="code" maxlength="4" placeholder="XXXX" autocomplete="off"></div>
      </div>
      <div data-f="mp-room" hidden>
        <div class="mp-code-big"><span>房间号</span><b data-f="mp-code-big">----</b></div>
        <p class="mp-roommeta"><span data-f="mp-count">1 / ${MAX_PLAYERS}</span> · <span data-f="mp-target">先点亮 ${TOWER_COUNT} 座灯塔获胜</span> · <span data-f="mp-hostflag">你是房主</span></p>
        <div class="mp-players" data-f="mp-players"></div>
      </div>
      <p class="mp-status" data-f="mp-status"></p>
      <div class="m-actions col">
        <button class="btn primary" data-act="mp-host">创建房间</button>
        <button class="btn primary" data-act="mp-join">加入房间</button>
        <button class="btn primary" data-act="mp-start" hidden>开始比赛</button>
        <button class="btn" data-act="mp-leave-room" hidden>离开房间</button>
        <button class="btn" data-act="mp-leave">返回主页</button>
      </div>
      <p class="mp-note">一台电脑运行 <b>npm run lan</b>，其他人打开该地址即可。双方从相隔很远的两端基地出发：<b>10 秒准备</b> → 回到原位 → <b>3 秒无敌护盾</b> → 先点亮 ${TOWER_COUNT} 座灯塔获胜；${Math.round(MATCH_SECONDS / 60)} 分钟未分胜负则按存活/战况判定。每边另有 AI 陪练。</p>
    </div>`;
  root.appendChild(sec);

  const resSec = document.createElement("section");
  resSec.className = "m-screen m-card m-debrief";
  resSec.dataset.s = "mp-result";
  resSec.setAttribute("aria-label", "比赛结束");
  resSec.innerHTML = `
    <div class="mp-wrap">
      <div class="m-k">四号泊位 · 比赛结束</div>
      <h2 class="m-h" data-f="mp-winner">胜者：？</h2>
      <dl class="m-stats" data-f="mp-standings" style="display:block"></dl>
      <div class="m-actions col">
        <button class="btn primary" data-act="mp-again">返回大厅</button>
        <button class="btn" data-act="mp-quit">退出到主页</button>
      </div>
    </div>`;
  root.appendChild(resSec);

  // scoreboard + kill feed overlays
  const board = document.createElement("div");
  board.className = "mp-board";
  document.getElementById("ui").appendChild(board);
  const feed = document.createElement("div");
  feed.className = "mp-feed";
  document.getElementById("ui").appendChild(feed);

  const q = (sel) => sec.querySelector(sel);
  const nameInput = q("#mp-name");
  const codeInput = q("#mp-code");
  const statusEl = q('[data-f="mp-status"]');
  const playersEl = q('[data-f="mp-players"]');
  const idleEl = q('[data-f="mp-idle"]');
  const roomEl = q('[data-f="mp-room"]');
  const codeBigEl = q('[data-f="mp-code-big"]');
  const countEl = q('[data-f="mp-count"]');
  const targetEl = q('[data-f="mp-target"]');
  const hostFlagEl = q('[data-f="mp-hostflag"]');
  const btnHost = q('[data-act="mp-host"]');
  const btnJoin = q('[data-act="mp-join"]');
  const btnStart = q('[data-act="mp-start"]');
  const btnLeaveRoom = q('[data-act="mp-leave-room"]');

  try {
    nameInput.value =
      localStorage.getItem("saltline.mp.name") ||
      "Breacher-" + Math.floor(100 + Math.random() * 900);
  } catch {}

  // ---------- state ----------
  const net = createNet(onNet);
  const avatars = createAvatars(context);
  const mySeed = Number.isFinite(+context.seed)
    ? Math.abs(Math.trunc(+context.seed))
    : DEFAULT_SEED;
  let active = false; // MP subsystem engaged (controller installed)
  let inMatch = false;
  let myId = null;
  let myName = "";
  let isHost = false;
  let roomCode = "";
  // lobby | prep | invuln | playing | paused | dead | over
  let matchState = "lobby";
  let countdown = 0;
  let respawnT = 0;
  let invulnT = 0;
  let prepT = 0;
  let sendT = 0;
  let botT = 0;
  let boardT = 0;
  let matchClock = MATCH_SECONDS;
  let scores = {};
  let kills = {};
  let deaths = {};
  let names = {};
  let playerCount = 0;
  let roomMax = MAX_PLAYERS;
  let roomMin = MIN_PLAYERS;
  let targetKills = KILL_TARGET;
  let towerCount = TOWER_COUNT;
  let matchSeconds = MATCH_SECONDS;
  let sides = {};
  let mySide = 0;
  let bases = [];
  let towerPos = [];
  let towerOwners = [];
  let towerCounts = {};
  let towerGroup = null;
  let shield = null;
  let captureT = 0;
  let bots = [];
  let myBotKills = 0;
  let busy = false; // a connect/host/join request is in flight
  let lastHitBy = null;
  let matchStartTime = 0;
  let controller = null;
  let savedRestartLabel = null;

  const q2 = (sel, el) => (el || document).querySelector(sel);

  function setStatus(msg, isErr) {
    statusEl.textContent = msg || "";
    statusEl.classList.toggle("err", !!isErr);
  }

  // Single source of truth for what the lobby shows.
  function syncLobby() {
    const inRoom = !!roomCode;
    idleEl.hidden = inRoom;
    roomEl.hidden = !inRoom;
    btnHost.hidden = inRoom;
    btnJoin.hidden = inRoom;
    btnLeaveRoom.hidden = !inRoom;
    btnStart.hidden = !(inRoom && isHost);
    btnStart.disabled = playerCount < roomMin || busy;
    btnStart.textContent =
      playerCount < roomMin
        ? `至少需要 ${roomMin} 名玩家`
        : `开始比赛 (${playerCount})`;
    btnHost.disabled = busy;
    btnJoin.disabled = busy;
    btnLeaveRoom.disabled = busy;
    hostFlagEl.textContent = isHost ? "你是房主" : "等待房主";
    hostFlagEl.style.opacity = isHost ? ".8" : ".5";
    if (inRoom) {
      codeBigEl.textContent = roomCode;
      countEl.textContent = `${playerCount} / ${roomMax}`;
      targetEl.textContent = `先点亮 ${towerCount} 座灯塔获胜`;
    }
  }

  function renderPlayers(players) {
    playerCount = players ? players.length : 0;
    if (!players || !players.length) {
      playersEl.innerHTML = `<div class="mp-p"><b>等待玩家加入…</b><span class="kd">0 / ${roomMax}</span></div>`;
      syncLobby();
      return;
    }
    playersEl.innerHTML = players
      .map(
        (p) =>
          `<div class="mp-p"><b class="${p.host ? "host" : ""}">${escapeHtml(
            p.name,
          )}${p.host ? " \xB7 host" : ""}${p.id === myId ? " \xB7 you" : ""}</b><span class="kd">${p.kills || 0} K / ${p.deaths || 0} D</span></div>`,
      )
      .join("");
    syncLobby();
  }

  function escapeHtml(s) {
    return String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  }

  // ---------- net messages ----------
  function onNet(m) {
    switch (m.t) {
      case "joined":
        if (m.seed != null && m.seed !== mySeed) {
          reloadWithSeed(m.seed);
          return;
        }
        myId = m.id;
        isHost = !!m.host;
        roomCode = m.room;
        codeInput.value = m.room;
        roomMax = m.max || MAX_PLAYERS;
        roomMin = m.min || MIN_PLAYERS;
        targetKills = m.targetKills || KILL_TARGET;
        towerCount = m.towerCount || TOWER_COUNT;
        matchSeconds = m.matchSeconds || MATCH_SECONDS;
        busy = false;
        clearRejoin();
        setStatus(
          isHost
            ? "房间已创建 — 分享房间号，所有人到齐后开始。"
            : "已加入，等待房主开始比赛。",
          false,
        );
        syncLobby();
        break;
      case "room":
        if (m.seed != null && m.seed !== mySeed) {
          reloadWithSeed(m.seed);
          return;
        }
        if (m.max) roomMax = m.max;
        if (m.min) roomMin = m.min;
        if (m.targetKills) targetKills = m.targetKills;
        if (m.towerCount) towerCount = m.towerCount;
        if (m.matchSeconds) matchSeconds = m.matchSeconds;
        renderPlayers(m.players);
        if (m.phase === "match" && matchState === "lobby") {
          setStatus("Match in progress\u2026", false);
        }
        break;
      case "host-promoted":
        isHost = true;
        setStatus("You are now the host.", false);
        syncLobby();
        break;
      case "error":
        busy = false;
        if (m.code === "seed" && m.seed != null) {
          reloadWithSeed(m.seed);
          return;
        }
        setStatus(m.msg || "Error", true);
        syncLobby();
        break;
      case "begin":
        startMatch(m);
        break;
      case "s":
        avatars.snapshot(m.i, m.s);
        break;
      case "shot":
        onRemoteShot(m);
        break;
      case "dmg":
        onDamage(m);
        break;
      case "tower": {
        setTowerOwners(m.owners);
        towerCounts = m.counts || {};
        scores = m.scores || scores;
        names = m.names || names;
        // 匹配状态同步灯塔归属与得分（本地发放特殊武器给点亮者）。
        if (context.match) {
          context.match.lightTower(m.i, m.by, (m.names && m.names[m.by]) || "对手");
          context.match.applyServerState({ score: scores[myId] || 0, towers: m.owners });
        }
        if (m.by === myId && m.reward && context.special)
          context.special.grant(m.reward);
        context.hud.setRelays &&
          context.hud.setRelays((m.counts && m.counts[myId]) || 0, towerCount);
        context.hud.message &&
          context.hud.message(
            m.by === myId
              ? `灯塔 ${m.i + 1} 点亮 · 获得【${m.rewardName || "特殊武器"}】`
              : `${(m.names && m.names[m.by]) || "对手"} 点亮灯塔 ${m.i + 1} · 获得【${m.rewardName || "特殊武器"}】`,
            2.6,
          );
        m.reward &&
          context.events.emit("match:reward-hud", {
            reward: {
              key: m.reward,
              name: m.rewardName || "特殊武器",
              desc: "灯塔解锁 · 按 4 装备",
              css: m.reward === "armor" ? "#9dff9a" : m.reward === "laser" ? "#67e8ff" : "#ffab52",
            },
            tower: m.i,
          });
        renderBoard();
        break;
      }
      case "score":
        scores = m.scores || {};
        deaths = m.deaths || {};
        kills = m.kills || kills;
        names = m.names || {};
        if (context.match)
          context.match.applyServerState({
            score: scores[myId] || 0,
            kills: kills[myId] || 0,
            deaths: deaths[myId] || 0,
          });
        if (m.feed) addFeed(m.feed);
        renderBoard();
        break;
      case "over":
        endMatch(m);
        break;
      case "lobby":
        backToLobby();
        break;
      case "net:closed":
        busy = false;
        roomCode = "";
        if (!m.local && active && matchState !== "over") {
          leaveMatch(true);
          setStatus("Connection to room server lost.", true);
        }
        syncLobby();
        break;
    }
  }

  // ---------- lobby actions ----------
  function openLobby() {
    menus.show("mp");
    if (!roomCode) setStatus("");
    else setStatus(net.connected ? `In room ${roomCode}.` : "", false);
    syncLobby();
  }

  function withSeed(url, seed) {
    try {
      const u = new URL(url);
      u.searchParams.set("seed", String(seed));
      return u.toString();
    } catch {
      return url;
    }
  }

  function readRejoin() {
    try {
      const raw = sessionStorage.getItem(REJOIN_KEY);
      if (!raw) return null;
      sessionStorage.removeItem(REJOIN_KEY);
      const d = JSON.parse(raw);
      return d && d.code ? d : null;
    } catch {
      return null;
    }
  }

  function clearRejoin() {
    try {
      sessionStorage.removeItem(REJOIN_KEY);
    } catch {}
  }

  // The map is generated once at boot from the page seed, so the only reliable
  // way to match the room's seed is to reload this page with that seed and then
  // rejoin automatically.
  function reloadWithSeed(seed) {
    if (!Number.isFinite(+seed) || +seed === mySeed) return;
    try {
      sessionStorage.setItem(
        REJOIN_KEY,
        JSON.stringify({
          code: roomCode || (codeInput.value || "").trim().toUpperCase(),
          name: myName || nameInput.value,
        }),
      );
    } catch {}
    setStatus(
      `Map seed mismatch \u2014 reloading with seed ${seed}\u2026`,
      false,
    );
    location.replace(withSeed(location.href, seed));
  }

  function ensureName() {
    myName = (nameInput.value || "").trim().slice(0, 16) || "Breacher";
    try {
      localStorage.setItem("saltline.mp.name", myName);
    } catch {}
    return myName;
  }

  async function hostRoom() {
    if (busy) return;
    ensureName();
    busy = true;
    syncLobby();
    setStatus("Connecting\u2026", false);
    const ok = await net.connect();
    if (!ok) {
      busy = false;
      syncLobby();
      return setStatus(
        `Cannot reach room server at ${wsUrl()} \u2014 run "npm run lan" on this machine.`,
        true,
      );
    }
    net.send({ t: "host", name: myName, seed: mySeed });
  }

  async function joinRoom(codeOverride) {
    if (busy) return;
    ensureName();
    const code = String(codeOverride || codeInput.value || "")
      .trim()
      .toUpperCase();
    if (code.length !== 4)
      return setStatus("Enter the 4-character room code.", true);
    codeInput.value = code;
    busy = true;
    syncLobby();
    setStatus("Connecting\u2026", false);
    const ok = await net.connect();
    if (!ok) {
      busy = false;
      syncLobby();
      return setStatus(
        `Cannot reach room server at ${wsUrl()} \u2014 check the host machine.`,
        true,
      );
    }
    net.send({ t: "join", code, name: myName, seed: mySeed });
  }

  function leaveRoom() {
    if (!roomCode) return;
    net.close();
    roomCode = "";
    myId = null;
    isHost = false;
    playerCount = 0;
    scores = {};
    deaths = {};
    names = {};
    playersEl.innerHTML = "";
    codeInput.value = "";
    setStatus("Left the room.", false);
    syncLobby();
  }

  // ---------- 两端基地：取关卡里相距最远的一对地面出生点 ----------
  function pickBases() {
    const pts = (
      (context.level &&
        context.level.enemySpawns &&
        context.level.enemySpawns.filter(
          (s) => s && s.pos && s.type !== "air",
        )) ||
      []
    ).map((s) => ({
      pos: V(s.pos.x, s.pos.y || 0, s.pos.z),
      yaw: s.yaw || 0,
    }));
    const fb = (context.level && context.level.playerStart) || {
        pos: V(0, 0, 0),
        yaw: 0,
      },
      c = fb.pos || V(0, 0, 0);
    if (pts.length < 2)
      return [
        { pos: V(c.x - 26, c.y, c.z - 20), yaw: 0 },
        { pos: V(c.x + 26, c.y, c.z + 20), yaw: Math.PI },
      ];
    let best = [pts[0], pts[1]],
      bd = -1;
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) {
        const d = pts[i].pos.distanceToSquared(pts[j].pos);
        d > bd && ((bd = d), (best = [pts[i], pts[j]]));
      }
    return [
      { pos: best[0].pos.clone(), yaw: best[0].yaw },
      { pos: best[1].pos.clone(), yaw: best[1].yaw },
    ];
  }
  function offsetSpawn(base, i) {
    const a = i * 2.4;
    return {
      pos: V(
        base.pos.x + Math.cos(a) * 2.4,
        base.pos.y,
        base.pos.z + Math.sin(a) * 2.4,
      ),
      yaw: base.yaw,
    };
  }

  // ---------- 出生护盾：纯程序化几何，无贴图、仅 3 个网格 ----------
  function ensureShield() {
    if (shield) return;
    shield = new Group();
    shield.name = "mp-spawn-shield";
    const shell = new Mesh(
      new SphereGeometry(1.15, 20, 14),
      new MeshBasicMaterial({
        color: 0x66e0ff,
        transparent: !0,
        opacity: 0.16,
        side: DoubleSide,
        depthWrite: !1,
        blending: AdditiveBlending,
        toneMapped: !1,
      }),
    );
    (shell.scale.set(1, 1.35, 1), (shell.position.y = 0.95));
    const ringMat = new MeshBasicMaterial({
        color: 0x9df4ff,
        transparent: !0,
        opacity: 0.7,
        side: DoubleSide,
        depthWrite: !1,
        blending: AdditiveBlending,
        toneMapped: !1,
      }),
      ringA = new Mesh(new TorusGeometry(1.18, 0.022, 6, 40), ringMat),
      ringB = new Mesh(new TorusGeometry(0.92, 0.016, 6, 40), ringMat.clone());
    (ringA.rotation.x = Math.PI / 2,
      (ringB.rotation.x = Math.PI / 2.6),
      (ringA.position.y = ringB.position.y = 0.95));
    shield.add(shell, ringA, ringB);
    shield.userData = { shell, ringA, ringB, t: 0 };
    shield.visible = !1;
    shield.traverse((o) => (o.frustumCulled = !1));
    context.scene.add(shield);
  }
  function updateShield(dt) {
    if (!shield || !shield.visible) return;
    const p = context.player,
      u = shield.userData;
    (shield.position.set(p.pos.x, p.pos.y, p.pos.z),
      (u.t += dt),
      (u.ringA.rotation.z += dt * 1.5),
      (u.ringB.rotation.z -= dt * 1.1),
      (u.shell.material.opacity =
        0.12 + 0.07 * (0.5 + 0.5 * Math.sin(u.t * 5))));
  }
  function hideShield() {
    shield && (shield.visible = !1);
  }

  // ---------- 灯塔：光柱 + 地环 + 核心，颜色随归属变化 ----------
  function clearTowers() {
    if (!towerGroup) return;
    towerGroup.traverse((o) => {
      o.geometry && o.geometry.dispose && o.geometry.dispose();
      o.material && o.material.dispose && o.material.dispose();
    });
    context.scene.remove(towerGroup);
    towerGroup = null;
  }
  function towerPositions() {
    const objs = (context.level && context.level.objectives) || [],
      out = objs
        .filter((o) => o && o.pos)
        .slice(0, towerCount)
        .map((o) => V(o.pos.x, o.pos.y || 0, o.pos.z));
    while (out.length < towerCount) {
      const f = (out.length + 1) / (towerCount + 1),
        a = bases[0] ? bases[0].pos : V(-20, 0, -14),
        b = bases[1] ? bases[1].pos : V(20, 0, 14);
      out.push(V(a.x + (b.x - a.x) * f, 0, a.z + (b.z - a.z) * f));
    }
    return out;
  }
  function ensureTowers() {
    clearTowers();
    towerPos = towerPositions();
    towerGroup = new Group();
    towerGroup.name = "mp-towers";
    towerPos.forEach((p) => {
      const g = new Group(),
        neutral = 0xffc46b,
        mk = (opacity) =>
          new MeshBasicMaterial({
            color: neutral,
            transparent: !0,
            opacity,
            side: DoubleSide,
            depthWrite: !1,
            blending: AdditiveBlending,
            toneMapped: !1,
          }),
        beam = new Mesh(
          new CylinderGeometry(0.14, 0.34, 9, 8, 1, !0),
          mk(0.15),
        ),
        ring = new Mesh(new TorusGeometry(1.55, 0.045, 6, 32), mk(0.75)),
        core = new Mesh(new SphereGeometry(0.26, 10, 8), mk(0.85));
      (g.position.copy(p),
        (beam.position.y = 4.5),
        (ring.rotation.x = Math.PI / 2),
        (ring.position.y = 0.14),
        (core.position.y = 1.15),
        g.add(beam, ring, core),
        (g.userData = { beam, ring, core }),
        g.traverse((o) => (o.frustumCulled = !1)),
        towerGroup.add(g));
    });
    context.scene.add(towerGroup);
  }
  function setTowerOwners(owners) {
    towerOwners = owners || [];
    if (!towerGroup) return;
    towerGroup.children.forEach((g, i) => {
      const id = towerOwners[i],
        col = !id ? 0xffc46b : id === myId ? 0x6cf0a8 : 0xff6b52,
        u = g.userData;
      (u.beam.material.color.setHex(col),
        u.ring.material.color.setHex(col),
        u.core.material.color.setHex(col),
        (u.beam.material.opacity = id ? 0.28 : 0.15));
    });
  }
  function updateTowerCapture(dt) {
    if (matchState !== "playing" || !towerPos.length) return;
    const p = context.player,
      input = context.input;
    let near = -1,
      bestD = 3;
    towerPos.forEach((t, i) => {
      const d = Math.hypot(p.pos.x - t.x, p.pos.z - t.z);
      d < bestD && ((bestD = d), (near = i));
    });
    if (near < 0) {
      ((captureT = 0), context.hud.setPrompt && context.hud.setPrompt(null));
      return;
    }
    const holding = input.down && input.down("interact");
    if (holding) {
      captureT += dt;
      context.hud.setPrompt &&
        context.hud.setPrompt(
          `点亮灯塔 ${near + 1}`,
          Math.min(1, captureT / CAPTURE_SECONDS),
        );
      captureT >= CAPTURE_SECONDS &&
        ((captureT = 0),
        net.send({ t: "tower", i: near }),
        context.hud.setPrompt && context.hud.setPrompt(null));
    } else {
      captureT = Math.max(0, captureT - dt * 0.8);
      context.hud.setPrompt &&
        context.hud.setPrompt(
          `长按 E 点亮灯塔 ${near + 1}`,
          Math.min(1, captureT / CAPTURE_SECONDS),
        );
    }
  }

  // ---------- AI 陪练：本地模拟，只负责画面，不计入灯塔/胜负 ----------
  function damageBot(b, dmg, head) {
    if (!b.alive) return;
    b.hp -= dmg;
    const killed = b.hp <= 0;
    context.events.emit("player:hitEnemy", {
      enemy: null,
      part: head ? "head" : "body",
      killed,
      weak: head,
    });
    if (!killed) return;
    ((b.alive = !1), (b.respawnT = BOT_RESPAWN), myBotKills++);
    context.hud.message &&
      context.hud.message(`击倒 ${b.name} · 陪练 ${myBotKills}`, 1.2);
    context.hud.feed &&
      context.hud.feed(`<b>${escapeHtml(b.name)}</b> 已击倒`);
  }
  function updateBots(dt) {
    if (!bots.length) return;
    const p = context.player;
    for (const b of bots) {
      if (!b.alive) {
        b.respawnT -= dt;
        b.respawnT <= 0 &&
          ((b.alive = !0), (b.hp = BOT_MAX_HP), b.pos.copy(b.spawn));
        avatars.snapshot(b.id, [
          +b.pos.x.toFixed(2), +b.pos.y.toFixed(2), +b.pos.z.toFixed(2),
          +b.yaw.toFixed(3), 0, 0, 0, b.alive ? 1 : 0,
        ]);
        continue;
      }
      b.phase += dt;
      const toP = V(p.pos.x - b.pos.x, 0, p.pos.z - b.pos.z),
        dist = toP.length() || 1;
      toP.divideScalar(dist);
      const orbit = V(
          Math.cos(b.phase * 0.55 + b.seed),
          0,
          Math.sin(b.phase * 0.55 + b.seed),
        ),
        desired =
          dist > 7
            ? toP.clone()
            : orbit.multiplyScalar(0.6).addScaledVector(toP, -0.25);
      desired.normalize();
      const step = desired.multiplyScalar(
        (2.1 + Math.sin(b.phase * 0.8) * 0.5) * dt,
      );
      if (step.lengthSq() > 1e-8)
        try {
          const dir = V(step.x, 0, step.z).normalize(),
            hit = context.physics.raycast(
              V(b.pos.x, b.pos.y + 0.9, b.pos.z),
              dir,
              1.2,
            );
          hit && step.set(-step.z * 1.4, 0, step.x * 1.4);
        } catch {}
      ((b.pos.x += step.x), (b.pos.z += step.z));
      const face = Math.atan2(toP.x, toP.z);
      let dy = face - b.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      b.yaw += dy * Math.min(1, dt * 4);
      b.sprint = dist > 12;
      avatars.snapshot(b.id, [
        +b.pos.x.toFixed(2), +b.pos.y.toFixed(2), +b.pos.z.toFixed(2),
        +b.yaw.toFixed(3), 0, 0, b.sprint ? 1 : 0, 1,
      ]);
      b.fireT -= dt;
      if (b.fireT <= 0 && dist < 26) {
        b.fireT = 1.4 + Math.random() * 2.2;
        const o = V(b.pos.x, b.pos.y + 1.25, b.pos.z),
          e2 = V(p.pos.x, p.pos.y + 1.1, p.pos.z);
        try {
          context.fx && context.fx.tracer && context.fx.tracer(o, e2);
          context.audio &&
            context.audio.play &&
            context.audio.play("rifle_shot", { pos: o });
        } catch {}
      }
    }
  }

  function startMatch(d) {
    if (matchState !== "lobby" && matchState !== "over") return;
    inMatch = true;
    scores = {};
    kills = {};
    deaths = {};
    names = d.names || {};
    targetKills = d.targetKills || KILL_TARGET;
    towerCount = d.towerCount || TOWER_COUNT;
    matchSeconds = d.matchSeconds || MATCH_SECONDS;
    matchClock = matchSeconds;
    // 联机与单机共用比赛状态 / 特殊武器 / 弹药箱，开局统一重置。
    context.match && context.match.reset("mp");
    context.match && context.match.start("mp");
    context.ammoCrates && context.ammoCrates.reset();
    context.projectiles && context.projectiles.clear();
    sides = d.sides || {};
    towerOwners = new Array(towerCount).fill(null);
    towerCounts = {};
    myBotKills = 0;
    captureT = 0;
    prepT = PREP_SECONDS;
    document.body.classList.add("mp-on");

    bases = pickBases();
    mySide =
      sides[myId] != null
        ? sides[myId]
        : d.order
          ? Math.max(0, d.order.indexOf(myId)) % 2
          : 0;
    const home = bases[mySide % Math.max(1, bases.length)] || bases[0];

    avatars.clear();
    (d.order || []).forEach((id, i) => {
      if (id !== myId) avatars.add(id, names[id] || "Breacher", i);
    });
    // AI 陪练按服务端下发的 side 分到两端，画面不再只有敌我两只奶蛙。
    bots = [];
    (d.bots || []).forEach((b, i) => {
      avatars.add(b.id, b.name, (d.order ? d.order.length : 0) + i);
      const base = bases[(b.side != null ? b.side : i % 2) % Math.max(1, bases.length)] || bases[0],
        sp = offsetSpawn(base, i + 1);
      bots.push({
        id: b.id,
        name: b.name,
        spawn: sp.pos.clone(),
        pos: sp.pos.clone(),
        yaw: sp.yaw,
        hp: BOT_MAX_HP,
        alive: true,
        respawnT: 0,
        phase: i * 1.7,
        seed: i * 2.3,
        fireT: 1 + i * 0.6,
        sprint: false,
      });
      avatars.snapshot(b.id, [
        sp.pos.x, sp.pos.y, sp.pos.z, sp.yaw, 0, 0, 0, 1,
      ]);
    });

    context.player.reset({ pos: home.pos.clone(), yaw: home.yaw });
    // 启动流程只在单人里重新显示枪模，PvP 用的是自己的 controller。
    context.weapon.setVisible && context.weapon.setVisible(true);
    context.weapon.reset && context.weapon.reset();
    context.weapon.debug && (context.weapon.debug.noFire = !0);
    context.enemies &&
      context.enemies.setRespawn &&
      context.enemies.setRespawn(!1);
    ensureShield();
    hideShield();
    ensureTowers();
    setTowerOwners(towerOwners);
    installController();
    matchState = "prep";
    context.player.enabled = !0;
    context.input.setGameplay && context.input.setGameplay(!0);
    menus.show("none");
    context.result && context.result.hide && context.result.hide();
    context.hud.show(true);
    context.hud.setMarkers && context.hud.setMarkers([]);
    context.hud.setObjective(
      `10 分钟 · 击杀 +100 / 被击杀 -60 · 点亮灯塔解锁特殊武器 · 得分最高者获胜`,
    );
    context.hud.setRelays && context.hud.setRelays(0, towerCount);
    context.hud.message(
      `双方已在相隔很远的基地就位 · ${PREP_SECONDS} 秒准备时间`,
      3,
    );
    board.classList.add("on");
    renderBoard();
    matchStartTime = performance.now();
    setStatus("");
  }

  function pickSpawn(myIndex) {
    // 复活点固定在自己这一侧，避免重生到对面基地。
    const base =
      bases[(myIndex == null ? mySide : myIndex) % Math.max(1, bases.length)] ||
      bases[0] ||
      { pos: V(0, 0, 0), yaw: 0 };
    return offsetSpawn(base, (myIndex == null ? mySide : myIndex) + 1);
  }

  function installController() {
    if (controller) return;
    savedRestartLabel = root.querySelector('[data-act="restart"]');
    if (savedRestartLabel) savedRestartLabel.textContent = "离开比赛";
    controller = {
      get state() {
        return matchState;
      },
      menus,
      flow,
      start() {},
      pause: pauseMatch,
      resume: resumeMatch,
      update(dt) {
        return mpUpdate(dt);
      },
    };
    context.game = controller;
    try {
      flow.state = "mp"; // neutralize flow's own key/lock listeners
    } catch {}
  }

  function uninstallController() {
    if (!controller) return;
    context.game = flow;
    try {
      flow.state = "title";
    } catch {}
    controller = null;
    if (savedRestartLabel) savedRestartLabel.textContent = "重新开始任务";
  }

  // ---------- match update ----------
  function mpUpdate(dt) {
    sendT -= dt;
    if (sendT <= 0 && net.connected) {
      sendT = 1 / STATE_HZ;
      const p = context.player;
      net.send({
        t: "state",
        s: [
          +p.pos.x.toFixed(2),
          +p.pos.y.toFixed(2),
          +p.pos.z.toFixed(2),
          +p.yaw.toFixed(3),
          +p.pitch.toFixed(3),
          p.crouching ? 1 : 0,
          p.sprinting ? 1 : 0,
          p.alive ? 1 : 0,
        ],
      });
    }
    botT -= dt;
    botT <= 0 && ((botT = 1 / STATE_HZ), updateBots(botT));
    avatars.update(dt);
    updateShield(dt);
    // 复活后的短暂无敌（开局 3 秒无敌由 invuln 阶段单独管理）。
    (matchState === "playing" || matchState === "dead") &&
      invulnT > 0 &&
      ((invulnT -= dt), (context.player.invulnerable = invulnT > 0));

    // 10 秒准备：可以走动熟悉战场，但不能开火。
    if (matchState === "prep") {
      (prepT -= dt),
        context.weapon.debug && (context.weapon.debug.noFire = !0);
      context.hud.message(
        `准备阶段 ${Math.max(1, Math.ceil(prepT))} 秒 · 双方相隔很远，先看清战场`,
        0.35,
      );
      prepT <= 0 && beginInvuln();
      return true;
    }
    // 3 秒无敌：护盾跟随玩家，HUD 持续提示。
    if (matchState === "invuln") {
      (invulnT -= dt), (context.player.invulnerable = !0);
      context.weapon.debug && (context.weapon.debug.noFire = !0);
      context.hud.message(
        `无敌保护 ${Math.max(1, Math.ceil(invulnT))} 秒 · 护盾生效中`,
        0.35,
      );
      invulnT <= 0 && goPlaying();
      return true;
    }
    if (matchState === "playing" || matchState === "dead") {
      const input = context.input;
      if (input.pressed && input.pressed("pause")) {
        pauseMatch();
        return false;
      }
      // 10 分钟倒计时：客户端本地计时，到点请求服务端权威结算；
      // 同时把剩余时间镜像到统一比赛状态，供顶部计时 HUD 显示。
      if (matchClock > 0) {
        matchClock -= dt;
        context.match && (context.match.timeLeft = Math.max(0, matchClock));
        matchClock <= 0 && ((matchClock = 0), net.send({ t: "timeup" }));
      }
      boardT -= dt;
      boardT <= 0 &&
        ((boardT = 1),
        renderBoard(),
        context.hud.setObjective &&
          context.hud.setObjective(
            `得分最高者获胜 · 剩余 ${fmtClock(matchClock)} · 灯塔 ${towerOwners.filter(Boolean).length}/${towerCount}`,
          ),
        context.hud.setTimer &&
          context.hud.setTimer(fmtClock(matchClock), matchClock <= 30));
      updateTowerCapture(dt);
      if (matchState === "dead") {
        respawnT -= dt;
        context.hud.message(
          `倒下 — ${Math.max(1, Math.ceil(respawnT))} 秒后复活…`,
          0.3,
        );
        if (respawnT <= 0) doRespawn();
      }
    }
    return true;
  }

  function beginInvuln() {
    // 回原位：传送回自己的基地，然后 3 秒无敌 + 护盾特效。
    const home = bases[mySide % Math.max(1, bases.length)] || bases[0];
    context.player.reset({ pos: home.pos.clone(), yaw: home.yaw });
    ((matchState = "invuln"),
      (invulnT = INVULN_SECONDS),
      (context.player.invulnerable = !0));
    ensureShield();
    shield.visible = !0;
    context.weapon.debug && (context.weapon.debug.noFire = !0);
    context.hud.message("已回到出生点 · 3 秒无敌保护（护盾生效）", 2.4);
    context.input.setGameplay && context.input.setGameplay(!0);
    context.input.requestLock();
  }

  function goPlaying() {
    matchState = "playing";
    hideShield();
    context.weapon.debug && (context.weapon.debug.noFire = !1);
    const p = context.player;
    ((p.enabled = !0), (p.invulnerable = !1));
    context.input.setGameplay && context.input.setGameplay(!0);
    context.input.requestLock();
    context.hud.message(`开战！抢先点亮 ${towerCount} 座灯塔`, 1.8);
  }

  function pauseMatch() {
    if (matchState !== "playing" && matchState !== "dead") return;
    matchState = "paused";
    context.input.setGameplay && context.input.setGameplay(false);
    context.input.exitLock && context.input.exitLock();
    context.audio.setPaused && context.audio.setPaused(true);
    menus.show("paused");
  }

  function resumeMatch() {
    if (matchState !== "paused") return;
    menus.show("none");
    context.audio.setPaused && context.audio.setPaused(false);
    context.input.setGameplay && context.input.setGameplay(true);
    context.input.requestLock();
    matchState = wasDead() ? "dead" : "playing";
  }
  function wasDead() {
    return context.player && !context.player.alive;
  }

  // ---------- damage / death / respawn ----------
  function onDamage(m) {
    if (!inMatch || matchState !== "playing") return;
    lastHitBy = m.from;
    context.player.damage(m.dmg, null);
  }

  events.on("player:dead", () => {
    if (!inMatch || matchState !== "playing") return;
    matchState = "dead";
    respawnT = RESPAWN_SECONDS;
    lastHitBy = lastHitBy || "";
    net.send({ t: "kill", killer: lastHitBy });
    context.hud.setPrompt && context.hud.setPrompt(null);
  });

  function doRespawn() {
    const spawn = pickSpawn(mySide);
    context.player.reset({ pos: spawn.pos, yaw: spawn.yaw });
    context.player.invulnerable = true;
    invulnT = SPAWN_INVULN;
    lastHitBy = null;
    matchState = "playing";
    context.hud.message("重返战场", 1.5);
  }

  // ---------- shooter-side hit detection ----------
  const origMelee = context.combat.meleeAttack;
  context.combat.meleeAttack = function (origin, dir, opts = {}) {
    const inGame =
      inMatch && (matchState === "playing" || matchState === "dead");
    if (!inGame)
      return origMelee
        ? origMelee.call(context.combat, origin, dir, opts)
        : null;
    const hit = avatars.meleeTarget(
      origin,
      dir,
      opts.range || 2.6,
      opts.arc || 0.55,
    );
    if (!hit)
      return origMelee
        ? origMelee.call(context.combat, origin, dir, opts)
        : null;
    const bot = bots.find((b) => b.id === hit.id);
    bot
      ? damageBot(bot, opts.damage || 65, !1)
      : net.send({
          t: "hit",
          target: hit.id,
          dmg: opts.damage || 65,
          head: false,
          melee: true,
        });
    const res = {
      point: hit.point,
      normal: dir.clone().negate(),
      dist: hit.dist,
      surface: "enemy",
      enemy: null,
      dir,
      from: "player",
      melee: true,
    };
    context.events.emit("impact", res);
    context.events.emit("player:hitEnemy", {
      enemy: null,
      part: "body",
      killed: false,
      weak: false,
      melee: true,
    });
    return res;
  };

  const origPlayerShot = context.combat.playerShot;
  context.combat.playerShot = function (origin, dir, opts = {}) {
    const damage = opts.damage || 28;
    const range = opts.range || 300;
    if (!inMatch || (matchState !== "playing" && matchState !== "dead"))
      return origPlayerShot.call(context.combat, origin, dir, opts);
    const wall = context.physics.raycast(origin, dir, range);
    const wallDist = wall ? wall.dist : range;
    const hit = avatars.raycast(origin, dir, wallDist);
    if (hit) {
      const stats = context.combat.stats;
      stats.shots++;
      stats.hits++;
      const dmg = hit.part === "head" ? damage * 2 : damage,
        bot = bots.find((b) => b.id === hit.id);
      bot
        ? damageBot(bot, dmg, hit.part === "head")
        : net.send({
            t: "hit",
            target: hit.id,
            dmg,
            head: hit.part === "head",
          });
      context.events.emit("impact", {
        point: hit.point,
        normal: dir.clone().negate(),
        dist: hit.dist,
        surface: "enemy",
        enemy: null,
        dir,
        from: "player",
      });
      return {
        point: hit.point,
        normal: dir.clone().negate(),
        dist: hit.dist,
        surface: "enemy",
        enemy: null,
        dir,
        from: "player",
      };
    }
    const res = origPlayerShot.call(context.combat, origin, dir, opts);
    if (res && res.point) {
      net.send({
        t: "shot",
        o: [+origin.x.toFixed(2), +origin.y.toFixed(2), +origin.z.toFixed(2)],
        e: [
          +res.point.x.toFixed(2),
          +res.point.y.toFixed(2),
          +res.point.z.toFixed(2),
        ],
      });
    }
    return res;
  };

  function onRemoteShot(m) {
    if (m.i === myId) return;
    const o = V(m.o[0], m.o[1], m.o[2]);
    const e = V(m.e[0], m.e[1], m.e[2]);
    try {
      context.fx && context.fx.tracer && context.fx.tracer(o, e);
      context.audio &&
        context.audio.play &&
        context.audio.play("rifle_shot", { pos: o });
    } catch {}
  }

  // ---------- scoreboard / feed ----------
  function myKills() {
    return (kills && myId && kills[myId]) || 0;
  }

  function renderBoard() {
    const rows = (context.match && context.match.standings(
      Object.keys({ ...scores, ...deaths }).map((id) => ({
        id,
        score: scores[id] || 0,
        k: kills[id] || 0,
        kills: kills[id] || 0,
        deaths: deaths[id] || 0,
        t: (towerCounts && towerCounts[id]) || 0,
        name: names[id] || "?",
      })),
    )) || [];
    const left = Math.max(0, Math.ceil(matchClock));
    board.innerHTML =
      `<h4>得分榜 · ${roomCode} · ${fmtClock(left)}</h4>` +
      `<div class="mp-b-head"><span class="n">player</span><span class="t">塔</span><span class="k">分</span><span class="d">K/D</span></div>` +
      rows
        .map(
          (r) =>
            `<div class="mp-b-row ${r.id === myId ? "me" : ""}"><span class="n">${escapeHtml(
              r.name,
            )}</span><span class="t">${r.t != null ? r.t : 0}</span><span class="k">${r.score || 0}</span><span class="d">${r.kills != null ? r.kills : r.k || 0}/${r.deaths || 0}</span></div>`,
        )
        .join("");
  }

  function addFeed(f) {
    const el = document.createElement("div");
    el.className = "mp-f";
    el.innerHTML = `<b>${escapeHtml(f.k)}</b> \u25B8 <span class="v">${escapeHtml(
      f.v,
    )}</span>${f.head ? " \xB7 headshot" : ""}`;
    feed.appendChild(el);
    setTimeout(() => el.remove(), 4100);
  }

  // ---------- match end / leave ----------
  function endMatch(m) {
    matchState = "over";
    inMatch = false;
    document.body.classList.remove("mp-on");
    ((bots = []), hideShield(), clearTowers(), avatars.clear());
    context.enemies &&
      context.enemies.setRespawn &&
      context.enemies.setRespawn(!0);
    context.weapon.debug && (context.weapon.debug.noFire = !1);
    const p = context.player;
    p.enabled = false;
    p.invulnerable = false;
    context.input.setGameplay && context.input.setGameplay(false);
    context.input.exitLock && context.input.exitLock();
    context.hud.show(false);
    context.hud.setPrompt && context.hud.setPrompt(null);
    board.classList.remove("on");
    context.cfHud && context.cfHud.show && context.cfHud.show(!1);
    const st = (context.match && context.match.finish(m.reason || "time")) || {};
    const sm = m.scores || scores || {},
      km = m.kills || kills || {},
      dm = m.deaths || deaths || {},
      nm = m.names || names || {};
    const players = Object.keys({ ...sm, ...km, ...dm }).map((id) => ({
      id,
      name: nm[id] || "?",
      score: sm[id] || 0,
      kills: km[id] || 0,
      deaths: dm[id] || 0,
      self: id === myId,
      winner: !!m.winner && id === m.winner,
    }));
    const me = players.find((x) => x.self) || { score: 0, kills: 0, deaths: 0 };
    const isWinner = m.winner
      ? m.winner === myId
      : !!(m.standings && m.standings[0] && m.standings[0].id === myId);
    if (context.result && context.result.show)
      context.result.show({
        mode: "mp",
        reason: m.reason === "laststand" ? "laststand" : "time",
        isWinner,
        draw: !m.winner && !isWinner,
        score: me.score,
        kills: me.kills,
        deaths: me.deaths,
        accuracy: st.accuracy != null ? st.accuracy : null,
        time: st.elapsed || 0,
        towers: (m.towers || []).filter(Boolean).length,
        headshots: st.headshots || 0,
        rewards: (st.rewards || []).map((r) => r.name),
        grade: st.grade || { rank: "—", label: "战斗结束" },
        players,
        actions: {
          primary: { label: "返回大厅", fn: () => backToLobby() },
          secondary: { label: "离开房间", fn: () => leaveMatch() },
        },
      });
    else menus.show("mp-result");
  }

  function backToLobby() {
    matchState = "lobby";
    inMatch = false;
    document.body.classList.remove("mp-on");
    uninstallController();
    ((bots = []),
      hideShield(),
      clearTowers(),
      (towerOwners = []),
      (towerCounts = {}),
      avatars.clear());
    context.enemies &&
      context.enemies.setRespawn &&
      context.enemies.setRespawn(!0);
    context.weapon.debug && (context.weapon.debug.noFire = !1);
    board.classList.remove("on");
    feed.innerHTML = "";
    scores = {};
    deaths = {};
    context.hud.show(false);
    context.hud.setObjective && context.hud.setObjective("");
    context.hud.setPrompt && context.hud.setPrompt(null);
    context.hud.setRelays && context.hud.setRelays(0, TOWER_COUNT);
    context.player.enabled = false;
    context.weapon.setVisible && context.weapon.setVisible(false);
    context.result && context.result.hide && context.result.hide();
    menus.show("mp");
    setStatus("Back in the lobby.", false);
    syncLobby();
  }

  function leaveMatch(silent) {
    matchState = "lobby";
    inMatch = false;
    active = false;
    busy = false;
    roomCode = "";
    myId = null;
    isHost = false;
    playerCount = 0;
    scores = {};
    deaths = {};
    names = {};
    lastHitBy = null;
    document.body.classList.remove("mp-on");
    uninstallController();
    ((bots = []),
      hideShield(),
      clearTowers(),
      (towerOwners = []),
      (towerCounts = {}),
      avatars.clear());
    context.enemies &&
      context.enemies.setRespawn &&
      context.enemies.setRespawn(!0);
    context.weapon.debug && (context.weapon.debug.noFire = !1);
    board.classList.remove("on");
    feed.innerHTML = "";
    playersEl.innerHTML = "";
    codeInput.value = "";
    context.hud.show(false);
    context.hud.setObjective && context.hud.setObjective("");
    context.hud.setPrompt && context.hud.setPrompt(null);
    context.hud.setRelays && context.hud.setRelays(0, TOWER_COUNT);
    context.player.enabled = false;
    context.player.invulnerable = false;
    context.weapon.setVisible && context.weapon.setVisible(false);
    net.close();
    menus.show("title");
    if (!silent) setStatus("", false);
    syncLobby();
  }

  // ---------- menu wiring ----------
  // document-level capture: run before the menus handler so MP actions can
  // pre-empt flow's own "restart"/"resume" callbacks.
  document.addEventListener(
    "click",
    (ev) => {
      const btn = ev.target && ev.target.closest && ev.target.closest("button");
      if (!btn || !root.contains(btn)) return;
      const act = btn.dataset.act;
      if (act === "multiplayer") {
        ev.stopPropagation();
        active = true;
        openLobby();
      } else if (act === "mp-host") {
        ev.stopPropagation();
        hostRoom();
      } else if (act === "mp-join") {
        ev.stopPropagation();
        joinRoom();
      } else if (act === "mp-start") {
        ev.stopPropagation();
        if (!isHost) return;
        if (playerCount < roomMin)
          return setStatus(`Need at least ${roomMin} players to start.`, true);
        net.send({ t: "start" });
      } else if (act === "mp-leave-room") {
        ev.stopPropagation();
        leaveRoom();
      } else if (act === "mp-leave") {
        ev.stopPropagation();
        leaveMatch();
      } else if (act === "mp-again") {
        ev.stopPropagation();
        if (isHost) net.send({ t: "back" });
        else setStatus("等待房主重新开放大厅…", false);
      } else if (act === "mp-quit") {
        ev.stopPropagation();
        leaveMatch();
      } else if (active && matchState === "paused" && act === "restart") {
        ev.stopPropagation();
        leaveMatch();
      } else if (active && matchState === "paused" && act === "resume") {
        ev.stopPropagation();
        resumeMatch();
      }
    },
    true,
  );

  // title screen entry button
  const titleActions = root.querySelector(
    '.m-screen[data-s="title"] .m-actions',
  );
  if (titleActions && !root.querySelector('[data-act="multiplayer"]')) {
    const b = document.createElement("button");
    b.className = "btn";
    b.dataset.act = "multiplayer";
    b.textContent = "多人联机";
    titleActions.insertBefore(b, titleActions.querySelector(".m-only-narrow"));
  }

  syncLobby();

  // After a seed-mismatch reload we saved the room code and rejoin automatically.
  const pendingRejoin = readRejoin();
  if (pendingRejoin) {
    setTimeout(() => {
      active = true;
      if (pendingRejoin.name) nameInput.value = pendingRejoin.name;
      menus.show("mp");
      syncLobby();
      joinRoom(pendingRejoin.code);
    }, 250);
  }

  // debug / test hooks
  window.__MP = {
    state: () => ({
      matchState,
      myId,
      roomCode,
      scores,
      deaths,
      inMatch,
      names,
      playerCount,
      mySeed,
      phase: matchState,
      towers: towerOwners,
      towerCounts,
      bots: bots.length,
      bases: bases.map((b) => b.pos.toArray()),
      matchClock,
    }),
    // 截图/联调用的阶段注入
    forcePhase: (p, t) => {
      if (p === "prep")
        ((matchState = "prep"), (prepT = t == null ? PREP_SECONDS : t));
      else if (p === "invuln") {
        ((matchState = "invuln"),
          (invulnT = t == null ? INVULN_SECONDS : t),
          ensureShield(),
          (shield.visible = !0));
      } else if (p === "playing") goPlaying();
    },
    lightTower: (i, owner) =>
      setTowerOwners(
        towerOwners.map((o, k) => (k === i ? owner || myId : o)),
      ),
    ids: () => [...avatars.map.keys()],
    avatars,
    ping: () => net.send({ t: "ping", n: Date.now() }),
    sendHit: (target, dmg, head) => net.send({ t: "hit", target, dmg, head }),
    sendKill: (killer) => net.send({ t: "kill", killer }),
    pos: () => (context.player ? context.player.pos.toArray() : null),
    avatarPos: (id) => {
      const a = avatars.map.get(id);
      return a && a.body.group.visible ? a.body.group.position.toArray() : null;
    },
  };

  return {
    get active() {
      return active;
    },
    get inMatch() {
      return inMatch;
    },
  };
}

export { createMultiplayer, KILL_TARGET };
