// Doge Moon: THE JOKES on the chart. The pink "Doge notes" above the candles (such dip, very candle, much volume) are
// silly on purpose and always labelled "notes by Doge, not analysis". Rules kept here: no price goals, no dates for
// prices, no buy/sell words, no countdown to any price. (The fun corner with the Moon Predictor was removed in AL1.)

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
