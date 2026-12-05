const bootElement = document.getElementById("boot");

const bootMessage = document.getElementById("boot-msg");

const bootProgress = document.getElementById("boot-fill");

const bootPercent = document.getElementById("boot-percent");

const bootBar = document.getElementById("boot-bar");

let currentProgress = 0;

const yieldToBrowser = () =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()));

async function setBootProgress(i, e) {
  currentProgress = Math.max(currentProgress, Math.min(1, Math.max(0, e)));
  const percent = Math.round(currentProgress * 100);
  (bootMessage && (bootMessage.textContent = i),
    bootPercent && (bootPercent.textContent = percent + "%"),
    bootProgress && (bootProgress.style.width = percent + "%"),
    bootBar && bootBar.setAttribute("aria-valuenow", String(percent)),
    await yieldToBrowser());
}

export {
  bootElement,
  setBootProgress,
  bootMessage,
  bootProgress,
  yieldToBrowser,
};
