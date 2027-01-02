'use strict';
/* The plan is calculated again every time it is shown: from the days left until the exam, the hours you have, and what was finished
   before today. So missed work moves on by itself, and today's list stays the same while you work through it. Nothing about the plan
   itself is stored, only your answers, learnt lessons, revisions and settings. */
const planCompute = (() => {
  const ORDER = [0, 1, 3, 2, 4, 5, 6], REVISE = 8, GAPS = {tight: [1, 4, 10, 25], normal: [2, 7, 18, 40], wide: [3, 10, 25, 60]}, SPEED = {fast: [3, 5], exam: [4, 6], slow: [6, 9]};
  /* how well a unit is known: share of the lesson time, and whether only past exam questions are left to do; 3 = not in the plan */
  const LEVEL = [{less: 1}, {less: .7}, {less: .4, py: true}];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), total = (l, f) => l.reduce((s, d) => s + f(d), 0);
  const iso = n => new Date(n * 864e5).toISOString().slice(0, 10), wday = n => new Date(n * 864e5).getUTCDay();
  /* two units side by side: the list is cut in two halves at the border of a unit, and both are worked through at the same speed */
  function braid(items, order, unitOf) {
    const w = u => total(items.filter(i => unitOf(i) === u), i => i.w), W = total(items, i => i.w), first = new Set(); let c = 0;
    for (const u of order) { const x = w(u); if (first.size && c + x / 2 > W / 2) break; first.add(u); c += x; }
    const side = [items.filter(i => first.has(unitOf(i))), items.filter(i => !first.has(unitOf(i)))], sum = side.map(l => total(l, i => i.w) || 1), at = [0, 0], got = [0, 0], r = [];
    while (at[0] < side[0].length || at[1] < side[1].length) {
      const k = at[1] >= side[1].length || at[0] < side[0].length && got[0] / sum[0] <= got[1] / sum[1] ? 0 : 1, t = side[k][at[k]].t;
      while (at[k] < side[k].length && side[k][at[k]].t === t) { got[k] += side[k][at[k]].w; r.push(side[k][at[k]++]); } /* a topic stays in one piece */
    }
    return r;
  }
  /* marks of each unit in the given mocks: {unit: [got, max]}. A question left empty counts with 0, as in the exam */
  const byUnit = (IX, papers, log, tests) => {
    const r = {}, info = {}; IX.forEach((u, i) => u.topics.forEach(t => t.q.forEach(q => { info[q[0]] = [i, q[1]]; })));
    for (const t of tests) { const p = papers.find(p => p[0] === t.paper); if (!p) continue; const got = {}; for (const a of log) if (a[1] === t.d) got[a[0]] = a[2]; for (const q of p[1]) if (info[q]) { const s = r[info[q][0]] ||= [0, 0]; s[0] += got[q] || 0; s[1] += info[q][1]; } }
    return r;
  };
  /* x: {IX, log, done, rv, tests, marks: results of chapter, weekly and daily tests [{k, r, at}], papers: [[year, ids]], cfg: see DEF in js/custom.js, today, key, dayNo} */
  const compute = x => {
    const {IX, cfg, key, dayNo} = x, T = dayNo(x.today), left = dayNo(cfg.exam) - T, before = t => key(t) < x.today;
    const GAP = GAPS[cfg.gap] || GAPS.normal, sp = SPEED[cfg.speed] || SPEED.exam, qMin = m => sp[m === 1 ? 0 : 1];
    /* minutes at the start of a day (old mistakes and revision) and at its end (the test of the day), chosen or one eighth of the day each; own tasks take their time too, the rest is for new work */
    const part = (v, h, auto) => v >= 0 ? Math.min(v, Math.round(h * 20 / 5) * 5) : auto, edge = h => [Math.max(15, part(cfg.warm, h, h < 2 ? 15 : clamp(Math.round(h * 7.5 / 15) * 15, 15, 90))), h < 1 ? 10 : Math.max(15, part(cfg.mix, h, h < 2 ? 15 : clamp(Math.round(h * 7.5 / 15) * 15, 15, 60)))];
    /* the weekly test takes the place of the daily one; on short days it is shorter */
    const close = (d, h = d.h) => d.wk ? Math.max(edge(h)[1], Math.min(cfg.wq * 3, Math.round(h * 24 / 5) * 5)) : edge(h)[1];
    const tasks = n => [...(cfg.tasks || []).filter(t => t.days.includes(wday(n))), ...(cfg.focus || []).filter(f => f.k === iso(n) && IX[f.u]).map(f => ({u: f.u, min: 60}))], cap = (d, h = d.h) => h > 0 ? Math.max(20, h * 60 - edge(h)[0] - close(d, h) - total(tasks(d.no), t => t.min)) : 0;
    const got = {}, acc = {}; for (const a of x.log) if (before(a[1])) got[a[0]] = a;
    /* ---- the days ---- */
    const special = k => (cfg.off || []).find(r => k >= r[0] && k <= r[1]), week = cfg.week || Array.from({length: 7}, (_, i) => i === +cfg.free ? 0 : +cfg.hpd);
    /* hours that grow: so much more every 7 days since the day it was switched on, up to a limit; free days stay free */
    const begin = cfg.start && cfg.start < cfg.exam ? cfg.start : null, S0 = begin ? dayNo(begin) : -Infinity;
    const g = cfg.grow, from = g ? Math.max(dayNo(g.from), S0) : 0, grown = (h, n) => h && g ? Math.max(h, Math.min(+g.top, h + g.by * Math.max(0, Math.floor((n - from) / 7)))) : h;
    const hours = n => cfg.hday && cfg.hday[0] === iso(n) ? +cfg.hday[1] : n < S0 ? 0 : special(iso(n)) ? +special(iso(n))[2] || 0 : grown(+week[wday(n)] || 0, n);
    const D = Array.from({length: Math.max(0, left)}, (_, k) => ({no: T + k, k: iso(T + k), h: hours(T + k)})), last = D[left - 1], open = D.slice(0, -1).filter(d => d.h > 0), avg = open.length ? total(open, d => d.h) / open.length : 0;
    D.forEach(d => { d.own = tasks(d.no); d.wait = d.no < S0 && !d.h; }); /* before the starting day nothing is planned, unless hours were chosen for today */
    /* a chosen share of revision days is kept exactly. Only when the plan decides (-1) it is one in five, more for many mocks, and time to spare goes to revision too */
    const exact = cfg.rev > 0;
    let keep = (exact ? Math.max(1, Math.round(cfg.rev * (open.length + 1))) : clamp(Math.round(.2 * (open.length + 1)), 1, 40)) - 1; if (!exact && cfg.mocks > 0) keep = Math.max(keep, Math.min(Math.ceil(1.5 * cfg.mocks), Math.floor(.6 * open.length)));
    const per = h => h < 3 ? 0 : cfg.per > 0 ? Math.min(cfg.per, h >= 10 ? 3 : h >= 7 ? 2 : 1) : h >= 12 ? 3 : h >= 8 ? 2 : 1; /* mocks on one day */
    let used = 0;
    /* mocks already while learning: every 1, 2 or 4 weeks, counted from a fixed Monday so that they do not move from day to day */
    const early = cfg.early > 0 ? open.slice(0, open.length - keep).filter(d => d.h >= 3 && wday(d.no) === +cfg.mday && Math.floor((d.no + 3) / 7) % (cfg.early / 7) === 0).filter(d => { d.m = Math.min(per(d.h), 8 - used); used += d.m; return d.m > 0; }) : []; early.forEach(d => { d.kind = 'paper'; d.early = true; });
    const work = open.filter(d => !d.early), n = work.length;
    /* the weekly test: on the last day of each week that has time and no mock. A week ends on the chosen weekday */
    const weekNo = d => Math.floor((d.no + 3 - (+cfg.wday + 6) % 7 - 1) / 7), closeWeek = l => { const m = {}; l.forEach(d => { m[weekNo(d)] = d; }); return Object.values(m); };
    closeWeek(work).forEach(d => { d.wk = true; });
    const most = Math.max(0, n - keep), fits = l => total([...l].sort((a, b) => b.h - a.h).slice(0, Math.ceil(l.length / 2)), d => per(d.h)), wish = l => cfg.mocks >= 0 ? Math.min(cfg.mocks, total(l, d => per(d.h))) : l.length ? clamp(Math.min(fits(l), Math.round(l.length * .75)), 1, 8) : 0;
    /* ---- real papers for the mocks: not taken yet, hardly seen, newest first. Their questions stay out of the daily work, because a paper is only new once ---- */
    const taken = new Set((x.tests || []).filter(t => t.paper && before(t.d)).map(t => t.paper)), queue = (x.papers || []).map(([y, ids], i) => ({y, no: i + 1, ids, bad: (taken.has(y) ? 2 : 0) + (ids.filter(q => got[q]).length > .3 * ids.length ? 1 : 0)})).sort((a, b) => a.bad - b.bad || b.y - a.y);
    const hold = new Set(queue.slice(0, used + wish(open.slice(open.length - keep))).filter(p => p.bad < 2).flatMap(p => p.ids));
    /* ---- what belongs to this plan ---- */
    const lvl = u => +(cfg.lvl || {})[u] || 0, skip = cfg.skip || {}, valid = [...new Set([...(cfg.order || []), ...ORDER])].filter(u => IX[u]);
    const topics = valid.filter(u => lvl(u) < 3).flatMap(u => IX[u].topics.filter(t => !skip[t.id]).map(t => ({id: t.id, u, less: Math.round(cfg.less * LEVEL[lvl(u)].less), q: t.q.filter(q => !q[4] && !hold.has(q[0]) && (q[3] || !(LEVEL[lvl(u)].py || cfg.qs === 'py'))), every: t.q, val: total(t.q, q => q[3] ? q[1] : 0) + .01 * t.q.length})));
    const units = valid.filter(u => topics.some(t => t.u === u)), order = units.length ? units : valid, uOf = Object.fromEntries(topics.map(t => [t.id, t.u])), learnt = t => x.done[t] && before(x.done[t]);
    for (const t of topics) { const l = t.every.filter(q => got[q[0]]); acc[t.id] = l.length > 2 ? l.filter(q => got[q[0]][5]).length / l.length : null; }
    const first = cfg.first || {}; topics.sort((a, b) => (first[b.id] ? 1 : 0) - (first[a.id] ? 1 : 0));
    const all = topics.flatMap(t => [...(learnt(t.id) ? [] : [{l: t.id, t: t.id, w: t.less}]), ...t.q.filter(q => !got[q[0]]).map(q => ({q: q[0], py: q[3], t: t.id, w: qMin(q[1])}))]);
    const whole = total(topics, t => t.less + total(t.q, q => qMin(q[1]))), W = total(all, i => i.w);
    /* chapter tests: one after the last work of each unit. A unit that is finished but not tested since is due at once */
    const mine = u => topics.filter(t => t.u === u), tested = u => { const l = mine(u).filter(t => learnt(t.id)).map(t => key(x.done[t.id])), at = l.sort().pop() || ''; return (x.marks || []).some(m => m.k === 'chapter' && m.r === IX[u].id && before(m.at) && key(m.at) >= at); };
    const share = u => { const l = mine(u), w = total(l, t => t.less + total(t.q, q => qMin(q[1]))); return w ? 1 - total(all.filter(i => uOf[i.t] === u), i => i.w) / w : 0; };
    const poss = total(work.slice(0, most), d => cap(d)), xw = clamp(Math.floor(Math.min(cfg.uq * 3, .2 * poss / Math.max(1, units.length), .8 * poss / Math.max(1, most)) / 5) * 5, 15, cfg.uq * 3), test = u => ({x: u, w: xw});
    const X = xw * units.filter(u => all.some(i => uOf[i.t] === u) || !tested(u)).length;
    const out = {left, T, W, total: whole, scope: topics, order, hold, avg, start: begin, days: [], skipL: [], skipQ: 0, need: null, status: 'past', edge, close};
    if (left <= 0) return out;
    /* ---- how many days for new work, how many for revision ---- */
    last.kind = 'light'; last.h = Math.min(last.h || 2, 4); D.slice(0, -1).forEach(d => { if (!d.h) d.kind = 'free'; });
    let study = 0; const cap1 = d => cap(d);
    if (W && most > 0) if (exact) study = most; else { let c = 0, k = 0; while (k < most && c < (W + X) * 1.1) c += cap(work[k++]); study = Math.min(most, Math.max(k, Math.round(.65 * (n + 1) * Math.min(1, W / whole)), 1)); }
    const A = work.slice(0, study), P = work.slice(study), C = total(A, cap1);
    /* hours an average day would need so that everything fits */
    if (W && most > 0) for (let f = .1; f <= 4; f += .05) if (total(work.slice(0, most), d => cap(d, Math.min(16, d.h * f))) >= W + X) { out.need = Math.max(.5, Math.ceil(avg * f * 2) / 2); break; }
    out.status = !topics.length ? 'empty' : !W ? 'done' : W + X > C ? 'over' : W + X > .85 * total(work.slice(0, most), cap1) ? 'tight' : 'ok';
    /* ---- too much for the time: the topics that brought most marks in past papers come first ---- */
    let items = all;
    if (W + X > C) {
      const take = new Set(), rank = [...topics].sort((a, b) => b.val - a.val), of = {}; let room = C - X; all.forEach(i => (of[i.t] ||= []).push(i));
      const add = l => { const w = total(l, i => i.w); if (l.length && w <= room) { l.forEach(i => take.add(i)); room -= w; return true; } return !l.length; }, ok = new Set();
      for (const t of rank) if (add((of[t.id] || []).filter(i => i.l || i.py))) ok.add(t.id); else if (add((of[t.id] || []).filter(i => i.l))) ok.add(t.id);
      for (const t of rank) if (ok.has(t.id)) for (const i of of[t.id] || []) if (!take.has(i)) add([i]);
      items = all.filter(i => take.has(i)); out.skipL = all.filter(i => i.l && !take.has(i)).map(i => i.l); out.skipQ = all.filter(i => i.q && !take.has(i)).length;
    }
    if (cfg.two && units.length > 1) { const lead = items.filter(i => first[i.t]); items = [...lead, ...braid(items.filter(i => !first[i.t]), units, i => uOf[i.t])]; }
    if (A.length) {
      const w = total(items, i => i.w), due = [];
      for (const u of units) { const k = items.findLastIndex(i => !i.x && uOf[i.t] === u); if (k >= 0) items = [...items.slice(0, k + 1), test(u), ...items.slice(k + 1)]; else if (!tested(u) && share(u) >= .5) due.push(u); }
      due.forEach((u, n) => { let c = 0, k = 0; while (k < items.length && c < n * w / A.length) c += items[k++].w; items = [...items.slice(0, k), test(u), ...items.slice(k)]; }); /* one a day */
    }
    /* ---- new work, spread evenly over the study days ---- */
    A.forEach(d => { d.kind = 'study'; d.items = []; });
    if (A.length) { const w = total(items, i => i.w), ends = []; let e = 0; A.forEach(d => { e += cap(d); ends.push(e); }); let c = 0, j = 0, was = 0; for (const i of items) { const at = (c + i.w / 2) / w * C; while (j < A.length - 1 && at >= ends[j]) j++; if (i.x !== undefined) A[Math.min(j, was + 1)].items.push(i); /* a chapter test at the latest on the next study day */ else A[was = j].items.push(i); c += i.w; } A.forEach(d => { d.tu = d.items.filter(i => i.x !== undefined); d.items = d.items.filter(i => i.x === undefined); const s = total(d.items, i => i.w); d.f = s ? clamp((cap(d) - total(d.tu, i => i.w)) / s, 1, 1.4) : 1; }); }
    /* ---- revision phase, built from the end: two mocks, one day for the weak units, two mocks, ... Two mocks can be on one day. The newest paper comes last ---- */
    let p = Math.min(wish(P), Math.max(0, (queue.length || 12) - used)), run = 0;
    for (let k = P.length - 1; k >= 0; k--) { const m = Math.min(p, per(P[k].h)); if (m && run < 2 && (!cfg.monly || wday(P[k].no) === +cfg.mday)) { P[k].kind = 'paper'; P[k].m = m; p -= m; run += m > 1 ? 2 : 1; } else if (p && run >= 2) { P[k].kind = 'weak'; run = 0; } else P[k].kind = 'units'; }
    { const M = D.filter(d => d.kind === 'paper').flatMap(d => { d.mocks = Array.from({length: d.m}, () => ({})); return d.mocks; }), c = M.length, use = queue.slice(0, c).sort((a, b) => a.y - b.y); M.forEach((d, i) => { d.n = i + 1; if (use[i]) { d.y = use[i].y; d.no1 = use[i].no; } d.goal = clamp(Math.round((cfg.goal - 15 + (c > 1 ? 15 * i / (c - 1) : 15)) / 5) * 5, 5, 100); }); out.papers = c; }
    P.forEach(d => { d.wk = false; }); closeWeek(P.filter(d => d.kind !== 'paper')).forEach(d => { d.wk = true; }); early.forEach(d => { d.wk = false; });
    const U = P.filter(d => d.kind === 'units'), z = order.length, marks = byUnit(IX, x.papers || [], x.log, (x.tests || []).filter(t => t.paper && before(t.d)).sort((a, b) => a.d - b.d).slice(-3)), known = u => marks[u] || topics.some(t => t.u === u && acc[t.id] !== null);
    /* strength of a unit, 0 to 1: its share of the marks in the last three mocks; without a mock, the right answers of its topics */
    const weak = u => { if (marks[u] && marks[u][1]) return Math.max(0, marks[u][0] / marks[u][1]); const l = topics.filter(t => t.u === u && acc[t.id] !== null); return l.length ? total(l, t => acc[t.id]) / l.length : .5; };
    const low = order.filter(known).sort((a, b) => weak(a) - weak(b)).slice(0, cfg.wu); P.filter(d => d.kind === 'weak').forEach(d => { d.us = low; });
    out.marks = marks; out.low = low;
    if (U.length >= z) { const w = [...order].sort((a, b) => weak(a) - weak(b)); U.forEach((d, k) => { d.us = [k < Math.floor(U.length / z) * z ? order[k % z] : w[k % z]]; }); }
    else if (U.length) { const g = U.map(() => []), s = order.map(u => IX[u].topics.reduce((a, t) => a + t.q.length, 0)), S = total(s, v => v); let c = 0; order.forEach((u, i) => { g[Math.min(U.length - 1, Math.floor((c + s[i] / 2) / S * U.length))].push(u); c += s[i]; }); g.forEach((l, k) => { if (!l.length) l.push(order[k % z]); U[k].us = l; }); }
    { const had = new Set(A.flatMap(d => d.tu.map(i => i.x))); U.forEach(d => { const u = d.us[0]; d.tu = d.us.length === 1 && units.includes(u) && !had.has(u) && !tested(u) && share(u) >= .5 ? [test(u)] : []; d.tu.forEach(i => had.add(i.x)); }); }
    /* ---- revising learnt lessons after 2, 7, 18 and 40 days; weak ones sooner, forgotten ones the next day ---- */
    const st = {}; for (const t of topics) if (learnt(t.id)) { const r = (x.rv[t.id] || []).filter(a => before(a[0])); let c = 0; for (let i = r.length - 1; i >= 0 && r[i][1]; i--) c++; st[t.id] = {c, at: dayNo(key(Math.max(x.done[t.id], r.length ? r[r.length - 1][0] : 0))), bad: r.length > 0 && !r[r.length - 1][1]}; }
    const gap = (t, s) => s.bad ? 1 : Math.max(1, Math.round(GAP[Math.min(3, s.c)] * (acc[t] !== null && acc[t] < .5 ? .5 : 1)));
    for (const d of D) {
      if (d.kind === 'free' || d.kind === 'light') { d.rev = []; if (d.kind === 'free') continue; }
      const room = d.m > 1 ? 1 : Math.max(1, Math.round(edge(d.h)[0] * .8 / REVISE)); if (d.kind !== 'light') d.rev = Object.entries(st).map(([t, s]) => [t, (d.no - s.at) / gap(t, s)]).filter(a => a[1] >= 1).sort((a, b) => b[1] - a[1]).slice(0, room).map(a => a[0]);
      d.rev.forEach(t => { st[t].c++; st[t].at = d.no; st[t].bad = false; }); (d.items || []).forEach(i => { if (i.l) st[i.l] = {c: 0, at: d.no, bad: false}; });
    }
    out.days = D; out.studyDays = A.length + early.length; out.early = early.length; out.earlyMocks = used; out.first = first; out.revDays = P.length + 1;
    return out;
  };
  compute.byUnit = byUnit; return compute;
})();
if (typeof module !== 'undefined') module.exports = planCompute;

const VER = typeof document !== 'undefined' && document.currentScript ? new URL(document.currentScript.src).search : '';
if (typeof window !== 'undefined') window.makePlan = a => {
  const {$, $$, show, esc, crumbs, uv, f1, ART} = a, own = PlanCustom.store(a), cfg = own.read;
  /* the plan has to know the real papers, so that it can keep some of them unseen for the mocks */
  let papers = [], hold = new Set(); const take = JAM.papers; JAM.papers = x => { papers = x; take(x); };
  const ready = new Promise(ok => { const e = document.createElement('script'); e.src = 'data/papers.js' + VER; e.onload = e.onerror = ok; document.head.append(e); }), later = f => async (...x) => { await ready; return f(...x); };
  /* today's list is fixed since midnight; the counters and the later days already know what was finished today */
  const calc = (over = {}) => {
    const R = planCompute({IX: a.IX, log: a.log, done: a.done, rv: a.rv, tests: a.tests, marks: a.testLog(), papers, cfg: {...cfg(), ...over}, today: a.today(), key: a.key, dayNo: a.dayNo}); hold = R.hold;
    R.days.slice(1).forEach(d => { if (d.items) d.items = d.items.filter(i => i.l ? !a.done[i.l] : !a.last[i.q]); });
    R.lessons = R.scope.filter(t => !a.done[t.id]).length; R.questions = R.scope.reduce((s, t) => s + t.q.filter(q => !a.last[q[0]]).length, 0); return R;
  };
  const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, clock = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.round(m) % 60).padStart(2, '0')}`, dur = m => m < 60 ? m + ' min' : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : m / 60 + ' h';
  const date = (k, o = {weekday: 'long', day: 'numeric', month: 'long'}) => new Date(k + 'T12:00').toLocaleDateString('en-GB', o), name = t => a.TP[t].title, link = t => `#/t/${a.IX[a.TP[t].u].id}/${t}`;
  const hOpt = [1, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16], hSel = (id, v, zero) => `<select id="${id}">${(zero ? [0] : []).concat(hOpt, hOpt.includes(+v) || !+v ? [] : [+v]).sort((x, y) => x - y).map(h => `<option value="${h}"${h === +v ? ' selected' : ''}>${h ? h + (h === 1 ? ' hour' : ' hours') : 'Free day'}</option>`).join('')}</select>`;
  const unitsOf = d => d.kind === 'study' ? [...new Set(d.items.map(i => a.TP[i.t].u))] : d.us || [], unitOf = d => unitsOf(d)[0] ?? {paper: 6, weak: 4, light: 2}[d.kind] ?? 2;
  const title = d => d.wait ? 'Before the start' : d.kind === 'free' ? 'Free day' : d.kind === 'light' ? 'Light revision, then rest' : d.kind === 'paper' ? `${d.mocks.length > 1 ? many(d.mocks.length, 'full mock') : 'Full mock'}: JAM ${d.mocks.map(m => m.y || m.n).join(' and ')}` : d.kind === 'weak' ? d.us.length ? 'Repair your weakest: ' + d.us.map(u => a.IX[u].title).join(' and ') : 'Weakest units day' : d.kind === 'units' ? 'Revise ' + unitsOf(d).map(u => a.IX[u].title).join(' and ') : d.items.length ? unitsOf(d).map(u => a.IX[u].title).join(' and ') : 'Revision and past questions';
  const testsOf = d => [...(d.tu || []).map(i => 'chapter test'), ...(d.wk ? ['weekly test'] : [])].map(t => ', ' + t).join('');
  const goal = d => { const l = (d.items || []).filter(i => i.l).length, q = (d.items || []).filter(i => i.q).length, r = d.rev && d.rev.length ? `, ${many(d.rev.length, 'lesson')} to revise` : ''; return d.kind === 'study' ? (l ? many(l, 'new lesson') + ' and ' : '') + many(q, 'question') + r + testsOf(d) : d.kind === 'paper' ? `${d.mocks.length * 3} hours of exam, goal ${d.mocks.map(m => m.goal).join(' and ')} of 100 marks` : d.kind === 'weak' ? 'only what cost you marks in the mocks' + testsOf(d) : d.kind === 'light' ? 'formulas only, nothing new' : d.kind === 'free' ? 'no study planned' : 'formulas, derivations and past questions' + r + testsOf(d); };
  const lessonsOf = d => (d.items || []).filter(i => i.l).map(i => name(i.l));

  /* ---- the blocks of one day: {id, min, t title, g goal, ids?, need?, go?, href?, link?, rev?} ---- */
  function blocks(d, R) {
    const s0 = R.edge(d.h)[0], B = [], mine = (d.own || []).map((t, i) => t.u !== undefined ? fix(t.u, t.min, 'add') : {id: 'own' + i + t.t, min: t.min, t: esc(t.t), g: 'Your own task.'}), full = Math.max(d.h * 60 - mine.reduce((s, b) => s + b.min, 0), 20);
    const u = (k, i) => a.IX[i][k], count = min => Math.max(3, Math.round(min / 3)), about = min => `${count(min)} questions from real exam papers, against the clock.`;
    /* the tests that close the day: of each unit finished today, then of the week; without both, of the day itself */
    const E = (d.tu || []).map(i => ({id: 'x' + i.x, min: i.w, t: `Chapter test: ${u('title', i.x)}`, g: `The unit is finished. ${about(i.w)}`, tst: {k: 'chapter', r: u('id', i.x), u: i.x, n: count(i.w)}})), em = R.close(d);
    if (d.wk) E.push({id: 'week', min: em, t: 'Weekly test', g: `Everything from the last seven days. ${about(em)}`, tst: {k: 'week', n: count(em)}}); else if (!E.length) E.push({id: 'end', min: em, t: 'Test of the day', g: `What you did today. ${about(em)}`, tst: {k: 'day', r: d.k, n: count(em)}});
    const e0 = E.reduce((s, b) => s + b.min, 0);
    if (d.kind === 'free') return B;
    if (d.kind === 'light') return [{id: 'form', min: 60, t: 'Formulas of all units, once', g: 'Hide them, say them, check them. Nothing new today.', href: '#/formulas', link: 'Formulas'}, {id: 'due', min: 45, t: 'Last old mistakes', g: 'Only those that are due. Then stop.', go: 'due'}, {id: 'pack', min: 15, t: 'Get your things ready', g: 'Admit card, photo ID, pens, the way to the centre. Then rest and sleep early.'}].slice(0, d.h < 2 ? 2 : 3);
    B.push({id: 'start', min: d.kind === 'paper' && d.mocks.length > 1 ? 15 : s0, t: d.rev.length ? 'Old mistakes and lessons to revise' : 'Old mistakes', g: d.rev.length ? 'Solve the questions that are due. Then write the main formulas of each lesson below from memory, and check them.' : 'Solve the questions that are due today. If nothing is due, solve 10 mixed ones.', go: 'due', rev: d.rev});
    if (d.kind === 'study') {
      let c = null; const z = cfg().run / 110, push = () => { if (c) { c.min = Math.max(10, Math.round(c.m / 5) * 5); B.push(c); } c = null; };
      for (const i of d.items) { const m = i.w * d.f; if (c && (i.l ? c.m > 30 * z || c.m + m > 100 * z : c.m + m > (c.need.includes(i.t) ? 115 : 80) * z)) push(); c ||= {m: 0, need: [], ids: [], seg: []}; c.m += m; const e = c.seg[c.seg.length - 1]; if (i.l) { c.need.push(i.l); c.seg.push({l: i.l}); } else { c.ids.push(i.q); if (e && e.t === i.t) e.q.push(i); else c.seg.push({t: i.t, q: [i], own: !!e && e.l === i.t}); } } push();
      for (const b of B.slice(1)) { b.t = b.seg.map(e => e.l ? 'Learn: ' + name(e.l) : e.own ? `Then solve ${many(e.q.length, 'question')} on it` : `Solve: ${name(e.t)}, ${many(e.q.length, 'question')}`).join('<br>'); b.id = 'c' + (b.need[0] || b.ids[0]); b.g = b.need.length ? 'Follow each derivation with a pen, then write it with the lesson closed.' : 'Submit first, then read the solution, also of the right ones.'; }
      const un = unitOf(d), MORE = [{t: 'Weak topics', g: 'You are ahead. Solve 10 questions from the topics where you lose most marks.', go: 'weak'}, {t: `Past exam questions: ${u('title', un)}`, g: 'Solve 12 and get at least two thirds of the marks.', go: 'pyq' + un}, {t: 'Derivations from memory', g: 'Take a lesson you have learnt. Write its main derivation with the lesson closed, then check it.', href: '#/u/' + u('id', un), link: 'Lessons'}];
      /* time to spare is filled up, with changing work */
      for (let k = 0, room = full - e0 - B.reduce((s, b) => s + b.min, 0); room >= 30; k++) { const min = Math.min(room < 105 ? 90 : 60, Math.round(room / 15) * 15); B.push({id: 'extra' + (k || ''), min, ...MORE[k % 3]}); room -= min; }
      return B.concat(mine, E);
    }
    const C = [];
    if (d.kind === 'paper') {
      /* after the mocks: repair, then the units that brought the fewest marks today. Before the first mock is submitted their names are not known */
      const m = d.mocks.length, rest = full - 15 * (m > 1) - s0 * (m === 1) - 180 * m, rep = Math.max(15, Math.min(m > 1 ? 60 : 120, Math.floor(Math.max(0, rest) / m / 5) * 5)), low = weakIn(a.tests.filter(t => t.paper && a.key(t.d) === d.k)).slice(0, cfg().wu);
      d.mocks.forEach((x, i) => { C.push({id: i ? 'full' + i : 'full', min: 180, t: `Full length mock ${x.no1 || x.n}, 3 hours without a break`, g: `The JAM ${x.y || ''} paper: 60 questions, 100 marks, full screen. Goal: ${x.goal} marks. Start with sections C and B, then A.`, href: '#/mock', link: 'Open the mocks', test: 2, nth: i}, {id: i ? 'rep' + i : 'rep', min: rep, t: 'Repair: every wrong and every empty question', g: 'Read the solution, then solve it again without looking. Write one line: why was it wrong?', href: '#/mistakes', link: 'My mistakes'}); });
      if (low.length) low.forEach(([i]) => C.push(fix(i, 60))); else C.push({id: 'low', min: 60 * cfg().wu, t: `Revise your weakest ${cfg().wu > 1 ? cfg().wu + ' units' : 'unit'}`, g: 'When you have submitted the mock, the units that lost the most marks appear here.', href: '#/revise', link: 'My weakest units'});
      C.push({id: 'weak', min: 60, t: 'Weak topics', g: 'Solve 10 questions from the topics that cost most marks.', go: 'weak'}, {id: 'mix', min: 60, t: 'Mixed questions', g: 'Solve 12 questions at exam speed.', go: 'mix'}); }
    else if (d.kind === 'weak' && d.us.length) for (let k = 0; k < 3; k++) d.us.forEach(i => C.push(...(k === 0 ? [{id: 'l' + i, min: 60, t: `Weakest lessons: ${u('title', i)}`, g: `${weakLessons(i).slice(0, 3).map(name).join(', ')}. Read each one, close it, write its formulas and main derivation.`, href: '#/revise/' + u('id', i), link: 'Open the lessons'}, fix(i, 60)] : k === 1 ? [{id: 'b' + i, min: 45, t: `Your wrong questions: ${u('title', i)}`, g: 'Solve them again without looking at the solution.', href: '#/mistakes/' + u('id', i), link: 'My mistakes'}] : [{id: 'y' + i, min: 60, t: `Past exam questions: ${u('title', i)}`, g: 'Solve 12 and get at least two thirds of the marks.', go: 'pyq' + i}])));
    else if (d.kind === 'weak') for (let k = 1; k <= 5; k++) C.push({id: 'l' + k, min: 60, t: `Weak topic ${k}: the lesson again`, g: 'Take the weakest topic you have not repeated today. Read it, close it, write the formulas and the main derivation.', href: '#/stats', link: 'My progress'}, {id: 'q' + k, min: 60, t: `Weak topics: questions, round ${k}`, g: 'Solve 10 and get at least 70 % of the marks.', go: 'weak'});
    else { const F = [i => ({id: 'f' + i, min: 45, t: `Formulas: ${u('title', i)}`, g: 'Hide them. Write each one from memory, then tap to check.', href: '#/formulas/' + u('id', i), link: 'Formulas'}), i => ({id: 'y' + i, min: 60, t: `Past exam questions: ${u('title', i)}`, g: 'Solve 12 and get at least two thirds of the marks.', go: 'pyq' + i}), i => ({id: 'b' + i, min: 45, t: `Your wrong questions: ${u('title', i)}`, g: 'Solve them again without looking at the solution.', href: '#/mistakes/' + u('id', i), link: 'My mistakes'}), i => ({id: 'd' + i, min: 60, t: `Derivations: ${u('title', i)}`, g: 'Open the three lessons you know least. Write the main derivation with the lesson closed.', href: '#/u/' + u('id', i), link: 'Lessons'}), i => ({id: 'm' + i, min: 60, t: `Mixed questions: ${u('title', i)}`, g: 'Solve 12 at exam speed.', go: 'unit' + i})]; F.forEach(f => d.us.forEach(i => C.push(f(i)))); C.push({id: 'weak', min: 60, t: 'Weak topics', g: 'Solve 10 questions from your weakest topics.', go: 'weak'}); }
    let used = B[0].min; for (const b of C) { const room = full - used - (d.kind === 'paper' ? 0 : e0); if (room < 15 && b.test !== 2) break; if (b.min > room && b.test !== 2) b.min = Math.floor(room / 5) * 5; B.push(b); used += b.min; }
    return d.kind === 'paper' ? B.concat(mine) : B.concat(mine, E); /* the mock is the test of its day */
  }
  const isRev = t => (a.rv[t] || []).filter(r => a.key(r[0]) === a.today()).pop(), learntNow = t => !!a.done[t];
  function fin(d, b) {
    if (b.need) return b.ids.every(q => a.last[q]) && b.need.every(learntNow);
    const v = a.ticks[d.k + ':' + b.id]; if (v) return !!v[0]; if (b.tst) return a.testLog().some(t => t.k === b.tst.k && a.key(t.at) === d.k && (!b.tst.r || t.r === b.tst.r)); if (b.test) return a.tests.filter(t => a.key(t.d) === d.k && t.paper).length > b.nth; return false;
  }
  function timed(d, R) { const c = cfg(), w = new Date(d.k + 'T12:00').getDay(); let m = (c.starts ? +c.starts[w] : +c.h0) * 60, run = 0; const r = []; for (const b of blocks(d, R)) { if (run >= .95 * c.run || run > 30 && b.min >= 180) { r.push({brk: 1, a: m, b: m += +c.brk}); run = 0; } r.push({...b, a: m, b: m += b.min}); run += b.min; } return r; }
  const share = (d, R) => { const l = blocks(d, R), t = l.reduce((s, b) => s + b.min, 0), f = l.reduce((s, b) => s + b.min * (fin(d, b) ? 1 : b.need ? (b.ids.filter(q => a.last[q]).length + 3 * b.need.filter(learntNow).length) / (b.ids.length + 3 * b.need.length) : 0), 0); return [f, t]; };
  function run(d, b) {
    const back = location.hash.startsWith('#/day') ? location.hash : '#/', all = Object.keys(a.QI).filter(q => !hold.has(q)), Q = a.QI, g = b.go || '';
    if (b.ids && b.ids.length) return a.start(`${date(d.k, {weekday: 'long'})}: ${name(Q[b.ids[0]] && a.IX[Q[b.ids[0]].u].topics[Q[b.ids[0]].t].id)}`, b.ids, back, Math.max(0, b.ids.findIndex(q => !a.last[q])));
    if (b.tst) return exam(d, b.tst, back);
    if (g === 'due') { const l = a.due(); return l.length ? a.start('Old mistakes', l.slice(0, 30), back) : a.start('Nothing is due: 10 mixed questions', a.pick(seen(), 10), back); }
    if (g === 'weak') { const l = a.topicIds(weakest()).filter(q => !hold.has(q)); return a.start('Weak topics', a.pick(l.length ? l : seen(), 10), back); }
    if (g.startsWith('fix')) return repair(+g.slice(3), back);
    if (g.startsWith('unit')) return a.start(a.IX[g[4]].title + ': 12 mixed', a.pick(all.filter(q => Q[q].u == g[4]), 12), back);
    if (g.startsWith('pyq')) return a.start(a.IX[g[3]].title + ': past exam questions', a.pick(all.filter(q => Q[q].u == g[3] && Q[q].p), 12), back);
    a.start('10 mixed questions', a.pick(seen(), 10), back);
  }
  const weakest = () => a.IX.flatMap(u => u.topics).map(t => [t.id, a.stat(t.q.map(q => q[0]))]).filter(x => x[1].n > 2).sort((x, y) => x[1].pc - y[1].pc).slice(0, 5).map(x => x[0]);
  /* ---- weak units: measured by the mocks, or by all answers as long as there is no mock ---- */
  const mocksDone = () => a.tests.filter(t => t.paper && papers.some(p => p[0] === t.paper)).sort((x, y) => x.d - y.d);
  /* [[unit, share of the marks, got, max], ...], the weakest first */
  const weakIn = l => Object.entries(planCompute.byUnit(a.IX, papers, a.log, l)).filter(e => e[1][1]).map(([u, [g, m]]) => [+u, Math.max(0, g / m), g, m]).sort((x, y) => x[1] - y[1]);
  const strength = () => { const l = mocksDone().slice(-3); if (l.length) return {n: l.length, l: weakIn(l)}; return {n: 0, l: a.IX.map((u, i) => [i, a.stat(u.topics.flatMap(t => t.q.map(q => q[0])))]).filter(x => x[1].n > 9).map(([i, s]) => [i, Math.max(0, s.pc / 100), s.got, s.max]).sort((x, y) => x[1] - y[1])}; };
  /* lessons of a unit: those with the lowest share of marks first, then those without enough answers, the ones with most past exam marks first */
  const weakLessons = u => a.IX[u].topics.map(t => { const s = a.stat(t.q.map(q => q[0])); return [t.id, s.n > 2 ? s.pc / 100 : .6, -t.q.reduce((x, q) => x + (q[3] ? q[1] : 0), 0)]; }).sort((x, y) => x[1] - y[1] || x[2] - y[2]).map(x => x[0]);
  /* 12 past exam questions of the unit: first those that were wrong, then from its weakest lessons */
  function repair(u, back) {
    const free = q => a.QI[q].p && !hold.has(q), ids = a.IX[u].topics.flatMap(t => t.q.map(q => q[0])).filter(free), bad = a.pick(ids.filter(q => a.last[q] && !a.last[q][5]), 6), low = a.topicIds(weakLessons(u).slice(0, 4)).filter(q => free(q) && !bad.includes(q)), some = [...bad, ...a.pick(low, 12 - bad.length)];
    a.start('Revise: ' + a.IX[u].title, some.length < 12 ? [...some, ...a.pick(ids.filter(q => !some.includes(q)), 12 - some.length)] : some, back);
  }
  const fix = (i, min, id = 'fix') => ({id: id + i, min, t: `Revise a weak unit: ${a.IX[i].title}`, g: 'Its main formulas from memory, then 12 past exam questions: first the ones you had wrong, then from its weakest lessons.', go: 'fix' + i, href: '#/revise/' + a.IX[i].id, link: 'Weakest lessons'});
  const unitBars = (l, link = true) => `<ul class="wku">${l.map(([i, s, g, m]) => `<li style="${uv(i)}"><b>${a.IX[i].title}</b><span class="bar"><i style="width:${Math.round(100 * s)}%"></i></span><span class="num">${f1(g)} of ${f1(m)} marks, ${Math.round(100 * s)} %</span>${link ? `<a class="btn" href="#/revise/${a.IX[i].id}">Revise</a>` : ''}</li>`).join('')}</ul>`;
  /* the page of a weak unit, #/revise/<unit>; without a unit the comparison of all */
  function revise(id) {
    const i = a.IX.findIndex(u => u.id === id), S = strength(), from = S.n ? `Marks in your last ${S.n === 1 ? 'mock' : S.n + ' mocks'}. A question left empty counts as 0.` : 'From all your answers. After your first full mock, the mocks decide.';
    if (i < 0) return show(`${crumbs([['#/plan', 'My plan'], ['', 'Weakest units']])}<h1>Your weakest units</h1>${S.l.length ? `<p class="lead">${from}</p>${unitBars(S.l)}` : '<p class="lead">There is nothing to compare yet. Take a full mock, or solve at least 10 questions of a unit.</p><p><a class="btn pri" href="#/mock">Open the mocks</a></p>'}`, 'Weakest units');
    const R = calc(), me = S.l.find(x => x[0] === i), l = weakLessons(i).slice(0, 5), F = () => cfg().focus.filter(f => f.k >= a.today()), days = R.days.slice(0, 6).filter(d => d.h && d.kind !== 'light');
    show(`${crumbs([['#/plan', 'My plan'], ['#/revise', 'Weakest units'], ['', a.IX[i].title]])}<h1>Revise ${a.IX[i].title}</h1>${me ? `<p class="lead">${from}</p>${unitBars([me], false)}` : ''}
    <section class="sec"><h2>1. Weakest lessons</h2><p class="mut">Read them again, then write the formulas with the lesson closed.</p><ul class="list">${l.map(t => { const s = a.stat(a.topicIds([t])); return `<li><a href="${link(t)}"><b>${name(t)}</b><small class="num">${s.n > 2 ? `${Math.round(s.pc)} % of the marks in ${many(s.n, 'answer')}` : 'Hardly practised yet'}</small></a></li>`; }).join('')}</ul></section>
    <section class="sec"><h2>2. Questions</h2><p class="mut">Past exam questions: first the ones you had wrong, then from the lessons above.</p><div class="row"><button class="btn pri" id="fx">Solve 12 questions</button><a class="btn" href="#/mistakes/${id}">All my mistakes</a><a class="btn" href="#/formulas/${id}">Formulas</a></div></section>
    <section class="sec"><h2>3. Check it</h2><div class="row"><a class="btn" href="#/practice/quiz/chapter/${id}">Take a chapter test</a></div></section>
    ${days.length ? `<section class="sec"><h2>Put it into my plan</h2><p class="mut">One hour for this unit on the days you choose. The other work moves.</p><div class="pick" id="fd">${days.map(d => `<label><input type="checkbox" value="${d.k}"${F().some(f => f.u === i && f.k === d.k) ? ' checked' : ''}><span>${d.k === a.today() ? 'Today' : date(d.k, {weekday: 'short', day: 'numeric', month: 'short'})}</span></label>`).join('')}</div></section>` : ''}`, 'Revise ' + a.IX[i].title);
    $('#fx').onclick = () => repair(i, '#/revise/' + id); $$('#fd input').forEach(c => c.onchange = () => own.write({focus: [...F().filter(f => !(f.u === i && f.k === c.value)), ...(c.checked ? [{u: i, k: c.value}] : [])]}));
  }
  /* if the lessons of the day have too few past exam questions, their units fill the test up, then everything met so far */
  function exam(d, t, back) {
    if (t.k === 'week') return a.openWeek(t.n, back);
    const unit = l => l.flatMap(u => a.topicIds(a.IX[u].topics.map(x => x.id)));
    if (t.k === 'chapter') return a.openTest({kind: 'chapter', ref: t.r, title: 'Chapter test: ' + a.IX[t.u].title, scope: 'The whole chapter', lists: [unit([t.u])], n: t.n, back, home: back});
    const l = d.kind === 'weak' && !d.us.length ? weakest() : d.us ? [] : [...new Set([...d.items.map(i => i.t), ...d.rev])];
    a.openTest({kind: 'day', ref: d.k, title: 'Test of the day', scope: title(d), lists: [d.us && d.us.length ? unit(d.us) : a.topicIds(l), a.unitsWith(l), seen(), Object.keys(a.QI)], n: t.n, back, home: back});
  }
  /* mixed questions come from topics you have met; at the very start from everywhere */
  const seen = () => { const l = a.IX.flatMap(u => u.topics).filter(t => a.done[t.id] || t.q.some(q => a.last[q[0]])).flatMap(t => t.q.map(q => q[0])).filter(q => !hold.has(q)); return l.length >= 40 ? l : Object.keys(a.QI).filter(q => !hold.has(q)); };

  function timeline(box, d, R) {
    const live = d.k === a.today(), L = timed(d, R), M = new Date(), now = M.getHours() * 60 + M.getMinutes();
    const draw = () => {
      box.innerHTML = `<ol class="hrs">${L.map((b, k) => {
        const on = live && now >= b.a && now < b.b, tm = `<time>${on ? '<em>Now</em>' : ''}<b>${clock(b.a)}</b><span>${dur(b.b - b.a)}</span></time>`; if (b.brk) return `<li class="brk${on ? ' now' : ''}">${tm}<p>Break</p></li>`;
        const ok = live && fin(d, b), an = (b.ids || []).filter(q => a.last[q]), due = b.id === 'start' && live ? a.due().length : 0;
        return `<li class="${ok ? 'okd' : ''}${on ? ' now' : ''}">${tm}<div><h3>${b.t}</h3><p>${b.g}</p>
          ${(b.rev || []).length ? `<ul class="rv">${b.rev.map(t => { const r = live && isRev(t); return `<li><a href="${link(t)}/formulas">${name(t)}</a>${live ? `<span><button data-rv="${t}" data-v="1" aria-pressed="${!!r && r[1] === 1}">Remembered</button><button data-rv="${t}" data-v="0" aria-pressed="${!!r && !r[1]}">Forgot</button></span>` : ''}</li>`; }).join('')}</ul>` : ''}
          ${an.length && live ? `<p class="sm num"><b>${an.length} of ${b.ids.length} answered, ${f1(an.reduce((s, q) => s + a.last[q][2], 0))} / ${an.reduce((s, q) => s + a.QI[q].m, 0)} marks</b></p>` : ''}
          ${live ? `<div class="row">${(b.need || []).map(t => `<a class="btn" href="${link(t)}">Open the lesson</a><button class="btn${learntNow(t) ? ' mk' : ''}" data-ln="${t}">${learntNow(t) ? '✓ Learnt (undo)' : 'Mark as learnt'}</button>`).join('')}${b.href ? `<a class="btn" href="${b.href}">${b.link}</a>` : ''}${(b.ids && b.ids.length) || b.go || b.tst ? `<button class="btn" data-run="${k}">${b.tst ? ok ? 'Take it again' : 'Start the test' : b.go === 'due' ? due ? many(due, 'old mistake') : '10 mixed questions' : an.length && an.length < b.ids.length ? 'Go on solving' : an.length ? 'Solve again' : 'Solve'}</button>` : ''}</div>` : ''}</div>
          ${!live ? '' : b.need ? `<span class="tk">${ok ? '<b class="tick">✓ Done</b>' : ''}</span>` : `<label class="tk"><input type="checkbox" data-tick="${k}" ${ok ? 'checked' : ''}><span>Done</span></label>`}</li>`;
      }).join('')}</ol>`;
      const again = sel => { draw(); meter(d, R); const f = sel && $(sel, box); f && f.focus({preventScroll: true}); };
      $$('[data-run]', box).forEach(b => b.onclick = () => run(d, L[b.dataset.run]));
      $$('[data-tick]', box).forEach(c => c.onchange = () => { a.tick(d.k + ':' + L[c.dataset.tick].id, c.checked); again(`[data-tick="${c.dataset.tick}"]`); });
      $$('[data-ln]', box).forEach(b => b.onclick = () => { a.learnt(b.dataset.ln, !learntNow(b.dataset.ln)); again(`[data-ln="${b.dataset.ln}"]`); });
      $$('[data-rv]', box).forEach(b => b.onclick = () => { a.revise(b.dataset.rv, b.dataset.v === '1'); again(`[data-rv="${b.dataset.rv}"][data-v="${b.dataset.v}"]`); });
    };
    draw();
  }
  const meter = (d, R) => { const m = $('#dmt'); if (!m) return; const [f, t] = share(d, R), p = t ? Math.round(100 * f / t) : 100; m.innerHTML = `<span class="bar"><i style="width:${p}%"></i></span><b class="num">${p} % of today done</b>`; };
  const dayRow = d => `<li><a href="#/day/${d.k}" class="k-${d.kind}" style="${uv(unitOf(d))}"><time>${date(d.k, {weekday: 'short'})}<b>${date(d.k, {day: 'numeric', month: 'short'})}</b></time><span><b>${title(d)}</b>${lessonsOf(d).length ? `<small>${lessonsOf(d).join(', ')}</small>` : ''}<small>${goal(d)[0].toUpperCase() + goal(d).slice(1)}</small></span><i class="num">${d.kind === 'free' ? '' : d.h + ' h'}</i></a></li>`;
  /* one sentence about the pace */
  function pace(R) {
    const n = many(R.skipL.length, 'lesson'), q = many(R.skipQ, 'question'), per = h => `${h} hour${h === 1 ? '' : 's'} on an average study day`;
    if (R.status === 'empty') return ['bad', 'There is nothing in your plan.', 'Every unit is left out. Take at least one back in.'];
    if (R.status === 'done') return ['ok', 'Everything has been learnt and solved once.', 'All days left are for revision and full mocks.'];
    if (R.status === 'over') return ['bad', 'Not everything fits into your hours.', `${R.skipL.length && R.skipQ ? n + ' and ' + q + ' are' : (R.skipL.length ? n : q) + (R.skipL.length + R.skipQ === 1 ? ' is' : ' are')} left out for now. The plan keeps the topics that brought most marks in past papers. ${R.need && R.need <= 12 ? `With ${per(R.need)} everything fits.` : 'There is not enough time left for all of it, and that is fine.'}`];
    return R.status === 'tight' ? ['mid', 'Everything fits, but there is little spare time.', `You need ${per(R.need)} and have ${f1(R.avg)}. A missed day is spread over the days that are left.`] : ['ok', 'You have enough time.', `${per(R.need)[0].toUpperCase() + per(R.need).slice(1)} would be enough, you have ${f1(R.avg)}. The rest is time for weak topics and more revision.`];
  }
  const more = R => R.status === 'over' || R.status === 'tight' ? '<p><a class="btn" href="#/plan/my/s3">Find more hours</a></p>' : '';
  const save = (k, v) => { a.set[k] = v; a.saveSet(); };
  const bindHours = redo => { const s = $('#hd1'), b = $('#hd2'), set = h => { save('hday', [a.today(), h]); redo(); }; if (s) s.onchange = () => set(+s.value); if (b) { b.disabled = +s.value >= 16; b.onclick = () => { set(Math.min(16, +s.value + 1)); const n = $('#hd2'); if (n) n.focus({preventScroll: true}); }; } };
  const over = R => { show(`<h1>${R.left === 0 ? 'Today is the exam. Good luck!' : 'The exam day has passed'}</h1><p class="lead">${R.left === 0 ? 'Start with sections C and B: a wrong answer costs nothing there. Never leave one of them empty.' : 'Set the next exam day, and the plan starts again from what you already know.'}</p><div class="fields"><label>Day of the exam<input type="date" id="ex" value="${cfg().exam}"></label></div>`, 'My plan'); $('#ex').onchange = e => { if (e.target.value) { save('exam', e.target.value); location.hash === '#/' || !location.hash ? home() : page(); } }; };

  function home() {
    const R = calc(); if (R.left <= 0) return over(R);
    const d = R.days[0], L = timed(d, R), next = L.find(b => !b.brk && !fin(d, b)), [kind, p1, p2] = pace(R), s = a.stat(), t0 = a.days().find(x => x.k === a.today()), ls = lessonsOf(d);
    show(`<section class="poster next" style="${uv(unitOf(d))}">${ART(unitOf(d))}<div><p>${date(d.k)}, ${many(R.left, 'day')} to the exam</p><h1>${d.wait ? `Your plan starts on ${date(R.start, {day: 'numeric', month: 'long'})}` : title(d)}</h1><p>${ls.length ? ls.slice(0, 3).join(', ') + (ls.length > 3 ? ` and ${ls.length - 3} more` : '') : goal(d)[0].toUpperCase() + goal(d).slice(1)}</p><div class="row">${next ? `<button class="btn pri" id="nx">${next.need && next.need.some(t => !learntNow(t)) ? 'Open the next lesson' : 'Start the next block'}</button>` : ''}<a class="btn" href="#/plan">See the whole plan</a></div></div></section>
    ${own.mine() ? '' : `<section class="nudge"><div><h2>This is still the standard plan</h2><p>It thinks you have ${cfg().hpd} hours every day and that all seven units are new to you. Tell it about your week and what you already know.</p></div><a class="btn pri" href="#/plan/my">Make it my plan</a></section>`}
    <section class="plan pc ${kind}"><div><h2>${p1}</h2><p>${p2}</p>${more(R)}</div><dl><div><dt>lessons left</dt><dd class="num">${R.lessons}</dd></div><div><dt>questions left</dt><dd class="num">${R.questions}</dd></div><div><dt>${R.studyDays === 1 ? 'study day' : 'study days'}, then ${R.revDays} to revise</dt><dd class="num">${R.studyDays || 0}</dd></div></dl></section>
    <section class="sec" id="now"><div class="sech"><h2>Today</h2><div class="hd1"><label>Time today ${hSel('hd1', d.h, true)}</label><button class="btn" id="hd2">1 hour more</button></div></div>${d.kind === 'free' ? `<p class="lead">${d.wait ? 'Nothing is planned before the starting day.' : 'A free day.'} If you have time after all, choose the hours above and the plan fills them.</p>` : '<div id="dmt"></div><div id="hl"></div>'}</section>
    ${R.days.length > 1 ? `<section class="sec"><div class="sech"><h2>Next days</h2><a href="#/plan">See all days until the exam</a></div><ul class="dl">${R.days.slice(1, 6).map(dayRow).join('')}</ul></section>` : ''}
    ${s.n ? `<section class="sec"><div class="sech"><h2>Your progress</h2><a href="#/stats">See weak and strong topics</a></div><div class="tiles"><div class="tile"><b>${t0 ? t0.n : 0}</b><span>questions today</span></div><div class="tile"><b>${t0 ? f1(t0.got) : 0}</b><span>marks today</span></div><div class="tile"><b>${a.streak()}</b><span>days in a row</span></div><div class="tile"><b>${Math.round(s.pc)} %</b><span>of all marks tried (goal ${cfg().goal} %)</span></div></div></section>` : ''}
    ${mocksDone().length ? `<section class="sec"><div class="sech"><h2>Weakest units in your mocks</h2><a href="#/revise">Compare all units</a></div>${unitBars(strength().l.slice(0, cfg().wu))}</section>` : ''}
    <section class="sec"><div class="sech"><h2>The whole syllabus</h2></div>${a.shelf()}</section>`, '');
    if ($('#nx')) $('#nx').onclick = () => { const b = timed(d, R).find(x => !x.brk && !fin(d, x)); if (!b) return home(); const t = (b.need || []).find(x => !learntNow(x)); if (t) location.hash = link(t); else if ((b.ids && b.ids.length) || b.go || b.tst) run(d, b); else if (b.href) location.hash = b.href; else $('#now').scrollIntoView(); };
    if ($('#hl')) { timeline($('#hl'), d, R); meter(d, R); } bindHours(home);
  }
  function calendar(R) {
    const T = R.T, S = R.start ? Math.max(T - 180, Math.min(T, a.dayNo(R.start))) : T, mon = S - (new Date(S * 864e5).getUTCDay() + 6) % 7, end = T + R.left, cells = [], solved = {}; a.log.forEach(x => { const k = a.key(x[1]); solved[k] = (solved[k] || 0) + 1; });
    for (let n = mon; n <= end; n++) {
      const k = new Date(n * 864e5).toISOString().slice(0, 10), dt = +k.slice(8), m = dt === 1 || n === mon ? ' ' + date(k, {month: 'short'}) : '', d = R.days[n - T];
      if (n < T) cells.push(`<li class="old"><b class="num">${dt}${m}</b><span>${solved[k] ? solved[k] + ' solved' : ''}</span></li>`);
      else if (n === end) cells.push(`<li class="exm"><b class="num">${dt}${m}</b><span>Exam</span></li>`);
      else cells.push(`<li><a href="#/day/${k}" class="k-${d.kind}${n === T ? ' cur' : ''}" style="${uv(unitOf(d))}" aria-label="${date(k)}: ${title(d)}"><b class="num">${dt}${m}</b><span>${d.wait ? 'Not started' : {free: 'Free', light: 'Light', paper: (d.mocks || []).length > 1 ? 'Mocks ' + d.mocks.map(m => m.y || m.n).join(', ') : 'Mock ' + (d.mocks || []).map(m => m.y || m.n), weak: 'Weakest units'}[d.kind] || (d.kind === 'units' ? 'Revise ' : '') + (unitsOf(d).map(u => ['Maths', 'Mechanics', 'Waves', 'Electricity', 'Thermal', 'Modern', 'Electronics'][u]).join(', ') || 'Mixed')}</span></a></li>`);
    }
    return `<ol class="cal" id="cal7"><li class="wd" aria-hidden="true">Mon</li>${['Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => `<li class="wd" aria-hidden="true">${x}</li>`).join('')}${cells.join('')}</ol>`;
  }
  function page(sub, at) {
    if (sub === 'my') return PlanCustom.page(a, own, {calc, pace, unitsOf, title, many, date, clock}, at);
    const R = calc(); if (R.left <= 0) return over(R); const [kind, p1, p2] = pace(R), cut = R.days.findIndex(d => ['units', 'paper', 'weak', 'light'].includes(d.kind) && !d.early);
    const mocks = !R.papers ? '' : R.early ? `, with ${many(R.papers, 'full mock')} in all` : ` with ${many(R.papers, 'full mock')}`;
    show(`<header class="ph"><div><h1>${many(R.left, 'day')} to the exam</h1><p style="margin-top:12px">${R.studyDays ? `${many(R.studyDays, 'day')} of study, then ${many(R.revDays, 'day')} of revision${mocks}.` : `${many(R.revDays, 'day')} of revision${mocks}.`} ${R.start && a.dayNo(R.start) <= R.T ? `Today is day ${R.T - a.dayNo(R.start) + 1} since you started. ` : ''}The plan is made new every day from what you have finished.</p></div><div class="row"><a class="btn pri" href="#/plan/my">${own.mine() ? 'Change my plan' : 'Make it my plan'}</a></div></header>
    <p class="mine">${own.words(R)}</p><p class="psync" id="psync"></p>
    <div class="pcb ${kind}" role="status"><b>${p1}</b><p>${p2}</p>${more(R)}</div>${calendar(R)}
    ${cut > 0 ? `<h2>Study</h2><ul class="dl">${R.days.slice(0, cut).map(dayRow).join('')}</ul>` : ''}<h2>Revise</h2><ul class="dl">${R.days.slice(Math.max(0, cut)).map(dayRow).join('')}</ul>
    ${R.skipL.length ? `<h2>Left out for now</h2><p class="mut">These lessons brought the fewest marks in the past questions here. They come back by themselves when you have more time.</p><p class="so">${R.skipL.map(t => `<a href="${link(t)}">${name(t)}</a>`).join('')}</p>` : ''}`, 'My plan'); a.planSync();
  }
  function day(k) {
    const R = calc(); if (R.left <= 0) return over(R); const i = R.days.findIndex(d => d.k === k); if (i < 0) return page(); const d = R.days[i], pv = R.days[i - 1], nx = R.days[i + 1], lk = (x, t, c = '') => `<a class="${c}" href="#/day/${x.k}"><small>${t}, ${date(x.k, {weekday: 'long', day: 'numeric', month: 'long'})}</small><b>${title(x)}</b></a>`;
    show(`<header class="poster" style="${uv(unitOf(d))}">${ART(unitOf(d))}<div>${crumbs([['#/plan', 'My plan'], ['', date(d.k)]])}<h1>${title(d)}</h1><p>${i ? `In ${many(i, 'day')}` : 'Today'}, ${d.kind === 'free' ? 'no study planned' : `${d.h} hours: ${goal(d)}`}</p></div></header>${i ? '<p class="mut">This is a preview. It changes with what you finish until then.</p>' : `<div class="sech"><div id="dmt"></div><div class="hd1"><label>Time today ${hSel('hd1', d.h, true)}</label><button class="btn" id="hd2">1 hour more</button></div></div>`}<div id="hl"></div><nav class="pager" aria-label="Other days">${pv ? lk(pv, 'Before') : '<i></i>'}${nx ? lk(nx, 'After', 'nx') : ''}</nav>`, date(d.k));
    if (d.kind !== 'free') { timeline($('#hl'), d, R); meter(d, R); } bindHours(() => day(k));
  }
  function guide() { show(`<article class="les"><h1>How to score</h1><p>The paper has 60 questions, 100 marks and 3 hours. A first goal of 60 marks could look like this. Set your own goal under <a href="#/plan/my">Change my plan</a>.</p><div class="tw"><table><tr><th>Section</th><th>Questions</th><th>Marks</th><th>Wrong answer</th><th>For 60 marks</th></tr><tr><td>A: one right answer</td><td>30</td><td>50</td><td>−⅓ or −⅔</td><td>32</td></tr><tr><td>B: one or more right</td><td>10</td><td>20</td><td>0</td><td>10</td></tr><tr><td>C: numerical</td><td>20</td><td>30</td><td>0</td><td>18</td></tr></table></div><h2>In the exam</h2><ul class="ideas"><li>Start with C and B: a wrong answer costs nothing there. Never leave one empty.</li><li>In A answer when you can rule out two options. With no idea, leave it.</li><li>Go through the paper three times: easy ones first, then the ones you can do with work, then the rest.</li><li>108 seconds per mark is the pace. The clock on each question trains exactly this.</li><li>Check units, powers of ten, and whether the question asks for radius or diameter, peak or rms.</li></ul><h2>How the plan works</h2><ul class="ideas"><li><b>It counts the days.</b> Some days before the exam are kept for revision and full mocks, one in five if you do not change it. The other days share the lessons and questions you have not done.</li><li><b>It is yours.</b> Set the hours of each weekday, days off, the order of the units and what you already know under <a href="#/plan/my">Change my plan</a>.</li><li><b>It tests you.</b> Every day ends with a short test, every week with a longer one, and every finished unit with a chapter test. All their questions come from real exam papers.</li><li><b>It keeps papers fresh.</b> The questions of the papers planned as mocks do not appear in your daily work or in these tests before.</li><li><b>Missed a day?</b> Do nothing. Tomorrow the work is spread over the days that are left.</li><li><b>It repairs weak units.</b> After each mock it compares the units. The weakest ones come back on the same day and on the repair days between the mocks. You find them under <a href="#/revise">Weakest units</a>.</li><li><b>Learnt lessons come back</b> after 2, 7, 18 and 40 days, or in the rhythm you choose. Weak topics come back sooner, forgotten ones the next day.</li><li><b>Wrong questions come back</b> after 1, 3, 7 and 16 days until you have them right four times in a row.</li><li><b>Too little time?</b> The topics with the most marks in past papers stay in, the others wait.</li></ul><h2>Mistakes that keep people low</h2><ul class="ideas"><li>Reading solutions instead of solving. Reading feels like knowing. It is not.</li><li>Learning new things in the last week. Repair what you already met.</li><li>Not writing down why an answer was wrong.</li></ul></article>`, 'How to score'); }

  /* a page that stays open over midnight shows the new day */
  let shown = a.today(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && a.today() !== shown) { shown = a.today(); if (/^(#\/?|#\/plan)?$/.test(location.hash)) dispatchEvent(new Event('hashchange')); } });
  return {
    revise: later(revise), ready: () => ready, hold: () => { if (!hold.size) calc(); return hold; },
    home: later(home), page: later(page), day: later(day), guide, goal: () => cfg().goal,
    fields: () => `<label>Day of the exam<input type="date" id="ex" value="${cfg().exam}"></label><div><a class="btn" href="#/plan/my">Change my plan</a></div>`,
    wire(w) { w('#ex', 'exam'); }
  };
};
