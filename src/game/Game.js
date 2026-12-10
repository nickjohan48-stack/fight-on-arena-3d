import * as THREE from 'three';
import { createStage } from '../render/stage.js';
import { createArena } from '../render/arena.js';
import { Effects } from '../render/fx.js';
import { createFighterModel, FIGHTER_STYLES } from '../render/fighterModel.js';
import { Hud } from '../ui/hud.js';
import { Sfx } from '../audio/sfx.js';
import { Input } from '../input/input.js';
import { createTouchControls, isTouchDevice } from '../input/touch.js';
import { initMobileShell } from '../mobile.js';
import { Fighter, separate, NO_INTENT } from './fighter.js';
import { resolveAttack } from './resolve.js';
import { Match, decideTimeUp } from './match.js';
import { CpuBrain } from './ai.js';
import { CHARACTERS, DIFFICULTIES, MIN_SEPARATION, START_DISTANCE } from './config.js';

const PLAYER_COLOR = CHARACTERS.kai.accent;
const ENEMY_COLOR = CHARACTERS.vex.accent;
const TMP = new THREE.Vector3();

// The game controller: owns every part and runs the title -> round -> match flow.
export class Game {
  constructor() {
    this.mount = document.querySelector('#scene');
    this.stage = createStage(this.mount);
    this.arena = createArena(this.stage.scene);
    this.fx = new Effects(this.stage.scene);
    this.hud = new Hud();
    this.sfx = new Sfx();
    this.input = new Input();

    this.player = new Fighter({ id: 'player', name: CHARACTERS.kai.name });
    this.enemy = new Fighter({ id: 'enemy', name: CHARACTERS.vex.name });
    this.models = {
      player: createFighterModel(FIGHTER_STYLES.kai),
      enemy: createFighterModel(FIGHTER_STYLES.vex)
    };
    for (const m of Object.values(this.models)) this.stage.scene.add(m.root, m.ground);

    this.match = new Match();
    this.difficultyKey = 'normal';
    try {
      const saved = localStorage.getItem('fightOn.difficulty');
      if (saved && DIFFICULTIES[saved]) this.difficultyKey = saved;
    } catch (e) { /* storage unavailable */ }
    this.brain = new CpuBrain(DIFFICULTIES[this.difficultyKey]);

    this.phase = 'title';
    this.paused = false;
    this.phaseTimer = 0;
    this.introStep = 0;
    this.pending = null;
    this.time = 0;
    this.hitStop = 0;
    this.slow = 1;
    this.slowTimer = 0;
    this.lastDeny = -10;
    this.lastHp = { player: -1, enemy: -1 };
    this.lastTime = performance.now();

    this.layoutFighters();
    this.bindUi();
    this.refreshDifficultyUi();
    this.hud.setPips(this.match.wins);
    this.hud.setMuteLabel(this.sfx.muted);
    this.hud.showTitle(true);
    this.hud.setHintsVisible(false);
    this.syncHud(true);

    new ResizeObserver(() => this.stage.resize()).observe(this.mount);
    this.stage.resize();
    this.stage.renderer.setAnimationLoop(() => this.frame());
  }

  // ---------------------------------------------------------------- setup

  bindUi() {
    const q = (s) => document.querySelector(s);
    const click = (selector, fn) => {
      const el = q(selector);
      if (el) el.addEventListener('click', (e) => { e.currentTarget.blur(); fn(); });
    };
    click('#start-btn', () => this.confirm());
    click('#rematch', () => this.confirm());
    click('#resume-btn', () => this.togglePause());
    click('#menu-btn', () => this.toMenu());
    click('#pause-menu-btn', () => { this.togglePause(); this.toMenu(); });
    click('#mute-btn', () => { this.sfx.unlock(); this.hud.setMuteLabel(this.sfx.toggleMute()); this.sfx.play('ui'); });
    document.querySelectorAll('.diff-btn').forEach((b) => {
      b.addEventListener('click', () => { this.sfx.unlock(); this.setDifficulty(b.dataset.diff); this.sfx.play('ui'); });
    });

    this.input.onKey('Enter', () => this.confirm());
    this.input.onKey('Space', () => { if (this.phase === 'title' || this.phase === 'matchEnd') this.confirm(); });
    this.input.onKey('Escape', () => this.togglePause());
    this.input.onKey('KeyP', () => this.togglePause());
    this.input.onKey('KeyM', () => { this.sfx.unlock(); this.hud.setMuteLabel(this.sfx.toggleMute()); });
    ['Digit1', 'Digit2', 'Digit3'].forEach((code, index) => {
      this.input.onKey(code, () => {
        if (this.phase === 'title') this.setDifficulty(['easy', 'normal', 'hard'][index]);
      });
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && !this.paused && ['intro', 'fight'].includes(this.phase)) this.togglePause();
    });

    const touchRoot = q('#touch');
    if (touchRoot && isTouchDevice()) {
      createTouchControls(touchRoot, this.input);
      initMobileShell({ onPause: () => this.togglePause() });
      const start = q('#start-btn');
      if (start) start.textContent = 'TAP TO FIGHT';
    }
  }

  setDifficulty(key) {
    if (!DIFFICULTIES[key]) return;
    this.difficultyKey = key;
    this.brain.setDifficulty(DIFFICULTIES[key]);
    try { localStorage.setItem('fightOn.difficulty', key); } catch (e) { /* ignore */ }
    this.refreshDifficultyUi();
  }

  refreshDifficultyUi() {
    document.querySelectorAll('.diff-btn').forEach((b) => b.classList.toggle('active', b.dataset.diff === this.difficultyKey));
    this.hud.setEnemyLabel(`CPU · ${DIFFICULTIES[this.difficultyKey].label}`);
  }

  layoutFighters() {
    this.player.reset(-START_DISTANCE / 2, 0, Math.PI / 2);
    this.enemy.reset(START_DISTANCE / 2, 0, -Math.PI / 2);
    this.models.player.reset();
    this.models.enemy.reset();
  }

  // ---------------------------------------------------------------- flow

  // Enter / Space / Start button: start, rematch or resume depending on where we are.
  confirm() {
    this.sfx.unlock();
    if (this.paused) { this.togglePause(); return; }
    if (this.phase === 'title') {
      this.hud.showTitle(false);
      this.sfx.play('ui');
      this.sfx.startMusic();
      this.beginMatch();
    } else if (this.phase === 'matchEnd') {
      this.hud.hideEnd();
      this.sfx.play('ui');
      this.beginMatch();
    }
  }

  toMenu() {
    this.paused = false;
    this.hud.showPause(false);
    this.hud.hideEnd();
    this.hud.hideBanner();
    this.hud.showCombo('player', 0);
    this.phase = 'title';
    this.pending = null;
    this.layoutFighters();
    this.syncHud(true);
    this.hud.setHintsVisible(false);
    this.hud.showTitle(true);
  }

  togglePause() {
    if (!['intro', 'fight', 'ko', 'roundEnd'].includes(this.phase) && !this.paused) return;
    this.paused = !this.paused;
    this.hud.showPause(this.paused);
    this.input.clearEdges();
    this.lastTime = performance.now();
  }

  beginMatch() {
    this.match.reset();
    this.hud.setPips(this.match.wins);
    this.hud.setHintsVisible(true);
    this.startRound();
  }

  startRound() {
    this.match.startRound();
    this.layoutFighters();
    this.hud.setRound(this.match.round);
    this.hud.setTimer(this.match.timeLeft);
    this.hud.showCombo('player', 0);
    this.lastHp = { player: -1, enemy: -1 };
    this.syncHud(true);
    this.phase = 'intro';
    this.phaseTimer = 0;
    this.introStep = 0;
    this.pending = null;
    this.slow = 1; this.slowTimer = 0;
  }

  beginKo(winner, reason) {
    this.pending = { winner, reason, timer: reason === 'ko' ? 1.9 : 1.5 };
    this.phase = 'ko';
    if (reason === 'time') {
      this.hud.banner('TIME UP', '', 0, 'warn');
      this.sfx.play('round');
    } else {
      this.hud.banner('K.O.', '', 0, 'ko');
    }
  }

  finishRound() {
    const { winner, reason } = this.pending;
    this.match.endRound(winner);
    this.hud.setPips(this.match.wins);
    if (winner === 'player') this.models.player.setVictory(true);
    if (winner === 'enemy') this.models.enemy.setVictory(true);
    const names = { player: CHARACTERS.kai.name, enemy: CHARACTERS.vex.name };
    if (winner) {
      this.hud.banner(`${names[winner]} WINS`, `ROUND ${this.match.round}`, 0, winner === 'player' ? 'win' : 'lose');
      this.sfx.play(winner === 'player' ? 'win' : 'lose');
    } else {
      this.hud.banner('DRAW', reason === 'time' ? 'TIME UP' : '', 0, 'warn');
    }
    this.phase = 'roundEnd';
    this.phaseTimer = 0;
    this.slow = 1; this.slowTimer = 0;
  }

  endMatch() {
    this.hud.hideBanner();
    this.phase = 'matchEnd';
    this.hud.setHintsVisible(false);
    const w = this.match.winner;
    const score = `${this.match.wins.player}  —  ${this.match.wins.enemy}`;
    if (w === 'player') {
      this.hud.showEnd({ title: 'VICTORY', tone: 'win', score, copy: 'Kai takes the arena. Think you can beat a tougher opponent?' });
      this.sfx.play('win');
    } else if (w === 'enemy') {
      this.hud.showEnd({ title: 'DEFEAT', tone: 'lose', score, copy: 'Vex wins this time. Block, dash and counter, then go again.' });
      this.sfx.play('lose');
    } else {
      this.hud.showEnd({ title: 'DRAW', tone: 'warn', score, copy: 'Evenly matched. One more round to settle it?' });
    }
  }

  // ---------------------------------------------------------------- loop

  frame() {
    const now = performance.now();
    const raw = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    if (this.paused) {
      this.stage.render(raw);
      return;
    }
    this.time += raw;

    let dt = raw;
    if (this.hitStop > 0) { this.hitStop -= raw; dt = raw * 0.04; }
    if (this.slowTimer > 0) {
      this.slowTimer -= raw;
      this.slow = this.slowTimer > 0 ? 0.32 : 1;
    }
    dt *= this.slow;

    this.update(dt, raw);
    this.stage.render(raw);
  }

  update(dt, raw) {
    const events = [];
    const fighting = this.phase === 'fight';
    let pIntent = NO_INTENT; let eIntent = NO_INTENT;
    if (fighting) {
      pIntent = this.input.sample();
      eIntent = this.brain.decide(dt, this.enemy, this.player);
    } else {
      this.input.clearEdges();
    }

    this.player.update(dt, pIntent, this.enemy, events);
    this.enemy.update(dt, eIntent, this.player, events);
    if (!this.player.dead && !this.enemy.dead) separate(this.player, this.enemy, MIN_SEPARATION);

    this.handleEvents(events);
    this.updatePhase(dt, raw);

    this.models.player.update(dt, this.time, this.player);
    this.models.enemy.update(dt, this.time, this.enemy);
    this.fx.update(dt);
    this.arena.update(this.time, raw);
    this.stage.updateCamera(raw, this.player, this.enemy, this.phase === 'title' ? 'orbit' : 'follow');
    this.syncHud(false);
  }

  updatePhase(dt, raw) {
    switch (this.phase) {
      case 'intro': {
        this.phaseTimer += raw;
        if (this.introStep === 0) {
          this.hud.banner(`ROUND ${this.match.round}`, 'GET READY', 0);
          this.sfx.play('round');
          this.introStep = 1;
        } else if (this.introStep === 1 && this.phaseTimer > 1.3) {
          this.hud.banner('FIGHT!', '', 800, 'fight');
          this.sfx.play('fight');
          this.introStep = 2;
        } else if (this.introStep === 2 && this.phaseTimer > 1.65) {
          this.phase = 'fight';
        }
        break;
      }
      case 'fight':
        if (this.match.tick(dt)) this.beginKo(decideTimeUp(this.player, this.enemy), 'time');
        break;
      case 'ko':
        this.pending.timer -= raw;
        if (this.pending.timer <= 0) this.finishRound();
        break;
      case 'roundEnd':
        this.phaseTimer += raw;
        if (this.phaseTimer > 2.5) {
          this.hud.hideBanner();
          if (this.match.over) this.endMatch(); else this.startRound();
        }
        break;
      default:
        break;
    }
  }

  // ---------------------------------------------------------------- events

  project(point) {
    TMP.set(point.x, point.y, point.z).project(this.stage.camera);
    return {
      x: (TMP.x * 0.5 + 0.5) * this.mount.clientWidth,
      y: (-TMP.y * 0.5 + 0.5) * this.mount.clientHeight
    };
  }

  sideOf(fighter) { return fighter === this.player ? 'player' : 'enemy'; }

  handleEvents(events) {
    const { fx, sfx, hud, stage } = this;
    for (let i = 0; i < events.length; i += 1) {
      const e = events[i];
      switch (e.type) {
        case 'attackStart':
          sfx.play(e.kind === 'light' ? 'whooshLight' : e.kind === 'heavy' ? 'whooshHeavy' : 'whooshSpecial');
          break;

        case 'attackActive': {
          const foe = e.fighter === this.player ? this.enemy : this.player;
          if (e.kind === 'special') {
            const color = e.fighter === this.player ? PLAYER_COLOR : ENEMY_COLOR;
            const fx0 = e.fighter.x + Math.sin(e.fighter.facing) * 1.4;
            const fz0 = e.fighter.z + Math.cos(e.fighter.facing) * 1.4;
            fx.shockwave(fx0, fz0, { color, radius: 3.6, life: 0.5 });
            fx.shockwave(fx0, fz0, { color: 0xffffff, radius: 2.2, life: 0.3, y: 0.09 });
            fx.burst(fx0, 1.4, fz0, { color, count: 22, speed: 7, life: 0.5 });
            stage.kickFov(3);
          }
          resolveAttack(e.fighter, foe, events);
          break;
        }

        case 'hit': {
          const big = e.kind === 'special' ? 1 : e.kind === 'heavy' ? 0.65 : 0.35;
          const color = e.attacker === this.player ? PLAYER_COLOR : ENEMY_COLOR;
          const p = e.point;
          fx.flash(p.x, p.y, p.z, { color: 0xffffff, size: 0.45 + big * 0.7 });
          fx.burst(p.x, p.y, p.z, { color, count: Math.round(10 + big * 20), speed: 4 + big * 5 });
          fx.burst(p.x, p.y, p.z, { color: 0xffffff, count: 5, speed: 3, life: 0.3, size: 0.8 });
          sfx.play(e.kind === 'light' ? 'hitLight' : e.kind === 'heavy' ? 'hitHeavy' : 'hitSpecial');
          stage.addShake(0.3 + big * 0.5);
          stage.kickFov(big * 3);
          this.hitStop = Math.max(this.hitStop, 0.035 + big * 0.07);
          this.models[this.sideOf(e.defender)].flash(1);
          const s = this.project({ x: p.x, y: p.y + 0.5, z: p.z });
          hud.floatText(s.x, s.y, `-${e.damage}`, big > 0.9 ? 'crit' : e.attacker === this.player ? 'player' : 'enemy');
          hud.showCombo(this.sideOf(e.attacker), e.combo);
          break;
        }

        case 'block': {
          const p = e.point;
          fx.burst(p.x, p.y, p.z, { color: 0x9fd8ff, count: 8, speed: 3.5, life: 0.3, size: 0.8 });
          fx.flash(p.x, p.y, p.z, { color: 0x9fd8ff, size: 0.35 });
          sfx.play('block');
          stage.addShake(0.15);
          const s = this.project({ x: p.x, y: p.y + 0.5, z: p.z });
          hud.floatText(s.x, s.y, 'BLOCK', 'block');
          break;
        }

        case 'guardBreak': {
          const p = e.point;
          fx.shockwave(p.x, p.z, { color: 0xffd36a, radius: 2.4, life: 0.4, y: 0.08 });
          fx.burst(p.x, p.y, p.z, { color: 0xffd36a, count: 20, speed: 6 });
          sfx.play('guardBreak');
          stage.addShake(0.6);
          this.hitStop = Math.max(this.hitStop, 0.1);
          const s = this.project({ x: p.x, y: p.y + 0.9, z: p.z });
          hud.floatText(s.x, s.y, 'GUARD BREAK!', 'crit');
          break;
        }

        case 'dodge': {
          const s = this.project({ x: e.fighter.x, y: e.fighter.y + 2.4, z: e.fighter.z });
          hud.floatText(s.x, s.y, 'DODGE', 'block');
          break;
        }

        case 'ko': {
          const p = e.point;
          fx.shockwave(p.x, p.z, { color: 0xffffff, radius: 5, life: 0.7, y: 0.08 });
          fx.burst(p.x, p.y, p.z, { color: e.attacker === this.player ? PLAYER_COLOR : ENEMY_COLOR, count: 40, speed: 9, life: 0.8 });
          sfx.play('ko');
          stage.addShake(1);
          stage.kickFov(6);
          this.hitStop = 0.18;
          this.slow = 0.32; this.slowTimer = 1.5;
          this.beginKo(this.sideOf(e.attacker), 'ko');
          break;
        }

        case 'dash':
          fx.burst(e.fighter.x, 0.1, e.fighter.z, { color: 0x8fa6c0, count: 7, speed: 2.4, gravity: 2, size: 1.5, life: 0.45 });
          sfx.play('dash');
          break;

        case 'jump':
          if (e.fighter === this.player) sfx.play('jump');
          break;

        case 'land':
          fx.burst(e.fighter.x, 0.1, e.fighter.z, { color: 0x8fa6c0, count: 5, speed: 2, gravity: 2, size: 1.3, life: 0.35 });
          if (e.fighter === this.player) sfx.play('land');
          break;

        case 'noEnergy':
          if (e.fighter === this.player && this.time - this.lastDeny > 0.8) {
            this.lastDeny = this.time;
            sfx.play('deny');
            hud.banner('NEED 50 ENERGY', 'SPECIAL', 700, 'warn');
          }
          break;

        default:
          break;
      }
    }
  }

  // ---------------------------------------------------------------- HUD

  syncHud(force) {
    const { player, enemy, hud } = this;
    const ph = Math.ceil(player.hp); const eh = Math.ceil(enemy.hp);
    if (force || ph !== this.lastHp.player) { hud.setHealth('player', player.hp, player.maxHp); this.lastHp.player = ph; }
    if (force || eh !== this.lastHp.enemy) { hud.setHealth('enemy', enemy.hp, enemy.maxHp); this.lastHp.enemy = eh; }
    hud.setMeters('player', player.stamina, player.energy, player.state);
    hud.setMeters('enemy', enemy.stamina, enemy.energy, enemy.state);
    hud.setTimer(this.match.timeLeft);
  }
}
