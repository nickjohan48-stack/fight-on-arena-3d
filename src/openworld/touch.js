import { createTouchControls } from '../input/touch.js';

// Touch controls for the open world: the shared stick and buttons, plus
// LOCK / SPRINT buttons and a drag area on the right of the screen for the camera.
export function createWorldTouchControls(touchRoot, lookPad, input) {
  createTouchControls(touchRoot, input);
  const pad = touchRoot.querySelector('.pad');
  const extra = [['lock', 'LOCK', 't-lock', false], ['sprint', 'RUN', 't-sprint', true]];
  extra.forEach(([act, label, cls, hold]) => {
    const b = document.createElement('button');
    b.className = `tbtn ${cls}`; b.textContent = label; b.dataset.act = act; if (hold) b.dataset.hold = '1';
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('down'); if (hold) input.touchHold(act, true); else input.touchPress(act); });
    const up = () => { b.classList.remove('down'); if (hold) input.touchHold(act, false); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    pad.appendChild(b);
  });
  if (lookPad) {
    lookPad.hidden = false;
    let id = null; let lx = 0; let ly = 0;
    lookPad.addEventListener('pointerdown', (e) => { id = e.pointerId; lx = e.clientX; ly = e.clientY; lookPad.setPointerCapture(e.pointerId); });
    lookPad.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; input.addLook((e.clientX - lx) * 1.4, (e.clientY - ly) * 1.4); lx = e.clientX; ly = e.clientY; });
    const end = (e) => { if (e.pointerId === id) id = null; };
    lookPad.addEventListener('pointerup', end); lookPad.addEventListener('pointercancel', end);
  }
}
