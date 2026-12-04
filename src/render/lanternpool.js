// Pooled lantern lighting.
//
// Every lit lantern used to own a PointLight, which meant ~30 live point lights
// in the scene at night. three.js compiles the light loop into every fragment
// shader, so that cost is paid on every lit pixel of the frame whether the lamp
// is two metres away or thirty. Here the lanterns only register a position, and
// a fixed handful of lights is moved to the nearest ones instead: constant light
// count (no shader recompiles), constant cost, same pools of warm light on the
// ground where the player actually is.
import { PointLight } from "../vendor/three-r180.js";

const COLOR = 0xffa24a;
const CULL = 18; // metres: further lanterns contribute nothing the eye reads
const FALLOFF = 0.38; // brightness curve over that radius

export function createLanternPool(context, options = {}) {
  const count = options.count || 6;
  // 26 instead of 42: at decay 2 a lamp hanging a metre off a plaster wall burned
  // a hard orange disc into it (the "溢光糊斑"). Two thirds of the intensity keeps
  // the pool of light on the wet ground and turns the wall hit into a wash.
  // 8→6 盏：场景里有 14 盏点光，减两盏比减三角形省得多；单盏加到 32 补回亮度，
  // 灯下那一圈反而更"点"（近处亮、远处暗），夜景不再是均匀的一片灰亮。
  const base = options.intensity ?? 32;
  const scene = context.render.scene;
  const lights = [];

  for (let i = 0; i < count; i++) {
    const light = new PointLight(COLOR, 0, 19, 2);
    light.name = "lantern-pool";
    light.castShadow = false;
    light.userData.pooled = true; // daycycle must not drive these one by one
    scene.add(light);
    lights.push(light);
  }

  let factor = 1;
  let spots = null;
  const candidates = [];

  function update(camera) {
    if (!spots) spots = context.lanternSpots || null;
    if (!spots || !spots.length) return;

    const cx = camera.x;
    const cy = camera.y;
    const cz = camera.z;

    candidates.length = 0;
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      const dx = s[0] - cx;
      const dy = s[1] - cy;
      const dz = s[2] - cz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < CULL * CULL) candidates.push({ s, d: Math.sqrt(d2) });
    }
    candidates.sort((a, b) => a.d - b.d);

    for (let i = 0; i < count; i++) {
      const light = lights[i];
      const pick = candidates[i];
      if (!pick) {
        if (light.intensity !== 0) light.intensity = 0;
        continue;
      }
      light.position.set(pick.s[0], pick.s[1], pick.s[2]);
      light.updateMatrix();
      const t = Math.max(0, 1 - pick.d / CULL);
      light.intensity = base * factor * Math.pow(t, FALLOFF);
    }
  }

  return {
    count,
    lights,
    spots: () => (spots = context.lanternSpots || spots),
    setFactor(v) {
      factor = v;
    },
    get factor() {
      return factor;
    },
    update,
  };
}
