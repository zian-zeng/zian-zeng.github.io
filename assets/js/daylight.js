// The page's motion (daylight.js). Progressive enhancement only: without this file every element is visible in its final state
// (start states live under html.js-motion, which the head script withdraws if this file never starts).
// It never touches text content, and never transforms the research map, its ancestors or the site header
// (research.js measures them). research.js keeps the menu, filters, map and nav spy; this file only listens.
(() => {
  'use strict';
  const doc = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const motion = doc.classList.contains('js-motion');
  doc.classList.add('motion-on');
  const raf = fn => requestAnimationFrame(() => requestAnimationFrame(fn));
  const fontsReady = (ms = 1000) => Promise.race([
    document.fonts && document.fonts.load ? Promise.all([
      document.fonts.load('400 64px "Marcellus"'),
      document.fonts.load('italic 300 32px "Newsreader Display"'),
    ]).catch(() => null) : Promise.resolve(),
    new Promise(done => setTimeout(done, ms)),
  ]);

  // ------------------------------------------------------------------------------------------------ header state
  // transparent over Act I; once Act I's bottom passes under the bar it takes its scrim and hairline
  const act1 = $('.hero-act1');
  const header = $('.site-header');
  if (act1 && header && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(([e]) => {
      doc.classList.toggle('is-past-hero', !e.isIntersecting && e.boundingClientRect.top < 0);
    }, { rootMargin: `-${Math.round(header.getBoundingClientRect().height) || 72}px 0px 0px 0px` });
    // the photograph's own plate: once it has passed under the bar, the bio and buttons below it get the scrim
    io.observe($('.hero-plate') || act1);
  } else {
    doc.classList.add('is-past-hero');
  }

  // ------------------------------------------------------------------------------------------------ the phone menu
  // research.js opens and closes it; whatever path closes it (toggle, link, Escape, resize), the page behind is inert
  const menu = $('#mobile-menu');
  if (menu) {
    const behind = () => [$('main'), $('.site-footer'), $('.to-top')].filter(Boolean);
    const sync = () => {
      const open = !menu.hidden;
      behind().forEach(el => { if (open) el.setAttribute('inert', ''); else el.removeAttribute('inert'); });
      doc.classList.toggle('menu-open', open);
    };
    new MutationObserver(sync).observe(menu, { attributes: true, attributeFilter: ['hidden'] });
  }

  // ------------------------------------------------------------------------------------------------ fitted headings
  // A display heading shrinks (never grows) until its widest line fits its column; CSS clamps are the no-JS floor.
  const fitEls = $$('[data-fit]');
  const fitOne = el => {
    const hero = el.dataset.fit === 'hero';
    if (hero) el.style.removeProperty('--fit-size'); else el.style.removeProperty('font-size');
    const avail = el.clientWidth;
    if (!avail) return;
    const size = parseFloat(getComputedStyle(el).fontSize);
    const lines = $$('.hero-line > span, .ln > span', el);
    let widest = 0;
    lines.forEach(s => { widest = Math.max(widest, s.getBoundingClientRect().width); });
    if (!lines.length) widest = el.scrollWidth;
    if (widest > avail + 0.5) {
      const next = Math.max(12, Math.floor(size * (avail / widest) * 0.985));
      if (hero) el.style.setProperty('--fit-size', next + 'px'); else el.style.fontSize = next + 'px';
    }
  };
  const fitAll = () => fitEls.forEach(fitOne);
  if (fitEls.length) {
    doc.classList.add('fit-on');
    fitAll();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitAll);
    let w = innerWidth, h = innerHeight, t = 0;
    addEventListener('resize', () => {
      if (Math.abs(innerWidth - w) < 2 && Math.abs(innerHeight - h) < 60) return;
      w = innerWidth; h = innerHeight;
      clearTimeout(t); t = setTimeout(() => { fitAll(); splitLight(); placePole(); placeInk(); }, 120);
    }, { passive: true });
  }

  // ------------------------------------------------------------------------------------------------ the plates
  // The first screen is a sequence of plates: each is a photograph and a way of setting the name on it (and, on one
  // of them, the portrait). The list is on .hero-act1 (data-plates: kind, layer, ink, hold in ms). Plates dissolve
  // into one another on a slow clock; the words of the name and of the line under it travel from one setting to the
  // next. On the first visit of a session the first plate plays alone, as an opening shot (html.overture, set in the
  // head), and the page's frame fades in when it is over, or at the first scroll, tap, click or key.
  // Without motion the plates change at once and only on request; without this script the page shows one plate, whole.
  doc.classList.add('hero-in', 'hero-done');
  const stageReady = ms => setTimeout(() => doc.classList.add('stage-ready'), ms);
  const stage = $('.hero-act1');
  let plates = [];
  try { plates = JSON.parse((stage && stage.dataset.plates) || '[]'); } catch (e) { plates = []; }
  const layers = stage ? $$('.hero-layer', stage) : [];
  if (!stage || plates.length < 2 || layers.length < plates.length) {
    doc.classList.remove('overture');
    stageReady(2800);
  } else {
    const HOME = Math.max(0, plates.findIndex(p => p.k === 'portrait'));
    // the stage's height, for the photographs' geometry (the stylesheet's fallback is the usual full screen)
    const plateBox = $('.hero-plate', stage);
    const measure = () => stage.style.setProperty('--stage-h', plateBox.offsetHeight + 'px');
    measure();
    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(plateBox);
    const MOVE = 1500;
    const EASE = 'cubic-bezier(.7, 0, .16, 1)';
    const count = plates.length;
    const steps = $$('[data-reel-go]', stage);
    const toggle = $('[data-reel-toggle]', stage);
    const holdAll = /[?&]hold(=|&|$)/.test(location.search);
    const wrap = i => ((i % count) + count) % count;
    const layerOf = i => layers[plates[i].l];
    const photoOf = layer => $('.hero-layer__img', layer);
    // what travels between plates: the two words of the name, the two halves of the line under it, status and links
    const movers = () => [...$$('.hero-line > span', stage), ...$$('.hero-thesis .ln > span', stage), $('.hero-seeking', stage), $('.hero-actions', stage)].filter(Boolean);

    // A plate's photograph is fetched when it is about to be needed, never all at once: its picture carries its
    // sources as data-srcset / data-src until then (the plate the page opens on has real ones, for no-script readers).
    // The promise settles when the photograph can be painted.
    const fetched = new Map();
    const want = i => {
      const layer = layerOf(wrap(i));
      layer.classList.add('is-wanted');
      if (!fetched.has(layer)) {
        const img = $('img', layer);
        $$('source[data-srcset]', layer).forEach(s => { s.srcset = s.dataset.srcset; delete s.dataset.srcset; });
        if (img && img.dataset.src) { img.src = img.dataset.src; delete img.dataset.src; }
        fetched.set(layer, img ? new Promise(done => {
          if (img.complete && img.naturalWidth) { done(); return; }
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          if (img.decode) img.decode().then(done, () => {});
        }) : Promise.resolve());
      }
      return fetched.get(layer);
    };

    // the camera: on a full-bleed plate the photograph pulls back slowly for as long as the plate holds
    const cameras = new WeakMap();
    const camera = i => {
      const layer = layerOf(i), photo = photoOf(layer);
      if (!motion || !photo || layer.dataset.mode === 'paper') return;
      const old = cameras.get(photo);
      if (old) old.cancel();
      cameras.set(photo, photo.animate([{ transform: 'scale(1.065)' }, { transform: 'scale(1)' }], { duration: Math.max(plates[i].hold || 6500, 4000) + 500, easing: 'cubic-bezier(.22, .61, .36, 1)', fill: 'forwards' }));
    };

    let at = -1, paused = false, seen = true, open = false, ready = false, clock = 0, since = 0, spent = 0;
    // the state of plate i, with no motion
    const set = i => {
      const p = plates[i], layer = layerOf(i);
      at = i;
      stage.dataset.kind = p.k;
      stage.dataset.mode = layer.dataset.mode || 'full';
      stage.dataset.at = String(i + 1);
      stage.style.setProperty('--hold', (p.hold || 6500) + 'ms');
      doc.classList.toggle('plate-light', p.ink === 'light');
      doc.classList.toggle('plate-paper', stage.dataset.mode === 'paper');
      layers.forEach(l => l.classList.toggle('is-on', l === layer));
      steps.forEach((b, k) => { if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      fitAll();
    };
    const go = (i, opts = {}) => {
      i = wrap(i);
      if (i === at) return;
      const from = at, moved = motion && from >= 0 && !opts.instant;
      const all = movers(), els = moved ? all : [];
      const first = els.map(el => el.getBoundingClientRect());
      // a move still in flight ends here, whether the next one is animated (it starts from where the words are) or not
      all.forEach(el => el.getAnimations().forEach(a => { if (a.id === 'plate') a.cancel(); }));
      const out = from >= 0 ? layerOf(from) : null, into = layerOf(i);
      // a pair (one photograph, full bleed and then rising out of the paper, or back) moves as one camera tilt: the two
      // layers travel together by the distance between the photograph's two positions, so that they coincide throughout
      let tilt = 0, sky = 0;
      if (moved && out && out !== into && out.dataset.photo && out.dataset.photo === into.dataset.photo) {
        const a = photoOf(out), b = photoOf(into);
        tilt = a && b && Math.abs(a.offsetWidth - b.offsetWidth) < 2 ? b.offsetTop - a.offsetTop : (into.dataset.mode === 'paper' ? 1 : -1) * stage.clientHeight * .08;
        const cam = a && cameras.get(a);
        if (cam && cam.playState === 'running') {   // the camera settles first, quickly, so the two photographs register
          const left = cam.effect.getComputedTiming().endTime - (cam.currentTime || 0);
          if (left > 450) cam.updatePlaybackRate(left / 450);
        }
        // the paper plate's sky is dissolved over this length; the full-bleed one loses or regains its sky as it travels
        const paper = into.dataset.mode === 'paper' ? into : out, cs = getComputedStyle(paper);
        sky = plateBox.offsetHeight * (parseFloat(cs.getPropertyValue('--photo-h')) || .66) * (parseFloat(cs.getPropertyValue('--photo-fade')) || .34);
        clearTimeout(into._t);
        into.style.transition = 'none';
        into.style.transform = `translate3d(0, ${-tilt}px, 0)`;
        if (into !== paper) into.style.setProperty('--sky', sky + 'px');
        void into.offsetWidth;
        into.style.transition = '';
      }
      if (!tilt) { clearTimeout(into._t); into.style.transition = 'none'; into.style.transform = ''; into.style.removeProperty('--sky'); void into.offsetWidth; into.style.transition = ''; }
      spent = 0;
      set(i);
      want(i);
      want(i + 1);
      camera(i);
      if (tilt) {
        into.style.transform = '';
        into.style.removeProperty('--sky');
        out.style.transform = `translate3d(0, ${tilt}px, 0)`;
        if (out.dataset.mode !== 'paper') out.style.setProperty('--sky', sky + 'px');
        clearTimeout(out._t);
        out._t = setTimeout(() => { out.style.transition = 'none'; out.style.transform = ''; out.style.removeProperty('--sky'); void out.offsetWidth; out.style.transition = ''; }, MOVE + 300);
      }
      els.forEach((el, k) => {
        const a = first[k], b = el.getBoundingClientRect();
        if (!a.width || !b.width) return;
        const s = a.width / b.width, dx = a.left - b.left, dy = a.top - b.top;
        if (Math.abs(dx) < .5 && Math.abs(dy) < .5 && Math.abs(s - 1) < .004) return;
        el.style.transformOrigin = '0 0';
        el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${s})` }, { transform: 'none' }], { duration: MOVE, easing: EASE, id: 'plate' });
      });
    };

    // the clock: a plate holds for its time, less whatever has already passed; it rests while the sequence is stopped,
    // the page is hidden, the stage is out of sight or the phone menu is open
    const running = () => ready && motion && !holdAll && !paused && seen && !document.hidden && !(menu && !menu.hidden);
    const halt = () => {
      if (!clock) return;
      clearTimeout(clock); clock = 0;
      spent += performance.now() - since;
      doc.classList.remove('reel-running');
    };
    const resume = () => {
      if (clock || !running()) return;
      since = performance.now();
      clock = setTimeout(advance, Math.max(60, (plates[at].hold || 6500) - spent));
      doc.classList.add('reel-running');
    };
    const sync = () => { halt(); resume(); };
    const kinds = ['wheel', 'touchmove', 'pointerdown', 'keydown'];
    const leaveOpening = quiet => {
      if (!open) return;
      open = false;
      ready = true;
      kinds.forEach(k => removeEventListener(k, onFirst, true));
      doc.classList.remove('overture', 'overture-playing');
      doc.classList.add('landed');
      stageReady(MOVE + 500);
      if (!quiet) { clock = 0; go(HOME); sync(); }
    };
    function onFirst() { clearTimeout(clock); clock = 0; doc.classList.remove('reel-running'); leaveOpening(false); }
    function advance() {
      clock = 0;
      doc.classList.remove('reel-running');
      if (open) { leaveOpening(false); return; }
      go(at + 1);
      sync();
    }
    const show = i => { halt(); leaveOpening(true); go(i); spent = 0; sync(); };

    steps.forEach((b, k) => b.addEventListener('click', () => show(k)));
    $$('[data-reel-prev]', stage).forEach(b => b.addEventListener('click', () => show(at - 1)));
    $$('[data-reel-next]', stage).forEach(b => b.addEventListener('click', () => show(at + 1)));
    if (toggle) toggle.addEventListener('click', () => {
      paused = !paused;
      toggle.setAttribute('aria-pressed', String(paused));
      toggle.setAttribute('aria-label', paused ? 'Play the photographs' : 'Pause the photographs');
      sync();
    });
    stage.addEventListener('keydown', e => {
      if (!e.target.closest || !e.target.closest('.reel')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); show(at + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(at - 1); }
    });
    document.addEventListener('visibilitychange', sync);
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { seen = e.intersectionRatio > .4; sync(); }, { threshold: [0, .4, .6] }).observe($('.hero-plate', stage));
    if (menu) new MutationObserver(sync).observe(menu, { attributes: true, attributeFilter: ['hidden'] });

    doc.classList.add('plates-on');
    if (motion && HOME !== 0 && doc.classList.contains('overture')) {
      open = true;
      set(0);
      kinds.forEach(k => addEventListener(k, onFirst, { capture: true, passive: true }));
      // the title card and the clock start once the photograph can be shown (2.2s at most), so a slow connection never
      // eats the shot
      Promise.race([Promise.all([want(0), fontsReady(900)]), new Promise(d => setTimeout(d, 2200))]).then(() => {
        if (!open) return;
        doc.classList.add('overture-playing');
        camera(0);
        want(HOME);
        ready = true;
        sync();
      });
    } else {
      doc.classList.remove('overture');
      set(HOME);
      want(HOME);
      want(HOME + 1);
      stageReady(2800);
      ready = true;
      sync();
    }
    // for the capture scripts: show a plate (at once, if asked), leave the opening
    window.__plates = { count, at: () => at, go: (i, instant) => { halt(); leaveOpening(true); go(i, { instant }); spent = 0; sync(); } };
    window.__leaveOverture = () => { if (open) onFirst(); };
  }

  // ------------------------------------------------------------------------------------------------ reading light
  // The Aristotle line and the Hamlet verse brighten line by line as they cross the middle of the screen. The epigraph
  // is split into its rendered lines at runtime (words only re-wrapped in spans; the text is untouched).
  const lightBlocks = $$('[data-light]');

  let lightIO = null;
  // the lines light one after another (--l) as soon as the block is inside the window, or at once if it was passed
  const watchLines = lines => {
    lines.forEach((l, i) => l.style.setProperty('--l', String(Math.min(i, 5))));
    if (!motion || !('IntersectionObserver' in window)) { lines.forEach(l => l.classList.add('is-lit')); return; }
    if (!lightIO) lightIO = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting || e.boundingClientRect.bottom < 0) { e.target.classList.add('is-lit'); lightIO.unobserve(e.target); }
    }), { rootMargin: '0px 0px -4% 0px' });
    lines.forEach(l => lightIO.observe(l));
  };
  function splitLight() {
    lightBlocks.forEach(block => {
      const p = block.querySelector('p');
      if (!p || p.querySelector('.rl:not(.rl--line)')) { // the Hamlet verse is already set in lines
        if (!block.dataset.watched) { block.dataset.watched = '1'; watchLines($$('.rl', block)); }
        return;
      }
      // unwrap any previous split, then wrap words and group them by rendered line
      $$('.rl--line', p).forEach(line => line.replaceWith(...line.childNodes));
      $$('.rw', p).forEach(w => w.replaceWith(...w.childNodes));
      p.normalize();
      const words = [];
      Array.from(p.childNodes).forEach(node => {
        if (node.nodeType !== 3) return;
        const frag = document.createDocumentFragment();
        node.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
          const w = document.createElement('span');
          w.className = 'rw';
          w.textContent = part;
          frag.appendChild(w);
          words.push(w);
        });
        node.replaceWith(frag);
      });
      // measure every word first, then move words (and the spaces between them) into one span per rendered line
      const tops = words.map(w => Math.round(w.getBoundingClientRect().top));
      let lineTop = null, current = null, wi = 0;
      const lines = [];
      Array.from(p.childNodes).forEach(node => {
        if (node.nodeType === 1 && node.classList.contains('rw')) {
          const top = tops[wi++];
          if (lineTop === null || Math.abs(top - lineTop) > 6) {
            lineTop = top;
            current = document.createElement('span');
            current.className = 'rl rl--line';
            p.insertBefore(current, node);
            lines.push(current);
          }
        }
        if (current && node.parentNode === p && node !== current) current.appendChild(node);
      });
      $$('.rw', p).forEach(w => w.replaceWith(...w.childNodes));
      lines.forEach(l => l.normalize());
      watchLines(lines);
    });
  }
  if (lightBlocks.length) {
    const go = () => splitLight();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(go); else go();
  }

  // ------------------------------------------------------------------------------------------------ reveals
  // Arrivals keep pace with the reader. Scrolling briskly (over about half a screen a second) halves them; scrolling
  // fast (over about a screen a second) cuts them to a blink: a block is simply there when it arrives, and nothing is
  // still animating behind a reader who has moved on. (The stylesheet does the shortening, under html.brisk / .swift.)
  if (motion) {
    let lastY = scrollY, lastT = performance.now(), calmB = 0, calmS = 0;
    addEventListener('scroll', () => {
      const now = performance.now(), dt = now - lastT;
      if (dt < 16) return;
      const pace = Math.abs(scrollY - lastY) / dt * 1000 / Math.max(innerHeight, 480);   // screens per second
      lastY = scrollY; lastT = now;
      if (pace > .55) { doc.classList.add('brisk'); clearTimeout(calmB); calmB = setTimeout(() => doc.classList.remove('brisk'), 300); }
      if (pace > 1.05) { doc.classList.add('swift'); clearTimeout(calmS); calmS = setTimeout(() => doc.classList.remove('swift'), 300); }
    }, { passive: true });
  }
  const inMap = el => !!el.closest('.map-section');
  const targets = $$('[data-reveal]').filter(el => !inMap(el));
  // the research marks draw their strokes as their rows arrive
  $$('.paper-row .research-mark g > *').forEach(el => {
    if (el.classList.contains('solid')) return;
    try { el.setAttribute('pathLength', '1'); el.style.strokeDasharray = '1'; } catch (e) { /* ignore */ }
  });
  $$('.paper-row .research-mark').forEach(m => m.classList.add('is-drawn'));
  const finish = el => {
    if (doc.classList.contains('swift')) {   // flying past: the block is there, with no animation at all
      el.classList.add('is-in', 'is-done', 'arrived');
      raf(() => el.classList.remove('arrived'));
      return;
    }
    el.classList.add('is-in');
    if (el.dataset.reveal === 'rise') setTimeout(() => el.classList.add('is-done'), 900);
  };
  const markLines = el => $$('.ln', el).forEach((ln, i) => ln.style.setProperty('--l', String(i)));
  $$('[data-reveal="rise"]').forEach(markLines);
  if (!motion || !('IntersectionObserver' in window)) {
    targets.forEach(el => el.classList.add('is-in', 'is-done'));
  } else {
    // A slit starts fully clipped, and a fully clipped box can be reported as not intersecting however far it is
    // scrolled into view: such a target is watched through its parent, which has an area of its own.
    const watched = new Map();
    const io = new IntersectionObserver(entries => {
      let batch = 0;
      // in view, or already scrolled past (a fast scroll or a jump must never leave a block hidden above)
      entries.filter(e => e.isIntersecting || e.boundingClientRect.bottom < 0).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top).forEach(e => {
        (watched.get(e.target) || []).forEach(el => {
          if (el.dataset.reveal === 'row' || el.closest('[data-stagger]')) el.style.setProperty('--i', String(Math.min(batch++, 4)));
          finish(el);
        });
        watched.delete(e.target);
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -3% 0px', threshold: 0 });   // a block starts as soon as it is inside the window
    targets.forEach(el => {
      const parent = el.parentElement;
      const seen = el.dataset.reveal === 'slit' && parent && !parent.matches('main, body') ? parent : el;
      if (!watched.has(seen)) watched.set(seen, []);
      watched.get(seen).push(el);
      io.observe(seen);
    });

    // arriving at a fragment: everything above and inside the target is shown at once, without transitions
    const settleTo = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      const target = id && document.getElementById(id);
      if (!target) return;
      const limit = target.getBoundingClientRect().bottom + scrollY + innerHeight;
      doc.classList.add('instant');
      targets.forEach(el => {
        if (el.getBoundingClientRect().top + scrollY < limit) { el.classList.add('is-in', 'is-done'); io.unobserve(el); }
      });
      raf(() => doc.classList.remove('instant'));
    };
    if (location.hash) settleTo();
    addEventListener('hashchange', settleTo);
    addEventListener('beforeprint', () => targets.forEach(el => el.classList.add('is-in', 'is-done')));

    // after the first filter or search, every row is simply there; rows research.js shows again fade in (CSS)
    const revealRows = () => {
      doc.classList.add('filtered');
      $$('.paper-row[data-reveal]').forEach(el => { el.classList.add('is-in'); io.unobserve(el); });
    };
    $$('[data-filter]').forEach(b => b.addEventListener('click', revealRows));
    const search = $('[data-paper-search]');
    if (search) search.addEventListener('input', revealRows, { once: true });
    $$('[data-paper-link], [data-atlas-link], a[href="#publications"]').forEach(a => a.addEventListener('click', revealRows));
  }

  // ------------------------------------------------------------------------------------------------ the filter ink
  // one brass underline slides to the pressed filter (research.js sets aria-pressed)
  const filterBar = $('.filter-buttons');
  function placeInk() {
    if (!filterBar) return;
    const on = filterBar.querySelector('[aria-pressed="true"]');
    if (!on || !on.offsetWidth) return;
    filterBar.style.setProperty('--ux', on.offsetLeft + 'px');
    filterBar.style.setProperty('--uw', on.offsetWidth + 'px');
    filterBar.style.setProperty('--uy', (on.offsetTop + on.offsetHeight - 6) + 'px');
    filterBar.classList.add('has-ink');
  }
  if (filterBar) {
    new MutationObserver(placeInk).observe(filterBar, { attributes: true, subtree: true, attributeFilter: ['aria-pressed'] });
    const toolbar = filterBar.closest('[data-filters]');
    if (toolbar) new MutationObserver(() => raf(placeInk)).observe(toolbar, { attributes: true, attributeFilter: ['hidden'] });
    raf(placeInk);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeInk);
  }

  // ------------------------------------------------------------------------------------------------ the long exposure
  // the star-trail sky turns about the celestial pole; find where the pole renders inside the cover-fitted layer
  const interlude = $('.interlude');
  function placePole() {
    if (!interlude) return;
    const sky = $('.interlude__sky', interlude);
    const img = sky && sky.querySelector('img');
    if (!img) return;
    const [px, py] = (interlude.dataset.pole || '0.424 0.198').split(' ').map(Number);
    const [ox, oy] = (interlude.dataset.fit || '0.42 0.30').split(' ').map(Number);
    const W = sky.clientWidth, H = sky.clientHeight;
    const nw = img.naturalWidth || 2560, nh = img.naturalHeight || 1440;
    if (!W || !H) return;
    const s = Math.max(W / nw, H / nh);
    const rw = nw * s, rh = nh * s;
    const x = (W - rw) * ox + px * rw, y = (H - rh) * oy + py * rh;
    sky.style.setProperty('--pole-x', (x / W * 100).toFixed(2) + '%');
    sky.style.setProperty('--pole-y', (y / H * 100).toFixed(2) + '%');
  }
  if (interlude) {
    const img = $('.interlude__sky img', interlude);
    if (img && !img.complete) img.addEventListener('load', placePole, { once: true });
    placePole();
  }

  // ------------------------------------------------------------------------------------------------ photographs ahead
  // The photographs that open sections are large. Each is fetched and decoded while the reader is still about two
  // screens away, so it is ready to paint when it arrives: the page never pauses to unpack it, and the words over it
  // arrive on time.
  const ahead = $$('.chapter-photo img, .paper-feature__photo img, .opener-photo img, .about-scene img');
  if (ahead.length && 'IntersectionObserver' in window) {
    const near = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      near.unobserve(e.target);
      const img = e.target;
      img.loading = 'eager';
      if (img.decode) img.decode().catch(() => { /* not decodable yet: it will simply paint when loaded */ });
    }), { rootMargin: '200% 0px 200% 0px' });
    ahead.forEach(img => near.observe(img));
  }

  // ------------------------------------------------------------------------------------------------ the map's comet
  // The comet runs the episode ring (map.css: rm-orbit, one lap in 46s, clockwise from Act at 45°), and the panel
  // follows it: as the comet passes a question's name on the ring, that question is selected, through its own tab
  // (as the map's diagram regions do). A visitor's own choice moves the comet to that name, so the two always agree.
  // While the pointer rests on the panel, or keyboard focus is inside the map, the comet holds; the map's pause
  // button stops it. Only where chart and panel stand side by side: stacked (phones), the panel is out of the
  // comet's sight, and a panel that changed by itself would move the page under the reader.
  const atlasEl = $('#research-map .rm-atlas');
  const orbitEl = atlasEl && $('.rm-orbit', atlasEl);
  const chartEl = atlasEl && $('[data-rm-chart]', atlasEl);
  const panelEl = atlasEl && $('#atlas-panel', atlasEl);
  const ringTabs = atlasEl ? $$('.rm-tab[data-phase][data-rm-angle]', atlasEl).map(el => ({ el, phase: el.dataset.phase, angle: +el.dataset.rmAngle })).sort((a, b) => a.angle - b.angle) : [];
  if (atlasEl && orbitEl && chartEl && panelEl && ringTabs.length === 3 && orbitEl.getAnimations) {
    const LAP = 46000;
    const FROM = 45;
    const lap = () => orbitEl.getAnimations().find(a => a.animationName === 'rm-orbit') || null;
    const within = t => ((t % LAP) + LAP) % LAP;
    const angleOf = a => (FROM + 360 * within(a.currentTime || 0) / LAP) % 360;
    const phaseAt = angle => {
      let found = ringTabs[ringTabs.length - 1];
      ringTabs.forEach(t => { if (angle >= t.angle) found = t; });
      return found.phase;
    };
    const sideBySide = () => {
      const c = chartEl.getBoundingClientRect(), p = panelEl.getBoundingClientRect();
      return p.width > 0 && p.left >= c.right - 4;
    };
    let expected = null;
    const choose = phase => {
      const tab = document.getElementById('tab-' + phase);
      if (!tab || tab.getAttribute('aria-selected') === 'true') return;
      expected = phase;
      tab.click();
    };
    // a visitor's choice: the comet appears just past that name and goes on from there
    const moveTo = phase => {
      const a = lap();
      const t = ringTabs.find(x => x.phase === phase);
      if (!a || !t) return;
      const now = a.currentTime || 0;
      const target = ((t.angle + 3 - FROM + 360) % 360) / 360 * LAP;
      const here = within(now);
      a.currentTime = now - here + target + (target < here ? LAP : 0);
      if (orbitEl.animate && motion) orbitEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 480, easing: 'ease-out' });
    };
    new MutationObserver(() => {
      const phase = atlasEl.dataset.phase;
      if (phase === expected) { expected = null; return; }
      expected = null;
      moveTo(phase);
    }).observe(atlasEl, { attributes: true, attributeFilter: ['data-phase'] });
    // hold while the reader rests on the panel, or moves through the map with the keyboard
    let overPanel = false;
    const keyboardInside = () => {
      const el = document.activeElement;
      try { return !!el && el !== document.body && atlasEl.contains(el) && el.matches(':focus-visible'); } catch (e) { return false; }
    };
    const hold = () => atlasEl.classList.toggle('dl-hold', overPanel || keyboardInside());
    panelEl.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { overPanel = true; hold(); } });
    panelEl.addEventListener('pointerleave', () => { overPanel = false; hold(); });
    atlasEl.addEventListener('focusin', hold);
    atlasEl.addEventListener('focusout', () => setTimeout(hold, 0));
    const follow = () => {
      if (document.hidden) return;
      const a = lap();
      if (!a || a.playState !== 'running' || atlasEl.classList.contains('dl-hold') || atlasEl.classList.contains('rm-paused') || !sideBySide()) return;
      choose(phaseAt(angleOf(a)));
    };
    setInterval(follow, 200);
  }
})();
