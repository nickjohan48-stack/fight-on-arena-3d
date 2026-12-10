import * as THREE from 'three';
import { ATTACKS } from '../combat.js';

// -----------------------------------------------------------------------------
// Fighter model: a jointed paper-doll rig built from simple shapes, plus the
// animation that turns a Fighter's state into a pose.
//
// Axis cheat-sheet (the character faces local +z):
//   shoulder/hip rotation.x NEGATIVE -> limb swings FORWARD
//   knee/elbow  rotation.x POSITIVE for knees (bend back), NEGATIVE for elbows (bend up)
//   spine rotation.x POSITIVE -> leans FORWARD
// Limb "A" is on the +x side, limb "B" on the -x side.
// -----------------------------------------------------------------------------

const KEYS = [
  'hipsY', 'hipsRx', 'hipsRy', 'hipsRz', 'spX', 'spY', 'spZ', 'hdX', 'hdY',
  'aAx', 'aAz', 'eAx', 'aBx', 'aBz', 'eBx',
  'tAx', 'tAz', 'kAx', 'tBx', 'tBz', 'kBx'
];

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// The default fighting stance.
const GUARD = {
  hipsY: 0.97, hipsRx: 0, hipsRy: 0.28, hipsRz: 0,
  spX: 0.08, spY: -0.2, spZ: 0, hdX: -0.05, hdY: 0,
  aAx: -1.0, aAz: 0.12, eAx: -1.5,
  aBx: -0.85, aBz: -0.12, eBx: -1.7,
  tAx: -0.32, tAz: 0.08, kAx: 0.35,
  tBx: 0.28, tBz: -0.08, kBx: 0.3
};

function pose(overrides) { return { ...GUARD, ...overrides }; }

// Attack poses: "wind" is the wind-up, "hit" the extended strike.
const ATTACK_POSES = {
  light0: { // jab with arm A
    wind: pose({ aAx: -0.6, eAx: -2.2, spY: -0.05 }),
    hit: pose({ aAx: -1.5, aAz: 0.02, eAx: -0.08, spY: -0.45, hipsRy: 0.05, spX: 0.15 })
  },
  light1: { // cross with arm B
    wind: pose({ aBx: -0.55, eBx: -2.3, spY: -0.4 }),
    hit: pose({ aBx: -1.55, aBz: -0.02, eBx: -0.05, spY: 0.4, hipsRy: 0.55, spX: 0.18, tAx: -0.5, kAx: 0.5 })
  },
  light2: { // wide hook with arm A
    wind: pose({ aAx: -0.3, aAz: 1.35, eAx: -1.3, spY: -0.7 }),
    hit: pose({ aAx: -1.35, aAz: -0.1, eAx: -1.25, spY: 0.55, hipsRy: 0.5, spX: 0.1 })
  },
  heavy: { // roundhouse kick with leg B
    wind: pose({
      tBx: -0.85, tBz: -0.35, kBx: 1.9, hipsRy: 0.9, spY: -0.1, spX: 0.05, hipsY: 1.0,
      tAx: 0, kAx: 0.05, aAx: -1.1, aBx: -1.0
    }),
    hit: pose({
      tBx: -1.5, tBz: -0.55, kBx: 0.15, hipsRy: -0.6, spX: -0.28, spY: 0.3, hipsY: 1.0,
      tAx: 0, kAx: 0.05, aAx: -1.2, aAz: 0.9, aBx: -0.4, aBz: -0.9, eAx: -0.6, eBx: -0.6
    })
  },
  special: { // double palm strike
    wind: pose({
      aAx: 0.15, eAx: -1.9, aBx: 0.15, eBx: -1.9, spX: 0.3, hipsY: 0.85,
      tAx: -0.5, kAx: 0.8, tBx: 0.5, kBx: 0.5, hipsRy: 0.1, spY: 0
    }),
    hit: pose({
      aAx: -1.55, aAz: 0.15, eAx: -0.05, aBx: -1.55, aBz: -0.15, eBx: -0.05,
      spX: 0.5, hdX: 0.2, hipsY: 0.84, tAx: -0.95, kAx: 0.65, tBx: 0.65, kBx: 0.1, hipsRy: 0, spY: 0
    })
  }
};

const BLOCK = pose({
  aAx: -1.3, aAz: -0.55, eAx: -1.95, aBx: -1.35, aBz: 0.55, eBx: -1.95,
  spX: 0.22, hipsY: 0.88, tAx: -0.35, kAx: 0.5, tBx: 0.3, kBx: 0.5, hdX: 0.08
});
const HURT = pose({
  spX: -0.38, hdX: -0.38, aAx: 0.3, aAz: 0.55, eAx: -0.4, aBx: 0.3, aBz: -0.55, eBx: -0.4,
  tAx: -0.2, kAx: 0.4, tBx: 0.2, kBx: 0.4, hipsY: 0.95
});
const AIR = pose({
  tAx: -0.95, kAx: 1.3, tBx: -0.3, kBx: 0.95, aAx: -1.3, aAz: 0.35, eAx: -0.9, aBx: -1.3, aBz: -0.35, eBx: -0.9, spX: 0.1
});
const KO = pose({
  aAx: -0.2, aAz: 0.9, eAx: -0.2, aBx: -0.2, aBz: -0.9, eBx: -0.2,
  tAx: -0.1, tAz: 0.25, kAx: 0.2, tBx: 0.1, tBz: -0.25, kBx: 0.2, hdX: -0.2, spX: 0, hipsRy: 0, spY: 0
});
const VICTORY = pose({
  aAx: -2.9, aAz: 0.3, eAx: -0.35, aBx: -2.9, aBz: -0.3, eBx: -0.35,
  spX: -0.1, hdX: -0.2, tAx: -0.1, kAx: 0.15, tBx: 0.1, kBx: 0.15, hipsRy: 0, spY: 0
});

function mixPose(base, wAmt, wind, hAmt, hit) {
  const out = {};
  for (const k of KEYS) out[k] = base[k] + (wind[k] - base[k]) * wAmt + (hit[k] - base[k]) * hAmt;
  return out;
}

// ---------------------------------------------------------------------------
// Building the rig
// ---------------------------------------------------------------------------

function std(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.25, ...options });
}

function mesh(geometry, material, shadow = true) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = shadow;
  return m;
}

export function createFighterModel(style) {
  const { body, accent, dark, skin, variant } = style;
  const bodyMat = std(body);
  const darkMat = std(dark, { roughness: 0.6 });
  const skinMat = std(skin, { roughness: 0.55, metalness: 0.05 });
  const accentMat = std(accent, { emissive: accent, emissiveIntensity: 0.55, roughness: 0.3 });
  const visorMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(1.6), toneMapped: false });

  const root = new THREE.Group();
  const visual = new THREE.Group();
  root.add(visual);
  const scale = style.scale ?? (variant === 'rival' ? 1.06 : 1);
  visual.scale.setScalar(scale);

  const hips = new THREE.Group(); hips.position.y = 0.98; visual.add(hips);
  hips.add(mesh(new THREE.BoxGeometry(0.58, 0.26, 0.34), darkMat));
  const belt = mesh(new THREE.BoxGeometry(0.62, 0.07, 0.38), accentMat, false);
  belt.position.y = 0.13; hips.add(belt);

  const spine = new THREE.Group(); spine.position.y = 0.14; hips.add(spine);
  const torso = mesh(new THREE.CapsuleGeometry(0.29, 0.34, 6, 14), bodyMat);
  torso.position.y = 0.42; torso.scale.set(1.12, 1, 0.8); spine.add(torso);
  const chest = mesh(new THREE.BoxGeometry(0.5, 0.2, 0.1), accentMat, false);
  chest.position.set(0, 0.56, 0.23); spine.add(chest);
  const neck = mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.12, 8), skinMat, false);
  neck.position.y = 0.88; spine.add(neck);

  // Head.
  const head = new THREE.Group(); head.position.y = 0.95; spine.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.25, 20, 16), skinMat);
  skull.position.y = 0.18; head.add(skull);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.06), visorMat);
  visor.position.set(0, 0.2, 0.22); head.add(visor);
  const cap = mesh(new THREE.SphereGeometry(0.265, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), darkMat);
  cap.position.y = 0.19; head.add(cap);

  const wobble = []; // parts that trail behind when moving

  if (variant === 'hero' || variant === 'bandit') {
    // Spiky hair tufts (hero only) and a flowing scarf.
    for (let i = 0; variant === 'hero' && i < 5; i += 1) {
      const tuft = mesh(new THREE.ConeGeometry(0.07, 0.22, 5), accentMat, false);
      tuft.position.set((i - 2) * 0.1, 0.43, -0.04 - Math.abs(i - 2) * 0.02);
      tuft.rotation.z = (i - 2) * -0.25; tuft.rotation.x = -0.3;
      head.add(tuft);
    }
    const pack = mesh(new THREE.BoxGeometry(0.34, 0.4, 0.12), darkMat);
    pack.position.set(0, 0.5, -0.24); spine.add(pack);
    let parent = spine; let py = 0.84; let pz = -0.12;
    for (let i = 0; i < 5; i += 1) {
      const seg = new THREE.Group(); seg.position.set(0, py, pz); parent.add(seg);
      const cloth = mesh(new THREE.BoxGeometry(0.2 - i * 0.015, 0.05, 0.2), accentMat, false);
      cloth.position.z = -0.1; seg.add(cloth);
      wobble.push({ seg, i }); parent = seg; py = 0; pz = -0.2;
    }
  } else {
    // Horns, shoulder spikes and back fins.
    for (const s of [-1, 1]) {
      const horn = mesh(new THREE.ConeGeometry(0.07, 0.34, 6), accentMat, false);
      horn.position.set(s * 0.17, 0.4, 0.0); horn.rotation.z = -s * 0.5; horn.rotation.x = -0.2; head.add(horn);
      const fin = mesh(new THREE.ConeGeometry(0.1, 0.55, 4), accentMat, false);
      fin.position.set(s * 0.18, 0.72, -0.26); fin.rotation.x = -0.9; fin.rotation.z = s * 0.3; spine.add(fin);
    }
    const plate = mesh(new THREE.BoxGeometry(0.62, 0.3, 0.12), darkMat);
    plate.position.set(0, 0.62, -0.22); spine.add(plate);
    for (let i = 0; i < 3; i += 1) {
      const tail = new THREE.Group(); tail.position.set(0, 0.2 + i * 0.12, -0.24); spine.add(tail);
      const spikeMesh = mesh(new THREE.ConeGeometry(0.06, 0.4, 4), accentMat, false);
      spikeMesh.rotation.x = -Math.PI / 2 - 0.2; spikeMesh.position.z = -0.2; tail.add(spikeMesh);
      wobble.push({ seg: tail, i: i + 2 });
    }
  }

  // Arms (index 0 = A on +x side, 1 = B on -x side).
  const shoulders = []; const elbows = [];
  for (const side of [1, -1]) {
    const shoulder = new THREE.Group(); shoulder.position.set(side * 0.43, 0.74, 0); spine.add(shoulder);
    const cap2 = mesh(new THREE.SphereGeometry(variant === 'rival' ? 0.2 : 0.16, 14, 12), accentMat);
    shoulder.add(cap2);
    if (variant === 'rival') {
      const spike = mesh(new THREE.ConeGeometry(0.07, 0.26, 5), accentMat, false);
      spike.position.set(side * 0.1, 0.16, 0); spike.rotation.z = -side * 0.7; shoulder.add(spike);
    }
    const upper = mesh(new THREE.CapsuleGeometry(0.1, 0.2, 5, 10), bodyMat);
    upper.position.y = -0.18; shoulder.add(upper);
    const elbow = new THREE.Group(); elbow.position.y = -0.36; shoulder.add(elbow);
    const fore = mesh(new THREE.CapsuleGeometry(0.09, 0.2, 5, 10), skinMat);
    fore.position.y = -0.17; elbow.add(fore);
    const glove = mesh(new THREE.SphereGeometry(0.15, 14, 12), accentMat);
    glove.position.set(0, -0.4, 0.02); elbow.add(glove);
    const wrist = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 10), darkMat, false);
    wrist.position.y = -0.32; elbow.add(wrist);
    shoulders.push(shoulder); elbows.push(elbow);
  }

  // Legs.
  const thighs = []; const knees = [];
  for (const side of [1, -1]) {
    const thigh = new THREE.Group(); thigh.position.set(side * 0.2, -0.02, 0); hips.add(thigh);
    const upper = mesh(new THREE.CapsuleGeometry(0.13, 0.26, 5, 10), darkMat);
    upper.position.y = -0.22; thigh.add(upper);
    const knee = new THREE.Group(); knee.position.y = -0.44; thigh.add(knee);
    const shin = mesh(new THREE.CapsuleGeometry(0.105, 0.24, 5, 10), bodyMat);
    shin.position.y = -0.22; knee.add(shin);
    const boot = mesh(new THREE.BoxGeometry(0.25, 0.15, 0.42), accentMat);
    boot.position.set(0, -0.48, 0.07); knee.add(boot);
    const kneePad = mesh(new THREE.SphereGeometry(0.115, 10, 8), accentMat, false);
    kneePad.position.set(0, 0.0, 0.07); knee.add(kneePad);
    thighs.push(thigh); knees.push(knee);
  }

  // Ground marker and blob shadow live outside the rig so they stay on the floor.
  const ground = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.78, 40),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(1.5), transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ground.add(ring);
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(0.7, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.025; ground.add(blob);

  // Hit-flash support: remember each material's resting emissive values.
  const flashMats = [bodyMat, darkMat, skinMat].map((m) => ({
    m, color: m.emissive.clone(), intensity: m.emissiveIntensity
  }));

  const cur = { ...GUARD };
  const state = { walkPhase: 0, koT: 0, flash: 0, victory: false, lastAttack: null, leanX: 0, leanZ: 0 };

  function targetPose(f, t) {
    let target;
    let rate = 14;
    const breathe = Math.sin(t * 2.1);

    if (f.dead) {
      target = KO; rate = 12;
    } else if (state.victory) {
      target = { ...VICTORY, hipsY: 0.98 }; rate = 10;
    } else if (f.hitstun > 0 && !f.attack) {
      target = HURT; rate = 30;
    } else if (f.attack) {
      const def = ATTACKS[f.attack.kind];
      const p = clamp01(f.attack.t / def.duration);
      const wAmt = smooth(0, 0.3, p) * (1 - smooth(0.3, 0.44, p));
      const hAmt = smooth(0.3, 0.44, p) * (1 - smooth(0.66, 0.97, p));
      const key = f.attack.kind === 'light' ? `light${f.attack.step}` : f.attack.kind;
      const set = ATTACK_POSES[key];
      target = mixPose(GUARD, wAmt, set.wind, hAmt, set.hit);
      rate = 34;
    } else if (f.blocking) {
      target = BLOCK; rate = 22;
    } else if (!f.grounded) {
      target = AIR; rate = 16;
    } else {
      target = { ...GUARD };
      const s = f.speed;
      target.spX += breathe * 0.02;
      target.aAx += breathe * 0.03; target.aBx -= breathe * 0.03;
      target.hipsY += breathe * 0.01;
      if (s > 0.05) {
        const sw = Math.sin(state.walkPhase);
        target.tAx += sw * 0.6 * s; target.tBx -= sw * 0.6 * s;
        target.kAx += Math.max(0, Math.sin(state.walkPhase + 1.3)) * 0.9 * s;
        target.kBx += Math.max(0, Math.sin(state.walkPhase + 1.3 + Math.PI)) * 0.9 * s;
        target.hipsY -= Math.abs(sw) * 0.03 * s;
        target.aAx += Math.sin(state.walkPhase + Math.PI) * 0.06 * s;
      }
      if (f.sprinting) {
        target.spX += 0.32; target.hdX -= 0.15;
        target.aAx = -0.35 + Math.sin(state.walkPhase) * 0.7; target.aBx = -0.35 - Math.sin(state.walkPhase) * 0.7;
        target.eAx = -1.3; target.eBx = -1.3;
        target.tAx += Math.sin(state.walkPhase) * 0.35; target.tBx -= Math.sin(state.walkPhase) * 0.35;
      }
      if (f.dashTimer > 0) {
        target.tAx = -0.9; target.kAx = 0.6; target.tBx = 0.8; target.kBx = 0.9;
        target.spX += 0.25;
      }
    }
    return { target, rate };
  }

  function update(dt, t, f) {
    state.walkPhase += dt * (3 + f.speed * 7) * (f.sprinting ? 1.5 : 1);

    // Lean toward the direction of travel (converted to the fighter's own axes).
    const dirX = f.dashTimer > 0 ? f.dashX : f.moveX;
    const dirZ = f.dashTimer > 0 ? f.dashZ : f.moveZ;
    const amount = f.dashTimer > 0 ? 1 : f.speed * 0.45;
    const lx = dirX * Math.cos(f.facing) - dirZ * Math.sin(f.facing);
    const lz = dirX * Math.sin(f.facing) + dirZ * Math.cos(f.facing);
    const leanK = 1 - Math.exp(-10 * dt);
    state.leanX += ((-lx * 0.3 * amount) - state.leanX) * leanK;
    state.leanZ += ((lz * 0.28 * amount) - state.leanZ) * leanK;

    const { target, rate } = targetPose(f, t);
    const k = 1 - Math.exp(-rate * dt);
    for (const key of KEYS) cur[key] += (target[key] - cur[key]) * k;

    hips.position.y = cur.hipsY;
    hips.rotation.set(cur.hipsRx + state.leanZ, cur.hipsRy, cur.hipsRz + state.leanX);
    spine.rotation.set(cur.spX, cur.spY, cur.spZ);
    head.rotation.set(cur.hdX, cur.hdY, 0);
    shoulders[0].rotation.set(cur.aAx, 0, cur.aAz); elbows[0].rotation.x = cur.eAx;
    shoulders[1].rotation.set(cur.aBx, 0, cur.aBz); elbows[1].rotation.x = cur.eBx;
    thighs[0].rotation.set(cur.tAx, 0, cur.tAz); knees[0].rotation.x = cur.kAx;
    thighs[1].rotation.set(cur.tBx, 0, cur.tBz); knees[1].rotation.x = cur.kBx;

    // Falling over when knocked out; victory hop.
    state.koT = f.dead ? Math.min(1, state.koT + dt / 0.55) : Math.max(0, state.koT - dt * 4);
    const fall = state.koT * state.koT * (3 - 2 * state.koT);
    visual.rotation.x = -fall * (Math.PI / 2 - 0.12);
    visual.position.y = fall * 0.3 + (state.victory && !f.dead ? Math.abs(Math.sin(t * 5)) * 0.14 : 0);

    // Trailing cloth and spikes.
    wobble.forEach(({ seg, i }) => {
      seg.rotation.x = -0.35 - i * 0.1 - f.speed * 0.35 + Math.sin(t * 6 - i * 0.8) * (0.07 + f.speed * 0.1);
    });

    // Glow grows as the special meter fills.
    const ready = f.energy >= ATTACKS.special.energyCost;
    accentMat.emissiveIntensity = 0.45 + (f.energy / 100) * 0.5 + (ready ? 0.35 + Math.sin(t * 9) * 0.25 : 0);

    // Hit flash.
    state.flash = Math.max(0, state.flash - dt * 7);
    flashMats.forEach(({ m, color, intensity }) => {
      if (state.flash > 0) { m.emissive.setRGB(1, 1, 1); m.emissiveIntensity = state.flash * 1.4; }
      else { m.emissive.copy(color); m.emissiveIntensity = intensity; }
    });
    // Blink while briefly invulnerable after a hit.
    visual.visible = !(f.invuln > 0 && f.hitstun > 0 && Math.floor(t * 30) % 2 === 0 && !f.dead);

    // Place the model.
    root.position.set(f.x, f.y, f.z);
    root.rotation.y = f.facing;
    const floor = f.floor ?? 0;
    ground.position.set(f.x, floor, f.z);
    const height = Math.min(1, Math.max(0, f.y - floor) / 1.6);
    blob.scale.setScalar(1 - height * 0.45);
    blob.material.opacity = 0.4 - height * 0.2;
    ring.rotation.z += dt * 0.8;
  }

  return {
    root, ground, ring, update,
    flash(v = 1) { state.flash = v; },
    setVictory(v) { state.victory = v; },
    reset() {
      Object.assign(cur, GUARD);
      state.koT = 0; state.flash = 0; state.victory = false;
      visual.rotation.x = 0; visual.position.y = 0; visual.visible = true;
    }
  };
}

export const FIGHTER_STYLES = {
  bandit: { body: 0x6a4a30, dark: 0x1c1511, skin: 0xd9b99a, accent: 0xff9b3d, variant: 'bandit' },
  brute: { body: 0x5b2b2b, dark: 0x180e0e, skin: 0xc9a58f, accent: 0xff6a3d, variant: 'rival', scale: 1.32 },
  warden: { body: 0x2f2a55, dark: 0x0e0b1c, skin: 0xb9b3d4, accent: 0xb78bff, variant: 'rival', scale: 1.6 },
  kai: { body: 0x1f5a73, dark: 0x0f1c2c, skin: 0xd6dde6, accent: 0x35e4e8, variant: 'hero' },
  vex: { body: 0x7a2c4d, dark: 0x1a0f1c, skin: 0xcdb7bd, accent: 0xff527e, variant: 'rival' }
};
