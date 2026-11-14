(() => {
  const g = window.__G;
  const P = g.physics, pl = g.player;
  if (!P || !pl || !pl.pos) return { error: 'no player pos', has: Object.keys(pl || {}).slice(0, 12) };
  const home = pl.pos.clone();
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const out = [];
  for (const [dx, dz] of DIRS) {
    pl.pos.copy(home);
    pl.vel.set(0, 0, 0);
    let blockedAt = null, hits = 0;
    for (let i = 0; i < 200; i++) {
      const before = pl.pos.clone();
      pl.vel.set(dx * 3.2, pl.vel.y, dz * 3.2);
      const st = P.moveCapsule(pl.pos, pl.vel, 1 / 60, 0.32, 1.8, true) || {};
      if (st.hitWall) hits++;
      if (st.hitWall && hits > 6) { blockedAt = [+pl.pos.x.toFixed(1), +pl.pos.z.toFixed(1)]; break; }
      if (before.distanceTo(pl.pos) < 0.002 && i > 2) { blockedAt = [+pl.pos.x.toFixed(1), +pl.pos.z.toFixed(1)]; break; }
    }
    out.push({ d: dx + ',' + dz, blockedAt, end: [+pl.pos.x.toFixed(1), +pl.pos.z.toFixed(1)] });
  }
  pl.pos.copy(home);
  pl.vel.set(0, 0, 0);
  return { home: [+home.x.toFixed(1), +home.z.toFixed(1)], out };
})()
