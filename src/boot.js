// Starts a game behind a loading screen, and shows a clear message if 3D cannot start.
// The loading screen is plain HTML, so it appears at once, before any heavy work runs.

export function bootGame(start, { doc = document, schedule = (fn) => requestAnimationFrame(() => setTimeout(fn, 30)) } = {}) {
  const loading = doc.querySelector('#loading');

  const fail = (error) => {
    console.error(error);
    if (!loading) return;
    loading.classList.remove('done');
    loading.classList.add('error');
    loading.innerHTML = '<strong>Could not start the game</strong>'
      + '<span>Your browser could not start 3D graphics (WebGL). Update your browser, turn on hardware acceleration, '
      + 'or try Chrome, Edge or Safari.</span>';
  };

  // Let the loading screen paint first; building the world blocks the page for a moment.
  schedule(() => {
    try {
      start();
      if (loading) loading.classList.add('done');
    } catch (error) {
      fail(error);
    }
  });
}
