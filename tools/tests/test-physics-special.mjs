// 物理碰撞防穿模 + 特殊武器系统单元测试。
import assert from "node:assert/strict";
import { Vector3 } from "../../src/vendor/three-r180.js";
import { createPhysics } from "../../src/world/physics.js";
import {
  buildGrenadeLauncher,
  buildLaserCannon,
  createSpecialSystem,
} from "../../src/weapons/special-weapons.js";

// 1) 物理抬腿高度、护栏防翻越、圆体推离与两岸导航测试
const phys = createPhysics({});
// 0.16 m 低台面（店铺门槛/集市台面）可直接迈上
phys.addBox([0, 0, 0], [3, 0.16, 3], { surface: "stone_paving" });
// 0.62 m 运河石矮墙（原 u1=0.72 会直接跨过去掉河里，现必须挡住）
phys.addBox([5, 0, -2], [5.4, 0.62, 2], { surface: "stone_wall" });
phys.build();

// 迈上 0.16m 低台阶
const pStep = new Vector3(-0.6, 0, 1.5);
const vStep = new Vector3(4, 0, 0);
phys.moveCapsule(pStep, vStep, 0.25, 0.32, 1.8, true);
assert.ok(pStep.x > 0.1 && Math.abs(pStep.y - 0.16) < 0.02, `应顺利迈上 0.16m 台阶，实测 (${pStep.x}, ${pStep.y})`);

// 撞上 0.62m 河岸石矮墙：必须被挡住，绝不能穿过去掉进河里
const pWall = new Vector3(4.5, 0, 0);
const vWall = new Vector3(6, 0, 0);
const resWall = phys.moveCapsule(pWall, vWall, 0.25, 0.32, 1.8, true);
assert.equal(resWall.hitWall, true);
assert.ok(pWall.x <= 5.0 - 0.31, `0.62m 河岸矮墙必须挡住玩家，实测 x=${pWall.x}`);

// resolveCircle：AI/友军/敌人即使被挤进墙体也必须推回墙外
const aiPos = new Vector3(5.15, 0, 0);
const pushed = phys.resolveCircle(aiPos, 0.44, 1.75);
assert.equal(pushed, true);
assert.ok(aiPos.x <= 5.0 - 0.43 || aiPos.x >= 5.4 + 0.43, `AI 必须被推出墙体外，实测 x=${aiPos.x}`);

// 导航网格：运河水域不可走，西岸与东岸均可走
assert.equal(phys.nav.isWalkable(23.0, 0), false, "运河中心水域不得可走");
assert.equal(phys.nav.isWalkable(-5.0, 4.0), true, "西岸街面应可走");
assert.equal(phys.nav.isWalkable(34.0, 4.0), true, "东岸驳岸应纳入可走网格");

// 2) 特殊装备模型结构、护盾视角逻辑、冷却与激光贯穿判定测试
const gl = buildGrenadeLauncher();
assert.ok(gl.userData.drum, "榴弹炮必须包含可旋转 6 发弹巢");
assert.equal(gl.userData.muzzle.length, 3);

const ls = buildLaserCannon();
assert.ok(ls.userData.core && ls.userData.ringA && ls.userData.ringB, "激光炮必须包含晶核与双陀螺环");

const events = [];
const added = [];
const spawnLog = [];
const enemyHits = [];
const mockEnemies = [
  {
    alive: true,
    pos: new Vector3(0, 0, -10),
    damage(d) {
      enemyHits.push({ id: 1, d });
      return false;
    },
  },
  {
    alive: true,
    pos: new Vector3(0, 0, -20),
    damage(d) {
      enemyHits.push({ id: 2, d });
      return true;
    },
  },
];
const ctx = {
  scene: { add(...objs) { added.push(...objs); } },
  player: { alive: true, view: 0, pos: new Vector3(0, 0, 0), addRecoil() {}, addShake() {} },
  physics: { raycast: () => null },
  enemies: { list: mockEnemies },
  combat: {
    playerShot(o, d) {
      mockEnemies[0].damage(95);
      return { enemy: mockEnemies[0], point: new Vector3(0, 1, -10), normal: new Vector3(0, 0, 1) };
    },
  },
  events: { emit(name, payload) { events.push({ name, payload }); } },
};
const proj = {
  spawn(kind, p, d, opts) {
    spawnLog.push({ kind, p, d, opts });
  },
};

const sp = createSpecialSystem(ctx, proj);
sp.grant("armor");
const shield = added.find((o) => o && o.name === "special-armor-shield");
assert.ok(shield);
// 第一人称（view=0）严禁把护盾糊在眼球上；第三人称（view=1）才环绕显示
sp.update(0.016);
assert.equal(shield.visible, false, "第一人称下护盾不得挡视野");
ctx.player.view = 1;
sp.update(0.016);
assert.equal(shield.visible, true, "第三人称下护盾应环绕角色显示");
const dmgOut = sp.absorb(40);
assert.ok(dmgOut < 15 && sp.armorHp < 100, "护甲应吸收伤害并触发护盾减伤");
assert.ok(events.some((e) => e.name === "special:armorHit"));

// 激光炮贯穿 2 个敌人 + 冷却节流
sp.grant("laser");
assert.equal(sp.fire(new Vector3(0, 1.2, 0), new Vector3(0, 0, -1), new Vector3(0.2, 1.1, -0.6)), true);
assert.equal(enemyHits.length, 2, "激光炮应穿透命中沿线两个敌人");
assert.equal(sp.fire(new Vector3(0, 1.2, 0), new Vector3(0, 0, -1)), false, "激光炮冷却期内不得连发");
sp.update(0.5);
assert.equal(sp.fire(new Vector3(0, 1.2, 0), new Vector3(0, 0, -1)), true, "冷却结束后应可再次发射");

// 榴弹炮发射 40mm 弹丸
sp.grant("grenade");
sp.update(0.6);
assert.equal(sp.fire(new Vector3(0, 1.2, 0), new Vector3(0, 0, -1)), true);
assert.equal(spawnLog.length, 1);
assert.equal(spawnLog[0].kind, "shell");

console.log("[test-physics-special] 通过：防翻越/防穿墙/两岸导航 + 特殊装备模型、贯穿激光与第三人称护盾");
