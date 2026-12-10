import * as THREE from 'three';

// Particle sparks, shockwave rings and impact flashes (all pooled, nothing is
// created while the game is running, so there are no hitches).
export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.sparks = [];
    const sparkGeo = new THREE.OctahedronGeometry(0.06, 0);
    for (let i = 0; i < 140; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, toneMapped: false, depthWrite: false });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.sparks.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, max: 1, gravity: 9, size: 1 });
    }
    this.rings = [];
    const ringGeo = new THREE.RingGeometry(0.88, 1, 56);
    for (let i = 0; i < 8; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2; mesh.visible = false;
      scene.add(mesh);
      this.rings.push({ mesh, life: 0, max: 1, radius: 3 });
    }
    this.flashes = [];
    const flashGeo = new THREE.SphereGeometry(1, 12, 8);
    for (let i = 0; i < 6; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
      });
      const mesh = new THREE.Mesh(flashGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.flashes.push({ mesh, life: 0, max: 0.14, size: 1 });
    }
  }

  burst(x, y, z, { color = 0xffffff, count = 14, speed = 5, gravity = 9, life = 0.5, size = 1 } = {}) {
    let spawned = 0;
    for (const s of this.sparks) {
      if (s.life > 0) continue;
      const a = Math.random() * Math.PI * 2;
      const e = (Math.random() - 0.35) * Math.PI;
      const v = speed * (0.4 + Math.random() * 0.8);
      s.vx = Math.cos(a) * Math.cos(e) * v;
      s.vy = Math.sin(e) * v + speed * 0.25;
      s.vz = Math.sin(a) * Math.cos(e) * v;
      s.life = s.max = life * (0.6 + Math.random() * 0.6);
      s.gravity = gravity; s.size = size * (0.7 + Math.random() * 0.8);
      s.mesh.position.set(x, y, z);
      s.mesh.material.color.set(color).multiplyScalar(1.6);
      s.mesh.visible = true;
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  shockwave(x, z, { color = 0xffffff, radius = 3, life = 0.45, y = 0.06 } = {}) {
    const r = this.rings.find((q) => q.life <= 0);
    if (!r) return;
    r.life = r.max = life; r.radius = radius;
    r.mesh.position.set(x, y, z);
    r.mesh.material.color.set(color).multiplyScalar(1.5);
    r.mesh.visible = true;
  }

  flash(x, y, z, { color = 0xffffff, size = 0.6 } = {}) {
    const f = this.flashes.find((q) => q.life <= 0);
    if (!f) return;
    f.life = f.max = 0.14; f.size = size;
    f.mesh.position.set(x, y, z);
    f.mesh.material.color.set(color);
    f.mesh.visible = true;
  }

  update(dt) {
    for (const s of this.sparks) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) { s.mesh.visible = false; continue; }
      s.vy -= s.gravity * dt;
      s.mesh.position.x += s.vx * dt; s.mesh.position.y += s.vy * dt; s.mesh.position.z += s.vz * dt;
      if (s.mesh.position.y < 0.03) { s.mesh.position.y = 0.03; s.vy *= -0.3; s.vx *= 0.6; s.vz *= 0.6; }
      const k = s.life / s.max;
      s.mesh.scale.setScalar(s.size * (0.4 + k));
      s.mesh.material.opacity = Math.min(1, k * 1.6);
    }
    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      if (r.life <= 0) { r.mesh.visible = false; continue; }
      const k = 1 - r.life / r.max;
      const e = 1 - Math.pow(1 - k, 3);
      r.mesh.scale.setScalar(0.3 + e * r.radius);
      r.mesh.material.opacity = (1 - k) * 0.9;
    }
    for (const f of this.flashes) {
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) { f.mesh.visible = false; continue; }
      const k = f.life / f.max;
      f.mesh.scale.setScalar(f.size * (1.6 - k * 0.8));
      f.mesh.material.opacity = k * 0.9;
    }
  }
}
