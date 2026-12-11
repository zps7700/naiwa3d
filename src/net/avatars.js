// Remote player avatars: procedural humanoid bodies, nametags,
// snapshot interpolation and client-side hit detection.
import { THREE, Vector3 } from "../vendor/three-r180.js";
import { clamp, damp, lerp } from "../core/math.js";
import { buildMilkFrog } from "../characters/milk-frog.js";

const INTERP_DELAY = 0.12;
const STAND_H = 1.8;
const CROUCH_H = 1.25;

function nameTagTexture(name, hue) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(6,10,14,0.72)";
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = `hsl(${hue} 70% 55%)`;
  g.lineWidth = 6;
  g.strokeRect(6, 6, 500, 116);
  g.font = "700 62px 'Barlow Condensed', 'Arial Narrow', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#e8eef2";
  g.fillText(String(name || "Breacher").slice(0, 14), 256, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAvatars(context) {
  const THREE = context.THREE;
  const root = new THREE.Group();
  root.name = "mp-avatars";
  context.scene.add(root);

  const map = new Map(); // id -> avatar

  function add(id, name, index) {
    if (map.has(id)) return map.get(id);
    const hue = (index * 63 + 12) % 360;
    const body = buildMilkFrog();
    root.add(body.group);
    const spriteMat = new THREE.SpriteMaterial({
      map: nameTagTexture(name, hue),
      transparent: true,
      depthWrite: false,
    });
    const tag = new THREE.Sprite(spriteMat);
    tag.scale.set(1.15, 0.29, 1);
    tag.position.y = 2.08;
    body.group.add(tag);
    const a = {
      id,
      name,
      hue,
      body,
      tag,
      alive: true,
      crouch: 0,
      walkPhase: 0,
      lastPos: new Vector3(),
      speed: 0,
      snaps: [], // {rt, pos, yaw, pitch, crouch, alive, sprint}
    };
    map.set(id, a);
    return a;
  }

  function remove(id) {
    const a = map.get(id);
    if (!a) return;
    root.remove(a.body.group);
    map.delete(id);
  }

  function clear() {
    for (const id of [...map.keys()]) remove(id);
  }

  function snapshot(id, s) {
    const a = map.get(id);
    if (!a) return;
    // s = [x,y,z,yaw,pitch,crouch,sprint,alive]
    a.snaps.push({
      rt: performance.now() / 1000,
      pos: new Vector3(s[0], s[1], s[2]),
      yaw: s[3],
      pitch: s[4],
      crouch: !!s[5],
      sprint: !!s[6],
      alive: !!s[7],
    });
    if (a.snaps.length > 30) a.snaps.shift();
  }

  function applyState(a, pos, yaw, crouch, alive, dt, sprint) {
    const g = a.body.group;
    g.visible = alive;
    a.alive = alive;
    if (!alive) return;
    a.speed = pos.distanceTo(a.lastPos) / Math.max(dt, 1e-4);
    a.lastPos.copy(pos);
    g.position.copy(pos);
    g.rotation.y = yaw;
    a.crouch = damp(a.crouch, crouch ? 1 : 0, 10, dt);
    const h = lerp(1, CROUCH_H / STAND_H, a.crouch);
    g.scale.set(1, h, 1);
    a.tag.position.y = 2.08 / h;
    // 步态：优先用连续相位的新步态（走/跑分离、静止平滑回中）。
    if (a.body.updateGait) a.body.updateGait(a.speed, dt, !!sprint);
    else if (a.speed > 0.4) {
      a.walkPhase += a.speed * dt * 2.4;
      const sw =
        Math.sin(a.walkPhase * Math.PI) * clamp(a.speed / 6, 0.15, 0.8);
      if (a.body.walk) a.body.walk(sw);
      else {
        a.body.legL.rotation.x = sw;
        a.body.legR.rotation.x = -sw;
        a.body.armR.rotation.x = -sw * 0.4;
      }
    } else if (a.body.walk) {
      a.body.walk(0);
    } else {
      a.body.legL.rotation.x = damp(a.body.legL.rotation.x, 0, 8, dt);
      a.body.legR.rotation.x = damp(a.body.legR.rotation.x, 0, 8, dt);
    }
  }

  function update(dt) {
    const now = performance.now() / 1000;
    const renderT = now - INTERP_DELAY;
    for (const a of map.values()) {
      if (!a.snaps.length) continue;
      // find surrounding snapshots
      let s0 = a.snaps[0],
        s1 = a.snaps[a.snaps.length - 1];
      for (let i = 0; i < a.snaps.length - 1; i++) {
        if (a.snaps[i].rt <= renderT && a.snaps[i + 1].rt >= renderT) {
          s0 = a.snaps[i];
          s1 = a.snaps[i + 1];
          break;
        }
      }
      let pos, yaw, crouch, alive;
      if (s0 === s1 || s1.rt <= s0.rt) {
        pos = s0.pos;
        yaw = s0.yaw;
        crouch = s0.crouch;
        alive = s0.alive;
      } else {
        const f = clamp((renderT - s0.rt) / (s1.rt - s0.rt), 0, 1);
        pos = s0.pos.clone().lerp(s1.pos, f);
        let dy = s1.yaw - s0.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        yaw = s0.yaw + dy * f;
        crouch = f > 0.5 ? s1.crouch : s0.crouch;
        alive = s1.alive || s0.alive;
      }
      // extrapolate if newest snapshot is older than delay (laggy sender)
      if (renderT > s1.rt) {
        const lead = Math.min(renderT - s1.rt, 0.25);
        pos = pos.clone();
        pos.x += Math.sin(yaw) * 0; // velocity estimate from snaps
        const prev = a.snaps[Math.max(0, a.snaps.length - 3)];
        if (prev && prev.rt < s1.rt) {
          const vdt = s1.rt - prev.rt;
          if (vdt > 0.01) {
            pos.x += ((s1.pos.x - prev.pos.x) / vdt) * lead;
            pos.z += ((s1.pos.z - prev.pos.z) / vdt) * lead;
          }
        }
      }
      // trim old snaps
      while (a.snaps.length > 2 && a.snaps[1].rt < renderT - 0.5)
        a.snaps.shift();
      applyState(a, pos, yaw, crouch, alive, dt, !!(s1.sprint || s0.sprint));
    }
  }

  // Analytic capsule-ish hit test against alive avatars.
  // Returns { id, dist, point, part } or null.
  function raycast(origin, dir, maxDist) {
    const THREE_ = context.THREE;
    let best = null;
    for (const a of map.values()) {
      if (!a.alive || !a.body.group.visible) continue;
      const p = a.body.group.position;
      const topH = lerp(1.62, 1.1, a.crouch);
      // head sphere
      const headC = new Vector3(p.x, p.y + topH, p.z);
      const hit = sphereHit(origin, dir, headC, 0.24, maxDist);
      if (hit && (!best || hit.dist < best.dist))
        best = { ...hit, id: a.id, part: "head" };
      // body: two stacked spheres + cylinder approx via 3 spheres
      const r = 0.36;
      const centers = [0.45, 0.95, lerp(1.35, 0.9, a.crouch)];
      for (const cy of centers) {
        const c = new Vector3(p.x, p.y + cy, p.z);
        const h = sphereHit(origin, dir, c, r, maxDist);
        if (h && (!best || h.dist < best.dist))
          best = { ...h, id: a.id, part: "body" };
      }
    }
    if (best) best.point = origin.clone().addScaledVector(dir, best.dist);
    return best;
  }

  function sphereHit(origin, dir, center, radius, maxDist) {
    const oc = center.clone().sub(origin);
    const t = oc.dot(dir);
    if (t < 0 || t > maxDist) return null;
    const d2 = oc.lengthSq() - t * t;
    if (d2 > radius * radius) return null;
    const dist = t - Math.sqrt(radius * radius - d2);
    return { dist: Math.max(0.01, dist) };
  }

  // Short-range cone check for melee: closest live avatar inside range and arc.
  function meleeTarget(origin, dir, range = 2.6, arc = 0.55) {
    let best = null;
    for (const a of map.values()) {
      if (!a.alive || !a.body.group.visible) continue;
      const p = a.body.group.position;
      const center = new Vector3(p.x, p.y + lerp(1.05, 0.8, a.crouch), p.z);
      const to = center.clone().sub(origin);
      const d = to.length();
      if (d > range || d < 1e-4) continue;
      if (to.divideScalar(d).dot(dir) < arc) continue;
      if (!best || d < best.dist)
        best = { id: a.id, dist: d, point: center.clone() };
    }
    return best;
  }

  function alivePositions() {
    const out = [];
    for (const a of map.values())
      if (a.alive) out.push(a.body.group.position.clone());
    return out;
  }

  function count() {
    return map.size;
  }

  return {
    add,
    remove,
    clear,
    snapshot,
    update,
    raycast,
    meleeTarget,
    alivePositions,
    count,
    map,
  };
}

export { createAvatars };
