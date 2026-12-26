import { mountBootFrog } from "./boot-frog.js";

const bootElement = document.getElementById("boot");

const bootMessage = document.getElementById("boot-msg");

const bootProgress = document.getElementById("boot-fill");

const bootPercent = document.getElementById("boot-percent");

const bootBar = document.getElementById("boot-bar");

const bootPhase = document.getElementById("bx-phase");

const bootLog = document.getElementById("bx-log");

const bootClock = document.getElementById("bx-clock");

const bootBustCanvas = document.getElementById("bx-bust");

let currentProgress = 0;

const t0 = performance.now();

const lines = [];

const yieldToBrowser = () =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()));

// 按进度切换战术阶段标签，让启动屏像真正的部署终端而不是一根进度条。
function phaseOf(p) {
  if (p < 0.1) return "INITIALIZING";
  if (p < 0.5) return "CORE SYSTEMS";
  if (p < 0.7) return "WORLD GEN";
  if (p < 0.85) return "ASSET STREAM";
  if (p < 1) return "SHADER WARMUP";
  return "DEPLOY READY";
}

function stamp() {
  const s = (performance.now() - t0) / 1000;
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}

async function setBootProgress(i, e) {
  currentProgress = Math.max(currentProgress, Math.min(1, Math.max(0, e)));
  const p = currentProgress,
    percent = Math.round(p * 100);
  (bootMessage && (bootMessage.textContent = i),
    bootPercent && (bootPercent.textContent = percent + "%"),
    bootProgress && (bootProgress.style.width = percent + "%"),
    bootBar && bootBar.setAttribute("aria-valuenow", String(percent)),
    bootElement && bootElement.style.setProperty("--bx-p", String(p)),
    bootPhase && (bootPhase.textContent = phaseOf(p)),
    bootClock && (bootClock.textContent = stamp()));
  // 日志只保留最近三行，避免启动阶段频繁写 DOM 造成额外开销。
  if (bootLog && i) {
    lines.push({ t: stamp(), msg: i, phase: phaseOf(p) });
    if (lines.length > 3) lines.shift();
    bootLog.replaceChildren(
      ...lines.map((l) => {
        const d = document.createElement("div");
        const b = document.createElement("b");
        b.textContent = `[${l.t}] ${l.phase}`;
        d.append(b, document.createTextNode(l.msg));
        return d;
      }),
    );
  }
  await yieldToBrowser();
}

// 左侧半身像在启动层可见期间实时渲染，boot 接近就绪时主动停帧并延后释放上下文，
// 避免与主 3D 场景首帧动画争抢 GPU/CPU。
let bootFrogHandle = null;
if (bootBustCanvas) {
  try {
    bootFrogHandle = mountBootFrog(bootBustCanvas, bootElement);
  } catch (e) {
    console.warn("[boot] frog bust skipped: " + e);
  }
}

function stopBootFrog() {
  try {
    bootFrogHandle && bootFrogHandle.stop && bootFrogHandle.stop();
  } catch {}
}

export {
  bootElement,
  setBootProgress,
  bootMessage,
  bootProgress,
  yieldToBrowser,
  stopBootFrog,
};
