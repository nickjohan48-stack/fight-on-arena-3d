// All reading and writing of the open-world page's HUD.
export class WorldHud {
  constructor() {
    const $ = (id) => document.querySelector(id);
    this.el = {
      level: $('#w-level'), hp: $('#w-hp'), ghost: $('#w-ghost'), hpLabel: $('#w-hp-label'), stam: $('#w-stam'), energy: $('#w-energy'),
      xp: $('#w-xp'), xpLabel: $('#w-xp-label'), state: $('#w-state'), clock: $('#clock'),
      quests: $('#quest-list'), objText: $('#objective-text'), objDist: $('#objective-dist'), arrow: $('#compass-arrow'),
      target: $('#target-frame'), tName: $('#t-name'), tHp: $('#t-hp'), tGhost: $('#t-ghost'),
      boss: $('#boss-bar'), bHp: $('#b-hp'), bGhost: $('#b-ghost'),
      message: $('#message'), combo: $('#combo'), prompt: $('#prompt'), toasts: $('#toasts'), fxLayer: $('#fx-layer'), vignette: $('#vignette'),
      title: $('#title-overlay'), pause: $('#pause-overlay'), dead: $('#dead-overlay'), map: $('#map-overlay'),
      cont: $('#continue-btn'), mute: $('#mute-btn'), hints: $('#hints'), minimap: $('#minimap'), bigMap: $('#big-map')
    };
    this.msgTimer = null; this.comboTimer = null; this.hurtTimer = null;
    this.cache = {};
  }

  _set(key, value, apply) { if (this.cache[key] !== value) { this.cache[key] = value; apply(value); } }

  setPlayer(f, progress) {
    const e = this.el;
    this._set('hp', Math.ceil(f.hp) + '/' + f.maxHp, () => {
      const pct = `${Math.max(0, (f.hp / f.maxHp) * 100)}%`;
      e.hp.style.width = pct; e.ghost.style.width = pct; e.hpLabel.textContent = Math.ceil(f.hp);
    });
    e.stam.style.width = `${Math.max(0, f.stamina)}%`;
    e.energy.style.width = `${Math.max(0, f.energy)}%`;
    this._set('state', f.state, (v) => { e.state.textContent = v; });
    this._set('xp', `${progress.level}:${progress.xp}`, () => {
      e.level.textContent = `LV ${progress.level}`;
      e.xp.style.width = `${(progress.xp / progress.xpToNext) * 100}%`;
      e.xpLabel.textContent = `${Math.floor(progress.xp)} / ${progress.xpToNext} XP`;
    });
    const low = f.hp / f.maxHp < 0.25 && !f.dead;
    this._set('low', low, (v) => e.vignette.classList.toggle('low', v));
  }

  setClock(text) { this._set('clock', text, (v) => { this.el.clock.textContent = v; }); }

  setQuests(quests) {
    const key = quests.map((q) => `${q.progress}/${q.done}`).join('|');
    this._set('quests', key, () => {
      this.el.quests.innerHTML = quests.map((q) => `<li class="${q.done ? 'done' : ''}">${q.title}<span>${q.progress}/${q.goal}</span></li>`).join('');
    });
  }

  setObjective(text, distance, angle) {
    this._set('obj', text, (v) => { this.el.objText.textContent = v; });
    this.el.objDist.textContent = distance === null ? '' : `${Math.round(distance)}m`;
    this.el.arrow.style.transform = angle === null ? 'scale(0)' : `rotate(${angle}rad)`;
  }

  setTarget(name, hp, max) {
    const e = this.el;
    if (name === null) { this._set('tshow', false, () => { e.target.hidden = true; }); return; }
    this._set('tshow', true, () => { e.target.hidden = false; });
    this._set('tname', name, (v) => { e.tName.textContent = v; });
    const pct = `${Math.max(0, (hp / max) * 100)}%`; e.tHp.style.width = pct; e.tGhost.style.width = pct;
  }

  setBoss(show, hp, max) {
    const e = this.el;
    this._set('bshow', show, (v) => { e.boss.hidden = !v; });
    if (show) { const pct = `${Math.max(0, (hp / max) * 100)}%`; e.bHp.style.width = pct; e.bGhost.style.width = pct; }
  }

  setPrompt(text) {
    this._set('prompt', text, (v) => { this.el.prompt.hidden = !v; if (v) this.el.prompt.textContent = v; });
  }

  banner(title, sub = '', ms = 2200, tone = '') {
    const m = this.el.message;
    m.className = `center-message show ${tone}`;
    m.innerHTML = `<span>${sub}</span><strong>${title}</strong>`;
    clearTimeout(this.msgTimer);
    if (ms > 0) this.msgTimer = setTimeout(() => m.classList.remove('show'), ms);
  }

  toast(text, tone = '') {
    const t = document.createElement('div');
    t.className = `toast ${tone}`; t.textContent = text;
    this.el.toasts.appendChild(t);
    const old = this.el.toasts.children[0];
    if (this.el.toasts.children.length > 5 && old) old.remove();
    setTimeout(() => t.remove(), 3700);
  }

  showCombo(count) {
    const c = this.el.combo;
    if (count < 2) { c.classList.remove('show'); return; }
    c.className = 'combo show player'; c.innerHTML = `<b>${count}</b> HIT COMBO`;
    clearTimeout(this.comboTimer); this.comboTimer = setTimeout(() => c.classList.remove('show'), 1300);
  }

  floatText(x, y, text, tone = '') {
    const d = document.createElement('div');
    d.className = `float-text ${tone}`; d.textContent = text; d.style.left = `${x}px`; d.style.top = `${y}px`;
    this.el.fxLayer.appendChild(d);
    setTimeout(() => d.remove(), 900);
  }

  hurtFlash() {
    const v = this.el.vignette; v.classList.add('hurt');
    clearTimeout(this.hurtTimer); this.hurtTimer = setTimeout(() => v.classList.remove('hurt'), 120);
  }

  showTitle(show, hasSave) { this.el.title.hidden = !show; this.el.cont.hidden = !hasSave; }
  showPause(show) { this.el.pause.hidden = !show; }
  showDead(show) { this.el.dead.hidden = !show; }
  showMap(show) { this.el.map.hidden = !show; }
  setHints(show) { this.el.hints.hidden = !show; }
  setMuteLabel(muted) { this.el.mute.textContent = muted ? 'SOUND OFF' : 'SOUND ON'; this.el.mute.classList.toggle('off', muted); }
}
