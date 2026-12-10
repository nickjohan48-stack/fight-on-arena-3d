// Graphics quality. Phones and tablets get a lighter profile so the game stays smooth;
// desktop gets the full look. Add ?quality=low or ?quality=high to the address to force one.

export const QUALITY_SETTINGS = Object.freeze({
  low: Object.freeze({
    name: 'low', antialias: false, maxPixelRatio: 1, bloom: false, shadowMap: 1024, softShadows: false,
    terrainSegments: 140, trees: 420, rocks: 110, flowers: 200, clouds: 7, updateRadius: 62, pointLights: false
  }),
  high: Object.freeze({
    name: 'high', antialias: true, maxPixelRatio: 1.5, bloom: true, shadowMap: 2048, softShadows: true,
    terrainSegments: 230, trees: 1100, rocks: 260, flowers: 700, clouds: 16, updateRadius: 85, pointLights: true
  })
});

// Pure decision function (easy to test): which profile should this device use?
export function chooseQuality({ override = null, coarse = false, width = 1920, cores = 8, memory = 8 } = {}) {
  if (override === 'low' || override === 'high') return override;
  if (coarse) return 'low';                       // touch-first devices
  if (width <= 700) return 'low';                 // very small windows
  if (cores <= 2 || memory <= 2) return 'low';    // weak hardware
  return 'high';
}

let cached = null;

export function getQuality() {
  if (cached) return cached;
  let override = null; let coarse = false; let width = 1920; let cores; let memory;
  try {
    if (typeof window !== 'undefined') {
      const q = new URLSearchParams(window.location ? window.location.search : '').get('quality');
      override = q;
      coarse = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      width = window.innerWidth || width;
    }
    if (typeof navigator !== 'undefined') { cores = navigator.hardwareConcurrency; memory = navigator.deviceMemory; }
  } catch (e) { /* use defaults */ }
  cached = QUALITY_SETTINGS[chooseQuality({ override, coarse, width, cores: cores ?? 8, memory: memory ?? 8 })];
  return cached;
}

export function resetQualityCache() { cached = null; }
