// find-vantage.js — run through inspect.mjs. Scans a ring around a target and
// keeps only the eye points whose sight line is unobstructed to the target.
// Usage: change TARGET / radii, then feed the returned cam strings to shot2.mjs.
(() => {
  const g = window.__G;
  const T = g.THREE;
  const meshes = [];
  g.scene.traverse((o) => {
    if (o.isMesh && o.visible) meshes.push(o);
  });
  const TARGET = new T.Vector3(35.2, 5.0, -13.0);
  const ROOF = new Set(["roof_tile", "roof_ridge", "plaster", "plaster_stained", "timber", "timber_red", "window_paper"]);
  const out = [];
  for (const r of [12, 15, 18, 21, 24]) {
    for (let a = 0; a < 360; a += 15) {
      const rad = (a * Math.PI) / 180;
      const eye = new T.Vector3(TARGET.x + Math.cos(rad) * r, 2.0, TARGET.z + Math.sin(rad) * r);
      const dir = TARGET.clone().sub(eye);
      const dist = dir.length();
      dir.normalize();
      const rc = new T.Raycaster(eye, dir, 0.2, dist + 6);
      const hit = rc.intersectObjects(meshes, false)[0];
      if (!hit) continue;
      // Aim at the tower's centre, so a hit on its own facing wall is expected:
      // only call it blocked when the obstruction sits well in front of that
      // wall (the body is ~3.6 m half-depth, plus eave overhang).
      if (hit.distance < dist - 4.2) {
        out.push({ x: +eye.x.toFixed(1), z: +eye.z.toFixed(1), r, a, blockedAt: +hit.distance.toFixed(1), mat: hit.object.material.name });
        continue;
      }
      const m = hit.object.material.name;
      // is the eye inside a building? probe straight up
      const rc2 = new T.Raycaster(eye, new T.Vector3(0, 1, 0), 0.1, 12);
      const up = rc2.intersectObjects(meshes, false)[0];
      out.push({ x: +eye.x.toFixed(1), z: +eye.z.toFixed(1), r, a, hitMat: m, hitDist: +hit.distance.toFixed(1), ceiling: up ? +up.distance.toFixed(1) : null });
    }
  }
  const clear = out.filter((o) => o.hitMat && (o.ceiling === null || o.ceiling > 6));
  return { total: out.length, clear: clear.length, candidates: clear.slice(0, 8), blockedSample: out.filter((o) => o.blockedAt).slice(0, 6) };
})()
