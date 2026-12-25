/* Small drawing kit for all interactive figures. Each figure is one call of fig(name, def):
   c    controls  {key:[label,min,max,step,start,unit]} or {key:[label,[options],start]}
   h    height, two: two panels (stacked on phones), anim: runs with time t (seconds)
   draw(g,p,t)  draws; may return a line of text shown below. drag(p,x,y,g,start) handles touch/mouse. */
'use strict';
const FIGS = {};
function fig(name, def) { FIGS[name] = def; }
const TAU = Math.PI * 2, PI = Math.PI, {sin, cos, tan, exp, sqrt, abs, min, max, atan2, log, pow, hypot, floor, round, sign} = Math;
const rad = d => d * PI / 180, clamp = (x, a, b) => max(a, min(b, x)), F = (x, d = 2) => (isFinite(x) ? x.toFixed(d).replace('-', '−') : '∞');
const sub = n => String(n).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[d]);

const segCache = new Map();
function segs(s) { s = String(s); let r = segCache.get(s); if (r) return r; r = []; let k = 0; for (const m of s.matchAll(/([_^])(\{[^}]*\}|\([^)]*\)|B(?=T)|[-−+]?[\p{L}\d]+)/gu)) { if (m.index > k) r.push([s.slice(k, m.index), 0]); r.push([m[2].replace(/^\{|\}$/g, ''), m[1] === '_' ? 1 : 2]); k = m.index + m[0].length; } if (k < s.length || !r.length) r.push([s.slice(k), 0]); if (segCache.size > 3000) segCache.clear(); segCache.set(s, r); return r; }
const esc0 = s => s.replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c]));
const rich = s => segs(s).map(([q, k]) => k ? `<su${k === 1 ? 'b' : 'p'}>${esc0(q)}</su${k === 1 ? 'b' : 'p'}>` : esc0(q)).join('');
const plain = s => segs(s).map(q => q[0]).join('');

class G {
  constructor(ctx) { this.x = ctx; }
  size(w, h, c, narrow) { this.w = w; this.h = h; this.c = c; this.narrow = narrow; }
  cols(gap = 26) {
    const {w, h} = this;
    return this.narrow ? [{x: 0, y: 0, w, h: (h - gap) / 2}, {x: 0, y: (h + gap) / 2, w, h: (h - gap) / 2}]
      : [{x: 0, y: 0, w: (w - gap) / 2, h}, {x: (w + gap) / 2, y: 0, w: (w - gap) / 2, h}];
  }
  _s(col, w, dash) { const x = this.x; x.strokeStyle = col || this.c.ink; x.lineWidth = w || 2; x.setLineDash(dash || []); x.lineCap = 'round'; x.lineJoin = 'round'; }
  line(a, b, c, d, col, w, dash) { this._s(col, w, dash); const x = this.x; x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); x.setLineDash([]); }
  arrow(a, b, c, d, col, w = 2.2, head = 9) {
    const L = hypot(c - a, d - b); if (L < 1.5) return; head = min(head, L * .6);
    const u = (c - a) / L, v = (d - b) / L, x = this.x; this.line(a, b, c - u * head * .7, d - v * head * .7, col, w);
    x.fillStyle = col || this.c.ink; x.beginPath(); x.moveTo(c, d); x.lineTo(c - u * head - v * head * .45, d - v * head + u * head * .45); x.lineTo(c - u * head + v * head * .45, d - v * head - u * head * .45); x.fill();
  }
  circ(a, b, r, fill, st, w = 2) { const x = this.x; x.beginPath(); x.arc(a, b, max(0, r), 0, TAU); if (fill) { x.fillStyle = fill; x.fill(); } if (st) { this._s(st, w); x.stroke(); } }
  arc(a, b, r, s, e, col, w = 1.6, fill) { /* angles anticlockwise from +x */ const x = this.x; x.beginPath(); x.arc(a, b, r, -s, -e, e > s); if (fill) { x.lineTo(a, b); x.fillStyle = fill; x.fill(); } if (col) { this._s(col, w); x.stroke(); } }
  rect(a, b, w, h, fill, st, r = 0, lw = 1.8) { const x = this.x; if (h < 0) { b += h; h = -h; } if (w < 0) { a += w; w = -w; } x.beginPath(); x.roundRect(a, b, w, h, min(r, w / 2, h / 2)); if (fill) { x.fillStyle = fill; x.fill(); } if (st) { this._s(st, lw); x.stroke(); } }
  path(p, col, w, dash, fill) { if (!p.length) return; const x = this.x; x.beginPath(); let up = true; for (const q of p) { if (!q || !isFinite(q[0]) || !isFinite(q[1])) { up = true; continue; } up ? x.moveTo(q[0], q[1]) : x.lineTo(q[0], q[1]); up = false; } if (fill) { x.fillStyle = fill; x.fill(); } if (col) { this._s(col, w, dash); x.stroke(); x.setLineDash([]); } }
  /* R_L and x^2 inside a label become real sub- and superscripts */
  tw(s, z, b) { let w = 0; for (const [q, k] of segs(s)) { this.x.font = `${b ? 650 : 450} ${k ? z * .74 : z}px Figtree, system-ui, sans-serif`; w += this.x.measureText(q).width; } return w; }
  text(s, a, b, o = {}) {
    const x = this.x, z = (o.s || 13) * (this.fs || 1), w = this.tw(s, z, o.b), l0 = o.a === 'left' ? a : o.a === 'right' ? a - w : a - w / 2, l = o.free ? l0 : max(2, min(l0, this.w - w - 2));
    if (o.bg) { x.fillStyle = this.c.surf; x.fillRect(l - 3, b - 9, w + 6, 18); }
    x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillStyle = o.c || this.c.ink2; let c = l;
    for (const [q, k] of segs(s)) { x.font = `${o.b ? 650 : 450} ${k ? z * .74 : z}px Figtree, system-ui, sans-serif`; x.fillText(q, c, b + (k === 1 ? z * .3 : k === 2 ? -z * .38 : 0)); c += x.measureText(q).width; }
  }
  spring(a, b, c, d, n = 10, r = 7, col) { const L = hypot(c - a, d - b), u = (c - a) / L, v = (d - b) / L, p = [[a, b]]; for (let i = 0; i <= n * 2; i++) { const s = 8 + (L - 16) * i / (n * 2), k = i === 0 || i === n * 2 ? 0 : (i % 2 ? r : -r); p.push([a + u * s - v * k, b + v * s + u * k]); } p.push([c, d]); this.path(p, col || this.c.ink2, 1.8); }
  hatch(a, b, w, h) { const x = this.x; x.save(); x.beginPath(); x.rect(a, b, w, h); x.clip(); for (let i = -h; i < w; i += 8) this.line(a + i, b + h, a + i + h, b, this.c.axis, 1); x.restore(); }
  a(col, o) { return `color-mix(in srgb, ${col} ${o * 100}%, transparent)`; }
  box(m = 0) { return {x: m, y: m, w: this.w - 2 * m, h: this.h - 2 * m}; }
  plot(b, x0, x1, y0, y1, xl = '', yl = '', o = {}) {
    const g = this, L = b.x + (o.l ?? 40), R = b.x + b.w - 12, T = b.y + (o.t ?? 24), B = b.y + b.h - (o.bot ?? 32);
    const X = v => L + (v - x0) / (x1 - x0) * (R - L), Y = v => B - (v - y0) / (y1 - y0) * (B - T);
    const nice = (a, z, n) => { const s = (z - a) / n, m = pow(10, floor(Math.log10(s))), k = [1, 2, 2.5, 5, 10].find(q => q * m >= s) * m, r = []; for (let v = Math.ceil(a / k - 1e-9) * k; v <= z + k * 1e-6; v += k) r.push(abs(v) < k * 1e-6 ? 0 : v); r.k = k; return r; };
    const lab = (v, k) => abs(v) >= 1e4 || (v && abs(v) < 1e-3) ? v.toExponential(0) : F(v, max(0, -floor(Math.log10(k) + 1e-9) + (k / pow(10, floor(Math.log10(k))) === 2.5 ? 1 : 0)));
    const tx = o.tx || (o.nox ? [] : (n => n.map(v => [v, lab(v, n.k)]))(nice(x0, x1, max(3, floor((R - L) / 70))))), ty = o.ty || (o.noy ? [] : (n => n.map(v => [v, lab(v, n.k)]))(nice(y0, y1, max(2, floor((B - T) / 45)))));
    for (const [v, s] of ty) { g.line(L, Y(v), R, Y(v), g.c.grid, 1); g.text(s, L - 6, Y(v), {a: 'right', s: 11}); }
    for (const [v, s] of tx) g.text(s, X(v), B + 12, {s: 11});
    g.line(L, B, R, B, g.c.axis, 1); g.line(L, T, L, B, g.c.axis, 1); if (y0 < 0 && y1 > 0) g.line(L, Y(0), R, Y(0), g.c.axis, 1.4);
    if (xl) g.text(xl, R, B + (o.nox ? 12 : 25), {a: 'right', s: 12}); if (yl) g.text(yl, L - 4, T - 13, {a: 'left', s: 12});
    const P = {X, Y, L, R, T, B, x0, x1, y0, y1,
      ix: px => x0 + (px - L) / (R - L) * (x1 - x0), iy: py => y0 + (B - py) / (B - T) * (y1 - y0),
      clip(f) { g.x.save(); g.x.beginPath(); g.x.rect(L, T - 2, R - L, B - T + 4); g.x.clip(); f(); g.x.restore(); },
      curve(f, a, z, n = 240) { const p = []; for (let i = 0; i <= n; i++) { const x = a + (z - a) * i / n, y = f(x); p.push(isFinite(y) ? [X(x), clamp(Y(y), T - 2000, B + 2000)] : null); } return p; },
      fn(f, col, w = 2, dash, a = x0, z = x1, n) { P.clip(() => g.path(P.curve(f, a, z, n), col, w, dash)); },
      area(f, col, a = x0, z = x1, base = 0, op = .14) { P.clip(() => g.path([[X(a), Y(base)], ...P.curve(f, a, z), [X(z), Y(base)]], null, 0, null, g.a(col, op))); },
      pts(p, col, w = 2, dash) { P.clip(() => g.path(p.map(q => q && [X(q[0]), Y(q[1])]), col, w, dash)); },
      dot(x, y, col, r = 5) { g.circ(X(x), Y(y), r + 2, g.c.surf); g.circ(X(x), Y(y), r, col); },
      v(x, s, col, y = T + 8) { g.line(X(x), T, X(x), B, col || g.c.ink2, 1.4, [6, 4]); if (s) g.text(s, X(x) + 5, y, {a: 'left', s: 12, bg: 1}); },
      hl(y, s, col) { g.line(L, Y(y), R, Y(y), col || g.c.ink2, 1.4, [6, 4]); if (s) g.text(s, R - 4, Y(y) - 10, {a: 'right', s: 12, bg: 1}); }};
    return P;
  }
  key(items, x, y, o = {}) { /* legend: [[name,color,dash]] */ let a = x; if (o.r) x = o.r - items.reduce((q, i) => q + this.tw(i[0], 12) + 36, -12), a = x; for (const [s, col, dash] of items) { const w = this.tw(s, 12); if (a > x && a + w + 24 > this.w) { a = x; y += 17; } this.line(a, y, a + 14, y, col, 3, dash); this.text(s, a + 19, y, {a: 'left', s: 12}); a += w + 36; } }
}

const figSeen = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(es => es.forEach(e => { const m = e.target._fig; if (m) { m.on = e.isIntersecting; if (m.on) m.kick(); } }), {rootMargin: '80px'});
function mountFigure(host, name) {
  const d = FIGS[name]; if (!d) { host.remove(); return; }
  const cv = document.createElement('canvas'), out = document.createElement('div'), ctl = document.createElement('div');
  cv.setAttribute('role', 'img'); out.className = 'fig-out'; ctl.className = 'fig-ctl'; out.setAttribute('aria-live', 'off');
  host.append(cv, out, ctl);
  const p = {}, still = matchMedia('(prefers-reduced-motion: reduce)').matches, m = {on: false, play: !!d.anim && !still, t: d.t0 || 0, last: 0, req: 0};
  const g = new G(cv.getContext('2d')); host._fig = m; m.p = p;
  for (const [k, v] of Object.entries(d.c || {})) {
    if (Array.isArray(v[1])) {
      p[k] = v[2] || 0; const w = document.createElement('div'); w.className = 'fig-seg'; w.setAttribute('role', 'group'); w.setAttribute('aria-label', plain(v[0])); w.innerHTML = `<span class="seg-l">${rich(v[0])}</span>`;
      v[1].forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = rich(s); b.setAttribute('aria-pressed', i === p[k]); b.onclick = () => { p[k] = i; [...w.querySelectorAll('button')].forEach((x, j) => x.setAttribute('aria-pressed', j === i)); if (d.reset) m.t = 0; m.kick(); }; w.append(b); }); ctl.append(w);
    } else {
      p[k] = v[4]; const l = document.createElement('label'); l.className = 'fig-sl'; const dec = (String(v[3]).split('.')[1] || '').length;
      l.innerHTML = `<span>${rich(v[0])}</span><output></output><input type="range" min="${v[1]}" max="${v[2]}" step="${v[3]}" value="${v[4]}">`;
      const o = l.children[1], i = l.children[2], show = () => o.textContent = F(p[k], dec) + (v[5] ? ' ' + v[5] : ''); show(); i.setAttribute('aria-label', plain(v[0]));
      i.oninput = () => { p[k] = +i.value; show(); if (d.reset) m.t = 0; m.kick(); }; l.set = x => { p[k] = x; i.value = x; show(); }; ctl.append(l); (m.set ||= {})[k] = l.set;
    }
  }
  if (d.anim) { const b = document.createElement('button'); b.type = 'button'; b.className = 'fig-play'; const s = () => b.textContent = m.play ? 'Pause' : 'Play'; s(); b.onclick = () => { m.play = !m.play; m.last = 0; s(); m.kick(); }; ctl.append(b); }
  if (d.redo) { const b = document.createElement('button'); b.type = 'button'; b.className = 'fig-play'; b.textContent = d.redo; b.onclick = () => { m.t = 0; m.last = 0; p.seed = (p.seed || 0) + 1; if (d.onredo) d.onredo(p); m.kick(); }; ctl.append(b); }
  if (!ctl.children.length) ctl.remove();
  function frame(now) {
    m.req = 0; if (!host.isConnected) { figSeen && figSeen.unobserve(host); return; }
    const W = cv.clientWidth; if (!W) return; const narrow = W < 560, h = (typeof d.h === 'function' ? d.h(W) : d.h || 280) * (narrow && d.two ? 1.75 : 1) , r = min(3, devicePixelRatio || 1);
    if (cv.width !== round(W * r) || cv.height !== round(h * r)) { cv.width = round(W * r); cv.height = round(h * r); cv.style.height = h + 'px'; }
    if (m.play && m.last) m.t += min(.05, (now - m.last) / 1000); m.last = m.play ? now : 0;
    const st = getComputedStyle(host), v = s => st.getPropertyValue(s).trim(), c = {ink: v('--ink'), ink2: v('--ink2'), grid: v('--grid'), axis: v('--axis'), surf: v('--fig'), unit: v('--u')};
    for (let i = 1; i <= 8; i++) c['s' + i] = v('--s' + i);
    g.size(W, h, c, narrow); g.x.setTransform(r, 0, 0, r, 0, 0); g.x.clearRect(0, 0, W, h);
    const txt = d.draw(g, p, m.t); if (typeof txt === 'string') { if (m.txt !== txt) { m.txt = txt; out.innerHTML = rich(txt); } } out.hidden = !out.textContent;
    if (m.play && m.on) m.kick();
  }
  m.kick = () => { if (!m.req) m.req = requestAnimationFrame(frame); };
  if (d.drag) {
    cv.style.touchAction = 'none'; cv.style.cursor = 'grab'; let down = false;
    const ev = (e, s) => { const b = cv.getBoundingClientRect(); d.drag(p, e.clientX - b.left, e.clientY - b.top, g, s, m); m.kick(); };
    cv.onpointerdown = e => { down = true; cv.setPointerCapture(e.pointerId); ev(e, true); }; cv.onpointermove = e => down && ev(e, false); cv.onpointerup = cv.onpointercancel = () => down = false;
  }
  if (figSeen) figSeen.observe(host); m.on = true; m.kick();
  new ResizeObserver(() => m.kick()).observe(host);
}
/* nearest draggable point helper: pts = [[x,y],…] in pixels */
function grab(p, x, y, start, pts) { if (start) { let b = 0, bd = 1e9; pts.forEach((q, i) => { const d = hypot(q[0] - x, q[1] - y); if (d < bd) { bd = d; b = i; } }); p._g = b; } return p._g || 0; }
