// 穿越火线风格结算画面：单机与联机共用。
// 全屏独立 DOM + 内联样式/动画，零位图零外部资源，不改动原菜单状态机。
import { fmtClock } from "../game/match-rules.js";

const CSS = `
.cfr{position:fixed;inset:0;z-index:120;display:none;color:#eaf2f5;font-family:'Barlow Condensed','Rajdhani',system-ui,sans-serif;
  background:radial-gradient(120% 95% at 50% 18%,rgba(10,16,24,.18),rgba(6,10,16,.44) 80%);
  backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px);
  overflow:auto;opacity:0;transition:opacity .45s ease}
.cfr.on{display:block;opacity:1}
.cfr::before{content:"";position:absolute;inset:0;pointer-events:none;
  background:repeating-linear-gradient(0deg,rgba(255,255,255,.018) 0 1px,transparent 1px 3px);mix-blend-mode:overlay}
.cfr::after{content:"";position:absolute;left:0;right:0;top:0;height:3px;
  background:linear-gradient(90deg,transparent,#ffab52 20%,#67e8ff 50%,#ffab52 80%,transparent)}
.cfr-wrap{position:relative;max-width:1000px;margin:0 auto;padding:26px 26px 40px;min-height:100%;display:flex;flex-direction:column;justify-content:center}
.cfr-head{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;border-bottom:1px solid rgba(150,180,190,.22);padding-bottom:14px}
.cfr-k{font-size:11px;letter-spacing:.38em;color:#8fa3ab;text-transform:uppercase}
.cfr-title{font-size:clamp(38px,7vw,74px);font-weight:800;letter-spacing:.08em;line-height:1;margin:6px 0 0;
  background:linear-gradient(180deg,#fff,#ffc98a);-webkit-background-clip:text;background-clip:text;color:transparent;
  filter:drop-shadow(0 0 26px rgba(255,171,82,.35))}
.cfr-title.lose{background:linear-gradient(180deg,#fff,#8fa3ab);-webkit-background-clip:text;background-clip:text}
.cfr-title.draw{background:linear-gradient(180deg,#fff,#9fd8e8);-webkit-background-clip:text;background-clip:text}
.cfr-badge{text-align:right;flex:0 0 auto}
.cfr-badge .g{font-size:66px;font-weight:800;line-height:.9;color:#ffab52;text-shadow:0 0 30px rgba(255,171,82,.5)}
.cfr-badge .gl{font-size:12px;letter-spacing:.26em;color:#b9c9cf}
.cfr-cols{display:grid;grid-template-columns:1.35fr 1fr;gap:20px;margin-top:22px;flex:0 0 auto}
.cfr-panel{background:linear-gradient(180deg,rgba(12,18,23,.85),rgba(9,14,18,.7));border:1px solid rgba(130,160,170,.2);
  clip-path:polygon(0 0,100% 0,100% calc(100% - 14px),calc(100% - 14px) 100%,0 100%);padding:14px 16px 18px}
.cfr-panel h3{margin:0 0 12px;font-size:12px;letter-spacing:.28em;color:#ffd6a3;text-transform:uppercase;font-weight:700;
  border-left:3px solid #ffab52;padding-left:9px}
.cfr-table{width:100%;border-collapse:collapse;font-size:14px}
.cfr-table th{text-align:left;font-size:10px;letter-spacing:.2em;color:#7f939b;text-transform:uppercase;padding:0 8px 7px;border-bottom:1px solid rgba(130,160,170,.18);font-weight:600}
.cfr-table td{padding:9px 8px;border-bottom:1px solid rgba(130,160,170,.09);font-variant-numeric:tabular-nums}
.cfr-table tr.self td{background:linear-gradient(90deg,rgba(255,171,82,.16),transparent);color:#fff;font-weight:700}
.cfr-table tr.win td:first-child{border-left:3px solid #9dff9a}
.cfr-table .rk{width:38px;color:#ffab52;font-weight:800;font-size:16px}
.cfr-table .sc{color:#67e8ff;font-weight:800;font-size:16px;text-align:right}
.cfr-table .tag{font-size:10px;letter-spacing:.1em;padding:2px 6px;border:1px solid;border-radius:2px}
.cfr-table .tag.mvp{color:#0d1417;background:#ffab52;border-color:#ffab52;font-weight:800}
.cfr-table .tag.me{color:#67e8ff;border-color:rgba(103,232,255,.5)}
.cfr-mvp{display:flex;align-items:center;gap:14px;margin-bottom:16px;padding:12px 14px;
  background:linear-gradient(100deg,rgba(255,171,82,.16),rgba(255,171,82,.02));border:1px solid rgba(255,171,82,.35);
  clip-path:polygon(0 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%)}
.cfr-mvp .crown{font-size:34px;filter:drop-shadow(0 0 12px rgba(255,171,82,.6))}
.cfr-mvp .n{font-size:24px;font-weight:800;letter-spacing:.05em}
.cfr-mvp .s{font-size:12px;color:#b9c9cf;letter-spacing:.1em}
.cfr-stats{display:grid;grid-template-columns:repeat(2,1fr);gap:9px}
.cfr-st{background:rgba(255,255,255,.03);border:1px solid rgba(130,160,170,.14);padding:9px 11px}
.cfr-st .k{font-size:10px;letter-spacing:.18em;color:#8fa3ab;text-transform:uppercase}
.cfr-st .v{font-size:22px;font-weight:800;font-variant-numeric:tabular-nums;color:#fff;margin-top:2px}
.cfr-st .v small{font-size:12px;color:#9fb2b9;font-weight:500}
.cfr-rewards{display:flex;gap:7px;flex-wrap:wrap;margin-top:12px}
.cfr-rewards span{font-size:11px;padding:4px 9px;border:1px solid rgba(255,171,82,.5);color:#ffd6a3;border-radius:2px;letter-spacing:.06em}
.cfr-rewards span.armor{border-color:rgba(157,255,154,.5);color:#b9ffb6}
.cfr-rewards span.laser{border-color:rgba(103,232,255,.5);color:#b6f0ff}
.cfr-empty{font-size:12px;color:#7f939b;margin-top:12px;letter-spacing:.08em}
.cfr-foot{display:flex;gap:12px;justify-content:flex-end;margin-top:22px;flex-wrap:wrap}
.cfr-btn{pointer-events:auto;cursor:pointer;font:700 14px/1 'Barlow Condensed',system-ui,sans-serif;letter-spacing:.14em;
  padding:13px 26px;border:1px solid rgba(160,190,200,.4);background:rgba(255,255,255,.04);color:#dce9ed;
  clip-path:polygon(9px 0,100% 0,100% calc(100% - 9px),calc(100% - 9px) 100%,0 100%,0 9px);transition:.18s}
.cfr-btn:hover{background:rgba(255,255,255,.12);transform:translateY(-2px)}
.cfr-btn.primary{background:linear-gradient(100deg,#ffab52,#ff8c3a);border-color:#ffab52;color:#14191c}
.cfr-btn.primary:hover{box-shadow:0 6px 26px rgba(255,171,82,.35)}
.cfr-in{animation:cfrIn .6s cubic-bezier(.2,.9,.3,1) both}
@keyframes cfrIn{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
.cfr .cfr-head.cfr-in{animation-delay:.05s}.cfr .cfr-cols.cfr-in{animation-delay:.18s}.cfr .cfr-foot.cfr-in{animation-delay:.3s}
@media (max-width:760px){.cfr-cols{grid-template-columns:1fr}.cfr-wrap{padding:18px 14px 30px}}
/* 720p / 笔记本短屏：整体收紧，保证按钮与全部数据不靠滚动就能看到 */
@media (max-height:820px){
  .cfr-wrap{padding:14px 20px 16px}
  .cfr-head{padding-bottom:8px}
  .cfr-title{font-size:clamp(32px,5.5vw,54px)}
  .cfr-badge .g{font-size:52px}
  .cfr-cols{margin-top:12px;gap:12px}
  .cfr-panel{padding:10px 13px 11px}
  .cfr-panel h3{margin-bottom:8px}
  .cfr-table td{padding:5px 8px}
  .cfr-mvp{padding:8px 11px;margin-bottom:9px}
  .cfr-mvp .n{font-size:20px}
  .cfr-stats{gap:6px}
  .cfr-st{padding:6px 9px}
  .cfr-st .v{font-size:18px}
  .cfr-rewards{margin-top:8px}
  .cfr-foot{margin-top:12px}
  .cfr-btn{padding:9px 20px}
}
`;

const REASON = {
  time: "时间到 · 战斗结束",
  dead: "突击手阵亡",
  quit: "主动结束行动",
  laststand: "对手离场",
};

export function createResultScreen(context) {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = document.createElement("div");
  root.className = "cfr";
  root.innerHTML = `
    <div class="cfr-wrap">
      <div class="cfr-head cfr-in">
        <div><div class="cfr-k">奶蛙突击 · 月渡雨巷 · 战后结算</div><h1 class="cfr-title" data-f="title">战斗结束</h1>
          <div class="cfr-k" data-f="sub" style="margin-top:8px"></div></div>
        <div class="cfr-badge"><div class="g" data-f="grade">S</div><div class="gl" data-f="gradelabel">评级</div></div>
      </div>
      <div class="cfr-cols cfr-in">
        <div class="cfr-panel">
          <h3 data-f="tablehead">战绩排行 / STANDINGS</h3>
          <div data-f="mvp"></div>
          <table class="cfr-table"><thead><tr>
            <th>#</th><th>玩家</th><th>得分</th><th>击杀</th><th>阵亡</th><th></th>
          </tr></thead><tbody data-f="rows"></tbody></table>
        </div>
        <div class="cfr-panel">
          <h3>本局数据 / PERFORMANCE</h3>
          <div class="cfr-stats" data-f="stats"></div>
          <h3 style="margin-top:18px">解锁的特殊武器</h3>
          <div class="cfr-rewards" data-f="rewards"></div>
          <div class="cfr-empty" data-f="empty"></div>
        </div>
      </div>
      <div class="cfr-foot cfr-in" data-f="foot"></div>
    </div>`;
  document.body.appendChild(root);
  const f = (n) => root.querySelector(`[data-f="${n}"]`);

  let actions = {};

  function show(d) {
    const solo = (d.mode || "solo") !== "mp";
    const players = (d.players || []).slice();
    players.sort(
      (a, b) =>
        (b.score || 0) - (a.score || 0) ||
        (b.kills || 0) - (a.kills || 0) ||
        (a.deaths || 0) - (b.deaths || 0),
    );
    const me = players.find((p) => p.self) || players[0] || {};
    const top = players[0] || {};
    const isWin = solo ? true : d.isWinner != null ? !!d.isWinner : !!me.winner;
    const isDraw = !solo && d.draw;

    const title = f("title");
    title.className = "cfr-title" + (isDraw ? " draw" : isWin ? "" : " lose");
    title.textContent = solo
      ? "战斗结束"
      : isDraw
        ? "平局"
        : isWin
          ? "胜 利"
          : "失 败";
    f("sub").textContent =
      (REASON[d.reason] || "战斗结束") +
      (d.reason === "time" ? " · 10 分钟限时已到" : "") +
      (solo ? " · 总得分已统计" : " · 得分最高者获胜");
    f("tablehead").textContent = solo
      ? "本局战绩 / RESULT"
      : "战绩排行 / STANDINGS";

    const grade = d.grade || { rank: "—", label: "战斗结束" };
    (f("grade").textContent = grade.rank,
      (f("gradelabel").textContent = grade.label));

    // MVP：联机取榜首，单机取自己。
    const mvp = solo ? me : top;
    f("mvp").innerHTML = mvp && mvp.name
      ? `<div class="cfr-mvp"><div class="crown">★</div><div>
          <div class="n">${escapeHtml(mvp.name)}</div>
          <div class="s">${solo ? "MVP · 本局最高得分" : "MVP · 全场得分最高"} · ${mvp.score || 0} 分 · ${mvp.kills || 0} 击杀</div>
        </div></div>`
      : "";

    f("rows").innerHTML = players.length
      ? players
          .map((p, i) => {
            const tags = [];
            i === 0 && tags.push('<span class="tag mvp">MVP</span>');
            p.self && tags.push('<span class="tag me">我</span>');
            return `<tr class="${p.self ? "self" : ""} ${p.winner ? "win" : ""}">
              <td class="rk">${i + 1}</td>
              <td>${escapeHtml(p.name || "?")}</td>
              <td class="sc">${p.score || 0}</td>
              <td>${p.kills || 0}</td>
              <td>${p.deaths || 0}</td>
              <td>${tags.join("")}</td></tr>`;
          })
          .join("")
      : `<tr><td colspan="6" style="color:#7f939b">暂无数据</td></tr>`;

    const acc = d.accuracy;
    const st = [
      ["总得分", String(d.score != null ? d.score : me.score || 0)],
      ["击杀 / 阵亡", `${d.kills != null ? d.kills : me.kills || 0} <small>/ ${d.deaths != null ? d.deaths : me.deaths || 0}</small>`],
      ["命中率", acc == null ? "—" : Math.round(acc * 100) + "<small>%</small>"],
      ["点亮灯塔", `${d.towers != null ? d.towers : 0} <small>/ 3</small>`],
      ["作战时长", d.clock || fmtClock(d.time || 0)],
      ["爆头", String(d.headshots || 0)],
    ];
    f("stats").innerHTML = st
      .map(([k, v]) => `<div class="cfr-st"><div class="k">${k}</div><div class="v">${v}</div></div>`)
      .join("");

    const rw = d.rewards || [];
    f("rewards").innerHTML = rw.length
      ? rw
          .map((r) => {
            const name = typeof r === "string" ? r : r.name;
            const key = typeof r === "string" ? "" : r.key;
            const cls = key === "armor" ? "armor" : key === "laser" ? "laser" : "";
            return `<span class="${cls}">${escapeHtml(name)}</span>`;
          })
          .join("")
      : "";
    f("empty").textContent = rw.length ? "" : "本局未点亮灯塔，未获得特殊武器。";

    actions = d.actions || {};
    const btns = [];
    actions.primary &&
      btns.push(`<button class="cfr-btn primary" data-a="primary">${escapeHtml(actions.primary.label)}</button>`);
    actions.secondary &&
      btns.push(`<button class="cfr-btn" data-a="secondary">${escapeHtml(actions.secondary.label)}</button>`);
    actions.tertiary &&
      btns.push(`<button class="cfr-btn" data-a="tertiary">${escapeHtml(actions.tertiary.label)}</button>`);
    f("foot").innerHTML = btns.join("");
    root.classList.add("on");
    // 入场动画重放
    root.querySelectorAll(".cfr-in").forEach((n) => {
      n.style.animation = "none";
      void n.offsetWidth;
      n.style.animation = "";
    });
  }

  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-a]");
    if (!b) return;
    const a = actions[b.dataset.a];
    a && a.fn && (hide(), a.fn());
  });

  function hide() {
    root.classList.remove("on");
  }

  return { show, hide, root, get open() { return root.classList.contains("on"); } };
}

function escapeHtml(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]),
  );
}
