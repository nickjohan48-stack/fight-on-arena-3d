import * as THREE from 'three';

const CYAN = 0x27d7e8;
const PINK = 0xff467f;

// Small seeded random generator so the skyline looks the same every time.
function seeded(seed) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
}

// Draws a hex-grid texture on a canvas. Falls back to nothing if canvas is unavailable.
function hexGridTexture({ background, line, size = 1024, cell = 46, glowCells = 0 }) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const g = canvas.getContext('2d');
    if (!g) return null;
    g.fillStyle = background; g.fillRect(0, 0, size, size);
    const w = cell * Math.sqrt(3); const h = cell * 1.5;
    const rng = seeded(21);
    g.lineWidth = 2; g.strokeStyle = line;
    for (let row = -1; row < size / h + 1; row += 1) {
      for (let col = -1; col < size / w + 1; col += 1) {
        const cx = col * w + (row % 2 ? w / 2 : 0); const cy = row * h;
        g.beginPath();
        for (let k = 0; k < 6; k += 1) {
          const a = Math.PI / 6 + (k * Math.PI) / 3;
          const px = cx + Math.cos(a) * (cell - 2); const py = cy + Math.sin(a) * (cell - 2);
          if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.closePath(); g.stroke();
        if (glowCells && rng() < glowCells) { g.fillStyle = line; g.globalAlpha = 0.28; g.fill(); g.globalAlpha = 1; }
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  } catch (error) {
    return null;
  }
}

function glowMaterial(hex, strength = 1.6) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(strength), toneMapped: false });
  m.userData.base = new THREE.Color(hex).multiplyScalar(strength);
  return m;
}

export function createArena(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const pulsers = [];

  // Lights.
  scene.add(new THREE.HemisphereLight(0x8fb4e0, 0x0c1220, 1.5));
  const key = new THREE.DirectionalLight(0xd6f0ff, 2.8);
  key.position.set(-5, 12, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -9; key.shadow.camera.right = 9;
  key.shadow.camera.top = 9; key.shadow.camera.bottom = -9;
  key.shadow.camera.near = 1; key.shadow.camera.far = 30;
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  scene.add(key);
  const cyanLight = new THREE.PointLight(CYAN, 38, 20); cyanLight.position.set(-6, 4, -1); scene.add(cyanLight);
  const pinkLight = new THREE.PointLight(PINK, 34, 20); pinkLight.position.set(6, 4, 1); scene.add(pinkLight);

  // Outer ground.
  const outerTex = hexGridTexture({ background: '#070d19', line: '#12283a', cell: 60 });
  if (outerTex) { outerTex.wrapS = outerTex.wrapT = THREE.RepeatWrapping; outerTex.repeat.set(14, 14); }
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 160),
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: outerTex, roughness: 0.95, metalness: 0.1 })
  );
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.4; ground.receiveShadow = true; group.add(ground);

  // Fighting platform.
  const R = 7.2;
  const topTex = hexGridTexture({ background: '#111c2f', line: '#27506b', cell: 50, glowCells: 0.05 });
  const emissiveTex = hexGridTexture({ background: '#000000', line: '#1f8da3', cell: 50, glowCells: 0.05 });
  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R + 0.35, 0.5, 72),
    [
      new THREE.MeshStandardMaterial({ color: 0x131f33, metalness: 0.7, roughness: 0.35 }),
      new THREE.MeshStandardMaterial({
        color: 0xffffff, map: topTex, roughness: 0.5, metalness: 0.35,
        emissive: 0x2a9db5, emissiveMap: emissiveTex, emissiveIntensity: emissiveTex ? 0.85 : 0
      }),
      new THREE.MeshStandardMaterial({ color: 0x0c1424, metalness: 0.6, roughness: 0.5 })
    ]
  );
  platform.position.y = -0.25; platform.receiveShadow = true; platform.castShadow = false; group.add(platform);

  // Glowing rim, cyan on the left half and pink on the right half.
  const cyanRimMat = glowMaterial(CYAN, 1.8); const pinkRimMat = glowMaterial(PINK, 1.8);
  const rimA = new THREE.Mesh(new THREE.TorusGeometry(R, 0.07, 8, 96, Math.PI), cyanRimMat);
  rimA.rotation.x = Math.PI / 2; rimA.rotation.z = Math.PI / 2; rimA.position.y = 0.02; group.add(rimA);
  const rimB = new THREE.Mesh(new THREE.TorusGeometry(R, 0.07, 8, 96, Math.PI), pinkRimMat);
  rimB.rotation.x = Math.PI / 2; rimB.rotation.z = -Math.PI / 2; rimB.position.y = 0.02; group.add(rimB);
  pulsers.push({ mat: cyanRimMat, speed: 1.4, phase: 0, amp: 0.25 }, { mat: pinkRimMat, speed: 1.4, phase: 1.5, amp: 0.25 });

  // Centre emblem.
  const emblemMat = glowMaterial(0x49b6cf, 1.2);
  const emblemRing = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.035, 6, 64), emblemMat);
  emblemRing.rotation.x = Math.PI / 2; emblemRing.position.y = 0.015; group.add(emblemRing);
  const emblemRing2 = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.02, 6, 96), glowMaterial(0x2f5f7a, 1.1));
  emblemRing2.rotation.x = Math.PI / 2; emblemRing2.position.y = 0.012; group.add(emblemRing2);
  for (let i = 0; i < 2; i += 1) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(R * 1.55, 0.012, 0.05), glowMaterial(0x2f5f7a, 1.0));
    bar.position.y = 0.012; bar.rotation.y = (i * Math.PI) / 2; group.add(bar);
  }
  // Start-position markers.
  [[-1, CYAN], [1, PINK]].forEach(([side, hex]) => {
    const mark = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.68, 6), glowMaterial(hex, 1.3));
    mark.rotation.x = -Math.PI / 2; mark.position.set(side * 2.6, 0.02, 0); group.add(mark);
  });

  // Edge lamps.
  for (let i = 0; i < 32; i += 1) {
    const a = (i / 32) * Math.PI * 2; const isCyan = i % 2 === 0;
    const mat = glowMaterial(isCyan ? CYAN : PINK, 1.5);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.34), mat);
    lamp.position.set(Math.cos(a) * (R + 0.18), -0.04, Math.sin(a) * (R + 0.18));
    lamp.rotation.y = -a; group.add(lamp);
    pulsers.push({ mat, speed: 2.2, phase: i * 0.4, amp: 0.45 });
  }

  // Pylons with light beams.
  const beams = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8; const hex = i % 2 ? PINK : CYAN;
    const px = Math.cos(a) * 11; const pz = Math.sin(a) * 11;
    const pylon = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 5.4, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x14233a, metalness: 0.75, roughness: 0.3 })
    );
    pylon.position.set(px, 2.3, pz); pylon.castShadow = true; group.add(pylon);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.09, 0.76), glowMaterial(hex, 1.8));
    strip.position.set(px, 4.4, pz); group.add(strip);
    const strip2 = strip.clone(); strip2.position.y = 3.4; group.add(strip2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: hex, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, fog: false
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.9, 22, 16, 1, true), beamMat);
    beam.position.set(px, 16, pz); group.add(beam);
    beams.push({ mat: beamMat, phase: i });
  }

  // Skyline.
  const rng = seeded(5);
  const count = 70;
  const towers = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x0b1424, roughness: 0.8, metalness: 0.3 }),
    count
  );
  const tops = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), count);
  const m4 = new THREE.Matrix4(); const color = new THREE.Color();
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2 + rng() * 0.05; const dist = 34 + rng() * 14;
    const w = 2 + rng() * 3.2; const h = 6 + rng() * 22;
    m4.compose(new THREE.Vector3(Math.cos(a) * dist, h / 2 - 0.4, Math.sin(a) * dist), new THREE.Quaternion(), new THREE.Vector3(w, h, w));
    towers.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(Math.cos(a) * dist, h - 0.4, Math.sin(a) * dist), new THREE.Quaternion(), new THREE.Vector3(w * 1.02, 0.35, w * 1.02));
    tops.setMatrixAt(i, m4);
    tops.setColorAt(i, color.setHex(rng() < 0.5 ? CYAN : rng() < 0.6 ? PINK : 0x7c5cff).multiplyScalar(1.6));
  }
  group.add(towers, tops);

  // Stars, distant planet and ring.
  const starCount = 420;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i += 1) {
    const a = rng() * Math.PI * 2; const e = 0.12 + rng() * 1.2; const r = 120;
    starPos[i * 3] = Math.cos(a) * Math.cos(e) * r;
    starPos[i * 3 + 1] = Math.sin(e) * r * 0.8 + 6;
    starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  group.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xbfd8ff, size: 0.7, sizeAttenuation: false, fog: false })));

  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(9, 32, 24),
    new THREE.MeshBasicMaterial({ color: 0x2a2468, fog: false })
  );
  planet.position.set(-48, 30, -80); group.add(planet);
  const planetRing = new THREE.Mesh(
    new THREE.TorusGeometry(15, 0.5, 4, 80),
    new THREE.MeshBasicMaterial({ color: 0x6a54c8, transparent: true, opacity: 0.55, fog: false })
  );
  planetRing.position.copy(planet.position); planetRing.rotation.x = 1.25; planetRing.rotation.y = 0.3; group.add(planetRing);

  // Floating dust motes.
  const moteCount = 160;
  const motePos = new Float32Array(moteCount * 3);
  const moteSeed = [];
  for (let i = 0; i < moteCount; i += 1) {
    const a = rng() * Math.PI * 2; const d = rng() * 12;
    motePos[i * 3] = Math.cos(a) * d; motePos[i * 3 + 1] = rng() * 9; motePos[i * 3 + 2] = Math.sin(a) * d;
    moteSeed.push(0.15 + rng() * 0.35);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  group.add(new THREE.Points(moteGeo, new THREE.PointsMaterial({
    color: 0x9fe8ff, size: 0.07, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false
  })));

  function update(t, dt) {
    pulsers.forEach(({ mat, speed, phase, amp }) => {
      const k = 1 + Math.sin(t * speed + phase) * amp;
      mat.color.copy(mat.userData.base).multiplyScalar(k);
    });
    beams.forEach(({ mat, phase }) => { mat.opacity = 0.075 + Math.sin(t * 1.3 + phase) * 0.035; });
    const arr = moteGeo.attributes.position.array;
    for (let i = 0; i < moteCount; i += 1) {
      arr[i * 3 + 1] += moteSeed[i] * dt;
      arr[i * 3] += Math.sin(t * 0.5 + i) * 0.1 * dt;
      if (arr[i * 3 + 1] > 9) arr[i * 3 + 1] = 0;
    }
    moteGeo.attributes.position.needsUpdate = true;
    planetRing.rotation.z += dt * 0.02;
    cyanLight.intensity = 38 + Math.sin(t * 1.7) * 4;
    pinkLight.intensity = 34 + Math.sin(t * 1.9 + 1) * 4;
  }

  return { update };
}
