// Third-person orbit camera with lock-on and terrain collision.
// Plain maths (no THREE), so it can be tested on its own.
// Convention: yaw 0 looks toward +z, like a fighter's facing.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const PITCH_MIN = -0.2;
export const PITCH_MAX = 1.15;

export function createCameraRig() {
  return { yaw: Math.PI, pitch: 0.38, distance: 6.2, targetDistance: 6.2, pos: { x: 0, y: 5, z: -6 }, look: { x: 0, y: 2, z: 0 } };
}

export function orbit(rig, dx, dy, sensitivity = 0.0026) {
  rig.yaw = wrap(rig.yaw - dx * sensitivity);
  rig.pitch = clamp(rig.pitch + dy * sensitivity, PITCH_MIN, PITCH_MAX);
}

// Moves the camera toward where it should be. Returns nothing; read rig.pos / rig.look.
export function updateRig(rig, dt, { target, lockTarget = null, heightAt, sprinting = false, fightAmount = 0 }) {
  const eye = { x: target.x, y: target.y + 1.7, z: target.z };

  if (lockTarget) {
    // Swing round behind the player so both fighters stay in view.
    const desired = Math.atan2(lockTarget.x - target.x, lockTarget.z - target.z);
    const diff = wrap(desired - rig.yaw);
    rig.yaw = wrap(rig.yaw + diff * (1 - Math.exp(-6 * dt)));
    rig.pitch += (0.3 - rig.pitch) * (1 - Math.exp(-3 * dt));
    const span = Math.hypot(lockTarget.x - target.x, lockTarget.z - target.z);
    rig.targetDistance = clamp(5.4 + span * 0.35, 5.4, 10);
  } else {
    rig.targetDistance = (sprinting ? 7.0 : 6.2) + fightAmount * 1.2;
  }
  rig.distance += (rig.targetDistance - rig.distance) * (1 - Math.exp(-4 * dt));

  const cp = Math.cos(rig.pitch); const sp = Math.sin(rig.pitch);
  const fx = Math.sin(rig.yaw) * cp; const fz = Math.cos(rig.yaw) * cp;
  // Direction from the eye back to the camera.
  const bx = -fx; const by = sp; const bz = -fz;

  // Pull the camera in if terrain is in the way (walk the ray from the eye outward).
  let allowed = rig.distance;
  const steps = 10;
  for (let i = 1; i <= steps; i += 1) {
    const d = (rig.distance * i) / steps;
    const px = eye.x + bx * d; const py = eye.y + by * d; const pz = eye.z + bz * d;
    if (py < heightAt(px, pz) + 0.55) { allowed = Math.max(1.3, d - rig.distance / steps); break; }
  }
  let x = eye.x + bx * allowed; let y = eye.y + by * allowed; let z = eye.z + bz * allowed;
  y = Math.max(y, heightAt(x, z) + 0.6);

  const k = 1 - Math.exp(-14 * dt);
  rig.pos.x += (x - rig.pos.x) * k; rig.pos.y += (y - rig.pos.y) * k; rig.pos.z += (z - rig.pos.z) * k;

  // Look slightly ahead of the player, or between player and the locked enemy.
  const lookX = lockTarget ? eye.x + (lockTarget.x - eye.x) * 0.4 : eye.x + fx * 1.5;
  const lookY = lockTarget ? eye.y + ((lockTarget.y + 1.4) - eye.y) * 0.4 - 0.2 : eye.y - 0.3;
  const lookZ = lockTarget ? eye.z + (lockTarget.z - eye.z) * 0.4 : eye.z + fz * 1.5;
  const lk = 1 - Math.exp(-12 * dt);
  rig.look.x += (lookX - rig.look.x) * lk; rig.look.y += (lookY - rig.look.y) * lk; rig.look.z += (lookZ - rig.look.z) * lk;
}

// World-space direction for "forward" and "right" from the current camera yaw.
export function cameraAxes(yaw) {
  return {
    forward: { x: Math.sin(yaw), z: Math.cos(yaw) },
    right: { x: -Math.cos(yaw), z: Math.sin(yaw) }
  };
}

// Turns stick/WASD input (moveX right, moveZ down-screen) into a world movement vector.
export function worldMove(yaw, moveX, moveZ) {
  const { forward, right } = cameraAxes(yaw);
  return { x: forward.x * -moveZ + right.x * moveX, z: forward.z * -moveZ + right.z * moveX };
}

// Picks the best enemy to lock on to: close, and preferably in front of the camera.
export function pickLockTarget(player, yaw, candidates, maxRange = 22, exclude = null) {
  const { forward } = cameraAxes(yaw);
  let best = null; let bestScore = Infinity;
  for (const c of candidates) {
    if (c === exclude) continue;
    const dx = c.x - player.x; const dz = c.z - player.z;
    const d = Math.hypot(dx, dz);
    if (d > maxRange || d < 0.001) continue;
    const dot = (dx * forward.x + dz * forward.z) / d;
    const score = d * (2 - dot); // nearer and more centred is better
    if (score < bestScore) { bestScore = score; best = c; }
  }
  return best;
}
