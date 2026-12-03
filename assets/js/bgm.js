/* Background music: two lists (classical guitar, played by default, and modern songs), each shuffled afresh for every
   visit. "Music" sits at the end of the navigation (on a phone, its bars sit beside the menu button; on the CV page,
   beside the PDF button); it opens a dropdown panel with the switch between the two lists, the controls, and the list
   in playing order, where any piece can be chosen. As a piece begins, a small capsule under the bar names it.
   Browsers let a page make sound only once the visitor has interacted with it, so when the first attempt is refused
   the music begins with the visitor's first click, tap or key anywhere (the player's own controls do what they say).
   Within a visit (sessionStorage) the order, the piece, the position and a pause carry over from page to page; the
   volume is remembered (localStorage). The lists come from content/music.json via build_site.py (#bgm-data). */
(() => {
  'use strict';
  const node = document.getElementById('bgm-data');
  if (!node || typeof Audio === 'undefined') return;
  const DATA = JSON.parse(node.textContent);
  const NAMES = Object.keys(DATA.lists);
  if (!NAMES.length) return;

  const storage = kind => { try { const s = window[kind]; s.getItem('x'); return s; } catch (e) { return null; } };
  const ss = storage('sessionStorage'), ls = storage('localStorage');
  const read = (s, k) => { try { return s ? JSON.parse(s.getItem(k) || 'null') : null; } catch (e) { return null; } };
  const write = (s, k, v) => { try { if (s) s.setItem(k, JSON.stringify(v)); } catch (e) { /* full or blocked */ } };
  // the remembered volume has a new name: a level saved under the first, louder default (0.6) is not carried over
  const S_KEY = 'zz-bgm-visit', L_KEY = 'zz-bgm-v2';
  const QUIET = 0.08;
  const MIX_GAIN_DB = -6.5; // Overall soundtrack level at every slider setting.
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const time = s => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  // ---- the order of play: a fresh shuffle of each list per visit; a list that runs out is shuffled again
  const shuffle = (n, notFirst) => {
    const a = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    if (n > 1 && a[0] === notFirst) { const j = 1 + Math.floor(Math.random() * (n - 1)); [a[0], a[j]] = [a[j], a[0]]; }
    return a;
  };
  const isOrder = (o, n) => Array.isArray(o) && o.length === n && new Set(o).size === n && o.every(i => Number.isInteger(i) && i >= 0 && i < n);
  const saved = read(ss, S_KEY);
  const fresh = () => ({
    list: NAMES.includes(DATA.default) ? DATA.default : NAMES[0],
    order: Object.fromEntries(NAMES.map(n => [n, shuffle(DATA.lists[n].tracks.length)])),
    pos: Object.fromEntries(NAMES.map(n => [n, 0])), t: 0, paused: false, repeat: false
  });
  const st = saved && NAMES.includes(saved.list) && NAMES.every(n => isOrder(saved.order && saved.order[n], DATA.lists[n].tracks.length)
    && Number.isInteger(saved.pos && saved.pos[n]) && saved.pos[n] >= 0 && saved.pos[n] < DATA.lists[n].tracks.length) ? saved : fresh();
  const prefs = read(ls, L_KEY) || {};
  try { if (ls) ls.removeItem('zz-bgm'); } catch (e) { /* blocked */ }
  let volume = typeof prefs.volume === 'number' ? clamp(prefs.volume, 0, 1) : QUIET;
  let lastLoud = volume || QUIET;

  const tracks = name => DATA.lists[name || st.list].tracks;
  const track = () => tracks()[st.order[st.list][st.pos[st.list]]];
  const playbackVolume = () => {
    const { gainDb = 0 } = track();
    return Math.min(1, volume * 10 ** ((MIX_GAIN_DB + gainDb) / 20));
  };
  const subline = t => t.credit || '';   // a composer or player only where the file name gave one

  // ---- the audio element and its output level
  const audio = new Audio();
  audio.preload = 'none';
  st.repeat = st.repeat === true;          // repeat one piece: kept for the visit, like the order and a pause
  audio.loop = st.repeat;
  try { audio.volume = 0.5; } catch (e) { /* hardware volume only */ }
  const nativeVolume = Math.abs(audio.volume - 0.5) < 0.01;
  const Context = window.AudioContext || window.webkitAudioContext;
  let gain = null;
  if (!nativeVolume && Context) {
    // Some phones fix the media element at full volume. Attenuate the same audio stream before it reaches the speakers.
    let context;
    try {
      context = new Context();
      const node = context.createGain();
      node.gain.value = playbackVolume();
      node.connect(context.destination);
      context.createMediaElementSource(audio).connect(node);
      gain = node;
    } catch (e) {
      if (context) context.close().catch(() => {});
    }
  }
  const volumeWorks = nativeVolume || !!gain;
  const applyLevel = level => {
    if (gain) gain.gain.value = level;
    else if (nativeVolume) audio.volume = level;
  };
  applyLevel(playbackVolume());

  // ---- markup
  const ICON = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8.5 5.8v12.4a.6.6 0 0 0 .9.5l9.6-6.2a.6.6 0 0 0 0-1L9.4 5.3a.6.6 0 0 0-.9.5Z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="7" y="5.5" width="3.4" height="13" rx=".9" fill="currentColor"/><rect x="13.6" y="5.5" width="3.4" height="13" rx=".9" fill="currentColor"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6.6v10.8a.55.55 0 0 0 .85.46l8.1-5.4a.55.55 0 0 0 0-.92l-8.1-5.4A.55.55 0 0 0 6 6.6Z" fill="currentColor"/><rect x="16.2" y="6" width="2.2" height="12" rx=".8" fill="currentColor"/></svg>',
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18 6.6v10.8a.55.55 0 0 1-.85.46l-8.1-5.4a.55.55 0 0 1 0-.92l8.1-5.4a.55.55 0 0 1 .85.46Z" fill="currentColor"/><rect x="5.6" y="6" width="2.2" height="12" rx=".8" fill="currentColor"/></svg>',
    loop: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5.5 11.2V9.6a2.6 2.6 0 0 1 2.6-2.6h9.4M15.2 4.6 17.6 7l-2.4 2.4M18.5 12.8v1.6a2.6 2.6 0 0 1-2.6 2.6H6.5M8.8 19.4 6.4 17l2.4-2.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M11.3 10.9 12.4 10.2V14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    vol: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4.5 9.5h3l4.2-3.6a.5.5 0 0 1 .8.4v11.4a.5.5 0 0 1-.8.4L7.5 14.5h-3a.5.5 0 0 1-.5-.5v-4a.5.5 0 0 1 .5-.5Z" fill="currentColor"/><path class="bgm-vol__w1" d="M15.4 9.3a3.6 3.6 0 0 1 0 5.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path class="bgm-vol__w2" d="M17.8 7a7 7 0 0 1 0 10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path class="bgm-vol__x" d="M15.5 9.5l5 5m0-5l-5 5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'
  };
  const bars = '<span class="bgm-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';

  // the triggers, in the bar of each page (a corner button if a page has no such bar)
  const triggers = [];
  const trigger = (where, label) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nav-music nav-music--' + where;
    b.setAttribute('aria-controls', 'bgm-panel');
    b.setAttribute('aria-expanded', 'false');
    b.innerHTML = bars + (label ? '<span class="nav-music__label" aria-hidden="true">Music</span>' : '');
    triggers.push(b);
    return b;
  };
  const deskNav = document.querySelector('.site-header .desktop-nav');
  if (deskNav) deskNav.appendChild(trigger('desk', true));
  const menuToggle = document.querySelector('.site-header .menu-toggle');
  if (menuToggle) menuToggle.parentNode.insertBefore(trigger('phone', false), menuToggle);
  const cvRow = document.querySelector('.cv-nav__row');
  if (cvRow) cvRow.insertBefore(trigger('cv', true), cvRow.querySelector('.cv-pdf'));

  const root = document.createElement('div');
  root.className = 'bgm';
  root.innerHTML =
    '<div class="bgm-panel" id="bgm-panel" role="dialog" aria-modal="false" aria-labelledby="bgm-panel-title" tabindex="-1">' +
      '<div class="bgm-panel__head"><p class="bgm-eyebrow" id="bgm-panel-title">Background music</p>' +
        `<button type="button" class="bgm-icon bgm-close" aria-label="Close the player">${ICON.close}</button></div>` +
      '<div class="bgm-switch" role="radiogroup" aria-label="Playlist">' +
        NAMES.map(n => `<button type="button" role="radio" class="bgm-switch__opt" data-list="${esc(n)}"><span>${esc(DATA.lists[n].label)}</span><small>${DATA.lists[n].tracks.length}</small></button>`).join('') +
      '</div>' +
      '<div class="bgm-now"><p class="bgm-now__title"></p><p class="bgm-now__credit"></p>' +
        '<input class="bgm-seek" type="range" min="0" max="1000" step="1" value="0" aria-label="Position in the piece">' +
        '<div class="bgm-times" aria-hidden="true"><span class="bgm-times__at">0:00</span><span class="bgm-times__dur">0:00</span></div>' +
        '<div class="bgm-controls">' +
          `<button type="button" class="bgm-icon bgm-prev" aria-label="Previous piece">${ICON.prev}</button>` +
          `<button type="button" class="bgm-play" aria-label="Play">${ICON.play}${ICON.pause}</button>` +
          `<button type="button" class="bgm-icon bgm-next" aria-label="Next piece">${ICON.next}</button>` +
          `<button type="button" class="bgm-icon bgm-loop" aria-pressed="false" aria-label="Repeat this piece" title="Repeat this piece">${ICON.loop}</button>` +
          (volumeWorks ? `<span class="bgm-vol"><button type="button" class="bgm-icon bgm-mute" aria-label="Mute">${ICON.vol}</button>` +
            '<input class="bgm-volume" type="range" min="0" max="100" step="1" aria-label="Volume"></span>' : '') +
        '</div></div>' +
      '<p class="bgm-eyebrow bgm-list__head"><span>Playing order</span><span>Shuffled for this visit</span></p>' +
      '<ol class="bgm-list"></ol>' +
    '</div>' +
    '<div class="bgm-peek" role="group" aria-label="Now playing">' +
      `<button type="button" class="bgm-peek__play" aria-label="Play">${ICON.play}${ICON.pause}</button>` +
      '<button type="button" class="bgm-peek__text" aria-haspopup="true"><b></b><small></small><span class="visually-hidden"> (show the playlist)</span></button>' +
      `<button type="button" class="bgm-peek__next" aria-label="Next piece">${ICON.next}</button>` +
    '</div>';
  // the floating button: in the back-to-top button's column, one step above it, shown when it shows (always, in its
  // place, on a page without one)
  const fab = trigger('fab', false);
  fab.classList.add('bgm-fab');
  // the record player from the owner's photograph (diagram_lab/tools/turntable_layers.py): the deck, cut out; the record,
  // of which only the label visibly turns (its vinyl is rebuilt as rings); the light on the vinyl, still, screened over it;
  // and the spindle and tonearm on top. The images and the record's place come from build_site.py (content/turntable.json)
  fab.innerHTML = '<span class="bgm-deck" aria-hidden="true"><span class="bgm-deck__rec"><span class="bgm-deck__disc"></span><span class="bgm-deck__sheen"></span></span><span class="bgm-deck__cap"></span></span>';
  root.appendChild(fab);
  if (!document.querySelector('.to-top')) root.classList.add('is-solo');
  document.body.appendChild(root);
  const $ = s => root.querySelector(s);
  const panel = $('.bgm-panel'), peekBox = $('.bgm-peek'), list = $('.bgm-list'), seek = $('.bgm-seek'), vol = $('.bgm-volume');
  const playButtons = [...root.querySelectorAll('.bgm-play, .bgm-peek__play')];
  const ours = el => root.contains(el) || triggers.some(b => b.contains(el)) || !!(el instanceof Element && el.closest('[data-bgm-switch]'));

  // ---- what is shown: playing, paused, or waiting for the visitor's first gesture
  let started = false;      // the music has played on this page
  let armed = false;        // waiting for a first gesture
  const setState = () => {
    const playing = !audio.paused && !audio.ended;
    const state = playing ? 'playing' : (armed && !st.paused ? 'waiting' : 'paused');
    root.dataset.state = state;
    document.documentElement.dataset.bgm = state;
    root.classList.toggle('is-buffering', playing && audio.readyState < 3);
    for (const b of playButtons) b.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    const t = track();
    const name = `Background music: ${t.title}${playing ? ', playing' : ''}. Open the playlist`;
    for (const b of triggers) { b.setAttribute('aria-label', name); b.title = 'Music: ' + t.title; }
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
  };

  const renderNow = () => {
    const t = track();
    $('.bgm-now__title').textContent = t.title;
    $('.bgm-now__credit').textContent = subline(t);
    $('.bgm-peek__text b').textContent = t.title;
    $('.bgm-peek__text small').textContent = subline(t);
    $('.bgm-times__dur').textContent = time(t.dur);
    root.dataset.list = st.list;
    document.documentElement.dataset.bgmList = st.list;
    for (const b of root.querySelectorAll('.bgm-switch__opt')) {
      const on = b.dataset.list === st.list;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    for (const li of list.children) {
      if (+li.dataset.pos === st.pos[st.list]) li.firstChild.setAttribute('aria-current', 'true');
      else li.firstChild.removeAttribute('aria-current');
    }
    if (isOpen()) reveal(false);
    if ('mediaSession' in navigator && 'MediaMetadata' in window) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: subline(t), album: 'Zian Zeng · background music' });
    }
    setState();
  };
  // keep the current piece in view in the list (centred when the panel opens; only if out of view as pieces change)
  function reveal(centre) {
    const li = list.children[st.pos[st.list]];
    if (!li) return;
    const top = li.offsetTop - list.offsetTop, h = li.offsetHeight, view = list.clientHeight;
    if (centre) list.scrollTop = top - (view - h) / 2;
    else if (top < list.scrollTop || top + h > list.scrollTop + view - 22) list.scrollTop = top - (view - h) / 2;
  }

  const renderList = () => {
    const ts = tracks();
    list.innerHTML = st.order[st.list].map((ti, p) => {
      const t = ts[ti];
      return `<li data-pos="${p}"><button type="button" class="bgm-row">` +
        `<span class="bgm-row__n" aria-hidden="true"><em>${String(p + 1).padStart(2, '0')}</em>${bars}</span>` +
        `<span class="bgm-row__t"><b>${esc(t.title)}</b>${t.credit ? `<small>${esc(t.credit)}</small>` : ''}</span>` +
        `<span class="bgm-row__d">${time(t.dur)}</span></button></li>`;
    }).join('');
    renderNow();
  };

  // ---- position (the bar's hairline under "Music" fills as the piece plays)
  let seeking = false, lastShown = -1, pendingSeek = 0;
  const duration = () => (isFinite(audio.duration) && audio.duration > 0 ? audio.duration : track().dur);
  const renderTime = () => {
    const at = audio.readyState >= 1 ? (audio.currentTime || 0) : (pendingSeek || 0);
    const p = clamp(at / duration(), 0, 1);
    for (const b of triggers) b.style.setProperty('--bgm-p', p.toFixed(4));
    if (!seeking) {
      seek.value = String(Math.round(p * 1000));
      seek.style.setProperty('--fill', (p * 100).toFixed(2) + '%');
      const whole = Math.floor(at);
      if (whole !== lastShown) { lastShown = whole; $('.bgm-times__at').textContent = time(at); }
    }
  };

  // ---- saving where we are (so the CV page continues the same piece)
  let lastSave = 0;
  const save = () => {
    if (audio.readyState >= 1) st.t = Math.round((audio.currentTime || 0) * 10) / 10;   // else keep a position not reached yet
    write(ss, S_KEY, st);
    lastSave = Date.now();
  };

  // ---- volume ramps for gentle starts and switches (skipped where the volume is fixed, or in a hidden tab)
  let ramp = 0;
  const rampTo = (target, ms, then) => {
    cancelAnimationFrame(ramp);
    if (!volumeWorks || ms <= 0 || document.hidden) { applyLevel(target); if (then) then(); return; }
    const from = gain ? gain.gain.value : audio.volume, t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / ms);
      applyLevel(clamp(from + (target - from) * k * k * (3 - 2 * k), 0, 1));
      if (k < 1) ramp = requestAnimationFrame(step); else if (then) then();
    };
    ramp = requestAnimationFrame(step);
  };

  // ---- loading and playing
  const load = (at = 0) => {
    pendingSeek = at > 1 ? at : 0;
    st.t = pendingSeek;
    audio.src = track().src;
    lastShown = -1;
    renderNow();
    renderTime();
  };
  audio.addEventListener('loadedmetadata', () => {
    if (pendingSeek) { try { audio.currentTime = Math.min(pendingSeek, audio.duration - 1); } catch (e) { /* not seekable yet */ } pendingSeek = 0; }
    renderTime();
  });

  const play = (fadeMs = 0) => {
    st.paused = false;
    cancelAnimationFrame(ramp);
    applyLevel(fadeMs ? 0 : playbackVolume());
    if (audio.preload === 'none') audio.preload = 'auto';
    const ready = gain && gain.context.state !== 'running' ? gain.context.resume() : undefined;
    const playing = audio.play();
    setState();
    return Promise.all([ready, playing]).then(() => {
      started = true;
      disarm();
      if (fadeMs) rampTo(playbackVolume(), fadeMs);
      save();
    }).catch(err => {
      applyLevel(playbackVolume());
      if (err && err.name === 'NotAllowedError') {
        if (gain && gain.context.state !== 'running') audio.pause();
        arm();
      }
      setState();
    });
  };
  const pause = () => { cancelAnimationFrame(ramp); applyLevel(playbackVolume()); audio.pause(); st.paused = true; disarm(); save(); setState(); };
  const toggle = () => (audio.paused ? play(started ? 250 : 900) : pause());

  // a new piece: the old one fades for a moment first (never on its own ending: the files fade themselves)
  const go = (name, pos, { fade = true } = {}) => {
    const swap = () => {
      const relist = name !== st.list;
      st.list = name; st.pos[name] = pos;
      if (relist) renderList();
      load(0);
      play(fade ? 350 : 0);
    };
    if (fade && !audio.paused) rampTo(0, 200, swap); else swap();
  };
  const next = (auto = false) => {
    const n = tracks().length;
    let p = st.pos[st.list] + 1;
    if (p >= n) { st.order[st.list] = shuffle(n, st.order[st.list][n - 1]); p = 0; renderList(); }
    go(st.list, p, { fade: !auto });
  };
  const prev = () => {
    if (audio.readyState >= 1 && audio.currentTime > 4) { audio.currentTime = 0; if (audio.paused) play(250); return; }
    const n = tracks().length;
    go(st.list, (st.pos[st.list] - 1 + n) % n);
  };
  const switchTo = name => { if (name !== st.list) go(name, st.pos[name]); else if (audio.paused) play(250); };

  audio.addEventListener('ended', () => next(true));
  audio.addEventListener('timeupdate', () => { renderTime(); if (Date.now() - lastSave > 4000) save(); });
  for (const e of ['play', 'playing', 'pause', 'waiting', 'canplay', 'stalled']) audio.addEventListener(e, setState);
  let errors = 0;
  audio.addEventListener('playing', () => { errors = 0; });
  audio.addEventListener('error', () => {
    if (!audio.getAttribute('src') || ++errors > tracks().length) return;   // every piece failed: stop trying
    setTimeout(() => next(true), 800);
  });
  addEventListener('pagehide', save);

  // ---- the first gesture anywhere starts the music when the browser refused to (a pause in this visit is kept)
  const GESTURES = ['pointerdown', 'pointerup', 'click', 'keydown', 'touchend'];
  const onGesture = e => {
    if (ours(e.target)) return;                                         // the player's own controls act for themselves
    if (st.paused || started || !audio.paused) { disarm(); return; }    // (play() unpauses at once when it is allowed)
    if (e.type === 'keydown' && e.key === 'Escape') return;            // not a gesture that lets a page make sound
    if (e.type === 'pointerdown' && e.pointerType !== 'mouse') return;  // a touch may become a scroll: wait for its end
    play(1400);
  };
  function arm() { if (armed || st.paused) return; armed = true; for (const t of GESTURES) addEventListener(t, onGesture, true); }
  function disarm() { if (!armed) return; armed = false; for (const t of GESTURES) removeEventListener(t, onGesture, true); }

  // ---- where the panel and the capsule hang: under the bar, centred on its trigger and inside the bar's width; or,
  // from the floating button, above it (the panel) and beside it (the capsule), on the side of the page
  const visible = b => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden';
  const barTrigger = () => triggers.find(b => b !== fab && visible(b)) || (visible(fab) ? fab : triggers[0]);
  let anchor = null;      // the trigger the panel or the capsule hangs from
  const place = (b = anchor || barTrigger()) => {
    anchor = b;
    const vw = document.documentElement.clientWidth, vh = innerHeight;
    const r = b.getBoundingClientRect();
    const narrow = vw < 600;
    const w = narrow ? vw - 20 : Math.min(372, vw - 24);
    const pw = peekBox.offsetWidth || 280;
    root.style.setProperty('--bgm-w', w + 'px');
    if (b === fab) {
      root.classList.add('is-up');
      root.style.setProperty('--bgm-x', clamp(r.right - w, 10, vw - 10 - w) + 'px');
      root.style.setProperty('--bgm-b', (vh - r.top + 12) + 'px');
      root.style.setProperty('--bgm-cx', (r.left + r.width / 2 - clamp(r.right - w, 10, vw - 10 - w)) + 'px');
      root.style.setProperty('--bgm-px', Math.max(10, r.left - 10 - pw) + 'px');
      root.style.setProperty('--bgm-py', (r.top + r.height / 2 - 25) + 'px');
      return;
    }
    root.classList.remove('is-up');
    const bar = b.closest('.nav-shell, .cv-nav__row');
    const br = bar ? bar.getBoundingClientRect() : { left: 12, right: vw - 12, bottom: r.bottom };
    const lo = narrow ? 10 : Math.max(12, br.left), hi = narrow ? vw - 10 : Math.min(vw - 12, br.right);
    const left = clamp(r.left + r.width / 2 - w / 2, lo, hi - w);
    root.style.setProperty('--bgm-x', left + 'px');
    root.style.setProperty('--bgm-cx', (r.left + r.width / 2 - left) + 'px');
    root.style.setProperty('--bgm-y', (Math.max(r.bottom, br.bottom) + (narrow ? 8 : 12)) + 'px');
    // the capsule: as wide as it needs, centred on the trigger where it fits
    root.style.setProperty('--bgm-px', clamp(r.left + r.width / 2 - pw / 2, lo, hi - pw) + 'px');
  };
  addEventListener('resize', () => { if (isOpen() || root.classList.contains('is-peek')) place(); });
  // the floating button hides with the back-to-top button (at the very top, at the foot): what hangs from it goes too
  const toTop = document.querySelector('.to-top');
  if (toTop) new MutationObserver(() => {
    if (!toTop.classList.contains('is-visible') && anchor === fab) { if (isOpen()) close(); root.classList.remove('is-peek'); }
  }).observe(toTop, { attributes: true, attributeFilter: ['class'] });

  // ---- the capsule names the piece for a few seconds when it begins (and while the trigger is hovered)
  let peekTimer = 0, hoverTimer = 0, overPeek = false;
  const hidePeek = () => { if (!overPeek) root.classList.remove('is-peek'); };
  function peek(ms = 5200, b = barTrigger()) {
    if (isOpen() || document.documentElement.classList.contains('overture')) return;
    place(b);
    root.classList.add('is-peek');
    clearTimeout(peekTimer);
    peekTimer = setTimeout(hidePeek, ms);
  }
  peekBox.addEventListener('pointerenter', () => { overPeek = true; clearTimeout(peekTimer); });
  peekBox.addEventListener('pointerleave', () => { overPeek = false; clearTimeout(peekTimer); peekTimer = setTimeout(hidePeek, 900); });
  peekBox.addEventListener('focusin', () => { overPeek = true; clearTimeout(peekTimer); });
  peekBox.addEventListener('focusout', e => { if (!peekBox.contains(e.relatedTarget)) { overPeek = false; peekTimer = setTimeout(hidePeek, 900); } });

  // ---- the panel
  const isOpen = () => root.classList.contains('is-open');
  const open = b => {
    place(b);
    root.classList.remove('is-peek');
    root.classList.add('is-open');
    for (const b of triggers) b.setAttribute('aria-expanded', 'true');
    reveal(true);
    panel.focus({ preventScroll: true });
    addEventListener('pointerdown', outside, true);
  };
  const close = (focusTrigger = false) => {
    root.classList.remove('is-open');
    for (const b of triggers) b.setAttribute('aria-expanded', 'false');
    removeEventListener('pointerdown', outside, true);
    if (focusTrigger) (anchor && visible(anchor) ? anchor : barTrigger()).focus({ preventScroll: true });
  };
  function outside(e) { if (!ours(e.target)) close(); }

  // each trigger: pointed at (with a mouse) it names the piece in the capsule; clicked, it opens the panel from itself
  function wire(b) {
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !isOpen()) { clearTimeout(hoverTimer); hoverTimer = setTimeout(() => peek(60000, b), 160); } });
    b.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { clearTimeout(hoverTimer); clearTimeout(peekTimer); peekTimer = setTimeout(hidePeek, 700); } });
    b.addEventListener('click', () => {
      clearTimeout(hoverTimer);
      if (isOpen() && anchor === b) { close(); return; }
      open(b);
      if (volumeWorks && !started && audio.paused && !st.paused) play(900);   // the visitor's first touch of the player: the music begins
    });
  }
  for (const b of triggers) wire(b);
  // the CV shown inside the home page (cvview.js) brings its own bar: the music joins it there, beside the PDF button, as
  // on the CV page itself; whatever hung from a trigger that has just been hidden is put away
  document.addEventListener('site:view', () => {
    if (isOpen()) close();
    clearTimeout(peekTimer); root.classList.remove('is-peek');
    const row = document.querySelector('.cv-view .cv-nav__row');
    if (row && !row.querySelector('.nav-music')) {
      const b = trigger('cv', true);
      row.insertBefore(b, row.querySelector('.cv-pdf'));
      wire(b);
      setState();
    }
  });
  $('.bgm-close').addEventListener('click', () => close(true));
  panel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(true); } });
  for (const b of playButtons) b.addEventListener('click', toggle);
  $('.bgm-next').addEventListener('click', () => next());
  // repeat one: the piece plays again from its start instead of giving way to the next (next and previous still move on)
  const loopButton = $('.bgm-loop');
  const showRepeat = () => { loopButton.setAttribute('aria-pressed', String(st.repeat)); root.classList.toggle('is-repeat', st.repeat); };
  loopButton.addEventListener('click', () => { st.repeat = !st.repeat; audio.loop = st.repeat; showRepeat(); save(); });
  showRepeat();
  // a cue elsewhere on the page (About: "Play the Modern list") switches the player to that list and plays it
  for (const cue of document.querySelectorAll('[data-bgm-switch]')) {
    if (!NAMES.includes(cue.dataset.bgmSwitch)) continue;
    cue.hidden = false;
    cue.addEventListener('click', () => {
      const name = cue.dataset.bgmSwitch;
      if (name !== st.list) go(name, st.pos[name]);
      else if (audio.paused) play(250);
    });
  }
  $('.bgm-peek__next').addEventListener('click', () => next());
  // the capsule's title opens the full panel too, where it hangs from (the owner: the small display that shows on
  // hover should open the menu as well, not only the player button)
  $('.bgm-peek__text').addEventListener('click', () => {
    clearTimeout(hoverTimer);
    open(anchor && visible(anchor) ? anchor : barTrigger());
    if (volumeWorks && !started && audio.paused && !st.paused) play(900);
  });
  $('.bgm-prev').addEventListener('click', prev);
  for (const b of root.querySelectorAll('.bgm-switch__opt')) b.addEventListener('click', () => switchTo(b.dataset.list));
  $('.bgm-switch').addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const name = NAMES[(NAMES.indexOf(st.list) + d + NAMES.length) % NAMES.length];
    switchTo(name);
    root.querySelector(`.bgm-switch__opt[data-list="${name}"]`).focus();
  });
  list.addEventListener('click', e => {
    const li = e.target.closest('li[data-pos]');
    if (!li) return;
    const p = +li.dataset.pos;
    if (p === st.pos[st.list]) { if (audio.paused) play(250); return; }
    go(st.list, p);
  });

  // seeking: the bar follows the pointer; the audio moves when it is let go
  seek.addEventListener('input', () => {
    seeking = true;
    seek.style.setProperty('--fill', (seek.value / 10) + '%');
    $('.bgm-times__at').textContent = time(seek.value / 1000 * duration());
  });
  seek.addEventListener('change', () => {
    const at = seek.value / 1000 * duration();
    seeking = false;
    if (audio.readyState >= 1) audio.currentTime = at;
    else { pendingSeek = Math.max(at, 1.01); st.t = pendingSeek; audio.preload = 'auto'; audio.load(); }
    save();
  });

  // volume
  const showVolume = () => {
    if (!vol) return;
    vol.value = String(Math.round(volume * 100));
    vol.style.setProperty('--fill', Math.round(volume * 100) + '%');
    root.dataset.volume = volume === 0 ? 'mute' : volume < 0.4 ? 'low' : 'high';
    $('.bgm-mute').setAttribute('aria-label', volume === 0 ? 'Unmute' : 'Mute');
  };
  const setVolume = v => {
    volume = clamp(v, 0, 1);
    if (volume > 0) lastLoud = volume;
    cancelAnimationFrame(ramp);
    applyLevel(playbackVolume());
    write(ls, L_KEY, { volume });
    showVolume();
  };
  if (vol) {
    vol.addEventListener('input', () => setVolume(vol.value / 100));
    $('.bgm-mute').addEventListener('click', () => setVolume(volume > 0 ? 0 : (lastLoud || QUIET)));
    showVolume();
  }

  // the system's media keys and lock screen
  if ('mediaSession' in navigator) {
    const on = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch (e) { /* unsupported action */ } };
    on('play', () => play(250));
    on('pause', pause);
    on('nexttrack', () => next());
    on('previoustrack', prev);
    on('seekto', d => { if (audio.readyState >= 1) audio.currentTime = d.seekTime; });
  }

  // ---- begin: this visit's list and piece; the music starts now if the browser allows, else at the first gesture
  renderList();
  load(st.t || 0);
  audio.addEventListener('playing', () => { const id = track().id; if (id !== root.dataset.shown) { root.dataset.shown = id; peek(); } });
  const thrifty = navigator.connection && navigator.connection.saveData;
  if (st.paused || thrifty || !volumeWorks) setState();
  else if (gain && gain.context.state !== 'running') { arm(); setState(); }
  else play(1400);
})();
