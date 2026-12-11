// 第三人称奶蛙的「随槽切换」道具组。
// 复用第一人称装备的程序化几何（同一套 geometry / material，零位图、零额外资源），
// 每个道具只挂一个 Group + 一个 muzzle 空节点，切槽只改 visible，不新建 / 销毁网格。
//
// 坐标约定：奶蛙 rig 的 body 绕 Y 转了 180°，所以 hip 空间的 +Z 才是世界前方。
// 第一人称装备的「业务端」朝 -Z，这里用内层 Group 绕 Y 翻 180° 对齐；
// PAC-9 静态道具本身已经朝 +Z，不再翻转。
import { Group, Object3D } from "../vendor/three-r180.js";
import { createPac9Prop } from "../weapons/pac9-prop.js";
import { createGearModels } from "../weapons/loadout-gear.js";
import { createSpecialModels } from "../weapons/special-weapons.js";

// offset 是「握把中心」相对道具原点的补偿：枪械 / 榴弹炮的原点在机身中心，
// 握把在下方，需要往上抬一点才落在奶蛙手里；匕首、手榴弹的握点就在原点。
const SPECS = [
  { key: "primary", flip: !1, scale: 1, tip: 0.292, pitch: 0.16, offset: [0, 0.13, 0] },
  { key: "knife", flip: !0, scale: 0.82, tip: 0.415, pitch: 0.1, offset: [0, 0, 0] },
  { key: "smoke", flip: !0, scale: 1.15, tip: 0.11, pitch: 0, offset: [0, 0.01, 0] },
  { key: "grenade", flip: !0, scale: 1.15, tip: 0.11, pitch: 0, offset: [0, 0.01, 0] },
  { key: "grenadeLauncher", flip: !0, scale: 0.78, tip: 0.55, pitch: 0.12, offset: [0, 0.13, 0] },
  { key: "laser", flip: !0, scale: 0.72, tip: 0.77, pitch: 0.12, offset: [0, 0.14, 0] },
];

export function createFrogGear() {
  const gear = createGearModels(),
    special = createSpecialModels();
  const models = {
    primary: createPac9Prop(0.55),
    knife: gear.melee[0],
    smoke: gear.throwable[0],
    grenade: gear.throwable[1],
    grenadeLauncher: special.grenade,
    laser: special.laser,
  };
  const root = new Group();
  root.name = "frog-gear";
  const map = {};
  for (const s of SPECS) {
    const wrap = new Group();
    wrap.name = "frog-gear-" + s.key;
    const inner = new Group();
    (inner.add(models[s.key]),
      s.flip && (inner.rotation.y = Math.PI),
      inner.scale.setScalar(s.scale),
      s.offset && inner.position.fromArray(s.offset),
      wrap.add(inner));
    const muzzle = new Object3D();
    ((muzzle.name = "muzzle"),
      muzzle.position.set(0, 0, s.tip * s.scale),
      wrap.add(muzzle));
    // 轻微外偏（约 10°）让武器不贴死在肚子上；偏太多会变成横着端枪，
    // 枪口也不再指向角色正前方。
    (wrap.rotation.set(s.pitch, -0.18, 0), (wrap.visible = !1), root.add(wrap));
    map[s.key] = { wrap, muzzle };
  }
  let current = null,
    muzzle = map.primary.muzzle;

  // slot 与主武器第一人称槽位一致：0 主武器 / 1 近战 / 2 投掷 / 3 特殊武器。
  // variant 是该槽的 0/1 变体，specialKey 为 "grenade" | "laser" | null。
  function setGear(slot, variant = 0, specialKey = null) {
    let key = null;
    if (slot === 0) key = "primary";
    else if (slot === 1) key = "knife";
    else if (slot === 2) key = variant ? "grenade" : "smoke";
    else if (slot === 3)
      key = specialKey === "laser" ? "laser" : specialKey === "grenade" ? "grenadeLauncher" : null;
    if (key === current) return;
    current = key;
    for (const k in map) map[k].wrap.visible = k === key;
    muzzle = key ? map[key].muzzle : map.primary.muzzle;
  }
  setGear(0);
  return {
    root,
    map,
    setGear,
    get muzzle() {
      return muzzle;
    },
  };
}
