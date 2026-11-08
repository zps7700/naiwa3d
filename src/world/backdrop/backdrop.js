// =============================================================================
// backdrop entry point — delegates to the canal-town townscape (see townscape.js).
//
// The old harbour set (gantry cranes, container ships, gull flocks) is gone; the
// exports below keep the same shape so runtime.js / showcases.js need no change.
// =============================================================================

import { defineModuleExports } from "../../vendor/three-r180.js";
import { createTownscapeBackdrop } from "./townscape.js";

const backdropShowcaseModule = {};

defineModuleExports(backdropShowcaseModule, {
  create: () => createBackdrop,
  showcase: () => showcaseBackdrop,
});

async function createBackdrop(context) {
  return createTownscapeBackdrop(context);
}

function showcaseBackdrop(context) {
  const world = createTownscapeBackdrop(context);
  console.log("[backdrop] " + JSON.stringify(world.stats));
  const shots = {
    canal: { cam: [17.5, 1.7, 12], target: [30, 3.2, -8] },
    bridge: { cam: [6, 1.7, 8], target: [24, 2.6, 4] },
    bamboo: { cam: [-6, 1.7, 12], target: [-18, 8.5, 34] },
    village: { cam: [-30, 1.7, 6], target: [34, 6, 0] },
  };
  const pick = shots[context.params && context.params.bshow] || shots.village;
  return { ...pick, update: (s) => world.update(s) };
}

export { createBackdrop, backdropShowcaseModule, showcaseBackdrop };
