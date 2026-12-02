// Doge Moon Predictor: the phase of the real Moon. The maths is real (it is the only serious thing in the joke).
// Low-precision positions of the Sun and the Moon after Jean Meeus, "Astronomical Algorithms" (2nd ed.),
// chapters 25 and 47 (main periodic terms only). Accurate to a few minutes for new/full moon times, which the
// unit tests check against the US Naval Observatory's published phase times.
const RAD = Math.PI / 180;
const norm = (x) => ((x % 360) + 360) % 360;
const SYNODIC = 29.530588853; // mean length of a lunar month in days

/** Julian Day from a JS time in ms (UTC). */
export const julianDay = (ms) => ms / 86400000 + 2440587.5;

/** Elongation of the Moon from the Sun in degrees, 0..360 (0 = new moon, 90 = first quarter, 180 = full moon). */
export function elongation(ms) {
  const T = (julianDay(ms) - 2451545) / 36525;
  // Sun (Meeus ch. 25, low accuracy)
  const M = norm(357.52911 + 35999.05029 * T - 0.0001537 * T * T);
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M * RAD) + (0.019993 - 0.000101 * T) * Math.sin(2 * M * RAD) + 0.000289 * Math.sin(3 * M * RAD);
  const sun = L0 + C;
  // Moon (Meeus ch. 47, the largest longitude terms)
  const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T;
  const D = norm(297.8501921 + 445267.1114034 * T - 0.0018819 * T * T);
  const Mp = norm(134.9633964 + 477198.8675055 * T + 0.0087414 * T * T);
  const F = norm(93.272095 + 483202.0175233 * T - 0.0036539 * T * T);
  const E = 1 - 0.002516 * T;
  const s = (deg) => Math.sin(deg * RAD);
  const terms =
    6.288774 * s(Mp) + 1.274027 * s(2 * D - Mp) + 0.658314 * s(2 * D) + 0.213618 * s(2 * Mp)
    - 0.185116 * E * s(M) - 0.114332 * s(2 * F) + 0.058793 * s(2 * D - 2 * Mp) + 0.057066 * E * s(2 * D - M - Mp)
    + 0.053322 * s(2 * D + Mp) + 0.045758 * E * s(2 * D - M) - 0.040923 * E * s(M - Mp) - 0.03472 * s(D)
    - 0.030383 * E * s(M + Mp) + 0.015327 * s(2 * D - 2 * F) - 0.012528 * s(Mp + 2 * F) + 0.01098 * s(Mp - 2 * F)
    + 0.010675 * s(4 * D - Mp) + 0.010034 * s(3 * Mp) + 0.008548 * s(4 * D - 2 * Mp) - 0.007888 * E * s(2 * D + M - Mp)
    - 0.006766 * E * s(2 * D + M) - 0.005163 * s(D - Mp) + 0.004987 * E * s(D + M) + 0.004036 * E * s(2 * D - M + Mp);
  return norm(Lp + terms - sun);
}

/** Phase of the Moon at a time: illuminated fraction 0..1, waxing or waning, age in days, a plain name. */
export function moonPhase(ms = Date.now()) {
  const e = elongation(ms);
  const fraction = (1 - Math.cos(e * RAD)) / 2;
  const waxing = e < 180;
  return { elongation: e, fraction, waxing, age: (e / 360) * SYNODIC, name: phaseName(e) };
}

export function phaseName(e) {
  if (e < 6 || e >= 354) return 'New moon';
  if (e < 84) return 'Waxing crescent';
  if (e < 96) return 'First quarter';
  if (e < 174) return 'Waxing gibbous';
  if (e < 186) return 'Full moon';
  if (e < 264) return 'Waning gibbous';
  if (e < 276) return 'Last quarter';
  return 'Waning crescent';
}

/** The next time after `from` when the elongation equals target (0 new, 90 first quarter, 180 full, 270 last quarter). */
export function nextPhase(target, from = Date.now()) {
  const rate = 360 / SYNODIC; // degrees per day, on average
  const gap = (t) => { const d = norm(target - elongation(t)); return d; };
  // first estimate from the mean motion, then refine with the secant method on the signed difference
  let t = from + (gap(from) / rate) * 86400000;
  if (t - from < 60000) t += SYNODIC * 86400000; // already there: the next one
  for (let i = 0; i < 8; i++) {
    let d = norm(elongation(t) - target); if (d > 180) d -= 360; // signed: + means we passed it
    const step = (d / 12.19) * 86400000; // the Moon moves about 12.19 degrees a day relative to the Sun
    t -= step;
    if (Math.abs(step) < 1000) break;
  }
  return t;
}
