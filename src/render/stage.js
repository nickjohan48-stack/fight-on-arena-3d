import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { getQuality } from './quality.js';

const BASE_FOV = 46;

// The film set: scene, camera, renderer, bloom glow and the follow-camera.
export function createStage(mount) {
  const quality = getQuality();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060a15);
  scene.fog = new THREE.Fog(0x060a15, 28, 90);

  const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.1, 200);
  camera.position.set(0, 7, 13);

  const renderer = new THREE.WebGLRenderer({ antialias: quality.antialias, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = quality.softShadows ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  mount.appendChild(renderer.domElement);

  // Bloom makes neon lights glow. If anything about it fails, plain rendering is used.
  let composer = null;
  try {
    if (!quality.bloom) throw new Error('bloom skipped on the light quality profile');
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.5, 0.55, 0.82);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  } catch (error) {
    if (quality.bloom) console.warn('Bloom disabled:', error);
    composer = null;
  }

  // Phones sometimes lose the GPU context (switching apps, low memory). Reload to recover.
  const canvas = renderer.domElement;
  if (canvas.addEventListener) {
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
    canvas.addEventListener('webglcontextrestored', () => { window.location.reload(); });
  }

  // Camera rig state.
  const camPos = new THREE.Vector3(0, 7, 13);
  const camLook = new THREE.Vector3(0, 1.5, 0);
  const desiredPos = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();
  let time = 0;
  let shake = 0;
  let fovKick = 0;
  let aspect = 1;

  function resize() {
    const w = Math.max(1, mount.clientWidth);
    const h = Math.max(1, mount.clientHeight);
    aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    if (composer) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w, h);
    }
  }

  // People who ask for reduced motion get a much calmer camera.
  const calm = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.2 : 1;
  function addShake(amount) { shake = Math.min(1, Math.max(shake, amount * calm)); }
  function kickFov(amount) { fovKick = Math.max(fovKick, amount * calm); }

  // mode: 'orbit' (title screen) or 'follow' (during the fight).
  function updateCamera(dt, a, b, mode) {
    time += dt;
    const mx = (a.x + b.x) / 2; const mz = (a.z + b.z) / 2;
    const sep = Math.hypot(a.x - b.x, a.z - b.z);
    // Narrow screens (phones held upright) need the camera pulled back.
    const widen = aspect < 1.4 ? Math.pow(1.4 / aspect, 0.7) : 1;

    if (mode === 'orbit') {
      const ang = time * 0.16;
      desiredPos.set(Math.sin(ang) * 11 * widen, 4.4 + 0.6 * widen, Math.cos(ang) * 11 * widen);
      desiredLook.set(0, 1.5, 0);
    } else {
      desiredPos.set(mx * 0.6, (5.0 + sep * 0.3) * widen, mz * 0.5 + (9.2 + sep * 0.62) * widen);
      desiredLook.set(mx * 0.85, 1.4, mz * 0.85);
    }
    camPos.lerp(desiredPos, 1 - Math.exp(-3.2 * dt));
    camLook.lerp(desiredLook, 1 - Math.exp(-5 * dt));

    shake = Math.max(0, shake - dt * 2.6);
    fovKick = Math.max(0, fovKick - dt * 22);
    const s = shake * shake * 0.5;
    camera.position.set(
      camPos.x + (Math.random() - 0.5) * s,
      camPos.y + (Math.random() - 0.5) * s,
      camPos.z + (Math.random() - 0.5) * s
    );
    camera.lookAt(camLook);

    const fov = BASE_FOV - fovKick;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  // Used by the open world, which runs its own third-person camera rig.
  function placeCamera(dt, pos, look) {
    shake = Math.max(0, shake - dt * 2.6);
    fovKick = Math.max(0, fovKick - dt * 22);
    const s = shake * shake * 0.5;
    camera.position.set(pos.x + (Math.random() - 0.5) * s, pos.y + (Math.random() - 0.5) * s, pos.z + (Math.random() - 0.5) * s);
    camera.lookAt(look.x, look.y, look.z);
    const fov = BASE_FOV - fovKick;
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }

  function render(dt) {
    if (composer) composer.render(dt);
    else renderer.render(scene, camera);
  }

  return { scene, camera, renderer, resize, updateCamera, placeCamera, render, addShake, kickFov, quality };
}
