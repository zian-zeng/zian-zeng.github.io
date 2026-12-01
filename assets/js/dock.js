// Floating "back to top" (and the music button that stands above it), on the home page and the CV page alike: shown as
// soon as the page starts to move (about one and a half turns of the wheel, by which time the first screen's controls in
// that corner have moved up and out of the way) and kept from then on, down to the very foot of the page (the owner: "it
// should always stay"). Where a footer's own line would run under the pair (narrow screens, where the pair stands over
// the text column), the pair rests on top of that line instead of covering it: --dock-lift raises both tiles by the
// overlap. A footer that arrives later (the CV shown inside the home page, cvview.js) is watched from then on.
(() => {
  'use strict';
  const button = document.querySelector('.to-top');
  if (!button) return;
  let moved = false;
  // (the first screen ends in the reel's controls, in that corner: 170 px of scroll takes them clear of the record player)
  const onScroll = () => { const m = window.scrollY > 170; if (m !== moved) { moved = m; button.classList.toggle('is-visible', moved); } };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  // where the page's own top is not shown (the CV inside the home page), the button goes straight up
  button.addEventListener('click', e => {
    const top = document.getElementById('top');
    if (top && top.getClientRects().length) return;
    e.preventDefault();
    scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  });
  if (!('IntersectionObserver' in window)) return;
  const root = document.documentElement.style;
  const GAP = 12;
  let lift = 0, raf = 0;
  const near = new Set(), seen = new WeakSet();
  const place = () => {
    raf = 0;
    const b = button.getBoundingClientRect();
    const base = innerHeight - b.bottom - lift;                      // the pair's own distance from the window's foot
    let next = 0;
    for (const row of near) {
      const boxes = [...row.children].map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.height);
      if (!boxes.length) continue;
      const top = Math.min(...boxes.map((r) => r.top));
      const under = boxes.some((r) => r.right > b.left - GAP && r.left < b.right + GAP);
      if (under) next = Math.max(next, Math.round(innerHeight - base - top + GAP));
    }
    if (next !== lift) { lift = next; root.setProperty('--dock-lift', lift + 'px'); }
  };
  const queue = () => { if (!raf) raf = requestAnimationFrame(place); };
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) { if (entry.isIntersecting) near.add(entry.target); else near.delete(entry.target); }
    if (near.size) { addEventListener('scroll', queue, { passive: true }); addEventListener('resize', queue); queue(); }
    else { removeEventListener('scroll', queue); removeEventListener('resize', queue); if (lift) { lift = 0; root.setProperty('--dock-lift', '0px'); } }
  }, { rootMargin: '0px 0px 160px 0px' });
  const watch = () => document.querySelectorAll('.site-footer .footer-row').forEach((row) => { if (!seen.has(row)) { seen.add(row); io.observe(row); } });
  watch();
  document.addEventListener('site:view', () => { watch(); onScroll(); queue(); });
})();
