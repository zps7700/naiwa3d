// Game context, original system startup order and frame loop.
import { PlaneGeometry, THREE, Vector3 } from "../vendor/three-r180.js";
import { chooseQuality } from "../core/quality.js";
import { createEventBus } from "../core/events.js";
import { createRandom } from "../core/random.js";
import { FALLBACKS } from "../core/fallbacks.js";
import { createMesh } from "../core/geometry.js";
import { createRenderer } from "../render/renderer.js";
import { createDayCycle } from "../render/daycycle.js";
import { createDoorControls } from "../render/doors.js";
import { createRain } from "../effects/rain.js";
import { createLanternPool } from "../render/lanternpool.js";
import { createPerfHud } from "../ui/perfhud.js";
import { createMaterials } from "../render/materials/materials.js";
import { createPhysics } from "../world/physics.js";
import { createProps } from "../world/props/props.js";
import { createLevel } from "../world/level/level.js";
import { createBackdrop } from "../world/backdrop/backdrop.js";
import { createGround } from "../world/ground/ground.js";
import { createEffects } from "../effects/effects.js";
import { createAudio } from "../audio/audio.js";
import { createInput } from "../input/input.js";
import { createPlayer } from "../player/player.js";
import { createCombat } from "../combat/combat.js";
import { createWeapon } from "../weapons/weapon.js";
import { createEnemies } from "../enemies/enemies.js";
import { createAllies } from "../characters/allies.js";
import { preloadMilkFrog } from "../characters/milk-frog.js";
import { preloadLulu } from "../enemies/models.js";
import { createScore } from "../game/score.js";
import { createHUD } from "../ui/hud.js";
import { createCFHud } from "../ui/cf-hud.js";
import { createResultScreen } from "../ui/result-screen.js";
import { createGameFlow } from "../game/flow.js";
import { createMultiplayer } from "../net/mp.js";
import { createAmmoCrates } from "../world/ammo-crates.js";
import { createMatchState } from "../game/match-state.js";
import { SHOWCASE_MODULES } from "./showcases.js";
import { showFatalError } from "./diagnostics.js";
import { bootElement, setBootProgress } from "./boot-screen.js";
import { enableBenchmark } from "./benchmark.js";
import { createShowcaseInput, createShowcasePlayer } from "./showcase-stubs.js";

async function startGame() {
  const params = Object.fromEntries(new URLSearchParams(location.search)),
    benchmark = !!params.bench || location.hash === "#bench";
  benchmark && ((params.noaudio = "1"), (params.autostart = "1"));
  const context = {
    THREE: THREE,
    params: params,
    seed: +(params.seed || 4207),
    events: createEventBus(),
    rng: createRandom(+(params.seed || 4207)),
    time: {
      t: 0,
      dt: 0,
      frame: 0,
      real: 0,
    },
    quality: chooseQuality(params.q || (params.shot ? "test" : "")),
    bootProgress: setBootProgress,
  };
  window.__G = context;
  const showcaseName =
    params.show && SHOWCASE_MODULES[params.show] ? params.show : null;
  context.showcase = showcaseName;
  let cameraOverride = null;
  function setShot(h) {
    if (h.cam) {
      const f = String(h.cam).split(",").map(Number);
      cameraOverride = {
        pos: new Vector3(f[0], f[1], f[2]),
        look: new Vector3(f[3] ?? 0, f[4] ?? 1, f[5] ?? 0),
      };
    }
    (h.cam === "" && (cameraOverride = null),
      h.fov &&
        ((context.camera.fov = +h.fov),
        context.camera.updateProjectionMatrix()),
      h.exposure && (context.render.exposure = +h.exposure));
  }
  window.__setShot = setShot;
  async function initializeSystem(h, f, p, d = !1) {
    const v = performance.now();
    try {
      context[h] = await p();
    } catch (x) {
      if (
        (console.error(`[boot] module "${h}" failed: ${(x && x.stack) || x}`),
        d || !FALLBACKS[h])
      )
        throw x;
      context[h] = FALLBACKS[h]();
    }
    const g = performance.now() - v;
    g > 150 && console.log(`[boot] ${h} ${g.toFixed(0)}ms`);
  }
  if (
    (await setBootProgress("唤醒渲染器", 0.04),
    await initializeSystem(
      "render",
      "render",
      () => createRenderer(context),
      !0,
    ),
    (context.renderer = context.render.renderer),
    (context.scene = context.render.scene),
    (context.camera = context.render.camera),
    (context.viewCamera = context.render.viewCamera),
    (context.daycycle = createDayCycle(context)),
    (context.doorControls = createDoorControls(context)),
  (context.rain = createRain(context)),
    (context.lanternPool = createLanternPool(context)),
    (context.perfHud = createPerfHud(context)),
    await setBootProgress("调配涂料、锈迹与雨水", 0.12),
    await initializeSystem("mats", "materials", () => createMaterials(context)),
    (context.physics = createPhysics(context)),
    (context.props = createProps(context)),
    (context.input = showcaseName
      ? createShowcaseInput()
      : createInput(context)),
    showcaseName)
  ) {
    const h = createMesh(
      new PlaneGeometry(80, 80).rotateX(-Math.PI / 2),
      context.mats.get("concrete"),
      {
        cast: !1,
      },
    );
    if (
      (context.scene.add(h),
      (context.level = {
        stub: !0,
        playerStart: {
          pos: new Vector3(0, 0, 4),
          yaw: 0,
        },
        objectives: [],
        enemySpawns: [],
        zones: [],
        interiorBoxes: [],
        cinematicPath: [],
        extraction: {
          pos: new Vector3(),
          radius: 2,
        },
        groundSurfaceAt: () => "concrete",
        update() {},
      }),
      (context.backdrop = FALLBACKS.backdrop()),
      (context.ground = FALLBACKS.ground()),
      context.physics.build(),
      showcaseName === "fx")
    )
      await initializeSystem("fx", "fx", () => createEffects(context));
    else
      try {
        context.fx = await createEffects(context);
      } catch {
        context.fx = FALLBACKS.fx();
      }
    ((context.audio = FALLBACKS.audio()),
      (context.hud = FALLBACKS.hud()),
      (context.player = createShowcasePlayer(context)),
      (context.combat = createCombat(context)),
      (context.weapon = FALLBACKS.weapon()),
      (context.enemies = FALLBACKS.enemies()),
      (context.game = {
        state: "showcase",
        update: () => !1,
        start() {},
      }));
    let f = null;
    try {
      f = await SHOWCASE_MODULES[showcaseName].showcase(context);
    } catch (p) {
      showFatalError(
        `showcase "${showcaseName}" threw: ${(p && p.stack) || p}`,
      );
    }
    ((context.showcaseInfo = f || {}),
      f &&
        f.cam &&
        setShot({
          cam: [...f.cam, ...(f.target || [0, 1, 0])].join(","),
        }));
  } else {
    if (
      (context.mats &&
        context.mats.precompile &&
        (await context.mats.precompile()),
      await setBootProgress("生成港区", 0.14),
      await initializeSystem("level", "level", () => createLevel(context), !0),
      await setBootProgress("吊起起重机", 0.5),
      await initializeSystem("backdrop", "backdrop", () =>
        createBackdrop(context),
      ),
      await setBootProgress("淹没停机坪", 0.58),
      await initializeSystem("ground", "ground", () => createGround(context)),
      context.ground.stub)
    ) {
      const h = createMesh(
        new PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
        context.mats.get("asphalt"),
        {
          cast: !1,
        },
      );
      context.scene.add(h);
    }
    (context.physics.build(),
      await setBootProgress("装填曳光弹与烟雾", 0.66),
      await initializeSystem("fx", "fx", () => createEffects(context)),
      await initializeSystem("audio", "audio", () =>
        params.noaudio ? FALLBACKS.audio() : createAudio(context),
      ),
      (context.player = createPlayer(context)),
      (context.combat = createCombat(context)),
      await setBootProgress("检查步枪", 0.74),
      await initializeSystem("weapon", "weapon", () => createWeapon(context)),
      // 比赛状态、弹药箱依赖 weapon/special 已就绪。
      (context.match = createMatchState(context)),
      (context.ammoCrates = createAmmoCrates(context)),
      await setBootProgress("唤醒港务长", 0.82),
      await initializeSystem("enemies", "enemies", () =>
        createEnemies(context),
      ),
      await initializeSystem("hud", "hud", () => createHUD(context)),
      (context.game = createGameFlow(context)));
    // CF 风格战术覆盖层：右上角装备栏 / 倒计时 / 规则速查 / 弹药箱提示。
    try {
      context.cfHud = createCFHud(context);
      // 弹药箱与流程通过 context.hud.setSupply / setTimer 调用，做一层桥接。
      context.hud.setSupply = context.cfHud.setSupply.bind(context.cfHud);
      context.hud.setSupplyProgress =
        context.cfHud.setSupplyProgress.bind(context.cfHud);
      context.hud.setTimer = context.cfHud.setTimer.bind(context.cfHud);
    } catch (h) {
      console.error("[boot] cfHud failed: " + ((h && h.stack) || h));
      context.hud.setSupply = context.hud.setSupply || (() => {});
      context.hud.setSupplyProgress =
        context.hud.setSupplyProgress || (() => {});
      context.hud.setTimer = context.hud.setTimer || (() => {});
    }
    // 统一 CF 风格结算画面（单机 / 联机共用）。
    context.result = createResultScreen(context);
    context.mp = createMultiplayer(context);
    try {
      context.allies = createAllies(context);
    } catch (h) {
      console.error("[boot] allies failed: " + ((h && h.stack) || h));
    }
    try {
      context.score = createScore(context);
    } catch (h) {
      console.error("[boot] score failed: " + ((h && h.stack) || h));
    }
    // 角色模型在主包下载时就已经并行请求（见 index.html 的 preload 与 milk-frog/models 的模块初始化），
    // 这里最多只等 1.5s：模型没到齐也照常进游戏，等它下完会自动出现在场上，绝不让玩家干等。
    await Promise.race([
      Promise.allSettled([preloadMilkFrog(), preloadLulu()]),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  }
  await setBootProgress("等待第一缕光线", 0.92);
  try {
    await context.render.onLevelReady();
  } catch (h) {
    console.error(
      "[boot] render.onLevelReady failed: " + ((h && h.stack) || h),
    );
  }
  await setBootProgress("预热着色器", 0.95);
  // 一次性把场景里所有材质编译掉。
  // 之前没做这一步：敌人/远景区块是在玩家走过去时才第一次出现的，那一帧要现场编译
  // 着色器，在集显上就是一次 2~3 秒的停顿 —— 实测 maxGap 2889 ms，也就是"跑得好好的
  // 突然卡死一下"。放到加载条里做，进游戏后就不会再编译。
  try {
    const R = context.renderer;
    if (R && R.compile) {
      R.compile(context.scene, context.camera);
      const eg = context.enemies && (context.enemies.group || context.enemies.root);
      if (eg) R.compile(eg, context.camera);
    }
  } catch (h) {
    // 预编译失败不影响游玩，静默跳过
  }
  // 关掉小物件的投影：半径 < 0.6 m 的装饰件（钉、瓦当、椽头、栏杆小节）在 2048 的阴影图里
  // 投出来的影子只有一两像素，却要在每帧的阴影通道里被完整光栅化一遍。
  // 只改 castShadow 标记，几何与画面主体不受影响。
  try {
    let off = 0;
    context.scene.traverse((o) => {
      if (!o.isMesh || !o.castShadow || !o.geometry) return;
      const g = o.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const r = g.boundingSphere ? g.boundingSphere.radius : 0;
      const s = Math.max(o.scale.x, o.scale.y, o.scale.z) || 1;
      // 阈值 1.0 m：瓦当、椽头、门钉、栏杆小节、灯笼五金都在这个尺度以下，
      // 它们的影子在 2048 的阴影图里只有 1~2 像素，画面上看不出来。
      if (r > 0 && r * s < 1.0) {
        o.castShadow = false;
        off++;
      }
    });
    console.log("[perf] 关闭小物件投影：" + off + " 个网格");
  } catch (h) {
    // 失败就保持原样
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  let averageFrameSeconds = 0;
  if (
    ((window.__stats = () => ({
      ...(context.render.stats ? context.render.stats() : {}),
      fps: averageFrameSeconds ? +(1 / averageFrameSeconds).toFixed(1) : 0,
      state: context.game && context.game.state,
    })),
    params.cam && setShot(params),
    params.fov &&
      setShot({
        fov: params.fov,
      }),
    !showcaseName && (params.shot || params.autostart))
  )
    try {
      context.game.start({
        skipIntro: !0,
      });
    } catch (h) {
      console.error("[boot] game.start failed", h);
    }
  (params.noweapon &&
    context.weapon.setVisible &&
    context.weapon.setVisible(!1),
    benchmark && enableBenchmark(context),
    await setBootProgress("就绪", 1),
    bootElement.classList.add("done"),
    setTimeout(() => {
      bootElement.hidden = !0;
    }, 700));
  let previousFrameTime = performance.now(),
    weaponWetness = 1,
    updateSystem = (h, f) => {
      const p = context[h];
      if (p && p.update)
        try {
          p.update(f);
        } catch (d) {
          updateSystem.err[h] ||
            ((updateSystem.err[h] = 1),
            console.error(`[loop] ${h}.update threw: ${(d && d.stack) || d}`));
        }
    };
  ((updateSystem.err = {}),
    context.renderer.setAnimationLoop(() => {
      const h = performance.now(),
        f = (h - previousFrameTime) / 1e3;
      ((previousFrameTime = h),
        (averageFrameSeconds = averageFrameSeconds
          ? averageFrameSeconds * 0.95 + f * 0.05
          : f));
      let p = Math.min(f, 0.05);
      (params.dt && (p = +params.dt),
        (context.time.dt = p),
        (context.time.t += p),
        (context.time.real = h / 1e3),
        context.time.frame++,
        updateSystem("input", p));
      let d = !1;
      try {
        d =
          context.game.update(p) !== !1 &&
          context.game.state !== "title" &&
          context.game.state !== "paused";
      } catch (v) {
        updateSystem.err.game ||
          ((updateSystem.err.game = 1),
          console.error("[loop] game.update threw: " + ((v && v.stack) || v)));
      }
      if (showcaseName) {
        if (context.showcaseInfo.update)
          try {
            context.showcaseInfo.update(p);
          } catch (v) {
            updateSystem.err.sc ||
              ((updateSystem.err.sc = 1),
              console.error(
                "[loop] showcase update threw: " + ((v && v.stack) || v),
              ));
          }
      } else
        d &&
          (updateSystem("player", p),
          updateSystem("weapon", p),
          // 二分开关：?noai=1 时停掉敌人与友军（AI/寻路/骨骼动画）的更新，
          // 其它一切照常。用于判断"站到某处就卡死"是否由 AI 触发。
          (params.noai ? 0 : updateSystem("enemies", p)),
          (params.noai ? 0 : updateSystem("allies", p)),
          updateSystem("score", p),
          // 装备 / 比赛系统：与游戏状态解耦，联机托管时同样每帧推进。
          // 注意：match.update 由 flow（单机）/ mpUpdate（联机）各自驱动一次，
          // 这里不再调用，避免 10 分钟倒计时双倍递减。
          updateSystem("projectiles", p),
          updateSystem("special", p),
          updateSystem("ammoCrates", p));
      if (
        context.weapon &&
        context.weapon.setWetness &&
        context.level &&
        context.level.interiorBoxes &&
        context.level.interiorBoxes[0]
      ) {
        const v = context.level.interiorBoxes[0],
          g = context.camera.position,
          x =
            g.x > v.min.x &&
            g.x < v.max.x &&
            g.z > v.min.z &&
            g.z < v.max.z &&
            g.y < v.max.y;
        weaponWetness +=
          ((x ? 0.3 : 1) - weaponWetness) * Math.min(1, p * (x ? 0.25 : 0.6));
        try {
          context.weapon.setWetness(weaponWetness);
        } catch {}
      }
      (context.game.state !== "paused" &&
        (updateSystem("fx", p),
        updateSystem("ground", p),
        updateSystem("level", p),
        updateSystem("backdrop", p),
        updateSystem("mats", p),
        updateSystem("daycycle", p)),
        (params.nodoor ? 0 : context.doorControls && context.doorControls.update(p)),
  context.rain && context.rain.update(p),
        context.lanternPool && context.lanternPool.update(context.camera.position),
        context.perfHud && context.perfHud.update(p),
        updateSystem("audio", p),
        updateSystem("hud", p),
        cameraOverride &&
          (context.camera.position.copy(cameraOverride.pos),
          context.camera.lookAt(cameraOverride.look)),
        context.bench && context.bench.frame(f));
      try {
        context.render.frame(p);
      } catch (v) {
        updateSystem.err.render ||
          ((updateSystem.err.render = 1),
          console.error("[loop] render.frame threw: " + ((v && v.stack) || v)));
      }
      // 战术覆盖层每帧读取比赛 / 装备状态（自身内部做差分，开销极小）。
      context.cfHud && context.cfHud.update(p);
      (context.input.endFrame && context.input.endFrame(),
        window.__frames++,
        window.__frames === 2 && (window.__ready = !0));
    }));
}

export { startGame };
