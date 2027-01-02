'use strict';
(() => {
/* "?v=..." of this build: the lessons are loaded with it too, so that they always fit to the program */
const VER = document.currentScript ? new URL(document.currentScript.src).search : '';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], main = $('#main');
const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
/* ---------- maths ---------- */
const cache = new Map();
function K(s, d) { const k = (d ? 'D' : 'I') + s; let v = cache.get(k); if (!v) { try { v = katex.renderToString(s, {displayMode: d, throwOnError: false, strict: 'ignore'}); } catch (e) { v = esc(s); } cache.set(k, v); } return v; }
const T = s => s.split(/(\$[^$]*\$)/).map((p, i) => i % 2 ? K(p.slice(1, -1), false) : p).join('');
const D = s => s ? `<div class="dm">${K(s, true)}</div>` : '';
const steps = a => `<ol>${a.map(([t, d]) => `<li>${t ? T(t) : ''}${D(d)}</li>`).join('')}</ol>`;
/* The same file runs two websites. The one with js/plan.js also has a plan; data-site in index.html keeps their storage apart. */
const SITE = document.documentElement.dataset.site || 'study', PF = 'jam-' + SITE + '-', BRAND = window.makePlan ? 'JAM Plan' : 'JAM Physics';
/* ---------- storage ---------- */
/* Every answer is kept for good, in two places: localStorage and a second copy in IndexedDB. If one is lost, the other one brings it back. */
let db = null; const inDb = new Set(), aKey = a => a[0] + '@' + a[1];
const openDb = () => new Promise(ok => { const t = setTimeout(ok, 1500); try { const r = indexedDB.open('jam-' + SITE, 1); r.onupgradeneeded = () => { r.result.createObjectStore('answers'); r.result.createObjectStore('rest'); }; r.onsuccess = () => { db = r.result; db.onversionchange = () => db.close(); clearTimeout(t); ok(); }; r.onerror = () => { clearTimeout(t); ok(); }; } catch (e) { clearTimeout(t); ok(); } });
const allOf = s => new Promise(ok => { try { const o = db.transaction(s).objectStore(s), k = o.getAllKeys(), v = o.getAll(); v.onsuccess = () => ok(k.result.map((x, i) => [x, v.result[i]])); v.onerror = () => ok([]); } catch (e) { ok([]); } });
function keepCopy(k, v) { if (!db || k === PF + 'x') return; try { if (k === PF + 'log') { const n = v.filter(a => !inDb.has(aKey(a))); if (!n.length) return; const o = db.transaction('answers', 'readwrite').objectStore('answers'); n.forEach(a => { o.put(a, aKey(a)); inDb.add(aKey(a)); }); } else db.transaction('rest', 'readwrite').objectStore('rest').put(v, k); } catch (e) {} }
const union = (a, b) => { const k = new Set(a.map(aKey)), n = b.filter(x => !k.has(aKey(x))); return n.length ? [...a, ...n].sort((x, y) => x[1] - y[1]) : a; };
async function restore() {
  await openDb(); if (!db) return; const A = await allOf('answers'), rest = Object.fromEntries(await allOf('rest')); A.forEach(x => inDb.add(x[0]));
  const n = log.length, bare = localStorage.getItem(PF + 'log') === null; log = union(log, A.map(x => x[1])); if (bare) { done = {...rest[PF + 'done'], ...done}; tests = tests.length ? tests : rest[PF + 'tests'] || []; rv = {...rest[PF + 'rv'], ...rv}; ticks = {...rest[PF + 'ticks'], ...ticks};  off = {...rest[PF + 'off'], ...off}; if (rest[PF + 'set']) { set = {...set, ...rest[PF + 'set']}; noted(); } if (log.length || Object.keys(done).length) { save(PF + 'done', done); save(PF + 'tests', tests); save(PF + 'set', set); save(PF + 'rv', rv); save(PF + 'ticks', ticks); theme(); } }
  if (log.length > n) save(PF + 'log', log); else keepCopy(PF + 'log', log); keepCopy(PF + 'done', done); keepCopy(PF + 'tests', tests); keepCopy(PF + 'set', set);
}
/* Put data from a backup file or from another device into this one. Nothing gets lost: answers and tests are added; for a lesson or a setting the latest change counts. */
const SK = ['exam', 'nat', 'at', 'h0', 'hpd', 'brk', 'goal', 'free', 'hday'], was = {}, noted = () => SK.forEach(k => { was[k] = set[k]; }), obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
function mergeIn(j) {
  const look = () => JSON.stringify([log.length, Object.entries(done).sort(), Object.entries(off).sort(), tests.length, Object.entries(rv).map(x => x[0] + x[1].length).sort(), Object.entries(ticks).sort(), SK.map(k => set[k])]), before = look();
  log = union(log, (Array.isArray(j.log) ? j.log : []).filter(a => Array.isArray(a) && a.length === 6 && typeof a[0] === 'string' && Number.isFinite(a[1])));
  for (const [t, v] of Object.entries(obj(j.off))) if (+v > (off[t] || 0)) off[t] = +v;
  for (const [t, v] of Object.entries(obj(j.done))) if (+v > (done[t] || 0)) done[t] = +v;
  for (const t in done) if ((off[t] || 0) > done[t]) delete done[t];
  const td = new Set(tests.map(t => t.d)), nt = (Array.isArray(j.tests) ? j.tests : []).filter(t => t && t.d && !td.has(t.d)); if (nt.length) tests = [...tests, ...nt].sort((a, b) => a.d - b.d);
  for (const [t, l] of Object.entries(obj(j.rv))) if (Array.isArray(l)) { const h = new Set((rv[t] || []).map(x => x[0])), n = l.filter(x => Array.isArray(x) && Number.isFinite(x[0]) && !h.has(x[0])); if (n.length) rv[t] = [...(rv[t] || []), ...n].sort((a, b) => a[0] - b[0]); }
  for (const [t, v] of Object.entries(obj(j.ticks))) if (Array.isArray(v) && +v[1] > (ticks[t] ? ticks[t][1] : 0)) ticks[t] = v;
  const js = obj(j.set), jt = obj(js.t); SK.forEach(k => { const a = jt[k] || 0, b = obj(set.t)[k] || 0; if (js[k] !== undefined && (set[k] === undefined || a > b || a === b && String(js[k]) > String(set[k]))) { set[k] = js[k]; set.t = {...set.t, [k]: a}; } }); noted();
  if (look() === before) return false;
  save(PF + 'log', log); save(PF + 'done', done); save(PF + 'off', off); save(PF + 'tests', tests); save(PF + 'set', set); save(PF + 'rv', rv); save(PF + 'ticks', ticks); relast(); return true;
}
async function clearAll() {
  if (db) await new Promise(ok => { try { const t = db.transaction(['answers', 'rest'], 'readwrite'); t.objectStore('answers').clear(); t.objectStore('rest').clear(); t.oncomplete = t.onerror = t.onabort = ok; } catch (e) { ok(); } }); inDb.clear();
  log = []; done = {}; off = {}; tests = []; rv = {}; ticks = {}; X = null; S = null; prefs = {...PREFS}; set = {theme: set.theme, nat: set.nat}; noted(); orders = {}; for (const k of ['x', 'recent', 'hours', 'setup', 'ord']) localStorage.removeItem(PF + k); try { sessionStorage.removeItem(PF + 's'); } catch (e) {}
  save(PF + 'log', log); save(PF + 'done', done); save(PF + 'off', off); save(PF + 'tests', tests); save(PF + 'rv', rv); save(PF + 'ticks', ticks); save(PF + 'set', set);
}
/* a second tab may add answers at the same time */
addEventListener('storage', e => { if (e.key === PF + 'log') { log = union(log, load(PF + 'log', [])); relast(); } else if (e.key === PF + 'done') done = load(PF + 'done', {}); else if (e.key === PF + 'off') off = load(PF + 'off', {}); else if (e.key === PF + 'tests') tests = load(PF + 'tests', []); else if (e.key === PF + 'rv') rv = load(PF + 'rv', {}); else if (e.key === PF + 'ticks') ticks = load(PF + 'ticks', {}); else if (e.key === PF + 'set') { set = {...set, ...load(PF + 'set', {})}; noted(); theme(); } });
for (const k of ['log', 'done', 'tests', 'set']) try { const o = 'jam' + '-' + k, w = PF + k; if (localStorage.getItem(w) === null && localStorage.getItem(o) !== null) localStorage.setItem(w, localStorage.getItem(o)); } catch (e) {}
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, save = (k, v) => { if (k === PF + 'set') SK.forEach(x => { if (v[x] !== was[x]) { v.t = {...v.t, [x]: Date.now()}; was[x] = v[x]; } }); try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { alert('The browser storage is full or blocked. Your progress could not be saved.'); } keepCopy(k, v); if (['log', 'done', 'off', 'tests', 'rv', 'ticks', 'set'].includes(k.slice(PF.length))) sync.touch(); };
/* log: every answer ever given, see js/attempts.js */
let log = load(PF + 'log', []), done = load(PF + 'done', {}), off = load(PF + 'off', {}), tests = load(PF + 'tests', []), rv = load(PF + 'rv', {}), ticks = load(PF + 'ticks', {}), set = Object.assign({theme: 'auto', nat: 'options',}, load(PF + 'set', {})); noted();
const sync = makeSync({prefix: PF, snapshot: () => JSON.parse(JSON.stringify({v: 1, log, done, off, tests, rv, ticks, set: {...Object.fromEntries(SK.map(k => [k, set[k]])), t: set.t}})), merge: mergeIn, clear: clearAll, changed: async fresh => { syncBox(); if (!fresh) return; frame(); const h = (location.hash || '#/').slice(2).split('/')[0]; if (['', 'learn', 'u', 'stats', 'mistakes', 'history', 'plan', 'day'].includes(h) && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) { const y = scrollY; await route(); scrollTo(0, y); } }});
const key = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, today = () => key(Date.now()), dayNo = k => { const [y, m, d] = k.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };

/* ---------- data ---------- */
let IX = [], QI = {}, TP = {}; const units = {};
const col = i => `var(--s${i + 1})`, uv = i => `--u:${col(i)};--f:var(--f${i + 1});--h:var(--h${i + 1});--on:var(--on${i + 1},#fff)`;
/* The data files are scripts, not JSON: scripts also load when index.html is opened with a double click. */
let PAPERS = null; /* past papers: [[year, [ids in the order of the paper]], ...] */
window.JAM = {index: x => { IX = x; }, unit: (i, x) => { units[i] = x; }, papers: x => { PAPERS = x; }};
const wait = {}, script = src => wait[src] ||= new Promise((ok, no) => { const e = document.createElement('script'); e.src = src + VER; e.onload = ok; e.onerror = () => { delete wait[src]; e.remove(); no(new Error('Could not load ' + src)); }; document.head.append(e); });
const unit = async i => { if (!units[i]) await script(`data/${i + 1}.js`); return units[i]; };
const getQ = async id => { const m = QI[id]; if (!m) return null; const u = await unit(m.u); return u.topics[m.t].questions.find(q => q.id === id); };
let last = {}; const relast = () => { last = {}; for (const a of log) last[a[0]] = a; };
/* ---------- statistics ---------- */
function stat(ids, L = log) { const S = ids && new Set(ids), r = {n: 0, ok: 0, got: 0, max: 0, sec: 0, tar: 0, seen: new Set()}; for (const a of L) { if (S && !S.has(a[0])) continue; const m = QI[a[0]]; if (!m) continue; r.n++; r.ok += a[5]; r.got += a[2]; r.max += m.m; r.sec += Math.min(a[3], 1200); r.tar += m.m * 108; r.seen.add(a[0]); } r.pc = r.max ? Math.max(0, 100 * r.got / r.max) : 0; r.acc = r.n ? 100 * r.ok / r.n : 0; return r; }
function days(ids) { const S = ids && new Set(ids), m = {}; for (const a of log) { if (S && !S.has(a[0]) || !QI[a[0]]) continue; const k = key(a[1]), d = m[k] ||= {k, got: 0, max: 0, n: 0, ok: 0}; d.got += a[2]; d.max += QI[a[0]].m; d.n++; d.ok += a[5]; } return Object.values(m).sort((a, b) => a.k < b.k ? -1 : 1); }
function streak() { const s = new Set(log.map(a => key(a[1]))); let n = 0, t = Date.now(); if (!s.has(key(t))) t -= 864e5; while (s.has(key(t))) { n++; t -= 864e5; } return n; }
const verdictOf = s => s.n < 3 ? ['', 'not enough yet'] : s.pc < 45 ? ['w', '▼ weak'] : s.pc >= 70 ? ['s', '▲ strong'] : ['', '● middle'];
const mmss = s => { s = Math.round(s); return s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, f1 = x => (Math.round(x * 10) / 10).toString().replace('-', '−');
/* wrong ones come back after 1, 3, 7 and 16 days until solved */
function due() { const h = {}; for (const a of log) (h[a[0]] ||= []).push(a); const r = [], now = dayNo(today()); for (const id in h) { if (!QI[id]) continue; const l = h[id]; if (!l.some(a => !a[5])) continue; let k = 0; for (let i = l.length - 1; i >= 0 && l[i][5]; i--) k++; if (k >= 4) continue; if (now - dayNo(key(l[l.length - 1][1])) >= [1, 3, 7, 16][k]) r.push(id); } return r; }
const wrong = () => Object.values(last).filter(a => !a[5] && QI[a[0]]).map(a => a[0]);


/* ---------- frame ---------- */
const ICON = {find: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 5 5"/>', bad: '<circle cx="12" cy="12" r="8.500"/><path d="M9 9l6 6M15 9l-6 6"/>', hist: '<path d="M4 12a8 8 0 1 0 2.500-5.800L4 8.500M4 4v4.500h4.500M12 8v4.500l3 2"/>', today: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>', learn: '<path d="M4 5c3-1.5 6-1 8 1 2-2 5-2.500 8-1v14c-3-1.500-6-1-8 1-2-2-5-2.500-8-1zM12 6v14"/>', practice: '<path d="M4 20l1-4L16 5l3 3L8 19zM13 8l3 3"/>', stats: '<path d="M4 20V10M10 20V4M16 20v-8M21 20H3"/>', more: '<path d="M4 7h16M4 12h16M4 17h16"/>', mock: '<path d="M6 3h9l4 4v14H6zM9 9h4M9 13h7M9 17h7"/>', form: '<path d="M18 5H7l6 7-6 7h11"/>', set: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'};
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`, NAV = [['#/', 'today', 'Home'], ['#/learn', 'learn', 'Lessons'], ['#/practice', 'practice', 'Practice / Quiz'], ['#/mock', 'mock', 'Full length mock'], ['#/stats', 'stats', 'My progress'], ['#/mistakes', 'bad', 'My mistakes'], ['#/history', 'hist', 'History'], ['#/formulas', 'form', 'Formula sheet'], ['#/settings', 'set', 'Settings and backup']];
const wide = matchMedia('(min-width:961px)');
function frame() {
  const h = location.hash || '#/', here = h.split('/'), course = 'ut'.includes(here[1] || '-') && here[2];
  const cur = x => (x === '#/' ? h === '#/' : (here[1] === 'day' ? 'plan' : here[1]) === x.split('/')[1] || (x === '#/learn' && course)) ? ' aria-current="page"' : '';
  const side = $('#side'), open = $$('#side details').map(d => d.open && !course), same = side.dataset.u === here[2], top = side.scrollTop; side.dataset.u = here[2] || '';
  side.innerHTML = NAV.map(([a, i, n]) => `<a class="nav" href="${a}"${cur(a)}>${ic(i)}${n}</a>`).join('') + `<h2>Course</h2>` + IX.map((u, i) => `<details style="--u:${col(i)}" ${open[i] || here[2] === u.id ? 'open' : ''}><summary><i class="dot"></i><span>${u.title}</span><small>${topicDone(u)}/${u.topics.length}</small></summary><ul><li><a href="#/u/${u.id}"${here[1] === 'u' && here[2] === u.id ? ' aria-current="page"' : ''}>Unit overview</a></li>${u.topics.map(t => `<li><a href="#/t/${u.id}/${t.id}"${here[3] === t.id ? ' aria-current="page"' : ''}><span>${t.title}</span>${done[t.id] ? '<span class="tick" aria-label="learnt">✓</span>' : ''}</a></li>`).join('')}</ul></details>`).join('');
  side.scrollTop = top; const at = $('#side li [aria-current]'); if (at && course) { const a = at.getBoundingClientRect(), b = side.getBoundingClientRect(); if (!same || a.top < b.top || a.bottom > b.bottom) side.scrollTop += a.top - b.top - 180; }
  $('#nav').innerHTML = (plan ? ['plan', 'learn', 'practice', 'mock', 'formulas', 'stats'] : ['learn', 'practice', 'mock', 'formulas', 'stats']).map(x => NAV.find(n => n[0] === '#/' + x)).map(([a, , n]) => `<a href="${a}"${cur(a)}>${n}</a>`).join('');
  $('#tabs').innerHTML = [NAV[0], ...(plan ? [['#/plan', 'plan', 'Plan']] : []), ['#/learn', 'learn', 'Lessons'], ['#/practice', 'practice', 'Practice'], ...(plan ? [] : [['#/formulas', 'form', 'Formulas']]), ['#/stats', 'stats', 'Progress']].map(([a, i, n]) => `<a href="${a}"${cur(a)}>${ic(i)}${n}</a>`).join('');
}
const shut = () => document.body.classList.remove('open');
$('#menu').onclick = () => document.body.classList.toggle('open'); $('#shade').onclick = shut; $('#find').onclick = () => location.hash = '#/search'; $('#mode').onclick = () => { set.theme = dark() ? 'light' : 'dark'; save(PF + 'set', set); theme(); if ($('#th')) $('#th').value = set.theme; }; addEventListener('keydown', e => { if (e.key === 'Escape') shut(); if (e.key === '/' && !document.body.classList.contains('exam-on') && !/INPUT|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); location.hash = '#/search'; } });
const show = (html, title) => { main.innerHTML = html; document.title = (title ? title + ' · ' : '') + BRAND; };
/* ---------- lesson blocks ---------- */
const table = x => `<div class="tw"><table>${x.x ? `<caption>${T(x.x)}</caption>` : ''}${x.r.map((r, i) => `<tr>${r.map(c => i ? `<td>${T(c)}</td>` : `<th scope="col">${T(c)}</th>`).join('')}</tr>`).join('')}</table></div>`;
const derive = (x, t, k) => `<section class="der" data-d="${k}"><header><h3>${T(x.x)}</h3>${x.s.length > 2 ? '<button class="lnk" data-try>Try it yourself</button>' : ''}</header>${x.w ? `<p class="say">${T(x.w)}</p>` : ''}${steps(x.s)}<footer hidden><button class="btn pri" data-nx>Show the next step</button><button class="btn" data-all>Show all</button></footer>${x.f ? `<p class="prv">On the formula sheet: ${x.f.map(i => T(t.formulas[i][0])).join(', ')}</p>` : ''}</section>`;
const NOTE = {key: 'Key idea', warn: 'Careful', tip: 'Exam tip'};
function block(x, t, k) {
  switch (x.t) {
    case 'h': return `<h2>${T(x.x)}</h2>`;
    case 'p': return `<p>${T(x.x)}</p>`;
    case 'eq': return `<div class="eq">${D(x.x)}</div>`;
    case 'derive': return derive(x, t, k);
    case 'ex': return `<section class="ex"><h3><small>Worked example</small>${T(x.x)}</h3>${x.q.map(q => `<p>${T(q)}</p>`).join('')}<button class="btn" data-sol aria-expanded="false">Show the solution</button><div class="sx" hidden>${steps(x.s)}</div></section>`;
    case 'fig': return figure(x.n, x.x);
    case 'ul': return `<ul class="pts">${x.x.map(y => `<li>${T(y)}</li>`).join('')}</ul>`;
    case 'table': return table(x);
    default: return `<aside class="box ${x.t}"><b>${NOTE[x.t]}</b><p>${T(x.x)}</p></aside>`;
  }
}
/* "Try it yourself": hide a derivation and uncover it line by line */
function lessonClicks(root) {
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.closest('.der');
    if ('sol' in b.dataset) { const s = b.nextElementSibling; s.hidden = !s.hidden; b.setAttribute('aria-expanded', !s.hidden); b.textContent = s.hidden ? 'Show the solution' : 'Hide the solution'; return; }
    if (!d) return; const li = $$('li', d), end = () => { $('footer', d).hidden = true; $('[data-try]', d).textContent = 'Try it yourself'; };
    if ('try' in b.dataset) { if ($('footer', d).hidden) { li.forEach(x => x.hidden = true); $('footer', d).hidden = false; b.textContent = 'Stop'; } else { li.forEach(x => x.hidden = false); end(); } }
    else if ('nx' in b.dataset) { const n = li.find(x => x.hidden); if (n) n.hidden = false; if (!li.some(x => x.hidden)) end(); }
    else if ('all' in b.dataset) { li.forEach(x => x.hidden = false); end(); }
  });
}
/* formula sheet entries, each with its derivation on demand */
const fmlRow = (t, uid, f, i) => `<div class="fr"><span>${T(f[0])}</span>${D(f[1])}<button class="btn" data-pf="${t.id}/${i}" aria-expanded="false">Derivation</button><div class="pf"></div></div>`;
function fmlClicks(root, u) {
  lessonClicks(root); root.addEventListener('click', e => {
    const b = e.target.closest('[data-pf]'); if (!b) return; const box = b.nextElementSibling, [tid, i] = b.dataset.pf.split('/'), t = u.topics.find(x => x.id === tid);
    b.parentElement.classList.toggle('open', !box.innerHTML); if (box.innerHTML) { box.innerHTML = ''; b.textContent = 'Derivation'; b.setAttribute('aria-expanded', false); return; }
    box.innerHTML = t.lesson.map((x, k) => x.t === 'derive' && (x.f || []).includes(+i) ? derive({...x, f: null}, t, k) + `<p><a href="#/t/${u.id}/${tid}/learn/${k}">Open this place in the lesson</a></p>` : '').join(''); b.textContent = 'Hide the derivation'; b.setAttribute('aria-expanded', true);
  });
}
/* a formula too long for half the width gets the whole row */
const fit = r => document.fonts.ready.then(() => $$('.fr', r).forEach(x => { const d = $('.dm', x); if (d && d.scrollWidth > d.clientWidth + 1) x.classList.add('w'); }));
const figure = (n, cap) => `<figure class="fig"><div class="figbox" data-fig="${n}"></div>${cap ? `<figcaption>${T(cap)}</figcaption>` : ''}</figure>`;
const mount = r => $$('[data-fig]', r).forEach(b => { const n = b.dataset.fig; b.removeAttribute('data-fig'); mountFigure(b, n); });
/* ---------- pages ---------- */
const crumbs = l => `<nav class="crumbs" aria-label="You are here"><ol>${l.map(([a, n]) => `<li>${a ? `<a href="${a}">${n}</a>` : `<span aria-current="page">${n}</span>`}</li>`).join('')}</ol></nav>`;
const pager = (uid, pv, nx) => `<nav class="pager" aria-label="Other lessons">${pv ? `<a href="#/t/${uid}/${pv.id}"><small>Previous lesson</small><b>${pv.title}</b></a>` : '<i></i>'}${nx ? `<a class="nx" href="#/t/${uid}/${nx.id}"><small>Next lesson</small><b>${nx.title}</b></a>` : ''}</nav>`;
const topicDone = u => u.topics.filter(t => done[t.id]).length;
/* how ready is a lesson: 40 % for reading it, 60 % for the share of its questions whose last answer was right */
const ready = t => (done[t.id] ? .4 : 0) + .6 * (t.q.length ? t.q.filter(q => last[q[0]] && last[q[0]][5]).length / t.q.length : done[t.id] ? 1 : 0);
const nextLesson = () => { const at = TP[set.at]; if (at && !done[set.at]) return [at.u, at.t, true]; const from = at ? at.u : 0; for (let k = 0; k < IX.length; k++) { const u = (from + k) % IX.length, t = IX[u].topics.findIndex(x => !done[x.id]); if (t >= 0) return [u, t, false]; } return null; };
const pct = u => { const r = u.topics.map(ready); return Math.round(100 * r.reduce((a, x) => a + x, 0) / r.length); };
const dots = u => `<span class="dots" aria-hidden="true">${u.topics.map(t => `<i class="${done[t.id] ? 'l' : ''}"></i>`).join('')}</span>`;
const shelf = () => `<div class="shelf">${IX.map((u, i) => `<a href="#/u/${u.id}" style="${uv(i)}">${ART(i)}<b>${u.title}</b><span>${topicDone(u)} of ${u.topics.length} lessons learnt, ${pct(u)} % ready</span>${dots(u)}</a>`).join('')}</div>`;
function pToday() {
  const d = due(), s = stat(), t0 = days().find(x => x.k === today()), nt = IX.reduce((a, u) => a + u.topics.length, 0), left = nt - Object.keys(done).filter(x => TP[x]).length, nx = nextLesson(), dl = set.exam ? dayNo(set.exam) - dayNo(today()) : null;
  const all = IX.flatMap(u => u.topics.map(ready)), rd = Math.round(100 * all.reduce((a, x) => a + x, 0) / all.length), u = nx && IX[nx[0]], t = nx && u.topics[nx[1]];
  show(`<section class="poster next" style="${uv(nx ? nx[0] : 0)}">${ART(nx ? nx[0] : 0)}<div>${nx ? `<p>${nx[2] ? 'Go on with' : s.n || left < nt ? 'Your next lesson' : 'Start here'}</p><h1>${t.title}</h1><p>${u.title}, lesson ${nx[1] + 1} of ${u.topics.length}</p><div class="row"><a class="btn pri" href="#/t/${u.id}/${t.id}">${nx[2] ? 'Continue reading' : 'Read the lesson'}</a>${t.q.length ? `<a class="btn" href="#/t/${u.id}/${t.id}/practice">Its ${t.q.length} questions</a>` : ''}</div>` : `<h1>All ${nt} lessons learnt</h1><p>Now it is about speed and accuracy.</p><div class="row"><a class="btn pri" href="#/practice/quiz/full">Take a full-length quiz</a></div>`}</div></section>
  <section class="plan"><div class="sech"><h2>Today</h2><form class="exam"><label for="xd">${dl === null ? 'When is your exam?' : dl > 0 ? `<b class="num">${dl}</b> days to the exam` : 'Exam day'}</label><input type="date" id="xd" value="${set.exam || ''}">${dl > 0 && left ? `<p>${left} lessons left: ${dl >= left ? `one every ${f1(dl / left)} days` : `${f1(left / dl)} a day`} gets you through.</p>` : ''}</form></div><ul><li><button data-go="due" ${d.length ? '' : 'disabled'}><b class="num">${d.length}</b><span>Old mistake${d.length === 1 ? '' : 's'} to repeat<small>${d.length ? `Until you solve ${d.length === 1 ? 'it' : 'them'}` : 'Nothing due today'}</small></span></button></li><li><button data-go="mix"><b class="num">10</b><span>Mixed questions<small>With solutions at once</small></span></button></li><li><a href="#/practice/quiz/small"><b class="num">45</b><span>Minute quiz<small>Answers at the end</small></span></a></li><li><a href="#/mock"><b class="num">3 h</b><span>Full length mock<small>A real JAM paper</small></span></a></li></ul></section>
  ${s.n ? `<p class="sofar"><b>${plural(t0 ? t0.n : 0, 'question')}</b> today and <b>${plural(streak(), 'day')}</b> in a row. So far you have tried <b>${s.seen.size}</b> of ${Object.keys(QI).length} questions and scored <b>${Math.round(s.pc)} %</b> of their marks. <a href="#/stats">See your progress</a></p>` : ''}
  <section class="sec"><div class="sech"><h2>The whole syllabus</h2><span class="mut">${rd} % ready</span></div>${shelf()}</section>
  ${s.n ? '' : `<section class="sec"><h2>How to use this course</h2><ol class="how"><li><b>Read a lesson.</b> Every formula is derived. Move the sliders in the figures.</li><li><b>Close the derivation and do it on paper.</b> “Try it yourself” uncovers it one line at a time.</li><li><b>Solve its questions.</b> A clock runs along; switch on the target time to train speed. Wrong ones come back after 1, 3, 7 and 16 days.</li><li><b>Take a timed quiz every week</b> once you have learnt about half of the lessons.</li></ol></section>`}`, '');
  $$('[data-go]').forEach(b => b.onclick = () => b.dataset.go === 'due' ? start('Old mistakes', d.slice(0, 30), '#/') : start('10 mixed questions', pick(POOL(), 10), '#/'));
  $('.exam').onsubmit = e => e.preventDefault(); $('#xd').onchange = e => { set.exam = e.target.value; save(PF + 'set', set); pToday(); };
}
function pLearn() { show(`<h1>Lessons</h1><p class="lead">${IX.reduce((a, u) => a + u.topics.length, 0)} lessons in 7 units. The order inside a unit matters, the order of the units does not: only Mathematical Methods helps everywhere, so start it early.</p>${IX.map((u, i) => `<section class="ul" style="${uv(i)}"><a class="cover" href="#/u/${u.id}">${ART(i)}<h2>${u.title}</h2><span class="num">${topicDone(u)} of ${u.topics.length} learnt</span></a><ol>${u.topics.map((t, k) => `<li><a href="#/t/${u.id}/${t.id}"><i class="num">${k + 1}</i><span>${t.title}</span>${done[t.id] ? '<span class="tick" aria-label="learnt">✓</span>' : ''}</a></li>`).join('')}</ol></section>`).join('')}`, 'Lessons'); }
const topicTable = l => `<div class="tt">${l.map(([t, s, u]) => { const v = verdictOf(s); return `<a href="#/t/${IX[u].id}/${t.id}/practice" style="--u:${col(u)}"><span>${t.title}</span><span class="bar"><i style="width:${s.pc}%"></i></span><b>${s.n ? Math.round(s.pc) + ' %' : '–'}</b><span class="st ${v[0]}">${v[1]}</span></a>`; }).join('')}</div>`;
function analytics(box, ids, topics, color) {
  const s = stat(ids), all = days(ids); if (!s.n) { box.append(el(`<div class="empty">No answers yet. Solve a few questions and this page shows your weak and strong topics, your time per question and your marks day by day.</div>`)); return; }
  const d = all.slice(-60), goal = plan ? plan.goal() : 0, wk = dayNo(today()) - 6, a = all.filter(x => dayNo(x.k) >= wk), b = all.filter(x => dayNo(x.k) < wk && dayNo(x.k) >= wk - 7), pc = l => { const m = l.reduce((q, x) => q + x.max, 0); return m ? 100 * l.reduce((q, x) => q + x.got, 0) / m : null; }, A = pc(a), B = pc(b), diff = A !== null && B !== null ? A - B : null;
  box.append(el(`<div class="tiles"><div class="tile"><b>${f1(s.got)} / ${s.max}</b><span>marks in ${plural(s.n, 'answer')}</span></div><div class="tile"><b>${Math.round(s.pc)} %</b><span>of the marks tried</span></div><div class="tile"><b>${mmss(s.sec / s.n)}</b><span>per question (exam pace ${mmss(s.tar / s.n)})</span></div><div class="tile"><b>${diff === null ? '–' : (diff >= 0 ? '+' : '−') + Math.abs(Math.round(diff))}</b><span>${diff === null ? 'change to last week: comes after 7 days' : 'percent points against the week before'}</span></div></div>`));
  box.append(el('<h3 style="margin-top:22px">Share of marks, day by day</h3>'), lineChart(d, color, goal), el('<h3 style="margin-top:22px">Marks collected each day</h3>'), columnChart(d, color));
  const l = topics.map(([t, u]) => [t, stat(t.q.map(q => q[0])), u]), tried = l.filter(x => x[1].n).sort((x, y) => x[1].pc - y[1].pc), weak = tried.filter(x => verdictOf(x[1])[0] === 'w'), good = tried.filter(x => verdictOf(x[1])[0] === 's'), slow = tried.filter(x => x[1].n > 2 && x[1].sec > 1.3 * x[1].tar);
  const nm = q => q.slice(0, 5).map(x => `<a href="#/t/${IX[x[2]].id}/${x[0].id}">${x[0].title}</a>`).join(', ');
  box.append(el(`<div><h3 style="margin-top:26px">What this says</h3><p>${weak.length ? `<b>Work on:</b> ${nm(weak)}.` : 'No weak topic yet (a topic needs 3 answers to be judged).'}${good.length ? ` <b>Strong:</b> ${nm(good.slice().reverse())}.` : ''}${slow.length ? ` <b>Right but slow, train speed:</b> ${nm(slow)}.` : ''}</p></div>`));
  if (weak.length) { const b = el('<button class="btn pri">Practise 10 questions from the weak topics</button>'); b.onclick = () => start('Weak topics', pick(weak.flatMap(x => x[0].q.map(q => q[0])), 10), location.hash); box.append(b); }
  box.append(el(`<div><h3 style="margin-top:26px">Topics, weakest first</h3>${topicTable([...tried, ...l.filter(x => !x[1].n)])}</div>`));
}
function pUnit(id) {
  const i = IX.findIndex(u => u.id === id); if (i < 0) return pLearn(); const u = IX[i], ids = u.topics.flatMap(t => t.q.map(q => q[0])); show(`<div style="${uv(i)}"><header class="poster">${ART(i)}<div>${crumbs([['#/learn', 'Lessons'], ['', u.title]])}<h1>${u.title}</h1><p>${u.topics.length} lessons, ${ids.length} questions, ${pct(u)} % ready</p><div class="row"><a class="btn pri" href="#/practice/quiz/chapter/${u.id}">Chapter test</a><button class="btn" id="mx">12 mixed questions</button><button class="btn" id="py">Past exam questions</button>${wrong().some(q => QI[q].u === i) ? `<a class="btn" href="#/mistakes/${u.id}">Only my wrong ones (${wrong().filter(q => QI[q].u === i).length})</a>` : ''}<a class="btn" href="#/formulas/${u.id}">Formulas</a></div></div></header><h2>Lessons</h2><ul class="list two">${u.topics.map((t, k) => { const s = stat(t.q.map(q => q[0])); return `<li><a href="#/t/${u.id}/${t.id}"><i class="num">${k + 1}</i><b>${t.title}</b><span class="sm mut num">${done[t.id] ? '<span class="tick">✓ learnt</span> · ' : ''}${s.seen.size} of ${t.q.length}</span></a></li>`; }).join('')}</ul><section id="an"><h2>Your results in this unit</h2></section></div>`, u.title);
  $('#mx').onclick = () => start(u.title + ': 12 mixed', pick(ids, 12), '#/u/' + id); $('#py').onclick = () => start(u.title + ': past exam questions', u.topics.flatMap(t => t.q.filter(q => q[3]).map(q => q[0])), '#/u/' + id); analytics($('#an'), ids, u.topics.map(t => [t, i]), col(i));
}
async function pTopic(uid, tid, tab = 'learn', at) {
  const m = TP[tid]; if (!m) return pLearn(); const u = await unit(m.u), t = u.topics[m.t], base = `#/t/${uid}/${tid}`, all = IX[m.u].topics, nx = all[m.t + 1], pv = all[m.t - 1]; if (tab === 'learn' && set.at !== tid) { set.at = tid; save(PF + 'set', set); }
  const nd = t.lesson.filter(x => x.t === 'derive').length, ne = t.lesson.filter(x => x.t === 'ex').length;
  show(`<div style="${uv(m.u)}" class="topic"><header class="poster th">${ART(m.u)}<div>${crumbs([['#/learn', 'Lessons'], ['#/u/' + uid, u.title], ['', `Lesson ${m.t + 1}`]])}<h1>${t.title}</h1><p>${nd} derivations, ${ne} worked examples, ${t.questions.length} questions</p><nav class="seg" aria-label="Parts">${[['learn', 'Lesson'], ['formulas', `Formulas (${t.formulas.length})`], ['practice', `Questions (${t.questions.length})`]].map(([k, n]) => `<a href="${base}${k === 'learn' ? '' : '/' + k}"${k === tab ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav></div></header><div id="body"></div></div>`, t.title); const b = $('#body');
  const traps = t.traps.length ? `<h2>Traps in the exam</h2>${t.traps.map(x => `<div class="trap">${T(x)}</div>`).join('')}` : '';
  if (tab === 'formulas') {
    b.innerHTML = `<div class="les wide"><button class="btn" id="hd">Hide the formulas and test yourself</button><div class="fml"><div class="fg">${t.formulas.map((f, i) => fmlRow(t, uid, f, i)).join('')}</div></div>${t.quick.length ? `<h2>Quick checks</h2>${t.quick.map(([q, a]) => `<details class="fc"><summary>${T(q)}</summary><p>${T(a)}</p></details>`).join('')}` : ''}${traps}</div>`; hideBtn($('#hd'), $('.fml')); fmlClicks($('.fml'), u); fit(b);
  } else if (tab === 'practice') pickList(b, t, base);
  else {
    b.innerHTML = `<nav class="near" aria-label="Lessons of this unit"><a href="#/u/${uid}"><b>${u.title}</b></a><ol>${all.map((x, k) => `<li><a href="#/t/${uid}/${x.id}"${x.id === tid ? ' aria-current="page"' : ''}><i class="num">${k + 1}</i><span>${x.title}</span>${done[x.id] ? '<span class="tick" aria-label="learnt">✓</span>' : ''}</a></li>`).join('')}</ol></nav><article class="les">${t.lesson.map((x, k) => block(x, t, k)).join('')}${t.ideas.length ? `<h2>In short</h2><ul class="ideas">${t.ideas.map(x => `<li>${T(x)}</li>`).join('')}</ul>` : ''}${traps}<div class="fin"><p><b>Finished?</b> Close the page, write the formulas from memory, then solve the questions.</p><div class="row"><button class="btn mk" id="dn"></button>${t.questions.length ? `<a class="btn pri" href="${base}/practice">Solve ${t.questions.length} questions</a>` : ''}</div></div>${pager(uid, pv, nx)}</article><aside class="toc" aria-label="On this page"></aside><i id="rp" aria-hidden="true"></i>`; b.className = 'lesson'; mount(b); lessonClicks($('.les', b));
    const hs = $$('.les h2, .der h3', b), toc = $('.toc', b); toc.innerHTML = `<b>On this page</b><ul>${hs.map((x, i) => `<li class="${x.tagName === 'H3' ? 'in' : ''}"><button data-h="${i}">${x.innerHTML}</button></li>`).join('')}</ul>`;
    const calm = matchMedia('(prefers-reduced-motion:reduce)').matches; $$('[data-h]', toc).forEach(x => x.onclick = () => hs[x.dataset.h].scrollIntoView({behavior: calm ? 'auto' : 'smooth', block: 'start'}));
    const rp = $('#rp'), art = $('.les', b); let on = -1; const spy = () => { if (!toc.isConnected) return removeEventListener('scroll', spy); let k = 0; hs.forEach((x, i) => { if (x.getBoundingClientRect().top < 140) k = i; }); const r = art.getBoundingClientRect(); rp.style.transform = `scaleX(${clamp((innerHeight - r.top) / r.height, 0, 1)})`; if (k === on) return; on = k; $$('[data-h]', toc).forEach((x, i) => { const o = i === k; x.toggleAttribute('data-on', o); if (o && toc.scrollHeight > toc.clientHeight) toc.scrollTop = x.offsetTop - toc.clientHeight / 2; }); }; addEventListener('scroll', spy, {passive: true}); spy();
    const dn = $('#dn'), lab = () => dn.textContent = done[tid] ? '✓ Learnt (undo)' : 'Mark as learnt'; lab(); dn.onclick = () => { if (done[tid]) { delete done[tid]; off[tid] = Date.now(); save(PF + 'off', off); } else done[tid] = Date.now(); save(PF + 'done', done); lab(); frame(); const n = $('.near [aria-current]', b), k = $('.tick', n); if (done[tid] && !k) n.append(el('<span class="tick" aria-label="learnt">✓</span>')); else if (!done[tid] && k) k.remove(); };
    if (at !== undefined) requestAnimationFrame(() => { const x = $(`[data-d="${at}"]`, b); if (x) { x.classList.add('hit'); x.scrollIntoView({block: 'start'}); } });
  }
}
const hideBtn = (b, f) => { b.onclick = () => { const h = f.classList.toggle('hide'); $$('.dm.on', f).forEach(x => x.classList.remove('on')); b.textContent = h ? 'Show all formulas' : 'Hide the formulas and test yourself'; }; f.addEventListener('click', e => { const d = e.target.closest('.fr > .dm'); if (d) d.classList.toggle('on'); }); };
function pickList(b, t, base) {
  const F = {all: ['All', () => 1], new: ['Not done', q => !last[q.id]], bad: ['Wrong', q => last[q.id] && !last[q.id][5]], pyq: ['Past exam', q => q.pyq]}; let f = 'all';
  const draw = () => { const l = t.questions.filter(F[f][1]); b.innerHTML = `<div class="seg" style="margin-top:0">${Object.entries(F).map(([k, v]) => `<button aria-pressed="${k === f}" data-f="${k}">${v[0]} ${t.questions.filter(v[1]).length}</button>`).join('')}</div>${l.length ? `<div class="row"><button class="btn pri" id="go">${l.some(q => last[q.id]) && f === 'all' ? 'Continue' : 'Start'}</button>${timedBox()}</div><ul class="list qs" style="margin-top:16px">${l.map((q, i) => { const a = last[q.id]; return `<li><a href="#" data-i="${i}"><i class="num">${i + 1}</i><span class="clip">${T(q.q[0])}<small>${srcName(q)}, ${typeName[q.kind].toLowerCase()}</small></span><span class="sm num ${a ? (a[5] ? 'tick' : '') : 'mut'}">${a ? (a[5] ? '✓ ' : '✗ ') + mmss(a[3]) : q.m + (q.m > 1 ? ' marks' : ' mark')}</span></a></li>`; }).join('')}</ul>` : '<p class="empty">Nothing here.</p>'}`; $$('[data-f]', b).forEach(x => x.onclick = () => { f = x.dataset.f; draw(); }); const ids = l.map(q => q.id), go = i => start(t.title, ids, base + '/practice', i, {source: 'lesson'}); wireTimed(b); if (l.length) $('#go', b).onclick = () => go(Math.max(0, f === 'all' ? l.findIndex(q => !last[q.id]) : 0)); $$('[data-i]', b).forEach(a => a.onclick = e => { e.preventDefault(); go(+a.dataset.i); }); }; draw();
}
/* ---------- solving ---------- */
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/* A new random set each time: at most one in five is an old mistake (not from today), the rest are new questions spread over the units.
   Questions of the last sets come back only when nothing else is left. */
let recent = load(PF + 'recent', []);
const remember = ids => { const s = new Set(ids); recent = [...recent.filter(i => !s.has(i)), ...ids].slice(-600); save(PF + 'recent', recent); };
const spread = l => { const by = {}; l.forEach(i => (by[QI[i].u] ||= []).push(i)); const g = shuffle(Object.values(by)), r = []; for (let k = 0; r.length < l.length; k++) for (const x of g) if (x[k]) r.push(x[k]); return r; };
/* all ids, the best choice first */
/* Questions for which the IIT gave marks to everybody are only in their paper and their lesson. */
const POOL = () => Object.keys(QI).filter(i => !QI[i].x);
function rank(ids, n, oldMax = Math.ceil(n / 5)) {
  const at = new Map(recent.map((x, i) => [x, i])), T0 = today(), all = shuffle([...new Set(ids)].filter(i => !QI[i].x)), free = all.filter(i => !at.has(i));
  const old = free.filter(i => last[i] && !last[i][5] && key(last[i][1]) !== T0).slice(0, oldMax), fresh = spread(free.filter(i => !last[i])), known = spread(free.filter(i => last[i] && !old.includes(i))), shown = all.filter(i => at.has(i)).sort((a, b) => at.get(a) - at.get(b));
  return {ids: [...old, ...fresh, ...known, ...shown], old: new Set(old)};
}
const pick = (ids, n) => shuffle(rank(ids, n).ids.slice(0, n));
/* a set with exactly the types and marks of a plan from js/setup.js */
const cellOf = i => QI[i].k + QI[i].m, count = ids => ids.reduce((r, i) => { r[cellOf(i)] = (r[cellOf(i)] || 0) + 1; return r; }, {});
function pickPlan(ids, cells) {
  let old = Math.ceil(Setup.sum(cells) / 5);
  return Object.entries(cells).flatMap(([c, n]) => { const r = rank(ids.filter(i => cellOf(i) === c), n, Math.min(n, old)), l = r.ids.slice(0, n); old -= l.filter(i => r.old.has(i)).length; return shuffle(l); });
}
/* the last choices on the setup pages; "timed" also counts for sets started from other pages */
const PREFS = {timed: false, n: 20, kind: '', size: 'small', quizTimed: true, quizFrom: 'pyq', fullFrom: 'pyq', fresh: false, testN: 15};
let prefs = {...PREFS, ...load(PF + 'setup', {})};
const savePrefs = x => { prefs = {...prefs, ...x}; save(PF + 'setup', prefs); };
const timedBox = (k = 'timed') => `<label class="chk"><input type="checkbox" data-timed${prefs[k] ? ' checked' : ''}><span>Show the target time <span class="mut num">(${mmss(34)} of ${mmss(108)}; off: only ${mmss(34)})</span></span></label>`;
const wireTimed = r => $$('[data-timed]', r).forEach(x => x.addEventListener('change', () => savePrefs({timed: x.checked})));
/* the switch next to the clock of a question: 0:34 or 0:34 of 1:48. flip() changes the setting and returns the new one */
const targetSwitch = on => `<button class="btn cal" type="button" id="tg" aria-pressed="${!!on}">${on ? 'Hide target time' : 'Show target time'}</button>`;
const wireTarget = flip => { const b = $('#tg'); if (b) b.onclick = () => { const on = flip(); b.setAttribute('aria-pressed', on); b.textContent = on ? 'Hide target time' : 'Show target time'; }; };
const targetOf = m => m * Setup.SECONDS_PER_MARK;
/* The only place where an answer enters the log. Returns what the pages need to show it. */
function record(q, sel, {at = Date.now(), sec, source, mode, timed, order}) {
  const [ok, got] = judge(q, sel), target = timed ? targetOf(q.m) : 0, a = Attempts.make({id: q.id, at, marks: got, sec, sel, ok, source, mode, target, order});
  log.push(a); last[q.id] = a; return {ok, got, sec, sel, target};
}
/* Practice session S: {title, ids, back, i: position, t: {id: seconds}, r: {id: result}, source, mode, timed}.
   After a quiz the same object holds the results. Then the answers can only be looked at. */
let S = null, tick = 0;
/* the order of the options in the session or quiz s; made when the question is shown there for the first time, different from the last time */
let orders = load(PF + 'ord', {});
function orderOf(s, q) { s.o ||= {}; if (!s.o[q.id]) { s.o[q.id] = orders[q.id] = Options.next(q, orders[q.id] || (last[q.id] ? Options.plain(q) : '')); try { localStorage.setItem(PF + 'ord', JSON.stringify(orders)); } catch (e) {} } return s.o[q.id]; }
function start(title, ids, back, i = 0, {source = 'practice_quiz', timed = prefs.timed} = {}) {
  if (!ids.length) return alert('There are no questions in this selection yet.');
  if (ids.length <= 100) remember(ids);
  S = {title, ids, back, i, t: {}, r: {}, source, mode: 'practice', timed}; keep();
  if (location.hash === '#/solve') route(); else location.hash = '#/solve';
}
const keep = () => { try { sessionStorage.setItem(PF + 's', JSON.stringify(S)); } catch (e) {} };
const srcName = q => q.practice ? 'Practice' : q.src;
const typeName = {mcq: 'One right answer', msq: 'One or more right', nat: 'Numerical'};
function optHtml(q, sel, res, typed, order) {
  if (q.kind === 'nat' && typed) return `<div class="typed"><input inputmode="text" autocomplete="off" aria-label="Your number" placeholder="Your number" value="${sel ? esc(sel[0]) : ''}" ${res ? 'disabled' : ''}></div>${res ? `<p>Right: <b>${q.lo === q.hi && !q.alt ? T(q.o[q.ok[0]]) : `${T(q.o[q.ok[0]])} (accepted ${[[q.lo, q.hi], ...(q.alt || [])].map(r => r[0] === r[1] ? r[0] : r.join(' to ')).join(' or ')})`}</b></p>` : ''}`;
  return `<fieldset class="opts ${res ? 'done' : ''}"><legend class="skip">Options</legend>${[...order].map(x => { const i = +x, o = q.o[i], on = sel && sel.includes(i), ok = q.ok.includes(i); return `<label class="${res ? (ok ? 'ok' : on ? 'no' : '') : ''}"><input type="${q.kind === 'msq' ? 'checkbox' : 'radio'}" name="o" value="${i}" ${on ? 'checked' : ''} ${res ? 'disabled' : ''}><i>${Options.letter(q, i, order)}</i><span>${T(o)}</span><em>${res ? (ok ? (on ? '✓ right' : 'right answer') : on ? '✗ yours' : '') : ''}</em></label>`; }).join('')}</fieldset>`;
}
const read = (r, q, typed) => { if (q.kind === 'nat' && typed) { const v = $('.typed input', r).value.trim().replace('−', '-').replace(',', '.'); return v === '' || isNaN(+v) ? null : [v]; } const s = $$('.opts input:checked', r).map(x => +x.value); return s.length ? s : null; };
function judge(q, sel) {
  if (!sel) return [0, 0]; let ok; const typed = typeof sel[0] === 'string', more = q.alt || [];
  if (typed) ok = [[q.lo, q.hi], ...more].some(([a, b]) => { const e = 1e-9 + 1e-6 * Math.abs(b); return +sel[0] >= a - e && +sel[0] <= b + e; });
  else ok = [q.ok, ...(q.kind === 'nat' ? [] : more)].some(r => sel.length === r.length && sel.every(x => r.includes(x)));
  if (q.mta) ok = true; /* the IIT gave the marks to everybody */
  return [ok ? 1 : 0, ok ? q.m : q.kind === 'mcq' ? -q.m / 3 : 0];
}
const qBody = q => `<div class="qt">${q.q.map(x => `<p>${T(x)}</p>`).join('')}</div>${q.img ? `<figure class="fig qfig qimg"><img src="${q.img}" alt="Figure of the question"></figure>` : ''}${QF[q.tag] ? '<figure class="fig qfig"><div class="figbox" data-q></div></figure>' : ''}`;
const mountQ = (r, q) => { const b = $('[data-q]', r); if (b) { FIGS['q:' + q.tag] = QF[q.tag]; mountFigure(b, 'q:' + q.tag); } };
function solution(q, order, open = true) {
  const m = QI[q.id], t = units[m.u].topics[m.t], figs = [...new Map(t.lesson.filter(x => x.t === 'fig').map(x => [x.n, x])).values()], base = `#/t/${IX[m.u].id}/${t.id}`, own = q.see && FIGS[q.see], relabel = Options.relabel(q, order), text = q.s.map(([a, b]) => [relabel(a), relabel(b, true)]);
  if (own && !figs.some(f => f.n === q.see)) figs.unshift({n: q.see, x: ''});
  const box = el(`<div><div class="row"><button class="btn" data-s aria-expanded="false">Show solution</button>${figs.length ? '<button class="btn" data-f aria-expanded="false">See it move</button>' : ''}<a class="btn" href="${base}">Read the lesson</a></div><div class="s1"></div><div class="s2"></div></div>`);
  $('[data-s]', box).onclick = e => { const b = $('.s1', box), o = !b.innerHTML; b.innerHTML = o ? `<div class="sol"><h3>Solution</h3>${steps(text)}</div>` : ''; e.currentTarget.textContent = o ? 'Hide solution' : 'Show solution'; e.currentTarget.setAttribute('aria-expanded', o); };
  if (open) $('[data-s]', box).click();
  const fb = $('[data-f]', box); if (fb) fb.onclick = () => { const b = $('.s2', box); if (b.innerHTML) { b.innerHTML = ''; fb.textContent = 'See it move'; fb.setAttribute('aria-expanded', false); return; } fb.textContent = 'Hide the figure'; fb.setAttribute('aria-expanded', true); const sh = n => { const f = figs.find(x => x.n === n); b.innerHTML = (figs.length > 1 ? `<div class="seg" style="margin-bottom:0">${figs.map((x, i) => `<button data-n="${x.n}" aria-pressed="${x.n === n}">Figure ${i + 1}</button>`).join('')}</div>` : '') + figure(n, f.x); mount(b); $$('[data-n]', b).forEach(x => x.onclick = () => sh(x.dataset.n)); }; sh(own ? q.see : figs[0].n); };
  return box;
}
async function pSolve() {
  if (!loadS()) return location.hash = '#/practice';
  document.body.classList.add('focus'); if (S.i >= S.ids.length) return pEnd();
  const id = S.ids[S.i], q = await getQ(id); if (!q) { S.ids.splice(S.i, 1); return S.ids.length ? pSolve() : location.hash = '#/practice'; }
  const m = QI[id], res = S.r[id], review = S.mode === 'quiz', shown = !!res || review, typed = q.kind === 'nat' && (review ? !res : set.nat === 'type') || (res && typeof (res.sel || [])[0] === 'string'), tar = targetOf(q.m), order = orderOf(S, q); keep();
  const given = S.ids.filter(i => S.r[i]), sofar = given.length ? ` · ${f1(given.reduce((a, i) => a + marksOf(S.r[i]), 0))} / ${given.reduce((a, i) => a + QI[i].m, 0)} marks` : '';
  show(`<div class="q ${q.kind}" style="--u:${col(m.u)}"><h1 class="skip">Question ${S.i + 1} of ${S.ids.length}</h1><div class="row" style="justify-content:space-between"><a class="crumb" href="${S.back}" style="margin:0">← ${esc(S.title)}</a><span class="sm mut num">${S.i + 1} of ${S.ids.length}${sofar}</span></div><div class="strip" role="group" aria-label="Questions">${S.ids.map((x, i) => `<button data-i="${i}" class="${S.r[x] ? Attempts.grade(S.r[x]) : ''}" ${i === S.i ? 'aria-current="true"' : ''} aria-label="Question ${i + 1}">${i + 1}</button>`).join('')}</div>
  <div class="qh"><span class="tag ${q.pyq ? 'py' : ''}">${srcName(q)}</span><span class="tag">${typeName[q.kind]}</span><span class="tag">${q.m} mark${q.m > 1 ? 's' : ''}${q.kind === 'mcq' ? `, wrong −${q.m === 1 ? '⅓' : '⅔'}` : ''}</span><div class="tools"><button class="btn cal" id="cal">Calculator</button>${review && !res ? '' : `${targetSwitch(S.timed)}<span class="clock" role="timer"><span id="ck">0:00</span><small id="of"${S.timed ? '' : ' hidden'}>of ${mmss(tar)}</small></span>`}</div></div>${qBody(q)}<form id="f">${optHtml(q, res && res.sel, shown, typed, order)}</form><div id="after"></div><div class="qnav"><button class="btn" id="pv" ${S.i ? '' : 'disabled'}>Back</button><button class="btn pri" id="go">${shown ? (S.i < S.ids.length - 1 ? 'Next' : 'To the result') : 'Submit'}</button>${review ? '<a class="btn" href="#/result">Result</a>' : res ? '<button class="btn" id="re">Try again</button>' : '<button class="btn" id="sk">Skip</button>'}</div></div>`, 'Question ' + (S.i + 1));
  mountQ(main, q); const cur = $('.strip [aria-current]'); cur && (cur.parentNode.scrollLeft = cur.offsetLeft - cur.parentNode.clientWidth / 2);
  /* the clock always runs; the target is only shown in timed mode */
  const here = $('.q'), ck = $('#ck'), clock = $('.clock'), up = () => { if (!ck) return; const s = res ? res.sec : S.t[id] || 0; ck.textContent = mmss(s); clock.classList.toggle('late', S.timed && s > tar); }; up(); wireTarget(() => { S.timed = !S.timed; keep(); if (!review) savePrefs({timed: S.timed}); $('#of').hidden = !S.timed; up(); return S.timed; }); clearInterval(tick); $('#cal').onclick = Calc.toggle;
  if (!shown) { let a = performance.now(); tick = setInterval(() => { if (!here.isConnected) return clearInterval(tick); const n = performance.now(); if (!document.hidden) S.t[id] = (S.t[id] || 0) + Math.min(2, (n - a) / 1000); a = n; up(); }, 500); }
  const go = i => { S.i = i; keep(); pSolve(); scrollTo(0, 0); }; $$('.strip button').forEach(b => b.onclick = () => go(+b.dataset.i)); $('#pv').onclick = () => go(S.i - 1); if ($('#sk')) $('#sk').onclick = () => go(S.i + 1); if ($('#re')) $('#re').onclick = () => { delete S.r[id]; delete S.o[id]; S.t[id] = 0; go(S.i); };
  const sub = () => { if (shown) return go(S.i + 1); const sel = read(main, q, typed); if (!sel) { $('#after').innerHTML = `<p role="alert"><b>${typed ? 'Type a number first.' : 'Choose an answer first.'}</b></p>`; return; } S.r[id] = record(q, sel, {sec: Math.round(S.t[id] || 0), source: S.source || 'practice_quiz', mode: 'practice', timed: S.timed, order}); save(PF + 'log', log); if (log.length % 25 === 1 && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); keep(); const y = scrollY; pSolve().then(() => { scrollTo(0, y); const v = $('.verdict'); v && v.scrollIntoView({block: 'center', behavior: 'smooth'}); }); };
  $('#go').onclick = sub; $('#f').onsubmit = e => { e.preventDefault(); sub(); };
  if (review && !res) { const A = $('#after'); A.innerHTML = `<div class="verdict n" role="status"><b class="big">You left this question out</b><p>The right answer is <b>${q.ok.map(i => q.kind === 'nat' ? T(q.o[i]) : `${Options.letter(q, i, order)}) ${T(q.o[i])}`).join(' and ')}</b>.</p></div>`; A.append(solution(q, order)); }
  if (res) {
    const A = $('#after'), g = Attempts.grade(res), opt = i => typed ? T(q.o[i]) : `${Options.letter(q, i, order)}) ${T(q.o[i])}`, an = [...q.ok].sort((x, y) => order.indexOf(x) - order.indexOf(y)).map(opt).join(' and '), mine = typed ? esc(res.sel[0]) : (res.sel || []).map(i => Options.letter(q, i, order)).sort().join(', ');
    A.innerHTML = `<div class="verdict ${g}" role="status"><b class="big">${marksText(res)}. ${res.ok ? `Correct${g === 'y' ? ', but over the target time' : res.target ? ' and in time' : ''}.` : 'Wrong answer.'}</b><p>The right answer is <b>${an}</b>${res.ok ? '' : `. You chose ${mine}.`}</p>${res.ok ? '' : `<p>${q.kind === 'mcq' ? 'JAM takes off marks for a wrong answer of this type.' : 'JAM takes nothing off for a wrong answer of this type.'} You will be asked this question again tomorrow.</p>`}<p>You took ${mmss(res.sec)} minutes.${res.target ? ` The target is ${mmss(res.target)}.` : ''}</p>${q.mta ? '<p><b>The IIT gave the marks for this question to everybody,</b> because the question or its options were faulty. So every answer counts as right here. The solution shows what the physics says.</p>' : ''}${past(id)}</div>`; A.append(solution(q, order)); }
}
addEventListener('keydown', e => { if (location.hash !== '#/solve' || /text|number/.test(document.activeElement.type || '') || e.ctrlKey || e.metaKey || e.altKey) return; const k = '1234'.indexOf(e.key) >= 0 ? '1234'.indexOf(e.key) : $$('.opts i').findIndex(x => x.textContent.toLowerCase() === e.key.toLowerCase()); if (k >= 0 && e.key.length === 1) { const i = $$('.opts input')[k]; if (i && !i.disabled) i.click(); } else if (e.key === 'Enter' && !/BUTTON|A|SUMMARY|INPUT/.test(document.activeElement.tagName)) { const g = $('#go'); g && g.click(); } });
const loadS = () => { if (!S) try { S = JSON.parse(sessionStorage.getItem(PF + 's')); } catch (e) {} return S; };
/* marks of one answer as in the exam: +2, 0, −⅔; works for answers of a session and of the history */
const marksOf = x => +(x.got ?? x.marks) || 0, signed = g => g > 0 ? '+' + f1(g) : g < 0 ? '−' + (Math.abs(g + 1 / 3) < .01 ? '⅓' : Math.abs(g + 2 / 3) < .01 ? '⅔' : f1(-g)) : '0';
const marksText = x => { const g = marksOf(x); return `${signed(g)} mark${g === 1 || g < 0 && g > -1 ? '' : 's'}`; };
const markLabel = x => `${x.ok ? '✓' : '✗'} ${marksText(x)}${x.ok && x.target ? x.sec > x.target ? ', over time' : ', in time' : ''}`;
/* marks got and marks possible; questions that left the course have no maximum and do not count */
const marksSum = list => list.reduce((r, x) => { const m = QI[x.id]; if (m) { r.got += marksOf(x); r.max += m.m; } return r; }, {got: 0, max: 0});
/* marks won in time, won too slowly, and lost */
const gyr = list => { const c = {g: 0, y: 0, b: 0}; list.forEach(x => { c[Attempts.grade(x)] += marksOf(x); }); return `<ul class="gyr" aria-label="Against the target time">${[['g', 'marks within the target time'], ['y', 'marks over the target time'], ['b', 'marks from wrong answers']].map(([k, t]) => `<li class="${k}"><b class="num">${f1(c[k])}</b><span>${t}</span></li>`).join('')}</ul>`; };
/* a question in a window of its own; resolves to true or false */
function ask({title, html, yes, no}) {
  return new Promise(done => {
    const d = el(`<dialog class="ask" aria-labelledby="askt"><h2 id="askt">${title}</h2>${html}<div class="row"><button class="btn pri" value="yes">${yes}</button><button class="btn" value="no">${no}</button></div></dialog>`);
    const end = v => { if (d.open) d.close(); d.remove(); removeEventListener('hashchange', away); done(v); }, away = () => end(false);
    $$('button', d).forEach(b => b.onclick = () => end(b.value === 'yes')); d.oncancel = e => { e.preventDefault(); end(false); }; addEventListener('hashchange', away);
    document.body.append(d); d.showModal();
  });
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
/* ---------- result of a practice session or a quiz ---------- */
async function pEnd() {
  const quiz = S.mode === 'quiz', r = S.r, answered = S.ids.filter(i => r[i]), list = answered.map(i => r[i]), bad = answered.filter(i => !r[i].ok), qs = await Promise.all(S.ids.map(getQ));
  const sum = (l, f) => l.reduce((a, x) => a + f(x), 0), got = sum(list, x => x.got), max = S.max || sum(S.ids, i => QI[i].m), lost = -sum(list, x => Math.min(0, x.got)), sec = sum(list, x => x.sec), back = quiz ? S.home || '#/practice/quiz' : S.back, share = Math.round(max ? Math.max(0, 100 * got / max) : 0);
  const units = IX.map((u, i) => { const l = S.ids.filter(q => QI[q].u === i), m = sum(l, q => QI[q].m), g = sum(l, q => r[q] ? r[q].got : 0); return {u, i, m, g, pc: m ? Math.max(0, 100 * g / m) : 0}; }).filter(x => x.m);
  const sections = SECTIONS.map(([k, name]) => { const l = S.ids.filter(q => QI[q].k === k), a = l.filter(q => r[q]); return {name, n: l.length, a: a.length, g: sum(a, q => r[q].got), m: sum(l, q => QI[q].m)}; }).filter(x => x.n);
  const row = (q, k) => { const x = r[S.ids[k]]; return `<li><a href="#" data-i="${k}"><i class="num">${k + 1}</i><span class="clip">${T(clean(q.q[0]))}</span><span class="sm num"><span class="res ${x ? Attempts.grade(x) : ''}">${x ? markLabel(x) : 'left out'}</span>${x ? ` · ${mmss(x.sec)}${x.target ? ' of ' + mmss(x.target) : ''}` : ''}</span></a></li>`; };
  const tiles = [[`${f1(got)} / ${max}`, 'marks'], [`${share} %`, 'of the marks'], [f1(lost), 'marks lost to wrong answers'], [list.length ? mmss(sec / list.length) : '–', 'per question']];
  show(`<div class="q result"><h1>${f1(got)} of ${max} marks</h1><p class="mut">${esc(S.title)}: ${S.at ? `${dayName(key(S.at))}, ${hour(S.at)}. ` : ''}${S.part ? `${plural(answered.length, 'question')} answered.` : `${answered.length} of ${plural(S.ids.length, 'question')} answered.`}${lost ? ` Wrong answers cost you ${f1(lost)} mark${f1(lost) === '1' ? '' : 's'}.` : ''}${S.exits ? ` You left the exam ${plural(S.exits, 'time')}.` : ''}</p>${S.part ? '<p class="sm mut">This test was taken before the website kept the questions you left out, so only the answered ones are listed.</p>' : ''}
  <div class="tiles">${tiles.map(([b, t]) => `<div class="tile"><b>${b}</b><span>${t}</span></div>`).join('')}</div>
  ${S.timed && list.length ? gyr(list) : ''}
  <div class="row">${S.ids.length ? '<button class="btn pri" id="bk">Look through the answers</button>' : ''}${bad.length ? `<button class="btn" id="ag">Practise the ${bad.length} wrong one${bad.length > 1 ? 's' : ''}</button>` : ''}${back === '#/history/tests' ? '' : `<a class="btn" href="#/history/${quiz ? 'tests' : 'quiz'}">${quiz ? 'All my tests' : 'History'}</a>`}<a class="btn" href="${back}">Done</a></div>
  ${quiz ? `<h2>By section</h2><div class="tw"><table><tr><th>Section</th><th>Questions</th><th>Answered</th><th>Marks</th></tr>${sections.map(x => `<tr class="num"><td>${x.name}</td><td>${x.n}</td><td>${x.a}</td><td>${f1(x.g)} / ${x.m}</td></tr>`).join('')}</table></div>` : ''}
  ${quiz && units.length > 1 ? `<h2>By unit</h2>${plan ? '<p class="mut">The weakest unit is at the top. Tap a unit to revise it.</p>' : ''}<div class="tt">${(plan ? [...units].sort((a, b) => a.pc - b.pc) : units).map(x => `<a href="#/${plan ? 'revise' : 'u'}/${x.u.id}" style="--u:${col(x.i)}"><span>${x.u.title}</span><span class="bar"><i style="width:${x.pc}%"></i></span><b>${Math.round(x.pc)} %</b><span class="st num">${f1(x.g)} / ${x.m}</span></a>`).join('')}</div>` : ''}
  ${qs.length ? `<h2>Question by question</h2><ul class="list qs">${qs.map((q, k) => q ? row(q, k) : '').join('')}</ul>` : ''}</div>`, 'Result');
  const look = i => { S.i = i; keep(); if (location.hash === '#/solve') { pSolve(); scrollTo(0, 0); } else location.hash = '#/solve'; };
  if (bad.length) $('#ag').onclick = () => start('Wrong ones from: ' + S.title, bad, back, 0, {source: S.source, timed: S.timed});
  if ($('#bk')) $('#bk').onclick = () => look(0); $$('[data-i]').forEach(a => a.onclick = e => { e.preventDefault(); look(+a.dataset.i); });
}
function pResult() { if (!loadS() || S.mode !== 'quiz') return location.replace('#/practice/quiz'); S.i = S.ids.length; keep(); return pEnd(); }
/* ---------- the page Practice / Quiz: two tabs with different settings ---------- */
const radios = (name, list, on, cls = '') => `<div class="pick ${cls}">${list.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}"${String(v) === String(on) ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
const unitPicker = (one = -1) => `<fieldset><legend>${one < 0 ? 'Unit' : 'Chapter'}</legend><div class="pick un">${one < 0 ? '<label><input type="radio" name="u" value="-1" checked><span>All units</span></label>' : ''}${IX.map((u, i) => `<label style="${uv(i)}"><input type="radio" name="u" value="${i}"${i === one ? ' checked' : ''}><span>${u.title}</span></label>`).join('')}</div></fieldset><fieldset id="tw" hidden><legend><label for="tp">Topic</label></legend><select id="tp" name="t"></select></fieldset>`;
/* fills the list of topics when another unit is chosen, and tells which questions fit */
function scope(f) {
  const F = f.elements, topics = () => { const u = F.u.value; $('#tw').hidden = u < 0; F.t.innerHTML = '<option value="">All topics</option>' + (u < 0 ? '' : IX[u].topics.map((t, i) => `<option value="${i}">${t.title}</option>`).join('')); }; topics();
  return {topics, ids: () => POOL().filter(i => { const m = QI[i]; return (F.u.value < 0 || m.u == F.u.value) && (F.t.value === '' || m.t == F.t.value); }), name: () => F.u.value < 0 ? '' : (F.t.value === '' ? IX[F.u.value] : IX[F.u.value].topics[F.t.value]).title};
}
/* the head of the three pages Practice, Quiz and Full length mock */
const modeHead = (on, title, text) => `<header class="ph"><nav class="seg sw" aria-label="Practice, quiz or mock">${[['#/practice', 'Practice'], ['#/practice/quiz', 'Quiz'], ['#/mock', 'Full length mock']].map(([a, n], i) => `<a href="${a}"${i === on ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav><div><h1>${title}</h1><p style="margin-top:12px">${text}</p></div><div class="row">${X ? `<a class="btn pri" href="#/quiz">Go on with your ${X.mock ? 'exam' : 'quiz'}</a>` : ''}${on === 0 && !X && openSet() ? `<a class="btn pri" href="#/solve">Go on with your last set (${plural(S.ids.filter(i => !S.r[i]).length, 'question')} left)</a>` : ''}<a class="btn" href="#/history/quiz">History</a></div></header>`;
const openSet = () => loadS() && S.mode === 'practice' && S.ids.length > 1 && Object.keys(S.r).length > 0 && S.ids.some(i => !S.r[i]) && (S.i < S.ids.length || (S.i = S.ids.findIndex(i => !S.r[i]), keep(), true));
function pPractice(tab, preset, unitId, topicId) {
  /* links from the first versions */
  if (tab === 'short' || tab === 'full') return location.replace('#/practice/quiz/' + (tab === 'full' ? 'full' : 'small'));
  const quiz = tab === 'quiz';
  show(`${modeHead(quiz ? 1 : 0, quiz ? 'Quiz' : 'Practice', quiz ? 'Like the real exam: sections, a clock, a question palette. No answers until you submit.' : 'One question at a time. Submit it and see the solution at once.')}<div id="pq"></div>`, quiz ? 'Quiz' : 'Practice');
  if (!quiz) return practiceSetup($('#pq'));
  const kind = ['chapter', 'weekly', 'full'].includes(preset) ? preset : 'custom', box = $('#pq');
  box.innerHTML = `<nav class="seg kinds" aria-label="Kind of quiz">${[['custom', '#/practice/quiz', 'Custom'], ['chapter', '#/practice/quiz/chapter', 'Chapter test'], ['weekly', '#/practice/quiz/weekly', 'Weekly test'], ['full', '#/practice/quiz/full', 'Full length test'], ['mock', '#/mock', 'Mock: real papers']].map(([k, a, n]) => `<a href="${a}"${k === kind ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav><div></div>`;
  return kind === 'chapter' ? chapterSetup(box.lastChild, unitId, topicId) : kind === 'weekly' ? weeklySetup(box.lastChild) : kind === 'full' ? fullSetup(box.lastChild) : quizSetup(box.lastChild, preset);
}
const NUMBERS = [10, 20, 30, 40, 60];
function practiceSetup(box) {
  const all = POOL(), dueNow = due(), bad = wrong(), py = all.filter(i => QI[i].p), n0 = NUMBERS.includes(prefs.n) ? prefs.n : 20;
  const FROM = {all: ['All questions', () => true], new: ['Not done yet', i => !last[i]], pyq: ['Past exam', i => QI[i].p], bad: ['Still wrong', (s => i => s.has(i))(new Set(bad))]};
  const QUICK = {due: ['Old mistakes', () => dueNow.slice(0, 30)], pyq: ['Past exam questions', () => pick(py, 20)], bad: ['Questions I got wrong', () => pick(bad, 20)], mix: ['20 mixed questions', () => pick(all, 20)]};
  const tile = (k, n, t, s, off) => `<li><button data-k="${k}"${off ? ' disabled' : ''}><b class="num">${n}</b><span>${t}</span><small>${s}</small></button></li>`;
  box.innerHTML = `<ul class="ways">${tile('mix', 20, 'Mixed questions', 'From all units, new ones first')}${tile('due', dueNow.length, 'Old mistakes due today', 'They come back after 1, 3, 7 and 16 days', !dueNow.length)}${tile('bad', bad.length, 'Questions I got wrong', 'Up to 20 of them', !bad.length)}${tile('pyq', py.length, 'Past exam questions', 'A new set of 20 each time')}</ul>
  <section class="sec"><h2>Build your own practice</h2><form id="own">
  <fieldset><legend>Number of questions</legend>${radios('n', NUMBERS.map(x => [x, x]), n0)}</fieldset>
  ${unitPicker()}
  <fieldset><legend>Question type</legend>${radios('k', [['', 'All types'], ['mcq', 'One right (MCQ)'], ['msq', 'One or more right (MSQ)'], ['nat', 'Numerical (NAT)']], prefs.kind)}</fieldset>
  <fieldset><legend>Questions from</legend>${radios('from', Object.entries(FROM).map(([k, v]) => [k, v[0]]), 'all')}</fieldset>
  <fieldset><legend>Timer</legend>${timedBox()}</fieldset>
  <div class="row"><button class="btn pri" id="gs">Start practising</button><span class="mut num" id="ct" role="status"></span></div></form></section>`;
  const f = $('#own'), F = f.elements, where = scope(f), pool = () => where.ids().filter(i => (!F.k.value || QI[i].k === F.k.value) && FROM[F.from.value][1](i));
  const update = () => { const m = pool().length, n = +F.n.value; $('#ct').textContent = !m ? 'No question matches. Change the unit, the type or where they come from.' : m < n ? `Only ${plural(m, 'question')} match${m === 1 ? 'es' : ''}, so the set has ${m}.` : `${m} questions match.`; $('#gs').disabled = !m; };
  wireTimed(f); f.addEventListener('change', e => { if (e.target.name === 'u') where.topics(); update(); }); update();
  $$('[data-k]', box).forEach(b => b.onclick = () => { const [title, ids] = QUICK[b.dataset.k]; start(title, ids(), '#/practice'); });
  f.onsubmit = e => { e.preventDefault(); const n = +F.n.value, ids = pick(pool(), n); savePrefs({n, kind: F.k.value}); start(plural(ids.length, 'question') + (where.name() ? ': ' + where.name() : ''), ids, '#/practice'); };
}
/* ---------- quiz: size and scope, then the instructions, a last check, the exam ---------- */
const SECTIONS = [['mcq', 'Section A', 'Multiple Choice Questions (MCQ)', 'exactly one of the four options is right'], ['msq', 'Section B', 'Multiple Select Questions (MSQ)', 'one or more of the four options are right'], ['nat', 'Section C', 'Numerical Answer Type (NAT)', 'you type a number']];
let draft = null; /* the quiz that is being prepared: {size, name, n, marks, minutes, cells, ids: the pool, scope, whole, timed} */
const hours = m => m < 60 ? `${m} minutes` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
function quizSetup(box, preset) {
  const size0 = Setup.SIZES[preset] ? preset : Setup.SIZES[prefs.size] ? prefs.size : 'small';
  box.innerHTML = `<section class="sec" style="margin-top:0"><h2>Your own quiz</h2><form id="own">
  <fieldset><legend>Size</legend><div class="pick sizes" id="sz"></div></fieldset>
  ${unitPicker()}
  <fieldset><legend>Questions from</legend>${radios('from', [['pyq', 'Past exam papers only'], ['all', 'All questions']], prefs.quizFrom)}</fieldset>
  <fieldset><legend>Timer</legend>${timedBox('quizTimed')}<p class="sm mut">Off: the clock only counts up, there is no time limit and no target.</p></fieldset>
  <div class="row"><button class="btn pri" id="gs">Read the instructions</button><span class="mut num" id="ct" role="status"></span></div></form></section>
  ${tests.length ? `<section class="sec"><h2>Results over the whole syllabus</h2><div class="tw"><table><tr><th>Day</th><th>Size</th><th>Marks</th><th>Share</th><th>Time</th></tr>${tests.slice().reverse().map(t => `<tr class="num"><td>${dayName(key(t.d))}</td><td><a href="#/history/test/${+t.d}">${t.paper ? `Mock: JAM ${+t.paper}` : t.size && Setup.SIZES[t.size] ? Setup.SIZES[t.size].name : t.full ? 'Full length' : 'Small'}</a></td><td>${f1(t.got)} / ${t.max}</td><td>${Math.round(Math.max(0, 100 * t.got / t.max))} %</td><td>${mmss(t.sec)}</td></tr>`).join('')}</table></div></section>` : ''}`;
  const f = $('#own'), F = f.elements, where = scope(f), ids = () => F.from.value === 'pyq' ? pastOf(where.ids()) : where.ids(); let size = size0;
  const plans = () => { const have = count(ids()); return Object.fromEntries(Object.keys(Setup.SIZES).map(k => [k, Setup.quiz(have, k)])); };
  const update = () => {
    const P = plans(); if (!P[size]) size = 'small';
    $('#sz').innerHTML = Object.entries(Setup.SIZES).map(([k, z]) => { const p = P[k]; return `<label><input type="radio" name="size" value="${k}"${k === size ? ' checked' : ''}${p ? '' : ' disabled'}><span><b>${z.name}</b><small>${p ? `${plural(p.n, 'question')}, ${plural(p.marks, 'mark')}${prefs.quizTimed ? `<br>${hours(p.minutes)}` : ''}` : 'Too few questions here'}</small></span></label>`; }).join('');
    $('#gs').disabled = !P[size]; $('#ct').textContent = P[size] ? '' : 'There are no questions in this topic yet.';
  };
  f.addEventListener('change', e => { const t = e.target; if (t.name === 'size') { size = t.value; return; } if (t.name === 'u') where.topics(); if ('timed' in t.dataset) savePrefs({quizTimed: t.checked}); if (t.name === 'from') savePrefs({quizFrom: t.value}); update(); }); update();
  f.onsubmit = e => { e.preventDefault(); const p = plans()[size]; if (!p) return; savePrefs({size}); draft = {...p, ids: ids(), scope: where.name() || 'All units', whole: F.u.value < 0, timed: prefs.quizTimed}; location.hash = '#/instructions'; };
}
/* ---------- chapter, weekly and daily tests: only questions of the real papers ---------- */
/* all past exam questions, for tests that somebody chooses. The few for which the IIT gave marks to everybody cannot be drawn */
const pastOf = ids => ids.filter(i => QI[i].p && !QI[i].x);
/* for the tests of the plan: the questions of papers that it keeps for a mock are left out */
const fromPapers = ids => { const keep = plan ? plan.hold() : null; return ids.filter(i => QI[i].p && !QI[i].x && !(keep && keep.has(i))); };
const topicIds = l => l.flatMap(t => TP[t] ? IX[TP[t].u].topics[TP[t].t].q.map(q => q[0]) : []);
/* n questions from the first list; if it has too few, all of them and the rest from the next lists */
function paperTest(lists, n, every) {
  let ids = [];
  for (const l of lists) {
    const s = new Set(ids), more = [...new Set(every ? pastOf(l) : fromPapers(l))].filter(i => !s.has(i)); if (ids.length + more.length < n) { ids = [...ids, ...more]; continue; }
    if (ids.length) { ids = [...ids, ...pick(more, n - ids.length)]; break; }
    const have = count(more); return {ids: more, cells: Setup.plan(have, n, Setup.suggest(have, n))};
  }
  return {ids, cells: count(ids)};
}
/* opens the instructions of a test. kind: chapter, week or day; ref: unit or day it belongs to */
function openTest({kind, ref, title, scope, lists, n, back, home, every}) {
  const t = paperTest(lists, n, every), k = Setup.sum(t.cells), marks = Object.entries(t.cells).reduce((a, [c, x]) => a + x * +c.slice(3), 0); if (!k) return alert('There are no past exam questions for this yet.');
  draft = {...t, kind, ref, title, name: title, scope, n: k, marks, minutes: Math.ceil(marks * Setup.SECONDS_PER_MARK / 60), back, home, size: 'test', whole: false, timed: true}; location.hash = '#/instructions';
}
/* lessons learnt or practised in the last seven days */
const weekTopics = () => { const from = dayNo(today()) - 6, on = t => dayNo(key(t)) >= from, s = new Set(Object.keys(done).filter(t => TP[t] && on(done[t]))); for (const a of log) if (QI[a[0]] && on(a[1])) s.add(IX[QI[a[0]].u].topics[QI[a[0]].t].id); return [...s]; };
const testLog = () => Object.entries(ticks).filter(([k, v]) => k.startsWith('test:') && v[0] && v[0].k).map(([, v]) => ({...v[0], at: v[1]})).sort((a, b) => b.at - a.at);
const unitsWith = l => [...new Set(l.filter(t => TP[t]).map(t => TP[t].u))].flatMap(u => IX[u].topics.flatMap(t => t.q.map(q => q[0])));
const testTable = (title, l) => l.length ? `<section class="sec"><h2>${title}</h2><div class="tw"><table><tr><th>Day</th><th>Test</th><th>Marks</th><th>Share</th><th>Time</th></tr>${l.map(t => `<tr class="num"><td>${dayName(key(t.at))}</td><td><a href="#/history/test/${+t.at}">${esc(t.t)}</a></td><td>${f1(+t.got)} / ${+t.max}</td><td>${Math.round(Math.max(0, 100 * t.got / t.max))} %</td><td>${mmss(+t.sec)}</td></tr>`).join('')}</table></div></section>` : '';
const TEST_N = [10, 15, 30, 45];
async function chapterSetup(box, unitId, topicId) {
  if (plan) await plan.ready(); const u0 = Math.max(0, IX.findIndex(u => u.id === unitId));
  box.innerHTML = `<section class="sec" style="margin-top:0"><h2>Test one chapter</h2><p class="mut">Every question comes from a real exam paper.</p><form id="own">${unitPicker(u0)}<fieldset><legend>Number of questions</legend>${radios('n', TEST_N.map(x => [x, x]), prefs.testN)}</fieldset><div class="row"><button class="btn pri" id="gs">Read the instructions</button><span class="mut num" id="ct" role="status"></span></div></form></section>${testTable('Your chapter tests', testLog().filter(t => t.k === 'chapter'))}`;
  const f = $('#own'), F = f.elements, where = scope(f); $('#tw legend label').textContent = 'Lesson'; const whole = () => { F.t.options[0].textContent = 'The whole chapter'; }; whole(); if (topicId && TP[topicId] && TP[topicId].u === u0) F.t.value = TP[topicId].t;
  const n = () => Math.min(+F.n.value, pastOf(where.ids()).length), update = () => { const k = n(); $('#gs').disabled = !k; $('#ct').textContent = !k ? 'This lesson has no past exam questions. Take the whole chapter.' : k < +F.n.value ? `Only ${plural(k, 'past exam question')} here, so the test has ${k}.` : `${plural(pastOf(where.ids()).length, 'past exam question')} to draw from`; };
  f.onchange = e => { if (e.target.name === 'u') { where.topics(); whole(); } if (e.target.name === 'n') savePrefs({testN: +F.n.value}); update(); }; update();
  f.onsubmit = e => { e.preventDefault(); const u = IX[F.u.value], one = F.t.value !== ''; openTest({kind: 'chapter', ref: one ? u.topics[F.t.value].id : u.id, title: 'Chapter test: ' + where.name(), scope: one ? `${u.title}, one lesson` : 'The whole chapter', lists: [where.ids()], n: n(), every: true, back: '#/practice/quiz/chapter/' + u.id, home: '#/practice/quiz/chapter/' + u.id}); };
}
async function weeklySetup(box) {
  if (plan) await plan.ready(); const l = weekTopics();
  box.innerHTML = `<section class="sec" style="margin-top:0"><h2>Test your last seven days</h2><p class="mut">Every question comes from a real exam paper.</p>${l.length ? `<p>You worked on ${plural(l.length, 'lesson')}: ${l.slice(0, 12).map(t => `<a href="#/t/${IX[TP[t].u].id}/${t}">${TP[t].title}</a>`).join(', ')}${l.length > 12 ? ` and ${l.length - 12} more` : ''}.</p>` : '<p>You have not worked on a lesson in the last seven days, so the test covers the whole syllabus.</p>'}<form id="own"><fieldset><legend>Number of questions</legend>${radios('n', TEST_N.map(x => [x, x]), prefs.testN)}</fieldset><div class="row"><button class="btn pri" id="gs">Read the instructions</button></div></form></section>${testTable('Your weekly tests', testLog().filter(t => t.k === 'week'))}`;
  const f = $('#own'); f.onsubmit = e => { e.preventDefault(); const n = +f.elements.n.value; savePrefs({testN: n}); openWeek(n, '#/practice/quiz/weekly'); };
}
/* a new paper every time: the pattern of the exam, with random questions of the whole syllabus. The real papers are on the page #/mock */
async function fullSetup(box) {
  if (plan) await plan.ready(); const keep = plan ? plan.hold() : new Set(), fresh = prefs.fresh && keep.size, open = i => !fresh || !keep.has(i), from = {pyq: pastOf(Object.keys(QI)).filter(open), all: POOL().filter(open)}, P = {pyq: Setup.quiz(count(from.pyq), 'full'), all: Setup.quiz(count(from.all), 'full')}, home = '#/practice/quiz/full';
  box.innerHTML = `<section class="sec" style="margin-top:0"><h2>Full length test with random questions</h2><p class="mut">Built like the exam: 60 questions, 100 marks, 3 hours, all units. You get a new set each time. To sit a paper exactly as it was, take a <a href="#/mock">mock</a>.</p><form id="own"><fieldset><legend>Questions from</legend><div class="pick sizes">${[['pyq', 'Past exam questions', 'Mixed from all years'], ['all', 'All questions', 'Past exams and practice']].map(([k, t, s]) => `<label><input type="radio" name="ff" value="${k}"${k === (P[prefs.fullFrom] ? prefs.fullFrom : 'all') ? ' checked' : ''}${P[k] ? '' : ' disabled'}><span><b>${t}</b><small>${s}<br>${P[k] ? `${from[k].length} questions` : 'Too few questions left'}</small></span></label>`).join('')}</div></fieldset>${keep.size ? `<label class="chk"><input type="checkbox" id="fr"${fresh ? ' checked' : ''}><span>Leave out the papers my plan keeps for mocks (${keep.size} questions)</span></label>` : ''}<div class="row"><button class="btn pri" id="gs">Read the instructions</button></div></form></section>${testTable('Your full length tests', testLog().filter(t => t.k === 'full'))}`;
  const f = $('#own'); if ($('#fr')) $('#fr').onchange = e => { savePrefs({fresh: e.target.checked, fullFrom: f.elements.ff.value}); fullSetup(box).then(() => $('#fr').focus()); };
  f.onsubmit = e => { e.preventDefault(); const k = f.elements.ff.value; if (!P[k]) return; savePrefs({fullFrom: k}); const title = 'Full length test: ' + (k === 'pyq' ? 'past exam questions' : 'all questions'); draft = {...P[k], ids: from[k], kind: 'full', ref: k, title, name: 'Full length test', scope: 'All units', back: home, home, whole: false, timed: true}; location.hash = '#/instructions'; };
}
const openWeek = (n, back) => { const l = weekTopics(); openTest({kind: 'week', ref: today(), title: 'Weekly test', scope: l.length ? 'What you did in the last seven days' : 'The whole syllabus', lists: [topicIds(l), unitsWith(l), Object.keys(QI)], n, back, home: back}); };
/* ---------- full length mocks: the real papers ---------- */
async function pMock() {
  if (!PAPERS) await script('data/papers.js');
  const N = PAPERS.length, best = y => tests.filter(t => t.paper === y), list = PAPERS.map(([y, ids], i) => ({y, ids, no: i + 1, runs: best(y)}));
  /* what each paper asked: one piece per unit, as wide as its marks */
  const mix = ids => { const m = IX.map(() => 0); ids.forEach(i => { m[QI[i].u] += QI[i].m; }); return `<div class="mix" role="img" aria-label="${IX.map((u, i) => `${u.title} ${m[i]} marks`).join(', ')}">${m.map((x, i) => `<i style="--u:${col(i)};flex:${x}" title="${IX[i].title}: ${x} marks"></i>`).join('')}</div>`; };
  show(`${modeHead(2, 'Full length mock', 'The real JAM papers, question by question, under exam conditions: 60 questions, 100 marks, 3 hours, full screen.')}
  <section><div class="sech"><h2 style="margin:0">${N} papers</h2></div><ul class="key" aria-label="Units">${IX.map((u, i) => `<li><i class="dot" style="--u:${col(i)}"></i>${u.title}</li>`).join('')}</ul><ul class="mocks">${list.map(m => { const t = m.runs.slice().sort((a, b) => b.got - a.got)[0]; return `<li><b class="yr">${m.y}</b>${mix(m.ids)}<b class="big">Full length mock ${m.no}</b><small>JAM ${m.y} question paper<br>${t ? `Best: ${f1(t.got)} of ${t.max} marks, ${plural(m.runs.length, 'attempt')}` : 'Not taken yet'}</small><div class="row"><button class="btn pri" data-y="${m.y}">Take the exam</button><button class="btn" data-pr="${m.y}">Practise it</button></div></li>`; }).join('')}</ul><p class="mut" style="margin-top:24px">The bar shows how the marks of the paper are spread over the units. “Practise it” opens the same questions without exam conditions and shows the solution after each one. Do the exam first: a paper is only new once.</p></section>`, 'Full length mock');
  $$('[data-y]').forEach(b => b.onclick = () => { const m = list.find(z => z.y === +b.dataset.y), marks = m.ids.reduce((a, i) => a + QI[i].m, 0); draft = {mock: m.y, size: 'full', name: `Full length mock ${m.no}`, scope: `JAM ${m.y} question paper`, n: m.ids.length, marks, minutes: 180, cells: count(m.ids), ids: m.ids, whole: true, timed: true}; location.hash = '#/instructions'; });
  $$('[data-pr]').forEach(b => b.onclick = () => { const m = list.find(z => z.y === +b.dataset.pr); start(`JAM ${m.y} question paper`, m.ids, '#/mock'); });
}
const mark = {non: ['Not visited', 'You have not opened the question yet'], no: ['Not answered', 'You opened it, but no answer is saved'], on: ['Answered', 'Your answer is saved'], an: ['Marked for review', 'No answer is saved'], both: ['Answered and marked for review', 'The saved answer <b>counts</b>']};
const third = m => m === 1 ? '⅓' : '⅔';
const lockRules = () => `<h2>Exam conditions</h2><ol><li>The paper opens in <b>full screen</b>. The rest of the site is closed until you submit.</li><li>Leaving full screen, opening another tab or another window is an exit. You get <b>${Lock.LIMIT} warnings</b>, then the next exit <b>submits your paper</b>.</li><li>Copying, the right mouse button and the keyboard are switched off. Numbers are entered with the keypad on the screen.</li><li>The time for each question is measured, but you see it only in the result.</li></ol>`;
function instructions(x) {
  const have = SECTIONS.map(s => [s, [1, 2].map(m => [m, x.cells[s[0] + m] || 0]).filter(c => c[1])]).filter(s => s[1].length);
  return `<h2>General</h2><ol><li>The ${x.mock ? 'paper' : x.kind ? 'test' : 'quiz'} has <b>${plural(x.n, 'question')}</b> for <b>${plural(x.marks, 'mark')}</b>${x.timed ? ` and lasts <b>${hours(x.minutes)}</b>` : ', without a time limit'}.</li>
  <li>${x.timed ? 'The clock at the top shows the time left. At zero the quiz is <b>submitted by itself</b>. It keeps running when you close the page.' : 'The clock at the top counts up. You end the quiz yourself.'}</li><li>Answers, marks and solutions appear only after you press <b>Submit</b>.</li><li>An on-screen <b>scientific calculator</b> is at the top. In the exam you may not bring your own. Take paper for rough work.</li></ol>${x.mock ? lockRules() : ''}
  <h2>Marks</h2><div class="tw"><table><tr><th>Section</th><th>Questions</th><th>Right answer</th><th>Wrong answer</th></tr>${have.map(([[k, name, long, what], c]) => `<tr><td><b>${name}</b><br><span class="sm">${long}: ${what}</span></td><td>${c.map(([m, n]) => `${n} with ${plural(m, 'mark')}`).join('<br>')}</td><td>${c.map(([m]) => '+' + m).join('<br>')}</td><td>${k === 'mcq' ? c.map(([m]) => '−' + third(m)).join('<br>') : '0'}</td></tr>`).join('')}</table></div><p>In Section B there are no part marks: you need all right options and no wrong one. A question without an answer gives 0.</p>
  <h2>Answering</h2><ol><li><b>Save & Next</b> saves your answer and opens the next question. <b>An answer that is not saved does not count.</b></li><li><b>Mark for Review & Next</b> saves it too and marks the question, so that you find it again.</li><li><b>Clear Response</b> removes your answer.</li><li>Numbers are typed with the keypad on the screen.</li><li>With the question palette you can jump to any question. Jumping does <b>not</b> save the answer of the question you leave.</li></ol>
  <h2>Question palette</h2><ul class="legend">${Object.entries(mark).map(([k, [t, d]]) => `<li><i class="pb ${k}">1</i><span><b>${t}</b><br>${d}</span></li>`).join('')}</ul>`;
}
function pInstructions() {
  if (!draft) return location.replace('#/practice/quiz'); document.body.classList.add('focus'); const x = draft;
  show(`<div class="q rules"><a class="crumb" href="${x.mock ? '#/mock' : x.back || '#/practice/quiz'}">← ${x.mock ? 'All mocks' : x.kind ? 'Back' : 'Change the quiz'}</a><h1>Instructions</h1><p class="mut">${x.mock ? `${x.name}: ${x.scope}` : x.kind ? `${x.title}. ${x.scope}` : `${x.name} quiz, ${x.scope}`}. Please read this first.</p>${instructions(x)}<label class="chk agree"><input type="checkbox" id="ok"><span>I have read and understood the instructions.</span></label><div class="row"><button class="btn pri" id="gs" disabled>I am ready to begin</button></div></div>`, 'Instructions');
  $('#ok').onchange = e => { $('#gs').disabled = !e.target.checked; };
  $('#gs').onclick = async () => {
    const rows = [[x.mock ? 'Paper' : x.kind ? 'Test' : 'Size', x.name], [x.mock ? 'Questions from' : 'Syllabus', x.scope], ['Questions', `${x.n}: ${Setup.kindsOf(x.cells).map(([k, n]) => `${n} ${k.toUpperCase()}`).join(', ')}`], ['Marks', x.marks], ['Time limit', x.timed ? hours(x.minutes) : 'none'], x.mock ? ['Conditions', `full screen, ${Lock.LIMIT} warnings`] : ['Target time per question', x.timed ? 'shown' : 'not shown']];
    const go = await ask({title: 'Is everything right?', html: `<table>${rows.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</table>${X ? '<p class="res b">Another quiz is still running. It will be thrown away.</p>' : ''}<p>${x.timed ? 'The clock starts as soon as you begin.' : 'You can take as long as you like.'}</p>`, yes: x.mock ? 'Start the exam' : x.kind ? 'Start the test' : 'Start the quiz', no: 'Go back'});
    if (!go) return; if (x.mock) await Lock.enter(); startQuiz(x);
  };
}
/* Running quiz X: {title, ids, i: position, a: {id: saved answer}, t: {id: seconds}, mark: {id: 1}, seen: {id: 1}, timed, size, whole, start, end: only with a time limit} */
let X = load(PF + 'x', null), handing = false;
/* a quiz that was started with an older version */
if (X && !X.seen) { const full = X.full || X.paper === 'full', whole = X.paper !== null; X = {...X, title: X.title || (full ? 'Full length' : 'Small'), timed: X.timed !== false, size: full ? 'full' : 'small', whole, start: X.start || X.end - (full ? 180 : 45) * 6e4, seen: Object.fromEntries(Object.keys(X.t).map(i => [i, 1]))}; }
function startQuiz(x) {
  const order = SECTIONS.map(s => s[0]), ids = x.mock ? x.ids : pickPlan(x.ids, x.cells).sort((a, b) => order.indexOf(QI[a].k) - order.indexOf(QI[b].k) || QI[a].m - QI[b].m), now = Date.now();
  X = {...(x.mock ? {mock: x.mock, exits: 0} : {}), ...(x.kind ? {kind: x.kind, ref: x.ref, home: x.home} : {}), title: x.kind ? x.title : x.mock ? `${x.name}: ${x.scope}` : `${x.name} quiz${x.whole ? '' : ': ' + x.scope}`, ids, i: 0, a: {}, t: {}, mark: {}, seen: {}, timed: x.timed, size: x.size, whole: x.whole, start: now, end: x.timed ? now + x.minutes * 6e4 : null};
  draft = null; save(PF + 'x', X); remember(ids); location.replace('#/quiz');
}
const stateOf = id => X.a[id] ? (X.mark[id] ? 'both' : 'on') : X.mark[id] ? 'an' : X.seen[id] ? 'no' : 'non';
const states = ids => ids.reduce((r, i) => { r[stateOf(i)]++; return r; }, {non: 0, no: 0, on: 0, an: 0, both: 0});
const keypad = `<div class="pad" aria-label="Keypad">${['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '.', '−'].map(k => `<button type="button" data-p="${k}">${k}</button>`).join('')}<button type="button" data-p="back" class="w">Backspace</button></div>`;
async function pQuiz() {
  if (!X) return location.replace('#/practice/quiz');
  document.body.classList.add('focus', 'exam-on'); const id = X.ids[X.i], q = await getQ(id); if (!X) return;
  if (!q) { X.ids.splice(X.i, 1); X.i = Math.max(0, Math.min(X.i, X.ids.length - 1)); if (!X.ids.length) { X = null; localStorage.removeItem(PF + 'x'); } return pQuiz(); }
  if (X.mock) Lock.on({count: () => { X.exits = (X.exits || 0) + 1; save(PF + 'x', X); return X.exits; }, left: () => hand()});
  /* numbers are typed, as in the exam; only an answer from an older version may be an option */
  const saved = X.a[id], typed = q.kind === 'nat' && !(saved && typeof saved[0] === 'number'), tar = targetOf(q.m), order = orderOf(X, q), n = X.ids.length, parts = SECTIONS.map(([k, name, long]) => ({k, name, long, at: X.ids.map((x, i) => i).filter(i => QI[X.ids[i]] && QI[X.ids[i]].k === k)})).filter(p => p.at.length), part = parts.find(p => p.k === q.kind) || parts[0], c = states(X.ids);
  X.seen[id] = 1; save(PF + 'x', X);
  show(`<div class="xbar"><h1>${esc(X.title)}</h1><button class="btn" id="cal">Calculator</button><button class="btn" id="inf">Instructions</button><span class="clock" role="timer"><small>${X.end ? 'Time left' : 'Time'}</small><span id="ck"></span></span></div>
  <nav class="seg xsec" aria-label="Sections">${parts.map(p => `<button data-i="${p.at[0]}"${p === part ? ' aria-current="true"' : ''}>${p.name}: ${p.k.toUpperCase()}</button>`).join('')}</nav>
  <div class="xm"><div class="q ${q.kind}"><div class="qh"><b>Question ${X.i + 1}</b><span class="tag">${part.long}</span><span class="tag">Marks +${q.m}, ${q.kind === 'mcq' ? '−' + third(q.m) : '0'}</span><span class="tag num" id="ct"${X.mock ? ' hidden' : ''}></span>${X.mock ? '' : targetSwitch(X.timed)}</div>${qBody(q)}<form id="f">${optHtml(q, saved, false, typed, order)}${typed ? keypad : ''}</form><p class="sm mut" id="un" role="status"></p>
  <div class="qnav"><button class="btn pri" id="nx">Save & Next</button><button class="btn" id="mk">Mark for Review & Next</button><button class="btn" id="cl">Clear Response</button><button class="btn" id="pv" ${X.i ? '' : 'disabled'}>Previous</button></div></div>
  <aside class="xp"><ul class="legend">${Object.entries(mark).map(([k, [t]]) => `<li><i class="pb ${k}">${c[k]}</i><span>${t}</span></li>`).join('')}</ul>${parts.map(p => `<b class="xh">${p.name}</b><div class="pal">${p.at.map(i => `<button class="pb ${stateOf(X.ids[i])}" data-i="${i}"${i === X.i ? ' aria-current="true"' : ''} aria-label="Question ${i + 1}, ${mark[stateOf(X.ids[i])][0].toLowerCase()}">${i + 1}</button>`).join('')}</div>`).join('')}<button class="btn pri" id="hd">Submit</button></aside></div>`, 'Quiz');
  mountQ(main, q); if (X.mock && typed) { const i = $('.typed input'); i.readOnly = true; i.inputMode = 'none'; }
  const f = $('#f'), same = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null), changed = () => { $('#un').textContent = X && !same(read(main, q, typed), X.a[id]) ? 'Not saved yet. Press “Save & Next”.' : ''; };
  const go = i => { X.i = i; save(PF + 'x', X); pQuiz(); scrollTo(0, 0); }, next = () => go((X.i + 1) % n);
  const store = () => { const s = read(main, q, typed); if (typed && !s && $('.typed input').value.trim()) { $('#un').textContent = 'This is not a number.'; return false; } if (s) X.a[id] = s; else delete X.a[id]; return true; };
  f.oninput = changed; f.onsubmit = e => { e.preventDefault(); $('#nx').click(); };
  $('#nx').onclick = () => { if (store()) { delete X.mark[id]; next(); } }; $('#mk').onclick = () => { if (store()) { X.mark[id] = 1; next(); } }; $('#cl').onclick = () => { delete X.a[id]; go(X.i); }; $('#pv').onclick = () => go(X.i - 1);
  $$('.pal button, .xsec button').forEach(b => b.onclick = () => go(+b.dataset.i));
  $$('[data-p]').forEach(b => b.onclick = () => { const i = $('.typed input'), k = b.dataset.p, v = i.value; i.value = k === 'back' ? v.slice(0, -1) : k === '−' ? (/^[-−]/.test(v) ? v.slice(1) : '−' + v) : k === '.' && v.includes('.') ? v : v + k; changed(); });
  $('#cal').onclick = Calc.toggle; wireTarget(() => { X.timed = !X.timed; save(PF + 'x', X); up(); return X.timed; });
  $('#inf').onclick = () => { const l = X.ids.filter(i => QI[i]); ask({title: 'Instructions', html: `<div class="rules">${instructions({n: l.length, marks: l.reduce((a, i) => a + QI[i].m, 0), minutes: X.end ? Math.round((X.end - X.start) / 6e4) : 0, timed: !!X.end, cells: count(l), mock: X.mock})}</div>`, yes: 'Back to the quiz', no: 'Close'}); };
  $('#hd').onclick = async () => {
    const rows = parts.map(p => [p.name, p.at.length, states(p.at.map(i => X.ids[i]))]);
    const yes = await ask({title: X.mock ? 'Submit the paper?' : X.kind ? 'Submit the test?' : 'Submit the quiz?', html: `<div class="tw"><table><tr><th></th><th>Questions</th><th>Answered</th><th>Not answered</th><th>Marked</th><th>Not visited</th></tr>${rows.map(([t, k, s]) => `<tr class="num"><td>${t}</td><td>${k}</td><td>${s.on + s.both}</td><td>${s.no}</td><td>${s.an + s.both}</td><td>${s.non}</td></tr>`).join('')}</table></div>${same(read(main, q, typed), X.a[id]) ? '' : '<p class="res b">The answer on the screen is not saved, so it will not count.</p>'}<p>After this you cannot change anything.</p>`, yes: 'Submit', no: X.mock ? 'Go on with the exam' : 'Go on with the quiz'});
    if (yes) hand();
  };
  clearInterval(tick); let a = performance.now(); const here = $('.xm'), ck = $('#ck'), ct = $('#ct');
  const up = () => {
    if (!X || !here.isConnected) return clearInterval(tick);
    const now = performance.now(), left = X.end ? (X.end - Date.now()) / 1000 : Infinity; if (!document.hidden) X.t[id] = (X.t[id] || 0) + Math.min(2, (now - a) / 1000); a = now;
    const own = X.t[id] || 0; ck.textContent = mmss(X.end ? Math.max(0, left) : Object.values(X.t).reduce((x, y) => x + y, 0)); ct.textContent = mmss(own) + (X.timed ? ` of ${mmss(tar)}` : ''); ck.parentNode.classList.toggle('late', left < 300);
    if (left <= 0) hand();
  }; tick = setInterval(up, 500); up();
}
async function hand() {
  clearInterval(tick); if (!X || handing) return; handing = true;
  try {
    const x = X, qs = (await Promise.all(x.ids.map(getQ))).filter(Boolean), at = Date.now(), r = {};
    for (const q of qs) if (x.a[q.id]) r[q.id] = record(q, x.a[q.id], {at, sec: Math.round(x.t[q.id] || 0), source: 'practice_quiz', mode: 'quiz', timed: x.timed, order: (x.o || {})[q.id]});
    X = null; Lock.off(); localStorage.removeItem(PF + 'x'); save(PF + 'log', log); $$('dialog.ask').forEach(d => d.remove());
    /* the list of questions of every quiz, so that its result can be opened again with the questions left out; the answers themselves are in the log */
    { const o = {}; for (const q of qs) if (!r[q.id] && x.o && x.o[q.id]) o[q.id] = x.o[q.id]; ticks['quiz:' + at] = [{t: x.title, ids: qs.map(q => q.id), o, sec: Math.round((x.end ? Math.min(x.end, at) : at) / 1000 - x.start / 1000), timed: x.timed ? 1 : 0}, at]; save(PF + 'ticks', ticks); }
    /* chapter, weekly and daily tests are kept in the ticks: synced, and never overwritten because the time is in the name */
    if (x.kind) { const l = Object.values(r); ticks['test:' + at] = [{k: x.kind, r: x.ref, t: x.title, got: +l.reduce((a, y) => a + y.got, 0).toFixed(3), max: qs.reduce((a, q) => a + q.m, 0), ok: l.filter(y => y.ok).length, n: qs.length, sec: Math.round((x.end ? Math.min(x.end, at) - x.start : at - x.start) / 1000)}, at]; save(PF + 'ticks', ticks); }
    /* only quizzes over the whole syllabus go into the list of results; every quiz is in the history */
    if (x.whole) { const l = Object.values(r), used = x.end ? Math.min(x.end - x.start, at - x.start) / 1000 : Object.values(x.t).reduce((a, b) => a + b, 0); tests.push({d: at, full: x.size === 'full', size: x.size, ...(x.mock ? {paper: x.mock, exits: x.exits || 0} : {}), got: l.reduce((a, y) => a + y.got, 0), max: qs.reduce((a, q) => a + q.m, 0), ok: l.filter(y => y.ok).length, n: l.length, sec: used}); save(PF + 'tests', tests); }
    S = {title: x.title, ids: qs.map(q => q.id), back: '#/result', ...(x.mock ? {mock: x.mock, exits: x.exits || 0} : {}), i: 0, t: {}, r, o: x.o || {}, home: x.home, at, source: 'practice_quiz', mode: 'quiz', timed: x.timed}; keep(); location.replace('#/result');
  } finally { handing = false; }
}
/* ---------- other pages ---------- */
function pStats() { const s = stat(null, log.slice(-150)); show(`<header class="ph"><h1>My progress</h1><a class="btn" href="#/history">History of all my answers (${log.length})</a></header>${s.n >= 20 ? `<p class="lead">In your last ${s.n} answers you scored <b>${Math.round(s.pc)} %</b> of the marks. In a 100-mark paper that would be about <b>${Math.round(s.pc)} marks</b> if you answered everything at this level.</p>` : ''}<section id="an"><h2 class="skip">Results</h2></section><h2>Units</h2><div class="tt">${IX.map((u, i) => { const s = stat(u.topics.flatMap(t => t.q.map(q => q[0]))), v = verdictOf(s); return `<a href="#/u/${u.id}" style="--u:${col(i)}"><span>${u.title}</span><span class="bar"><i style="width:${s.pc}%"></i></span><b>${s.n ? Math.round(s.pc) + ' %' : '–'}</b><span class="st ${v[0]}">${v[1]}</span></a>`; }).join('')}</div>`, 'My progress'); analytics($('#an'), null, IX.flatMap((u, i) => u.topics.map(t => [t, i])), 'var(--s1)'); }
async function pForm(uid) {
  const i = Math.max(0, IX.findIndex(u => u.id === uid)), u = await unit(i), n = u.topics.reduce((a, t) => a + t.formulas.length, 0);
  show(`<div style="${uv(i)}"><header class="poster th">${ART(i)}<div><h1>Formula sheet</h1><p>${u.title}: ${n} formulas, each with its own derivation</p></div></header>
  <nav class="chips" aria-label="Units">${IX.map((x, k) => `<a href="#/formulas/${x.id}" style="${uv(k)}"${k === i ? ' aria-current="page"' : ''}>${x.title}</a>`).join('')}</nav>
  <div class="sheet"><nav class="idx" aria-label="Topics of this unit"><b>Topics</b><ol>${u.topics.map((t, k) => `<li><button data-to="${k}"><i class="num">${k + 1}</i><span>${t.title}</span></button></li>`).join('')}</ol></nav>
  <div><div class="tool"><input id="ff" type="search" placeholder="Filter these formulas by name" aria-label="Filter these formulas by name" autocomplete="off"><button class="btn" id="hd">Hide the formulas and test yourself</button></div>
  <div class="fml">${u.topics.map((t, k) => `<section data-s="${k}"><h2><a href="#/t/${u.id}/${t.id}">${t.title}</a></h2><div class="fg">${t.formulas.map((f, j) => fmlRow(t, u.id, f, j)).join('')}</div></section>`).join('')}<p class="empty" id="fn" hidden>No formula has this name. Try a shorter word, or another unit.</p></div></div></div></div>`, 'Formula sheet');
  const f = $('.fml'), ch = $('.chips [aria-current]'); ch.parentNode.scrollLeft = ch.offsetLeft - 20; hideBtn($('#hd'), f); fmlClicks(f, u); fit(f); $$('[data-to]').forEach(b => b.onclick = () => $(`[data-s="${b.dataset.to}"]`, f).scrollIntoView({block: 'start'}));
  $('#ff').oninput = e => { const w = e.target.value.toLowerCase().split(/\s+/).filter(Boolean); let any = 0; $$('section[data-s]', f).forEach(x => { const t = u.topics[x.dataset.s]; let m = 0; $$('.fr', x).forEach((r, j) => { const s = (t.formulas[j][0] + ' ' + t.title).toLowerCase(), ok = w.every(y => s.includes(y)); r.hidden = !ok; m += ok; }); x.hidden = !m; any += m; }); $('#fn').hidden = any > 0; };
}
/* ---------- sync: the box in the settings and the line in the footer ---------- */
const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };
/* the line on the pages of the plan: is this plan kept in an account? */
function planSync() {
  const b = $('#psync'); if (!b) return; const i = sync.info(); b.hidden = !sync.on; if (!sync.on) return;
  b.innerHTML = i.user ? `<span>${i.state === 'busy' ? 'Saving your plan to your account…' : i.error ? esc(i.error) : i.own?.at ? `Your plan is saved in your account, ${esc(i.user.email)}. Last sync: ${ago(i.own.at)}.` : 'Your plan will be saved in your account.'}</span>${i.state === 'busy' ? '' : '<button class="lnk" id="psn">Sync now</button>'}` : `<span>${i.error ? esc(i.error) : 'This plan is only on this device.'}</span><a href="#/settings">Sign in to have it on all your devices</a>`;
  if ($('#psn')) $('#psn').onclick = () => sync.run();
}
function syncBox() {
  planSync();
  const i = sync.info(), own = i.own, line = i.state === 'busy' ? 'Syncing…' : i.error ? i.error : own?.at ? 'Synced ' + ago(own.at) + '.' : 'Not synced yet.', f = $('#foot p'), b = $('#sync');
  if (f) f.innerHTML = sync.on && i.user ? `${esc(i.user.email)}: ${esc(line)}` : sync.on ? `Your progress is kept only on this device. <a href="#/settings">Sign in to sync it</a>.` : 'Your progress is kept only on this device. Save a copy in Settings.';
  if (!b) return; const mode = sync.secret ? 'secret' : !sync.on ? 'off' : i.pending ? 'mixed' : i.user ? 'in' : 'out';
  if (b.dataset.m === mode) { const s = $('#sst'); if (s) s.textContent = mode === 'out' ? i.error : line; return; } b.dataset.m = mode;
  const act = (sel, fn) => { const x = $(sel, b); x.onclick = async () => { x.disabled = true; $('#serr').textContent = ''; try { await fn(); } catch (e) { const s = $('#serr'); if (s) s.textContent = e.message; } x.disabled = false; }; };
  if (mode === 'secret') b.innerHTML = '<p><b>Sync is blocked.</b> The key in <code>js/config.js</code> is a secret key. Everybody could read all data with it. Delete it in Supabase and use the publishable key.</p>';
  else if (mode === 'off') b.innerHTML = '<p>Not switched on for this website yet. The owner finds the steps in the README, under “Sync between devices”. Until then use the backup file below.</p>';
  else if (mode === 'mixed') { const n = i.own.n, more = log.length - n; b.innerHTML = `<p><b>This device still holds the progress of ${esc(i.own.email)}.</b> To keep both apart, it has to be removed here before ${esc(i.pending.email)} can sign in.</p><p>${more > 0 || !i.own.at ? `<b>${more > 0 ? more + ' answers' : 'Some data'} may not be online yet.</b> To keep them, cancel, sign in as ${esc(i.own.email)} and sync first.` : 'All its answers were stored online ' + ago(i.own.at) + '.'}</p><div class="row"><button class="btn pri" id="sca">Cancel</button><button class="btn" id="sto">Remove it here and continue</button></div><p id="serr" role="alert"></p>`; act('#sca', () => sync.cancel()); act('#sto', () => sync.takeOver()); }
  else if (mode === 'in') {
    b.innerHTML = `<p>Signed in as <b>${esc(i.user.email)}</b>. <span id="sst" role="status"></span></p><p>Answers, finished lessons, tests, the exam date${plan ? ', the plan' : ''} and the way you answer numerical questions are the same on all your devices. A test that is still running and the colours stay on each device.</p><div class="row"><button class="btn pri" id="snow">Sync now</button><button class="btn" id="sout">Sign out</button><button class="btn" id="swipe">Sign out and empty this device</button></div><p class="sm mut">Use the last button on a computer that is not yours.</p><details><summary>Change the password</summary><form id="spw" class="fields" style="margin:14px 0"><label>New password<input type="password" name="p" minlength="8" autocomplete="new-password" required></label><div class="row"><button class="btn">Change</button></div></form></details><p id="serr" role="alert"></p>`; $('#sst').textContent = line;
    act('#snow', () => sync.run()); act('#sout', () => sync.signOut(false)); act('#swipe', () => sync.signOut(true));
    $('#spw').onsubmit = async e => { e.preventDefault(); const m = $('#serr'); try { await sync.password(e.target.p.value); e.target.reset(); m.textContent = 'The password is changed.'; } catch (x) { m.textContent = x.message; } };
  } else {
    b.innerHTML = `<p>With an account your progress is the same on phone and computer. Answers already on this device are added to your account. Only you and the owner of this website can see them.</p><p id="sst" role="status"></p><form id="sin"><div class="fields"><label>Email<input type="email" name="e" autocomplete="username" required></label><label>Password (8 or more characters)<input type="password" name="p" minlength="8" autocomplete="current-password" required></label></div><div class="row" style="margin-top:14px"><button class="btn pri" value="in">Sign in</button><button class="btn" value="up">Create account</button></div></form><p id="serr" role="alert"></p><p class="sm mut">For a new account: a small letter, a capital letter, a number and a symbol such as ! or #. Take a password that you use nowhere else. Forgotten? The owner of this website can set a new one.</p>`; $('#sst').textContent = i.error;
    $('#sin').onsubmit = async e => { e.preventDefault(); const f = e.target, up = e.submitter?.value === 'up', bs = $$('button', f), m = $('#serr'); bs.forEach(x => x.disabled = true); m.textContent = 'One moment…'; try { await sync[up ? 'signUp' : 'signIn'](f.e.value.trim(), f.p.value); m.textContent = ''; } catch (x) { m.textContent = x.message; } bs.forEach(x => x.disabled = false); };
  }
}
function pSet() { show(`<h1>Settings and backup</h1><div class="fields" style="margin:20px 0"><label>Colours<select id="th"><option value="auto">Like the device</option><option value="light">Light</option><option value="dark">Dark</option></select></label><label>Numerical questions in practice (a quiz always asks for the number)<select id="na"><option value="options">Choose from four numbers</option><option value="type">Type the number, like in the real exam</option></select></label>${plan ? plan.fields() : ''}</div><h2>Sync between devices</h2><div id="sync"></div><h2>Backup</h2><p>Every answer is kept in this browser, in two places, and stays there when the website is updated. Without sync it is not on any server. Clearing the browser data deletes it, and an iPhone may clear a website that is not on the home screen and was not opened for a week. So save a file now and then. Load it on another phone or computer to go on there: the answers are added, nothing is replaced.</p><div class="row"><button class="btn pri" id="ex1">Save my progress to a file</button><label class="btn">Load a file<input type="file" id="im" accept=".json,application/json" hidden></label></div><p id="ms" role="status"></p><h2>Put it on the home screen</h2><p>Android (Chrome): menu ⋮, then “Install app” or “Add to Home screen”. iPhone (Safari): Share, then “Add to Home Screen”. After the first visit it also works without internet.</p>`, 'Settings');
  syncBox(); $('#th').value = set.theme; $('#na').value = set.nat; const w = (i, k, f = x => x) => $(i).onchange = e => { if (!e.target.value) return; set[k] = f(e.target.value); save(PF + 'set', set); if (k === 'theme') theme(); $('#ms').textContent = 'Saved.'; }; w('#th', 'theme'); w('#na', 'nat'); if (plan) plan.wire(w);
  $('#ex1').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({app: 'jam-physics', log, done, off, tests, rv, ticks, set})], {type: 'application/json'})); a.download = `jam-progress-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3); set.bk = [Date.now(), log.length]; save(PF + 'set', set); };
  $('#im').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); if (j.app !== 'jam-physics' || !Array.isArray(j.log)) throw 0; const n = log.length; mergeIn(j); relast(); frame(); $('#ms').textContent = `Loaded: ${log.length - n} new answers added.`; } catch (x) { $('#ms').textContent = 'This file is not a JAM Physics backup.'; } };
}
/* ---------- history: every answer ever given ---------- */
const clean = s => s.replace(/<[^>]*>/g, '');
const HTABS = {all: ['All', '#/history', () => true], lessons: ['Lessons', '#/history/lessons', x => x.source === 'lesson'], quiz: ['Practice / Quiz', '#/history/quiz', x => x.source === 'practice_quiz']};
const sourceName = x => !x.source ? 'Earlier version' : Attempts.SOURCES[x.source] + (x.source === 'practice_quiz' && x.mode ? ` (${Attempts.MODES[x.mode].toLowerCase()})` : '');
/* the answer as the user gave it: letters for options, or the number typed */
/* old entries do not say if "2" was typed or was the third option: take the option unless that contradicts the result */
const wasTyped = (x, q) => x.typed ?? (!/^[0-3]+$/.test(x.answer) || (!!q && q.kind === 'nat' && q.ok.includes(+x.answer) !== !!x.ok));
function answerText(x, q) {
  const typed = wasTyped(x, q);
  return typed ? esc(x.answer) : [...x.answer].map(i => q && q.o[i] !== undefined ? Options.letter(q, +i, x.order) : 'ABCD'[i] || '').sort().join(', ');
}
function weekTable(list) {
  const wk = {}; for (const x of list) { const m = QI[x.id]; if (!m) continue; const n = dayNo(key(x.at)), k = n - (n + 3) % 7, w = wk[k] ||= {n: 0, got: 0, max: 0, sec: 0, d: new Set()}; w.n++; w.got += x.marks; w.max += m.m; w.sec += Math.min(x.sec, 1200); w.d.add(n); }
  const from = k => dayName(new Date(k * 864e5).toISOString().slice(0, 10));
  return `<div class="tw"><table><tr><th>Week from</th><th>Days</th><th>Questions</th><th>Marks</th><th>Share</th><th>Per question</th></tr>${Object.entries(wk).sort((a, b) => b[0] - a[0]).map(([k, w]) => `<tr class="num"><td>${from(+k)}</td><td>${w.d.size}</td><td>${w.n}</td><td>${f1(w.got)} / ${w.max}</td><td>${Math.round(Math.max(0, 100 * w.got / w.max))} %</td><td>${mmss(w.sec / w.n)}</td></tr>`).join('')}</table></div>`;
}
function historySummary(list) {
  const n = list.length, M = marksSum(list), sec = list.reduce((a, x) => a + Math.min(x.sec, 1200), 0), per = {}, timed = list.filter(x => x.target); for (const x of list) per[x.id] = (per[x.id] || 0) + 1;
  const again = Object.values(per).filter(x => x > 1).length;
  return `<div class="tiles"><div class="tile"><b>${n}</b><span>answers to ${Object.keys(per).length} question${Object.keys(per).length === 1 ? '' : 's'}</span></div><div class="tile"><b>${f1(M.got)} / ${M.max}</b><span>marks${M.max ? `, ${Math.round(Math.max(0, 100 * M.got / M.max))} %` : ''}</span></div><div class="tile"><b>${mmss(sec / n)}</b><span>per question</span></div><div class="tile"><b>${again}</b><span>question${again === 1 ? '' : 's'} solved more than once</span></div></div>${timed.length ? `<h2>Against the target time</h2><p class="mut">${timed.length} of these answers were given in timed mode.</p>${gyr(timed)}` : ''}`;
}
/* the filters stay as they were when you come back from a question */
let hist = {v: 'list', u: '', r: '', m: ''};
const hour = t => { const c = new Date(t); return `${c.getHours()}:${String(c.getMinutes()).padStart(2, '0')}`; };
const resultOf = x => `<span class="res ${Attempts.grade(x)}">${markLabel(x)}</span> · ${mmss(x.sec)}${x.target ? ' of ' + mmss(x.target) : ''}`;
const progress = l => `<span class="prog" role="img" aria-label="${l.map(marksText).join(', ')}">${l.map(x => `<i class="${Attempts.grade(x)}">${signed(marksOf(x))}</i>`).join('')}</span>`;
const GONE = 'A question that is no longer in the course';
/* all attempts at one question; from here it can be solved again */
async function pAttempts(id, tab) {
  if (!HTABS[tab]) tab = 'all'; const quizTimes = new Set(tests.map(t => t.d)), l = log.filter(a => a[0] === id).map(a => Attempts.read(a, quizTimes)), q = await getQ(id), m = QI[id], back = HTABS[tab][1]; if (!l.length) return location.replace(back);
  const ok = l.some(x => x.ok), M = marksSum(l), avg = l.reduce((a, x) => a + x.sec, 0) / l.length, best = Math.min(...l.filter(x => x.ok).map(x => x.sec));
  show(`<div class="q"><a class="crumb" href="${back}">← History</a><h1 style="margin-top:16px">Attempt history</h1>${q ? `<p class="mut">${IX[m.u].title} · ${IX[m.u].topics[m.t].title} · ${srcName(q)}</p><div class="card attq">${qBody(q)}</div>` : `<p class="empty">${GONE}.</p>`}
  <div class="tiles"><div class="tile"><b>${l.length}</b><span>attempt${l.length > 1 ? 's' : ''}</span></div><div class="tile"><b>${m ? `${f1(M.got)} / ${M.max}` : '–'}</b><span>marks in all attempts</span></div><div class="tile"><b>${mmss(avg)}</b><span>on average</span></div><div class="tile"><b>${ok ? mmss(best) : '–'}</b><span>fastest right answer</span></div></div>
  <div class="row">${q ? '<button class="btn pri" id="re">Attempt this question again</button>' : ''}${progress(l.slice(-12))}</div>
  <div class="tw"><table><tr><th>Attempt</th><th>Day</th><th>Where</th><th>Your answer</th><th>Result</th></tr>${l.map((x, i) => [x, i]).reverse().map(([x, i]) => `<tr class="num"><td>${i + 1}</td><td>${dayName(key(x.at))}, ${hour(x.at)}</td><td>${sourceName(x)}</td><td>${answerText(x, q)}</td><td>${resultOf(x)}</td></tr>`).join('')}</table></div></div>`, 'Attempt history');
  if (q) { mountQ(main, q); $('#re').onclick = () => start('From my history', [id], `#/history/q/${id}/${tab}`); }
}
/* every test and quiz ever handed in, newest first. All answers of one test have its hand-in time.
   The name and the marks come from the lists of results, or from the answers for a small quiz of an older version */
function allTests() {
  const T = new Map(), of = at => { if (!T.has(at)) T.set(at, {at, l: []}); return T.get(at); }, quizTimes = new Set(tests.map(t => t.d));
  for (const a of log) { const x = Attempts.read(a, quizTimes); if (x.mode === 'quiz') of(x.at).l.push(x); }
  for (const t of tests) Object.assign(of(t.d), {title: t.paper ? `Full length mock: JAM ${+t.paper}` : `${t.size && Setup.SIZES[t.size] ? Setup.SIZES[t.size].name : t.full ? 'Full length' : 'Small'} quiz`, got: +t.got, max: +t.max, sec: +t.sec, paper: t.paper, exits: +t.exits || 0});
  for (const t of testLog()) Object.assign(of(t.at), {title: String(t.t), got: +t.got, max: +t.max, sec: +t.sec});
  for (const [k, v] of Object.entries(ticks)) if (k.startsWith('quiz:') && v[0] && Array.isArray(v[0].ids)) { const t = of(v[1]), q = v[0]; Object.assign(t, {title: String(q.t), ids: q.ids, o: obj(q.o), timed: !!q.timed, sec: t.sec ?? +q.sec}); }
  for (const t of T.values()) {
    const M = marksSum(t.l); t.got ??= M.got; t.max ??= t.ids ? t.ids.reduce((a, i) => a + (QI[i] ? QI[i].m : 0), 0) : M.max; t.sec ??= t.l.reduce((a, x) => a + x.sec, 0);
    if (!t.title) { const u = [...new Set(t.l.filter(x => QI[x.id]).map(x => QI[x.id].u))]; t.title = 'Quiz' + (u.length === 1 ? ': ' + IX[u[0]].title : ''); }
  }
  return [...T.values()].sort((a, b) => b.at - a.at);
}
const historyTabs = (on, every) => `<nav class="seg" aria-label="Where the questions were solved">${Object.entries(HTABS).map(([k, [name, href, test]]) => [k, name, href, every.filter(test).length]).flatMap((x, i) => i ? [x] : [x, ['tests', 'Tests', '#/history/tests', allTests().length]]).map(([k, name, href, n]) => `<a href="${href}"${k === on ? ' aria-current="page"' : ''}>${name} <span class="num">${n}</span></a>`).join('')}</nav>`;
function pTests() {
  const l = allTests(), quizTimes = new Set(tests.map(t => t.d));
  show(`<h1>History</h1><p class="mut">Every test you handed in, with its marks. Open one to see the whole result and all solutions again.</p>${historyTabs('tests', log.map(a => Attempts.read(a, quizTimes)))}
  ${l.length ? `<ul class="list">${l.map(t => `<li><a href="#/history/test/${t.at}"><span><b>${esc(t.title)}</b><small class="mut num" style="display:block">${dayName(key(t.at))} ${key(t.at).slice(0, 4)}, ${hour(t.at)} · ${t.ids ? `${t.l.length} of ${t.ids.length}` : t.l.length} answered · ${mmss(t.sec)}</small></span><span class="num"><b>${f1(t.got)} / ${t.max}</b> <span class="sm mut">marks${t.max ? `, ${Math.round(Math.max(0, 100 * t.got / t.max))} %` : ''}</span></span></a></li>`).join('')}</ul>` : '<p class="empty">No tests yet. Every quiz, chapter test, weekly test and mock you hand in is kept here.</p><p><a class="btn pri" href="#/practice/quiz">Take a quiz</a></p>'}`, 'Tests taken');
}
/* puts a test of the past together again and opens its result */
async function openPast(at) {
  const t = allTests().find(x => x.at === +at); if (!t) return location.replace('#/history/tests');
  if (!t.ids && t.paper) { if (!PAPERS) await script('data/papers.js'); t.ids = (PAPERS.find(p => +p[0] === +t.paper) || [])[1]; }
  const l = t.l.filter(x => QI[x.id]), ids = (t.ids || l.map(x => x.id)).filter(i => QI[i]), r = {}, o = {};
  for (const id of ids) { const q = await getQ(id); o[id] = (t.o || {})[id] || Options.plain(q); }
  for (const x of l) { const q = await getQ(x.id); if (x.order) o[x.id] = x.order; r[x.id] = {ok: x.ok, got: x.marks, sec: x.sec, sel: wasTyped(x, q) ? [x.answer] : [...x.answer].map(Number), target: x.target}; }
  S = {title: t.title, ids, back: '#/result', home: '#/history/tests', at: t.at, max: t.max, part: !t.ids, ...(t.paper ? {mock: t.paper, exits: t.exits} : {}), i: 0, t: {}, r, o, source: 'practice_quiz', mode: 'quiz', timed: t.timed ?? l.some(x => x.target)}; keep(); location.replace('#/result');
}
async function pHistory(tab, id, from) {
  if (tab === 'q') return pAttempts(id, from);
  if (tab === 'test') return openPast(id);
  if (tab === 'tests') return pTests();
  if (!log.length) return show('<h1>History</h1><p class="empty">Every answer you give is kept here for good, with the day, your choice and your time.</p><p><a class="btn pri" href="#/practice">Start practising</a></p>', 'History');
  if (!HTABS[tab]) tab = 'all';
  await Promise.all(IX.map((_, i) => unit(i))); const text = {}; Object.values(units).forEach(u => u.topics.forEach(t => t.questions.forEach(q => text[q.id] = q)));
  const quizTimes = new Set(tests.map(t => t.d)), every = log.map(a => Attempts.read(a, quizTimes)), mine = every.filter(HTABS[tab][2]), unknown = every.filter(x => !x.source).length, nb = set.bk ? log.length - set.bk[1] : log.length;
  show(`<h1>History</h1><p class="mut">All ${log.length} answers since ${dayName(key(log[0][1]))}. Nothing is ever removed.</p>${nb > 99 ? `<p class="card">${set.bk ? `${nb} new answers since your last saved file.` : 'You have not saved a file of your answers yet.'} <a href="#/settings">Save one</a></p>` : ''}
  ${historyTabs(tab, every)}
  ${unknown && tab !== 'all' ? `<p class="sm mut">${unknown} older answer${unknown > 1 ? 's do' : ' does'} not say where ${unknown > 1 ? 'they were' : 'it was'} given. Find ${unknown > 1 ? 'them' : 'it'} under “All”.</p>` : ''}
  ${mine.length ? `${historySummary(mine)}<details class="more"><summary>Week by week</summary>${weekTable(mine)}</details>
  <h2>Your answers</h2><p class="mut">Open one to see all your attempts at that question and to solve it again.</p><form class="fields flt" id="hf"><label>Show<select name="v"><option value="list">Every answer, newest first</option><option value="q">By question, with all attempts</option></select></label><label>Unit<select name="u"><option value="">All units</option>${IX.map((u, i) => `<option value="${i}">${u.title}</option>`).join('')}</select></label><label>Result<select name="r"><option value="">All</option><option value="b">Wrong</option><option value="ok">Right</option><option value="y">Right, but over the target time</option></select></label>${tab === 'quiz' ? '<label>Mode<select name="m"><option value="">Practice and quiz</option><option value="practice">Practice</option><option value="quiz">Quiz</option></select></label>' : ''}</form><div id="hl"></div>` : '<p class="empty">No answers here yet.</p>'}`, 'History');
  if (!mine.length) return;
  const f = $('#hf'), F = f.elements, box = $('#hl'), topicName = id => { const m = QI[id]; return IX[m.u].topics[m.t].title; }, page = id => `#/history/q/${id}/${tab}`;
  const passes = x => !F.r.value || (F.r.value === 'ok' ? x.ok : Attempts.grade(x) === F.r.value);
  let N = 60;
  const byDay = list => {
    const groups = []; for (const x of list.slice(0, N)) { const k = key(x.at); if (!groups.length || groups[groups.length - 1][0] !== k) groups.push([k, []]); groups[groups.length - 1][1].push(x); }
    return groups.map(([k, l]) => `<h3 class="hd">${dayName(k)} ${k.slice(0, 4)}</h3><ul class="list">${l.map(x => { const q = text[x.id], info = `${sourceName(x)} · ${hour(x.at)} · your answer: ${answerText(x, q)}`; return `<li><a href="${page(x.id)}"><span class="clip">${q ? T(clean(q.q[0])) : GONE}<small class="mut" style="display:block">${q ? topicName(x.id) + ' · ' : ''}${info}</small></span><span class="sm num">${resultOf(x)}</span></a></li>`; }).join('')}</ul>`).join('');
  };
  /* one entry per question, with the way from the first attempt to the last */
  const byQuestion = groups => `<ul class="list hist">${groups.slice(0, N).map(([id, l]) => { const q = text[id]; return `<li><a href="${page(id)}"><span class="clip">${q ? T(clean(q.q[0])) : GONE}<small class="mut" style="display:block">${q ? topicName(id) + ' · ' : ''}${plural(l.length, 'attempt')}${q ? `, ${f1(marksSum(l).got)} / ${marksSum(l).max} marks` : ''}</small></span>${progress(l.slice(-8))}</a></li>`; }).join('')}</ul>`;
  const draw = () => {
    const l = mine.filter(x => (F.u.value === '' || (QI[x.id] && QI[x.id].u == F.u.value)) && (!F.m || !F.m.value || x.mode === F.m.value)); let html, total;
    if (F.v.value === 'q') { const g = new Map(); l.forEach(x => g.has(x.id) ? g.get(x.id).push(x) : g.set(x.id, [x])); /* the result filter looks at the last attempt */ const groups = [...g].filter(([, a]) => passes(a[a.length - 1])).sort((a, b) => b[1].length - a[1].length || b[1][b[1].length - 1].at - a[1][a[1].length - 1].at); total = groups.length; html = byQuestion(groups); }
    else { const shown = l.filter(passes).reverse(); total = shown.length; html = byDay(shown); }
    box.innerHTML = total ? `${F.v.value === 'q' && F.r.value ? '<p class="sm mut">The result is that of the last attempt.</p>' : ''}${html}${total > N ? '<button class="btn" id="mo" style="margin-top:14px">Show more</button>' : ''}` : '<p class="empty">No answers of this kind.</p>';
    if ($('#mo')) $('#mo').onclick = () => { N += 120; draw(); };
  };
  for (const k in hist) if (F[k]) F[k].value = hist[k];
  f.onchange = () => { N = 60; for (const k in hist) if (F[k]) hist[k] = F[k].value; draw(); }; draw();
}
/* ---------- only the questions answered wrong ---------- */
async function pMistakes(uid) {
  const miss = {}; for (const a of log) if (!a[5] && QI[a[0]]) miss[a[0]] = (miss[a[0]] || 0) + 1;
  if (!Object.keys(miss).length) return show('<h1>My mistakes</h1><p class="empty">No wrong answers yet. Every question you get wrong is collected here, so that you can practise those alone.</p><p><a class="btn pri" href="#/practice">Start practising</a></p>', 'My mistakes');
  await Promise.all(IX.map((_, i) => unit(i))); const text = {}; Object.values(units).forEach(u => u.topics.forEach(t => t.questions.forEach(q => text[q.id] = q)));
  show(`<h1>My mistakes</h1><p class="mut">Only questions you got wrong. A question leaves this list when you solve it. Choose “ever wrong” to see the solved ones too.</p><form class="fields flt" id="mf"><label>Unit<select name="u"><option value="">All units</option>${IX.map((u, i) => `<option value="${i}"${u.id === uid ? ' selected' : ''}>${u.title}</option>`).join('')}</select></label><label>Show<select name="s"><option value="">Still wrong</option><option value="all">Ever wrong</option><option value="2">Wrong twice or more</option></select></label></form><div id="ml"></div>`, 'My mistakes');
  let N = 60; const f = $('#mf'), draw = () => {
    const ids = Object.keys(miss).filter(i => (f.u.value === '' || QI[i].u == f.u.value) && (f.s.value === 'all' || (f.s.value === '2' ? miss[i] > 1 : !last[i][5]))).sort((a, b) => miss[b] - miss[a] || last[b][1] - last[a][1]), by = {}; ids.forEach(i => (by[QI[i].u + '/' + QI[i].t] ||= []).push(i)); const back = '#/mistakes' + (uid ? '/' + uid : ''), G = Object.values(by).sort((a, b) => b.length - a.length);
    $('#ml').innerHTML = !ids.length ? '<p class="empty">Nothing here. Well done.</p>' : `<div class="row" style="margin:18px 0"><button class="btn pri" id="ma">Practise ${ids.length === 1 ? 'this one' : `all ${ids.length} in random order`}</button>${ids.length > 10 ? '<button class="btn" id="mt">Only 10 of them</button>' : ''}</div><h2>By topic</h2><ul class="list">${G.map((g, k) => { const m = QI[g[0]]; return `<li><a href="#" data-g="${k}" style="--u:${col(m.u)}"><b>${IX[m.u].topics[m.t].title}</b><span class="sm num">Practise ${g.length}</span></a></li>`; }).join('')}</ul><h2>Every question</h2><ul class="list">${ids.slice(0, N).map((i, k) => `<li><a href="#" data-q="${k}"><span class="clip">${T(clean(text[i].q[0]))}</span><span class="sm num">wrong ${miss[i]}×${last[i][5] ? ', now solved' : ''}</span></a></li>`).join('')}</ul>${ids.length > N ? '<button class="btn" id="mm" style="margin-top:14px">Show more</button>' : ''}`;
    if (!ids.length) return; $('#ma').onclick = () => start('My mistakes', shuffle(ids), back); if ($('#mt')) $('#mt').onclick = () => start('10 of my mistakes', shuffle(ids).slice(0, 10), back); if ($('#mm')) $('#mm').onclick = () => { N += 120; draw(); };
    $$('[data-g]', $('#ml')).forEach(x => x.onclick = e => { e.preventDefault(); const g = G[x.dataset.g], m = QI[g[0]]; start('My mistakes: ' + IX[m.u].topics[m.t].title, shuffle(g), back); }); $$('[data-q]', $('#ml')).forEach(x => x.onclick = e => { e.preventDefault(); start('My mistakes', ids, back, +x.dataset.q); });
  }; f.onchange = () => { N = 60; draw(); }; draw();
}
const past = id => { const l = log.filter(a => a[0] === id); return l.length < 2 ? '' : `<p>Your ${l.length} answers to this question: ${l.slice(-8).map(a => `${dayName(key(a[1]))} ${a[5] ? '✓' : '✗'} ${mmss(a[3])}`).join(', ')}.</p>`; };
const dark = () => set.theme === 'dark' || (set.theme === 'auto' && matchMedia('(prefers-color-scheme:dark)').matches);
const theme = () => { set.theme === 'auto' ? delete document.documentElement.dataset.theme : document.documentElement.dataset.theme = set.theme; $$('meta[name=theme-color]').forEach(m => m.content = dark() ? '#0f121b' : '#ffffff'); };
async function pSearch(q0) {
  show(`<h1>Search</h1><p><input id="sq" type="search" placeholder="A topic, a formula, a word from a question, or JAM 2024" aria-label="Search" autocomplete="off"></p><div id="rs" class="list"></div>`, 'Search'); const i = $('#sq'); if (q0) i.value = decodeURIComponent(q0); i.focus(); await Promise.all(IX.map((_, k) => unit(k))); let t = 0;
  i.oninput = () => { clearTimeout(t); t = setTimeout(() => { const w = i.value.toLowerCase().split(/\s+/).filter(Boolean), r = $('#rs'); if (!w.length || i.value.trim().length < 2) return r.innerHTML = ''; const hit = s => { s = s.toLowerCase(); return w.every(x => s.includes(x)); }, a = [], b = [], c = []; Object.values(units).forEach(u => u.topics.forEach(t => { const n = TP[t.id].u; if (hit(t.title)) a.push(`<a style="--u:${col(n)}" href="#/t/${u.id}/${t.id}"><b>${t.title}</b><span class="sm mut">topic</span></a>`); t.formulas.forEach(f => c.length < 12 && hit(f[0]) && c.push(`<a style="--u:${col(n)}" href="#/t/${u.id}/${t.id}/formulas"><span>${T(f[0])}${D(f[1])}</span><span class="sm mut">formula</span></a>`)); t.lesson.forEach((x, k) => c.length < 30 && x.t === 'derive' && hit(x.x) && c.push(`<a style="--u:${col(n)}" href="#/t/${u.id}/${t.id}/learn/${k}"><span>${T(x.x)}<small class="mut" style="display:block">${t.title}</small></span><span class="sm mut">derivation</span></a>`)); t.questions.forEach(q => b.length < 40 && hit(q.q.join(' ') + ' ' + q.src + ' ' + (q.pyq ? q.tag : '')) && b.push(`<a style="--u:${col(n)}" href="#" data-id="${q.id}"><span>${T(q.q[0])}</span><span class="sm mut">${srcName(q)}</span></a>`)); })); r.innerHTML = [...a, ...c, ...b].join('') || '<p class="empty">Nothing found. Try another word.</p>'; $$('[data-id]', r).forEach(x => x.onclick = e => { e.preventDefault(); start('Search', $$('[data-id]', r).map(y => y.dataset.id), '#/search', $$('[data-id]', r).indexOf(x)); }); }, 160); };
  if (i.value) i.oninput();
}
/* ---------- the plan, only on the website that loads js/plan.js ---------- */
const plan = window.makePlan ? makePlan({planSync, openTest, openWeek, topicIds, unitsWith, testLog, $, $$, show, esc, start, pick, due, stat, wrong, mount, shelf, crumbs, uv, f1, streak, days, key, today, dayNo, ART, fit,
  get IX() { return IX; }, get QI() { return QI; }, get TP() { return TP; }, get log() { return log; }, get last() { return last; }, get done() { return done; }, get tests() { return tests; }, get rv() { return rv; }, get ticks() { return ticks; }, get set() { return set; },
  saveSet: () => save(PF + 'set', set), tick(k, v) { ticks[k] = [v ? 1 : 0, Date.now()]; save(PF + 'ticks', ticks); }, revise(t, ok) { (rv[t] ||= []).push([Date.now(), ok ? 1 : 0]); save(PF + 'rv', rv); },
  learnt(t, v) { if (v) done[t] = Date.now(); else { delete done[t]; off[t] = Date.now(); save(PF + 'off', off); } save(PF + 'done', done); frame(); }}) : null;
if (plan) { ICON.plan = '<path d="M5 4h14v16H5zM8 9l2 2 4-4M8 16h7"/>'; ICON.guide = '<path d="M5 21V4h12l-2 4 2 4H5"/>'; NAV.splice(1, 0, ['#/plan', 'plan', 'My plan']); NAV.splice(NAV.length - 1, 0, ['#/guide', 'guide', 'How to score']); }
/* ---------- router ---------- */
/* addresses of the first version, also used by js/plan.js and old bookmarks */
const MOVED = {test: '#/practice/quiz', exam: '#/quiz'};
async function route() { clearInterval(tick); shut(); document.body.classList.remove('focus'); const h = (location.hash || '#/').slice(2).split('/'); if (MOVED[h[0]]) return location.replace(MOVED[h[0]]); if (X && X.mock && h[0] !== 'quiz') return location.replace('#/quiz'); document.body.classList.remove('exam-on'); if (h[0] !== 'solve' && h[0] !== 'quiz') Calc.hide(); const P = {'': plan ? plan.home : pToday, ...(plan ? {plan: plan.page, day: plan.day, guide: plan.guide, revise: plan.revise} : {}), learn: pLearn, u: pUnit, t: pTopic, practice: pPractice, solve: pSolve, instructions: pInstructions, quiz: pQuiz, mock: pMock, result: pResult, stats: pStats, history: pHistory, mistakes: pMistakes,  formulas: pForm, settings: pSet, search: pSearch}; frame(); try { await (P[h[0]] || pToday)(...h.slice(1)); } catch (e) { console.error(e); show(`<h1>This page could not be loaded</h1><p>Check the connection once, then try again.</p><button class="btn pri" onclick="location.reload()">Reload</button>`); } if (h[0] !== 'search') main.focus({preventScroll: true}); if (!(h[0] === 't' && h[4])) scrollTo(0, 0); }
(async () => {
  if (location.protocol.startsWith('http')) document.head.append(el('<link rel="manifest" href="manifest.webmanifest">'));
  try { await script('data/index.js'); } catch (e) { return show('<h1>Could not load the course</h1><p>The folder <code>data</code> must lie next to <code>index.html</code>. If you are online, check the connection and reload.</p>'); }
  IX.forEach((u, i) => u.topics.forEach((t, k) => { TP[t.id] = {u: i, t: k, title: t.title}; t.q.forEach(q => QI[q[0]] = {u: i, t: k, m: q[1], k: q[2], p: q[3], x: q[4]}); })); await restore(); relast(); addEventListener('hashchange', route); route(); syncBox(); sync.run();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    /* a new version is ready: show it at once, but never in the middle of a question */
    if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { if (!/^#\/(solve|quiz|instructions)/.test(location.hash)) location.reload(); }, {once: true});
    navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).catch(() => {});
  }
})();
})();
