// Material cache, shader patches and procedural texture integration.
import {
  Color,
  DoubleSide,
  GLSL3,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  NoColorSpace,
  OrthographicCamera,
  PlaneGeometry,
  RawShaderMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  defineModuleExports,
} from "../../vendor/three-r180.js";
import { Qy, Tn, e3, t3 } from "./surface-shaders.js";
import { i3, l3, s3 } from "./textures.js";
import './chinese.js';
import { bA, c3, dA, fA, gA, l1, mA, pA, vA, xA, yA } from "./catalog.js";
import { showcaseMaterials } from "./showcase.js";

const materialsShowcaseModule = {};

defineModuleExports(materialsShowcaseModule, {
  applyPatch: () => patchMaterialShader,
  create: () => createMaterials,
  showcase: () => showcaseMaterials,
});

function patchMaterialShader(i, e) {
  (Object.assign(i.uniforms, e),
    (i.vertexShader = i.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
` + dA,
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
` + pA,
      )),
    (i.fragmentShader = i.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
` + mA,
      )
      .replace("#include <map_fragment>", gA)
      .replace("#include <roughnessmap_fragment>", vA)
      .replace("#include <metalnessmap_fragment>", xA)
      .replace("#include <normal_fragment_maps>", yA)
      .replace("#include <aomap_fragment>", bA)
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
#if defined( USE_MAP ) && defined( USE_EMISSIVEMAP ) == 0
  totalEmissiveRadiance *= diffuseColor.rgb;
#endif`,
      )));
}

async function createMaterials(context) {
  const e = context.renderer || (context.render && context.render.renderer),
    t = context.params || {},
    n = +(t.tex || 0) || (context.quality && context.quality.tex) || 1024,
    s = Math.min(n, 1024),
    o = Math.min(
      8,
      e.capabilities.getMaxAnisotropy ? e.capabilities.getMaxAnisotropy() : 1,
    ),
    r = {
      wet: {
        value: t.wet !== void 0 ? +t.wet : 1,
      },
    },
    a = {
      sets: 0,
      bytes: 0,
      ms: 0,
    },
    l = new OrthographicCamera(-1, 1, 1, -1, 0, 1),
    c = new Scene(),
    u = new Mesh(new PlaneGeometry(2, 2));
  ((u.frustumCulled = !1), c.add(u));
  let h = new Map(),
    f = new Map(),
    p = new Map(),
    d = 0,
    v = null,
    g = (O, q) =>
      new RawShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: Qy,
        fragmentShader: O,
        uniforms: q,
        depthTest: !1,
        depthWrite: !1,
      });
  function x() {
    return (
      v ||
        (v = {
          normal: g(i3, {
            tH: {
              value: null,
            },
            uK: {
              value: new Vector2(),
            },
            uTexel: {
              value: 0,
            },
          }),
          copy: g(s3, {
            tA: {
              value: null,
            },
            uSq: {
              value: 0,
            },
          }),
        }),
      v
    );
  }
  function y(O, q) {
    ((u.material = q), e.setRenderTarget(O), e.render(c, l));
  }
  function b(O, q) {
    const U = new WebGLRenderTarget(O, O, {
      depthBuffer: !1,
      generateMipmaps: !0,
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
      wrapS: RepeatWrapping,
      wrapT: RepeatWrapping,
      anisotropy: o,
      colorSpace: q ? SRGBColorSpace : NoColorSpace,
    });
    return ((a.bytes += O * O * 4 * 1.34), U);
  }
  function m(O) {
    let q = Math.round(s * O.size);
    return (O.hero && n >= 2048 && (q = 2048), Math.max(32, q));
  }
  function A(O) {
    let q = p.get(O);
    if (q) return q;
    let U = c3[O],
      T = performance.now(),
      D = m(U),
      C = Array.isArray(U.tile) ? U.tile : [U.tile, U.tile],
      G = h.get(D);
    G ||
      ((G = new WebGLRenderTarget(D, D, {
        count: 3,
        depthBuffer: !1,
        generateMipmaps: !1,
        minFilter: NearestFilter,
        magFilter: NearestFilter,
        wrapS: RepeatWrapping,
        wrapT: RepeatWrapping,
      })),
      h.set(D, G));
    let j = f.get(U.fn);
    j ||
      ((j = g(e3 + Tn[U.fn] + t3, {
        uP: {
          value: new Vector4(),
        },
        uSeed: {
          value: 0,
        },
        uTexel: {
          value: 0,
        },
      })),
      f.set(U.fn, j));
    const N = U.p || [];
    (j.uniforms.uP.value.set(N[0] || 0, N[1] || 0, N[2] || 0, N[3] || 0),
      (j.uniforms.uSeed.value = U.seed || 0),
      (j.uniforms.uTexel.value = 1 / D));
    const Q = x(),
      K = e.getRenderTarget(),
      ie = e.autoClear,
      F = e.xr.enabled,
      X = e.shadowMap.autoUpdate;
    ((e.autoClear = !0),
      (e.xr.enabled = !1),
      (e.shadowMap.autoUpdate = !1),
      y(G, j));
    const ne = b(D, !0),
      re = b(D, !1),
      $ = b(D, !1);
    ((Q.copy.uniforms.tA.value = G.textures[0]),
      (Q.copy.uniforms.uSq.value = 1),
      y(ne, Q.copy),
      (Q.copy.uniforms.tA.value = G.textures[1]),
      (Q.copy.uniforms.uSq.value = 0),
      y(re, Q.copy),
      (Q.normal.uniforms.tH.value = G.textures[2]),
      (Q.normal.uniforms.uTexel.value = 1 / D),
      Q.normal.uniforms.uK.value.set(
        (U.bump * 0.001 * D) / C[0],
        (U.bump * 0.001 * D) / C[1],
      ),
      y($, Q.normal),
      e.setRenderTarget(K),
      (e.autoClear = ie),
      (e.xr.enabled = F),
      (e.shadowMap.autoUpdate = X));
    for (const ue of [ne, re, $])
      (ue.texture.repeat.set(1 / C[0], 1 / C[1]),
        (ue.texture.name = "sl_" + O));
    return (
      (q = {
        key: O,
        albedo: ne.texture,
        orm: re.texture,
        normal: $.texture,
        tile: C,
        size: D,
        targets: [ne, re, $],
      }),
      p.set(O, q),
      a.sets++,
      (a.ms += performance.now() - T),
      (d = performance.now()),
      q
    );
  }
  function _() {
    for (const O of h.values()) O.dispose();
    h.clear();
    for (const O of f.values()) O.dispose();
    f.clear();
  }
  const M = new Map(),
    E = new Set();
  function w(O, q = {}) {
    let U =
        O +
        "|" +
        (q.vertexColors ? "v" : "") +
        (q.triplanar ? "t" + (q.scale || 1) : "") +
        (q.doubleSide ? "d" : "") +
        (q.interior ? "i" : "") +
        (q.color !== void 0 ? "c" + q.color : ""),
      T = M.get(U);
    if (T) return T;
    let D = l1[O];
    D ||
      (E.has(O) ||
        (E.add(O),
        console.warn(`[mats] unknown material "${O}" \u2014 using fallback`)),
      (D = fA));
    let C;
    try {
      C = A(D.set);
    } catch (K) {
      return (
        E.has("gen:" + D.set) ||
          (E.add("gen:" + D.set),
          console.error(
            `[mats] texture set "${D.set}" failed: ${(K && K.message) || K}`,
          )),
        (T = new MeshStandardMaterial({
          color: q.color !== void 0 ? q.color : D.tint ? D.color : 8421504,
          roughness: 0.6,
          metalness: 0,
          vertexColors: !!q.vertexColors,
        })),
        (T.name = O),
        M.set(U, T),
        T
      );
    }
    const G = !!q.triplanar,
      j = !D.transparent && !D.alphaCut;
    const em = q.emissive !== void 0 ? q.emissive : D.emissive,
      emI = q.emissiveIntensity !== void 0 ? q.emissiveIntensity : D.emissiveIntensity;
    ((T = new MeshStandardMaterial({
      map: C.albedo,
      normalMap: C.normal,
      roughnessMap: C.orm,
      metalnessMap: C.orm,
      aoMap: C.orm,
      color: q.color !== void 0 ? q.color : D.color,
      roughness: D.rough,
      metalness: D.metal,
      vertexColors: !!q.vertexColors,
      emissive: em !== void 0 ? em : 0,
      emissiveIntensity: em !== void 0 ? (emI !== void 0 ? emI : 1) : 0,
    })),
      T.normalScale.set(D.nrm, D.nrm),
      (T.name = O),
      (q.doubleSide || D.side === 2) && (T.side = DoubleSide),
      D.transparent &&
        ((T.transparent = !0), (T.depthWrite = !1), (T.envMapIntensity = 1.4)),
      D.alphaCut && (T.alphaTest = 0.5),
      (T.defines = {
        ...T.defines,
        SL_TINT: D.tint,
      }),
      G && (T.defines.SL_TRIPLANAR = ""),
      j && (T.defines.SL_FX = ""),
      D.alphaCut && !G && (T.defines.SL_ACUT = ""));
    const N = {
      uSlWet: r.wet,
      uSlWetP: {
        value: new Vector4(...D.wet),
      },
      uSlMacro: {
        value: new Vector4(...D.macro),
      },
      uSlUv: {
        value: new Vector3(1, 1, G ? (q.scale || 1) / C.tile[0] : C.size),
      },
      uSlX: {
        value: new Vector2(q.interior ? 0.12 : 1, 0),
      },
    };
    ((T.userData.sl = N),
      (T.userData.set = C.key),
      (T.userData.tile = C.tile),
      q.interior && (T.userData.interior = !0),
      (T.onBeforeCompile = (K) => patchMaterialShader(K, N)));
    const Q =
      "sl2|" +
      D.tint +
      (G ? "t" : "") +
      (j ? "f" : "") +
      (D.alphaCut ? "a" : "");
    return ((T.customProgramCacheKey = () => Q), M.set(U, T), T);
  }
  function S(O = 16777215, q = 4) {
    const U = "em|" + O + "|" + q;
    if (M.has(U)) return M.get(U);
    const T = new MeshBasicMaterial({
      color: new Color(O).multiplyScalar(q),
      toneMapped: !0,
    });
    return ((T.name = "emissive"), M.set(U, T), T);
  }
  const z = l3(context, o);
  // 缁嬪绨崠鏍垱閸ュ墽娼冮懝鎻掓珤閸?D3D11 娑撳﹪顩诲▎?link 娴兼艾鎮撳銉╂▎婵夌偘瀵岀痪璺ㄢ柤閿涘牆鐤勫ù瀣礋濞嗏€冲讲鏉堢偓鏆熺粔鎺炵礆閿?  // 鏉╂瑩鍣烽崗鍫熷Ω鐎瑰啩婊戦崗銊╁劥閸掓稑缂撴總钘夎嫙娴溿倗绮?compileAsync 楠炴儼顢戠紓鏍槯閿涘苯鎮楃紒顓犲劋閻掓瑤绗夐崘宥呭幢娴ｅ繈鈧?
  async function precompile() {
    const O = [],
      q = new Set();
    for (const U of Object.values(c3)) {
      let T = f.get(U.fn);
      T ||
        ((T = g(e3 + Tn[U.fn] + t3, {
          uP: {
            value: new Vector4(),
          },
          uSeed: {
            value: 0,
          },
          uTexel: {
            value: 0,
          },
        })),
        f.set(U.fn, T));
      (q.has(T) || (q.add(T), O.push(T)));
    }
    const U = x();
    (q.has(U.copy) || O.push(U.copy), q.has(U.normal) || O.push(U.normal));
    const T = new Scene(),
      D = new PlaneGeometry(2, 2);
    for (const C of O) {
      const G = new Mesh(D, C);
      ((G.frustumCulled = !1), T.add(G));
    }
    try {
      await e.compileAsync(T, l);
    } finally {
      T.clear();
      D.dispose();
    }
  }
  // 启动阶段分批预热程序化材质（MRT 烘焙）。
  // 以前是懒加载：第一间铺子 / 第一块地面会一次性触发几十个 set 的烘焙，
  // 主线程卡 4 秒多，启动屏就定在那几秒。这里每烘一小段就让一帧给启动屏。
  async function prebake(report) {
    const names = Object.keys(l1),
      N = names.length;
    // 进度从 0.12 一路走到 0.42：这一段是启动最久的一步（74 套材质逐个烘 MRT），
    // 以前只占 0.02 的进度条，看起来像卡在 13% 不动。
    // 让出频率从 8 ms 收紧到 3 ms：单帧最多只烘一小段，启动屏动画不被长任务压住。
    const pause = (msg, i) =>
      report
        ? Promise.resolve(report(msg, 0.12 + 0.3 * (i / N)))
        : new Promise((r) => requestAnimationFrame(() => r()));
    let last = performance.now();
    for (let i = 0; i < N; i++) {
      try {
        w(names[i]);
      } catch (e) {}
      if (performance.now() - last > 3) {
        await pause("调配涂料、锈迹与雨水 " + (i + 1) + "/" + N, i + 1);
        last = performance.now();
      }
    }
    await pause("调配涂料、锈迹与雨水", N);
  }
  return {
    get: w,
    precompile,
    prebake,
    emissive: S,
    decal: z.decal,
    label: z.label,
    number: z.number,
    names: Object.keys(l1),
    decalNames: z.names,
    uniforms: r,
    update(O) {
      h.size && performance.now() - d > 4e3 && _();
    },
    prewarm(O) {
      for (const q of O || Object.keys(l1)) w(q);
    },
    stats() {
      return {
        sets: a.sets,
        textureMB: +(a.bytes / 1048576).toFixed(1),
        genMs: +a.ms.toFixed(0),
        decalMB: +(z.bytes() / 1048576).toFixed(1),
      };
    },
    tileOf(O) {
      const q = l1[O];
      return q ? c3[q.set].tile : 1;
    },
  };
}

export { createMaterials, materialsShowcaseModule, patchMaterialShader };
