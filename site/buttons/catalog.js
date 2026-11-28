// The ready-made pay buttons. `svg` is the matching standalone image in /buttons/ (w and h are its size).
export const BUTTONS = [
  { id: 'solid-lg', name: 'Pay with DOGE', note: 'Ink, large', attrs: { 'button-style': 'solid', 'button-size': 'lg' }, svg: 'pay-ink-lg.svg', w: 253, h: 60 },
  { id: 'solid-sm', name: 'Pay with DOGE', note: 'Ink, small', attrs: { 'button-style': 'solid', 'button-size': 'sm' }, svg: 'pay-ink-sm.svg', w: 174, h: 40 },
  { id: 'yellow-lg', name: 'Pay with DOGE', note: 'Yellow, large', attrs: { 'button-style': 'yellow', 'button-size': 'lg' }, svg: 'pay-yellow-lg.svg', w: 253, h: 60 },
  { id: 'yellow-sm', name: 'Pay with DOGE', note: 'Yellow, small', attrs: { 'button-style': 'yellow', 'button-size': 'sm' }, svg: 'pay-yellow-sm.svg', w: 174, h: 40 },
  { id: 'outline-lg', name: 'Pay with DOGE', note: 'White with outline, large', attrs: { 'button-style': 'outline', 'button-size': 'lg' }, svg: 'pay-outline-lg.svg', w: 253, h: 60 },
  { id: 'donate', name: 'Donate DOGE', note: 'Yellow, medium', attrs: { 'button-style': 'yellow', 'button-size': 'md', 'button-label': 'Donate DOGE' }, svg: 'donate-doge.svg', w: 193, h: 48 },
  { id: 'tip', name: 'Tip in DOGE', note: 'Ink, medium', attrs: { 'button-style': 'solid', 'button-size': 'md', 'button-label': 'Tip in DOGE' }, svg: 'tip-in-doge.svg', w: 180, h: 48 },
  { id: 'pill', name: 'Pay 20 DOGE', note: 'Pill with amount', attrs: { 'button-style': 'pill', 'button-size': 'md' }, svg: 'pay-pill.svg', w: 183, h: 48, amount: '20' },
  { id: 'coin', name: 'Coin', note: 'Round, coin only', attrs: { 'button-style': 'coin', 'button-size': 'md' }, svg: 'coin-round.svg', w: 64, h: 64 },
  { id: 'plaque', name: 'Dogecoin accepted here', note: 'Plaque, light', attrs: { 'button-style': 'plaque', 'button-size': 'lg' }, svg: 'accepted-light.svg', w: 300, h: 104 },
  { id: 'plaque-dark', name: 'Dogecoin accepted here', note: 'Plaque, dark', attrs: { 'button-style': 'plaque-dark', 'button-size': 'lg' }, svg: 'accepted-dark.svg', w: 300, h: 104, dark: true },
  { id: 'checkout', name: 'Checkout with DOGE', note: 'Wide, fills its container', attrs: { 'button-style': 'solid', 'button-size': 'lg', 'button-label': 'Checkout with DOGE', 'button-block': '' }, svg: 'checkout-wide.svg', w: 360, h: 60 },
];
