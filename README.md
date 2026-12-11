# 奶蛙突击 · 月渡雨巷

雨巷江南水乡的第一人称 / 第三人称射击小游戏：点亮三座失落灯阵，打开月渡码头的闸门，撤上逃生船。
Three.js + Vite，单机模式纯前端离线可玩；联机模式附带零依赖的 Node 房间服务器。

- **在线试玩（GitHub Pages）**：https://zps7700.github.io/naiwa3d/
- **在线试玩（VibeHub）**：https://naiwa-frog-49458.app.workbuddy.host/?sharecode=5FO5ERKEBP

## 着色器一览

整座城没有一张位图贴图，材质全部由 GLSL 程序化生成：

| 着色器 | 作用 |
| --- | --- |
| `src/render/materials/surface-shaders.js` | 全屏 MRT 烘焙：一次输出 albedo / 法线 / 粗糙度三张图；内置哈希噪声 `h3/pcg3`、五次插值 value noise `gn`、分形 `fbm`、Voronoi `vor`、划痕 `scr` |
| `src/render/materials/catalog.js` | 65 种材质只是参数（颜色、粗糙度、纹理尺度、湿感 `wet`、大尺度斑驳 `macro`），法线由高度场差分求得 |
| `src/world/ground/water.js` | 水面运行时注入：三层法线按不同尺度与转速叠加，泡沫 / 水垢按离岸距离衰减，掠射角叠解析谐波 |
| `src/render/postprocessing.js` | 后处理合成：泛光、色差、暗角、S 曲线调色、空气透视、受伤去饱和、雨幕湿感 |

## 运行

```bash
npm install
npm run dev        # 开发
npm run build      # 产物在 dist/
npm run preview    # 预览产物
npm test           # 屋顶几何 / 材质解析 / 碰撞体检 / 存储层
npx eslint .       # 代码规范
npm run mp         # 联机房间服务器（WebSocket + 数据接口，端口 8765）
```

## 联机与数据

`npm run mp` 启动房间服务器，默认 `PORT=8765`：

- **联机对战**：WebSocket 协议，客户端发 `{t:"host"}` 建房拿到房间码，其他玩家发 `{t:"join",code}` 加入；服务器广播房间状态、命中、灯塔占领与结算，逻辑在 `server/rooms.mjs`。
- **数据存储**：每局结束由 `server/store.mjs` 落到 `data/matches.json`（最多保留 500 场）与 `data/players.json`（累计分、击杀、死亡、场次、胜场），写入用临时文件重命名保证原子性。`data/` 不进版本库。
- **HTTP 接口**：`GET /api/health`、`/api/stats`、`/api/leaderboard?limit=10`、`/api/matches?limit=10`，均为 CORS 开放的只读 JSON。

## 目录

```
src/
  render/       渲染器、材质目录与表面着色器、后处理、天空与昼夜
  world/        关卡生成（街道、河道、桥梁、码头、远景）、地面与水面
  enemies/      敌人 AI 与模型
  combat/       武器与命中判定
  audio/        程序化音效
  ui/           菜单与 HUD
tools/          推送与发布脚本、离线启动器
docs/           巡检分区台账与设计说明
```

## 操作

`WASD` 移动，鼠标视角，`LMB` 射击，`RMB` 瞄准，`R` 换弹，`Space` 跳跃，`Shift` 冲刺，`C` 蹲，
`E` 交互，`T` 切换第一 / 第三人称，`Esc` 暂停。

## 约定

- 材质一律走 `catalog.js`，不散落 `new MeshStandardMaterial`
- 物理接口的向量参数必须是 `THREE.Vector3`（传数组会被静默忽略）
- 新增可碰撞构件由 `localFrame.box()` 按白名单 `COL_MATS` 自动登记 AABB
- 改完跑三闸门：`eslint` 0 error、`npm test` 全绿、`npm run build` 通过

## 许可

代码仅供课程作业与学习使用；第三方库许可见 `licenses/`。
