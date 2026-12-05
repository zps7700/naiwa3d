# 奶蛙突击 · 月渡雨巷

雨夜江南水乡的第一人称射击小品：奶蛙突击队沿运河推进，点亮三座失落灯阵、打开码头闸门，撤上逃生船。
Three.js + Vite，纯前端，无后端依赖。

线上：<https://gamesvibe.app/play/KhJ0zlJhoWdsSl-giVNFc>
静态站：<https://zps7700.github.io/naiwa3d/>

## 运行

```bash
npm install
npm run dev        # 开发（默认 http://localhost:4300）
npm run build      # 产出 dist/
npm run preview    # 预览构建产物
```

离线单文件启动器：`tools/launcher.cs`（`csc.exe` 编译成 `奶蛙突击.exe`，本地起 127.0.0.1:4173 静态服务）。

## 目录

```
src/
  app/        启动、路由参数、诊断
  core/       配置与画质档、几何工具、随机
  world/      关卡（level/）、地面与水面（ground/）、远景（backdrop/）、道具（props/）
  render/     渲染器、后处理、材质目录（materials/catalog.js）、表面着色器
  characters/ 奶蛙模型与控制      enemies/  噜噜（敌方）AI 与 rig 池
  weapons/    武器与视角模型      audio/    程序化音频合成
  effects/    雨、粒子、水花      ui/       HUD 与菜单
tools/        构建与自检脚本（含 tests/）
```

## 关键约定

- **材质统一走 `src/render/materials/catalog.js`** 的 `Nt(set, opts)`；不要就地 `new MeshStandardMaterial()`，否则合批与命名都会失效（`tools/tests/test-materials.mjs` 会报错）。
- **表面着色器**在 `src/render/materials/surface-shaders.js` 的 `Tn`，提供 `L()/fbm()/emit()`。新增材质需要在这里有对应的 set。
- **物理向量必须是 `THREE.Vector3`**：`physics.raycast / addBox / moveCapsule` 传数组会静默失效。
- **碰撞**：`town.js` 的 `localFrame.box()` 会按 `COL_MATS` 白名单自动登记 AABB；手工碰撞用 `colBox()`。
- **合批**：关卡收尾会跑 `bakeDynamicGroups()` 与 `batchStaticMeshes()`；需要参与合批的静态物件请挂 `t.staticRoot`，且同类物件共用同一份材质实例。
- **画质档**在 `src/core/config.js`：`test / low / medium / high`，`?q=` 选择，连续掉帧会自动降档。

## 自检

```bash
npm test               # 材质名/着色名解析 + 屋顶几何单测（--bug 可自证）
npm run check:colliders
```

## 性能基线（1080p、q=low、夜、固定机位）

| 指标 | 值 |
|---|---|
| draw call / 帧 | 242 |
| 三角形 / 帧 | 736k |
| renderer.render | ~6.3 ms |

## 许可

美术与代码为项目自用；第三方库见 `src/vendor/`（three.js r180、GLTFLoader、RoomEnvironment、meshopt 解码器）。