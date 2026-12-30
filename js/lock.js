'use strict';
/* The exam lock of a full length mock: full screen, no other window, no copying, no keyboard.
   A web page cannot stop somebody from opening another window. It can notice it, cover the paper, count it and end the exam.
   Lock.on({count, left}): count() = one more exit, returns how many there were; left(n) = called with that number.
   Lock.enter() must be called from a click. */
window.Lock = (() => {
  const LIMIT = 3, d = document, root = d.documentElement, full0 = !!root.requestFullscreen;
  let can = full0; /* false when the browser refuses full screen: then only tabs and windows are watched */
  let on = null, cover = null, busy = 0;
  const full = () => !can || !!d.fullscreenElement;
  async function enter() {
    busy = Date.now();
    try { if (can && !d.fullscreenElement) await root.requestFullscreen({navigationUI: 'hide'}); } catch (e) { can = false; }
    /* Chrome, Edge and Brave: Esc, Alt+Tab and similar keys then come to the page, where they are blocked */
    try { await navigator.keyboard?.lock?.(); } catch (e) {}
    busy = Date.now(); return full();
  }
  function release() { try { navigator.keyboard?.unlock?.(); } catch (e) {} if (d.fullscreenElement) d.exitFullscreen().catch(() => {}); }
  function show(n, why) {
    cover?.remove(); cover = d.createElement('dialog'); cover.className = 'ask lock'; cover.addEventListener('cancel', e => e.preventDefault());
    cover.innerHTML = `<h2>${n ? 'You left the exam' : 'The exam is running'}</h2><p>${why}</p>${n ? `<p class="res b">Warning ${n} of ${LIMIT}. ${n < LIMIT ? 'After ' + LIMIT + ' warnings the next exit submits your paper.' : 'The next exit submits your paper.'}</p>` : ''}<p>The clock keeps running.</p><div class="row"><button class="btn pri">Return to the exam</button></div>`;
    d.body.append(cover); cover.showModal();
    cover.querySelector('button').onclick = async () => { if (await enter()) { cover?.remove(); cover = null; } };
  }
  function exit(why) {
    if (!on || cover || Date.now() - busy < 900) return;
    const n = on.count(); if (n > LIMIT) { const f = on.left; off(); return f(n); }
    show(n, why);
  }
  const onFull = () => { if (!full()) exit('Full screen was closed.'); }, onHide = () => { if (d.hidden) exit('Another tab or window was opened.'); }, onBlur = () => setTimeout(() => { if (!d.hasFocus()) exit('Another window was in front of the exam.'); }, 150);
  const stop = e => e.preventDefault();
  /* only the keys that move between buttons work, as at the exam computer */
  const onKey = e => { if (!['Tab', 'Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Shift'].includes(e.key) || e.ctrlKey || e.altKey || e.metaKey) { e.preventDefault(); e.stopImmediatePropagation(); } };
  const onLeave = e => { e.preventDefault(); e.returnValue = ''; };
  const EV = [[d, 'fullscreenchange', onFull], [d, 'visibilitychange', onHide], [window, 'blur', onBlur], [window, 'keydown', onKey], [window, 'beforeunload', onLeave], ...['copy', 'cut', 'paste', 'contextmenu', 'dragstart', 'selectstart'].map(t => [d, t, stop])];
  function start(x) { if (on) { on = x; return; } on = x; EV.forEach(([t, k, f]) => t.addEventListener(k, f, true)); if (!full()) show(0, 'The mock works in full screen only.'); }
  function off() { if (!on) return; on = null; EV.forEach(([t, k, f]) => t.removeEventListener(k, f, true)); cover?.remove(); cover = null; release(); }
  return {LIMIT, on: start, off, enter, get active() { return !!on; }};
})();
