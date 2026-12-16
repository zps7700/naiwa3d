// 启动画面左侧的「游戏内奶蛙上半身」实时 3D 半身像。
//
// 关键点：这里不是把某个视角截一张图贴上去，而是直接调用游戏本体的
// buildMilkFrog() —— 同一只模型、同一套程序化四肢、同一套材质与打光逻辑，
// 只隐藏腿部和手持道具，取「头 + 胸腹 + 双臂」的标准正面半身构图。
// 独立小 WebGL 上下文，boot 层淡出后立即停帧并释放。
import {
  ACESFilmicToneMapping,
  AmbientLight,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  PerspectiveCamera,
  PointLight,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from "../vendor/three-r180.js";
import { buildMilkFrog } from "../characters/milk-frog.js";

export function mountBootFrog(canvas, host) {
  if (!canvas) return null;
  let renderer;
  try {
    renderer = new WebGLRenderer({
      canvas,
      alpha: !0,
      antialias: !0,
      powerPreference: "low-power",
    });
  } catch (e) {
    console.warn("[boot] frog bust unavailable: " + e);
    return null;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new Scene();
  // 构图上取「头 + 胸腹 + 双臂 + 大腿上段」，底部再渐隐，
  // 避免在半身最宽处一刀切出「半个蛋」的观感。
  const camera = new PerspectiveCamera(30, 1, 0.01, 20);
  camera.position.set(0, 1.08, 2.92);
  camera.lookAt(0, 0.99, 0);

  // 三点打光 + 半球补光：暖主光勾脸、青色轮廓光分离背景、
  // 头顶冷 / 地面暖的半球光让圆滚滚的身体有体积。
  const key = new DirectionalLight(new Color(0xfff1d6), 3.2);
  key.position.set(1.5, 2.6, 2.1);
  const rim = new DirectionalLight(new Color(0x67e8ff), 3.1);
  rim.position.set(-1.9, 1.7, -1.3);
  const hemi = new HemisphereLight(new Color(0x7fd8ff), new Color(0x3a2208), 1.5);
  const fill = new AmbientLight(new Color(0x2b3742), 1.0);
  const warm = new PointLight(new Color(0xffab52), 2.4, 3.2, 2);
  warm.position.set(0, 0.7, 1.1);
  scene.add(key, rim, hemi, fill, warm);

  const pivot = new Group();
  // buildMilkFrog 的 GLB 原始朝向是 +Z，body 内又转了 180°；这里再转回正面，
  // 并给一个很小的 3/4 侧角，读起来像角色定妆照而不是正对镜头的证件照。
  pivot.rotation.y = Math.PI + 0.08;
  scene.add(pivot);

  const frog = buildMilkFrog();
  pivot.add(frog.group);
  // 标准站姿：双臂微微外展（不然会完全埋进圆身体里看不见），
  // 双腿保留、由底部渐隐收掉；半身像不拿武器。
  frog.armL.rotation.set(-0.08, 0, 0.42);
  frog.armR.rotation.set(-0.04, 0, -0.42);

  let raf = 0,
    stopped = !1,
    ready = !1,
    t = 0,
    last = performance.now(),
    lastDraw = -1e9;

  function waitRig() {
    if (stopped) return;
    if (frog.gun) {
      // gun 是四槽道具的挂点：模板与四肢装配完成，隐藏全部手持道具。
      frog.gun.visible = !1;
      ready = !0;
      return;
    }
    requestAnimationFrame(waitRig);
  }
  waitRig();

  function resize() {
    const w = Math.max(1, canvas.clientWidth || 300),
      h = Math.max(1, canvas.clientHeight || 340),
      dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    (renderer.setPixelRatio(dpr), renderer.setSize(w, h, !1));
    (camera.aspect = w / h), camera.updateProjectionMatrix();
  }
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
  ro && ro.observe(canvas);
  resize();

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (stopped) return;
    if (!host || host.hidden || host.classList.contains("done")) {
      stop();
      return;
    }
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (!ready) return;
    // 半身像只是启动屏的装饰：呼吸/转头都是极慢的待机动作，30fps 封顶足够。
    // 启动阶段主线程正在烘材质、编译着色器，这里每帧再多画一个带 5 灯 + MSAA
    // 的独立 WebGL 场景，会和主渲染抢 GPU/CPU —— 限到 ~15fps 并把 DPR 压到 1.25。
    if (now - lastDraw < 66) return;
    lastDraw = now;
    t += dt;
    // 极小幅度的呼吸与转头：标准待机，不是乱晃。
    pivot.rotation.y = Math.PI + 0.08 + Math.sin(t * 0.34) * 0.045;
    pivot.position.y = Math.sin(t * 1.05) * 0.006;
    renderer.render(scene, camera);
  }

  function stop() {
    if (stopped) return;
    stopped = !0;
    cancelAnimationFrame(raf);
    ro && ro.disconnect();
    // 延后释放：启动层淡出的同一帧玩家已经开始看游戏，这时 forceContextLoss
    // 会让 GPU 进程回收第二个上下文、把刚进游戏的第一帧卡住。
    // 停帧之后上下文已不再绘制，等 1.5 秒再回收，避开头几帧。
    setTimeout(() => {
      try {
        renderer.dispose();
        renderer.forceContextLoss && renderer.forceContextLoss();
      } catch {}
    }, 1500);
  }

  raf = requestAnimationFrame(frame);
  return { stop, get ready() { return ready; } };
}
