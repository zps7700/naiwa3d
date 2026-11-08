// 临时：用 Git Data API 把 dist 推送到 zps7700/naiwa3d 的 main（GitHub Pages 源）
import fs from "node:fs";
import path from "node:path";

const token = process.env.GHTOKEN;
const repo = "zps7700/naiwa3d";
const branch = "main";
const distDir = path.resolve("dist");
const api = "https://api.github.com";

if (!token) throw new Error("GHTOKEN missing");

async function gh(p, init = {}) {
  const res = await fetch(api + p, {
    ...init,
    headers: {
      Authorization: `token ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "trae",
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${init.method || "GET"} ${p} -> ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

function walk(dir, base = "") {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? base + "/" + e.name : e.name;
    if (e.isDirectory()) out.push(...walk(path.join(dir, e.name), rel));
    else if (!e.name.endsWith(".map")) out.push(rel);
  }
  return out;
}

const ref = await gh(`/repos/${repo}/git/ref/heads/${branch}`);
const parent = ref.object.sha;
const commit = await gh(`/repos/${repo}/git/commits/${parent}`);

const files = walk(distDir);
console.log("files:", files.length);

const entries = [];
for (const rel of files) {
  const buf = fs.readFileSync(path.join(distDir, rel));
  const blob = await gh(`/repos/${repo}/git/blobs`, {
    method: "POST",
    body: JSON.stringify({ content: buf.toString("base64"), encoding: "base64" }),
  });
  entries.push({ path: rel, mode: "100644", type: "blob", sha: blob.sha });
  console.log(" blob", rel, buf.length);
}

const tree = await gh(`/repos/${repo}/git/trees`, {
  method: "POST",
  body: JSON.stringify({ tree: entries }),
});

const newCommit = await gh(`/repos/${repo}/git/commits`, {
  method: "POST",
  body: JSON.stringify({
    message: "fix: 角色模型随主包并行下载，启动阶段等 GLB 落地，避免弱网下奶蛙/噜噜消失",
    tree: tree.sha,
    parents: [parent],
  }),
});

await gh(`/repos/${repo}/git/refs/heads/${branch}`, {
  method: "PATCH",
  body: JSON.stringify({ sha: newCommit.sha, force: false }),
});

console.log("pushed", newCommit.sha, "prev", parent, "oldTree", commit.tree.sha.slice(0, 7));
