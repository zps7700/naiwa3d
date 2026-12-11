// CF 风格战术 HUD 覆盖层：右上角装备栏 / 顶部倒计时与得分 / 灯塔奖励 /
// 弹药箱提示 / 常驻规则与换枪键速查。独立 DOM + 内联样式，不改动原 HUD。
import { fmtClock, TOWER_REWARDS } from "../game/match-rules.js";

const CSS = `
.cfh{position:absolute;inset:0;pointer-events:none;font-family:'Barlow Condensed','Rajdhani',system-ui,sans-serif;color:#e9f2f4;z-index:22;opacity:0;transition:opacity .35s ease}
.cfh.on{opacity:1}
.cfh *{box-sizing:border-box}
.cfh .k{font-size:10px;letter-spacing:.22em;color:#8fa3ab;text-transform:uppercase}
.cfh .num{font-variant-numeric:tabular-nums;font-weight:700}
/* 顶部中央：限时 / 得分 / 灯塔 */
.cfh-top{position:absolute;top:14px;left:50%;transform:translateX(-50%);display:flex;align-items:stretch;gap:8px}
.cfh-cell{background:linear-gradient(180deg,rgba(10,16,20,.9),rgba(10,16,20,.7));border:1px solid rgba(120,150,160,.24);border-top:2px solid #ffab52;padding:6px 14px;min-width:96px;text-align:center;clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)}
.cfh-cell .v{font-size:25px;line-height:1.05;letter-spacing:.04em}
.cfh-cell.score{border-top-color:#67e8ff}
.cfh-cell.towers{border-top-color:#9dff9a}
.cfh-clock.urgent .v{color:#ff6b52;animation:cfhpulse .8s ease-in-out infinite}
@keyframes cfhpulse{50%{opacity:.55}}
/* 右上角装备栏 */
.cfh-loadout{position:absolute;top:14px;right:16px;width:246px;background:linear-gradient(180deg,rgba(9,14,18,.93),rgba(9,14,18,.78));border:1px solid rgba(120,150,160,.26);border-right:3px solid #ffab52;clip-path:polygon(0 0,100% 0,100% calc(100% - 14px),calc(100% - 14px) 100%,0 100%);padding:10px 12px 11px}
.cfh-lo-h{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(120,150,160,.2);padding-bottom:6px;margin-bottom:8px}
.cfh-lo-h b{font-size:12px;letter-spacing:.2em;color:#ffd6a3;font-weight:700}
.cfh-cur{display:flex;align-items:baseline;gap:8px;margin-bottom:7px}
.cfh-cur .n{font-size:21px;font-weight:700;letter-spacing:.03em;color:#fff}
.cfh-cur .a{font-size:15px;color:#ffab52}
.cfh-row{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 6px;border-radius:2px;font-size:12px;color:#b9c9cf;background:rgba(255,255,255,.025);margin-bottom:3px}
.cfh-row.act{background:linear-gradient(90deg,rgba(255,171,82,.22),rgba(255,171,82,.04));color:#fff;border-left:2px solid #ffab52}
.cfh-row.locked{opacity:.38}
.cfh-row .lk{font-size:10px;border:1px solid rgba(160,185,195,.4);padding:1px 5px;border-radius:2px;color:#cfe0e5;min-width:18px;text-align:center}
.cfh-row .rn{font-size:11px;color:#8fa3ab;font-variant-numeric:tabular-nums}
.cfh-keys{margin-top:8px;border-top:1px dashed rgba(120,150,160,.22);padding-top:7px;font-size:11px;line-height:1.75;color:#9fb2b9}
.cfh-keys kbd{display:inline-block;min-width:17px;text-align:center;background:rgba(103,232,255,.12);border:1px solid rgba(103,232,255,.4);border-bottom-width:2px;border-radius:3px;color:#b6f0ff;padding:0 4px;margin:0 1px;font:700 11px/1.5 ui-monospace,monospace}
.cfh-spec{margin-top:7px;display:flex;gap:5px;flex-wrap:wrap}
.cfh-spec span{font-size:10px;letter-spacing:.05em;padding:2px 6px;border:1px solid rgba(120,150,160,.3);border-radius:2px;color:#7f939b}
.cfh-spec span.got{color:#0d1417;background:#ffab52;border-color:#ffab52;font-weight:700}
.cfh-spec span.armor.got{background:#9dff9a;border-color:#9dff9a}
.cfh-armor{margin-top:7px;height:5px;background:rgba(255,255,255,.08);border-radius:3px;overflow:hidden;display:none}
.cfh-armor.on{display:block}
.cfh-armor i{display:block;height:100%;background:linear-gradient(90deg,#5fd97a,#9dff9a);width:100%;transition:width .25s}
/* 奖励横幅 */
.cfh-reward{position:absolute;top:96px;left:50%;transform:translateX(-50%) translateY(-12px);opacity:0;transition:.4s cubic-bezier(.2,.9,.3,1.2);text-align:center;background:linear-gradient(90deg,transparent,rgba(10,16,20,.92) 18%,rgba(10,16,20,.92) 82%,transparent);padding:10px 46px;border-top:1px solid rgba(255,171,82,.5);border-bottom:1px solid rgba(255,171,82,.5)}
.cfh-reward.on{opacity:1;transform:translateX(-50%) translateY(0)}
.cfh-reward .sm{font-size:11px;letter-spacing:.34em;color:#ffab52}
.cfh-reward .bg{font-size:30px;font-weight:800;letter-spacing:.1em;text-shadow:0 0 22px rgba(255,171,82,.55)}
.cfh-reward .ds{font-size:12px;color:#b9c9cf;letter-spacing:.1em}
/* 弹药箱提示 */
.cfh-supply{position:absolute;bottom:132px;left:50%;transform:translateX(-50%);display:none;align-items:center;gap:10px;background:rgba(9,14,18,.88);border:1px solid rgba(255,196,107,.5);border-left:3px solid #ffc46b;padding:8px 14px;clip-path:polygon(0 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%)}
.cfh-supply.on{display:flex}
.cfh-supply .kk{font:700 13px/1 ui-monospace,monospace;border:1px solid #ffc46b;color:#ffc46b;padding:5px 8px;border-radius:3px}
.cfh-supply .lb{font-size:14px;font-weight:700;color:#ffe0ac}
.cfh-supply .dt{font-size:11px;color:#9fb2b9}
.cfh-supply .bar{position:absolute;left:0;bottom:0;height:2px;background:#ffc46b;width:0;transition:width .08s linear}
/* 常驻规则速查（左下） */
.cfh-rules{position:absolute;left:16px;bottom:16px;max-width:290px;background:rgba(9,14,18,.72);border-left:2px solid rgba(103,232,255,.6);padding:8px 11px;font-size:11px;line-height:1.7;color:#a9bdc4}
.cfh-rules b{color:#b6f0ff;font-size:11px;letter-spacing:.16em;display:block;margin-bottom:3px}
.cfh-rules em{color:#ffd6a3;font-style:normal}
.cfh-rules kbd{font:700 10px/1 ui-monospace,monospace;color:#b6f0ff;border:1px solid rgba(103,232,255,.35);border-radius:2px;padding:1px 3px}
.cfh-rules.min .body{display:none}
.cfh-rules .tog{pointer-events:auto;cursor:pointer;float:right;color:#67e8ff;font-size:10px;border:1px solid rgba(103,232,255,.35);padding:0 5px;border-radius:2px}
@media (max-width:900px){.cfh-loadout{width:200px;top:8px;right:8px}.cfh-rules{display:none}.cfh-cell{min-width:74px;padding:5px 8px}.cfh-cell .v{font-size:19px}}
`;

const SLOT_KEYS = ["1", "2", "3", "4"];
const SLOT_LABELS = ["主武器", "近战", "投掷", "特殊"];

export function createCFHud(context) {
  const host = document.getElementById("ui");
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);

  const root = document.createElement("div");
  root.className = "cfh";
  root.innerHTML = `
    <div class="cfh-top">
      <div class="cfh-cell cfh-clock"><div class="k">剩余时间</div><div class="v num" data-f="clock">10:00</div></div>
      <div class="cfh-cell score"><div class="k">总得分</div><div class="v num" data-f="score">0</div></div>
      <div class="cfh-cell towers"><div class="k">灯塔 / 武器</div><div class="v num" data-f="towers">0/3</div></div>
    </div>
    <div class="cfh-loadout">
      <div class="cfh-lo-h"><b>装备 / LOADOUT</b><span class="k">按 Q 循环</span></div>
      <div class="cfh-cur"><span class="n" data-f="cur">PAC-9</span><span class="a num" data-f="ammo">30</span></div>
      <div data-f="slots"></div>
      <div class="cfh-keys">
        <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>4</kbd> 直选 · <kbd>Q</kbd>/滚轮 循环<br>
        <kbd>R</kbd> 换弹 / 切变体 · <kbd>G</kbd> 切特殊武器<br>
        <kbd>E</kbd> 点亮灯塔 / 补给 · <kbd>F</kbd> 近战
      </div>
      <div class="cfh-spec" data-f="spec"></div>
      <div class="cfh-armor" data-f="armor"><i data-f="armorfill"></i></div>
    </div>
    <div class="cfh-reward" data-f="reward"><div class="sm">灯塔点亮 · 特殊武器解锁</div><div class="bg" data-f="rewardname">榴弹炮</div><div class="ds" data-f="rewarddesc"></div></div>
    <div class="cfh-supply" data-f="supply"><span class="kk">E</span><span class="lb" data-f="supplylabel">弹药箱 · 补给</span><span class="dt" data-f="supplydetail"></span><i class="bar" data-f="supplybar"></i></div>
    <div class="cfh-rules min" data-f="rules">
      <span class="tog" data-f="tog">展开</span><b>作战规则 / RULES</b>
      <div class="body">
        <em>10 分钟</em>限时 · 击杀与点亮灯塔计分<br>
        点亮灯塔<em>不结束战斗</em>，解锁<em>榴弹炮 / 激光炮 / 抗伤护甲</em><br>
        敌人无法点亮灯塔 · 每座仅能点亮一次<br>
        金色光柱＝弹药箱，长按 <kbd>E</kbd> 补满全部装备<br>
        时间到 / 阵亡 / 退出统一结算总得分
      </div>
    </div>`;
  host.appendChild(root);
  const f = (n) => root.querySelector(`[data-f="${n}"]`);
  const el = {
    clock: f("clock"),
    score: f("score"),
    towers: f("towers"),
    cur: f("cur"),
    ammo: f("ammo"),
    slots: f("slots"),
    spec: f("spec"),
    armor: f("armor"),
    armorfill: f("armorfill"),
    reward: f("reward"),
    rewardname: f("rewardname"),
    rewarddesc: f("rewarddesc"),
    supply: f("supply"),
    supplylabel: f("supplylabel"),
    supplydetail: f("supplydetail"),
    supplybar: f("supplybar"),
    rules: f("rules"),
    tog: f("tog"),
  };

  let rewardT = 0,
    shown = !1,
    lastSig = "";

  root.querySelector('[data-f="tog"]').addEventListener("click", () => {
    const min = el.rules.classList.toggle("min");
    el.tog.textContent = min ? "展开" : "收起";
  });

  context.events.on("match:reward-hud", ({ reward }) => {
    if (!reward) return;
    (el.rewardname.textContent = reward.name,
      (el.rewarddesc.textContent = reward.desc),
      el.reward.style.borderTopColor = reward.css,
      el.reward.style.borderBottomColor = reward.css,
      (el.rewardname.style.color = reward.css),
      el.reward.classList.add("on"),
      (rewardT = 3.4));
  });
  context.events.on("special:granted", ({ key, name }) => {
    const def = TOWER_REWARDS.find((r) => r.key === key);
    if (def)
      (el.rewardname.textContent = name,
        (el.rewarddesc.textContent = def.desc),
        (el.rewardname.style.color = def.css),
        el.reward.classList.add("on"),
        (rewardT = 2.6));
  });

  function setTimer(clock, urgent) {
    el.clock.textContent = clock;
    el.clock.parentElement.classList.toggle("urgent", !!urgent);
  }
  function setSupply(info) {
    if (!info) return (el.supply.classList.remove("on"), void (el.supplybar.style.width = "0"));
    (el.supply.classList.add("on"),
      (el.supplylabel.textContent = info.label || "弹药箱 · 补给"),
      (el.supplydetail.textContent = info.detail || ""),
      (el.supply.querySelector(".kk").textContent = info.key || "E"));
  }
  function setSupplyProgress(t) {
    el.supplybar.style.width = Math.round(Math.max(0, Math.min(1, t)) * 100) + "%";
  }

  function update(dt) {
    const active =
      context.game &&
      (context.game.state === "playing" ||
        context.game.state === "prep" ||
        context.game.state === "invuln" ||
        context.game.state === "dead");
    const want = !!active;
    want !== shown && ((shown = want), root.classList.toggle("on", want));
    if (!want) return;

    if (rewardT > 0 && (rewardT -= dt) <= 0) el.reward.classList.remove("on");

    const m = context.match && context.match.state;
    if (m) {
      (el.clock.textContent = m.clock,
        (el.score.textContent = String(m.score)),
        (el.towers.textContent = `${m.litCount}/3`),
        el.clock.parentElement.classList.toggle("urgent", m.timeLeft <= 30));
    }

    const w = context.weapon || {},
      slots = w.slots || { current: 0, names: [], counts: [] },
      cur = slots.current || 0,
      names = slots.names || [],
      counts = slots.counts || [],
      sp = context.special && context.special.hud ? context.special.hud() : null;
    (el.cur.textContent = names[cur] || "PAC-9",
      (el.ammo.textContent =
        cur === 1 ? "近战" : String(counts[cur] != null ? counts[cur] : w.ammo || 0)));

    const sig = `${cur}|${names.join(",")}|${counts.join(",")}|${sp ? sp.active + sp.unlocked.join("") + sp.armorHp : ""}`;
    if (sig !== lastSig) {
      lastSig = sig;
      el.slots.innerHTML = SLOT_LABELS.map((label, i) => {
        const unlocked = i < 3 || (sp && sp.unlocked && sp.unlocked.length > 0);
        const cnt = i === 3 && sp && sp.active ? sp.ammo[sp.active] : counts[i];
        return `<div class="cfh-row ${i === cur ? "act" : ""} ${unlocked ? "" : "locked"}">
          <span class="lk">${SLOT_KEYS[i]}</span>
          <span style="flex:1">${label} · ${names[i] || "—"}</span>
          <span class="rn">${i === 1 ? "" : cnt != null ? "×" + cnt : ""}</span></div>`;
      }).join("");
      if (sp) {
        el.spec.innerHTML = TOWER_REWARDS.map(
          (r) =>
            `<span class="${r.key === "armor" ? "armor " : ""}${sp.unlocked.includes(r.key) ? "got" : ""}">${r.short} ${r.name}</span>`,
        ).join("");
        const has = sp.unlocked.includes("armor");
        (el.armor.classList.toggle("on", has),
          (el.armorfill.style.width = has ? (sp.armorHp / sp.armorMax) * 100 + "%" : "0"));
      }
    }
  }

  return {
    root,
    update,
    setTimer,
    setSupply,
    setSupplyProgress,
    show(v) {
      root.classList.toggle("on", !!v);
    },
  };
}
