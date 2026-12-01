// The CV inside the home page. Opening resume.html used to load a new page, so the background music stopped and began
// again there (the owner: "when go to the CV page the music will stop then resume"). A link to the CV now shows it in
// this same document, and the music plays on without a break; the address bar, the title, Back and Forward follow as
// if it were a page of its own. resume.html stays a whole page for a reload, a shared link, a search engine or a
// printer, and a link opened in a new tab, downloaded, or clicked with a modifier key does what it always did.
// The CV is fetched once (when a CV link is pointed at, or clicked) and kept; its header, document and footer are shown
// in place of the home page's (html.cv-mode, daylight.css), and the home page is left exactly where the visitor was.
(() => {
  'use strict';
  if (!window.fetch || !window.DOMParser || !history.pushState || !document.querySelector('.site-header')) return;
  const doc = document.documentElement, body = document.body;
  const here = new URL(location.href);
  const base = here.pathname.replace(/[^/]*$/, '');                   // the folder the site lives in
  const CV = base + 'resume.html';
  const isCV = (u) => u.origin === here.origin && u.pathname === CV;
  const isHome = (u) => u.origin === here.origin && (u.pathname === base || u.pathname === base + 'index.html');
  const homeAddress = here.pathname + here.search;
  const homeTitle = document.title;
  let view = null, loading = null, open = false, opener = null, homeY = 0;

  // a jump, never the page's smooth scrolling: the new view simply appears where it should
  const jump = (to) => {
    const was = doc.style.scrollBehavior;
    doc.style.scrollBehavior = 'auto';
    if (typeof to === 'number') scrollTo(0, to); else to.scrollIntoView({ block: 'start' });
    doc.style.scrollBehavior = was;
  };

  const load = () => loading || (loading = fetch(CV, { credentials: 'same-origin' })
    .then((r) => { if (!r.ok) throw new Error('CV ' + r.status); return r.text(); })
    .then((text) => {
      const cv = new DOMParser().parseFromString(text, 'text/html');
      const parts = ['header.cv-nav', 'main.cv-document', 'footer.site-footer'].map((s) => cv.querySelector(s));
      if (parts.some((p) => !p)) throw new Error('the CV page has another shape');
      view = document.createElement('div');
      view.className = 'cv-view';
      view.dataset.title = cv.title || 'Curriculum Vitae';
      for (const p of parts) view.appendChild(document.importNode(p, true));
      body.insertBefore(view, document.querySelector('body > .to-top'));
      return view;
    })
    .catch((err) => { loading = null; throw err; }));

  const enter = (u, push) => {
    if (push) {
      history.replaceState(Object.assign({}, history.state, { cvHomeY: scrollY }), '');   // where home was left
      history.pushState({ cv: true }, '', u.pathname + u.search + u.hash);
    }
    if (!open) {
      homeY = scrollY;
      open = true;
      doc.classList.add('cv-mode');
      body.classList.add('cv-page');
      document.title = view.dataset.title;
      document.dispatchEvent(new CustomEvent('site:view', { detail: { view: 'cv' } }));
      const h1 = view.querySelector('h1');
      if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
    }
    const id = u.hash ? decodeURIComponent(u.hash.slice(1)) : '';
    const target = id && view.querySelector('#' + CSS.escape(id));
    jump(target || 0);
  };

  const leave = (u, push) => {
    if (!open) return;
    if (push) history.pushState({}, '', u ? u.pathname + u.search + u.hash : homeAddress);
    open = false;
    doc.classList.remove('cv-mode');
    body.classList.remove('cv-page');
    document.title = homeTitle;
    dispatchEvent(new Event('resize'));          // what the home page measured while it was hidden is measured again
    document.dispatchEvent(new CustomEvent('site:view', { detail: { view: 'home' } }));
    const st = history.state || {};
    const target = push && u && u.hash ? document.getElementById(decodeURIComponent(u.hash.slice(1))) : null;
    jump(target || (typeof st.cvHomeY === 'number' ? st.cvHomeY : homeY));
    if (opener && opener.isConnected && opener.getClientRects().length) opener.focus({ preventScroll: true });
  };

  // the CV is fetched as soon as a link to it is pointed at, so a click finds it ready
  const warm = (e) => {
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (a && !open && isCV(new URL(a.href, location.href))) load().catch(() => {});
  };
  document.addEventListener('pointerover', warm, { passive: true });
  document.addEventListener('focusin', warm);
  document.addEventListener('touchstart', warm, { passive: true });

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || a.hasAttribute('download') || (a.target && a.target !== '_self')) return;
    const u = new URL(a.href, location.href);
    if (isCV(u) && !open) {
      e.preventDefault();
      opener = a;
      load().then(() => enter(u, true), () => { location.href = a.href; });
    } else if (isCV(u) && open && !u.hash) {
      e.preventDefault();
      jump(0);
    } else if (isHome(u) && open) {
      e.preventDefault();
      // back to the home page the visitor came from: Back itself, so the history stays as they made it
      if (history.state && history.state.cv && !u.hash) history.back(); else leave(u, true);
    }
  });

  addEventListener('popstate', () => {
    const u = new URL(location.href);
    if (isCV(u)) { if (!open) load().then(() => enter(u, false), () => location.reload()); }
    else if (isHome(u) && open) leave(null, false);
  });
})();
