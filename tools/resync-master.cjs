// 把本地 HEAD 的完整工作树一次性推到 master，用来修复被"重放提交"覆盖掉的 tip 树。
// （push-commits.cjs 重跑时会把已推过的旧提交再推一遍，tip 树会退回到旧版本）
const { execSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const REPO = "zps7700/naiwa3d";
const APP = "D:\\Downloads\\naiwa-review\\app";
const TOKEN = execSync(`"C:\\Program Files\\GitHub CLI\\gh.exe" auth token`, { encoding: "utf8" }).trim();
const git = (a) => execSync(`git ${a}`, { cwd: APP, encoding: "utf8" });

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

(async () => {
  const files = git("ls-files").split(/\r?\n/).filter(Boolean);
  console.log("tracked files:", files.length);
  const entries = [];
  for (const f of files) {
    const abs = path.join(APP, f);
    if (!fs.existsSync(abs)) continue;
    const buf = fs.readFileSync(abs);
    const blob = await api("POST", `/repos/${REPO}/git/blobs`, { content: buf.toString("base64"), encoding: "base64" });
    const mode = fs.statSync(abs).mode & 0o111 ? "100755" : "100644";
    entries.push({ path: f, mode, type: "blob", sha: blob.sha });
  }
  const tree = await api("POST", `/repos/${REPO}/git/trees`, { tree: entries });
  const ref = await api("GET", `/repos/${REPO}/git/ref/heads/master`);
  const now = new Date().toISOString();
  const meta = { name: "zps7700", email: "zps7700@users.noreply.github.com", date: now };
  const commit = await api("POST", `/repos/${REPO}/git/commits`, {
    message: "sync: 以本地 HEAD 的完整树修正 master（修复重放提交导致 tip 回退）",
    tree: tree.sha,
    parents: [ref.object.sha],
    author: meta,
    committer: meta,
  });
  await api("PATCH", `/repos/${REPO}/git/refs/heads/master`, { sha: commit.sha, force: false });
  console.log("master ->", commit.sha, "tree", tree.sha, "blobs", entries.length);
})().catch((e) => {
  console.error("FAILED:", e.message);
  process.exitCode = 1;
});
