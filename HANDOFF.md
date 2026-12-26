# 交接说明 · 奶蛙突击 / 月渡雨巷

Three.js + Vite 的第一/第三人称射击游戏，纯前端（联机为可选 Node 房间服务器）。

## 怎么跑

```bash
npm install          # 首次
npm run dev          # 开发，http://127.0.0.1:5173
npm run build        # 构建到 dist/
npm run check        # 语法 / 模块 / 归档校验
npm test             # 屋顶几何 / 材质解析 / 存储层单测
npm run mp           # 联机房间服务器（WebSocket + 数据接口，端口 8765）
```

## 已发布状态

- GitHub：`https://github.com/zps7700/naiwa3d`（`master` 源码，`main` 为 Pages 构建产物）
- Pages：`https://zps7700.github.io/naiwa3d/`
- VibeHub：slug `3d-wWTW`，作品页 `https://gamesvibe.app/play/KhJ0zlJhoWdsSl-giVNFc`
  用官方 CLI 更新：`vibehub update --slug 3d-wWTW --dir ./dist --category-id cat-game`
  **发布时不要覆盖封面和 6 张截图**（`media-src/` 是原图）。

## 最近做完的

- 奶蛙与噜噜改用原始 GLB，第三人称道具随装备槽切换
- 第一人称：主武器 / 榴弹炮保留持枪手；匕首与投掷物只露武器本体
- 生命值 HUD 不再被左下作战规则面板遮挡
- 构建：three 引擎 696 KB 与业务 874 KB 分包；首屏只预加载奶蛙
- 画质帧率：灯池按画质档 3/4/5/6/8 盏，low 档阴影 1024，程序化纹理 8x 各向异性
- 联机服务器：每局落盘 + `/api/leaderboard`、`/api/matches`、`/api/stats`

## 还差什么

1. **GitHub CI 未接通**：`VIBEHUB_PROJECT_TOKEN` 已写入仓库 Secret，但本机到 `github.com:443` 的写通道不可达，`vibehub github-setup` 在推送工作流分支这步失败。代码已备好，网络恢复后重跑该命令即可。
2. 残局镜头（结算时朝向仍偏简化）。

## 2026-12-14 这一轮做完的

- **draw calls：814 → 341**（同一视角 q=high day，`renderer.info.render.calls`）
  - 门扇、门钉、铺首、窗棂全部改挂 `staticRoot`（原来挂在 `dynRoot`），`interior.js`；
  - 墙上的 `lantern_spill` 贴花原来 50 个独立 mesh → 按材质缓存成 1 个（`town.js` 的 `addSpill`）；
  - `batchStaticMeshes` 合批桶 key 补上 `renderOrder`（`geometry.js`），否则贴花会被压到 0；
  - 远景 backdrop 除雾片外整体合批（`townscape.js`：`staticPart` → `batchStaticMeshes`，雾片单独漂移；远景灯柱的 `PointLight` 挂到外层 root，避免被合批吞掉）：backdrop 102 → 25 mesh；
  - 可见 mesh 575 → 151，`level-dynamic` 380 → 10 mesh。
- **音效补齐**：原来 19 个事件没有任何声音，现在有 11 个新合成音 + 18 条事件绑定
  - `synthesis.js` 新增 `npPickup / npWhoosh / npConfirm / npThud / npMatchStart / npMatchOver / npBell / npClack / npBeep / npRescue / npTick`；
  - `library.js` 新增 11 条定义（`pickup_ping`、`throw_whoosh`、`hit_confirm`、`hit_thud`、`match_start`、`match_over`、`tower_bell`、`slot_swap`、`radio_beep`、`rescue_chime`、`clock_tick`）；
  - `audio.js` 绑定：`ammo:refill / special:refill / special:granted / ammo:respawn`、`weapon:throw`、`aoe:explode / weapon:explosion`、`enemy:hit`、`player:hitEnemy`、`weapon:slot / special:equip`、`match:start`、`match:over`、`match:tower`、`player:rescued`、`radio:line`、`match:clock`（仅最后 10 秒滴答）。
  - 验证：11 个生成器离线自检全部通过（峰值 0.36–1.15、无 NaN）；运行时 `G.audio.names` 66 个含全部新名字，11 个事件 emit 零报错。

### 同一轮补的（水面 / 天空 / 铺装）

- **水天接缝**：`src/world/ground/water.js` 的 `LR` 远端雾色改成和 `src/render/sky.js`
  的 `horizonColor(d)` 同一套公式（同一组 `uHor/uHorAway`、同样的 1.15/1.25/1.9 抬升与地平雾带），
  `smoothstep(220, 860, gSDist)` 混出；以前是 `*0.85/*0.8` 的近似色，天与水之间切一条硬直线。
- **远海弧纹**：`gNxz` 乘 `nFade = 1 - 0.96*smoothstep(50, 230, sd)`；
  `swellFade = 1 - smoothstep(70, 260, sd)` 把涌浪振幅收回 0.5 —— 80 m 外不再有一道道平行明暗带。
- **远景铺装弧纹**：`src/world/ground/asphalt.js` 石板加 `jFade = 1 - smoothstep(18, 55, gDist)`，
  逐块分色 / 缝 / 倒角 / 法线凹凸随距离淡出 —— 50~90 m 的 apron（`stone_paving_wet`）
  原先读出同心弧（石板缝的摩尔纹），现在是一整片均质湿石。
- **巡检**：`D:\Downloads\naiserve\shots.mjs` 支持单机位切 `tod`（`G.daycycle.set(tod, true)`）；
  `gen_spec_r7.cjs` 生成 `spec-r7.json` 44 机位（day 22 + night 22），**一次开机全拍完**
  （`r7.log` / `r7/*.jpg` / 4 张 contact sheet `sheet-r7-*.png`）。
  对照：同机位 day / night 平均亮度 86.9/65.0、84.6/59.7、83.6/44.9。
- **三闸门**：`npm run check` 通过（100 模块 / 22 字体）、`npm test` 全部通过、
  `npm run build` 578 ms（three 695.65 KB gzip 176.75；index 879.93 KB gzip 318.05）。

### 本轮补的（门窗 / 远景村 / 截图全套）

- **对岸铺面被远景村压住**：`src/world/backdrop/townscape.js` 里远景村 `buildVillage` 的
  `x0:38.5,x1:47` 与 `x0:48,x1:64` 正好盖在 x=45.5 的对岸铺面（前墙 42.7~48.3）上，
  从运河看过去只看到一堵深蓝灰空墙、门和匾全被挡住。
  改成 `[[-30,-7],[15,28]] → x0:52,x1:64`、第二处 `x0:50,x1:66`，对岸 6 间铺子的门（铺首+门钉）、
  窗（暖黄窗纸）、匾额（听风阁/石桥坊/青瓦堂/月渡书斋/雨巷茶寮/半塘米行/临水酒家）全部露出来。
- **补拍对岸外观**：`gen_spec_houses.cjs` 的 `farZ` 外观机位从 `xf-3.4`（落进 backdrop 村里）改
  `[33.2,2.3,z → xf,2.2,z]`；hf4f/hf5f（z=11.4/17.8）落在东岸长廊里，
  再审改 `37.0,2.1,z → 42.7,2.0,z` fov 52。结果在 `D:\Downloads\naiserve\rhf2`、`rhf3`。
- **截图全覆盖（这一轮）**：
  - 屋子：`h*` 43 个位置 × day/night = 86 张（`rh/`）+ 对岸改正后 12 张（`rhf2/`）+ 4 张（`rhf3/`）；
  - 玩法：`rgp/`、`rgp2/` 11 张（第三人称背影、友军大奶蛙、噜噜 hound、gull 无人机带血条、开火/爆炸）；
  - 界面：`rui/` 6 张（标题/设置/操作说明/暂停/信号丢失/盐线已静默，HUD 隐藏后干净）；
  - 时段：`rtod/` dawn/dusk × 3 机位 6 张；
  - 画质：`rq-low/`、`rq-test/` 各 3 张（street-day / overview-day / overview-night）。
- **音效补齐**：`src/audio/synthesis.js` + `library.js` 新增 11 条配方（瞄准、跳落、爆炸、补给、充能、胜利、失败、
  破门、飞溅、切换）；`audio.js` 给 24 个此前只 `emit` 没绑 `on` 的事件补上播放，
  `G.audio.names` 由 55 → 66 条。
- **draw call**：`townscape.js` 远景整体 `batchStaticMeshes`（灯笼/村屋/柳树/舢板 102→25 组），
  `geometry.js` 的 `batchStaticMeshes` 分桶补 `renderOrder`；`interior.js` 门/窗部件从 dynRoot 挪到 staticRoot 后
  被并掉 —— 高层 814→341 calls（第一帧校验 495→341）。
- **天/水接缝**：`water.js` 远端雾色改用 `sky.js` 的 `horizonColor(d)` 同一公式（去掉硬直线）；
  远海弧纹加 `nFade` / `swellFade`；`asphalt.js` 石板加 `jFade`（18→55 m 淡出逐块分色），
  远景不再有一圈圈波纹。
- **三闸门**：`npm run check` 通过（100 模块 / 22 字体）、`npm test` 全过、`npm run build` 570 ms
  （three 695.65 KB gzip 176.75；index 880.98 KB gzip 318.38）。

## 2026-12-15 这一轮（出生点右侧店铺的门洞）

- **远景村回退**：上一轮为"对岸铺面被挡"把 `src/world/backdrop/townscape.js` 的
  `buildVillage` 两处 x 范围往后挪了（38.5..47 → 52..64、48..64 → 50..66）。
  用户指出别动对岸，两处已改回原值（`x0:38.5,x1:47` 与 `x0:48,x1:64`）。
- **真正的问题**：出生点 `{x:4.0,z:12.6}` 朝 +x，**右手边是南排铺子**（`z:19.6, facing:-1`）。
  从街上看「雨巷茶寮」等 7 间南排铺子的门洞中间是一整块米色平板（像门被墙堵死）。
  根因是 `furnish()` 写死了 `zf = d/2`：北排（facing:1）街面在 +d/2 一侧，南排
  （facing:-1）街面在 -d/2 一侧，于是整间屋子的陈设在南排都前后装反了——
  3 cm 的"后墙内衬"`plaster_clean` 落在临街门洞上，柜台也堵在门口。
  修：`src/world/level/interior.js` 的 `furnish()` 改为 `zf = ((o.facing ?? 1) * d) / 2`，
  `shopHouse()` 调用时传 `facing`；`src/world/level/town.js` 前后墙内衬的 0.19 m 偏置也
  按 `facing` 取号（`zf - facing*0.19` / `-zf + facing*0.19`），南排内皮不再浮在门窗外面。
- 验收：`D:\Downloads\naiserve\rspawn2`（出生点 3 张）、`rsouth`（南排 7 间铺面 + 2 张室内），
  `sheet-south.png`。门洞现在通着室内，能看到木地板和里间门；匾额/槛窗/门罩照旧。
- 三闸门：`npm run check` 通过（100 模块 / 22 字体）、`npm test` 全部通过、`npm run build` 715 ms。

## 2026-12-16 加载界面卡顿修复（boot / loading screen）

现象：启动屏动画与计时停住，卡在「调配涂料、锈迹与雨水 12%」附近。用 CDP 注入 PerformanceObserver
（`D:\Downloads\naiserve\bootprof.mjs`，longtask + rAF 间隔 + `#boot-percent/#boot-msg` 采样）实测：
一次导航中主线程长任务合计 32–42 秒，单个最长 13.4 秒、6.7 秒、4.7 秒。

改动（全部在启动链上，不改玩法）：

1. `src/world/level/town.js` —— `buildStreet` 改成生成器：14 间铺子每建完一间 `yield` 一次；
   `craftTownProps` 同样改为生成器（旗/井/盆逐件 yield）。新增导出 `TOWN_STEPS`（15 个片区，含 label）。
2. `src/world/level/level.js` —— `createLevel` 不再一次 `craftTown(t)`，而是逐步 `TOWN_STEPS` 驱动：
   生成器返回迭代器时每 yield 间 `await context.bootProgress("营造 · <片区> <k>", …)` 让出一帧；
   日志 `[town] 街巷/街面道具 …ms`。`craftTown` 本身仍同步驱动生成器，兼容直接调用方。
3. `src/render/renderer.js` —— 内景环境反射采集 `K()` 改 `async`：立方体 6 面渲染、`pmrem.fromCubemap`、
   `RoomEnvironment` PMREM 三段之间各 `await` 一帧再继续（原来 `K()` 同步 13.3 秒）；
   `onLevelReady` 里 `await K()`。
4. `src/render/materials/materials.js` —— 新增 `prebake(report)`：启动阶段分批（每段约 8ms 预算）把
   `l1` 里 74 个材质对应的程序化 MRT 纹理烘出来，段与段之间 `await` 一帧；以前是懒加载，
   第一间铺子一次性触发约 4.5 秒同步烘焙。
   `src/app/runtime.js` 在 `precompile()` 之后、`生成港区 0.14` 之前调用 `mats.prebake(setBootProgress)`。

实测（Windows / Chrome 130 headless / SwiftShader 软渲染，`q=high`、preview 本地；真 GPU 会快得多）：

| | 最长单个长任务 | longtask 合计 | 到 ready |
|---|---|---|---|
| 改造前（首轮 profile） | 13.4 s | 32.5 s（70 s 未 ready） | — |
| 改造前（warm，另一次） | 13.3 s | 31.4 s（23 个） | 46.2 s |
| 生成器 + async K 之后 | 4.5 s（第一间铺子材质懒加载） | 17.4 s（24 个） | 29.3 s |
| 再加 prebake 之后 | **0.95 s**（其余 ≤0.6 s） | 19.4 s（50 个短任务） | 见下注 |

注：软渲染 + 反复重开 Chrome 时，偶尔会在 4%「唤醒渲染器」处出现 44–105 秒的间隔（WebGL 上下文建立等待），
与本次改动无关（改造前也出现过一次 105 s）；`npm run check`、`npm test`、`npm run build` 均通过。

### 2026-12-16 用户实机反馈 U1–U3

| 编号 | 现象 | 根因 | 修法 |
|---|---|---|---|
| U1 | 竹竿从石栏/房屋/远景村里穿出 | 竹丛落点只在 run 矩形里随机撒，不看周围物件；滨水三簇贴在 x≈15.9 的石栏上 | `townscape.js`：落点遇碰撞盒/远景村占位就重摇（最多24次），放不下跳过；`CLEAR=2.9`（竹冠外伸+出檐）；`farTownRects` 由 `buildFarTown` 登记；北排退到 z -22.5..-16.8、南排 26.7..36；滨水三簇撤掉。结果 **70 丛在 / 10 丛跳过** |
| U2 | 铺子前后两个门 | `shopHouse` 后墙留了后门洞 + 后门扇 | 去掉后门：后墙外壳/内衬/台基/碰撞全部改实墙，删 `doorSet` 后门与 `backZ`。`G.doors` **40 → 20** |
| U3 | 南排铺子上层露出桌椅木板（悬空） | `furnish` 里 `zf` 随 facing 变号，但 `-zf+…`/`zf-…` 偏移没跟着翻 → facing=-1 的陈设跑到墙外 | `interior.js` 新增 `sg = zf<0 ? -1 : 1`，17 处偏移乘 `sg`（内柱/柜台/内衬/踢脚/地缝/二层矮桌卷席等） |

截图：`D:\Downloads\naiserve\ru1\`（u3-spawn-right / u3-south-row-up / u3-south-row-2 / u1-*）；三闸门：check ✓、test ✓、build 646ms ✓。


### 2026-12-16 晚：滨水竹丛恢复（用户：看不到竹子了）

- 上一轮把滨水三簇全撤后，出生点正前方（望东）看不到竹子了。恢复为矮竹（3.4~4.6 m）并西移 2 m：
  `townscape.js` 新增第三个参数 `run.clear`（矮竹不进屋檐，按自身冠幅留距），三簇用 `clear: 2.2`：
  x 12.4..13.5 / z -25.5..-16.0（4 丛）、-9.5..-4.6（3 丛，避开桥头 z -2.7..4.5）、5.5..14.5（4 丛）。
  离石栏外沿（x≈15.79）仍留 2.2 m 余量、落点继续走碰撞过滤。
- 探针 `bambooStats`：**78 丛在 / 13 丛跳过**（原 70/10，新增 11 个落点里 8 个站住）。
  截图 `D:\Downloads\naiserve\rbq\`（q1-overview / q2-quay-south / q3-quay-north / q5-rail-side）、
  `rbq2\spawn-front.jpg`（出生点正前方就有一丛竹）。check ✓ build 568 ms ✓。


### 2026-12-16 夜：竹丛地脚改「土色地砖」+ 竹竿细化

用户反馈「竹子做的有点差劲 / 一大坨底座很丑 / 先别用底座了，把竹子脚下的地砖换成泥土颜色」。

- `townscape.js buildBambooGrove`：删掉黑色大圆盘 + 土锥（后改的青石圆沿也删了）；
  改为**与铺地同朝向、同平面的 1.86×1.86 m 方形土色地砖**（BoxGeometry 1.86×0.04×1.86，中心 y=0.02），
  就是「石铺装里留出来的一格泥土」，没有凸起底座。
- `catalog.js soil_bed`：`color 0x241A12 → 0x5A4630`（近黑 → 暖土褐）。
- 竹竿：每丛 `5~8` 根 → `8~12` 根；半径 `0.022~0.038` → `0.013~0.025`（细一半以上）；
  叶簇：每竿 `7~9` → `11~14` 片，单片 `0.62~1.04 m` → `0.40~0.70 m`，叶色 `0x7f9459 → 0x8aa45f`。
- 验收：`rbq6/spawn-front.jpg`（q=low、白天、出生点朝东）、局部放大 `crop-bamboo2.png`；
  `check` ✓ `build` 580 ms ✓；截图时软件光栅启动较慢（120 s 才进入游戏），待机后正常。


### 2026-12-16 夜：性能（竹叶不投影 / 竹节减半）—— 部分达成

按 v2 提示词 §6 先测后改，q=high、白天、spec-p1 机位、`p-draws2.js`：

| 指标 | 改前 | 改后 | 目标 |
|---|---|---|---|
| renderer calls | 351 | 352 | ≤300 |
| renderer triangles | 1,863,088 | **1,806,184（−56,904，−3.1%）** | ≤1.6M |

- `townscape.js`：`bamboo_leaves` 的 `castShadow` 改 `false`（alphaTest 交叉片进阴影 pass 费采样、投影还是一团糊影）；
  竹节环间距 `0.20 → 0.27`（每竿 4 环 → 3 环）。
- 现状：calls 的大头不在可见 mesh（156 个）而在阴影/后处理 pass；tris 大头是 `roof_tile` 125k、`timber` 84k
  与角色模型（`Material.001` 55k、frog-ally 5 件共 54k）。下一步：屋顶 `n` 行数/列数再收一档、或按距离换 LOD；
  calls 需要动阴影更新频率或合批后处理 pass，风险较高，留待专门一轮。


### 2026-12-16 夜 二：屋顶网格再收一档（roofSlopeTiled）

- `town.js roofSlopeTiled`：行数 `n = 10~12 → 8~10`；每垄采样 `span/pitch*1.6 → *1.25`。
- `p-draws2.js`（q=high、白天、spec-p1）：tris **1,806,184 → 1,701,122（−105,062，累计 −161,966 / −8.7% 对 1.863M 基线）**；
  calls 361（该值随敌人/视锥每秒抖动，横比 351~361，无实质变化）。
- 截图 `D:\Downloads\naiserve\rperf4\p1.jpg`（这轮 EVAL 用的是 p-draws2 没挂 no-hurt，画面偏红是受伤去饱和，非模型问题；屋顶轮廓/翼角/宝顶正常）。
- 距 v2 目标 ≤1.6M 还差 ~10 万三角、calls 仍无解（大头在阴影/后处理 pass，不在可见 mesh 上）。下一步：`frog-ally`/`lulu` 角色模型减面，
  或按距离给屋顶换低模 LOD；calls 要专门一轮动阴影更新或后处理合批。


### 2026-12-16 夜 三：三角形达标（≤1.6M）

- `town.js roofSlopeTiled`：行数 `8~10 → 6~8`；每垄采样 `*1.25 → *1.0`（再次收网格，瓦垄凹凸靠同 mesh 的 cos 起伏与瓦面贴图）。
- `level.js`：合批后的 `level-merged` 里 `material.name === "stone_kerb"` 的 mesh 关 `castShadow`（贴地石沿，影子几乎不可辨，原本每帧 ~3.9 万三角进阴影 pass）。
- `p-draws2.js`（q=high、白天、spec-p1）：**tris 1,593,520 ≤ 1.6M ✓（基线 1,863,088，−14.5%）**；calls 345（目标 ≤300，未达）；visible 152、programs 163、lights 19；check ✓ build 567 ms ✓。
- 截图 `D:\Downloads\naiserve\rperf5\p1.jpg`：水榭攒尖顶、远屋顶轮廓、翼角/宝顶正常，无破面。
- calls 剩余差距（345 vs 300）在阴影/后处理 pass：下一步研究 `shadowMap.needsUpdate` 节流或后处理合批。

### 2026-12-16 夜 四：屋顶收网格后的近景验收
- shots（q=high、白天、no-hurt）D:\Downloads\naiserve\rroof1\：r1-roofup（檐下仰视：瓦垄/瓦当/滴水板整齐，无破面）、r2-roofup2、r3-street（街面看两间铺子的屋顶轮廓与檐口线正常，共 3 张，STATE ready:true errs:[]）。收网格（行 6~8、每垄 1 点）未见可见回归。
- 本轮无代码改动。calls 345：renderer.info.autoReset=false，统计的是整帧所有 pass 的累加（阴影/后处理），阴影每帧刷新是作者注释里明确保留的（曾试 1/6 帧导致发飘）；要再降需专门做后处理合批，留待下轮。


### 2026-12-16 夜：每帧渲染构成实测（pass 级探针）

`p-draws2.js` 读到的 `calls 345 / tris 1.59M` 只是**半个帧**（`info.autoReset=false`，读的时机落在两段渲染之间）。
用 `D:\Downloads\naiserve\p-passbreak.js` 包住 `renderer.render` 逐次读取 `info.render` 差值，结果（q=high、day、水榭机位、稳态帧）：

| 段 | calls | tris | 说明 |
|---|---|---|---|
| 主渲染 `n.render(r, a)` | 158 | 753,710 | 含阴影 pass |
| 湿路面平面反射 `render.renderWorld(n, s)` | 204 | 1,067,388 | **占总 calls 53%、三角 59%** |
| 后处理（`Mesh`+`OrthographicCamera` ×26 个 quad） | 26 | 26 | bloom/AO/调色… |
| **合计** | **388** | **1,821,124** | 上一处报的 345/1.59M 是读数时机问题 |

反射 pass 在 `src/world/ground/asphalt.js` 的 `v()`（`d.pass`）：相机在水面下 0.3 m 以上触发，把主相机镜像后
`render.renderWorld(n, s)`，渲染目标 = 主分辨率 × `quality.planar`；`config.js` 里 low/test = 0（关）、
medium/high = 0.5、ultra = 1。它每帧和主渲染同几何（不含 layer 1 的枪与阴影），所以 `high` 上约一半的
draw call 与三角形都花在这张 640×360 的模糊倒影图上。下一轮对这里下手（降 planar / 隔帧 / 反射里剔小物件）。

### 2026-12-26 全局一轮优化（渲染性能 / 雨夜光比与外海修复 / 程序化材质 / 残局镜头与体验）

- **渲染与性能（q=high、1280×720、Intel UHD D3D11）**：
  - `asphalt.js` 平面反射剔除雨丝/河雾/弹药箱/角色/特效与头顶 Sprite（消除水洼倒立血条穿帮）并合并两岸 `apron`；`townscape.js` 14 层河雾合批为单次 GPU 着色器漂移；`ammo-crates.js` 发光件合并（7→5）；`postprocessing.js` 高档 bloom 改为 4 级 mip、横向辉光合并单 pass、静止帧跳过 motion pass；`rain.js` 改用直接写入矩阵平移并修复室内防雨（覆盖集市大厅、14 间临街铺面 OBB 与向上碰撞射线）。
  - 实测全视角 `calls` 均压到 **≤300**：`p1-day-pavilion` **348 → 284（−64 / −18.4%）**、tris **1,575,842 → 1,431,970（−143,872 / −9.1%）**；`d1-overview` **359 → 286**；`d2-street` **362 → 292**；平面反射 **137 → 94 calls / 630k → 486k tris**，后处理 **26 → 20 pass**。
- **夜景光比、水天与近景材质**：
  - `renderer.js` / `daycycle.js` / `water.js` 修复启动收集顺序与 `MeshStandardMaterial` uniform 漏同步问题（`wpDay 0.068` vs `wpNight 1.173`，`seaHorDay 0.52` vs `seaHorNight 0.115`），修掉快速按 F9 切时段 `NaN` 崩溃；修复 `water.js` 东侧外海 `dEdge` 为负导致整片外海被泡沫涂白的问题并补齐 z 远端延伸带；重塑江南雨夜冷月暖灯光比与远山含黛雾效（`n2-pavilion` 亮度 `77.4 → 51.9`，`n3-market` `77.7 → 55.7` 且高光 `p99=189`）。
  - `chinese.js` / `catalog.js` 升级近景青瓦叠压与白墙微裂/雨渍纹理，将 `timber` / `timber_red` 从加法 `tint:1` 改为正片叠底 `tint:0` 还原木纹；`townscape.js` 补齐远景村三角山墙封堵与 `doors.add` 误写修复。
- **玩法结算与工程修复**：
  - `flow.js` / `result-screen.js` 将结算冻结黑屏改为灯火水榭/运河缓慢移镜 + 毛玻璃透视背景，更新结算标题为「奶蛙突击 · 月渡雨巷」；`player.js` 增强后坐回正节奏、方向受击微倾与击杀/爆头微脉冲；`allies.js` 修复标题/结算态浮空名牌与二周目友军隐身；`test-materials.mjs` / `test-roof.mjs` 解除硬编码绝对路径。
- **验收**：`r-gem-base` → `r-gem-after2`（15 机位实机截图与 `sheet.jpg`，`consoleErrors: []`，`rainShopIndoors/rainHallIndoors: false`，`allyHiddenInResult/allyVisRound2: true`）；`npm run check` ✓、`npm test` ✓、`eslint .` ✓、`npm run build` 578 ms ✓。
- **补充精修**：`rain.js` + `audio.js` 联动室内外雨声闷音（覆盖全部 14 间铺面，移动 >0.3 m 即刻触发并排除河道水槽误判）；`lanternpool.js` 改零分配 Top-K 筛选消除每帧 GC；`perfhud.js` 修复时段字段（`phase`）并支持 `F8` 实时开关；`daycycle.js` 按 `F9` 切时段增加中文播报与 `daycycle:phase` 事件。
- **单测扩充与发布**：新增 `test-match-rules.mjs`、`test-math.mjs`、`test-daycycle.mjs` 三组单测并接入 `npm test`（共 6 组全绿）；`menus.js` / `README.md` 补全 `F8`/`F9` 快捷键与「月渡雨巷」场景文案；已同步 GitHub `master` / `main`（Pages）并通过官方 VibeHub CLI 更新线上作品 `3d-wWTW`（封面与 6 张截图保持原样）。

### 2026-12-27 终极轮美术重塑与启动/进场丝滑化优化

- **河道与江南水镇美术重塑（零外链位图、纯程序化）**：
  - `water.js` / `ground.js` / `asphalt.js`：复用地面湿反射缓冲（0 额外 draw call），通过真实反射射线求交（`hRef = 0.28..1.45m`）修正 `y=-1.6` 河面投影错位，让水榭朱柱、石拱桥与暖灯清晰倒映；叠加 2 层扩散雨滴涟漪、Schlick 菲涅尔、深碧黛水渐变与拱桥洞暗部，压制镇外远海斜向条纹摩尔纹；将两岸 `apron` 与 `quaySkirt` 精确裁齐至南北码头 `z=±48`。
  - `town.js` / `catalog.js`：驳岸石墙沿运河贯通至 `z=±47.6` 无缝衔接南北码头，补齐半岛东/南/北外围青石护岸消除俯瞰悬浮地坪穿帮；在 `catalog.js` 世界空间着色器中新增全场景滨水潮汐湿石与青苔带（`y < -0.25`，0 额外调用），并将 `stone_kerb` 由加法 `tint:1` 改乘算 `tint:0` 还原雨后古青石质感，柔化白墙直射高光。
  - `townscape.js` / `sky.js` / `daycycle.js` / `postprocessing.js`：修复河雾片浮于甲板且线性 HDR 值过高导致运河泛白的问题（压回水面贴水薄雾 `y=-1.38..-0.88` + 线性色值）；新增 18 盏沿河漂流莲花河灯与贴水金色水波光晕（双 `InstancedMesh`，随 `daycycle` 自动明暗）；为 3 艘乌篷船增设船头渔火灯笼（合批 0 额外调用）；天际新增三层水墨远山（0 draw call）；增强「暮色渔火」霞光层次与夜景润色。
  - `ammo-crates.js`：将街巷弹药箱生硬的黄色锥体光柱升级为顶端与边缘菲涅尔渐隐的柔雾金辉着色器气柱（0 额外调用），保留补给辨识度同时彻底净化古镇街景。
- **启动与进场动画丝滑化**：
  - `renderer.js` / `boot-screen.js` / `ui.css` / `runtime.js`：移除启动阶段冗余的 6 面 `CubeCamera` 烘培与二次 `PMREM` 覆盖（直接走 `RoomEnvironment`）；将启动屏透视网格动画由 CPU 重绘 `background-position` 改为 GPU 合成 `transform: translate3d`，淡出后暂停所有隐藏 CSS 动画，并在 92% 提前停掉第二 WebGL 奶蛙头像上下文；热缓存实机启动时间由 **68.1s–134.2s → 26.0s（提速 62%–81%）**，编译着色器程序数 **166 → 124**。
  - `weapon.js` / `allies.js` / `enemies.js` / `flow.js` / `menus.js`：在 `onLevelReady` 异步预编译隐藏武器（layer 1）、预生成友军与巡逻敌怪骨骼着色器并静默预热首帧；首 4 帧钳制 `dt <= 0.025s`，开场 3 只巡逻怪按 `0.12s / 0.26s / 0.40s` 分帧唤醒；升级 2.5s 开场为平滑推进移镜（FOV `62°→74°`），并统一地区标题卡为「月渡雨巷 · 灯火长街」。
- **终极实机验收（`r-gem-art2`，q=high、1280×720、Intel UHD D3D11）**：
  - 全 14 渲染机位 `calls` 稳定 **246–294**（初始基线 **348–362**），`tris` **1.37M**（基线 **1.58M**），平面反射 **90 calls / 481k tris**（基线 **137 / 630k**），`consoleErrors: []`，`introFrames: 10, maxGapMs: 260.7`（零数秒冻结）；四闸门 `npm run check` / `npm test`（6 组）/ `eslint .` / `npm run build`（668 ms）全绿。

### 2026-12-27 特殊装备重塑与人物/任务点全图防穿模专项

- **特殊装备与副武器全面重塑（零外链位图、全合批保性能）**：
  - `special-weapons.js` / `projectiles.js` / `loadout-gear.js` / `frog-gear.js`：
    - **MGL-6 旋转榴弹炮**：重构为真沿 Z 轴旋转的 6 发黄铜 40mm 弹巢（可见黄铜弹壳与红铜引信，每枪脆响旋转 60°）、皮卡汀尼导轨、发光琥珀全息反射瞄具与散热护套，静态部件经 `batchStaticMeshes` 合批（49 → 12 mesh）；发射流线型 40mm 铜头弹丸并修复过河空中误爆。
    - **「天穹」穿透脉冲激光炮**：重构为镂空晶核舱 + 双反向旋转陀螺约束环 + 双平行电磁加速轨道与等离子导槽（静态部件合批 36 → 10 mesh）；实现真正的多目标瞬发贯穿判定（主目标 95 伤 + 沿线余敌 88 伤），升级为从真实枪口出膛的双层菲涅尔等离子光束、落点扩展冲击环与动态电弧闪光。
    - **「灵盾」抗伤能量护甲**：修复 `p.view !== 1` 反向可见性 bug（改为仅第三人称 `p.view === 1` 环绕角色显示，彻底解决第一人称糊屏、第三人称不可见的问题），升级为六边形蜂巢菲涅尔能量盾着色器并在 `absorb()` 受击时亮起金青色波纹脉冲。
    - **战术短刃（近战槽）**：重塑为带血槽、刀背/刃口材质对比、黄铜护手与配重尾锤的战术短刃，并调整第一人称构图高度使其清晰可见且不遮挡准心。
  - `weapon.js` / `synthesis.js` / `library.js` / `audio.js`：为近战/投掷/特殊装备全部 3 个副槽补齐步态晃动、鼠标滞后、起跳落地惯性、冲刺倾斜与平滑切枪动画；为特殊武器槽开放右键精确瞄准（ADS）、重型弹簧后坐、`specialMuzzleWorld()` 真实枪口投影及射速冷却；新增 `grenade_launch` / `laser_fire` / `shield_hit` 3 套专属 WebAudio 合成音效并接入 `special:fire` / `special:armorHit`（彻底告别特殊武器无声开火）。
- **人物与任务点全图碰撞防穿模修复**：
  - `physics.js` / `player.js` / `allies.js` / `drone.js`：抬腿高度 `u1` 由 `0.72 → 0.38`（仍平稳上下 0.14–0.18m 街沿/踏步/拱桥，彻底拦截 0.56–0.78m 运河护栏与掩体翻越）；新增零 GC `resolveCircle` 供友军与敌怪每帧（含逃生/推挤/突进）及出生点强制防穿墙与拒水回退；补全玩家与友军/地面敌怪的实体胶囊防穿体分离；将不可达的落水救援线由 `seaY - 2.2 (-3.8)` 修正为 `seaY + 0.35 (-1.25)` 并支持东西两岸安全点记录；第三人称防穿墙机位升级为 5 点视锥触须射线；导航网格 `EA` 扩展至东岸 `x=40`（同时封锁运河水域）。
  - `town.js` / `level.js` / `ammo-crates.js`：删除 `shopHouse` 未旋转的重复外墙碰撞（恢复东岸 6 间商铺门洞自由进出）、删除 `buildCorridor` 90° 误算生成的 17.2m 横河空气墙并补齐廊柱碰撞、修复 `buildTower` 90° 宽高互换错位；补齐石台三面石栏、集市大厅 0.14m 台基/15 根红柱/两端实墙、西牌坊石柱、14 根街灯与河岸灯柱的实体碰撞；将 **B 灯塔** 从集市柱位/摊位重迭陷地处移至开阔中庭 `(5.7, 0.14, -18.6)`，将 **C 灯塔** 抬升至东岸石台顶面 `y = 0.34`；弹药箱落点强制校验 `resolveCircle`、`isWalkable`、距灯塔 `≥ 2.1m` 与真实 `groundHeight` 贴地。
- **实机与自动化验收（`r-gem-spec`，q=high、1280×720、Intel UHD D3D11）**：
  - 全部 6 视角真机截图验收通过：榴弹炮 1P **258 calls**、激光炮贯穿光束 1P **263 calls**、第三人称六边形护盾 **265 calls**（`vis1p: false, vis3p: true`）、战术短刃 1P **291 calls**、集市 B 灯塔 **219 calls**、石台 C 灯塔 **242 calls**；10 项实机碰撞/救援/落点/音效探针全部命中（`quayEast/terraceRail/hallNorthWall/gatePillar` 均稳拦截，`corridorEntry/eastDoor` 畅通无空气墙，`rescuedTo: [4,0,12.6]`，三座灯塔与 `groundHeight` 0 / 0.14 / 0.34 零误差，14 个弹药箱 `badCrates: []`，`audioOk: true`，`consoleErrors: []`）。
  - 五闸门全绿：`npm run check` ✓、`npm test`（新增 `test-physics-special.mjs`，7 组全过）✓、`npm run check:colliders`（`SOLID 合计 0 处`）✓、`eslint .` ✓、`npm run build` ✓。

## 约定

- 材质一律走 `src/render/materials/catalog.js`，不散落 `new MeshStandardMaterial`
- 物理向量参数必须是 `THREE.Vector3`
- 改完跑三闸门：`npm run check`、`npm test`、`npm run build`
- 发版走 VibeHub 官方 CLI，不手写上传 API
