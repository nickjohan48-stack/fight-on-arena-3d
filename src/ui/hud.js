// All reading and writing of the page's HUD (health bars, timer, messages, menus).
export class Hud {
  constructor() {
    const $ = (id) => document.querySelector(id);
    this.el = {
      pHp: $('#player-hp'), pGhost: $('#player-ghost'), pLabel: $('#player-hp-label'), pStam: $('#player-stamina'),
      pEnergy: $('#player-energy'), pState: $('#player-state'), pPips: $('#player-pips'), pCard: $('.player-card'),
      eHp: $('#enemy-hp'), eGhost: $('#enemy-ghost'), eLabel: $('#enemy-hp-label'), eStam: $('#enemy-stamina'),
      eEnergy: $('#enemy-energy'), eState: $('#enemy-state'), ePips: $('#enemy-pips'), eCard: $('.enemy-card'),
      eSub: $('#enemy-sub'),
      timer: $('#timer'), roundLabel: $('#round-label'),
      message: $('#message'), combo: $('#combo'), fxLayer: $('#fx-layer'),
      title: $('#title-overlay'), pause: $('#pause-overlay'), end: $('#end-overlay'),
      resultTitle: $('#result-title'), resultCopy: $('#result-copy'), resultScore: $('#result-score'),
      mute: $('#mute-btn'), bottom: $('.bottom-hud')
    };
    this.messageTimer = null;
    this.comboTimer = null;
  }

  setHealth(side, hp, max) {
    const pct = `${Math.max(0, (hp / max) * 100)}%`;
    const e = this.el;
    const [bar, ghost, label] = side === 'player' ? [e.pHp, e.pGhost, e.pLabel] : [e.eHp, e.eGhost, e.eLabel];
    bar.style.width = pct;
    ghost.style.width = pct; // the ghost bar uses a slower CSS transition
    label.textContent = Math.ceil(hp);
  }

  setMeters(side, stamina, energy, state) {
    const e = this.el;
    const [stam, en, st, card] = side === 'player' ? [e.pStam, e.pEnergy, e.pState, e.pCard] : [e.eStam, e.eEnergy, e.eState, e.eCard];
    stam.style.width = `${Math.max(0, stamina)}%`;
    en.style.width = `${Math.max(0, energy)}%`;
    if (st.textContent !== state) st.textContent = state;
    card.classList.toggle('special-ready', energy >= 50);
  }

  setTimer(seconds) {
    const s = Math.ceil(seconds);
    if (this.el.timer.textContent !== String(s)) this.el.timer.textContent = String(s);
    this.el.timer.classList.toggle('low', s <= 10);
  }

  setRound(round) { this.el.roundLabel.innerHTML = `ROUND ${round} <b>●</b> BEST OF 3`; }

  setPips(wins) {
    const draw = (n) => [0, 1].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
    this.el.pPips.innerHTML = draw(wins.player);
    this.el.ePips.innerHTML = draw(wins.enemy);
  }

  setEnemyLabel(text) { this.el.eSub.firstChild.textContent = `${text} `; }

  banner(title, sub = '', ms = 1100, tone = '') {
    const m = this.el.message;
    m.className = `center-message show ${tone}`;
    m.innerHTML = `<span>${sub}</span><strong>${title}</strong>`;
    clearTimeout(this.messageTimer);
    if (ms > 0) this.messageTimer = setTimeout(() => m.classList.remove('show'), ms);
  }

  hideBanner() { this.el.message.classList.remove('show'); }

  showCombo(side, count) {
    const c = this.el.combo;
    if (count < 2) { c.classList.remove('show'); return; }
    c.className = `combo show ${side}`;
    c.innerHTML = `<b>${count}</b> HIT COMBO`;
    clearTimeout(this.comboTimer);
    this.comboTimer = setTimeout(() => c.classList.remove('show'), 1300);
  }

  floatText(x, y, text, tone = '') {
    const d = document.createElement('div');
    d.className = `float-text ${tone}`;
    d.textContent = text;
    d.style.left = `${x}px`; d.style.top = `${y}px`;
    this.el.fxLayer.appendChild(d);
    setTimeout(() => d.remove(), 900);
  }

  showTitle(show) { this.el.title.hidden = !show; }
  showPause(show) { this.el.pause.hidden = !show; }

  showEnd({ title, copy, score, tone }) {
    this.el.resultTitle.textContent = title;
    this.el.resultTitle.className = tone;
    this.el.resultCopy.textContent = copy;
    this.el.resultScore.textContent = score;
    this.el.end.hidden = false;
  }
  hideEnd() { this.el.end.hidden = true; }

  setMuteLabel(muted) { this.el.mute.textContent = muted ? 'SOUND OFF' : 'SOUND ON'; this.el.mute.classList.toggle('off', muted); }
  setHintsVisible(show) { this.el.bottom.hidden = !show; }
}
