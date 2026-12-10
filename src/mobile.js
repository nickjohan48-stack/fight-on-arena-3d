import { isTouchDevice } from './input/touch.js';

// -----------------------------------------------------------------------------
// Phone and tablet shell: stops the browser from zooming or scrolling the page,
// wires the small pause / map / sound / fullscreen buttons, and reveals the
// "rotate your phone" hint. Does nothing on desktop.
// -----------------------------------------------------------------------------

export function fullscreenSupported(doc = document) {
  const el = doc.documentElement;
  return Boolean(el && (el.requestFullscreen || el.webkitRequestFullscreen));
}

async function toggleFullscreen(doc) {
  const el = doc.documentElement;
  try {
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      if (doc.exitFullscreen) await doc.exitFullscreen(); else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
    } else {
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      // On Android, fullscreen lets us lock the screen to landscape.
      if (typeof screen !== 'undefined' && screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape').catch(() => {});
    }
  } catch (e) { /* the browser refused; nothing else to do */ }
}

export function initMobileShell({ onPause = null, onMap = null, doc = document } = {}) {
  if (!isTouchDevice()) return false;
  const body = doc.body;
  body.classList.add('is-touch');

  // Keep the page still: no pinch zoom, no double-tap zoom, no long-press menu, no scrolling.
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((t) => doc.addEventListener(t, (e) => e.preventDefault()));
  doc.addEventListener('contextmenu', (e) => e.preventDefault());
  let lastEnd = 0;
  doc.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastEnd < 300) e.preventDefault();
    lastEnd = now;
  }, { passive: false });
  doc.addEventListener('touchmove', (e) => {
    const t = e.target;
    if (t && t.closest && t.closest('#game-shell')) e.preventDefault();
  }, { passive: false });

  const wire = (id, fn) => {
    const el = doc.querySelector(id);
    if (el && fn) el.addEventListener('click', (e) => { e.preventDefault(); fn(); if (el.blur) el.blur(); });
    return el;
  };
  wire('#pause-btn', onPause);
  wire('#map-btn', onMap);

  const fs = wire('#fs-btn', () => toggleFullscreen(doc));
  if (!fullscreenSupported(doc)) {
    if (fs) fs.hidden = true;
    body.classList.add('no-fullscreen'); // shows the "Add to Home Screen" tip (iPhone)
  }

  // The sound button lives in the top bar on desktop; on a phone it joins the small button column.
  const mute = doc.querySelector('#mute-btn');
  const strip = doc.querySelector('#touch-top');
  if (mute && strip && strip.appendChild) strip.appendChild(mute);

  const rotate = doc.querySelector('#rotate-close');
  if (rotate) rotate.addEventListener('click', () => { const hint = doc.querySelector('#rotate-hint'); if (hint) hint.classList.add('dismissed'); });
  return true;
}
