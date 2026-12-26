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
  // 瓦垄叠压错缝：每一排瓦沿下缘有清晰滴水唇缘与微阴影，近景不再是一片平滑弧面
  float lip = smoothstep(0.0, 0.055, ry) * (1.0 - smoothstep(0.055, 0.24, ry));
  float lapShadow = smoothstep(0.06, 0.0, ry) * 0.42;
  float under = smoothstep(0.28, 0.64, ry);
  // per-tile jitter (warped / mossed tiles)
  vec3 tid = h3(vec2(floor(x), row), vec2(cols, rows), 21.0);
  float wav = (fbm(uv * vec2(3.0, 5.0), vec2(8.0), 3, 23.0) - 0.5) * 0.11;
  float sh = (tid.x - 0.5) * 0.28;
  float grime = fbm(uv * vec2(2.0, 4.0), vec2(5.0), 5, 24.0);
  // grain stays coarse on purpose: at 200..260 cycles per repeat the fine octave
  // aliased into a salt-and-pepper crust on every roof seen at a shallow angle
  float fine = fbm(uv, vec2(64.0, 72.0), 3, 25.0);
  float streak = fbm(uv * vec2(9.0, 1.6), vec2(24.0, 3.0), 4, 26.0);

  // 青瓦 reads as a mid grey-blue under a wet sky. Base raised, channel contrast kept.
  vec3 base = mix(L(0.355, 0.370, 0.392), L(0.405, 0.408, 0.402), tid.z);
  vec3 c = base * (0.88 + 0.32 * prof) * (0.88 + 0.24 * tid.y + sh);
  c *= 1.0 - valley * 0.46 - under * 0.18 - lapShadow;
  c *= 1.0 + lip * 0.38;
  // rain streaks & lichen in the shaded channels and overlap ledges
  c *= 0.87 + 0.24 * streak;
  float moss = smoothstep(0.50, 0.80, grime + lapShadow * 0.35) * (0.38 + 0.62 * valley);
  c = mix(c, L(0.13, 0.185, 0.115), moss * 0.62);
  // pale dust / lime wash on the crown of a few tiles
  c = mix(c, L(0.35, 0.36, 0.35), smoothstep(0.84, 1.0, tid.z) * crown * 0.35);
  c *= 0.96 + 0.08 * (fine - 0.5);

  float h = 0.32 + prof * 0.48 - under * 0.11 + lip * 0.09 - lapShadow * 0.16 + wav;
  // glazed wet grey tile: crisp crown sheen catches moonlight, mossy valleys stay matte
  float rgh = 0.46 - crown * 0.10 + (fine - 0.5) * 0.09 + valley * 0.12 + moss * 0.24;
  float ao = mix(0.50, 1.0, prof) * (1.0 - under * 0.18 - lapShadow * 0.35);
  emit(c, 1.0, h, clamp(ao, 0.35, 1.0), clamp(rgh, 0.12, 0.84), 0.0);
}`;

// ---------------------------------------------------------------------------
// 鐧藉 路 lime-washed plaster with the rain streaks a river town collects on
// every wall that faces the water.
// ---------------------------------------------------------------------------
Tn.limewash = `
void surf(vec2 uv){
  // 抹灰重建版（原来那支 wash 用 vec2(uv.x*14.0, uv.y*0.9) x f(22.0,2.0)：
  // x 向频率 308、y 向 1.8，各向异性 170:1，再 mix 到 0.45，整面墙就成了
  // 竖条拖把痕）。新版按真实纸筋灰的层次拆开：大面厚薄差、抹刀压光带、
  // 砂粒、稀疏雨痕、墙脚返潮；所有低频项压在 +-4% 内，形态交给中高频。
  vec2 p = uv;

  // 1) 大面：手工抹灰的厚薄差，只有明度漂移
  float drift = fbm(p, vec2(2.4, 2.0), 4, 41.0);

  // 2) 抹刀压光：坐标先被低频扭曲，再取中频 -> 弧形断续的压光带（不锁方向）
  vec2 q = p + (vec2(fbm(p, vec2(2.2, 1.7), 3, 42.0),
                     fbm(p.yx, vec2(1.9, 2.4), 3, 43.0)) - 0.5) * 0.42;
  float trowel = fbm(vec2(q.x * 2.6 + q.y * 0.8, q.y * 3.4), vec2(3.0, 2.4), 3, 44.0);

  // 3) 砂粒：0.4 mm 石英砂 + 抹刀颗粒，高频低幅
  float grain = fbm(p, vec2(118.0, 106.0), 3, 45.0);
  float grit  = fbm(p, vec2(37.0, 33.0), 2, 46.0);

  // 4) 雨痕：纵向拉长（9:3）但被第二层断点切碎，两端让开墙脚/墙顶硬边
  float runF = fbm(vec2(p.x * 7.0, p.y * 1.3), vec2(9.0, 3.0), 3, 47.0);
  float runB = fbm(vec2(p.x * 9.0, p.y * 0.8), vec2(6.0, 2.0), 3, 48.0);
  float run = smoothstep(0.57, 0.79, runF) * smoothstep(0.28, 0.60, runB)
            * smoothstep(0.0, 0.10, p.y) * smoothstep(1.0, 0.85, p.y);

  // 5) 细龟裂：老灰墙近景可见的稀疏发丝裂纹（只出现在局部干燥区，不显噪点）
  vec2 cp = p + (vec2(fbm(p, vec2(4.0), 2, 50.0), fbm(p.yx, vec2(4.0), 2, 51.0)) - 0.5) * 0.09;
  vec4 cr = vor(cp * 5.0, vec2(5.0), 52.0);
  float crack = smoothstep(0.015, 0.003, cr.y - cr.x)
              * smoothstep(0.52, 0.76, fbm(p, vec2(3.0), 2, 53.0));

  // 6) 墙脚返潮与微苔
  float dampN = fbm(p, vec2(7.0, 12.0), 3, 49.0);
  float damp = smoothstep(0.18, 0.0, p.y) * smoothstep(0.32, 0.66, dampN);

  // 暖米白（线性）。这里取 R:B = 0.845:0.792，留一点暖，剩下的交给材质底色。
  vec3 lime = L(0.845, 0.818, 0.792);
  lime *= 1.0 + (drift - 0.5) * 0.085;
  lime *= 1.0 + (trowel - 0.5) * 0.072;
  lime *= 1.0 + (grit - 0.5) * 0.085 + (grain - 0.5) * 0.055;
  lime = mix(lime, L(0.66, 0.655, 0.625), run * 0.26);       // 雨痕压成暖灰
  lime = mix(lime, L(0.48, 0.515, 0.465), damp * 0.34);      // 墙脚返潮青灰
  lime *= 1.0 - crack * 0.24;                                // 发丝龟裂暗缝

  float h = 0.50 + (trowel - 0.5) * 0.14 + (grit - 0.5) * 0.06 + (grain - 0.5) * 0.05 - run * 0.035 - crack * 0.14;
  float rgh = 0.90 + (trowel - 0.5) * 0.08 - run * 0.07 - damp * 0.06 + crack * 0.06;
  float ao = 1.0 - damp * 0.14 - run * 0.05 - crack * 0.18;
  emit(lime, 1.0, h, clamp(ao, 0.55, 1.0), clamp(rgh, 0.56, 0.98), 0.0);
}`;

export const WATER_TOWN_SURFACES = ["flagstone", "pantile", "limewash"];
