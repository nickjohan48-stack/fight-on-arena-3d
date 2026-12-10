import { WORLD_HALF, WATER_LEVEL } from './config.js';

// Draws the mini-map (a small view around the player) and the full-screen map.
// The terrain is painted once into an off-screen picture, then reused.

const SIZE = 300;

function paintBase(terrain) {
  try {
    const canvas = document.createElement('canvas'); canvas.width = SIZE; canvas.height = SIZE;
    const g = canvas.getContext('2d');
    const img = g && g.createImageData ? g.createImageData(SIZE, SIZE) : null;
    if (!img || !img.data) return null;
    const unit = (WORLD_HALF * 2) / SIZE;
    for (let py = 0; py < SIZE; py += 1) {
      for (let px = 0; px < SIZE; px += 1) {
        const x = (px - SIZE / 2) * unit; const z = (py - SIZE / 2) * unit;
        const h = terrain.heightAt(x, z);
        const shade = 0.82 + Math.max(-0.2, Math.min(0.25, (terrain.heightAt(x - 2, z - 2) - terrain.heightAt(x + 2, z + 2)) * 0.06));
        let c;
        if (h < WATER_LEVEL - 4) c = [28, 70, 110]; else if (h < WATER_LEVEL) c = [48, 108, 150];
        else if (h < WATER_LEVEL + 1.4) c = [208, 190, 140]; else if (h < 12) c = [88, 140, 70];
        else if (h < 22) c = [104, 124, 82]; else if (h < 28) c = [128, 124, 126]; else c = [236, 240, 246];
        const i = (py * SIZE + px) * 4;
        img.data[i] = Math.min(255, c[0] * shade); img.data[i + 1] = Math.min(255, c[1] * shade); img.data[i + 2] = Math.min(255, c[2] * shade); img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return canvas;
  } catch (e) { return null; }
}

export class Minimap {
  constructor(miniCanvas, bigCanvas, terrain) {
    this.mini = miniCanvas; this.big = bigCanvas;
    this.base = paintBase(terrain);
    this.pulse = 0;
  }

  _toPx(x, z) { return { u: (x / (WORLD_HALF * 2) + 0.5) * SIZE, v: (z / (WORLD_HALF * 2) + 0.5) * SIZE }; }

  // markers: { player:{x,z,yaw}, camps:[{x,z,cleared}], shrines:[{x,z,found}], boss:{x,z,alive}, enemies:[{x,z}], objective:{x,z}|null }
  draw(markers, dt, showBig) {
    this.pulse += dt;
    if (this.mini && this.mini.getContext) this._drawView(this.mini, markers, showBig ? null : 62);
    if (showBig && this.big && this.big.getContext) this._drawView(this.big, markers, null);
  }

  _drawView(canvas, m, radius) {
    const g = canvas.getContext('2d');
    if (!g) return;
    const w = canvas.width; const h = canvas.height;
    g.save();
    g.fillStyle = '#0a1220'; g.fillRect(0, 0, w, h);
    let scale; let ox; let oz;
    if (radius) { scale = w / (radius * 2); ox = m.player.x; oz = m.player.z; } else { scale = w / (WORLD_HALF * 2); ox = 0; oz = 0; }
    const sx = (x) => (x - ox) * scale + w / 2; const sz = (z) => (z - oz) * scale + h / 2;
    if (this.base) {
      const px = SIZE / (WORLD_HALF * 2);
      g.imageSmoothingEnabled = true;
      g.drawImage(this.base, (ox + WORLD_HALF - (radius || WORLD_HALF)) * px, (oz + WORLD_HALF - (radius || WORLD_HALF)) * px,
        (radius || WORLD_HALF) * 2 * px, (radius || WORLD_HALF) * 2 * px, 0, 0, w, h);
    }
    const dot = (x, z, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(sx(x), sz(z), r, 0, Math.PI * 2); g.fill(); };
    m.camps.forEach((c) => { g.fillStyle = c.cleared ? '#6a7a6a' : '#e8553b'; g.fillRect(sx(c.x) - 4, sz(c.z) - 4, 8, 8); });
    m.shrines.forEach((s) => dot(s.x, s.z, s.found ? 4.5 : 3, s.found ? '#62e8ff' : '#3d6270'));
    if (m.boss.alive) { g.fillStyle = '#b78bff'; g.beginPath(); const bx = sx(m.boss.x); const bz = sz(m.boss.z); g.moveTo(bx, bz - 7); g.lineTo(bx + 6, bz); g.lineTo(bx, bz + 7); g.lineTo(bx - 6, bz); g.closePath(); g.fill(); }
    m.enemies.forEach((e) => dot(e.x, e.z, 2.6, '#ff5252'));
    if (m.objective && m.objective.x !== null) {
      const r = 6 + Math.sin(this.pulse * 4) * 2;
      g.strokeStyle = '#ffd36a'; g.lineWidth = 2; g.beginPath(); g.arc(sx(m.objective.x), sz(m.objective.z), r, 0, Math.PI * 2); g.stroke();
    }
    // The player is an arrow showing where they face.
    g.translate(sx(m.player.x), sz(m.player.z)); g.rotate(-m.player.yaw + Math.PI);
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 7); g.lineTo(0, 3); g.lineTo(-6, 7); g.closePath(); g.fill();
    g.restore();
    g.strokeStyle = '#2a3c58'; g.lineWidth = 2; g.strokeRect(0, 0, w, h);
  }
}
