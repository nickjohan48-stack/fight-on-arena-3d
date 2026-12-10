import * as THREE from 'three';
import { createStage } from '../render/stage.js';
import { Effects } from '../render/fx.js';
import { createFighterModel, FIGHTER_STYLES } from '../render/fighterModel.js';
import { Sfx } from '../audio/sfx.js';
import { isTouchDevice } from '../input/touch.js';
import { Fighter, separate, NO_INTENT } from '../game/fighter.js';
import { resolveAttackAgainst } from '../game/resolve.js';
import { createTerrain, mulberry32 } from './terrain.js';
import { createWorld3D } from './world3d.js';
import { WorldInput } from './worldInput.js';
import { createWorldTouchControls } from './touch.js';
import { initMobileShell } from '../mobile.js';
import { Progress, maxHpForLevel, damageScaleForLevel, CAMPS_NEEDED } from './progression.js';
import { EnemyAgent, EnemyManager } from './enemies.js';
import { createCameraRig, orbit, updateRig, worldMove, pickLockTarget } from './cameraRig.js';
import { skyState, formatClock } from './dayNight.js';
import { Minimap } from './minimap.js';
import { WorldHud } from './worldHud.js';
import { CAMPS, SHRINES, BOSS, ROAMERS, WORLD_RADIUS, DAY_LENGTH } from './config.js';

const PLAYER_COLOR = 0x35e4e8;
const ENEMY_COLOR = 0xff9b3d;
const BOSS_COLOR = 0xb78bff;
const STYLE_OF = { grunt: 'bandit', brute: 'brute', warden: 'warden' };
const TMP = new THREE.Vector3();

function safeStorage() {
  try { const s = window.localStorage; s.getItem('probe'); return s; } catch (e) { return null; }
}

// The open-world game controller: explore, lock on, fight, level up, rest, save.
export class WorldGame {
  constructor() {
    this.mount = document.querySelector('#scene');
    this.stage = createStage(this.mount);
    this.stage.camera.far = 700;
    this.terrain = createTerrain();
    this.world = createWorld3D(this.stage.scene, this.terrain);
    this.fx = new Effects(this.stage.scene);
    this.sfx = new Sfx();
    this.hud = new WorldHud();
    this.input = new WorldInput(this.stage.renderer.domElement);
    this.progress = new Progress(safeStorage());
    this.minimap = new Minimap(this.hud.el.minimap, this.hud.el.bigMap, this.terrain);
    this.rig = createCameraRig();
    this.touch = isTouchDevice();

    // The hero.
    this.player = new Fighter({ id: 'player', name: 'KAI' });
    this.player.groundAt = this.terrain.heightAt;
    this.player.boundsRadius = WORLD_RADIUS;
    this.player.blocked = this.terrain.blockedAt;
    this.playerModel = createFighterModel(FIGHTER_STYLES.kai);
    this.stage.scene.add(this.playerModel.root, this.playerModel.ground);

    // Enemies.
    this.enemies = new EnemyManager();
    this.models = new Map();   // Fighter -> model
    this.agentOf = new Map();  // Fighter -> EnemyAgent
    this.buildEnemies();

    // Health orbs and the lock-on marker.
    this.orbs = [];
    const orbGeo = new THREE.SphereGeometry(0.28, 10, 8);
    for (let i = 0; i < 16; i += 1) {
      const mesh = new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.7, 0.7), toneMapped: false }));
      mesh.visible = false; this.stage.scene.add(mesh);
      this.orbs.push({ mesh, life: 0, x: 0, y: 0, z: 0 });
    }
    this.reticle = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.55, 24),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 0.35, 0.4), transparent: true, depthTest: false, toneMapped: false, side: THREE.DoubleSide })
    );
    this.reticle.renderOrder = 20; this.reticle.visible = false; this.stage.scene.add(this.reticle);

    this.phase = 'title';
    this.paused = false; this.mapOpen = false;
    this.lock = null; this.lastTarget = { agent: null, time: -10 };
    this.time = 0; this.hitStop = 0; this.slow = 1; this.slowTimer = 0;
    this.deadTimer = 0; this.saveTimer = 0; this.hudTimer = 0; this.mapTimer = 0;
    this.lastDeny = -10; this.objTimer = 0; this.wasLocked = false;
    this.lastTime = performance.now();

    this.progress.load();
    this.applySaveToWorld();
    this.placePlayer();
    this.bindUi();
    this.hud.setMuteLabel(this.sfx.muted);
    this.hud.showTitle(true, this.progress.hasSave());
    this.hud.setHints(false);

    new ResizeObserver(() => this.stage.resize()).observe(this.mount);
    this.stage.resize();
    this.stage.renderer.setAnimationLoop(() => this.frame());
  }

  // ---------------------------------------------------------------- setup

  buildEnemies() {
    let n = 0;
    const add = (type, x, z, campId, wander) => {
      n += 1;
      const agent = new EnemyAgent({ id: `${type}-${n}`, type, home: { x, z }, campId, rng: mulberry32(1000 + n * 17), wander });
      const f = agent.fighter;
      f.groundAt = this.terrain.heightAt; f.boundsRadius = WORLD_RADIUS; f.blocked = this.terrain.blockedAt;
      f.reset(x, z, f.facing);
      const model = createFighterModel(FIGHTER_STYLES[STYLE_OF[type]]);
      model.ring.visible = false;
      this.stage.scene.add(model.root, model.ground);
      this.enemies.add(agent); this.models.set(f, model); this.agentOf.set(f, agent);
      agent.deadTime = 0;
      return agent;
    };
    CAMPS.forEach((c, ci) => {
      for (let i = 0; i < c.grunts; i += 1) {
        const a = (i / c.grunts) * Math.PI * 2 + ci; add('grunt', c.x + Math.cos(a) * 5, c.z + Math.sin(a) * 5, c.id, 3);
      }
      for (let i = 0; i < c.brutes; i += 1) add('brute', c.x + 1.5 - i * 3, c.z - 2, c.id, 1.5);
    });
    ROAMERS.forEach((r) => add('grunt', r.x, r.z, null, 10));
    this.boss = add('warden', BOSS.x, BOSS.z + 5, 'warden', 2);
  }

  // Enemies the player already beat (from a save) stay defeated.
  applySaveToWorld() {
    this.enemies.agents.forEach((a) => {
      const cleared = (a.campId && this.progress.campsCleared.has(a.campId)) || (a === this.boss && this.progress.bossDefeated);
      if (cleared) this.silentKill(a);
    });
    this.progress.campsCleared.forEach((id) => this.world.setCampCleared(id, true));
    this.progress.shrinesFound.forEach((id) => this.world.setShrineLit(id, true));
  }

  silentKill(agent) {
    const f = agent.fighter;
    f.dead = true; f.hp = 0; agent.rewarded = true; agent.deadTime = 99; agent.state = 'dead';
  }

  bindUi() {
    const click = (sel, fn) => { const el = document.querySelector(sel); if (el) el.addEventListener('click', (e) => { e.currentTarget.blur(); fn(); }); };
    click('#new-btn', () => this.startGame(false));
    click('#continue-btn', () => this.startGame(true));
    click('#resume-btn', () => this.togglePause());
    click('#quit-btn', () => { this.togglePause(); this.save(); this.toTitle(); });
    click('#mute-btn', () => { this.sfx.unlock(); this.hud.setMuteLabel(this.sfx.toggleMute()); });
    click('#prompt', () => this.tryInteract());

    this.input.onKey('Enter', () => { if (this.phase === 'title') this.startGame(this.progress.hasSave()); else if (this.paused) this.togglePause(); });
    this.input.onKey('Escape', () => this.togglePause());
    this.input.onKey('KeyP', () => this.togglePause());
    this.input.onKey('KeyM', () => this.toggleMap());
    this.input.onKey('KeyN', () => { this.sfx.unlock(); this.hud.setMuteLabel(this.sfx.toggleMute()); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.phase === 'play' && !this.paused) this.togglePause(); });
    window.addEventListener('beforeunload', () => this.save());

    if (this.touch) {
      this.input.touchMode = true;
      initMobileShell({ onPause: () => this.togglePause(), onMap: () => this.toggleMap() });
      createWorldTouchControls(document.querySelector('#touch'), document.querySelector('#look-pad'), this.input);
    }
  }

  placePlayer() {
    const cp = this.progress.checkpoint;
    this.player.reset(cp.x, cp.z, 0);
    this.applyLevel(true);
    this.rig.yaw = 0; // the camera starts behind a player who faces +z
    this.rig.pos = { x: cp.x, y: this.player.y + 5, z: cp.z - 6 };
    this.rig.look = { x: cp.x, y: this.player.y + 1.5, z: cp.z };
    this.lock = null;
  }

  applyLevel(heal) {
    const lv = this.progress.level;
    this.player.maxHp = maxHpForLevel(lv);
    this.player.damageScale = damageScaleForLevel(lv);
    if (heal) { this.player.hp = this.player.maxHp; this.player.stamina = 100; }
  }

  // ---------------------------------------------------------------- flow

  startGame(load) {
    this.sfx.unlock(); this.sfx.startAmbient();
    if (!load) {
      this.progress.wipe();
      this.enemies.agents.forEach((a) => { a.fighter.dead = false; a.rewarded = false; a.deadTime = 0; a.resetToHome(); });
      SHRINES.forEach((s) => this.world.setShrineLit(s.id, s.id === 'village'));
      CAMPS.forEach((c) => this.world.setCampCleared(c.id, false));
    } else {
      this.progress.load();
    }
    this.player.dead = false;
    this.placePlayer();
    this.phase = 'play';
    this.hud.showTitle(false, false);
    this.hud.setHints(true);
    this.hud.showDead(false);
    this.hud.banner(load ? 'WELCOME BACK' : 'THE VALLEY AWAITS', load ? `LEVEL ${this.progress.level}` : 'FOLLOW THE COMPASS', 2600);
    if (!this.touch && this.stage.renderer.domElement.requestPointerLock) this.stage.renderer.domElement.requestPointerLock();
  }

  toTitle() {
    this.phase = 'title';
    this.input.releasePointer();
    this.hud.setHints(false);
    this.hud.showTitle(true, this.progress.hasSave());
    this.hud.setTarget(null); this.hud.setBoss(false, 0, 1); this.hud.setPrompt('');
    this.lock = null;
  }

  togglePause() {
    if (this.mapOpen) { this.toggleMap(); return; }
    if (this.phase !== 'play' && this.phase !== 'dead') return;
    this.paused = !this.paused;
    this.hud.showPause(this.paused);
    this.input.clearEdges(); this.input.consumeLook();
    this.lastTime = performance.now();
    if (this.paused) this.input.releasePointer();
    else if (!this.touch && this.stage.renderer.domElement.requestPointerLock) this.stage.renderer.domElement.requestPointerLock();
  }

  toggleMap() {
    if (this.phase !== 'play' || this.paused) return;
    this.mapOpen = !this.mapOpen;
    this.hud.showMap(this.mapOpen);
    if (this.mapOpen) { this.input.releasePointer(); this.drawMap(0); }
    this.lastTime = performance.now();
  }

  save() {
    if (this.phase === 'title' && !this.progress.hasSave()) return;
    this.progress.save();
  }

  die() {
    if (this.phase !== 'play') return;
    this.phase = 'dead'; this.deadTimer = 0; this.lock = null;
    this.hud.showDead(true); this.sfx.play('lose'); this.hud.showCombo(0);
  }

  respawn() {
    const cp = this.progress.checkpoint;
    this.player.dead = false;
    this.player.reset(cp.x, cp.z, 0);
    this.applyLevel(true);
    this.enemies.resetLiving();
    this.lock = null;
    this.hud.showDead(false);
    this.phase = 'play';
    const shrine = SHRINES.find((s) => s.id === cp.id);
    this.hud.toast(`Returned to ${shrine ? shrine.name : 'the village'}`, 'warn');
  }

  // ---------------------------------------------------------------- loop

  frame() {
    const now = performance.now();
    const raw = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    if (this.paused || this.mapOpen) { this.stage.render(raw); return; }
    this.time += raw;

    // Losing pointer capture (Esc in the browser) pauses the game.
    if (this.wasLocked && !this.input.locked && this.phase === 'play' && !this.touch) this.togglePause();
    this.wasLocked = this.input.locked;

    let dt = raw;
    if (this.hitStop > 0) { this.hitStop -= raw; dt = raw * 0.05; }
    if (this.slowTimer > 0) { this.slowTimer -= raw; this.slow = this.slowTimer > 0 ? 0.35 : 1; }
    dt *= this.slow;

    if (this.phase === 'title') this.updateTitle(raw);
    else this.update(dt, raw);
    this.stage.render(raw);
  }

  updateTitle(raw) {
    const sky = skyState(this.progress.timeOfDay);
    this.progress.timeOfDay = (this.progress.timeOfDay + raw / (DAY_LENGTH * 2)) % 1;
    const a = this.time * 0.06;
    const px = Math.cos(a) * 46; const pz = Math.sin(a) * 46;
    const py = Math.max(this.terrain.heightAt(px, pz), 0) + 20;
    const pos = { x: px, y: py, z: pz }; const look = { x: 0, y: 6, z: 0 };
    this.stage.placeCamera(raw, pos, look);
    this.world.update(this.time, raw, sky, { x: 0, y: 0, z: 0 }, pos);
    this.enemies.agents.forEach((a2) => { const m = this.models.get(a2.fighter); m.root.visible = false; m.ground.visible = false; });
    this.playerModel.root.visible = false; this.playerModel.ground.visible = false;
  }

  update(dt, raw) {
    const player = this.player;
    const events = [];
    const alive = this.phase === 'play' && !player.dead;

    // --- player input -> intent
    let intent = NO_INTENT; let actions = { lock: false, interact: false };
    if (alive) {
      const sampled = this.input.sample(raw);
      intent = sampled.intent; actions = sampled.actions;
      const look = this.input.consumeLook();
      if (!this.lock) orbit(this.rig, look.x, look.y);
      if (actions.lock) this.toggleLock();
      if (actions.interact) this.tryInteract();
    } else {
      this.input.clearEdges(); this.input.consumeLook();
    }

    const w = worldMove(this.rig.yaw, intent.moveX, intent.moveZ);
    const pIntent = { ...intent, moveX: w.x, moveZ: w.z };
    player.update(dt, pIntent, this.facingTarget(w, pIntent), events);

    // --- enemies
    const results = this.enemies.update(dt, player, events, this.stage.quality.updateRadius);
    this.separateAll();
    this.handleEvents(events);
    this.processResults(results);

    // --- lock-on housekeeping
    if (this.lock && (this.lock.dead || Math.hypot(this.lock.fighter.x - player.x, this.lock.fighter.z - player.z) > 32)) {
      this.lock = this.pickLock(null);
    }

    // --- world clock, shrines, pickups
    if (this.phase === 'play' || this.phase === 'dead') {
      this.progress.timeOfDay = (this.progress.timeOfDay + dt / DAY_LENGTH) % 1;
      this.progress.playTime += raw;
      this.saveTimer += raw;
      if (this.saveTimer > 25 && this.phase === 'play') { this.saveTimer = 0; this.progress.save(); }
    }
    if (this.phase === 'play') { this.checkShrines(); this.updateOrbs(dt); }
    if (this.phase === 'dead') {
      this.deadTimer += raw;
      if (this.deadTimer > 3.2) this.respawn();
    }

    // --- visuals
    this.playerModel.root.visible = true; this.playerModel.ground.visible = true;
    this.playerModel.update(dt, this.time, player);
    this.updateEnemyVisuals(dt);
    this.fx.update(dt);

    const sky = skyState(this.progress.timeOfDay);
    const engaged = this.enemies.engaged().length;
    updateRig(this.rig, raw, {
      target: { x: player.x, y: player.y, z: player.z },
      lockTarget: this.lock ? { x: this.lock.fighter.x, y: this.lock.fighter.y, z: this.lock.fighter.z } : null,
      heightAt: this.terrain.heightAt, sprinting: player.sprinting, fightAmount: Math.min(1, engaged / 3)
    });
    this.stage.placeCamera(raw, this.rig.pos, this.rig.look);
    this.world.update(this.time, raw, sky, { x: player.x, y: player.y, z: player.z }, this.stage.camera.position);
    this.sfx.setAmbient(sky.isNight ? 0.9 : 0.4, 380 + Math.max(0, player.y) * 12);
    this.updateReticle();
    this.updateHud(raw, sky);
  }

  // What the player faces: the lock-on target, a nearby enemy while attacking, or the walking direction.
  facingTarget(move, intent) {
    const p = this.player;
    if (this.lock && !this.lock.dead) return this.lock.fighter;
    if (intent.attack || p.attack) {
      let best = null; let bd = 3.8;
      for (const a of this.enemies.agents) {
        if (a.dead || !a.awake) continue;
        const dx = a.fighter.x - p.x; const dz = a.fighter.z - p.z; const d = Math.hypot(dx, dz);
        if (d >= bd) continue;
        const dot = (Math.sin(p.facing) * dx + Math.cos(p.facing) * dz) / Math.max(d, 0.001);
        if (dot > 0.1) { best = a; bd = d; }
      }
      if (best) return best.fighter;
    }
    const len = Math.hypot(move.x, move.z);
    const dir = len > 0.1 ? { x: move.x / len, z: move.z / len } : { x: Math.sin(p.facing), z: Math.cos(p.facing) };
    return { x: p.x + dir.x * 5, z: p.z + dir.z * 5 };
  }

  separateAll() {
    const list = [this.player];
    this.enemies.agents.forEach((a) => { if (!a.dead && a.awake) list.push(a.fighter); });
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i]; const b = list[j];
        if (Math.abs(a.x - b.x) < 1.4 && Math.abs(a.z - b.z) < 1.4) separate(a, b, 0.95);
      }
    }
  }

  // ---------------------------------------------------------------- lock-on

  pickLock(exclude) {
    const cands = this.enemies.agents.filter((a) => !a.dead && a.awake && a !== exclude)
      .map((a) => ({ x: a.fighter.x, z: a.fighter.z, agent: a }));
    const best = pickLockTarget(this.player, this.rig.yaw, cands, 24);
    return best ? best.agent : null;
  }

  toggleLock() {
    if (this.lock) { this.lock = null; return; }
    this.lock = this.pickLock(null);
    if (this.lock) this.sfx.play('ui');
  }

  updateReticle() {
    const a = this.lock;
    if (!a || a.dead) { this.reticle.visible = false; return; }
    const f = a.fighter;
    this.reticle.visible = true;
    this.reticle.position.set(f.x, f.y + 2.7 * (a.def.scale || 1), f.z);
    this.reticle.lookAt(this.stage.camera.position);
    this.reticle.scale.setScalar(1 + Math.sin(this.time * 6) * 0.08);
  }

  // ---------------------------------------------------------------- shrines

  nearestShrine() {
    let best = null; let bd = Infinity;
    for (const s of SHRINES) {
      const d = Math.hypot(s.x - this.player.x, s.z - this.player.z);
      if (d < bd) { bd = d; best = s; }
    }
    return { shrine: best, dist: bd };
  }

  checkShrines() {
    for (const s of SHRINES) {
      if (Math.hypot(s.x - this.player.x, s.z - this.player.z) < 10 && this.progress.findShrine(s.id)) {
        this.world.setShrineLit(s.id, true);
        this.sfx.play('discover');
        this.hud.toast(`Discovered: ${s.name}`, 'good');
        this.progress.save();
      }
    }
    const { shrine, dist } = this.nearestShrine();
    this.hud.setPrompt(dist < 4.6 && !this.player.dead ? (this.touch ? `TAP TO REST · ${shrine.name.toUpperCase()}` : `F — REST AT ${shrine.name.toUpperCase()}`) : '');
  }

  tryInteract() {
    if (this.phase !== 'play' || this.player.dead) return;
    const { shrine, dist } = this.nearestShrine();
    if (dist > 4.6) return;
    if (this.enemies.engaged().length > 0) { this.hud.toast('Enemies are too close to rest', 'warn'); return; }
    this.progress.setCheckpoint(shrine);
    this.progress.findShrine(shrine.id);
    this.world.setShrineLit(shrine.id, true);
    this.player.hp = this.player.maxHp; this.player.stamina = 100; this.player.energy = Math.max(this.player.energy, 25);
    this.enemies.resetLiving();
    this.fx.shockwave(shrine.x, shrine.z, { color: 0x62e8ff, radius: 7, life: 0.9, y: this.world.shrines[0].y + 0.2 });
    this.fx.burst(this.player.x, this.player.y + 1.5, this.player.z, { color: 0x62e8ff, count: 24, speed: 4, gravity: -1, life: 0.9 });
    this.sfx.play('rest');
    this.progress.save();
    this.hud.toast('Rested · checkpoint saved', 'good');
  }

  // ---------------------------------------------------------------- XP, drops, quests

  gainXp(amount) {
    const gained = this.progress.addXp(amount);
    this.hud.toast(`+${amount} XP`, 'xp');
    if (gained > 0) {
      this.applyLevel(true);
      this.sfx.play('levelup');
      this.hud.banner(`LEVEL ${this.progress.level}`, 'STRONGER AND TOUGHER', 2200, 'win');
      this.fx.shockwave(this.player.x, this.player.z, { color: 0xffd36a, radius: 5, life: 0.8, y: this.player.y + 0.1 });
      this.progress.save();
    }
  }

  spawnOrb(x, y, z) {
    const o = this.orbs.find((q) => q.life <= 0);
    if (!o) return;
    o.life = 25; o.x = x + (Math.random() - 0.5) * 1.6; o.z = z + (Math.random() - 0.5) * 1.6; o.y = this.terrain.heightAt(o.x, o.z) + 0.8;
    o.mesh.visible = true;
  }

  updateOrbs(dt) {
    for (const o of this.orbs) {
      if (o.life <= 0) continue;
      o.life -= dt;
      if (o.life <= 0) { o.mesh.visible = false; continue; }
      o.mesh.position.set(o.x, o.y + Math.sin(this.time * 3 + o.x) * 0.15, o.z);
      o.mesh.scale.setScalar(o.life < 4 ? 0.5 + 0.5 * Math.abs(Math.sin(this.time * 10)) : 1);
      if (Math.hypot(o.x - this.player.x, o.z - this.player.z) < 1.9 && Math.abs(o.y - this.player.y) < 3) {
        o.life = 0; o.mesh.visible = false;
        const heal = Math.round(this.player.maxHp * 0.14);
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
        this.sfx.play('pickup');
        const s = this.project({ x: o.x, y: o.y + 1.2, z: o.z });
        this.hud.floatText(s.x, s.y, `+${heal}`, 'good');
      }
    }
  }

  processResults(results) {
    for (const r of results) {
      if (r.type === 'enemyDefeated') {
        this.progress.kills += 1;
        this.gainXp(r.xp);
        const f = r.agent.fighter;
        const drops = r.agent.type === 'brute' ? 2 : r.agent.type === 'grunt' ? 1 : 0;
        for (let i = 0; i < drops; i += 1) this.spawnOrb(f.x, f.y, f.z);
        if (r.agent.type === 'warden') this.onBossDefeated();
      } else if (r.type === 'campCleared' && CAMPS.some((c) => c.id === r.campId)) {
        if (this.progress.clearCamp(r.campId)) {
          const camp = CAMPS.find((c) => c.id === r.campId);
          this.world.setCampCleared(r.campId, true);
          this.hud.banner(`${camp.name.toUpperCase()} CLEARED`, 'CAMP BROKEN', 2400, 'win');
          this.sfx.play('win');
          if (this.progress.campsCleared.size === CAMPS_NEEDED) this.hud.toast('Quest complete: Break the bandit camps', 'good');
          this.progress.save();
        }
      }
    }
  }

  onBossDefeated() {
    this.progress.bossDefeated = true;
    this.hud.banner('THE WARDEN HAS FALLEN', 'VALLEY SAVED', 5000, 'win');
    this.hud.toast('Quest complete: Defeat The Warden', 'good');
    this.sfx.play('win');
    this.slow = 0.35; this.slowTimer = 1.6;
    this.progress.save();
  }

  // ---------------------------------------------------------------- events (combat feedback)

  project(p) {
    TMP.set(p.x, p.y, p.z).project(this.stage.camera);
    return { x: (TMP.x * 0.5 + 0.5) * this.mount.clientWidth, y: (-TMP.y * 0.5 + 0.5) * this.mount.clientHeight };
  }

  handleEvents(events) {
    const { fx, sfx, hud, stage, player } = this;
    for (let i = 0; i < events.length; i += 1) {
      const e = events[i];
      switch (e.type) {
        case 'attackStart':
          if (e.fighter === player || Math.hypot(e.fighter.x - player.x, e.fighter.z - player.z) < 14) {
            sfx.play(e.kind === 'light' ? 'whooshLight' : e.kind === 'heavy' ? 'whooshHeavy' : 'whooshSpecial');
          }
          break;

        case 'attackActive': {
          const attacker = e.fighter;
          if (e.kind === 'special') {
            const color = attacker === player ? PLAYER_COLOR : this.colorOf(attacker);
            const x0 = attacker.x + Math.sin(attacker.facing) * 1.4; const z0 = attacker.z + Math.cos(attacker.facing) * 1.4;
            fx.shockwave(x0, z0, { color, radius: 3.6, life: 0.5, y: attacker.y + 0.08 });
            fx.burst(x0, attacker.y + 1.4, z0, { color, count: 22, speed: 7, life: 0.5 });
            if (attacker === player) stage.kickFov(3);
          }
          if (attacker === player) {
            resolveAttackAgainst(player, this.enemies.agents.filter((a) => !a.dead).map((a) => a.fighter), events);
          } else if (!player.dead) {
            resolveAttackAgainst(attacker, [player], events);
          }
          break;
        }

        case 'hit': {
          const byPlayer = e.attacker === player;
          const big = e.kind === 'special' ? 1 : e.kind === 'heavy' ? 0.65 : 0.35;
          const color = byPlayer ? PLAYER_COLOR : this.colorOf(e.attacker);
          const p = e.point;
          fx.flash(p.x, p.y, p.z, { color: 0xffffff, size: 0.45 + big * 0.7 });
          fx.burst(p.x, p.y, p.z, { color, count: Math.round(10 + big * 20), speed: 4 + big * 5 });
          sfx.play(e.kind === 'light' ? 'hitLight' : e.kind === 'heavy' ? 'hitHeavy' : 'hitSpecial');
          const model = this.models.get(e.defender) || this.playerModel;
          model.flash(1);
          const s = this.project({ x: p.x, y: p.y + 0.5, z: p.z });
          hud.floatText(s.x, s.y, `-${e.damage}`, byPlayer ? (big > 0.9 ? 'crit' : 'player') : 'enemy');
          if (byPlayer) {
            stage.addShake(0.25 + big * 0.45); stage.kickFov(big * 3);
            this.hitStop = Math.max(this.hitStop, 0.035 + big * 0.07);
            hud.showCombo(e.combo);
            this.lastTarget = { agent: this.agentOf.get(e.defender), time: this.time };
          } else {
            stage.addShake(0.35 + big * 0.4); hud.hurtFlash();
            this.hitStop = Math.max(this.hitStop, 0.05);
          }
          break;
        }

        case 'block': {
          const p = e.point;
          fx.burst(p.x, p.y, p.z, { color: 0x9fd8ff, count: 8, speed: 3.5, life: 0.3, size: 0.8 });
          sfx.play('block'); stage.addShake(0.12);
          const s = this.project({ x: p.x, y: p.y + 0.5, z: p.z });
          hud.floatText(s.x, s.y, 'BLOCK', 'block');
          break;
        }

        case 'guardBreak': {
          const p = e.point;
          fx.shockwave(p.x, p.z, { color: 0xffd36a, radius: 2.4, life: 0.4, y: p.y - 1.4 });
          sfx.play('guardBreak'); stage.addShake(0.5);
          const s = this.project({ x: p.x, y: p.y + 0.9, z: p.z });
          hud.floatText(s.x, s.y, 'GUARD BREAK!', 'crit');
          break;
        }

        case 'dodge':
          if (e.fighter === player) { const s = this.project({ x: player.x, y: player.y + 2.4, z: player.z }); hud.floatText(s.x, s.y, 'DODGE', 'block'); }
          break;

        case 'ko': {
          const p = e.point;
          fx.burst(p.x, p.y, p.z, { color: e.defender === player ? 0xff5252 : PLAYER_COLOR, count: 30, speed: 8, life: 0.7 });
          sfx.play('ko'); stage.addShake(e.defender === this.boss.fighter ? 1 : 0.7);
          this.hitStop = Math.max(this.hitStop, 0.14);
          if (e.defender === player) this.die();
          break;
        }

        case 'dash':
          fx.burst(e.fighter.x, e.fighter.y + 0.1, e.fighter.z, { color: 0x8fa6c0, count: 7, speed: 2.4, gravity: 2, size: 1.5, life: 0.45 });
          if (e.fighter === player) sfx.play('dash');
          break;

        case 'jump': if (e.fighter === player) sfx.play('jump'); break;

        case 'land':
          fx.burst(e.fighter.x, e.fighter.y + 0.1, e.fighter.z, { color: 0x8fa6c0, count: 5, speed: 2, gravity: 2, size: 1.3, life: 0.35 });
          if (e.fighter === player) sfx.play('land');
          break;

        case 'noEnergy':
          if (e.fighter === player && this.time - this.lastDeny > 0.8) { this.lastDeny = this.time; sfx.play('deny'); hud.toast('Special needs 50 energy', 'warn'); }
          break;

        default: break;
      }
    }
  }

  colorOf(fighter) {
    return fighter === this.boss.fighter ? BOSS_COLOR : ENEMY_COLOR;
  }

  // ---------------------------------------------------------------- visuals

  updateEnemyVisuals(dt) {
    const p = this.player;
    for (const a of this.enemies.agents) {
      const f = a.fighter; const m = this.models.get(f);
      if (a.dead) a.deadTime = (a.deadTime ?? 0) + dt;
      const dist = Math.hypot(f.x - p.x, f.z - p.z);
      const show = dist < this.stage.quality.updateRadius + 25 && !(a.dead && a.deadTime > 6);
      m.root.visible = show; m.ground.visible = show;
      if (!show) continue;
      m.ring.visible = a === this.lock;
      m.update(dt, this.time, f);
    }
  }

  updateHud(raw, sky) {
    const { hud, player, progress } = this;
    hud.setPlayer(player, progress);
    hud.setClock(formatClock(progress.timeOfDay));

    // Target frame: the locked enemy, or whoever we hit in the last few seconds.
    let target = this.lock;
    if (!target && this.lastTarget.agent && this.time - this.lastTarget.time < 3.5 && !this.lastTarget.agent.dead) target = this.lastTarget.agent;
    if (target && target !== this.boss) hud.setTarget(target.def.name.toUpperCase(), target.fighter.hp, target.fighter.maxHp);
    else hud.setTarget(null);
    const bossActive = !this.boss.dead && this.boss.state === 'alert';
    hud.setBoss(bossActive, this.boss.fighter.hp, this.boss.fighter.maxHp);

    this.objTimer -= raw;
    if (this.objTimer <= 0) {
      this.objTimer = 0.25;
      hud.setQuests(progress.getQuests());
    }
    const obj = progress.objective(player);
    if (obj.x === null) hud.setObjective(obj.text, null, null);
    else {
      const dx = obj.x - player.x; const dz = obj.z - player.z;
      hud.setObjective(obj.text, Math.hypot(dx, dz), this.rig.yaw - Math.atan2(dx, dz));
    }

    this.mapTimer -= raw;
    if (this.mapTimer <= 0) { this.mapTimer = 1 / 15; this.drawMap(raw, obj); }
  }

  drawMap(dt, obj = null) {
    const p = this.player;
    this.minimap.draw({
      player: { x: p.x, z: p.z, yaw: p.facing },
      camps: CAMPS.map((c) => ({ x: c.x, z: c.z, cleared: this.progress.campsCleared.has(c.id) })),
      shrines: SHRINES.map((s) => ({ x: s.x, z: s.z, found: this.progress.shrinesFound.has(s.id) })),
      boss: { x: BOSS.x, z: BOSS.z, alive: !this.progress.bossDefeated },
      enemies: this.enemies.agents.filter((a) => !a.dead && a.state === 'alert').map((a) => ({ x: a.fighter.x, z: a.fighter.z })),
      objective: obj || this.progress.objective(p)
    }, dt, this.mapOpen);
  }
}
