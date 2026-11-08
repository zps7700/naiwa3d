// 临时：分别求解左右臂两段旋转角（右手握把、左手托护木）。
const S = [0.185, 0.735, 0.0];
const E = [0.225, 0.6, 0.02];
const H = [0.245, 0.365, 0.02];

function rotX(p, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
}
function rotZ(p, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const rot = (p, x, z, o) => add(rotZ(rotX(sub(p, o), x), z), o);

function solve(target) {
  let best = null;
  for (let x1 = -1.2; x1 <= 0.3; x1 += 0.05)
    for (let z1 = -0.8; z1 <= 0.3; z1 += 0.05)
      for (let x2 = -1.7; x2 <= 0.3; x2 += 0.05)
        for (let z2 = -1.0; z2 <= 0.3; z2 += 0.05) {
          const E1 = rot(E, x1, z1, S), H1 = rot(H, x1, z1, S), H2 = rot(H1, x2, z2, E1);
          const d = Math.hypot(H2[0] - target[0], H2[1] - target[1], H2[2] - target[2]);
          if (!best || d < best.d) best = { d, x1, z1, x2, z2, E1, H2 };
        }
  return best;
}

// 右手：胸前偏右、略高（握把）；左手：中线附近、略低（托护木）
const right = solve([0.1, 0.66, 0.25]);
const left = solve([0.14, 0.62, 0.32]);
const fmt = (r) =>
  `x1=${r.x1.toFixed(2)} z1=${r.z1.toFixed(2)} x2=${r.x2.toFixed(2)} z2=${r.z2.toFixed(2)} err=${r.d.toFixed(3)} hand=${r.H2.map((v) => v.toFixed(3)).join(",")}`;
console.log("right", fmt(right));
console.log("left ", fmt(left));
