// Doge Moon: the first-visit tour. Six short steps led by the megaphone Doge, each pointing at a real control. Shown once
// per device (the "seen" mark is kept on the device as soon as it starts), skippable at any step, and it never stops
// the data loading or the page working: the dimmed layer lets clicks through, only the small card takes them.
// Keys: Right / Left = next / back, Escape = skip. "Show the tour" in the ··· menu brings it back.

export const TOUR_STEPS = [
  { sel: '#mn-tf', title: 'Pick a time frame', text: 'From 1 minute to all of history. Such candles. The chart also reads out with the arrow keys.' },
  { sel: '#mn-help', title: 'Helpers on the chart', text: 'Lines such as "last time it was this low", zones where it turned before and a trend channel. Switch each one in Helpers, or tap Clean chart.' },
  { sel: '.mn-draw', title: 'Draw your own', text: 'Levels, trend lines, measure % and time, notes. They stay on this device.' },
  { sel: '#mn-alert', title: 'Price alerts', text: 'A note when DOGE goes above or below a price you pick, while this page is open.' },
  { sel: '#wi-card', title: 'What if?', text: 'Pick a day and see what an amount then would be worth now. Doge has feelings about it.' },
  { sel: '#mn-moon', title: 'Hey, try the Moon button', text: 'Much fun: a pink arc to the Moon. It is a joke, not a prediction. One more tap to land.' },
];

/** Should the tour open by itself? Only when this device has never seen it. */
export const shouldShowTour = (dev) => !(dev.get('tour') || {}).seen;
export const markTourSeen = (dev, how) => dev.set('tour', { seen: true, how });
/** The steps whose control is on screen (a hidden panel's step is left out). */
export const availableSteps = (steps, visible) => steps.filter((s) => visible(s.sel));
/** Index after a key or button: 'next', 'back'; null when the tour ends. */
export function stepAfter(i, n, action) {
  if (action === 'next') return i + 1 < n ? i + 1 : null;
  if (action === 'back') return Math.max(0, i - 1);
  return null;
}

export class Tour {
  constructor(root, { steps = TOUR_STEPS, reduced = () => false, onEnd = () => {} } = {}) {
    this.root = root; this.reduced = reduced; this.onEnd = onEnd; this.allSteps = steps; this.i = -1;
    this.spot = root.querySelector('.mn-tour-spot'); this.card = root.querySelector('.mn-tour-card');
    this.h = root.querySelector('#mn-tour-h'); this.t = root.querySelector('#mn-tour-t'); this.n = root.querySelector('#mn-tour-n');
    this.bNext = root.querySelector('#mn-tour-next'); this.bBack = root.querySelector('#mn-tour-back'); this.bSkip = root.querySelector('#mn-tour-skip');
    this.bNext.addEventListener('click', () => this.go('next'));
    this.bBack.addEventListener('click', () => this.go('back'));
    this.bSkip.addEventListener('click', () => this.end(true));
    this.card.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.end(true); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); this.go('next'); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); this.go('back'); }
    });
    this.place = () => this.position();
  }
  get open() { return this.i >= 0; }
  start() {
    const vis = (sel) => { const el = document.querySelector(sel); return !!(el && el.offsetParent !== null && el.getClientRects().length); };
    this.steps = availableSteps(this.allSteps, vis);
    if (!this.steps.length) return false;
    this.back = document.activeElement;
    this.root.hidden = false; this.root.classList.toggle('still', this.reduced());
    addEventListener('scroll', this.place, { passive: true }); addEventListener('resize', this.place);
    this.show(0);
    return true;
  }
  go(action) { const j = stepAfter(this.i, this.steps.length, action); if (j == null) this.end(false); else this.show(j); }
  show(i) {
    this.i = i; const s = this.steps[i];
    this.n.textContent = `${i + 1} of ${this.steps.length}`; this.h.textContent = s.title; this.t.textContent = s.text;
    this.bBack.disabled = i === 0; this.bNext.textContent = i === this.steps.length - 1 ? 'Done' : 'Next';
    this.el = document.querySelector(s.sel);
    if (this.el) this.el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: this.reduced() ? 'auto' : 'smooth' });
    this.position();
    // keep following the control while the page settles (smooth scroll, panels filling in as data arrives)
    if (!this.following) { this.following = true; const follow = () => { if (!this.open) { this.following = false; return; } this.position(); requestAnimationFrame(follow); }; requestAnimationFrame(follow); }
    this.card.focus({ preventScroll: true });
  }
  position() {
    if (!this.open || !this.el) return;
    const r = this.el.getBoundingClientRect(), pad = 6, vw = innerWidth, vh = innerHeight;
    Object.assign(this.spot.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + 2 * pad + 'px', height: r.height + 2 * pad + 'px' });
    if (vw < 720) { this.card.style.left = ''; this.card.style.top = ''; this.card.dataset.dock = 'bottom'; return; }
    delete this.card.dataset.dock;
    const cw = this.card.offsetWidth, ch = this.card.offsetHeight;
    let top = r.bottom + pad + 12; if (top + ch > vh - 8) top = Math.max(8, r.top - pad - 12 - ch);
    const left = Math.min(Math.max(8, r.left), vw - cw - 8);
    this.card.style.left = left + 'px'; this.card.style.top = top + 'px';
  }
  end(skipped) {
    if (!this.open) return;
    this.i = -1; this.root.hidden = true;
    removeEventListener('scroll', this.place); removeEventListener('resize', this.place);
    if (this.back && this.back.focus && document.contains(this.back) && this.back !== document.body) this.back.focus({ preventScroll: true });
    this.onEnd(skipped);
  }
}
