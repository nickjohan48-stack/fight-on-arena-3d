import * as THREE from 'three';
import { WORLD_HALF, WATER_LEVEL, WORLD_SEED, CAMPS, SHRINES, BOSS, TOWER } from './config.js';
import { terrainColor, fbm, mulberry32 } from './terrain.js';
import { scatterTrees, scatterRocks, scatterFlowers, villageHouses } from './placement.js';
import { getQuality } from '../render/quality.js';

// -----------------------------------------------------------------------------
// Builds everything you see in the open world: terrain, water, sky, forests and
// the hand-placed landmarks. It returns an update() that moves the sun, clouds,
// fires and other animated parts.
// -----------------------------------------------------------------------------

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.05, flatShading: true, ...o });
const mesh = (g, m, shadow = true) => { const x = new THREE.Mesh(g, m); x.castShadow = shadow; x.receiveShadow = true; return x; };
const glow = (hex, k = 1.8) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false });

function buildTerrainMesh(terrain, SEG) {
  const size = WORLD_HALF * 2;
  const geo = new THREE.PlaneGeometry(size, size, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) pos.setY(i, terrain.heightAt(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  const normals = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const ny = Math.max(normals.getY(i), 0.05);
    const slope = Math.sqrt(Math.max(0, 1 - ny * ny)) / ny;
    const n = fbm(pos.getX(i) * 0.12, pos.getZ(i) * 0.12, WORLD_SEED + 2, 3);
    const c = terrainColor(pos.getY(i), slope, n);
    colors[i * 3] = c[0]; colors[i * 3 + 1] = c[1]; colors[i * 3 + 2] = c[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
  m.receiveShadow = true;
  return m;
}

function rippleTexture() {
  try {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    if (!g) return null;
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256);
    const rng = mulberry32(8);
    g.strokeStyle = 'rgba(190,225,255,0.55)'; g.lineWidth = 2;
    for (let i = 0; i < 70; i += 1) {
      const x = rng() * 256; const y = rng() * 256; const w = 10 + rng() * 26;
      g.beginPath(); g.ellipse(x, y, w, w * 0.25, 0, 0, Math.PI * 2); g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(90, 90); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  } catch (e) { return null; }
}

// Places many copies of one shape with a single draw call.
function instanced(geometry, material, items, place, colorOf = null) {
  const m = new THREE.InstancedMesh(geometry, material, Math.max(1, items.length));
  m.count = items.length;
  const dummy = new THREE.Object3D(); const color = new THREE.Color();
  items.forEach((it, i) => {
    place(dummy, it);
    dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
    if (colorOf) m.setColorAt(i, colorOf(color, it, i));
  });
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  m.castShadow = true; m.receiveShadow = true;
  m.frustumCulled = false;
  return m;
}

export function createWorld3D(scene, terrain) {
  const q = getQuality();
  const group = new THREE.Group();
  scene.add(group);
  const animated = []; // { fn(t, dt, night) }

  // ---------------------------------------------------------------- ground and water
  const ground = buildTerrainMesh(terrain, q.terrainSegments);
  group.add(ground);

  const ripple = rippleTexture();
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(1800, 1800),
    new THREE.MeshStandardMaterial({ color: 0x2f86ad, map: ripple, transparent: true, opacity: 0.82, roughness: 0.15, metalness: 0.2 })
  );
  water.rotation.x = -Math.PI / 2; water.position.y = WATER_LEVEL - 0.08; water.receiveShadow = true;
  group.add(water);

  // ---------------------------------------------------------------- sky
  const hemi = new THREE.HemisphereLight(0xbcd8ff, 0x405030, 1.6);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
  const ext = 46;
  sun.shadow.camera.left = -ext; sun.shadow.camera.right = ext; sun.shadow.camera.top = ext; sun.shadow.camera.bottom = -ext;
  sun.shadow.camera.near = 5; sun.shadow.camera.far = 220;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  const moon = new THREE.DirectionalLight(0x7f9bff, 0.5);
  scene.add(moon, moon.target);

  const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(16, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.35, 0.9), toneMapped: false, fog: false }));
  const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(10, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 0.88, 1.15), toneMapped: false, fog: false }));
  sunDisc.renderOrder = -2; moonDisc.renderOrder = -2;
  scene.add(sunDisc, moonDisc);

  const starCount = 600; const starPos = new Float32Array(starCount * 3); const rngS = mulberry32(99);
  for (let i = 0; i < starCount; i += 1) {
    const a = rngS() * Math.PI * 2; const e = 0.05 + rngS() * 1.4;
    starPos[i * 3] = Math.cos(a) * Math.cos(e) * 520; starPos[i * 3 + 1] = Math.sin(e) * 520; starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 520;
  }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xdbe8ff, size: 1.8, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
  stars.frustumCulled = false; scene.add(stars);

  const clouds = [];
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, fog: false, depthWrite: false });
  const rngC = mulberry32(55);
  for (let i = 0; i < q.clouds; i += 1) {
    const c = new THREE.Group();
    for (let k = 0; k < 4; k += 1) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(10 + rngC() * 8, 8, 6), cloudMat);
      puff.position.set((k - 1.5) * 12 + rngC() * 5, rngC() * 3, rngC() * 8); puff.scale.y = 0.45; c.add(puff);
    }
    c.position.set((rngC() * 2 - 1) * 320, 95 + rngC() * 35, (rngC() * 2 - 1) * 320);
    scene.add(c); clouds.push({ c, speed: 1.5 + rngC() * 2 });
  }

  // ---------------------------------------------------------------- vegetation and rocks
  const trees = scatterTrees(terrain, q.trees);
  const pines = trees.filter((t) => t.pine); const rounds = trees.filter((t) => !t.pine);
  const greenPine = [new THREE.Color(0x2f6b3a), new THREE.Color(0x3a7d45), new THREE.Color(0x275a34)];
  const pickG = (c, it, i) => c.copy(greenPine[i % 3]).multiplyScalar(0.85 + ((i * 37) % 10) / 40);
  const trunkMat = mat(0x6a4a30);
  const place = (yOff) => (d, t) => { d.position.set(t.x, t.y + yOff * t.scale, t.z); d.rotation.set(0, t.rot, 0); d.scale.setScalar(t.scale); };
  group.add(
    instanced(new THREE.CylinderGeometry(0.2, 0.3, 2.4, 6), trunkMat, pines, place(1.2)),
    instanced(new THREE.ConeGeometry(1.7, 2.4, 7), mat(0xffffff), pines, place(3.0), pickG),
    instanced(new THREE.ConeGeometry(1.35, 2.2, 7), mat(0xffffff), pines, place(4.3), pickG),
    instanced(new THREE.ConeGeometry(0.95, 1.9, 7), mat(0xffffff), pines, place(5.5), pickG),
    instanced(new THREE.CylinderGeometry(0.25, 0.35, 2.6, 6), trunkMat, rounds, place(1.3)),
    instanced(new THREE.IcosahedronGeometry(1.7, 1), mat(0xffffff), rounds, place(3.5),
      (c, it, i) => c.setHSL(0.24 + ((i * 13) % 10) / 120, 0.5, 0.33 + ((i * 7) % 10) / 80))
  );
  const rocks = scatterRocks(terrain, q.rocks);
  group.add(instanced(new THREE.DodecahedronGeometry(1, 0), mat(0xffffff), rocks,
    (d, r) => { d.position.set(r.x, r.y + 0.2 * r.scale, r.z); d.rotation.set(r.tilt, r.rot, r.tilt * 0.5); d.scale.set(r.scale, r.scale * 0.7, r.scale); },
    (c, r, i) => c.setHSL(0.08, 0.05, 0.36 + ((i * 11) % 10) / 60)));
  const flowers = scatterFlowers(terrain, q.flowers);
  group.add(instanced(new THREE.OctahedronGeometry(0.17, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), flowers,
    (d, f) => { d.position.set(f.x, f.y + 0.22, f.z); d.scale.setScalar(f.scale); },
    (c, f) => c.setHex(f.color)));

  // ---------------------------------------------------------------- village
  const windowMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1a, emissive: 0xffb04a, emissiveIntensity: 0.1, roughness: 0.5 });
  const plaster = [0xd9c8a6, 0xcdb48f, 0xe3d6b8, 0xc4a98a];
  const roofCol = [0x8a3b2e, 0x6e3a2a, 0x7a4a30];
  villageHouses(terrain).forEach((h, i) => {
    const g = new THREE.Group();
    const walls = mesh(new THREE.BoxGeometry(h.w, 2.6, h.d), mat(plaster[i % 4])); walls.position.y = 1.3; g.add(walls);
    const roofR = (h.w / 2 + 0.35) * Math.SQRT2;
    const roof = mesh(new THREE.ConeGeometry(roofR, 1.9, 4), mat(roofCol[i % 3])); roof.rotation.y = Math.PI / 4; roof.position.y = 3.5;
    roof.scale.z = (h.d / 2 + 0.35) / (h.w / 2 + 0.35); g.add(roof);
    const door = mesh(new THREE.BoxGeometry(0.9, 1.7, 0.12), mat(0x4a3322)); door.position.set(0, 0.85, h.d / 2 + 0.02); g.add(door);
    for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.1), windowMat); w.position.set(s * h.w * 0.3, 1.7, h.d / 2 + 0.03); g.add(w); }
    g.position.set(h.x, h.y, h.z); g.rotation.y = h.rot;
    group.add(g);
  });

  // ---------------------------------------------------------------- shrines
  const shrines = SHRINES.map((def) => {
    const y = terrain.heightAt(def.x, def.z);
    const g = new THREE.Group(); g.position.set(def.x, y, def.z);
    g.add(mesh(new THREE.CylinderGeometry(2.0, 2.3, 0.35, 10), mat(0x7a7d85)));
    const pillar = mesh(new THREE.BoxGeometry(0.7, 2.6, 0.7), mat(0x565a64)); pillar.position.y = 1.6; g.add(pillar);
    const crystalMat = glow(0x62e8ff, 1.3);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), crystalMat); crystal.position.y = 3.4; g.add(crystal);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.05, 6, 40), glow(0x62e8ff, 1.2)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.4; g.add(ring);
    const light = new THREE.PointLight(0x62e8ff, 6, 16); light.position.y = 3.4; g.add(light);
    group.add(g);
    const obj = { def, y, lit: def.id === 'village', crystalMat, light };
    animated.push((t) => {
      crystal.rotation.y = t * 0.9; crystal.position.y = 3.4 + Math.sin(t * 1.6) * 0.15;
      const k = obj.lit ? 1 : 0.3;
      crystalMat.color.set(0x62e8ff).multiplyScalar(1.3 * k + Math.sin(t * 2) * 0.12 * k);
      light.intensity = obj.lit ? 7 + Math.sin(t * 2) * 1.2 : 0.8;
    });
    return obj;
  });
  const circle = SHRINES.find((s) => s.id === 'circle');
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2; const x = circle.x + Math.cos(a) * 6.5; const z = circle.z + Math.sin(a) * 6.5;
    const stone = mesh(new THREE.BoxGeometry(0.9, 3.2 + (i % 3) * 0.5, 0.6), mat(0x6c6f78));
    stone.position.set(x, terrain.heightAt(x, z) + 1.6, z); stone.rotation.set((i % 2 ? 0.06 : -0.05), -a, 0.05); group.add(stone);
  }

  // ---------------------------------------------------------------- bandit camps
  const camps = CAMPS.map((def, ci) => {
    const y = terrain.heightAt(def.x, def.z);
    const g = new THREE.Group(); g.position.set(def.x, y, def.z);
    const tentCols = [0x8a5a3a, 0x9a4a3a, 0x6f5a3e];
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2 + ci; const tent = mesh(new THREE.ConeGeometry(2.1, 2.6, 6), mat(tentCols[i]));
      tent.position.set(Math.cos(a) * 7, 1.3, Math.sin(a) * 7); tent.rotation.y = a; g.add(tent);
    }
    for (let i = 0; i < 3; i += 1) {
      const log = mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.3, 6), mat(0x4a3322)); log.rotation.set(Math.PI / 2.4, i * 2.1, 0); log.position.y = 0.2; g.add(log);
    }
    const flameMat = glow(0xff8a2a, 1.6);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.3, 6), flameMat); flame.position.y = 0.9; g.add(flame);
    const light = new THREE.PointLight(0xff8a3a, 14, 18); light.position.y = 1.6; g.add(light);
    for (let i = 0; i < 3; i += 1) { const crate = mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), mat(0x7a5a38)); crate.position.set(-3 + i * 0.95, 0.45, 4.5 + (i % 2) * 0.3); crate.rotation.y = i; g.add(crate); }
    const pole = mesh(new THREE.CylinderGeometry(0.08, 0.1, 5, 6), mat(0x4a3322)); pole.position.set(2.8, 2.5, -3); g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.0), new THREE.MeshStandardMaterial({ color: 0xa02828, side: THREE.DoubleSide, roughness: 0.8 }));
    flag.position.set(3.7, 4.4, -3); g.add(flag);
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a - 1.2), Math.cos(a - 1.2))) < 0.5) continue;
      const sx = def.x + Math.cos(a) * 12.5; const sz = def.z + Math.sin(a) * 12.5;
      const stake = mesh(new THREE.ConeGeometry(0.25, 2.4, 5), mat(0x5a4028)); stake.position.set(sx, terrain.heightAt(sx, sz) + 1.1, sz); group.add(stake);
    }
    group.add(g);
    const obj = { def, light, cleared: false };
    animated.push((t) => {
      const f = 1 + Math.sin(t * 11 + ci) * 0.12 + Math.sin(t * 17) * 0.08;
      flame.scale.set(f, 0.9 + Math.sin(t * 9 + ci) * 0.18, f);
      light.intensity = obj.cleared ? 3 : 12 + Math.sin(t * 13 + ci) * 2.5;
      flag.rotation.y = Math.sin(t * 2 + ci) * 0.25;
    });
    return obj;
  });

  // ---------------------------------------------------------------- tower
  {
    const y = terrain.heightAt(TOWER.x, TOWER.z);
    const g = new THREE.Group(); g.position.set(TOWER.x, y, TOWER.z);
    const shaft = mesh(new THREE.CylinderGeometry(2.1, 2.6, 15, 10), mat(0x8a8c94)); shaft.position.y = 7.5; g.add(shaft);
    const top = mesh(new THREE.CylinderGeometry(3.2, 2.4, 1.4, 10), mat(0x6e7078)); top.position.y = 15.6; g.add(top);
    for (let i = 0; i < 8; i += 1) { const a = (i / 8) * Math.PI * 2; const m = mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), mat(0x6e7078)); m.position.set(Math.cos(a) * 3, 16.7, Math.sin(a) * 3); g.add(m); }
    const beaconMat = glow(0xffa040, 1.7); const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 10), beaconMat); beacon.position.y = 17; g.add(beacon);
    group.add(g);
    animated.push((t) => { beaconMat.color.set(0xffa040).multiplyScalar(1.4 + Math.sin(t * 3) * 0.5); });
  }

  // ---------------------------------------------------------------- boss temple
  const bossY = terrain.heightAt(BOSS.x, BOSS.z);
  {
    const g = new THREE.Group(); g.position.set(BOSS.x, bossY, BOSS.z);
    const floor = mesh(new THREE.CylinderGeometry(21, 22, 0.7, 40), mat(0x30303e)); floor.position.y = 0.1; g.add(floor);
    const rune = new THREE.Mesh(new THREE.TorusGeometry(13, 0.14, 6, 80), glow(0xb78bff, 1.5)); rune.rotation.x = Math.PI / 2; rune.position.y = 0.5; g.add(rune);
    const rune2 = new THREE.Mesh(new THREE.TorusGeometry(6, 0.1, 6, 60), glow(0xb78bff, 1.2)); rune2.rotation.x = Math.PI / 2; rune2.position.y = 0.5; g.add(rune2);
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.3) continue;
      const col = mesh(new THREE.CylinderGeometry(0.85, 1.0, 9, 8), mat(0x4a4a5c)); col.position.set(Math.cos(a) * 17, 4.6, Math.sin(a) * 17); g.add(col);
      const cap = mesh(new THREE.BoxGeometry(2.4, 0.7, 2.4), mat(0x3a3a4a)); cap.position.set(Math.cos(a) * 17, 9.3, Math.sin(a) * 17); g.add(cap);
    }
    const altar = mesh(new THREE.BoxGeometry(4, 1.4, 2.4), mat(0x2a2a38)); altar.position.y = 1.0; g.add(altar);
    const orbMat = glow(0xb78bff, 1.8); const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 1), orbMat); orb.position.y = 3.4; g.add(orb);
    const light = new THREE.PointLight(0xb78bff, 22, 34); light.position.y = 4; g.add(light);
    const braziers = [];
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4; const bx = Math.cos(a) * 9; const bz = Math.sin(a) * 9;
      const bowl = mesh(new THREE.CylinderGeometry(0.7, 0.4, 0.7, 8), mat(0x2a2a38)); bowl.position.set(bx, 1.0, bz); g.add(bowl);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.2, 6), glow(0xc9a0ff, 1.6)); flame.position.set(bx, 1.9, bz); g.add(flame); braziers.push(flame);
    }
    group.add(g);
    animated.push((t) => {
      orb.rotation.y = t * 0.6; orb.position.y = 3.4 + Math.sin(t * 1.3) * 0.25;
      light.intensity = 20 + Math.sin(t * 2.2) * 3;
      braziers.forEach((f, i) => f.scale.set(1, 0.85 + Math.sin(t * 8 + i) * 0.25, 1));
    });
  }

  // ---------------------------------------------------------------- per-frame update
  const tmp = new THREE.Vector3();
  function update(t, dt, sky, focus, camPos) {
    scene.background.setRGB(sky.skyColor[0], sky.skyColor[1], sky.skyColor[2]);
    scene.fog.color.setRGB(sky.fogColor[0], sky.fogColor[1], sky.fogColor[2]);
    scene.fog.near = sky.fogNear; scene.fog.far = sky.fogFar;
    hemi.intensity = sky.hemiIntensity;
    hemi.color.setRGB(0.55 + sky.skyColor[0] * 0.45, 0.65 + sky.skyColor[1] * 0.35, 0.8 + sky.skyColor[2] * 0.2);

    sun.position.set(focus.x + sky.sunDir.x * 90, focus.y + sky.sunDir.y * 90 + 4, focus.z + sky.sunDir.z * 90);
    sun.target.position.set(focus.x, focus.y, focus.z);
    sun.intensity = sky.sunIntensity; sun.color.setRGB(sky.sunColor[0], sky.sunColor[1], sky.sunColor[2]);
    sun.castShadow = sky.sunDir.y > 0.02;
    moon.position.set(focus.x + sky.moonDir.x * 90, focus.y + Math.max(10, sky.moonDir.y * 90), focus.z + sky.moonDir.z * 90);
    moon.target.position.set(focus.x, focus.y, focus.z);
    moon.intensity = sky.moonIntensity;

    sunDisc.position.set(camPos.x + sky.sunDir.x * 480, camPos.y + sky.sunDir.y * 480, camPos.z + sky.sunDir.z * 480);
    sunDisc.lookAt(camPos.x, camPos.y, camPos.z); sunDisc.visible = sky.sunDir.y > -0.12;
    moonDisc.position.set(camPos.x + sky.moonDir.x * 480, camPos.y + sky.moonDir.y * 480, camPos.z + sky.moonDir.z * 480);
    moonDisc.lookAt(camPos.x, camPos.y, camPos.z); moonDisc.visible = sky.moonDir.y > -0.12;
    stars.position.set(camPos.x, 0, camPos.z); stars.material.opacity = sky.starAlpha; stars.visible = sky.starAlpha > 0.01;
    cloudMat.color.setRGB(0.25 + sky.daylight * 0.75, 0.28 + sky.daylight * 0.72, 0.4 + sky.daylight * 0.6 + sky.twilight * -0.1);
    clouds.forEach(({ c, speed }) => { c.position.x += speed * dt; if (c.position.x > 340) c.position.x = -340; });

    windowMat.emissiveIntensity = sky.isNight ? 1.8 : 0.1;
    if (ripple) { ripple.offset.x = (t * 0.004) % 1; ripple.offset.y = (t * 0.0025) % 1; }
    animated.forEach((fn) => fn(t, dt, sky.isNight));
    tmp.set(0, 0, 0);
  }

  return {
    update, terrainMesh: ground, shrines, camps, bossY,
    setShrineLit(id, lit) { const s = shrines.find((x) => x.def.id === id); if (s) s.lit = lit; },
    setCampCleared(id, cleared) { const c = camps.find((x) => x.def.id === id); if (c) c.cleared = cleared; }
  };
}
