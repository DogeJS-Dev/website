// Doge Moon Predictor: THE JOKES. Everything in this file is silly on purpose and is shown with a "Joke" label.
// Rules kept here: no price targets, no dates for prices, no buy/sell words, no countdown to any price, no
// "AI prediction". The inputs are real (the Moon, the calendar, the block height); the conclusions are nonsense.

/** "Moon is 83% full. Doge is therefore 83% to the moon." */
export function moonForecast(phase) {
  const pct = Math.round(phase.fraction * 100);
  const lines = [`Moon is ${pct}% full. Doge is therefore ${pct}% to the moon.`];
  if (pct >= 98) lines.push('Full moon. Doge is technically there already. Please wave.');
  else if (pct <= 2) lines.push('New moon. The moon is hiding. Doge is checking under the couch.');
  else if (phase.waxing) lines.push('The moon is getting fuller every night. So is Doge’s bowl.');
  else lines.push('The moon is getting smaller. Doge says this is just the moon’s business.');
  return { pct, headline: lines[0], aside: lines[1] };
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const NUMBERS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'twenty-one', 'twenty-two', 'twenty-three', 'twenty-four', 'twenty-five', 'twenty-six', 'twenty-seven', 'twenty-eight', 'twenty-nine', 'thirty', 'thirty-one'];

/** Today's date written out in words, in UTC, e.g. "Tuesday the first of December" (no year: the year has no vowels to give). */
export function dateWords(ms) {
  const d = new Date(ms);
  return `${WEEKDAYS[d.getUTCDay()]} ${NUMBERS[d.getUTCDate()]} ${MONTHS[d.getUTCMonth()]}`;
}
export const vowels = (s) => (String(s).match(/[aeiou]/gi) || []).length;

/** The Much Wow Index, 0-100. Formula (shown on the page in full):
 *  (vowels in today's date written out x 7 + last two digits of the block height + Moon %) mod 101. */
export function wowIndex({ now, height, moonPct }) {
  const words = dateWords(now);
  const v = vowels(words);
  const tail = Number.isFinite(height) ? height % 100 : 42; // no block height yet: 42, obviously
  const value = (v * 7 + tail + (moonPct || 0)) % 101;
  return { value, words, vowels: v, tail, moonPct: moonPct || 0, heightKnown: Number.isFinite(height), formula: `(${v} × 7 + ${tail} + ${moonPct || 0}) mod 101 = ${value}` };
}

export function wowWord(v) {
  if (v >= 90) return 'such wow';
  if (v >= 70) return 'very wow';
  if (v >= 45) return 'much wow';
  if (v >= 20) return 'some wow';
  return 'little wow. nap time';
}

export const FORTUNES = [
  'such chart. very candle. wow.',
  'many lines. much squiggle. Doge read all of them. Doge understood none.',
  'Doge looked at the RSI for a long time. Doge then took a nap.',
  'very green. very red. Doge likes both colours equally.',
  'wow. so moving average. much average. very moving.',
  'Today Doge learned that a candle is not for eating.',
  'such volume. Doge turned it down a little.',
  'Doge zoomed out. Doge zoomed in. Doge is now dizzy.',
  'much history. Doge was there for some of it. Doge mostly slept.',
  'The moon is real. The rocket is a drawing. Doge is a good boy.',
  'so log scale. very curve. Doge is impressed by maths.',
  'many shibes study this chart. none of them have thumbs.',
  'Doge drew a line on the chart. The line has no meaning. Doge is proud of it anyway.',
  'such patience. very bark. wow.',
];
/** One fortune a day (UTC), the same for everybody that day. */
export function fortune(ms) {
  const day = Math.floor(ms / 86400000);
  return FORTUNES[((day % FORTUNES.length) + FORTUNES.length) % FORTUNES.length];
}

/** Where the chart's joke notes go, from the candles in view: the lowest low ("such dip"), the candle with the
 *  biggest high-low range ("very candle") and the biggest volume ("much volume"). Returns candle indexes only;
 *  the chart draws the notes in its own margin with a thin line to the candle, never on top of candles. */
export function annotationTargets(candles, from, to) {
  let dip = -1, big = -1, vol = -1;
  for (let i = Math.max(0, from); i <= Math.min(candles.length - 1, to); i++) {
    const k = candles[i];
    if (dip < 0 || k.l < candles[dip].l) dip = i;
    if (big < 0 || (k.h - k.l) / k.l > (candles[big].h - candles[big].l) / candles[big].l) big = i;
    if (vol < 0 || k.v > candles[vol].v) vol = i;
  }
  return { dip, big, vol };
}

export const NOTES = { dip: 'such dip', big: 'very candle', vol: 'much volume', moon: 'moon (not to scale)' };

/** Words the jokes must never use (checked by the tests on every string above). */
export const FORBIDDEN = [/\bbuy\b/i, /\bsell\b/i, /\btarget\b/i, /\bwill (reach|hit)\b/i, /\$\s?\d/, /\bAI\b/, /\bpredict(ion|ed)? price\b/i, /\bguarantee/i, /\binvest/i, /\badvice\b/i];
