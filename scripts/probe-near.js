(() => {
  const g = window.__G;
  const boxes = g.physics.boxes || (g.physics.nav && g.physics.nav.boxes) || [];
  const arr = Array.isArray(boxes) ? boxes : Array.from(boxes.values ? boxes.values() : []);
  const near = [];
  for (const b of arr) {
    if (!b || !b.min || !b.max) continue;
    const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
    if (Math.abs(cx - 4) < 3.2 && Math.abs(cz - 6.8) < 3.2) near.push({ x: +cx.toFixed(1), z: +cz.toFixed(1), sx: +(b.max.x - b.min.x).toFixed(1), sy: +(b.max.y - b.min.y).toFixed(1), sz: +(b.max.z - b.min.z).toFixed(1), s: b.surface });
  }
  return near;
})()
