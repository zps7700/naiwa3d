// 弹药箱：程序化几何 + InstancedMesh 合批、充足布点、自动刷新、带世界标记与屏幕提示。
// 14 个箱子 × 7 个零件原本是 98 个独立网格（≈98 draw call）。现在按材质合成
// 7 个 InstancedMesh，draw call 降到 7，几何 / 材质 / 光柱脉动全部保留：
// 纯代码 three.js，零位图零外部资源，画质不变而帧率不再被补给系统拖住。
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  ShaderMaterial,
  TorusGeometry,
  Vector3,
  AdditiveBlending,
  DoubleSide,
} from "../vendor/three-r180.js";
import { mergeGeometryParts, transformGeometry } from "../core/geometry.js";

const CRATE_COUNT = 14;
const PICK_RANGE = 2.6;
const RESPAWN_SECONDS = 12;
const AMMO_PER_CRATE = 90;

const MAT = {
  box: new MeshStandardMaterial({ color: 0x3a4640, roughness: 0.62, metalness: 0.45 }),
  lid: new MeshStandardMaterial({ color: 0x26302c, roughness: 0.55, metalness: 0.55 }),
  band: new MeshStandardMaterial({ color: 0xb9884a, roughness: 0.4, metalness: 0.7 }),
  glow: new MeshBasicMaterial({
    color: 0xffbf5e,
    transparent: !0,
    opacity: 0.62,
    blending: AdditiveBlending,
    depthWrite: !1,
    toneMapped: !1,
  }),
  // 柔雾渐隐金辉气柱：顶端与圆柱边缘按视角菲涅尔自然化入雨雾，避免街景出现生硬黄色锥柱
  beam: new ShaderMaterial({
    name: "ammo-crate-aura",
    transparent: !0,
    depthWrite: !1,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uAlpha: { value: 0.24 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNrm;
      varying vec3 vView;
      void main() {
        vUv = uv;
        vec4 lp = vec4(position, 1.0);
        vec3 ln = normal;
        #ifdef USE_INSTANCING
          lp = instanceMatrix * lp;
          ln = mat3(instanceMatrix) * ln;
        #endif
        vec4 mv = modelViewMatrix * lp;
        vNrm = normalize(normalMatrix * ln + vec3(0.0, 0.0, 1e-6));
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uAlpha;
      varying vec2 vUv;
      varying vec3 vNrm;
      varying vec3 vView;
      void main() {
        float vFade = smoothstep(0.0, 0.12, vUv.y) * pow(1.0 - vUv.y, 1.45);
        float edge = pow(abs(dot(normalize(vNrm), normalize(vView))), 1.15);
        float wisp = 0.84 + 0.16 * sin(vUv.y * 14.0 - uTime * 2.4 + vUv.x * 6.28318);
        float a = vFade * edge * wisp * uAlpha;
        if (a < 0.003) discard;
        vec3 col = mix(vec3(1.0, 0.72, 0.28), vec3(1.0, 0.88, 0.56), (1.0 - vUv.y) * 0.65);
        gl_FragColor = vec4(col * a, a);
      }`,
  }),
};

const GEO = {
  box: new BoxGeometry(0.62, 0.42, 0.42),
  lid: new BoxGeometry(0.66, 0.07, 0.46),
  band: new BoxGeometry(0.66, 0.045, 0.46),
  // 十字徽标与地面光环同用 MAT.glow 且相对位置固定，预合批为单个几何体（7 -> 5 InstancedMesh）
  glowTrim: mergeGeometryParts([
    transformGeometry(new BoxGeometry(0.24, 0.045, 0.06), { p: [0, 0.455, 0] }),
    transformGeometry(new BoxGeometry(0.24, 0.045, 0.06), {
      p: [0, 0.455, 0],
      r: [0, Math.PI / 2, 0],
    }),
    transformGeometry(new TorusGeometry(0.46, 0.018, 6, 24), {
      p: [0, 0.04, 0],
      r: [Math.PI / 2, 0, 0],
    }),
  ]),
  beam: new CylinderGeometry(0.06, 0.25, 2.05, 12, 1, !0),
};

// 每个零件一份 InstancedMesh：姿态在初始化时写入实例矩阵，拾取 / 刷新时
// 只把对应实例缩放到 0 隐藏，不新建 / 销毁对象，也不产生常驻 draw call。
const PARTS = [
  { name: "box", geo: GEO.box, mat: MAT.box, y: 0.21 },
  { name: "lid", geo: GEO.lid, mat: MAT.lid, y: 0.45 },
  { name: "band", geo: GEO.band, mat: MAT.band, y: 0.3 },
  { name: "glowTrim", geo: GEO.glowTrim, mat: MAT.glow, y: 0 },
  { name: "beam", geo: GEO.beam, mat: MAT.beam, y: 1.08 },
];

function pickPositions(context) {
  const lv = context.level || {},
    pts = [],
    home = (lv.playerStart && lv.playerStart.pos) || new Vector3(0, 0, 0);
  const push = (p, tag) => {
    p && pts.push({ pos: new Vector3(p.x, p.y || 0, p.z), tag });
  };
  for (const o of lv.objectives || []) push(o.pos, "objective");
  for (const s of lv.enemySpawns || [])
    s && s.type !== "air" && push(s.pos, "spawn");
  // 在已知点之间插值补点，保证「充足」；同时按最小间距去重。
  const out = [];
  const phys = context.physics;
  const nav = phys && phys.nav;
  const relays = lv.objectives || [];
  const take = (raw) => {
    const p = raw.clone();
    // 推离墙体/柱子/灯塔，避免补给箱嵌入建筑物或与任务灯塔穿模，并严密贴合所在地面高度。
    if (phys && phys.resolveCircle) phys.resolveCircle(p, 0.65, 1.2, 0.38);
    if (nav && nav.isWalkable && !nav.isWalkable(p.x, p.z)) return !1;
    if (p.x > 15.8 && p.x < 30.6) return !1;
    if (Math.hypot(p.x - home.x, p.z - home.z) < 4.5) return !1;
    for (const r of relays)
      if (r && r.pos && Math.hypot(r.pos.x - p.x, r.pos.z - p.z) < 2.1) return !1;
    for (const q of out)
      if (Math.hypot(q.x - p.x, q.z - p.z) < 5.5) return !1;
    if (phys && phys.groundHeight) {
      const gy = phys.groundHeight(p.x, p.z, 2.0);
      if (gy < -0.4) return !1;
      p.y = gy;
    }
    return (out.push(p), !0);
  };
  for (const p of pts) take(p.pos);
  for (let i = 0; i < pts.length && out.length < CRATE_COUNT; i++) {
    const a = pts[i].pos,
      b = pts[(i + 3) % pts.length].pos;
    for (const f of [0.33, 0.66]) {
      const p = new Vector3(a.x + (b.x - a.x) * f, 0, a.z + (b.z - a.z) * f);
      if (take(p) && out.length >= CRATE_COUNT) break;
    }
  }
  // 兜底：围绕出生点多圈探测合法可通行点（带迭代上限防止阻塞）
  for (let i = 0; i < 84 && out.length < CRATE_COUNT; i++) {
    const a = (i / 14) * Math.PI * 2 + Math.floor(i / 14) * 0.25,
      r = 6.5 + (i % 6) * 4.2;
    take(new Vector3(home.x + Math.cos(a) * r, 0, home.z + Math.sin(a) * r));
  }
  return out.slice(0, CRATE_COUNT);
}

export function createAmmoCrates(context) {
  const group = new Group();
  group.name = "ammo-crates";
  const meshes = PARTS.map((part) => {
    const m = new InstancedMesh(part.geo, part.mat, CRATE_COUNT);
    m.name = "ammo-crate-" + part.name;
    m.frustumCulled = !1;
    m.castShadow = !1;
    m.receiveShadow = !1;
    group.add(m);
    return m;
  });
  const dummy = new Object3D();
  const crates = [];
  let near = -1,
    lastNear = -2,
    promptT = 0,
    lastMsg = -1,
    announced = !1;

  function writeInstance(i, visible) {
    const c = crates[i],
      s = visible ? 1 : 0;
    for (let k = 0; k < PARTS.length; k++) {
      const part = PARTS[k];
      dummy.position.set(c.pos.x, c.pos.y + part.y, c.pos.z);
      dummy.rotation.set(part.rx || 0, part.ry || 0, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      meshes[k].setMatrixAt(i, dummy.matrix);
    }
    for (const m of meshes) m.instanceMatrix.needsUpdate = !0;
  }

  function setVisible(i, v) {
    const c = crates[i];
    if (!c || c.visible === v) return;
    c.visible = v;
    writeInstance(i, v);
  }

  const positions = pickPositions(context);
  for (let i = 0; i < CRATE_COUNT; i++) {
    const pos = positions[i] || (positions[0] || new Vector3());
    crates.push({ i, pos: pos.clone(), cd: 0, visible: i < positions.length });
    writeInstance(i, crates[i].visible);
  }
  context.scene.add(group);

  function refill(c) {
    try {
      context.weapon && context.weapon.addAmmo && context.weapon.addAmmo(AMMO_PER_CRATE);
    } catch {}
    try {
      context.weapon && context.weapon.refillThrowables && context.weapon.refillThrowables();
    } catch {}
    try {
      context.special && context.special.refill && context.special.refill();
    } catch {}
    ((c.cd = RESPAWN_SECONDS),
      setVisible(c.i, !1),
      context.hud && context.hud.warn && context.hud.warn("弹药已补满 · 投掷物 / 特殊武器已装填", 2.4),
      context.hud && context.hud.message && context.hud.message("补给完成", 1.5),
      context.events.emit("ammo:refill", { pos: c.pos.clone() }));
  }

  function update(dt) {
    const p = context.player,
      input = context.input,
      hud = context.hud;
    if (!p) return;
    near = -1;
    let best = PICK_RANGE;
    for (let i = 0; i < crates.length; i++) {
      const c = crates[i];
      if (c.cd > 0) {
        c.cd = Math.max(0, c.cd - dt);
        if (c.cd <= 0) {
          setVisible(i, !0);
          context.events.emit("ammo:respawn", { pos: c.pos.clone() });
        }
      }
      if (!c.visible) continue;
      const d = Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z);
      d < best && ((best = d), (near = i));
    }
    // 共享材质的整体脉动：0 额外 draw call，也不用每帧改实例矩阵。
    const t = (context.time && context.time.t) || 0;
    ((MAT.beam.uniforms.uTime.value = t),
      (MAT.beam.uniforms.uAlpha.value = 0.36 + 0.10 * (0.5 + 0.5 * Math.sin(t * 2.1))),
      (MAT.glow.opacity = 0.60 + 0.14 * Math.sin(t * 2.7)));
    // HUD 只在「最近箱子」变化时写 DOM，避免每帧 textContent / classList 抖动。
    if (near !== lastNear) {
      lastNear = near;
      hud && hud.setSupply && hud.setSupply(near < 0 ? null : {
        label: "弹药箱 · 补给",
        key: "E",
        detail: `主武器 +${AMMO_PER_CRATE} · 投掷物 / 特殊武器补满`,
      });
    }
    if (near < 0) {
      promptT = 0;
      return;
    }
    const c = crates[near];
    if (!announced) {
      announced = !0;
      hud && hud.message && hud.message("发现弹药箱 · 按 E 补给全部装备", 2.6);
    }
    const holding = input && input.down && input.down("interact");
    if (holding) {
      promptT += dt;
      hud && hud.setSupplyProgress && hud.setSupplyProgress(Math.min(1, promptT / 0.45));
      if (promptT >= 0.45) {
        ((promptT = 0), refill(c), (lastNear = -2));
      }
    } else {
      promptT = 0;
      hud && hud.setSupplyProgress && hud.setSupplyProgress(0);
    }
    // 首次全场刷新提示
    if (lastMsg < 0) {
      lastMsg = 0;
      hud && hud.message && hud.message("港区已投放充足弹药箱（金色光柱）· 用完 12 秒自动刷新", 4.5);
    }
  }

  function reset() {
    for (let i = 0; i < crates.length; i++) {
      crates[i].cd = 0;
      setVisible(i, !0);
    }
    ((near = -1), (lastNear = -2), (promptT = 0), (lastMsg = -1), (announced = !1));
    context.hud && context.hud.setSupply && context.hud.setSupply(null);
  }

  function clear() {
    context.scene.remove(group);
  }

  return {
    update,
    reset,
    clear,
    group,
    get crates() {
      return crates;
    },
  };
}
