// Example stage for /cli/. Left: a replay of real dogejs output (cli-stage-data.js, captured from runs of
// dist/cli.mjs in a pseudo-terminal on testnet). Right: the commands, numbered, each with a Copy button.
import { TABS } from './cli-stage-data.js?v=202612021611';
import { $, h, clear, esc, initTabs, reducedMotion, verdict, card } from './d2-kit.js?v=202612021611';

const OUTCOME = {
  keys: 'Key created, address read and checked, message signed and verified. No secret was printed.',
  send: 'Sweep planned: 49.99808 DOGE to one output, fee 0.00192 DOGE. Dry run: nothing was sent.',
  offline: 'Signed file checked: 25.00 DOGE out, fee 0.00226 DOGE. Dry run: nothing was sent.',
  payout: 'Payout of 2 payments (7.50 DOGE) planned, sent and resumed safely. Running it again pays nothing twice.',
  psbt: 'Transaction shared as a PSBT, signed, finalized and checked: 12.50 DOGE out, fee 0.00226 DOGE. Nothing was sent.',
  multisig: '2 of 3 signatures combined. 10.00 DOGE out, fee 0.00373 DOGE. Dry run: nothing was sent.',
};
const firstSentence = (t) => (t.match(/^[^.]+\./) || [t])[0];

const screen = $('t-screen');
const status = $('t-status');
const play = $('t-play');
const all = $('t-all');
const list = $('t-list');
const blurb = $('t-blurb');
const reduced = reducedMotion();

let tab = 0;
let timer = 0;
let playing = false;
let done = 0;
let cur = -1;
let typed = 0;
let shown = 0;
let phase = 'idle';

const steps = () => TABS[tab].steps.filter((s) => s.replay);
const cmdHtml = (s, n) => `<span class="p">$ </span><span class="cmd">${esc(s.cmd.slice(0, n))}</span>`;

function draw() {
  const st = steps();
  const parts = [];
  for (let i = 0; i < done; i++) parts.push(cmdHtml(st[i], st[i].cmd.length) + (st[i].html ? `\n${st[i].html}` : '') + '\n');
  if (cur >= 0 && cur < st.length && done <= cur) {
    const s = st[cur];
    if (phase === 'type') parts.push(`${cmdHtml(s, typed)}<span class="cur"> </span>`);
    else parts.push(cmdHtml(s, s.cmd.length) + (shown ? `\n${s.html.split('\n').slice(0, shown).join('\n')}` : ''));
  }
  screen.innerHTML = parts.join('\n');
  screen.scrollTop = screen.scrollHeight;
  renderResult();
}

function renderResult() {
  const st = steps();
  const all = done >= st.length;
  const items = st.map((s, i) => {
    const state = i < done ? '' : (i === cur ? 'now' : 'pend');
    return h('li', { class: state }, h('div', {}, h('code', { text: s.cmd.split(/\s+/).filter((w) => !w.startsWith('-')).slice(0, 3).join(' ') }), h('small', { text: firstSentence(s.explain) })));
  });
  const ran = Math.min(done, st.length);
  const banner = all
    ? verdict('ok', `All ${st.length} commands ran`, OUTCOME[TABS[tab].id] || '')
    : h('div', { class: 'd2-verdict neutral' }, h('span', { class: 'd2-spin idle', 'aria-hidden': 'true' }), h('div', {}, h('p', { class: 'd2-verdict-t', text: `${ran} of ${st.length} commands done` }), h('p', { class: 'd2-verdict-s', text: 'Press Play, or Show all, to finish the run.' })));
  clear($('t-result')).append(card(banner, h('ul', { class: 'u-checklist small d2-cmdck' }, items)));
}

function mark(i) {
  const st = steps();
  const id = i >= 0 && st[i] ? st[i].idx : -1;
  Array.from(list.children).forEach((li) => li.classList.toggle('cur', Number(li.dataset.idx) === id));
}

function stop() {
  playing = false;
  clearTimeout(timer);
  play.textContent = done >= steps().length ? 'Play again' : (cur >= 0 && phase !== 'idle' ? 'Resume' : 'Play');
}

function tick() {
  if (!playing) return;
  const st = steps();
  if (cur >= st.length) {
    done = st.length; cur = -1; phase = 'idle'; draw(); mark(-1); stop();
    status.textContent = `All ${st.length} commands ran.`;
    return;
  }
  const s = st[cur];
  if (phase === 'type') {
    if (typed < s.cmd.length) { typed = Math.min(s.cmd.length, typed + 3); draw(); timer = setTimeout(tick, 16); return; }
    phase = 'print'; shown = 0; timer = setTimeout(tick, 300); draw(); return;
  }
  const lines = s.html ? s.html.split('\n') : [];
  if (shown < lines.length) { shown = Math.min(lines.length, shown + 2); draw(); timer = setTimeout(tick, 40); return; }
  done = cur + 1; cur += 1; typed = 0; phase = 'type'; shown = 0;
  if (cur < st.length) { status.textContent = `Command ${cur + 1} of ${st.length}`; mark(cur); }
  draw();
  timer = setTimeout(tick, 600);
}

function reset() {
  clearTimeout(timer);
  playing = false;
  const st = steps();
  typed = 0; shown = 0; phase = 'idle'; cur = -1;
  done = reduced ? st.length : Math.min(3, st.length);
  draw(); mark(-1);
  play.textContent = 'Play';
}

function startPlay() {
  const st = steps();
  if (done >= st.length || cur < 0) { done = 0; cur = 0; typed = 0; shown = 0; phase = 'type'; }
  playing = true;
  play.textContent = 'Pause';
  status.textContent = `Command ${cur + 1} of ${st.length}`;
  mark(cur);
  tick();
}

function renderSteps() {
  const t = TABS[tab];
  blurb.textContent = t.blurb;
  clear(list);
  let n = 0;
  t.steps.forEach((s) => {
    n += 1;
    s.idx = n;
    const btn = h('button', { type: 'button', 'aria-label': `Copy command ${n}`, text: 'Copy' });
    const pre = h('pre', { tabindex: '0' }, h('code', { text: s.cmd }));
    list.append(h('li', { 'data-idx': n },
      h('p', { class: 'why', text: `${n}. ${s.explain}${s.replay ? '' : ' Not in the replay.'}` }),
      h('div', { class: 'u-code' }, h('div', { class: 'bar' }, h('span', { text: `Step ${n}` }), btn), pre)));
  });
}

function select(i) {
  tab = i;
  renderSteps();
  reset();
  status.textContent = reduced ? 'The whole transcript is shown.' : `Press Play to watch ${steps().length} commands run.`;
}

play.addEventListener('click', () => { if (playing) { stop(); status.textContent = 'Paused.'; } else startPlay(); });
all.addEventListener('click', () => {
  clearTimeout(timer); playing = false;
  done = steps().length; cur = -1; phase = 'idle';
  draw(); mark(-1);
  play.textContent = 'Play again';
  status.textContent = 'Showing the whole transcript.';
});
if (reduced) { play.hidden = true; all.hidden = true; }
initTabs($('example'), (i) => select(i));
