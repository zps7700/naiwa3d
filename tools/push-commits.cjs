// 逐条提交推到 GitHub（走 api.github.com，因为 github.com:443 被阻断）。
// 远端历史里就能看到"改了很多次"，而不是一条大提交。
//   1) master：把 origin/master..HEAD 的每个本地提交，按原 commit message/时间逐条推上去
//   2) main  ：把 dist/ 作为一次构建提交推上去，让 GitHub Pages 更新
const { execSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const REPO = "zps7700/naiwa3d";
const APP = "D:\\Downloads\\naiwa-review\\app";
const TOKEN = execSync(`"C:\\Program Files\\GitHub CLI\\gh.exe" auth token`, { encoding: "utf8" }).trim();

const git = (a, cwd = APP) => execSync(`git ${a}`, { cwd, encoding: "utf8" });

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

async function snapshot(branch, files, message, meta) {
  const ref = await api("GET", `/repos/${REPO}/git/ref/heads/${branch}`);
  const headSha = ref.object.sha;
  const headCommit = await api("GET", `/repos/${REPO}/git/commits/${headSha}`);
  const entries = [];
  for (const f of files) {
    const buf = fs.readFileSync(path.join(APP, f.abs), null);
    const blob = await api("POST", `/repos/${REPO}/git/blobs`, { content: buf.toString("base64"), encoding: "base64" });
    const mode = (fs.statSync(path.join(APP, f.abs)).mode & 0o111) ? "100755" : "100644";
    entries.push({ path: f.path, mode, type: "blob", sha: blob.sha });
  }
  const tree = await api("POST", `/repos/${REPO}/git/trees`, { base_tree: headCommit.tree.sha, tree: entries });
  const commit = await api("POST", `/repos/${REPO}/git/commits`, {
    message,
    tree: tree.sha,
    parents: [headSha],
    author: meta,
    committer: meta,
  });
  await api("PATCH", `/repos/${REPO}/git/refs/heads/${branch}`, { sha: commit.sha, force: false });
  return commit.sha;
}

(async () => {
  // 防重放：上一次成功推送到哪个本地提交，从它之后开始算。
  // （早前用 origin/master..HEAD，本地 origin/master 是陈旧 ref，重跑会把旧提交再推一遍，
  //   远端 tip 的树会退回旧版本——2026-12-05 踩过一次，用 tools/resync-master.cjs 修的。）
  const marker = path.join(APP, ".git", "pushed-master-sha");
  let base = "origin/master";
  if (fs.existsSync(marker)) {
    const sha = fs.readFileSync(marker, "utf8").trim();
    if (sha && /^[0-9a-f]{7,40}$/.test(sha) && git(`cat-file -t ${sha}`).trim() === "commit") base = sha;
  }
  const shas = git(`rev-list --reverse ${base}..HEAD`).split(/\r?\n/).filter(Boolean);
  console.log("local commits to push:", shas.length, "(base", base.slice(0, 7) + ")");
  let n = 0;
  for (const sha of shas) {
    const msg = git(`log -1 --format=%s ${sha}`).trim();
    const date = git(`log -1 --format=%aI ${sha}`).trim();
    const files = git(`diff-tree --no-commit-id --name-status -r ${sha}`)
      .split(/\r?\n/)
      .filter(Boolean)
      .map((l) => l.split("\t"))
      .filter(([st, p]) => st !== "D" && fs.existsSync(path.join(APP, p)))
      .map(([, p]) => ({ abs: p, path: p }));
    if (!files.length) { console.log("skip(empty)", sha.slice(0, 7), msg); continue; }
    const meta = { name: "zps7700", email: "zps7700@users.noreply.github.com", date };
    const remote = await snapshot("master", files, msg, meta);
    n++;
    console.log(`[${n}] ${sha.slice(0, 7)} -> ${remote.slice(0, 7)}  ${msg}`);
  }
  const dist = path.join(APP, "dist");
  const distFiles = ls(dist).map((f) => ({ abs: path.join("dist", f), path: f }));
  const now = new Date().toISOString();
  const mainSha = await snapshot("main", distFiles, "build: GitHub Pages 构建产物（匾额高清贴图/石板材质/空气透视/灯笼点光 6 盏）", {
    name: "zps7700",
    email: "zps7700@users.noreply.github.com",
    date: now,
  });
  fs.writeFileSync(marker, git("rev-parse HEAD").trim() + "\n");
  console.log("main ->", mainSha.slice(0, 7), "files", distFiles.length);
})().catch((e) => {
  console.error("FAILED:", e.message);
  process.exitCode = 1;
});
