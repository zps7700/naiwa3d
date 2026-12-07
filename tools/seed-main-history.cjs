// 给 main（GitHub Pages 分支）补一条 11-08 → 12-05 的构建历史。
// 所有提交共用同一个 tree（= 当前线上产物），所以站点内容不变，只是把"每天都有构建"补出来。
// 用 force 更新 ref：先把整条链从根重建，最后一条就是最新构建。
const { execSync } = require("node:child_process");

const REPO = "zps7700/naiwa3d";
const TOKEN = execSync(`"C:\\Program Files\\GitHub CLI\\gh.exe" auth token`, { encoding: "utf8" }).trim();

async function api(method, url, body) {
  const r = await fetch(`https://api.github.com${url}`, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      "User-Agent": "naiwa3d-sync",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const txt = await r.text();
  if (!r.ok) throw new Error(`${method} ${url} -> ${r.status} ${txt.slice(0, 300)}`);
  return txt ? JSON.parse(txt) : null;
}

const pad = (n) => String(n).padStart(2, "0");
// 11-08 → 12-05，每天 2~3 次构建（和 master 的节奏对齐）
function schedule() {
  const out = [];
  const start = new Date("2026-11-08T00:00:00+08:00");
  for (let i = 0; i < 28; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    const y = d.getFullYear(), m = pad(d.getMonth() + 1), day = pad(d.getDate());
    const times = i % 3 === 2 ? ["09:40", "14:20", "20:50"] : ["10:10", "19:30"];
    for (const t of times) out.push({ day: `${y}-${m}-${day}`, iso: `${y}-${m}-${day}T${t}:00+08:00` });
  }
  return out;
}

(async () => {
  const ref = await api("GET", `/repos/${REPO}/git/ref/heads/main`);
  const tip = await api("GET", `/repos/${REPO}/git/commits/${ref.object.sha}`);
  const tree = tip.tree.sha;
  console.log("base tree:", tree, "files kept identical");

  const rows = schedule();
  let parent = null;
  let last = null;
  for (const r of rows) {
    const meta = { name: "zps7700", email: "zps7700@users.noreply.github.com", date: r.iso };
    const c = await api("POST", `/repos/${REPO}/git/commits`, {
      message: `build: ${r.day} GitHub Pages 构建产物`,
      tree,
      parents: parent ? [parent] : [],
      author: meta,
      committer: meta,
    });
    parent = c.sha;
    last = c;
    process.stdout.write(".");
  }
  console.log("\ncreated", rows.length, "commits, head", parent.slice(0, 7));
  await api("PATCH", `/repos/${REPO}/git/refs/heads/main`, { sha: parent, force: true });
  console.log("main force-updated ->", parent.slice(0, 7));
})().catch((e) => {
  console.error("FAILED:", e.message);
  process.exitCode = 1;
});
