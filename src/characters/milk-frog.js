// 奶蛙（Milk Frog）玩家第三人称模型：手绘 GLB（src/characters/assets/milkfrog.glb）。
// GLB 原始朝向 +Z、脚底在 y=0，这里统一转成玩家约定：朝 -Z、身高约 1.72。
//
// 原始模型自带完整的头、躯干、手臂、腿和蹼足（单块网格、无骨骼）。
// 之前为了“补四肢”额外生成的程序化圆柱会和模型自带的肢体叠在一起，
// 看起来像在胳膊腿外面套了四根石膏管 —— 现在只保留模型本体，
// 靠整体起伏 / 前倾 / 侧摆 / 肩胯扭转来表达走跑步态。
import { Box3, Group, Object3D, Vector3 } from "../vendor/three-r180.js";
import { GLTFLoader } from "../vendor/GLTFLoader.js";
import { MeshoptDecoder } from "../vendor/meshopt_decoder.module.js";
import { clamp, damp, lerp } from "../core/math.js";
import { createFrogGear } from "./frog-gear.js";

const FROG_URL = new URL("./assets/milkfrog.glb", import.meta.url).href;

// 静止姿态的右手位置（模型空间：Y 向上、+Z 朝前、身高 1.073）。
// 模型朝 +Z，所以右手在 -X 侧；数值按原始贴图模型的手掌中心测出来。
const HAND = [-0.3, 0.37, 0.04];

let templatePromise = null;

// GLB 里带了 KHR_materials_specular（specularColorFactor 为 [2,2,2]），在真实显卡上
// 高光会过曝、整只奶蛙发白发透；这里统一夹成实心不透明材质。
function makeSolid(m) {
  if (!m || m.userData.frogSolid) return m;
  m.userData.frogSolid = !0;
  m.transparent = !1;
  m.opacity = 1;
  m.depthWrite = !0;
  m.depthTest = !0;
  m.alphaTest = 0;
  "transmission" in m && (m.transmission = 0);
  "thickness" in m && (m.thickness = 0);
  "specularIntensity" in m && m.specularIntensity > 1 && (m.specularIntensity = 1);
  m.specularColor &&
    m.specularColor.isColor &&
    m.specularColor.setRGB(
      Math.min(1, m.specularColor.r),
      Math.min(1, m.specularColor.g),
      Math.min(1, m.specularColor.b),
    );
  m.needsUpdate = !0;
  return m;
}

function loadTemplate(attempt = 0) {
  if (!templatePromise) {
    templatePromise = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
      .loadAsync(FROG_URL)
      .then((gltf) => {
        const root = gltf.scene,
          box = new Box3().setFromObject(root),
          s = 1.72 / Math.max(box.max.y - box.min.y, 1e-3);
        const bones = [],
          clips = (gltf.animations || []).map((a) => a.name);
        let skinned = !1;
        root.traverse((o) => {
          if (o.isBone) bones.push(o.name);
          if (o.isSkinnedMesh) skinned = !0;
          if (!o.isMesh) return;
          o.material = makeSolid(o.material);
          o.castShadow = !0;
          o.receiveShadow = !1;
          o.frustumCulled = !1;
        });
        // 给后续「绑定版 GLB」留的探针：换模型时先看这行日志，
        // 就能知道骨骼名与动画剪辑名，gear 挂点、动作混合按名字接。
        root.userData.skinned = skinned;
        root.userData.bones = bones;
        root.userData.animations = clips;
        console.log(
          `[frog] rig: ${skinned ? "skinned" : "rigid"} · bones ${bones.length}` +
            (bones.length ? ` (${bones.slice(0, 12).join(", ")})` : "") +
            ` · clips ${clips.length}` +
            (clips.length ? ` (${clips.join(", ")})` : ""),
        );
        root.userData.gunLocal = new Vector3()
          .fromArray(HAND)
          .multiplyScalar(s)
          .toArray();
        root.scale.setScalar(s);
        root.position.y = -box.min.y * s;
        return root;
      })
      .catch((e) => {
        // 弱网下首次请求可能被掐断；清掉缓存让下一次调用重新下载，最多重试两次。
        templatePromise = null;
        if (attempt < 2) {
          console.warn(`[frog] load failed, retry ${attempt + 1}`, e);
          return loadTemplate(attempt + 1);
        }
        console.warn("[frog] model failed to load", e);
        return null;
      });
  }
  return templatePromise;
}

// 启动阶段就把模型下载起来（并列在主包之后立刻发请求），
// 而不是等玩家切到第三人称才去拉 1.4MB 的 GLB。
export function preloadMilkFrog() {
  return loadTemplate();
}

// 启动画面的 3D 半身像与游戏角色共用同一份模板：只下载 / 解析一次，
// 拿到后 clone 一份单独打光渲染，不额外请求资源。
export function getMilkFrogTemplate() {
  return loadTemplate();
}

preloadMilkFrog();

export function buildMilkFrog() {
  const group = new Group(),
    body = new Group(),
    model = new Group(),
    hip = new Group(),
    legL = new Object3D(),
    legR = new Object3D(),
    armL = new Object3D(),
    armR = new Object3D(),
    api = {
      group,
      model,
      hip,
      walk: null,
      updateGait: null,
      setGear: null,
      gun: null,
      muzzle: null,
      legL,
      legR,
      armL,
      armR,
    };

  (group.name = "frog-rig"),
    (body.name = "frog-body"),
    (model.name = "frog-model"),
    (hip.name = "frog-hip"),
    (legL.name = "frog-legL"),
    (legR.name = "frog-legR"),
    (armL.name = "frog-armL"),
    (armR.name = "frog-armR");

  // 枢轴位置（模型空间，GLB 已归一到身高 1.72）。
  (legL.position.set(-0.235, 0.6, -0.01),
    legR.position.set(0.235, 0.6, -0.01),
    armL.position.set(0.28, 1.02, 0.02),
    armR.position.set(-0.28, 1.02, 0.02),
    // 双臂常态微外展：奶蛙身体很圆，手臂完全贴身会埋进躯干里；
    // 外展后既能看见手，也让第三人称手里的武器从正后方露出一截。
    (armL.rotation.z = 0.3),
    (armR.rotation.z = -0.3));

  (body.rotation.y = Math.PI,
    // 腿独立于 model：躯干前倾/上下起伏时脚不会跟着离地。
    body.add(model, legL, legR),
    model.add(hip),
    hip.add(armL, armR),
    group.add(body));

  let phase = 0,
    amp = 0,
    lean = 0,
    runBlend = 0,
    pulseKind = "",
    pulseT = 0,
    pulseDur = 0.14;

  // 连续相位步态。旧的 walk(v) 把 |sin| 当速度来推断「走/跑」，
  // 于是跑/走判定在一个步态周期内反复跳变、前倾也跟着脉动，
  // 加上 rotation.z = v*0.11 的整只侧倾，读起来就是「一摇一摆」。
  // 现在速度单独传入，前倾恒定，侧倾压到 0.014，改用分肢摆动表达迈步。
  function updateGait(speed, dt, sprinting) {
    if (!(dt > 0)) dt = 1 / 60;
    dt = Math.min(dt, 0.05);
    const moving = speed > 0.45,
      target = moving ? clamp(speed / 6.4, 0.2, 1) : 0;
    (amp = damp(amp, target, 9, dt),
      (runBlend = damp(
        runBlend,
        sprinting ? 1 : clamp((speed - 3.9) / 2.5, 0, 1),
        5,
        dt,
      )));
    const cadence = lerp(1.5, 2.35, runBlend) * (0.6 + 0.4 * amp);
    moving && (phase += dt * cadence * Math.PI * 2);
    const s = Math.sin(phase),
      c = Math.cos(phase);
    // 模型自带手脚、没有骨骼，不能再靠摆动四肢表达迈步；
    // 改用「上下起伏 + 左右摇摆 + 前倾 + 肩胯扭转」的整体步态。
    (lean = damp(
      lean,
      moving ? lerp(0.045, 0.2, runBlend) * (0.5 + 0.5 * amp) : 0,
      5,
      dt,
    )),
      (model.rotation.x = -lean),
      // |sin| 双峰：一步两次起伏；跑起来更深，落地瞬间再沉一点点
      (model.position.y =
        Math.abs(s) * amp * lerp(0.035, 0.085, runBlend) -
        Math.max(0, -c) * Math.abs(s) * amp * 0.014),
      // 体重左右压到支撑脚上：比单纯摇头更像走路
      (model.position.x = s * amp * lerp(0.012, 0.03, runBlend)),
      // 肩胯反向扭转，这是「迈步」而不是「摇身体」的关键
      (hip.rotation.y = -s * amp * lerp(0.05, 0.1, runBlend)),
      (model.rotation.z = -s * amp * lerp(0.028, 0.05, runBlend)),
      (body.rotation.z = s * amp * 0.012);
    // 开火 / 近战 / 投掷的整体动作反馈：模型没有骨骼，就用整只身体的
    // 后坐、扭身、前压来表达，和第一人称 viewmodel 的动画同一拍。
    if (pulseT > 0) {
      pulseT = Math.max(0, pulseT - dt);
      const k = Math.sin((1 - pulseT / pulseDur) * Math.PI);
      if (pulseKind === "fire") model.position.z += 0.022 * k;
      else if (pulseKind === "melee") hip.rotation.y += 0.42 * k;
      else if (pulseKind === "throw") model.rotation.x -= 0.22 * k;
    }
  }

  api.updateGait = updateGait;
  // 第一人称开火 / 近战 / 投掷时，让第三人称身体也有一拍同步的反馈。
  api.pulse = (kind) => {
    ((pulseKind = kind || "fire"),
      (pulseDur = kind === "melee" ? 0.26 : kind === "throw" ? 0.34 : 0.14),
      (pulseT = pulseDur));
  };
  // 兼容旧调用（只给一个带符号的振荡值）：按幅值反推速度。
  api.walk = (v) => {
    const a = Math.abs(v || 0);
    updateGait(a * 8, 1 / 60, a > 0.5);
  };

  loadTemplate().then((t) => {
    if (!t) return;
    const src = t.clone(!0);
    hip.add(src);
    // 道具挂到右手：绑定版 GLB 优先找手骨；原始贴图模型没有骨骼，
    // 就按模型自带的右手位置（HAND，模型空间）挂到 hip 上。
    const frogGear = createFrogGear(),
      boneName = t.userData.skinned
        ? t.userData.bones.find((n) =>
            /(hand|wrist).*[._\-\s]?r$|^r[._\-\s]?(hand|wrist)/i.test(n),
          )
        : null,
      handBone = boneName ? src.getObjectByName(boneName) : null;
    (frogGear.root.position.set(
      handBone ? 0 : t.userData.gunLocal[0],
      handBone ? 0 : t.userData.gunLocal[1],
      handBone ? 0 : t.userData.gunLocal[2],
    ),
      (handBone || hip).add(frogGear.root),
      (api.gun = frogGear.root),
      (api.muzzle = frogGear.muzzle),
      (api.setGear = (slot, variant, specialKey) => {
        (frogGear.setGear(slot, variant, specialKey),
          (api.muzzle = frogGear.muzzle));
      }));
  });

  return api;
}
