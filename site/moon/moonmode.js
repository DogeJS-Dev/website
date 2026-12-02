// Doge Moon: MOON MODE. A joke. One tap draws a pink, dashed, hand-drawn arc from the newest price up to a Moon parked
// at the 1.00 line, with the Doge coin riding a small rocket. It is never on when the page opens, it is never in a
// shared link, and the stamp "Moon mode: a joke, not a prediction" is drawn every time the arc is drawn, including in
// saved images. Pink and dashed on purpose: no real line on the chart uses these colours or this style.

export const MOON_PINK = '#FF4FA3';
export const MOON_PINK_SOFT = 'rgba(255,79,163,.18)';
export const MOON_STAMP = 'Moon mode: a joke, not a prediction';
export const MOON_LEVEL = 1; // the 1.00 line in the pair's own currency
export const MOON_WORDS = ['to the moon', 'such moon', 'very rocket', 'much up', 'wow'];

/** The Moon, as an SVG (drawn into the chart as an image so it is part of saved pictures). */
export const MOON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><radialGradient id="g" cx="38%" cy="34%" r="72%"><stop offset="0" stop-color="#FFF8D6"/><stop offset=".7" stop-color="#F3DC86"/><stop offset="1" stop-color="#D9B84E"/></radialGradient></defs><circle cx="100" cy="100" r="96" fill="url(#g)"/><g fill="#C9A43F" opacity=".45"><circle cx="62" cy="70" r="18"/><circle cx="138" cy="128" r="24"/><circle cx="128" cy="58" r="9"/><circle cx="70" cy="140" r="12"/><circle cx="160" cy="88" r="6"/></g><g fill="#FFFBE6" opacity=".55"><circle cx="58" cy="66" r="11"/><circle cx="132" cy="122" r="15"/></g><circle cx="100" cy="100" r="96" fill="none" stroke="#FFF3B0" stroke-width="3" opacity=".7"/></svg>';
export const moonSvgUrl = () => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(MOON_SVG);

/** A point on the cubic curve from the price to the Moon at t (0..1), with a small fixed wobble so it looks hand drawn. */
export function arcPoint(x0, y0, x1, y1, t) {
  // bows out to the left and comes in to the Moon from the side, like a rocket that changed its mind twice
  const p1x = x0 - Math.max(60, (y0 - y1) * 0.35), p1y = y0 - (y0 - y1) * 0.55, p2x = x1 - Math.max(140, (y0 - y1) * 0.6), p2y = y1 + 6;
  const u = 1 - t;
  const x = u * u * u * x0 + 3 * u * u * t * p1x + 3 * u * t * t * p2x + t * t * t * x1;
  const y = u * u * u * y0 + 3 * u * u * t * p1y + 3 * u * t * t * p2y + t * t * t * y1;
  // tangent, for the wobble direction and the rocket's angle
  const dx = 3 * u * u * (p1x - x0) + 6 * u * t * (p2x - p1x) + 3 * t * t * (x1 - p2x);
  const dy = 3 * u * u * (p1y - y0) + 6 * u * t * (p2y - p1y) + 3 * t * t * (y1 - p2y);
  const len = Math.hypot(dx, dy) || 1, wob = Math.sin(t * 19) * 1.8 + Math.sin(t * 53) * 0.7;
  return { x: x - (dy / len) * wob, y: y + (dx / len) * wob, angle: Math.atan2(dy, dx) };
}

/** Everything Moon mode draws, as plain data (so the tests can check it): the arc up to `progress`, the rocket at its
 *  tip, the Moon, the Doge-speak words that have appeared so far, and the stamp. The stamp is always there. */
export function moonScene({ x0, y0, xm, ym, r = 44, progress = 1, plot = { left: 0, top: 0 } }) {
  const p = Math.max(0, Math.min(1, progress));
  const end = { x: xm - r * 0.75, y: ym + r * 0.55 }; // the rocket lands on the Moon's lower left
  const n = 64, pts = [];
  for (let i = 0; i <= Math.round(n * p); i++) pts.push(arcPoint(x0, y0, end.x, end.y, i / n));
  const tip = pts.length ? pts[pts.length - 1] : { x: x0, y: y0, angle: -Math.PI / 4 };
  const mid = arcPoint(x0, y0, end.x, end.y, 0.5);
  const words = [];
  if (p > 0.35) words.push({ text: MOON_WORDS[0], x: mid.x + 14, y: mid.y + 18, rot: -0.18 });
  if (p > 0.7) words.push({ text: MOON_WORDS[2], x: tip.x - 92, y: tip.y + 30, rot: 0.08 });
  if (p >= 1) words.push({ text: MOON_WORDS[1], x: xm - r - 8, y: ym - r - 10, rot: -0.1, align: 'right' }, { text: MOON_WORDS[4], x: xm + r * 0.2, y: ym + r + 22, rot: 0.12 });
  return {
    arc: pts,
    rocket: { x: tip.x, y: tip.y, angle: tip.angle },
    moon: { x: xm, y: ym, r, show: p > 0.05 },
    words,
    level: { y: ym, label: '1.00' },
    stamp: { text: MOON_STAMP, x: plot.left + 14, y: plot.top + 14 },
  };
}

/** Draws a scene on a 2D canvas context. Images are optional ({moon, coin}: loaded <img> elements).
 *  The stamp is drawn last, always, so nothing can cover it. */
export function drawMoonMode(ctx, scene, img = {}) {
  ctx.save();
  // the 1.00 line: pink, dashed, labelled as part of the joke
  ctx.strokeStyle = MOON_PINK; ctx.globalAlpha = 0.5; ctx.lineWidth = 1; ctx.setLineDash([2, 6]);
  ctx.beginPath(); ctx.moveTo(scene.stamp.x - 14, scene.level.y); ctx.lineTo(scene.moon.x - scene.moon.r - 6, scene.level.y); ctx.stroke();
  ctx.globalAlpha = 1;
  // the arc: two slightly offset dashed strokes, round ends, like a felt-tip pen
  if (scene.arc.length > 1) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [w, a, off] of [[3.2, 1, 0], [1.4, 0.45, 1.4]]) {
      ctx.lineWidth = w; ctx.globalAlpha = a; ctx.setLineDash([10, 8]); ctx.strokeStyle = MOON_PINK;
      ctx.beginPath(); scene.arc.forEach((q, i) => (i ? ctx.lineTo(q.x + off, q.y - off) : ctx.moveTo(q.x + off, q.y - off))); ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.setLineDash([]);
  }
  // the Moon, with the Doge coin on it
  const M = scene.moon;
  if (M.show) {
    ctx.fillStyle = MOON_PINK_SOFT; ctx.beginPath(); ctx.arc(M.x, M.y, M.r * 1.35, 0, Math.PI * 2); ctx.fill();
    if (img.moon && img.moon.complete && img.moon.naturalWidth) ctx.drawImage(img.moon, M.x - M.r, M.y - M.r, M.r * 2, M.r * 2);
    else { ctx.fillStyle = '#F3DC86'; ctx.beginPath(); ctx.arc(M.x, M.y, M.r, 0, Math.PI * 2); ctx.fill(); }
    const cr = M.r * 0.42;
    if (img.coin && img.coin.complete && img.coin.naturalWidth) ctx.drawImage(img.coin, M.x - cr + M.r * 0.08, M.y - cr - M.r * 0.05, cr * 2, cr * 2);
    ctx.fillStyle = MOON_PINK; ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(scene.level.label, scene.stamp.x, scene.level.y - 3);
  }
  // the rocket with the Doge coin riding it
  const R = scene.rocket;
  if (scene.arc.length > 1) {
    ctx.save(); ctx.translate(R.x, R.y); ctx.rotate(R.angle + Math.PI / 2);
    ctx.fillStyle = '#FFD6EA'; ctx.strokeStyle = MOON_PINK; ctx.lineWidth = 1.6; ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(0, -20); ctx.quadraticCurveTo(9, -8, 7, 10); ctx.lineTo(-7, 10); ctx.quadraticCurveTo(-9, -8, 0, -20); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = MOON_PINK; ctx.beginPath(); ctx.moveTo(-7, 4); ctx.lineTo(-13, 14); ctx.lineTo(-6, 11); ctx.moveTo(7, 4); ctx.lineTo(13, 14); ctx.lineTo(6, 11); ctx.fill();
    ctx.fillStyle = '#FFB547'; ctx.beginPath(); ctx.moveTo(-4, 11); ctx.quadraticCurveTo(0, 26, 4, 11); ctx.fill();
    if (img.coin && img.coin.complete && img.coin.naturalWidth) ctx.drawImage(img.coin, -6, -9, 12, 12);
    ctx.restore();
  }
  // Doge-speak words
  ctx.fillStyle = MOON_PINK; ctx.font = '700 15px "Pixelify Sans", "Comic Sans MS", system-ui, sans-serif'; ctx.textBaseline = 'middle';
  for (const w of scene.words) { ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(w.rot || 0); ctx.textAlign = w.align || 'left'; ctx.fillText(w.text, 0, 0); ctx.restore(); }
  // THE STAMP: always
  drawStamp(ctx, scene.stamp);
  ctx.restore();
}

/** The stamp-style label, tilted a little, on a dark backing so it reads on any chart. */
export function drawStamp(ctx, s) {
  ctx.save();
  ctx.font = '800 13px Figtree, system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const w = ctx.measureText ? ctx.measureText(s.text).width + 26 : 260, h = 30;
  ctx.translate(s.x, s.y + h / 2); ctx.rotate(-0.035);
  ctx.fillStyle = 'rgba(14,12,20,.92)'; ctx.fillRect(0, -h / 2, w, h);
  ctx.strokeStyle = MOON_PINK; ctx.lineWidth = 2; ctx.setLineDash([]); ctx.strokeRect(1, -h / 2 + 1, w - 2, h - 2);
  ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.strokeRect(4.5, -h / 2 + 4.5, w - 9, h - 9); ctx.setLineDash([]);
  ctx.fillStyle = MOON_PINK; ctx.fillText(s.text, 13, 1);
  ctx.restore();
}
