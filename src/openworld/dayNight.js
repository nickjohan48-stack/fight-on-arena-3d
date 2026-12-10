// Day and night. Given the time of day (0..1, 0 = midnight, 0.5 = noon) this returns
// the sun direction and all the colours and light strengths for that moment.
// Pure maths, so it is easy to test and reuse.

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

const NIGHT_SKY = [0.015, 0.025, 0.07];
const DAY_SKY = [0.42, 0.68, 0.95];
const TWILIGHT_SKY = [0.95, 0.52, 0.32];
const NIGHT_FOG = [0.02, 0.03, 0.08];
const DAY_FOG = [0.66, 0.8, 0.92];
const SUN_DAY = [1.0, 0.95, 0.85];
const SUN_LOW = [1.0, 0.62, 0.35];

export function skyState(t) {
  const time = ((t % 1) + 1) % 1;
  const angle = (time - 0.25) * Math.PI * 2;
  const elevation = Math.sin(angle);                       // -1 (midnight) .. 1 (noon)
  const sunDir = { x: Math.cos(angle), y: elevation, z: 0.35 };
  const len = Math.hypot(sunDir.x, sunDir.y, sunDir.z);
  sunDir.x /= len; sunDir.y /= len; sunDir.z /= len;

  const daylight = smooth(-0.12, 0.3, elevation);          // 0 night .. 1 full day
  const twilight = clamp01(1 - Math.abs(elevation) / 0.38) * (elevation > -0.38 ? 1 : 0);
  let sky = mix(NIGHT_SKY, DAY_SKY, daylight);
  sky = mix(sky, TWILIGHT_SKY, twilight * 0.7);
  let fog = mix(NIGHT_FOG, DAY_FOG, daylight);
  fog = mix(fog, mix(TWILIGHT_SKY, DAY_FOG, 0.35), twilight * 0.55);

  return {
    time, elevation, daylight, twilight, sunDir,
    moonDir: { x: -sunDir.x, y: -sunDir.y, z: -sunDir.z },
    skyColor: sky, fogColor: fog,
    sunColor: mix(SUN_LOW, SUN_DAY, smooth(0.05, 0.5, elevation)),
    sunIntensity: 3.2 * smooth(-0.02, 0.3, elevation),
    moonIntensity: 0.55 * (1 - daylight),
    hemiIntensity: 0.35 + 1.35 * daylight,
    fogNear: 40 - 20 * (1 - daylight), fogFar: 300 - 150 * (1 - daylight),
    starAlpha: clamp01(1 - daylight * 1.6),
    isNight: daylight < 0.25
  };
}

export function formatClock(t) {
  const hours = ((t % 1) + 1) % 1 * 24;
  const h = Math.floor(hours); const m = Math.floor((hours - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
