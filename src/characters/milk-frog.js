// 奶蛙（Milk Frog）玩家第三人称模型：手绘 GLB（src/characters/assets/milkfrog.glb）。
// GLB 原始朝向 +Z、脚底在 y=0，这里统一转成玩家约定：朝 -Z、身高约 1.72。
//
// 这个模型是单块网格、没有骨骼，而且手臂与腰侧是连成一片的（手掌就贴在胯边，
// 沿表面从手掌走到腰侧只有 0.11，走到肩反而要 1.84）。所以不能靠顶点变形把
// 手臂抬到胸前——任何抬臂都会把肚子/腰一起撕开。这里保持模型原样，
// 只把枪放进右手（低持枪位），保证零变形、零破面。
import {
  Box3,
  Group,
  Object3D,
  Vector3,
} from "../vendor/three-r180.js";
import { GLTFLoader } from "../vendor/GLTFLoader.js";
import { MeshoptDecoder } from "../vendor/meshopt_decoder.module.js";
import { createPac9Prop } from "../weapons/pac9-prop.js";

const FROG_URL = new URL("./assets/milkfrog.glb", import.meta.url).href;

// 静止姿态的右手位置（模型空间：Y 向上、+Z 朝前、身高 1.073）。
// 模型朝 +Z，所以右手在 -X 侧。
const HAND = [-0.245, 0.375, 0.03];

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
        root.traverse((o) => {
          if (!o.isMesh) return;
          o.material = makeSolid(o.material);
          o.castShadow = !0;
          o.receiveShadow = !1;
          o.frustumCulled = !1;
        });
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

preloadMilkFrog();

export function buildMilkFrog() {
  const group = new Group(),
    // 模型是单块网格，迈腿做不了，所以用整体起伏/摇摆代替步态。
    body = new Group(),
    model = new Group(),
    api = {
      group,
      model,
      walk: null,
      gun: null,
      muzzle: null,
      legL: new Object3D(),
      legR: new Object3D(),
      armL: new Object3D(),
      armR: new Object3D(),
    };

  function walk(v) {
    model.position.y = Math.abs(v) * 0.06;
    model.rotation.x = -Math.abs(v) * 0.08;
    model.rotation.z = v * 0.11;
  }

  api.walk = walk;
  (body.rotation.y = Math.PI),
    body.add(model),
    group.add(body),
    loadTemplate().then((t) => {
      if (!t) return;
      model.add(t.clone(!0));
      // 枪握在右手里，枪口朝前略微下压（低持枪位）。
      const gun = createPac9Prop(0.62);
      gun.position.fromArray(t.userData.gunLocal);
      gun.position.z += 0.05;
      gun.rotation.set(0.16, 0.04, 0);
      model.add(gun);
      api.gun = gun;
      api.muzzle = gun.getObjectByName("muzzle") || gun;
    });

  return api;
}
