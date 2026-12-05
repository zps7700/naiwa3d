import { ShaderChunk } from "../../vendor/three-r180.js";

const c3 = {
  asphalt: {
    fn: "asphalt",
    size: 1,
    tile: 2,
    bump: 1.6,
    hero: !0,
  },
  concrete: {
    fn: "concrete",
    size: 1,
    tile: 3,
    bump: 2.5,
  },
  brick: {
    fn: "brick",
    size: 0.5,
    tile: 1.8,
    bump: 6,
  },
  epoxy: {
    fn: "epoxy",
    size: 0.5,
    tile: 4,
    bump: 3,
  },
  paint: {
    fn: "paint",
    size: 1,
    tile: 2.5,
    bump: 2.5,
    p: [0.5],
  },
  hull: {
    fn: "hull",
    size: 0.5,
    tile: 4,
    bump: 12,
  },
  galv: {
    fn: "galv",
    size: 0.5,
    tile: 1,
    bump: 0.8,
  },
  metal: {
    fn: "metal",
    size: 0.5,
    tile: 1,
    bump: 0.5,
    p: [1],
  },
  brushed: {
    fn: "brushed",
    size: 0.5,
    tile: 0.5,
    bump: 0.4,
  },
  rust: {
    fn: "rust",
    size: 0.5,
    tile: 1.2,
    bump: 3,
  },
  diamond: {
    fn: "diamond",
    size: 0.5,
    tile: 0.5,
    bump: 2,
  },
  corrugated: {
    fn: "corrugated",
    size: 0.5,
    tile: [0.762, 2.286],
    bump: 19,
  },
  chainlink: {
    fn: "chainlink",
    size: 0.5,
    tile: 0.5,
    bump: 5,
  },
  hazard: {
    fn: "hazard",
    size: 0.5,
    tile: 1,
    bump: 2.5,
  },
  gunmetal: {
    fn: "gunmetal",
    size: 0.5,
    tile: 0.25,
    bump: 0.3,
    p: [0.6],
  },
  anodized: {
    fn: "gunmetal",
    size: 0.5,
    tile: 0.25,
    bump: 0.25,
    p: [0.2],
    seed: 11,
  },
  polymer: {
    fn: "polymer",
    size: 0.25,
    tile: 0.1,
    bump: 0.4,
  },
  carbon: {
    fn: "carbon",
    size: 0.25,
    tile: 0.05,
    bump: 0.5,
  },
  fabric: {
    fn: "fabric",
    size: 0.25,
    tile: 0.05,
    bump: 0.4,
  },
  armor: {
    fn: "armor",
    size: 0.5,
    tile: 0.5,
    bump: 0.8,
  },
  wood: {
    fn: "wood",
    size: 0.5,
    tile: 1.2,
    bump: 2.6,
  },
  plastic: {
    fn: "plastic",
    size: 0.5,
    tile: 1,
    bump: 1,
  },
  tarp: {
    fn: "tarp",
    size: 0.5,
    tile: 1.5,
    bump: 20,
  },
  cardboard: {
    fn: "cardboard",
    size: 0.5,
    tile: 1,
    bump: 0.8,
  },
  rope: {
    fn: "rope",
    size: 0.25,
    tile: 0.1,
    bump: 4,
  },
  tire: {
    fn: "tire",
    size: 0.5,
    tile: [0.5, 0.3],
    bump: 7,
  },
  glass: {
    fn: "glass",
    size: 0.5,
    tile: 1.5,
    bump: 1.5,
    p: [0.3],
  },
  glass_dirty: {
    fn: "glass",
    size: 0.5,
    tile: 1.5,
    bump: 1.5,
    p: [1],
    seed: 40,
  },
  water: {
    fn: "water",
    size: 0.25,
    tile: 4,
    bump: 30,
  },
  // ---- 閺堝牊娴矾闂嗐劌璐?(water town) surfaces, see chinese.js ----
  flagstone: {
    fn: "flagstone",
    size: 0.5,
    tile: 4,
    // 7 gave the stone a normal strong enough that a 0.15 m window surround only
    // ever sampled one joint, and the joint read as a woven cloth ripple on every
    // frame. 4 still holds the slab edges without embossing them.
    bump: 4,
  },
  pantile: {
    fn: "pantile",
    size: 0.5,
    tile: [1.15, 1.35],
    bump: 9,
  },
  limewash: {
    fn: "limewash",
    size: 0.5,
    tile: 3,
    bump: 2.2,
  },
};

const cA = [0.42, 0.38, 0.5, 0];

const kc = [0.05, 0.62, 0.65, 0.7];

const aa = [0, 0.7, 0.55, 0.5];

const uA = [0.3, 0.6, 0.55, 0];

const i1 = [0.08, 0.62, 0.6, 0.5];

const u3 = [0.4, 0.5, 0.6, 0];

const s1 = [0, 1, 0, 0];

const o1 = [0.22, 0.12, 0.35, 0.35];

const hA = [0.14, 0.1, 0.8, 0.2];

const r1 = [0.07, 0.06, 3, 0];

const a1 = [0, 0, 1, 0];

const Nt = (i, e = {}) => ({
  set: i,
  tint: 0,
  color: 16777215,
  rough: 1,
  metal: 1,
  wet: cA,
  macro: hA,
  nrm: 1,
  ...e,
});

const Xa = (i) =>
  Nt("paint", {
    tint: 1,
    color: i,
    wet: kc,
    macro: [0.2, 0.16, 0.4, 0.45],
  });

const l1 = {
  asphalt: Nt("asphalt", {
    wet: [0.45, 0.3, 0.5, 0],
    macro: o1,
  }),
  concrete: Nt("concrete", {
    macro: o1,
  }),
  concrete_dirty: Nt("concrete", {
    color: 13616822,
    macro: [0.3, 0.15, 0.35, 0.9],
  }),
  concrete_painted: Nt("concrete", {
    tint: 2,
    color: 9343638,
    rough: 0.9,
    wet: [0.15, 0.55, 0.6, 0.3],
    macro: [0.14, 0.1, 0.5, 0.3],
  }),
  brick: Nt("brick"),
  floor_epoxy: Nt("epoxy", {
    wet: [0.04, 0.75, 0.4, 0],
    macro: [0.12, 0.2, 0.45, 0.25],
  }),
  paint_red: Xa(8200729),
  paint_blue: Xa(2047846),
  paint_green: Nt("paint", {
    tint: 1,
    color: 4094542,
    wet: [0.06, 0.82, 0.68, 0.45],
    macro: [0.12, 0.12, 0.5, 0.4],
    // 斗拱/挂落朝下，逆光只剩环境光，纯底色会糊成黑块；给一点极弱暖自发光托底
    emissive: 1711632,
  }),
  // clipped shrub green: a stop lighter than paint_green, so planting keeps a
  // readable silhouette under the single cold key light instead of going black
  shrub_leaf: Xa(7372872),
  shrub_leaf_dark: Xa(5260593),
  paint_yellow: Xa(12159516),
  paint_orange: Xa(11751962),
  paint_white: Xa(12172214),
  paint_grey: Xa(5922920),
  paint_teal: Xa(2055523),
  steel_galv: Nt("galv", {
    wet: aa,
  }),
  steel_dark: Nt("metal", {
    tint: 1,
    color: 4014406,
    rough: 1.15,
    wet: aa,
  }),
  steel_worn: Nt("metal", {
    tint: 1,
    color: 9080466,
    rough: 0.9,
    wet: aa,
  }),
  steel_bare: Nt("brushed", {
    tint: 1,
    color: 11843771,
    wet: aa,
    macro: r1,
  }),
  steel_rust: Nt("rust", {
    wet: uA,
  }),
  diamond_plate: Nt("diamond", {
    wet: aa,
  }),
  corrugated_roof: Nt("corrugated", {
    wet: aa,
  }),
  chainlink: Nt("chainlink", {
    tint: 3,
    alphaCut: !0,
    side: 2,
    wet: s1,
    macro: a1,
  }),
  aluminium: Nt("brushed", {
    tint: 1,
    color: 12896459,
    rough: 1.15,
    wet: aa,
    macro: r1,
  }),
  brass: Nt("brushed", {
    tint: 1,
    color: 12753477,
    rough: 0.9,
    wet: aa,
    macro: [0.1, 0.08, 20, 0],
  }),
  hazard_stripes: Nt("hazard", {
    wet: kc,
  }),
  gunmetal: Nt("gunmetal", {
    tint: 1,
    color: 2764081,
    wet: [0, 0.75, 0.6, 0.5],
    macro: [0.08, 0.06, 6, 0],
  }),
  // set 名必须能在 surface-shaders.js 的 Tn 表里找到，否则材质生成时会把
  // "undefined" 直接拼进着色器源码，编译失败后网格变全黑——而且不报错到画面上。
  // 这里原本写的是 "anodized"，Tn 里没有这个 surface，只有 Tn.metal。
  anodized_black: Nt("metal", {
    tint: 1,
    color: 1184790,
    rough: 0.72,
    metal: 0.9,
    wet: [0, 0.75, 0.6, 0.5],
    macro: [0.06, 0.05, 6, 0],
  }),
  polymer_black: Nt("polymer", {
    tint: 1,
    color: 1513498,
    wet: [0, 0.7, 0.6, 0.5],
    macro: [0.06, 0.06, 6, 0],
  }),
  polymer_tan: Nt("polymer", {
    tint: 1,
    color: 7299144,
    wet: [0, 0.7, 0.6, 0.5],
    macro: [0.06, 0.06, 6, 0],
  }),
  rubber: Nt("polymer", {
    tint: 1,
    color: 1052688,
    rough: 1.4,
    wet: [0.05, 0.6, 0.6, 0.4],
    macro: [0.06, 0.06, 6, 0],
  }),
  carbon: Nt("carbon", {
    wet: [0, 0.8, 0.6, 0.5],
    macro: [0.05, 0.05, 6, 0],
  }),
  // MILK FROG (婵傛儼娲? skin for the first-person hands, arms and webbed fingers.
  // Vertex colors carry the palette (orange back, cream palms, brown toe tips),
  // so the material itself stays neutral and non-additive.
  glove_fabric: Nt("fabric", {
    tint: 0,
    color: 16777215,
    rough: 0.62,
    metal: 0,
    wet: [0.3, 0.7, 0.6, 0],
    macro: [0.08, 0.04, 8, 0],
  }),
  armor_white: Nt("armor", {
    tint: 1,
    color: 11449528,
    wet: kc,
    macro: [0.08, 0.08, 2.5, 0.15],
  }),
  armor_orange: Nt("armor", {
    tint: 1,
    color: 12670234,
    wet: kc,
    macro: [0.08, 0.08, 2.5, 0.15],
  }),
  wood_pallet: Nt("wood", {
    wet: u3,
    macro: [0.2, 0.1, 0.9, 0.4],
  }),
  wood_dark: Nt("wood", {
    color: 9074794,
    wet: u3,
    macro: [0.2, 0.1, 0.9, 0.4],
  }),
  plastic_blue: Nt("plastic", {
    tint: 1,
    color: 1920134,
    wet: i1,
  }),
  plastic_red: Nt("plastic", {
    tint: 1,
    color: 9314074,
    wet: i1,
  }),
  plastic_grey: Nt("plastic", {
    tint: 1,
    color: 4935508,
    wet: i1,
  }),
  tarp: Nt("tarp", {
    tint: 1,
    color: 3885626,
    wet: i1,
    macro: [0.1, 0.1, 1.2, 0.2],
  }),
  cardboard: Nt("cardboard", {
    wet: [0.4, 0.75, 0.6, 0],
  }),
  rope: Nt("rope", {
    macro: r1,
  }),
  tire: Nt("tire", {
    wet: [0.1, 0.6, 0.6, 0.3],
    macro: r1,
  }),
  glass: Nt("glass", {
    tint: 3,
    transparent: !0,
    wet: s1,
    macro: a1,
  }),
  // 同上：Tn 里没有 glass_dirty 这个 surface，脏玻璃只是把 Tn.glass 再染脏一点
  // （tint 3 会把 diffuse 乘上去）。buildings.js:1271 真的在用这个材质。
  glass_dirty: Nt("glass", {
    tint: 3,
    transparent: !0,
    wet: s1,
    macro: a1,
  }),
  hull_paint: Nt("hull", {
    tint: 1,
    color: 1778219,
    wet: kc,
    macro: o1,
  }),
  hull_red: Nt("hull", {
    tint: 1,
    color: 6233880,
    wet: kc,
    macro: o1,
  }),
  water_dark: Nt("water", {
    wet: s1,
    macro: a1,
  }),
  // ---- 閺堝牊娴矾闂嗐劌璐?(water town) palette ----
  // 闂堟帞鐓堕弶?paving: wet stone tuned so puddles and the soaked band read everywhere
  // 街道石板在 1 m 内读成"大色块 + 白点"：macro 世界频率只有 0.35（约 2.9 m 一个周期），
  // 而 wet[1]=0.22 把粗糙度乘到镜面档，湿面高光在地砖上炸出一片白点。
  // scale 1.7 把 4 m 的重复压到约 2.3 m、每块板约 0.75 m；macro 提到 0.85 补一档高频；
  // 湿面粗糙度乘子抬到 0.34（还是湿的，但不再当镜子）。
  stone_paving: Nt("flagstone", {
    wet: [0.62, 0.34, 0.5, 0],
    rough: 1.12,
    metal: 0.14,
    macro: [0.14, 0.12, 0.85, 0.22],
    scale: 1.7,
  }),
  stone_paving_dry: Nt("flagstone", {
    tint: 2,
    color: 13490404,
    wet: [0.25, 0.4, 0.5, 0.2],
    rough: 1.25,
    metal: 0.1,
    macro: [0.2, 0.1, 0.5, 0.3],
  }),
  // 台明/亭台顶面. stone_paving is the rainy street: wet[1]=0.22 is a roughness
  // MULTIPLIER, i.e. a near mirror, which is fine for a whole street where the
  // joints break it up — but on a bare 5x5 m deck it turned the platform into a
  // second sheet of water. Keep the damp sheen (0.62), drop the metal, and raise
  // `scale` so uSlUv.z = 2.4/4 brings the slab joints down to ~1.7 m and the deck
  // reads as three or four stones instead of one plate.
  // 台明石材：整块地面在阳光下一片惨白，原因是 tint:1 走的是 `rgb + diffuse*alpha`
  // 的加法混合，等于在本来就不暗的 flagstone 烘焙图上再加一层颜色；加上 0.06 的
  // metal 与 wet[1]=0.62 的镜面，地面就成了抛过光的白瓷。改成乘算(tint:0)并压暗、
  // 去金属、拉高粗糙度，wet 只留一点点水汽。
  stone_deck: Nt("flagstone", {
    tint: 0,
    color: 4871744,
    rough: 1.34,
    metal: 0,
    wet: [0.2, 0.5, 0.32, 0.03],
    macro: [0.16, 0.1, 0.6, 0.28],
    scale: 2.4,
    nrm: 0.35,
  }),
  // 桥面石：石板铺装，中灰、哑光。stone_paving 反光太强（桥面成了一条黑亮的带子），
  // stone_deck 又太暗（那支是给台明压过曝用的），所以单开一支。
  // wet[1] 是"粗糙度乘子"：原来给 0.46，等于把 rough 1.12 压到 0.5，
  // 桥面在掠射角就成了一面镜子（一片黑壳 + 一团白高光）。桥面基本是干的，
  // 这里把乘子设成 1.0，只留 0.08 的轻微压暗。
  stone_bridge: Nt("flagstone", {
    tint: 0,
    color: 10263700,
    rough: 1.18,
    metal: 0,
    wet: [0.08, 1.0, 0.18, 0.0],
    macro: [0.14, 0.09, 0.55, 0.25],
    scale: 1.8,
    nrm: 0.5,
  }),
  // 勒脚/石墙：原来 tint:1 走的是"rgb + diffuse*alpha"的加法混合，晴天直射下
  // 整条窗下石台被烧成纯白，像两条会发光的枕头。改成普通乘性着色，
  // 基色压到中性灰偏暖，阳光下发亮但不再过曝。
  stone_wall: Nt("flagstone", {
    tint: 0,
    color: 9211016,
    wet: [0.3, 0.62, 0.6, 0.25],
    macro: [0.2, 0.11, 0.32, 0.45],
    rough: 1.05,
    metal: 0,
  }),
  // 鐏忓繘娼氶悺?roof: cold, slightly glazed, so the moon gives the barrels a rim
  roof_tile: Nt("pantile", {
    tint: 0,
    // the tile bed is a single-surface shell, so it must be double-sided: its
    // underside is the dark 望板 ceiling you see under an eave, and a
    // single-sided bed lets the sky show straight through the roof
    side: 2,
    color: 11842734,
    rough: 0.92,
    wet: [0.06, 0.8, 0.45, 0.15],
    // grime down: a tiled roof should go dark in the rain, not sink to a black
    // silhouette against the sky
    macro: [0.24, 0.16, 0.32, 0.34],
  }),
  roof_ridge: Nt("pantile", {
    tint: 0,
    side: 2,
    color: 9079683,
    rough: 1.3,
    wet: [0.05, 0.8, 0.7, 0.4],
    // a ridge is a rolled tile sitting proud of the slope: keep it a step lighter
    // than the field tiles so its silhouette never reads as a black bar
    macro: [0.22, 0.16, 0.26, 0.42],
  }),
  // 彩画: the painted architrave of a 官式 building. 石青 blue and 藤黄 gold laid
  // on flat ground — the pattern itself is built from geometry in classical.js,
  // these are only the two pigments.
  caihua_blue: Nt("limewash", {
    tint: 0,
    color: 3034758,
    rough: 1.05,
    wet: [0.02, 0.86, 0.8, 0.3],
    macro: [0.12, 0.06, 0.1, 0.4],
  }),
  // 灯笼五金（宝盖、金口、腰箍、穗结）。用 caihua_gold 会读成橄榄绿，
  // 用 brass 这类金属在没有环境反射的小件上又会塌成黑块；这里走 paint 的
  // 加法混合 + 暖自发光，保证白天是亮黄铜、夜里是一盏铜件。
  lamp_gold: Nt("paint", {
    tint: 1,
    color: 15248474,
    rough: 0.52,
    metal: 0,
    emissive: 7033618,
    emissiveIntensity: 0.55,
  }),
  caihua_gold: Nt("limewash", {
    tint: 0,
    color: 11771712,
    rough: 0.72,
    wet: [0.06, 0.7, 0.66, 0.5],
    macro: [0.1, 0.05, 0.08, 0.3],
  }),
  // 閻ц棄顣?lime plaster: leaves the wash streaks readable, never a flat white card
  // 白墙（外墙抹灰）。surf 已按纸筋灰重建，这里只调三件事：
  //   * color 从 #DDEED1（偏绿的冷白）换成 #E8DFCC（暖米白）——tint 0 是乘算，
  //     底色不暖，灯光再怎么打都是冷白；
  //   * wet[2] 竖向水渍权重 0.55 -> 0.22、wet[3] 水面珠 0.34 -> 0.10：那两条竖纹
  //     在世界坐标里只有 11 cm 周期，正是"墙上有竖条"的另一半来源；
  //   * macro 污渍量 0.30 -> 0.18（任务清单第 3 节），频率 4.2 -> 5.0（斑块收到
  //     20 cm），对比 0.05 -> 0.03，别让噪声在 3 m 视距上长成墨渍。
  plaster: Nt("limewash", {
    tint: 0,
    color: 15327954,
    rough: 1.12,
    wet: [0.09, 0.66, 0.22, 0.1],
    macro: [0.03, 0.08, 5.0, 0.18],
    // 抹灰是"平"的：砂粒只在颜色上，不该在法线上。nrm=1 时 118 频的 grain 会在
    // 2 m 视距上读成斜纹布，0.6 刚好留下手抹的起伏而不留编织感。
    nrm: 0.6,
  }),
  // 烟熏 + 雨淋过的墙：改用 tint 0（乘算）而不是 tint 2（luma 重着色）——
  // tint 2 会把 96% 的灰泥纹理直接替换成"材质色 x 亮度"，那面墙在近处是平的。
  // 底色 #D3C6AE 只比白墙低一档明度、低一档彩度，脏但不发绿。
  plaster_stained: Nt("limewash", {
    tint: 0,
    color: 14076854,
    rough: 1.22,
    wet: [0.16, 0.72, 0.26, 0.12],
    macro: [0.035, 0.09, 4.4, 0.26],
    nrm: 0.65,
  }),
  // 閼颁焦娼愰張?weathered fir: greyer than a fresh plank, for posts, beams and
  // balustrades. wood_dark stays for furniture and signs.
  timber: Nt("wood", {
    tint: 1,
    // darker tint so the surf's grain carries the colour instead of being washed
    // out by the additive term (tint 1 adds the material colour on top).
    // 057 5B 48 was a grey-green that read as weathered concrete on every beam;
    // 0x7D6144 keeps the grain readable but warms the wooden members.
    color: 8212804,
    rough: 1.18,
    wet: [0.12, 0.78, 0.65, 0.5],
    macro: [0.24, 0.18, 0.3, 0.55],
  }),
  timber_red: Nt("wood", {
    tint: 1,
    color: 9058850,
    rough: 1.0,
    wet: [0.1, 0.8, 0.7, 0.6],
    macro: [0.14, 0.1, 0.25, 0.6],
  }),
  lacquer_red: Nt("paint", {
    tint: 1,
    color: 10369830,
    rough: 1.1,
    wet: [0.06, 0.85, 0.7, 0.4],
    macro: [0.1, 0.08, 0.2, 0.55],
  }),
  // earth under the bamboo: dark, matte and never glossy, so a planting bed
  // reads as soil rather than as a dark puddle on the paving
  soil_bed: Nt("concrete", {
    tint: 0,
    color: 2365970,
    rough: 1.35,
    wet: [0.0, 1.0, 0.6, 0.0],
    macro: [0.3, 0.22, 0.3, 0.7],
  }),
  stone_kerb: Nt("flagstone", {
    tint: 1,
    color: 7895665,
    rough: 1.1,
    wet: [0.35, 0.42, 0.55, 0.2],
    macro: [0.24, 0.12, 0.4, 0.4],
  }),
  // 绐楃焊 / 鐏绾? emissive standard materials so the glow still takes fog,
  // tone mapping and the bloom pass instead of being a flat unlit card.
  // 商户窗纸：白天不能像灯泡。同一支材质，自发光降到 1/3、底色压暗一档，
  // 否则临街两扇窗会烧成两块饱和橙，跟整面墙不是一个调子。
  // 糊窗纸（未点灯）。原来是 0xC89FD2 的紫粉自发光、强度默认 1.0，白天整扇窗
  // 就是一块发光的淡紫板。改成暖米白 + 0.22，白天靠天光，只在夜里透一点暖底。
  window_paper_dim: Nt("limewash", {
    tint: 0,
    color: 13486264,
    rough: 1.45,
    wet: [0.02, 0.95, 0.7, 0.12],
    macro: [0.04, 0.035, 0.22, 0.16],
    emissive: 14933784,
    emissiveIntensity: 0.22,
  }),
  // 点灯的窗纸：color 原来是 0x968A5C（橄榄黄），叠上 limewash 的底色后
  // 整扇窗读成黄绿；换成暖米白，暖色交给 emissive。
  window_paper: Nt("limewash", {
    tint: 0,
    color: 15260344,
    rough: 1.4,
    wet: [0.05, 0.9, 0.7, 0.2],
    macro: [0.05, 0.04, 0.2, 0.15],
    // 4.2 会把窗纸烧成一整块白，看不出纸纹；1.4 白天又太像灯箱。
    // 0.85 是折中：白天读作暖纸、夜里仍是明显点着的一扇窗。
    emissive: 16758819,
    emissiveIntensity: 0.85,
  }),
  // 室内抹灰：与外墙同一套，但斑块频率高一倍、对比只有三分之一。
  // 外墙的 1.15 频率在 3 m 视距上会放大成大片墨渍，屋里根本不能看。
  // 室内净抹灰：paint 系（不是 limewash）但把宏观斑压到几乎为零。
  // 之前用 Xa() 别名，它默认 macro [0.2,0.16,0.4,0.45] —— 2.5 m 周期、±20% 对比，
  // 在 6 m 长的整墙上正好读成竖条状灰斑，这才是"墙上有横栏竖纹"的真凶。
  plaster_clean: Nt("paint", {
    // tint 必须保持 1：改成 0 会让底色失去 diffuse*alpha 的提亮，整面墙直接压黑。
    tint: 1,
    color: 14273706,
    // wet[2] 是"竖条水渍"的权重：室内墙没有雨水冲刷，0.7 会在墙上刷出一片
    // 像抓痕的深色竖线（从店里往外看最明显）。压到 0.12，只留一点不均匀。
    wet: [0.02, 0.9, 0.12, 0.06],
    macro: [0.035, 0.06, 3.2, 0.12],
    // 室内墙只吃环境光（天空 IBL 是冷的），离灯远的那面会整片发蓝。
    // 加一层很淡的暖自发光当作"木地板与木作的反弹光"——只影响室内墙，
    // 这个材质只在店铺内墙用（town.js 的 innerMat）。
    emissive: 6964518,
    emissiveIntensity: 1.7,
  }),
  plaster_inner: Nt("limewash", {
    tint: 1,
    color: 13213027,
    rough: 1.28,
    wet: [0.01, 0.9, 0.55, 0.18],
    macro: [0.02, 0.06, 9.0, 0.22],
  }),
  // 红灯笼纸：朱红纸面 + 暖红自发光（原来那支偏粉橙，夜里读成奶油色）
  lantern_red: Nt("limewash", {
    tint: 0,
    color: 12595236,
    rough: 1.2,
    wet: [0.02, 0.95, 0.8, 0.1],
    macro: [0.05, 0.04, 0.2, 0.1],
    emissive: 14773272,
  }),
  lantern_paper: Nt("limewash", {    tint: 0,
    color: 11890084,
    rough: 1.3,
    wet: [0.02, 0.95, 0.8, 0.1],
    macro: [0.05, 0.04, 0.2, 0.1],
    emissive: 16744704,
    emissiveIntensity: 3.4,
  }),
  interior_dark: Nt("limewash", {
    tint: 2,
    color: 2961712,
    rough: 1.5,
    wet: [0.02, 0.9, 0.4, 0],
    macro: [0.08, 0.06, 0.2, 0.1],
  }),
};

const fA = Nt("metal", {
  tint: 1,
  color: 8027520,
  wet: aa,
});

const dA = `
varying vec3 vSlPos;
#ifdef SL_TRIPLANAR
varying vec3 vSlONrm; varying vec3 vSlAx; varying vec3 vSlAy;
#endif
`;

const pA = `
#ifdef SL_TRIPLANAR
  vSlPos = position; vSlONrm = normal;
  vec3 slAx = vec3(1.0, 0.0, 0.0), slAy = vec3(0.0, 1.0, 0.0);
  #ifdef USE_SKINNING
    slAx = (skinMatrix * vec4(slAx, 0.0)).xyz; slAy = (skinMatrix * vec4(slAy, 0.0)).xyz;
  #endif
  #ifdef USE_INSTANCING
    slAx = mat3(instanceMatrix) * slAx; slAy = mat3(instanceMatrix) * slAy;
  #endif
  vSlAx = normalize(mat3(modelViewMatrix) * slAx); vSlAy = normalize(mat3(modelViewMatrix) * slAy);
#else
  vec4 slWP = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    slWP = instanceMatrix * slWP;
  #endif
  vSlPos = (modelMatrix * slWP).xyz;
#endif
`;

const mA = `
uniform float uSlWet; uniform vec4 uSlWetP; uniform vec4 uSlMacro; uniform vec3 uSlUv; uniform vec2 uSlX;
varying vec3 vSlPos;
#ifdef SL_TRIPLANAR
varying vec3 vSlONrm; varying vec3 vSlAx; varying vec3 vSlAy;
vec3 slTw; vec2 slUx; vec2 slUy; vec2 slUz;
vec4 slTri(sampler2D t){ return texture2D(t, slUx) * slTw.x + texture2D(t, slUy) * slTw.y + texture2D(t, slUz) * slTw.z; }
#endif
vec4 slORM; vec2 slUv; float slWetK = 0.0; float slUp = 0.0; float slMac = 0.5; float slMac2 = 0.5; float slBead = 0.0;
float slH(vec3 p){ p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float slN3(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(slH(i), slH(i + vec3(1.0, 0.0, 0.0)), f.x), mix(slH(i + vec3(0.0, 1.0, 0.0)), slH(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(slH(i + vec3(0.0, 0.0, 1.0)), slH(i + vec3(1.0, 0.0, 1.0)), f.x), mix(slH(i + vec3(0.0, 1.0, 1.0)), slH(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
`;

const gA = `
#ifdef SL_TRIPLANAR
  { vec3 slOn = normalize(vSlONrm); vec3 slW3 = pow(abs(slOn), vec3(6.0)); slTw = slW3 / (slW3.x + slW3.y + slW3.z);
    vec3 slQ = vSlPos * uSlUv.z; slUx = slQ.zy; slUy = slQ.xz; slUz = slQ.xy; }
  vec4 sampledDiffuseColor = slTri(map);
  slORM = slTri(roughnessMap);
#else
  slUv = vMapUv * uSlUv.xy;
  vec4 sampledDiffuseColor = texture2D(map, slUv);
  slORM = texture2D(roughnessMap, slUv);
#endif
#ifdef SL_FX
  {
    #ifdef FLAT_SHADED
      vec3 slVN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
    #else
      vec3 slVN = normalize(vNormal);
      #ifdef DOUBLE_SIDED
        slVN *= gl_FrontFacing ? 1.0 : -1.0;
      #endif
    #endif
    vec3 slWN = inverseTransformDirection(slVN, viewMatrix);
    vec3 slMp = vSlPos * uSlMacro.z;
    slMac = slN3(slMp); slMac2 = slN3(slMp * 3.7 + 11.3);
    float slM = slMac * 0.65 + slMac2 * 0.35 - 0.5;
    // 近距衰减：抹灰的大块斑在 3 m 内被放大成墨渍，室内根本不能看。
    // 按到相机的距离把宏观斑压掉，1 m 处只剩 18%，5 m 外恢复原样。
    float slNear = smoothstep(1.0, 5.0, distance(vSlPos, cameraPosition));
    sampledDiffuseColor.rgb *= 1.0 + uSlMacro.x * slM * 2.0 * mix(0.18, 1.0, slNear);
    float slGr = smoothstep(0.5, 0.85, slMac * 0.6 + slMac2 * 0.4 + (1.0 - slORM.r) * 0.3) * uSlMacro.w;
    sampledDiffuseColor.rgb *= 1.0 - slGr * 0.35;
    #if SL_TINT == 1
      sampledDiffuseColor.a *= 1.0 - slGr * 0.2;
    #endif
    // 接缝 AO: a cheap contact shadow. Vertical faces darken toward the ground the
    // way an unoccluded corner would, so walls, posts and steps stop looking like
    // decals floating on the paving. Up-facing surfaces are left alone.
    {
      float slVAO = 1.0 - smoothstep(0.15, 0.85, slWN.y);          // 1 on verticals
      float slHAO = mix(0.42, 1.0, smoothstep(0.0, 1.25, vSlPos.y));
      float slCAO = mix(0.72, 1.0, smoothstep(0.55, 2.6, vSlPos.y)); // broad ambient falloff
      sampledDiffuseColor.rgb *= mix(1.0, slHAO * slCAO, slVAO * 0.9);
    }
    // rain wetness: strongest on up-facing faces, streaky on verticals, none underneath
    slUp = smoothstep(0.15, 0.85, slWN.y);
    float slExpo = smoothstep(-0.4, -0.05, slWN.y);
    float slStreak = 0.0;
    #ifndef SL_TRIPLANAR
      float slSc = vSlPos.x + vSlPos.z;
      slStreak = slN3(vec3(slSc * 9.0, vSlPos.y * 0.55 + slSc * 5.0, slSc * 0.7 + 3.0)) * slN3(vec3(slSc * 29.0, vSlPos.y * 1.1 + slSc * 2.2, 7.0));
      slStreak = smoothstep(0.12, 0.42, slStreak) * smoothstep(0.3, 0.7, slN3(vec3(slSc * 1.1, vSlPos.y * 0.25, 1.7)));
    #endif
    float slW = uSlWet * uSlX.x * slExpo;
    slWetK = slW * mix(uSlWetP.z * (0.55 + 0.9 * slStreak), 0.75 + 0.5 * slMac, slUp);
    #ifndef SL_TRIPLANAR
      { float slLow = smoothstep(0.5, 0.0, vSlPos.y) * (1.0 - slUp) * slExpo;        // damp, splashed band where things meet the ground
        slWetK += slW * slLow * 0.6;
        float slLg = 1.0 - slLow * min(uSlMacro.w, 0.5) * 0.45;
        sampledDiffuseColor.rgb *= slLg;
        #if SL_TINT == 1
          sampledDiffuseColor.a *= slLg;
        #endif
      }
    #endif
    slWetK = clamp(slWetK, 0.0, 1.0);
    float slBf = clamp(1.0 - length(fwidth(vSlPos)) * 120.0, 0.0, 1.0);
    if (uSlWetP.w > 0.0 && slBf > 0.0) {
      float slB = slN3(vSlPos * 170.0) * 0.6 + slN3(vSlPos * 410.0 + 5.0) * 0.4;
      slBead = smoothstep(0.6, 0.68, slB) * uSlWetP.w * slW * slBf * (0.4 + 0.6 * slUp + 0.5 * slStreak);
    }
  }
#endif
#if SL_TINT == 1
  diffuseColor.rgb = sampledDiffuseColor.rgb + diffuse * sampledDiffuseColor.a;
#elif SL_TINT == 2
  { float slL = clamp(dot(sampledDiffuseColor.rgb, vec3(0.3333)) / 0.19, 0.55, 1.35);
    diffuseColor.rgb = mix(sampledDiffuseColor.rgb, diffuse * slL, sampledDiffuseColor.a * 0.96); }
#elif SL_TINT == 3
  diffuseColor *= sampledDiffuseColor;
#else
  diffuseColor.rgb *= sampledDiffuseColor.rgb;
#endif
#ifdef SL_FX
  { float slLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    diffuseColor.rgb = mix(vec3(slLum), diffuseColor.rgb, 1.0 + 0.25 * slWetK * uSlWetP.x * 2.0);
    diffuseColor.rgb *= 1.0 - uSlWetP.x * slWetK; }
#endif
#ifdef SL_ACUT
  // alpha-tested wire mesh that survives distance: wires stay ~1 px wide through the mips (lowered threshold),
  // then dissolve into a stable ~1/3-coverage dither veil once the diamonds themselves are sub-pixel.
  { vec2 slFw = fwidth(slUv) * 512.0; float slLod = log2(max(max(slFw.x, slFw.y), 1e-4));
    float slThC = 0.5 * exp2(-clamp(slLod - 1.0, 0.0, 4.0));
    float slIgn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float slTh = mix(slThC, 0.05 + slIgn * 0.80, smoothstep(3.5, 5.5, slLod));
    diffuseColor.a = sampledDiffuseColor.a > slTh ? 1.0 : 0.0;
    // sub-pixel wires: the surviving fragments stand in for a much thinner wire, so dim them (no white sheets in the sun)
    diffuseColor.rgb *= mix(1.0, 0.45, smoothstep(1.5, 4.5, slLod)); }
#endif
`;

const vA = `
float roughnessFactor = roughness * slORM.g;
#ifdef SL_FX
  roughnessFactor += uSlMacro.y * ((slMac2 - 0.5) * 1.4 + (slMac - 0.5) * 0.8);
  roughnessFactor = mix(roughnessFactor, roughnessFactor * uSlWetP.y, slWetK);
  roughnessFactor = mix(roughnessFactor, 0.05, slBead);
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) && !defined( SL_TRIPLANAR )
  { float slNl = length(texture2D(normalMap, slUv).xyz * 2.0 - 1.0);
    roughnessFactor = sqrt(roughnessFactor * roughnessFactor + clamp(1.0 - slNl, 0.0, 1.0) * 0.6); }
#endif
roughnessFactor = clamp(roughnessFactor, 0.045, 1.0);
`;

const xA = `
float metalnessFactor = metalness * slORM.b;
`;

const yA = `
#ifdef SL_TRIPLANAR
  { vec3 slOn = normalize(vSlONrm);
    vec3 slTx = texture2D(normalMap, slUx).xyz * 2.0 - 1.0, slTy = texture2D(normalMap, slUy).xyz * 2.0 - 1.0, slTz = texture2D(normalMap, slUz).xyz * 2.0 - 1.0;
    slTx.xy *= normalScale; slTy.xy *= normalScale; slTz.xy *= normalScale;
    slTx = vec3(slTx.xy + slOn.zy, abs(slTx.z) * slOn.x); slTy = vec3(slTy.xy + slOn.xz, abs(slTy.z) * slOn.y); slTz = vec3(slTz.xy + slOn.xy, abs(slTz.z) * slOn.z);
    vec3 slNo = normalize(slTx.zyx * slTw.x + slTy.xzy * slTw.y + slTz.xyz * slTw.z);
    vec3 slA = normalize(vSlAx), slB = normalize(vSlAy); vec3 slC = cross(slA, slB);
    normal = normalize(slA * slNo.x + slB * slNo.y + slC * slNo.z);
    #ifdef DOUBLE_SIDED
      normal *= faceDirection;
    #endif
  }
#elif defined( USE_NORMALMAP_TANGENTSPACE )
  { vec3 mapN = texture2D(normalMap, slUv).xyz * 2.0 - 1.0;
    mapN.xy *= normalScale * (1.0 - 0.45 * slWetK * slUp);
    normal = normalize(tbn * mapN); }
#endif
`;

const bA = ShaderChunk.aomap_fragment.replace(
  "texture2D( aoMap, vAoMapUv ).r",
  "slORM.r",
);

export { c3, l1, fA, dA, pA, mA, gA, vA, xA, yA, bA };
