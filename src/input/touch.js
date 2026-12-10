// On-screen controls for phones and tablets: a joystick on the left and
// action buttons on the right. Only shown on touch devices.

export function isTouchDevice() {
  return ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0 ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
}

export function createTouchControls(root, input) {
  root.innerHTML = `
    <div class="stick" id="touch-stick"><div class="stick-knob" id="touch-knob"></div></div>
    <div class="pad">
      <button class="tbtn t-light" data-act="light">PUNCH</button>
      <button class="tbtn t-heavy" data-act="heavy">KICK</button>
      <button class="tbtn t-special" data-act="special">SPECIAL</button>
      <button class="tbtn t-jump" data-act="jump">JUMP</button>
      <button class="tbtn t-dash" data-act="dash">DASH</button>
      <button class="tbtn t-block" data-act="block" data-hold="1">BLOCK</button>
    </div>`;
  root.hidden = false;

  const stick = root.querySelector('#touch-stick');
  const knob = root.querySelector('#touch-knob');
  let activeId = null;
  const RADIUS = 46;

  function updateStick(e) {
    const rect = stick.getBoundingClientRect();
    let dx = e.clientX - (rect.left + rect.width / 2);
    let dy = e.clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) { dx = (dx / len) * RADIUS; dy = (dy / len) * RADIUS; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const nx = dx / RADIUS; const ny = dy / RADIUS;
    const mag = Math.hypot(nx, ny);
    input.setTouchStick(mag < 0.18 ? 0 : nx, mag < 0.18 ? 0 : ny);
  }
  function endStick() {
    activeId = null;
    knob.style.transform = 'translate(0, 0)';
    input.setTouchStick(0, 0);
  }
  stick.addEventListener('pointerdown', (e) => {
    activeId = e.pointerId; stick.setPointerCapture(e.pointerId); updateStick(e); e.preventDefault();
  });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === activeId) updateStick(e); });
  stick.addEventListener('pointerup', (e) => { if (e.pointerId === activeId) endStick(); });
  stick.addEventListener('pointercancel', endStick);

  root.querySelectorAll('.tbtn').forEach((btn) => {
    const act = btn.dataset.act;
    const hold = btn.dataset.hold === '1';
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.setPointerCapture(e.pointerId);
      btn.classList.add('down');
      if (hold) input.touchHold(act, true); else input.touchPress(act);
    });
    const up = () => { btn.classList.remove('down'); if (hold) input.touchHold(act, false); };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  });
}
