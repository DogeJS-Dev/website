// The era timeline: each button shows that real block in the "Verify a real block" example above.
for (const btn of document.querySelectorAll('[data-show-block]')) {
  btn.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('node-show-block', { detail: { height: Number(btn.dataset.showBlock) } }));
    const stage = document.getElementById('example');
    if (stage) stage.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  });
}
