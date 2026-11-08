// Water-town surface library (YUANDENG): grey flagstone paving and glazed pantile
// roofs. These are additions to the procedural texture compiler in
// surface-shaders.js 鈥?same `surf(uv)` + `emit()` contract, so they are baked on
// the GPU into the shared tiling atlases exactly like every other material.
//
// Both surfaces are authored in *metres* (the material `tile` is the size of the
// repeat in metres), which is what makes the scale read correctly next to the
// hand-built timber framing.

import { Tn } from "./surface-shaders.js";

// ---------------------------------------------------------------------------
// 闈掔煶鏉?路 coursed grey flagstone, laid in staggered courses with a little
// size variation per course. Wet, with moss in the joints and wear polished
// along the walking lines.
// ---------------------------------------------------------------------------
Tn.flagstone = `
void surf(vec2 uv){
  // three courses per repeat, each course split into 2..3 flags
  float rows = 3.0;
  float rowF = uv.y * rows;
  float row = floor(rowF);
  float ry = fract(rowF);
  vec3 rid = h3(vec2(row, 0.0), vec2(rows, 1.0), 3.0);
  float within = (rid.x < 0.34) ? 3.0 : 2.0;              // some courses get a half flag
  float split = 0.5 + (rid.y - 0.5) * 0.22;
  float colF = uv.x * within;
  float colI = floor(colF);
  float cx = fract(colF);
  vec3 cid = h3(vec2(colI, row), vec2(within, rows), 7.0);

  // joint mask, measured in uv units so the grout keeps the same apparent width
  // across the flag even though a flag is ~3x longer than it is tall
  float jit = (fbm(uv, vec2(18.0), 3, 4.0) - 0.5) * 0.004;
  float jw = 0.0026;                                     // ~1 cm grout on a 4 m repeat
  float dwx = (within == 3.0 ? min(abs(cx - 0.3333), min(abs(cx - 0.6666), min(cx, 1.0 - cx)))
                             : min(abs(cx - split), min(cx, 1.0 - cx))) / within;
  float dh = min(ry, 1.0 - ry) / rows;
  float d = min(dwx, dh) + jit;
  float jaa = fwidth(d) + 1e-5;
  float joint = 1.0 - smoothstep(jw * 0.6 - jaa, jw + jaa, d);
  float edge = 1.0 - smoothstep(jw, jw * 4.0, d);

  // displaced / cracked flags: each flag tilts a little, so the light breaks up
  vec2 ctr = vec2(colI + 0.5, row + 0.5);
  float tilt = (cid.x - 0.5) * 0.5;
  float lump = fbm(uv * vec2(within, rows) * 1.4 + cid.xy * 3.0, vec2(6.0), 4, 9.0);
  float broad = fbm(uv, vec2(2.0, 3.0), 4, 11.0);
  float fine = fbm(uv, vec2(140.0, 150.0), 3, 12.0);

  // base stone: cool grey with warm/cool cast per flag
  vec3 st = mix(L(0.36, 0.375, 0.365), L(0.44, 0.445, 0.43), cid.y);
  st = mix(st, L(0.31, 0.335, 0.35), smoothstep(0.62, 0.95, cid.z));
  st *= 0.82 + 0.30 * lump + 0.10 * (fine - 0.5);
  float pit = smoothstep(0.72, 0.86, fbm(uv, vec2(70.0), 3, 13.0));
  st *= 1.0 - pit * 0.3;
  // damp patches, so the mirror-like film varies
  float damp = smoothstep(0.42, 0.72, broad);
  st *= 1.0 - damp * 0.34;
  st = mix(st, st * vec3(0.8, 0.9, 0.86), 0.35);

  // moss in the joints and along the darker flags
  float mossN = fbm(uv, vec2(9.0, 7.0), 4, 17.0);
  float moss = smoothstep(0.40, 0.72, mossN) * (1.0 - smoothstep(0.0, 0.13, d));
  moss = max(moss, smoothstep(0.55, 0.85, mossN) * edge * 0.45);
  vec3 mossC = mix(L(0.13, 0.20, 0.11), L(0.21, 0.27, 0.14), mossN);

  vec3 col = mix(st, mossC, moss * 0.85);
  // grout sits darker and wet-looking
  col = mix(col, L(0.09, 0.10, 0.10), joint * 0.8);

  float h = 0.52 + (lump - 0.5) * 0.30 + tilt * 0.06 - pit * 0.10;
  h = mix(h, 0.14, joint);
  float rgh = mix(0.42, 0.16, damp) + (fine - 0.5) * 0.10 - pit * 0.06;
  rgh = mix(rgh, 0.7, max(moss * 0.8, joint * 0.55));
  rgh += smoothstep(0.75, 1.0, cid.z) * 0.05;
  float ao = mix(0.75, 1.0, smoothstep(0.0, 0.06, d)) * (1.0 - moss * 0.15);
  emit(col * (1.0 - damp * 0.1), 1.0, h, ao + joint * 0.55, clamp(rgh, 0.08, 0.95), 0.0);
}`;

// ---------------------------------------------------------------------------
// 灏忛潚鐡?路 鑻忓窞寮忔澘鐡﹀眿椤讹細vertical barrel-tile channels, courses lapping
// down the slope. A dark, slightly glazed tile that catches cold moon light on
// the barrels and keeps deep shadow in the channels.
// ---------------------------------------------------------------------------
Tn.pantile = `
void surf(vec2 uv){
  float cols = 7.0;                     // barrel channels per repeat
  float rows = 9.0;                     // course laps per repeat
  float x = uv.x * cols;
  float cx = fract(x);
  float rowF = uv.y * rows;
  float row = floor(rowF);
  float ry = fract(rowF);

  // barrel cross-section: bright crown, dark valley, a lip where one tile overlaps the next
  float prof = sin(cx * 3.14159265);
  float valley = 1.0 - smoothstep(0.10, 0.46, prof);
  float crown = smoothstep(0.55, 1.0, prof);
  // course step: the lower tile's lip catches a highlight, above it drops into shade
  float lip = smoothstep(0.0, 0.06, ry) * (1.0 - smoothstep(0.06, 0.30, ry));
  float under = smoothstep(0.30, 0.62, ry);
  // per-tile jitter (warped / mossed tiles)
  vec3 tid = h3(vec2(floor(x), row), vec2(cols, rows), 21.0);
  float wav = (fbm(uv * vec2(3.0, 5.0), vec2(8.0), 3, 23.0) - 0.5) * 0.10;
  float sh = (tid.x - 0.5) * 0.24;
  float grime = fbm(uv * vec2(2.0, 4.0), vec2(5.0), 5, 24.0);
  float fine = fbm(uv, vec2(200.0, 260.0), 3, 25.0);
  float streak = fbm(uv * vec2(9.0, 1.6), vec2(24.0, 3.0), 4, 26.0);

  vec3 base = L(0.135, 0.145, 0.155);                 // 闈掔摝 grey-blue black
  vec3 c = base * (0.72 + 0.5 * prof) * (0.85 + 0.28 * tid.y + sh);
  c *= 1.0 - valley * 0.5 - under * 0.24;
  c *= 1.0 + lip * 0.34;
  // rain streaks & lichen in the shaded channels
  c *= 0.86 + 0.26 * streak;
  float moss = smoothstep(0.52, 0.82, grime) * (0.35 + 0.65 * valley);
  c = mix(c, L(0.14, 0.17, 0.12), moss * 0.55);
  // pale dust / lime wash on the crown of a few tiles
  c = mix(c, L(0.34, 0.35, 0.34), smoothstep(0.86, 1.0, tid.z) * crown * 0.35);
  c *= 0.94 + 0.12 * (fine - 0.5);

  float h = 0.34 + prof * 0.46 - under * 0.10 + lip * 0.06 + wav;
  float rgh = 0.34 - crown * 0.10 + (fine - 0.5) * 0.10 + valley * 0.10 + moss * 0.2;
  float ao = mix(0.55, 1.0, prof) * (1.0 - under * 0.18);
  emit(c, 1.0, h, ao, clamp(rgh, 0.12, 0.8), 0.0);
}`;

// ---------------------------------------------------------------------------
// 鐧藉 路 lime-washed plaster with the rain streaks a river town collects on
// every wall that faces the water.
// ---------------------------------------------------------------------------
Tn.limewash = `
void surf(vec2 uv){
  float broad = fbm(uv, vec2(2.2, 1.8), 5, 31.0);
  float mid = fbm(uv, vec2(9.0, 7.0), 4, 32.0);
  float fine = fbm(uv, vec2(90.0, 80.0), 3, 33.0);
  // vertical rain wash: stretched noise, stronger low on the wall
  float wash = fbm(vec2(uv.x * 14.0, uv.y * 0.9), vec2(22.0, 2.0), 4, 34.0);
  float band = smoothstep(0.15, 0.70, wash) * smoothstep(1.0, 0.35, uv.y * 0.55 + 0.45);
  // rising damp along the plinth
  float rise = smoothstep(0.35, 0.0, uv.y) * smoothstep(0.35, 0.75, fbm(uv * vec2(6.0, 9.0), vec2(9.0), 4, 35.0));

  vec3 lime = L(0.80, 0.795, 0.76);
  lime *= 0.90 + 0.13 * broad + 0.05 * (fine - 0.5);
  lime = mix(lime, L(0.64, 0.65, 0.63), band * 0.45);      // rain streaks
  lime = mix(lime, L(0.42, 0.45, 0.40), rise * 0.55);      // damp + algae at the foot
  float flake = smoothstep(0.62, 0.80, mid);
  lime = mix(lime, L(0.58, 0.57, 0.53), flake * 0.30);     // patches where the wash has flaked

  float h = 0.55 + (mid - 0.5) * 0.12 - flake * 0.12;
  float rgh = 0.86 - band * 0.12 + (fine - 0.5) * 0.08 - rise * 0.06;
  float ao = 1.0 - rise * 0.25 - band * 0.08;
  emit(lime, 1.0, h, ao, clamp(rgh, 0.55, 0.95), 0.0);
}`;

export const WATER_TOWN_SURFACES = ["flagstone", "pantile", "limewash"];
