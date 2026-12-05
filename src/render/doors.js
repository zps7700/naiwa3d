// 门窗交互：F 开/关最近的门，G 开/关最近的窗。
// 默认状态：门开、窗关（窗关着才有可开的动作）。
// 门扇绕铰链 Group 的 Y 轴旋转，角度在 open / closed 之间缓动，不做瞬移。

const REACH = 3.6; // 交互距离（米）
const SWING = 6.5; // 缓动速度

export function createDoorControls(context) {
  let doors = [],
    windows = [],
    ready = false,
    tries = 0,
    prompt = false;
  const scene = context.scene,
    camera = context.camera,
    input = context.input,
    tmp = camera.position.clone(); // 必须是 Vector3：getWorldPosition 会调 setFromMatrixPosition

  // 关卡是异步建起来的，先试几帧再认定"没有门窗"
  function collect() {
    doors.length = 0;
    windows.length = 0;
    scene.traverse((o) => {
      const ud = o.userData;
      if (ud && ud.door) doors.push(ud.door);
      else if (ud && ud.window) windows.push(ud.window);
    });
    ready = doors.length + windows.length > 0;
    // 门默认开着
    for (const d of doors) {
      d.angle = d.open;
      d.target = d.open;
      if (d.setAngle) d.setAngle(d.angle);
      else d.root.rotation.y = d.yaw + d.open;
    }
    for (const w of windows) {
      w.root.rotation.y = w.yaw + w.closed;
      w.angle = w.closed;
      w.target = w.closed;
    }
  }

  // 最近的一个：距离相机（≈眼睛位置）平面距离 + 高度不差太多
  function pick(list, maxD) {
    let best = null,
      bd = maxD * maxD;
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      r.root.getWorldPosition(tmp);
      const dx = tmp.x - camera.position.x,
        dz = tmp.z - camera.position.z,
        dy = tmp.y + r.h * 0.5 - camera.position.y,
        d = dx * dx + dz * dz + dy * dy * 0.35;
      if (d < bd) {
        bd = d;
        best = r;
      }
    }
    return best;
  }

  function nudge(r) {
    if (!r) return;
    // target 是"下一步要去的位置"：在 open / closed 之间切换
    const wantOpen = Math.abs(r.target - r.closed) < Math.abs(r.target - r.open);
    r.target = wantOpen ? r.open : r.closed;
  }

  function update(dt) {
    // 门不再做开关动画：门扇在初始化时已固定为"全开"（见上面"门默认开着"那段），
    // 这里直接返回，既不会有缓动，也不会每帧去扫最近的玩家距离。
    // 之前那个"站到门口就整屏卡死"就是这条链路触发的。
    return;
    if (!ready && tries++ < 240) {
      // 关卡还没建完：每帧被动等（节流到 ~60 次/秒以外的频率没有意义）
      collect();
      return;
    }
    if (!ready) return;
    const nearDoor = pick(doors, REACH),
      nearWin = pick(windows, REACH),
      show = !!nearDoor || !!nearWin;
    if (show !== prompt) {
      prompt = show;
      if (input.setPrompt) input.setPrompt(show);
    }
    if (nearDoor && input.pressed && input.pressed("KeyF")) nudge(nearDoor);
    if (nearWin && input.pressed && input.pressed("KeyG")) nudge(nearWin);

    const k = Math.min(1, dt * SWING);
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      if (Math.abs(d.angle - d.target) < 1e-4) continue;
      d.angle += (d.target - d.angle) * k;
      if (d.setAngle) d.setAngle(d.angle);
      else d.root.rotation.y = d.yaw + d.angle;
    }
    for (let i = 0; i < windows.length; i++) {
      const w = windows[i];
      if (Math.abs(w.angle - w.target) < 1e-4) continue;
      w.angle += (w.target - w.angle) * k;
      w.root.rotation.y = w.yaw + w.angle;
    }
  }

  const api = {
    update,
    get doors() {
      return doors;
    },
    get windows() {
      return windows;
    },
    toggleNearestDoor() {
      nudge(pick(doors, 12));
    },
    toggleNearestWindow() {
      nudge(pick(windows, 12));
    },
  };
  collect();
  return api;
}
