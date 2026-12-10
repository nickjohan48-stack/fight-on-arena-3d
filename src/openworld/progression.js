import { CAMPS, SHRINES, BOSS, SAVE_KEY, XP_PER_LEVEL, MAX_LEVEL, START_TIME } from './config.js';

// Player progress: level, experience, quests, checkpoint and saving.
// It never touches the 3D scene, so it is easy to test.

export const maxHpForLevel = (level) => 100 + (level - 1) * 12;
export const damageScaleForLevel = (level) => 1 + (level - 1) * 0.06;
export const CAMPS_NEEDED = 3;

export class Progress {
  constructor(storage = null) {
    this.storage = storage;
    this.reset();
  }

  reset() {
    this.level = 1;
    this.xp = 0;
    this.kills = 0;
    this.campsCleared = new Set();
    this.shrinesFound = new Set(['village']);
    this.bossDefeated = false;
    this.checkpoint = { id: 'village', x: SHRINES[0].x, z: SHRINES[0].z + 3 };
    this.timeOfDay = START_TIME;
    this.playTime = 0;
  }

  get xpToNext() { return XP_PER_LEVEL(this.level); }

  // Adds experience; returns how many levels were gained.
  addXp(amount) {
    let gained = 0;
    this.xp += amount;
    while (this.level < MAX_LEVEL && this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      gained += 1;
    }
    if (this.level >= MAX_LEVEL) this.xp = Math.min(this.xp, this.xpToNext - 1);
    return gained;
  }

  clearCamp(id) { const fresh = !this.campsCleared.has(id); this.campsCleared.add(id); return fresh; }
  findShrine(id) { const fresh = !this.shrinesFound.has(id); this.shrinesFound.add(id); return fresh; }
  setCheckpoint(shrine) { this.checkpoint = { id: shrine.id, x: shrine.x, z: shrine.z + 3 }; }

  getQuests() {
    const camps = Math.min(this.campsCleared.size, CAMPS_NEEDED);
    const shrines = this.shrinesFound.size;
    return [
      { id: 'bandits', title: 'Break the bandit camps', progress: camps, goal: CAMPS_NEEDED, done: camps >= CAMPS_NEEDED },
      { id: 'shrines', title: 'Find the shrines', progress: shrines, goal: SHRINES.length, done: shrines >= SHRINES.length },
      { id: 'warden', title: 'Defeat The Warden', progress: this.bossDefeated ? 1 : 0, goal: 1, done: this.bossDefeated }
    ];
  }

  // The thing the player should do next, with a map position when there is one.
  objective(from) {
    const quests = this.getQuests();
    if (!quests[0].done) {
      const open = CAMPS.filter((c) => !this.campsCleared.has(c.id));
      open.sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z));
      const c = open[0];
      return { text: `Clear ${c.name}`, x: c.x, z: c.z };
    }
    if (!this.bossDefeated) return { text: `Defeat ${BOSS.name}`, x: BOSS.x, z: BOSS.z };
    const lost = SHRINES.filter((s) => !this.shrinesFound.has(s.id));
    if (lost.length) return { text: `Discover ${lost[0].name}`, x: lost[0].x, z: lost[0].z };
    return { text: 'The valley is yours. Explore freely.', x: null, z: null };
  }

  toJSON() {
    return {
      v: 1, level: this.level, xp: this.xp, kills: this.kills,
      camps: [...this.campsCleared], shrines: [...this.shrinesFound], boss: this.bossDefeated,
      checkpoint: this.checkpoint, time: this.timeOfDay, playTime: Math.round(this.playTime)
    };
  }

  fromJSON(d) {
    if (!d || d.v !== 1) return false;
    const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);
    this.level = Math.min(MAX_LEVEL, Math.max(1, Math.floor(num(d.level, 1))));
    this.xp = Math.max(0, num(d.xp, 0));
    this.kills = Math.max(0, Math.floor(num(d.kills, 0)));
    const validCamps = new Set(CAMPS.map((c) => c.id));
    const validShrines = new Set(SHRINES.map((s) => s.id));
    this.campsCleared = new Set((d.camps || []).filter((id) => validCamps.has(id)));
    this.shrinesFound = new Set(['village', ...(d.shrines || []).filter((id) => validShrines.has(id))]);
    this.bossDefeated = Boolean(d.boss);
    const cp = d.checkpoint;
    this.checkpoint = cp && Number.isFinite(cp.x) && Number.isFinite(cp.z) && validShrines.has(cp.id)
      ? { id: cp.id, x: cp.x, z: cp.z } : this.checkpoint;
    this.timeOfDay = ((num(d.time, START_TIME) % 1) + 1) % 1;
    this.playTime = Math.max(0, num(d.playTime, 0));
    return true;
  }

  save() {
    if (!this.storage) return false;
    try { this.storage.setItem(SAVE_KEY, JSON.stringify(this.toJSON())); return true; } catch (e) { return false; }
  }

  hasSave() {
    if (!this.storage) return false;
    try { return Boolean(this.storage.getItem(SAVE_KEY)); } catch (e) { return false; }
  }

  load() {
    if (!this.storage) return false;
    try {
      const raw = this.storage.getItem(SAVE_KEY);
      return raw ? this.fromJSON(JSON.parse(raw)) : false;
    } catch (e) { return false; }
  }

  wipe() {
    if (this.storage) { try { this.storage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } }
    this.reset();
  }
}
