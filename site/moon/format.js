// Doge Moon Predictor: number and date formatting (UTC everywhere on the chart, said so on the axis).
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n) => String(n).padStart(2, '0');

/** A DOGE price: enough digits to see a move of 0.01% at today's prices (0.05883, 0.7316, 1.234). */
export function price(p) {
  if (!Number.isFinite(p)) return '–';
  const a = Math.abs(p);
  const d = a >= 100 ? 2 : a >= 1 ? 4 : a >= 0.1 ? 4 : a >= 0.01 ? 5 : a >= 0.001 ? 6 : 7;
  return p.toFixed(d);
}
export function money(p, quote = 'USD') {
  if (!Number.isFinite(p)) return '–';
  return (quote === 'USD' || quote === 'USDT' ? '$' : '') + price(p) + (quote === 'USDT' ? ' USDT' : '');
}
/** 1234567 -> "1.23M", 1.2e9 -> "1.20B" */
export function big(n, digits = 2) {
  if (!Number.isFinite(n)) return '–';
  const a = Math.abs(n);
  if (a >= 1e12) return (n / 1e12).toFixed(digits) + 'T';
  if (a >= 1e9) return (n / 1e9).toFixed(digits) + 'B';
  if (a >= 1e6) return (n / 1e6).toFixed(digits) + 'M';
  if (a >= 1e3) return (n / 1e3).toFixed(digits) + 'K';
  return n.toFixed(a >= 100 ? 0 : digits);
}
export const int = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString('en-US') : '–');
export function pct(f, digits = 2) {
  if (!Number.isFinite(f)) return '–';
  const s = (f * 100).toFixed(digits);
  return (f > 0 ? '+' : f < 0 ? '−' : '') + s.replace('-', '') + '%';
}
export function dateUTC(ms) { const d = new Date(ms); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; }
export function dateTimeUTC(ms) { const d = new Date(ms); return `${dateUTC(ms)}, ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())} UTC`; }
export function isoDay(ms) { return new Date(ms).toISOString().slice(0, 10); }
export function monthYear(ms) { const d = new Date(ms); return `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; }
export function dayMonth(ms) { const d = new Date(ms); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; }
export function hhmm(ms) { const d = new Date(ms); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; }
/** "12:04" in the visitor's own clock, for "updated at" labels. */
export function localTime(ms) { const d = new Date(ms); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; }
export function ago(ms, now = Date.now()) {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 90) return 'just now';
  const m = Math.round(s / 60); if (m < 90) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 36) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}
/** Hashrate in hashes per second -> "1.99 PH/s" */
export function hashrate(h) {
  if (!Number.isFinite(h)) return '–';
  const u = ['H/s', 'kH/s', 'MH/s', 'GH/s', 'TH/s', 'PH/s', 'EH/s'];
  let i = 0; while (h >= 1000 && i < u.length - 1) { h /= 1000; i++; }
  return h.toFixed(2) + ' ' + u[i];
}
/** CSV field: quoted when it holds a comma, quote or newline; a leading = + - @ is prefixed so spreadsheets do not run it. */
export function csvField(v) {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
