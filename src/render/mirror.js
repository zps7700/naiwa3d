// Planar water reflection for the canal.
//
// The water material is a MeshStandardMaterial named "sea" that already carries a
// hand written surface shader (see world/ground/water.js). Instead of replacing
// it, this module renders a second pass from a camera mirrored through the water
// plane and hands the result to that material as a screen space texture. Because
// the reflection pass uses the same projection matrix as the main view, the
// mirrored image lines up with the screen, which is what makes the cheap
// gl_FragCoord lookup below work.
//
// Cost: one extra scene pass per frame, so it stays off unless the URL asks for
// it (?mirror=1) — a full reflection roughly doubles the draw calls.
import {
  LinearFilter,
  Matrix4,
  PerspectiveCamera,
  Vector2,
  WebGLRenderTarget,
} from "../vendor/three-r180.js";

const REFLECT = new Matrix4();

export function createMirror(context, opts = {}) {
  let scale = opts.scale ?? 0.5,
    planeY = opts.planeY ?? -1.6,
    rt = new WebGLRenderTarget(2, 2, { depthBuffer: true }),
    mCam = new PerspectiveCamera(),
    sea = null,
    uniforms = null,
    size = new Vector2(),
    on = !!context.params?.mirror,
    ready = false;
  rt.texture.minFilter = LinearFilter;
  rt.texture.magFilter = LinearFilter;
  rt.texture.generateMipmaps = false;
  mCam.matrixAutoUpdate = false;

  function attach() {
    if (sea) return true;
    context.scene.traverse((o) => {
      if (!sea && o.isMesh && o.material && o.material.name === "sea") sea = o;
    });
    if (!sea) return false;
    uniforms = {
      uMirror: { value: rt.texture },
      uMirrorTexel: { value: new Vector2(1 / rt.width, 1 / rt.height) },
      uMirrorMix: { value: 1 },
    };
    const mat = sea.material,
      prev = mat.onBeforeCompile;
    // chain onto the material's own injection instead of replacing it
    mat.onBeforeCompile = (sh, renderer) => {
      if (prev) prev(sh, renderer);
      Object.assign(sh.uniforms, uniforms);
      sh.fragmentShader =
        `uniform sampler2D uMirror; uniform vec2 uMirrorTexel; uniform float uMirrorMix;
` + sh.fragmentShader;
      sh.fragmentShader = sh.fragmentShader.replace(
        "#include <opaque_fragment>",
        `{
  // the reflected pass is rendered with the main camera's projection, so the
  // screen UV is (almost) the right lookup; the surface slope nudges it so the
  // image breaks up with the ripples instead of sitting like a decal
  vec2 muv = clamp(gl_FragCoord.xy * uMirrorTexel + gNxz * 0.055, vec2(0.002), vec2(0.998));
  vec3 mrefl = texture2D(uMirror, muv).rgb;
  float ndv = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
  float mf = pow(1.0 - ndv, 4.0) * uMirrorMix;
  outgoingLight = mix(outgoingLight, mrefl, clamp(mf * 1.15 + 0.1, 0.0, 0.86));
}
#include <opaque_fragment>`,
      );
    };
    mat.needsUpdate = true;
    ready = true;
    return true;
  }

  function resize() {
    const r = context.renderer;
    r.getDrawingBufferSize(size);
    const w = Math.max(2, Math.round(size.x * scale)),
      h = Math.max(2, Math.round(size.y * scale));
    if (rt.width !== w || rt.height !== h) {
      rt.setSize(w, h);
      uniforms && uniforms.uMirrorTexel.value.set(1 / w, 1 / h);
    }
  }

  function render() {
    if (!on || !attach()) return;
    resize();
    const cam = context.camera,
      r = context.renderer;
    // mirror the camera through y = planeY
    REFLECT.set(1, 0, 0, 0, 0, -1, 0, 2 * planeY, 0, 0, 1, 0, 0, 0, 0, 1);
    mCam.matrixWorld.multiplyMatrices(REFLECT, cam.matrixWorld);
    mCam.matrixWorldInverse.copy(mCam.matrixWorld).invert();
    mCam.projectionMatrix.copy(cam.projectionMatrix);
    mCam.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    const vis = sea.visible;
    sea.visible = false;
    r.setRenderTarget(rt);
    r.clear();
    r.render(context.scene, mCam);
    r.setRenderTarget(null);
    sea.visible = vis;
  }

  return {
    get enabled() {
      return on;
    },
    set enabled(v) {
      on = !!v;
      if (!on) rt.dispose?.();
      if (uniforms && sea) {
        sea.material.needsUpdate = true;
      }
    },
    get ready() {
      return ready;
    },
    /** called once per frame, after the camera has moved */
    update() {
      render();
    },
  };
}
