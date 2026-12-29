'use strict';
/* The plan is calculated again every time it is shown: from the days left until the exam, the hours you have, and what was finished
   before today. So missed work moves on by itself, and today's list stays the same while you work through it. Nothing about the plan
   itself is stored, only your answers, learnt lessons, revisions and settings. */
const planCompute = (() => {
  const ORDER = [0, 1, 3, 2, 4, 5, 6], LESSON = 50, REVISE = 8, GAP = [2, 7, 18, 40], qMin = m => m === 1 ? 4 : 6;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const iso = n => new Date(n * 864e5).toISOString().slice(0, 10), wday = n => new Date(n * 864e5).getUTCDay();
  /* minutes at the start of a day (old mistakes and revision) and at its end (mixed questions); the rest is for new work */
  const edge = h => h < 2 ? [15, 0] : [clamp(Math.round(h * 7.5 / 15) * 15, 15, 90), clamp(Math.round(h * 7.5 / 15) * 15, 15, 60)];
  const cap = h => h > 0 ? Math.max(20, h * 60 - edge(h)[0] - edge(h)[1]) : 0;
  /* x: {IX, log, done, rv, cfg: {exam, hpd, free, hday, goal}, today, key, dayNo} */
  return x => {
    const {IX, cfg, key, dayNo} = x, T = dayNo(x.today), left = dayNo(cfg.exam) - T, before = t => key(t) < x.today;
    const got = {}, acc = {}; for (const a of x.log) if (before(a[1])) got[a[0]] = a;
    const topics = ORDER.flatMap(u => IX[u].topics.map(t => ({id: t.id, u, title: t.title, q: t.q, val: t.q.reduce((s, q) => s + (q[3] ? q[1] : 0), 0) + .01 * t.q.length})));
    const by = Object.fromEntries(topics.map(t => [t.id, t])), learnt = t => x.done[t] && before(x.done[t]);
    for (const t of topics) { const l = t.q.filter(q => got[q[0]]); acc[t.id] = l.length > 2 ? l.filter(q => got[q[0]][5]).length / l.length : null; }
    /* ---- what is left ---- */
    const all = topics.flatMap(t => [...(learnt(t.id) ? [] : [{l: t.id, t: t.id, w: LESSON}]), ...t.q.map((q, k) => ({q: q[0], n: k + 1, py: q[3], t: t.id, w: qMin(q[1])})).filter(q => !got[q.q])]);
    const total = topics.reduce((s, t) => s + LESSON + t.q.reduce((a, q) => a + qMin(q[1]), 0), 0), W = all.reduce((s, i) => s + i.w, 0);
    const out = {left, T, W, total, lessons: all.filter(i => i.l).length, questions: all.filter(i => i.q).length, days: [], skipL: [], skipQ: 0, need: null, status: 'past'};
    if (left <= 0) return out;
    /* ---- the days: how many for new work, how many for revision ---- */
    const hours = n => cfg.hday && cfg.hday[0] === iso(n) ? +cfg.hday[1] : cfg.free >= 0 && wday(n) === +cfg.free ? 0 : +cfg.hpd;
    const D = Array.from({length: left}, (_, k) => ({no: T + k, k: iso(T + k), h: hours(T + k)})), last = D[left - 1]; last.kind = 'light'; if (!last.h) last.h = 2; last.h = Math.min(last.h, 4);
    const work = D.slice(0, -1).filter(d => d.h > 0), n = work.length; D.slice(0, -1).forEach(d => { if (!d.h) d.kind = 'free'; });
    const keep = clamp(Math.round(.2 * (n + 1)), 1, 21) - 1, most = n - keep, sum = (l, f) => l.reduce((s, d) => s + f(d), 0);
    let study = 0;
    if (W && most > 0) { let c = 0, k = 0; while (k < most && c < W * 1.1) c += cap(work[k++].h); study = Math.min(most, Math.max(k, Math.round(.65 * (n + 1) * Math.min(1, W / total)), 1)); }
    const A = work.slice(0, study), P = work.slice(study), C = sum(A, d => cap(d.h));
    /* hours a normal day would need so that everything fits */
    if (W && most > 0) for (let h = 1; h <= 16; h += .5) if (sum(work.slice(0, most), d => cap(d.h === +cfg.hpd ? h : d.h)) >= W) { out.need = h; break; }
    out.status = !W ? 'done' : W > C ? 'over' : W > .85 * sum(work.slice(0, most), d => cap(d.h)) ? 'tight' : 'ok';
    /* ---- too much for the time: the topics that brought most marks in past papers come first ---- */
    let items = all;
    if (W > C) {
      const take = new Set(), rank = [...topics].sort((a, b) => b.val - a.val), of = {}; let room = C; all.forEach(i => (of[i.t] ||= []).push(i));
      const add = l => { const w = l.reduce((s, i) => s + i.w, 0); if (l.length && w <= room) { l.forEach(i => take.add(i)); room -= w; return true; } return !l.length; }, ok = new Set();
      for (const t of rank) if (add((of[t.id] || []).filter(i => i.l || i.py))) ok.add(t.id); else if (add((of[t.id] || []).filter(i => i.l))) ok.add(t.id);
      for (const t of rank) if (ok.has(t.id)) for (const i of of[t.id] || []) if (!take.has(i)) add([i]);
      items = all.filter(i => take.has(i)); out.skipL = all.filter(i => i.l && !take.has(i)).map(i => i.l); out.skipQ = all.filter(i => i.q && !take.has(i)).length;
    }
    /* ---- new work, spread evenly over the study days ---- */
    A.forEach(d => { d.kind = 'study'; d.items = []; });
    if (A.length) { const w = items.reduce((s, i) => s + i.w, 0), ends = []; let e = 0; A.forEach(d => { e += cap(d.h); ends.push(e); }); let c = 0, j = 0; for (const i of items) { const at = (c + i.w / 2) / w * C; while (j < A.length - 1 && at >= ends[j]) j++; A[j].items.push(i); c += i.w; } A.forEach(d => { const s = d.items.reduce((a, i) => a + i.w, 0); d.f = s ? clamp(cap(d.h) / s, 1, 1.4) : 1; d.paper = d.h >= 6 && d.no % 5 === 0; }); }
    /* ---- revision phase, built from the end: two papers, one day for weak topics, two papers, ... ---- */
    let p = P.length ? clamp(Math.round(P.length * .45), 1, 12) : 0, run = 0; const papers = p;
    for (let k = P.length - 1; k >= 0; k--) { if (p && P[k].h >= 3 && run < 2) { P[k].kind = 'paper'; P[k].n = p--; run++; } else if (p && run === 2) { P[k].kind = 'weak'; run = 0; } else P[k].kind = 'units'; }
    { let c = 0; P.forEach(d => { if (d.kind === 'paper') { d.n = ++c; } }); P.forEach(d => { if (d.kind === 'paper') d.goal = Math.round((cfg.goal - 15 + (c > 1 ? 15 * (d.n - 1) / (c - 1) : 15)) / 5) * 5; }); }
    const U = P.filter(d => d.kind === 'units'), weak = u => { const l = topics.filter(t => t.u === u && acc[t.id] !== null); return l.length ? l.reduce((s, t) => s + acc[t.id], 0) / l.length : .5; };
    if (U.length >= 7) { const w = [...ORDER].sort((a, b) => weak(a) - weak(b)); U.forEach((d, k) => { d.us = [k < Math.floor(U.length / 7) * 7 ? ORDER[k % 7] : w[k % 7]]; }); }
    else if (U.length) { const g = U.map(() => []), s = ORDER.map(u => IX[u].topics.reduce((a, t) => a + t.q.length, 0)), S = s.reduce((a, b) => a + b, 0); let c = 0; ORDER.forEach((u, i) => { g[Math.min(U.length - 1, Math.floor((c + s[i] / 2) / S * U.length))].push(u); c += s[i]; }); g.forEach((l, k) => { if (!l.length) l.push(ORDER[k % 7]); U[k].us = l; }); }
    /* ---- revising learnt lessons after 2, 7, 18 and 40 days; weak ones sooner, forgotten ones the next day ---- */
    const st = {}; for (const t of topics) if (learnt(t.id)) { const r = (x.rv[t.id] || []).filter(a => before(a[0])); let c = 0; for (let i = r.length - 1; i >= 0 && r[i][1]; i--) c++; st[t.id] = {c, at: dayNo(key(Math.max(x.done[t.id], r.length ? r[r.length - 1][0] : 0))), bad: r.length > 0 && !r[r.length - 1][1]}; }
    const gap = (t, s) => s.bad ? 1 : Math.max(1, Math.round(GAP[Math.min(3, s.c)] * (acc[t] !== null && acc[t] < .5 ? .5 : 1)));
    for (const d of D) {
      if (d.kind === 'free' || d.kind === 'light') { d.rev = []; if (d.kind === 'free') continue; }
      const room = Math.max(1, Math.round(edge(d.h)[0] * .8 / REVISE)); if (d.kind !== 'light') d.rev = Object.entries(st).map(([t, s]) => [t, (d.no - s.at) / gap(t, s)]).filter(a => a[1] >= 1).sort((a, b) => b[1] - a[1]).slice(0, room).map(a => a[0]);
      d.rev.forEach(t => { st[t].c++; st[t].at = d.no; st[t].bad = false; }); (d.items || []).forEach(i => { if (i.l) st[i.l] = {c: 0, at: d.no, bad: false}; });
    }
    out.days = D; out.studyDays = A.length; out.revDays = P.length + 1; out.papers = papers; out.byId = by; out.acc = acc; out.edge = edge;
    return out;
  };
})();
if (typeof module !== 'undefined') module.exports = planCompute;

if (typeof window !== 'undefined') window.makePlan = a => {
  const {$, $$, show, esc, crumbs, uv, f1, ART} = a, DEF = {exam: '2027-02-14', hpd: 8, h0: 6, brk: 60, goal: 60, free: -1, hday: null};
  const cfg = () => Object.fromEntries(Object.keys(DEF).map(k => [k, a.set[k] === undefined || a.set[k] === '' ? DEF[k] : a.set[k]]));
  /* today's list is fixed since midnight; the counters and the later days already know what was finished today */
  const calc = () => {
    const R = planCompute({IX: a.IX, log: a.log, done: a.done, rv: a.rv, cfg: cfg(), today: a.today(), key: a.key, dayNo: a.dayNo}), T = a.IX.flatMap(u => u.topics);
    R.days.slice(1).forEach(d => { if (d.items) d.items = d.items.filter(i => i.l ? !a.done[i.l] : !a.last[i.q]); });
    R.lessons = T.filter(t => !a.done[t.id]).length; R.questions = T.reduce((s, t) => s + t.q.filter(q => !a.last[q[0]]).length, 0); return R;
  };
  const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, clock = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.round(m) % 60).padStart(2, '0')}`, dur = m => m < 60 ? m + ' min' : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : m / 60 + ' h';
  const date = (k, o = {weekday: 'long', day: 'numeric', month: 'long'}) => new Date(k + 'T12:00').toLocaleDateString('en-GB', o), name = t => a.TP[t].title, link = t => `#/t/${a.IX[a.TP[t].u].id}/${t}`;
  const hOpt = [1, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14], hSel = (id, v, zero) => `<select id="${id}">${(zero ? [0] : []).concat(hOpt, hOpt.includes(+v) || !+v ? [] : [+v]).sort((x, y) => x - y).map(h => `<option value="${h}"${h === +v ? ' selected' : ''}>${h ? h + (h === 1 ? ' hour' : ' hours') : 'Free day'}</option>`).join('')}</select>`;
  const unitsOf = d => d.kind === 'study' ? [...new Set(d.items.map(i => a.TP[i.t].u))] : d.us || [], unitOf = d => unitsOf(d)[0] ?? {paper: 6, weak: 4, light: 2}[d.kind] ?? 2;
  const title = d => d.kind === 'free' ? 'Free day' : d.kind === 'light' ? 'Light revision, then rest' : d.kind === 'paper' ? `Full paper ${d.n} and repair` : d.kind === 'weak' ? 'Weak topics day' : d.kind === 'units' ? 'Revise ' + unitsOf(d).map(u => a.IX[u].title).join(' and ') : d.items.length ? unitsOf(d).map(u => a.IX[u].title).join(' and ') : 'Revision and mixed questions';
  const goal = d => { const l = (d.items || []).filter(i => i.l).length, q = (d.items || []).filter(i => i.q).length, r = d.rev && d.rev.length ? `, ${many(d.rev.length, 'lesson')} to revise` : ''; return d.kind === 'study' ? (l ? many(l, 'new lesson') + ' and ' : '') + many(q, 'question') + r : d.kind === 'paper' ? `3 hours, goal ${d.goal} of 100 marks` : d.kind === 'weak' ? 'only the topics that cost you marks' : d.kind === 'light' ? 'formulas only, nothing new' : d.kind === 'free' ? 'no study planned' : 'formulas, derivations and past questions' + r; };
  const lessonsOf = d => (d.items || []).filter(i => i.l).map(i => name(i.l));

  /* ---- the blocks of one day: {id, min, t title, g goal, ids?, need?, go?, href?, link?, rev?} ---- */
  function blocks(d, R) {
    const [s0, e0] = R.edge(d.h), B = [], full = d.h * 60;
    if (d.kind === 'free') return B;
    if (d.kind === 'light') return [{id: 'form', min: 60, t: 'Formulas of all units, once', g: 'Hide them, say them, check them. Nothing new today.', href: '#/formulas', link: 'Formulas'}, {id: 'due', min: 45, t: 'Last old mistakes', g: 'Only those that are due. Then stop.', go: 'due'}, {id: 'pack', min: 15, t: 'Get your things ready', g: 'Admit card, photo ID, pens, the way to the centre. Then rest and sleep early.'}].slice(0, d.h < 2 ? 2 : 3);
    B.push({id: 'start', min: s0, t: d.rev.length ? 'Old mistakes and lessons to revise' : 'Old mistakes', g: d.rev.length ? 'Solve the questions that are due. Then write the main formulas of each lesson below from memory, and check them.' : 'Solve the questions that are due today. If nothing is due, solve 10 mixed ones.', go: 'due', rev: d.rev});
    if (d.kind === 'study') {
      let c = null; const push = () => { if (c) { c.min = Math.max(10, Math.round(c.m / 5) * 5); B.push(c); } c = null; };
      for (const i of d.items) { const m = i.w * d.f; if (c && (i.l ? c.m > 30 || c.m + m > 100 : c.m + m > (c.need.includes(i.t) ? 115 : 80))) push(); c ||= {m: 0, need: [], ids: [], seg: []}; c.m += m; const e = c.seg[c.seg.length - 1]; if (i.l) { c.need.push(i.l); c.seg.push({l: i.l}); } else { c.ids.push(i.q); if (e && e.t === i.t) e.q.push(i); else c.seg.push({t: i.t, q: [i], own: !!e && e.l === i.t}); } } push();
      for (const b of B.slice(1)) { b.t = b.seg.map(e => e.l ? 'Learn: ' + name(e.l) : e.own ? `Then solve ${many(e.q.length, 'question')} on it` : `Solve: ${name(e.t)}, ${many(e.q.length, 'question')}`).join('<br>'); b.id = 'c' + (b.need[0] || b.ids[0]); b.g = b.need.length ? 'Follow each derivation with a pen, then write it with the lesson closed.' : 'Submit first, then read the solution, also of the right ones.'; }
      const used = B.reduce((s, b) => s + b.min, 0); if (full - e0 - used >= 30) B.push({id: 'extra', min: Math.min(90, Math.round((full - e0 - used) / 15) * 15), t: 'Weak topics', g: 'You are ahead. Solve 10 questions from the topics where you lose most marks.', go: 'weak'});
      if (d.paper) B.push({id: 'paper', min: 60, t: 'Short paper under exam conditions', g: '45 minutes, 24 marks. Then read the solutions of the wrong ones.', href: '#/test', link: 'Short paper', test: 1}); else if (e0) B.push({id: 'end', min: e0, t: 'Mixed questions, then close the day', g: 'Solve 10 mixed questions. Then hide today’s formulas and say them.', go: 'mix'});
      return B;
    }
    const C = [], u = (k, i) => a.IX[i][k];
    if (d.kind === 'paper') C.push({id: 'full', min: 180, t: 'Full paper, 3 hours without a break', g: `60 questions, 100 marks. Goal: ${d.goal} marks. Start with sections C and B, then A.`, href: '#/test', link: 'Full paper', test: 2}, {id: 'rep', min: 120, t: 'Repair: every wrong and every empty question', g: 'Read the solution, then solve it again without looking. Write one line: why was it wrong?', href: '#/mistakes', link: 'My mistakes'}, {id: 'weak', min: 60, t: 'Weak topics', g: 'Solve 10 questions from the topics that cost most marks.', go: 'weak'}, {id: 'less', min: 60, t: 'Reread two lessons', g: 'The two topics with the lowest marks. Write their main formulas.', href: '#/stats', link: 'My progress'}, {id: 'mix', min: 60, t: 'Mixed questions', g: 'Solve 12 questions at exam speed.', go: 'mix'});
    else if (d.kind === 'weak') for (let k = 1; k <= 5; k++) C.push({id: 'l' + k, min: 60, t: `Weak topic ${k}: the lesson again`, g: 'Take the weakest topic you have not repeated today. Read it, close it, write the formulas and the main derivation.', href: '#/stats', link: 'My progress'}, {id: 'q' + k, min: 60, t: `Weak topics: questions, round ${k}`, g: 'Solve 10, at least 7 right.', go: 'weak'});
    else { const F = [i => ({id: 'f' + i, min: 45, t: `Formulas: ${u('title', i)}`, g: 'Hide them. Write each one from memory, then tap to check.', href: '#/formulas/' + u('id', i), link: 'Formulas'}), i => ({id: 'y' + i, min: 60, t: `Past exam questions: ${u('title', i)}`, g: 'Solve 12, at least 8 right.', go: 'pyq' + i}), i => ({id: 'b' + i, min: 45, t: `Your wrong questions: ${u('title', i)}`, g: 'Solve them again without looking at the solution.', href: '#/mistakes/' + u('id', i), link: 'My mistakes'}), i => ({id: 'd' + i, min: 60, t: `Derivations: ${u('title', i)}`, g: 'Open the three lessons you know least. Write the main derivation with the lesson closed.', href: '#/u/' + u('id', i), link: 'Lessons'}), i => ({id: 'm' + i, min: 60, t: `Mixed questions: ${u('title', i)}`, g: 'Solve 12 at exam speed.', go: 'unit' + i})]; F.forEach(f => d.us.forEach(i => C.push(f(i)))); C.push({id: 'pap', min: 60, t: 'Short paper under exam conditions', g: '45 minutes, 24 marks. Then read the solutions of the wrong ones.', href: '#/test', link: 'Short paper', test: 1}, {id: 'weak', min: 60, t: 'Weak topics', g: 'Solve 10 questions from your weakest topics.', go: 'weak'}); }
    let used = s0; for (const b of C) { const room = full - used; if (room < 20 && b.id !== 'full') break; if (b.min > room && b.id !== 'full') b.min = Math.floor(room / 5) * 5; B.push(b); used += b.min; }
    return B;
  }
  const isRev = t => (a.rv[t] || []).filter(r => a.key(r[0]) === a.today()).pop(), learntNow = t => !!a.done[t];
  function fin(d, b) {
    if (b.need) return b.ids.every(q => a.last[q]) && b.need.every(learntNow);
    const v = a.ticks[d.k + ':' + b.id]; if (v) return !!v[0]; if (b.test) return a.tests.some(t => a.key(t.d) === d.k && (b.test === 2) === !!t.full); return false;
  }
  function timed(d, R) { const c = cfg(); let m = c.h0 * 60, run = 0; const r = []; for (const b of blocks(d, R)) { if (run >= 110 || run && b.min >= 180) { r.push({brk: 1, a: m, b: m += +c.brk}); run = 0; } r.push({...b, a: m, b: m += b.min}); run += b.min; } return r; }
  const share = (d, R) => { const l = blocks(d, R), t = l.reduce((s, b) => s + b.min, 0), f = l.reduce((s, b) => s + b.min * (fin(d, b) ? 1 : b.need ? (b.ids.filter(q => a.last[q]).length + 3 * b.need.filter(learntNow).length) / (b.ids.length + 3 * b.need.length) : 0), 0); return [f, t]; };
  function run(d, b) {
    const back = location.hash.startsWith('#/day') ? location.hash : '#/', all = Object.keys(a.QI), Q = a.QI, g = b.go || '';
    if (b.ids && b.ids.length) return a.start(`${date(d.k, {weekday: 'long'})}: ${name(Q[b.ids[0]] && a.IX[Q[b.ids[0]].u].topics[Q[b.ids[0]].t].id)}`, b.ids, back, Math.max(0, b.ids.findIndex(q => !a.last[q])));
    if (g === 'due') { const l = a.due(); return l.length ? a.start('Old mistakes', l.slice(0, 30), back) : a.start('Nothing is due: 10 mixed questions', a.pick(seen(), 10), back); }
    if (g === 'weak') { const l = a.IX.flatMap(u => u.topics).map(t => [t, a.stat(t.q.map(q => q[0]))]).filter(x => x[1].n > 2).sort((x, y) => x[1].pc - y[1].pc).slice(0, 5).flatMap(x => x[0].q.map(q => q[0])); return a.start('Weak topics', a.pick(l.length ? l : seen(), 10), back); }
    if (g.startsWith('unit')) return a.start(a.IX[g[4]].title + ': 12 mixed', a.pick(all.filter(q => Q[q].u == g[4]), 12), back);
    if (g.startsWith('pyq')) return a.start(a.IX[g[3]].title + ': past exam questions', a.pick(all.filter(q => Q[q].u == g[3] && Q[q].p), 12), back);
    a.start('10 mixed questions', a.pick(seen(), 10), back);
  }
  /* mixed questions come from topics you have met; at the very start from everywhere */
  const seen = () => { const l = a.IX.flatMap(u => u.topics).filter(t => a.done[t.id] || t.q.some(q => a.last[q[0]])).flatMap(t => t.q.map(q => q[0])); return l.length >= 40 ? l : Object.keys(a.QI); };

  function timeline(box, d, R) {
    const live = d.k === a.today(), L = timed(d, R), M = new Date(), now = M.getHours() * 60 + M.getMinutes();
    const draw = () => {
      box.innerHTML = `<ol class="hrs">${L.map((b, k) => {
        const on = live && now >= b.a && now < b.b, tm = `<time>${on ? '<em>Now</em>' : ''}<b>${clock(b.a)}</b><span>${dur(b.b - b.a)}</span></time>`; if (b.brk) return `<li class="brk${on ? ' now' : ''}">${tm}<p>Break</p></li>`;
        const ok = live && fin(d, b), an = (b.ids || []).filter(q => a.last[q]), due = b.id === 'start' && live ? a.due().length : 0;
        return `<li class="${ok ? 'fin' : ''}${on ? ' now' : ''}">${tm}<div><h3>${b.t}</h3><p>${b.g}</p>
          ${(b.rev || []).length ? `<ul class="rv">${b.rev.map(t => { const r = live && isRev(t); return `<li><a href="${link(t)}/formulas">${name(t)}</a>${live ? `<span><button data-rv="${t}" data-v="1" aria-pressed="${!!r && r[1] === 1}">Remembered</button><button data-rv="${t}" data-v="0" aria-pressed="${!!r && !r[1]}">Forgot</button></span>` : ''}</li>`; }).join('')}</ul>` : ''}
          ${an.length && live ? `<p class="sm num"><b>${an.length} of ${b.ids.length} answered, ${an.filter(q => a.last[q][5]).length} right</b></p>` : ''}
          ${live ? `<div class="row">${(b.need || []).map(t => `<a class="btn" href="${link(t)}">Open the lesson</a><button class="btn${learntNow(t) ? ' mk' : ''}" data-ln="${t}">${learntNow(t) ? '✓ Learnt (undo)' : 'Mark as learnt'}</button>`).join('')}${b.href ? `<a class="btn" href="${b.href}">${b.link}</a>` : ''}${(b.ids && b.ids.length) || b.go ? `<button class="btn" data-run="${k}">${b.go === 'due' ? due ? many(due, 'old mistake') : '10 mixed questions' : an.length && an.length < b.ids.length ? 'Go on solving' : an.length ? 'Solve again' : 'Solve'}</button>` : ''}</div>` : ''}</div>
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
  const meter = (d, R) => { const m = $('#mt'); if (!m) return; const [f, t] = share(d, R), p = t ? Math.round(100 * f / t) : 100; m.innerHTML = `<span class="bar"><i style="width:${p}%"></i></span><b class="num">${p} % of today done</b>`; };
  const dayRow = d => `<li><a href="#/day/${d.k}" class="k-${d.kind}" style="${uv(unitOf(d))}"><time>${date(d.k, {weekday: 'short'})}<b>${date(d.k, {day: 'numeric', month: 'short'})}</b></time><span><b>${title(d)}</b>${lessonsOf(d).length ? `<small>${lessonsOf(d).join(', ')}</small>` : ''}<small>${goal(d)[0].toUpperCase() + goal(d).slice(1)}</small></span><i class="num">${d.kind === 'free' ? '' : d.h + ' h'}</i></a></li>`;
  /* one sentence about the pace */
  function pace(R) {
    const c = cfg(), n = many(R.skipL.length, 'lesson'), q = many(R.skipQ, 'question');
    if (R.status === 'done') return ['ok', 'Everything has been learnt and solved once.', 'All days left are for revision and full papers.'];
    if (R.status === 'over') return ['bad', `Not everything fits into ${c.hpd} hours a day.`, `${R.skipL.length && R.skipQ ? n + ' and ' + q + ' are' : (R.skipL.length ? n : q) + (R.skipL.length + R.skipQ === 1 ? ' is' : ' are')} left out for now. The plan keeps the topics that brought most marks in past papers. ${R.need && R.need <= 12 ? `With ${R.need} hours a day everything fits.` : 'There is not enough time left for all of it, and that is fine.'}`];
    return R.status === 'tight' ? ['mid', 'Everything fits, but there is little spare time.', `You need about ${R.need} hours a day. A missed day is spread over the days that are left.`] : ['ok', 'You have enough time.', `About ${R.need} hours a day would be enough. The rest is time for weak topics and more revision.`];
  }
  const save = (k, v) => { a.set[k] = v; a.saveSet(); };
  const bindHours = redo => { const s = $('#hd1'); if (s) s.onchange = () => { save('hday', [a.today(), +s.value]); redo(); }; };
  const over = R => { show(`<h1>${R.left === 0 ? 'Today is the exam. Good luck!' : 'The exam day has passed'}</h1><p class="lead">${R.left === 0 ? 'Start with sections C and B: a wrong answer costs nothing there. Never leave one of them empty.' : 'Set the next exam day, and the plan starts again from what you already know.'}</p><div class="fields"><label>Day of the exam<input type="date" id="ex" value="${cfg().exam}"></label></div>`, 'My plan'); $('#ex').onchange = e => { if (e.target.value) { save('exam', e.target.value); location.hash === '#/' || !location.hash ? home() : page(); } }; };

  function home() {
    const R = calc(); if (R.left <= 0) return over(R);
    const d = R.days[0], L = timed(d, R), next = L.find(b => !b.brk && !fin(d, b)), [kind, p1, p2] = pace(R), s = a.stat(), t0 = a.days().find(x => x.k === a.today()), ls = lessonsOf(d);
    show(`<section class="poster next" style="${uv(unitOf(d))}">${ART(unitOf(d))}<div><p>${date(d.k)}, ${many(R.left, 'day')} to the exam</p><h1>${title(d)}</h1><p>${ls.length ? ls.slice(0, 3).join(', ') + (ls.length > 3 ? ` and ${ls.length - 3} more` : '') : goal(d)[0].toUpperCase() + goal(d).slice(1)}</p><div class="row">${next ? `<button class="btn pri" id="nx">${next.need && next.need.some(t => !learntNow(t)) ? 'Open the next lesson' : 'Start the next block'}</button>` : ''}<a class="btn" href="#/plan">See the whole plan</a></div></div></section>
    <section class="plan pc ${kind}"><div><h2>${p1}</h2><p>${p2}</p></div><dl><div><dt>lessons left</dt><dd class="num">${R.lessons}</dd></div><div><dt>questions left</dt><dd class="num">${R.questions}</dd></div><div><dt>${R.studyDays === 1 ? 'study day' : 'study days'}, then ${R.revDays} to revise</dt><dd class="num">${R.studyDays || 0}</dd></div></dl></section>
    <section class="sec" id="now"><div class="sech"><h2>Today</h2><label class="hd1">Time today ${hSel('hd1', d.h, true)}</label></div>${d.kind === 'free' ? '<p class="lead">A free day. If you have time after all, choose the hours above and the plan fills them.</p>' : '<div id="mt"></div><div id="hl"></div>'}</section>
    ${R.days.length > 1 ? `<section class="sec"><div class="sech"><h2>Next days</h2><a href="#/plan">See all days until the exam</a></div><ul class="dl">${R.days.slice(1, 6).map(dayRow).join('')}</ul></section>` : ''}
    ${s.n ? `<section class="sec"><div class="sech"><h2>Your progress</h2><a href="#/stats">See weak and strong topics</a></div><div class="tiles"><div class="tile"><b>${t0 ? t0.n : 0}</b><span>questions today</span></div><div class="tile"><b>${t0 ? f1(t0.got) : 0}</b><span>marks today</span></div><div class="tile"><b>${a.streak()}</b><span>days in a row</span></div><div class="tile"><b>${Math.round(s.pc)} %</b><span>of all marks tried (goal ${cfg().goal} %)</span></div></div></section>` : ''}
    <section class="sec"><div class="sech"><h2>The whole syllabus</h2></div>${a.shelf()}</section>`, '');
    if ($('#nx')) $('#nx').onclick = () => { const b = timed(d, R).find(x => !x.brk && !fin(d, x)); if (!b) return home(); const t = (b.need || []).find(x => !learntNow(x)); if (t) location.hash = link(t); else if ((b.ids && b.ids.length) || b.go) run(d, b); else if (b.href) location.hash = b.href; else $('#now').scrollIntoView(); };
    if ($('#hl')) { timeline($('#hl'), d, R); meter(d, R); } bindHours(home);
  }
  function calendar(R) {
    const T = R.T, mon = T - (new Date(T * 864e5).getUTCDay() + 6) % 7, end = T + R.left, cells = [], solved = {}; a.log.forEach(x => { const k = a.key(x[1]); solved[k] = (solved[k] || 0) + 1; });
    for (let n = mon; n <= end; n++) {
      const k = new Date(n * 864e5).toISOString().slice(0, 10), dt = +k.slice(8), m = dt === 1 || n === mon ? ' ' + date(k, {month: 'short'}) : '', d = R.days[n - T];
      if (n < T) cells.push(`<li class="old"><b class="num">${dt}${m}</b><span>${solved[k] ? solved[k] + ' solved' : ''}</span></li>`);
      else if (n === end) cells.push(`<li class="exm"><b class="num">${dt}${m}</b><span>Exam</span></li>`);
      else cells.push(`<li><a href="#/day/${k}" class="k-${d.kind}${n === T ? ' cur' : ''}" style="${uv(unitOf(d))}" aria-label="${date(k)}: ${title(d)}"><b class="num">${dt}${m}</b><span>${{free: 'Free', light: 'Light', paper: 'Paper ' + d.n, weak: 'Weak topics'}[d.kind] || (d.kind === 'units' ? 'Revise ' : '') + (unitsOf(d).map(u => ['Maths', 'Mechanics', 'Waves', 'Electricity', 'Thermal', 'Modern', 'Electronics'][u]).join(', ') || 'Mixed')}</span></a></li>`);
    }
    return `<ol class="cal"><li class="wd" aria-hidden="true">Mon</li>${['Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => `<li class="wd" aria-hidden="true">${x}</li>`).join('')}${cells.join('')}</ol>`;
  }
  function page() {
    const R = calc(); if (R.left <= 0) return over(R); const c = cfg(), [kind, p1, p2] = pace(R), S = R.days.slice(0, -1), cut = R.days.findIndex(d => ['units', 'paper', 'weak', 'light'].includes(d.kind));
    show(`<h1>${many(R.left, 'day')} to the exam</h1><p class="lead">${R.studyDays ? `${many(R.studyDays, 'day')} of study, then ${many(R.revDays, 'day')} of revision${R.papers ? ` with ${many(R.papers, 'full paper')}` : ''}.` : `${many(R.revDays, 'day')} of revision${R.papers ? ` with ${many(R.papers, 'full paper')}` : ''}.`} The plan is made new every day from what you have finished.</p>
    <form class="ctl"><label>Day of the exam<input type="date" id="ex" value="${c.exam}"></label><label>Hours on a normal day${hSel('hp', c.hpd)}</label><label>Free day each week<select id="fr"><option value="-1">None</option>${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((x, i) => `<option value="${i}"${i === +c.free ? ' selected' : ''}>${x}</option>`).join('')}</select></label></form>
    <div class="pcb ${kind}" role="status"><b>${p1}</b><p>${p2}</p></div>${calendar(R)}
    ${cut > 0 ? `<h2>Study</h2><ul class="dl">${R.days.slice(0, cut).map(dayRow).join('')}</ul>` : ''}<h2>Revise</h2><ul class="dl">${R.days.slice(Math.max(0, cut)).map(dayRow).join('')}</ul>
    ${R.skipL.length ? `<h2>Left out for now</h2><p class="mut">These lessons brought the fewest marks in the past questions here. They come back by themselves when you have more time.</p><p class="so">${R.skipL.map(t => `<a href="${link(t)}">${name(t)}</a>`).join('')}</p>` : ''}`, 'My plan');
    const w = (i, k, f = x => x) => { $(i).onchange = e => { if (e.target.value === '') return; save(k, f(e.target.value)); const y = scrollY; page(); scrollTo(0, y); $(i).focus({preventScroll: true}); }; }; $('.ctl').onsubmit = e => e.preventDefault(); w('#ex', 'exam'); w('#hp', 'hpd', Number); w('#fr', 'free', Number);
  }
  function day(k) {
    const R = calc(); if (R.left <= 0) return over(R); const i = R.days.findIndex(d => d.k === k); if (i < 0) return page(); const d = R.days[i], pv = R.days[i - 1], nx = R.days[i + 1], lk = (x, t, c = '') => `<a class="${c}" href="#/day/${x.k}"><small>${t}, ${date(x.k, {weekday: 'long', day: 'numeric', month: 'long'})}</small><b>${title(x)}</b></a>`;
    show(`<header class="poster" style="${uv(unitOf(d))}">${ART(unitOf(d))}<div>${crumbs([['#/plan', 'My plan'], ['', date(d.k)]])}<h1>${title(d)}</h1><p>${i ? `In ${many(i, 'day')}` : 'Today'}, ${d.kind === 'free' ? 'no study planned' : `${d.h} hours: ${goal(d)}`}</p></div></header>${i ? '<p class="mut">This is a preview. It changes with what you finish until then.</p>' : `<div class="sech"><div id="mt"></div><label class="hd1">Time today ${hSel('hd1', d.h, true)}</label></div>`}<div id="hl"></div><nav class="pager" aria-label="Other days">${pv ? lk(pv, 'Before') : '<i></i>'}${nx ? lk(nx, 'After', 'nx') : ''}</nav>`, date(d.k));
    if (d.kind !== 'free') { timeline($('#hl'), d, R); meter(d, R); } bindHours(() => day(k));
  }
  function guide() { show(`<article class="les"><h1>How to score</h1><p>The paper has 60 questions, 100 marks and 3 hours. A first goal of 60 marks could look like this. Raise your own goal in the <a href="#/settings">settings</a>.</p><div class="tw"><table><tr><th>Section</th><th>Questions</th><th>Marks</th><th>Wrong answer</th><th>For 60 marks</th></tr><tr><td>A: one right answer</td><td>30</td><td>50</td><td>−⅓ or −⅔</td><td>32</td></tr><tr><td>B: one or more right</td><td>10</td><td>20</td><td>0</td><td>10</td></tr><tr><td>C: numerical</td><td>20</td><td>30</td><td>0</td><td>18</td></tr></table></div><h2>In the exam</h2><ul class="ideas"><li>Start with C and B: a wrong answer costs nothing there. Never leave one empty.</li><li>In A answer when you can rule out two options. With no idea, leave it.</li><li>Go through the paper three times: easy ones first, then the ones you can do with work, then the rest.</li><li>108 seconds per mark is the pace. The clock on each question trains exactly this.</li><li>Check units, powers of ten, and whether the question asks for radius or diameter, peak or rms.</li></ul><h2>How the plan works</h2><ul class="ideas"><li><b>It counts the days.</b> About one day in five before the exam is kept for revision and full papers. The other days share the lessons and questions you have not done.</li><li><b>Missed a day?</b> Do nothing. Tomorrow the work is spread over the days that are left.</li><li><b>Learnt lessons come back</b> after 2, 7, 18 and 40 days. Weak topics come back sooner, forgotten ones the next day.</li><li><b>Wrong questions come back</b> after 1, 3, 7 and 16 days until you have them right four times in a row.</li><li><b>Too little time?</b> The topics with the most marks in past papers stay in, the others wait.</li></ul><h2>Mistakes that keep people low</h2><ul class="ideas"><li>Reading solutions instead of solving. Reading feels like knowing. It is not.</li><li>Learning new things in the last week. Repair what you already met.</li><li>Not writing down why an answer was wrong.</li></ul></article>`, 'How to score'); }

  /* a page that stays open over midnight shows the new day */
  let shown = a.today(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && a.today() !== shown) { shown = a.today(); if (/^(#\/?|#\/plan)?$/.test(location.hash)) dispatchEvent(new Event('hashchange')); } });
  return {
    home, page, day, guide, goal: () => cfg().goal,
    fields() { const c = cfg(); return `<label>Day of the exam<input type="date" id="ex" value="${c.exam}"></label><label>Hours on a normal day${hSel('hp', c.hpd)}</label><label>Start of the day<select id="h0">${Array.from({length: 18}, (_, i) => i + 4).map(h => `<option value="${h}"${h === +c.h0 ? ' selected' : ''}>${clock(h * 60)}</option>`).join('')}</select></label><label>Length of a break<select id="bk2">${[15, 30, 45, 60].map(m => `<option value="${m}"${m === +c.brk ? ' selected' : ''}>${m} minutes</option>`).join('')}</select></label><label>Goal (marks of 100)<input type="number" id="gl" min="20" max="100" value="${c.goal}"></label>`; },
    wire(w) { w('#ex', 'exam'); w('#hp', 'hpd', Number); w('#h0', 'h0', Number); w('#bk2', 'brk', Number); w('#gl', 'goal', x => Math.max(20, Math.min(100, +x))); }
  };
};
