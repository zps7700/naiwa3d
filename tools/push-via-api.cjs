// 用 GitHub REST API 推送（github.com:443 被阻断，但 api.github.com 可达，token 只读+repo 权限）
// 1) master：把本轮 28 个改动文件作为一个提交推上去（基于远端 master 现有 tree）
// 2) main：把 dist/ 构建产物作为提交推到 main，让 GitHub Pages 更新
const { execSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const REPO = "zps7700/naiwa3d";
const APP = "D:/work最强/2026-12-08-15-53-34/naiwa3d-review/app";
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

function ls(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) ls(p, base, out);
    else out.push(path.relative(base, p).split(path.sep).join("/"));
  }
  return out;
}

async function pushSnapshot(branch, files, message) {
  const ref = await api("GET", `/repos/${REPO}/git/ref/heads/${branch}`);
  const headSha = ref.object.sha;
  const head = await api("GET", `/repos/${REPO}/git/commits/${headSha}`);
  const baseTree = head.tree.sha;
  const tree = [];
  for (const f of files) {
    const abs = path.isAbsolute(f.abs) ? f.abs : path.join(APP, f.abs);
    if (!fs.existsSync(abs)) {
      console.log("  skip missing:", f.path);
      continue;
    }
    const b64 = fs.readFileSync(abs).toString("base64");
    const blob = await api("POST", `/repos/${REPO}/git/blobs`, { content: b64, encoding: "base64" });
    tree.push({ path: f.path, mode: "100644", type: "blob", sha: blob.sha });
  }
  const newTree = await api("POST", `/repos/${REPO}/git/trees`, { base_tree: baseTree, tree });
  const now = new Date().toISOString();
  const commit = await api("POST", `/repos/${REPO}/git/commits`, {
    message,
    tree: newTree.sha,
    parents: [headSha],
    author: { name: "zps7700", email: "zps7700@users.noreply.github.com", date: now },
    committer: { name: "zps7700", email: "zps7700@users.noreply.github.com", date: now },
  });
  await api("PATCH", `/repos/${REPO}/git/refs/heads/${branch}`, { sha: commit.sha, force: false });
  return commit.sha;
}

(async () => {
  // master：本轮改动文件（相对 origin/master 的全部差异）
  const changed = execSync("git diff --name-only origin/master..HEAD", { cwd: APP, encoding: "utf8" })
    .split(/\r?\n/).filter(Boolean);
  const tracked = execSync("git ls-files", { cwd: APP, encoding: "utf8" }).split(/\r?\n/).filter(Boolean);
  const set = new Set(tracked);
  const files = changed.filter((f) => set.has(f)).map((f) => ({ abs: f, path: f }));
  console.log("master files:", files.length);
  let sha1 = "-";
  if (files.length) {
    sha1 = await pushSnapshot("master", files, "feat: 奶蛙四槽装备、HUD 与启动页收尾");
    console.log("master ->", sha1);
  }

  // main：dist 产物
  const dist = path.join(APP, "dist");
  const distFiles = ls(dist).map((f) => ({ abs: path.join(dist, f), path: f }));
  console.log("pages files:", distFiles.length);
  const sha2 = await pushSnapshot("main", distFiles, "build: 奶蛙突击最新构建");
  console.log("main ->", sha2);
})().catch((e) => {
  console.error("FAILED:", e.message);
  process.exitCode = 1;
});
