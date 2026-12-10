import test from 'node:test';
import assert from 'node:assert/strict';
import { createCameraRig, orbit, updateRig, worldMove, cameraAxes, pickLockTarget, PITCH_MIN, PITCH_MAX } from '../src/openworld/cameraRig.js';

const flat = () => 0;
const settle = (rig, opts, secs = 3) => { for (let t = 0; t < secs; t += 1 / 60) updateRig(rig, 1 / 60, opts); };

test('mouse movement turns and tilts the camera, and pitch is clamped', () => {
  const rig = createCameraRig();
  const yaw0 = rig.yaw;
  orbit(rig, 100, 0);
  assert.notEqual(rig.yaw, yaw0);
  orbit(rig, 0, 100000);
  assert.equal(rig.pitch, PITCH_MAX);
  orbit(rig, 0, -100000);
  assert.equal(rig.pitch, PITCH_MIN);
});

test('the camera follows the player at about the set distance', () => {
  const rig = createCameraRig();
  settle(rig, { target: { x: 10, y: 0, z: 5 }, heightAt: flat });
  const d = Math.hypot(rig.pos.x - 10, rig.pos.z - 5, rig.pos.y - 1.7);
  assert.ok(Math.abs(d - 6.2) < 0.5, `distance ${d.toFixed(2)}`);
  assert.ok(Math.abs(rig.look.x - 10) < 3 && Math.abs(rig.look.z - 5) < 3);
});

test('the camera never goes under the terrain, even behind a hill', () => {
  const rig = createCameraRig();
  rig.yaw = 0; // camera ends up on the -z side of the player
  const hill = (x, z) => (z < -2 ? 8 : 0); // a wall of ground behind the player
  settle(rig, { target: { x: 0, y: 0, z: 0 }, heightAt: hill });
  assert.ok(rig.pos.y >= hill(rig.pos.x, rig.pos.z) + 0.5, `camera y ${rig.pos.y} vs ground ${hill(rig.pos.x, rig.pos.z)}`);
  assert.ok(Math.hypot(rig.pos.x, rig.pos.z) < 6.2, 'the camera should have moved closer');
});

test('lock-on swings the camera behind the player toward the enemy', () => {
  const rig = createCameraRig();
  rig.yaw = Math.PI;
  const enemy = { x: 10, y: 0, z: 0 };
  settle(rig, { target: { x: 0, y: 0, z: 0 }, lockTarget: enemy, heightAt: flat }, 4);
  const desired = Math.atan2(10, 0);
  const diff = Math.abs(Math.atan2(Math.sin(rig.yaw - desired), Math.cos(rig.yaw - desired)));
  assert.ok(diff < 0.05, `yaw is ${diff.toFixed(3)} rad from the enemy direction`);
  assert.ok(rig.pos.x < 0, 'the camera is on the far side of the player from the enemy');
});

test('WASD becomes camera-relative world movement', () => {
  // yaw 0: the camera looks toward +z, so W (moveZ -1) walks +z and D walks to the screen right (-x).
  let m = worldMove(0, 0, -1);
  assert.ok(Math.abs(m.x) < 1e-9 && Math.abs(m.z - 1) < 1e-9);
  m = worldMove(0, 1, 0);
  assert.ok(Math.abs(m.x + 1) < 1e-9 && Math.abs(m.z) < 1e-9);
  // Whatever the yaw, "forward" is exactly where the camera looks and "right" is 90 degrees from it.
  for (const yaw of [0.7, 2.1, -1.4, 3]) {
    const { forward, right } = cameraAxes(yaw);
    assert.ok(Math.abs(forward.x * right.x + forward.z * right.z) < 1e-9);
    assert.ok(Math.abs(Math.hypot(forward.x, forward.z) - 1) < 1e-9);
  }
});

test('lock-on prefers close enemies in front of the camera and ignores far ones', () => {
  const player = { x: 0, z: 0 };
  const infront = { x: 0, z: 8 }; const behind = { x: 0, z: -6 }; const far = { x: 0, z: 40 };
  assert.equal(pickLockTarget(player, 0, [behind, infront, far]), infront);
  assert.equal(pickLockTarget(player, 0, [far]), null);
  assert.equal(pickLockTarget(player, 0, [infront, behind], 22, infront), behind, 'cycling skips the current target');
  assert.equal(pickLockTarget(player, 0, []), null);
});
