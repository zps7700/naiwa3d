import { Vector3 } from "../vendor/three-r180.js";
import { WORLD_BOUNDS } from "../core/config.js";

// 抬腿高度（能直接迈上去的台阶高差）：0.38 m 可轻松跨过 0.14 m 路缘、0.16 m 铺面门槛、
// 0.18 m 石台踏步与桥面斜坡，同时严密挡住 0.50 m+ 井栏/花池/石桌与 0.56~0.78 m 运河石矮墙，
// 彻底修复原先 0.72 m 导致玩家直接跨过运河驳岸护栏掉进河里、无视掩体穿模的问题。
const u1 = 0.38;

const Ls = 0.5;

const Ya = -40;

const EA = 40;

const ol = -32;

const SA = 30;

const qt = Math.round((EA - Ya) / Ls);

const Qs = Math.round((SA - ol) / Ls);

const yf = 0.5;

function createPhysics(context) {
  let e = [],
    ramps = [],
    t = !0,
    n = new Uint8Array(qt * Qs),
    s = new Vector3(),
    o = {
      boxes: e,
      ramps,
      bounds: {
        min: WORLD_BOUNDS.min.clone(),
        max: WORLD_BOUNDS.max.clone(),
      },
      addBox(_, M, E = {}) {
        const w = cloneVector3(_),
          S = cloneVector3(M),
          z = {
            min: new Vector3(
              Math.min(w.x, S.x),
              Math.min(w.y, S.y),
              Math.min(w.z, S.z),
            ),
            max: new Vector3(
              Math.max(w.x, S.x),
              Math.max(w.y, S.y),
              Math.max(w.z, S.z),
            ),
            surface: E.surface || "concrete",
            tag: E.tag || "",
            noNav: !!E.noNav,
            navOnly: !!E.navOnly,
            bulletOnly: !!E.bulletOnly,
            playerOnly: !!E.playerOnly,
          };
        return (e.push(z), (t = !0), z);
      },
      // A walkable slope: y rises linearly from y0 at x0 to y1 at x1 across a z
      // band. Boxes can only stair-step a ramp, and every 0.22 m of riser is a
      // step the capsule has to climb, which is what made the bridge deck bounce.
      // A ramp gives one continuous height per frame, in x only.
      addRamp(x0, x1, z0, z1, y0, y1, surface = "stone_paving") {
        const r = {
          minX: Math.min(x0, x1),
          maxX: Math.max(x0, x1),
          minZ: Math.min(z0, z1),
          maxZ: Math.max(z0, z1),
          y0,
          y1,
          slope: (y1 - y0) / (x1 - x0 || 1e-9),
          surface,
        };
        return (ramps.push(r), r);
      },
      removeBox(_) {
        const M = e.indexOf(_);
        M >= 0 && (e.splice(M, 1), (t = !0));
      },
      build() {
        a();
      },
      raycast(_, M, E = 500) {
        let w = E,
          S = null,
          z = -1,
          H = 0,
          O = 0,
          q = _.x,
          U = _.y,
          T = _.z,
          D = M.x,
          C = M.y,
          G = M.z;
        if (C < -1e-6) {
          const F = (WORLD_BOUNDS.groundY - U) / C;
          if (F > 0 && F < w)
            if (q + D * F <= WORLD_BOUNDS.quayX) ((w = F), (O = 1));
            else {
              const ne = (WORLD_BOUNDS.seaY - U) / C;
              ne > 0 && ne < w && ((w = ne), (O = 2));
            }
        }
        const j = D === 0 ? 1 / 0 : 1 / D,
          N = C === 0 ? 1 / 0 : 1 / C,
          Q = G === 0 ? 1 / 0 : 1 / G;
        // sloped walkable surfaces (the bridge deck): one analytic ray/plane test
        // per ramp, so bullets and line-of-sight stop on the slope instead of
        // passing through it the way an ignored collider list would.
        let RN = null,
          RS = "";
        for (let F = 0; F < ramps.length; F++) {
          const X = ramps[F],
            den = C - X.slope * D;
          if (den > -1e-9 && den < 1e-9) continue;
          const tt = (X.y0 + X.slope * (q - X.minX) - U) / den;
          if (!(tt > 1e-6 && tt < w)) continue;
          const px = q + D * tt,
            pz = T + G * tt;
          if (px < X.minX || px > X.maxX || pz < X.minZ || pz > X.maxZ) continue;
          ((w = tt), (O = 3), (RS = X.surface), (RN = new Vector3(-X.slope, 1, 0).normalize()));
        }
        for (let F = 0; F < e.length; F++) {
          const X = e[F];
          if (X.playerOnly || X.navOnly) continue;
          let ne = 0,
            re = w,
            $ = -1,
            ue = 0,
            me,
            ee;
          if (D !== 0) {
            ((me = (X.min.x - q) * j), (ee = (X.max.x - q) * j));
            let B = -1;
            if (me > ee) {
              const P = me;
              ((me = ee), (ee = P), (B = 1));
            }
            if (
              (me > ne && ((ne = me), ($ = 0), (ue = B)),
              ee < re && (re = ee),
              ne > re)
            )
              continue;
          } else if (q < X.min.x || q > X.max.x) continue;
          if (C !== 0) {
            ((me = (X.min.y - U) * N), (ee = (X.max.y - U) * N));
            let B = -1;
            if (me > ee) {
              const P = me;
              ((me = ee), (ee = P), (B = 1));
            }
            if (
              (me > ne && ((ne = me), ($ = 1), (ue = B)),
              ee < re && (re = ee),
              ne > re)
            )
              continue;
          } else if (U < X.min.y || U > X.max.y) continue;
          if (G !== 0) {
            ((me = (X.min.z - T) * Q), (ee = (X.max.z - T) * Q));
            let B = -1;
            if (me > ee) {
              const P = me;
              ((me = ee), (ee = P), (B = 1));
            }
            if (
              (me > ne && ((ne = me), ($ = 2), (ue = B)),
              ee < re && (re = ee),
              ne > re)
            )
              continue;
          } else if (T < X.min.z || T > X.max.z) continue;
          $ < 0 || ((w = ne), (S = X), (z = $), (H = ue), (O = 0));
        }
        if (!S && !O) return null;
        const K = new Vector3(q + D * w, U + C * w, T + G * w);
        if (O)
          return {
            dist: w,
            point: K,
            normal: O === 3 ? RN : new Vector3(0, 1, 0),
            surface:
              O === 2
                ? "water"
                : O === 3
                  ? RS
                  : context.level && context.level.groundSurfaceAt
                    ? context.level.groundSurfaceAt(K.x, K.z)
                    : "concrete",
            box: null,
          };
        const ie = new Vector3();
        return (
          ie.setComponent(z, H),
          {
            dist: w,
            point: K,
            normal: ie,
            surface: S.surface,
            box: S,
          }
        );
      },
      lineOfSight(_, M) {
        s.subVectors(M, _);
        const E = s.length();
        return E < 1e-4
          ? !0
          : (s.multiplyScalar(1 / E), !o.raycast(_, s, E - 0.05));
      },
      groundHeight(_, M, E = 50) {
        // The canal cut (x 16.35..30.15) has no floor: without this the capsule
        // is supported at y=0 and the player walks on the water surface.
        let w =
          _ > 16.35 && _ < 30.15 ? WORLD_BOUNDS.seaY : WORLD_BOUNDS.groundY;
        for (let S = 0; S < ramps.length; S++) {
          const z = ramps[S];
          if (_ < z.minX || _ > z.maxX || M < z.minZ || M > z.maxZ) continue;
          const y = z.y0 + z.slope * (_ - z.minX);
          y <= E && y > w && (w = y);
        }
        for (let S = 0; S < e.length; S++) {
          const z = e[S];
          z.bulletOnly ||
            z.navOnly ||
            (_ >= z.min.x &&
              _ <= z.max.x &&
              M >= z.min.z &&
              M <= z.max.z &&
              z.max.y <= E &&
              z.max.y > w &&
              (w = z.max.y));
        }
        return w;
      },
      moveCapsule(_, M, E, w = 0.32, S = 1.8, z = !0) {
        const H = {
            onGround: !1,
            hitWall: !1,
            hitCeil: !1,
            surface: "concrete",
          },
          O = M.x * E,
          q = M.z * E,
          U = Math.max(1, Math.ceil(Math.hypot(O, q) / (w * 0.6))),
          T = _.y;
        for (let K = 0; K < U; K++) {
          ((_.x += O / U), (_.z += q / U));
          for (let ie = 0; ie < 4; ie++) {
            let F = !1;
            for (let X = 0; X < e.length; X++) {
              const ne = e[X];
              if (
                ne.bulletOnly ||
                ne.navOnly ||
                ne.max.y <= _.y + (z ? u1 : 0.08) ||
                ne.min.y >= _.y + S
              )
                continue;
              let re = Math.max(ne.min.x, Math.min(ne.max.x, _.x)),
                $ = Math.max(ne.min.z, Math.min(ne.max.z, _.z)),
                ue = _.x - re,
                me = _.z - $,
                ee = ue * ue + me * me;
              if (!(ee >= w * w)) {
                if (ee > 1e-10) {
                  const B = Math.sqrt(ee),
                    P = w - B;
                  ((ue /= B), (me /= B), (_.x += ue * P), (_.z += me * P));
                  const V = M.x * ue + M.z * me;
                  V < 0 && ((M.x -= ue * V), (M.z -= me * V));
                } else {
                  const B = _.x - ne.min.x,
                    P = ne.max.x - _.x,
                    V = _.z - ne.min.z,
                    Y = ne.max.z - _.z,
                    L = Math.min(B, P, V, Y);
                  L === B
                    ? ((_.x = ne.min.x - w), M.x > 0 && (M.x = 0))
                    : L === P
                      ? ((_.x = ne.max.x + w), M.x < 0 && (M.x = 0))
                      : L === V
                        ? ((_.z = ne.min.z - w), M.z > 0 && (M.z = 0))
                        : ((_.z = ne.max.z + w), M.z < 0 && (M.z = 0));
                }
                ((F = !0), (H.hitWall = !0));
              }
            }
            if (!F) break;
          }
        }
        let D = _.y + M.y * E,
          C = w * 0.7,
          G =
            _.x > 16.35 - C && _.x < 30.15 + C
              ? WORLD_BOUNDS.seaY
              : WORLD_BOUNDS.groundY,
          j = null,
          N = 1 / 0,
          Q = T + (z ? u1 : 0.08) + 1e-4;
        for (let K = 0; K < e.length; K++) {
          const ie = e[K];
          ie.bulletOnly ||
            ie.navOnly ||
            _.x + C < ie.min.x ||
            _.x - C > ie.max.x ||
            _.z + C < ie.min.z ||
            _.z - C > ie.max.z ||
            (ie.max.y <= Q &&
              ie.max.y > G &&
              ((G = ie.max.y), (j = ie.surface)),
            ie.min.y >= T + S - 0.05 && ie.min.y < N && (N = ie.min.y));
        }
        // ramps support the capsule like a box top does, except the height moves
        // continuously along x, so there is no riser to climb and no bounce.
        for (let K = 0; K < ramps.length; K++) {
          const ie = ramps[K];
          if (_.x < ie.minX || _.x > ie.maxX || _.z < ie.minZ || _.z > ie.maxZ)
            continue;
          const yy = ie.y0 + ie.slope * (_.x - ie.minX);
          yy <= Q && yy > G && ((G = yy), (j = ie.surface));
        }
        return (
          M.y > 0 && D + S > N
            ? ((_.y = N - S), (M.y = 0), (H.hitCeil = !0))
            : D <= G
              ? ((_.y = G), M.y < 0 && (M.y = 0), (H.onGround = !0))
              : z && M.y <= 0 && D - G < u1
                ? ((_.y = G), (M.y = 0), (H.onGround = !0))
                : (_.y = D),
          H.onGround &&
            (H.surface =
              j ||
              (context.level && context.level.groundSurfaceAt
                ? context.level.groundSurfaceAt(_.x, _.z)
                : "concrete")),
          H
        );
      },
      // 通用水平圆形碰撞推离：供友军奶蛙、地面敌人与玩家角色互推后二次校验使用，
      // 保证任何角色在突刺、受挤或脱困状态下都不会穿进墙体、柱子、摊位或护栏。
      resolveCircle(_, w = 0.42, S = 1.75, stepH = u1) {
        let hit = !1;
        for (let ie = 0; ie < 4; ie++) {
          let F = !1;
          for (let X = 0; X < e.length; X++) {
            const ne = e[X];
            if (
              ne.bulletOnly ||
              ne.navOnly ||
              ne.max.y <= _.y + stepH ||
              ne.min.y >= _.y + S
            )
              continue;
            const re = Math.max(ne.min.x, Math.min(ne.max.x, _.x)),
              $ = Math.max(ne.min.z, Math.min(ne.max.z, _.z)),
              ue = _.x - re,
              me = _.z - $,
              ee = ue * ue + me * me;
            if (ee < w * w) {
              if (ee > 1e-10) {
                const B = Math.sqrt(ee),
                  P = w - B;
                ((_.x += (ue / B) * P), (_.z += (me / B) * P));
              } else {
                const B = _.x - ne.min.x,
                  P = ne.max.x - _.x,
                  V = _.z - ne.min.z,
                  Y = ne.max.z - _.z,
                  L = Math.min(B, P, V, Y);
                L === B
                  ? (_.x = ne.min.x - w)
                  : L === P
                    ? (_.x = ne.max.x + w)
                    : L === V
                      ? (_.z = ne.min.z - w)
                      : (_.z = ne.max.z + w);
              }
              ((F = !0), (hit = !0));
            }
          }
          if (!F) break;
        }
        const I = o.bounds;
        if (I) {
          _.x = Math.max(I.min.x + w, Math.min(I.max.x - w, _.x));
          _.z = Math.max(I.min.z + w, Math.min(I.max.z - w, _.z));
        }
        return hit;
      },
      nav: {
        cell: Ls,
        isWalkable(_, M) {
          r();
          const E = l(_, M);
          return E >= 0 && !n[E];
        },
        findPath(_, M) {
          r();
          const E = u(_.x, _.z),
            w = u(M.x, M.z);
          if (E < 0 || w < 0) return null;
          if (E === w) return [new Vector3(M.x, 0, M.z)];
          const S = A(E, w);
          if (!S) return null;
          let z = [],
            H = 0;
          for (; H < S.length - 1;) {
            let O = H + 1;
            for (let q = S.length - 1; q > H + 1; q--)
              if (h(S[H], S[q])) {
                O = q;
                break;
              }
            (z.push(c(S[O])), (H = O));
          }
          return (
            l(M.x, M.z) === w && z.length && z[z.length - 1].set(M.x, 0, M.z),
            z
          );
        },
        randomPoint(_, M) {
          r();
          for (let w = 0; w < 24; w++) {
            const S = Math.random() * 6.2832,
              z = Math.sqrt(Math.random()) * M,
              H = _.x + Math.cos(S) * z,
              O = _.z + Math.sin(S) * z,
              q = l(H, O);
            if (q >= 0 && !n[q]) return new Vector3(H, 0, O);
          }
          const E = u(_.x, _.z);
          return E >= 0 ? c(E) : new Vector3(_.x, 0, _.z);
        },
        clearLine(_, M) {
          r();
          const E = l(_.x, _.z),
            w = l(M.x, M.z);
          return E >= 0 && w >= 0 && h(E, w);
        },
        _grid: () => (
          r(),
          {
            blocked: n,
            w: qt,
            h: Qs,
            minX: Ya,
            minZ: ol,
            cell: Ls,
          }
        ),
      },
    };
  function r() {
    t && a();
  }
  function a() {
    ((n = new Uint8Array(qt * Qs)), (t = !1));
    for (const _ of e) {
      if (
        !_.navOnly &&
        (_.noNav || _.bulletOnly || _.max.y < u1 + 0.05 || _.min.y > 1.5)
      )
        continue;
      const M = Math.max(0, Math.floor((_.min.x - yf - Ya) / Ls)),
        E = Math.min(qt - 1, Math.floor((_.max.x + yf - Ya) / Ls)),
        w = Math.max(0, Math.floor((_.min.z - yf - ol) / Ls)),
        S = Math.min(Qs - 1, Math.floor((_.max.z + yf - ol) / Ls));
      for (let z = w; z <= S; z++)
        for (let H = M; H <= E; H++) n[z * qt + H] = 1;
    }
    for (let _ = 0; _ < Qs; _++)
      for (let M = 0; M < qt; M++) {
        const wx = Ya + (M + 0.5) * Ls;
        // 运河水域（x ∈ 15.85..30.65）标为不可通行，两岸陆地（西岸 -40..15.85、东岸 30.65..39.1）完整纳入导航网格。
        ((wx > 16.35 - yf && wx < 30.15 + yf) ||
          wx > 39.2 ||
          M === 0 ||
          _ === 0 ||
          M === qt - 1 ||
          _ === Qs - 1) &&
          (n[_ * qt + M] = 1);
      }
  }
  function l(_, M) {
    const E = Math.floor((_ - Ya) / Ls),
      w = Math.floor((M - ol) / Ls);
    return E < 0 || w < 0 || E >= qt || w >= Qs ? -1 : w * qt + E;
  }
  function c(_) {
    return new Vector3(
      Ya + ((_ % qt) + 0.5) * Ls,
      0,
      ol + (Math.floor(_ / qt) + 0.5) * Ls,
    );
  }
  function u(_, M) {
    let E = Math.floor((_ - Ya) / Ls),
      w = Math.floor((M - ol) / Ls);
    if (
      ((E = Math.max(0, Math.min(qt - 1, E))),
      (w = Math.max(0, Math.min(Qs - 1, w))),
      !n[w * qt + E])
    )
      return w * qt + E;
    for (let S = 1; S <= 12; S++) {
      let z = -1,
        H = 1e9;
      for (let O = -S; O <= S; O++)
        for (let q = -S; q <= S; q++) {
          if (Math.max(Math.abs(q), Math.abs(O)) !== S) continue;
          const U = E + q,
            T = w + O;
          if (!(U < 0 || T < 0 || U >= qt || T >= Qs) && !n[T * qt + U]) {
            const D = q * q + O * O;
            D < H && ((H = D), (z = T * qt + U));
          }
        }
      if (z >= 0) return z;
    }
    return -1;
  }
  function h(_, M) {
    let E = _ % qt,
      w = Math.floor(_ / qt),
      S = M % qt,
      z = Math.floor(M / qt),
      H = Math.abs(S - E),
      O = Math.abs(z - w),
      q = E < S ? 1 : -1,
      U = w < z ? 1 : -1,
      T = H - O;
    for (let D = 0; D < 600; D++) {
      if (n[w * qt + E]) return !1;
      if (E === S && w === z) return !0;
      const C = 2 * T;
      if (C > -O && C < H) {
        if (n[w * qt + E + q] || n[(w + U) * qt + E]) return !1;
        ((T += H - O), (E += q), (w += U));
      } else C > -O ? ((T -= O), (E += q)) : ((T += H), (w += U));
    }
    return !1;
  }
  let f = new Float32Array(qt * Qs),
    p = new Int32Array(qt * Qs),
    d = new Uint32Array(qt * Qs),
    v = new Uint32Array(qt * Qs),
    g = 0,
    x = [],
    y = [];
  function b(_, M) {
    let E = x.length;
    for (x.push(_), y.push(M); E > 0;) {
      const w = (E - 1) >> 1;
      if (y[w] <= M) break;
      ((x[E] = x[w]), (y[E] = y[w]), (E = w));
    }
    ((x[E] = _), (y[E] = M));
  }
  function m() {
    const _ = x[0],
      M = x.pop(),
      E = y.pop(),
      w = x.length;
    if (w) {
      let S = 0;
      for (;;) {
        let z = 2 * S + 1;
        if (z >= w || (z + 1 < w && y[z + 1] < y[z] && z++, y[z] >= E)) break;
        ((x[S] = x[z]), (y[S] = y[z]), (S = z));
      }
      ((x[S] = M), (y[S] = E));
    }
    return _;
  }
  function A(_, M) {
    (g++, (x.length = 0), (y.length = 0));
    const E = M % qt,
      w = Math.floor(M / qt),
      S = (O) => {
        const q = Math.abs((O % qt) - E),
          U = Math.abs(Math.floor(O / qt) - w);
        return q + U + (1.4142 - 2) * Math.min(q, U);
      };
    ((f[_] = 0), (d[_] = g), (p[_] = -1), b(_, S(_)));
    let z = 0;
    for (; x.length;) {
      const O = m();
      if (O === M) break;
      if (v[O] === g) continue;
      if (((v[O] = g), ++z > 9e3)) return null;
      const q = O % qt,
        U = Math.floor(O / qt);
      for (let T = -1; T <= 1; T++)
        for (let D = -1; D <= 1; D++) {
          if (!D && !T) continue;
          const C = q + D,
            G = U + T;
          if (C < 0 || G < 0 || C >= qt || G >= Qs) continue;
          const j = G * qt + C;
          if (
            n[j] ||
            v[j] === g ||
            (D && T && (n[U * qt + C] || n[G * qt + q]))
          )
            continue;
          const N = f[O] + (D && T ? 1.4142 : 1);
          (d[j] !== g || N < f[j]) &&
            ((f[j] = N), (d[j] = g), (p[j] = O), b(j, N + S(j)));
        }
    }
    if (d[M] !== g) return null;
    const H = [];
    for (let O = M; O !== -1; O = p[O]) H.push(O);
    return (H.reverse(), H);
  }
  return o;
}

function cloneVector3(i) {
  return i.isVector3 ? i.clone() : new Vector3(i[0], i[1], i[2]);
}

export { createPhysics, cloneVector3 };
