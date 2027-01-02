'use strict';
/* The personal side of the plan: every choice somebody can make, where it is stored, and the page "Change my plan" (#/plan/my).
   js/plan.js only reads the result. A choice that was never made keeps the value in DEF, so an old account gets exactly the standard plan.
   exam, hpd, free, h0, brk, goal and hday are settings of the first version and stay in "set". All others are stored in "ticks" as 'my:name': [value, time]:
   ticks are already synced, saved in backups and merged by the latest change, also by the study website and by older versions. */
window.PlanCustom = (() => {
  const OLD = {exam: '2027-02-14', hpd: 8, h0: 6, brk: 60, goal: 60, free: -1, hday: null};
  const NEW = {
    start: null,      /* first day of the plan; null = today */
    week: null,       /* hours of each weekday, Sunday first */
    starts: null,     /* hour of the day at which each weekday begins, Sunday first */
    grow: null,       /* more hours every week: {by, top, from: day it was switched on} */
    off: [],          /* special dates: [[from, to, hours], ...] */
    order: null,      /* units in the order of study */
    lvl: {},          /* unit: 0 new, 1 met before, 2 known well, 3 left out */
    skip: {}, first: {}, /* single lessons: left out, or before everything else */
    two: false, qs: 'all', less: 50, speed: 'exam',
    warm: -1, mix: -1, /* minutes for old mistakes and for the test of the day; -1 = the plan decides */
    wday: 0, wq: 15, uq: 30, /* tests: last day of the week, questions in the weekly and in the chapter test */
    run: 110, gap: 'normal', rev: -1, /* share of the days; -1 = the plan decides */
    mocks: -1, per: -1, /* mocks on one mock day */ wu: 2, /* weak units to repair after a mock */ focus: [], /* an hour for one unit: [{u: unit, k: day}] */
    early: 0, mday: 0, monly: false,
    tasks: [],        /* own tasks: [{t: name, min, days: [weekdays]}] */
    saved: []         /* own plans: [{n: name, v: {choices}}]. Each has its own tick 'my:plan:name', so plans saved on two devices are all kept */
  };
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MON = [1, 2, 3, 4, 5, 6, 0];
  const flat = (work, end) => MON.reduce((r, d) => { r[d] = d === 0 || d === 6 ? end : work; return r; }, []);
  /* starting points: they fill in several choices at once, everything can be changed afterwards */
  const PRESETS = [
    ['Full days', 'Studying is my main work', {week: [4, 8, 8, 8, 8, 8, 8], starts: flat(7, 7), brk: 60, run: 110, two: true}],
    ['Next to college', 'Evenings, and long weekends', {week: flat(3, 8), starts: flat(18, 8), brk: 30, run: 80, two: false}],
    ['Next to a job', 'Little time on workdays', {week: flat(2, 6), starts: flat(20, 9), brk: 15, run: 50, two: false, qs: 'py'}],
    ['Second attempt', 'I have seen all of it before', {lvl: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(u => [u, 1])), rev: .33, mocks: 8, early: 14, gap: 'wide', two: true}],
    ['Last weeks', 'Only what brings marks', {lvl: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(u => [u, 2])), qs: 'py', rev: .33, less: 50, speed: 'fast', gap: 'tight'}]
  ];
  const LOOK = Object.keys(NEW).filter(k => k !== 'saved' && k !== 'focus'), PART = [...LOOK.filter(k => k !== 'start'), 'h0', 'brk', 'hpd', 'free']; /* what belongs to a saved plan: not the starting day, the exam day and the goal */

  function store(a) {
    const own = k => { const t = a.ticks['my:' + k]; return t && t[0] !== null && t[0] !== undefined ? t[0] : undefined; };
    /* 'my:saved' is the list of older versions. Its plans move to their own ticks, before a sync can replace the list */
    const PL = 'my:plan:', plans = () => {
      const m = new Map(), put = (n, v, t) => { if (!m.has(n) || t > m.get(n).t) m.set(n, {v, t}); }, old = a.ticks['my:saved'];
      if (old && Array.isArray(old[0])) old[0].forEach(s => put(s.n, s.v, old[1]));
      for (const [k, x] of Object.entries(a.ticks)) if (k.startsWith(PL)) put(k.slice(PL.length), x[0], x[1]);
      return [...m].filter(([, x]) => x.v).sort((x, y) => x[1].t - y[1].t || (x[0] < y[0] ? -1 : 1)).map(([n, x]) => ({n, v: x.v}));
    };
    const keep = (n, v) => { a.ticks[PL + n] = [v, Date.now()]; a.tick('my:', true); }; /* v = null deletes the plan */
    { const old = a.ticks['my:saved']; if (old && Array.isArray(old[0])) for (const s of old[0]) if (!a.ticks[PL + s.n]) a.ticks[PL + s.n] = [s.v, old[1]]; }
    const read = () => { const c = {}; for (const k in OLD) c[k] = a.set[k] === undefined || a.set[k] === null || a.set[k] === '' ? OLD[k] : a.set[k]; for (const k in NEW) { const v = own(k); c[k] = v === undefined ? NEW[k] : v; } c.saved = plans(); return c; };
    /* null takes a choice back */
    const write = o => { let s = 0; for (const [k, v] of Object.entries(o)) if (k in OLD) { a.set[k] = v === null ? OLD[k] ?? '' : v; s = 1; } else a.ticks['my:' + k] = [v, Date.now()]; if (s) a.saveSet(); a.tick('my:', true); };
    const mine = () => LOOK.some(k => own(k) !== undefined);
    const week = c => c.week || DAYS.map((_, i) => i === +c.free ? 0 : +c.hpd), starts = c => c.starts || DAYS.map(() => +c.h0);
    /* the plan in one sentence */
    const words = R => { const c = read(), w = week(c), h = w.reduce((x, y) => x + +y, 0), n = Object.values(c.lvl).filter(v => v === 3).length, one = Object.keys(c.skip).length, t = u => a.IX[u].title; return `${R.start && R.start > a.today() ? `Starts on ${new Date(R.start + 'T12:00').toLocaleDateString('en-GB', {day: 'numeric', month: 'long'})}. ` : ''}${h} hours a week${c.grow ? `, growing by ${c.grow.by === .5 ? '30 minutes' : '1 hour'} a day each week` : ''}. ${n < a.IX.length ? `${c.two ? 'Two units side by side, starting' : 'One unit after the other, starting'} with ${t(R.order[0])}.` : ''}${c.qs === 'py' ? ' Only past exam questions.' : ''}${n ? ` ${n} unit${n > 1 ? 's' : ''} left out.` : ''}${one ? ` ${one} single lesson${one > 1 ? 's' : ''} left out.` : ''}`; };
    return {read, write, keep, mine, week, starts, words, raw: k => k in OLD ? a.set[k] ?? null : own(k) ?? null};
  }

  function page(a, own, P, at) {
    const {$, $$, show, esc, uv, crumbs} = a, IX = a.IX, clone = x => JSON.parse(JSON.stringify(x)), clamp = (x, l, h) => Math.max(l, Math.min(h, x));
    let c = own.read(); const plural = P.many, hrs = h => h + ' h'; let undo = null;
    const units = () => [...new Set([...(c.order || []), 0, 1, 3, 2, 4, 5, 6])].filter(u => IX[u]);
    const pick = (name, list, on, cls = '') => `<div class="pick ${cls}">${list.map(([v, t, s]) => `<label><input type="radio" name="${name}" value="${v}"${String(v) === String(on) ? ' checked' : ''}><span>${t}${s ? `<small>${s}</small>` : ''}</span></label>`).join('')}</div>`;
    const sel = (id, list, on, label) => `<select id="${id}"${label ? ` aria-label="${label}"` : ''}>${list.map(([v, t]) => `<option value="${v}"${String(v) === String(on) ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
    const field = (title, text, body) => `<fieldset><legend>${title}</legend>${text ? `<p>${text}</p>` : ''}${body}</fieldset>`;
    const HOURS = Array.from({length: 20}, (_, i) => [i + 4, P.clock((i + 4) * 60)]), LV = [[0, 'New to me'], [1, 'Met before'], [2, 'Know it well'], [3, 'Leave out']];

    /* ---------- the preview: one bar for each day until the exam ---------- */
    function road(over = {}) {
      const R = P.calc(over), box = $('#road'); if (!box) return;
      if (R.left <= 0) { box.innerHTML = '<p><b>Choose an exam day that is still to come.</b> Then your plan appears here.</p>'; return; }
      const [kind, head, text] = P.pace(R), top = Math.max(8, ...R.days.map(d => d.h));
      const paint = d => { if (d.kind !== 'study' && d.kind !== 'units') return ''; const u = P.unitsOf(d); return u.length > 1 ? `background:linear-gradient(var(--f${u[0] + 1}) 50%,var(--f${u[1] + 1}) 50%)` : u.length ? `background:var(--f${u[0] + 1})` : ''; };
      const sum = [[R.studyDays, 'study days'], [R.revDays, 'to revise'], [R.papers, 'full mocks'], [R.lessons, 'lessons left'], [R.questions, 'questions left']];
      box.innerHTML = `<div class="rh ${kind}"><b role="status">${head}</b><p>${text}</p></div><dl>${sum.map(([n, t]) => `<div><dt>${t}</dt><dd class="num">${n}</dd></div>`).join('')}</dl>
      <div class="bars" role="img" aria-label="${plural(R.studyDays, 'study day')}, ${plural(R.revDays, 'day')} of revision, ${plural(R.papers, 'full mock')} until the exam">${R.days.map(d => `<i class="k-${d.kind}" title="${P.date(d.k, {weekday: 'short', day: 'numeric', month: 'short'})}: ${esc(P.title(d))}${d.h ? ', ' + d.h + ' h' : ''}" style="height:${d.h ? Math.max(8, 100 * d.h / top) : 3}%;${paint(d)}"></i>`).join('')}</div><div class="ends"><span>Today</span><span>Exam, ${P.date(c.exam, {day: 'numeric', month: 'long'})}</span></div>`;
    }
    /* what each choice of revision means in days, and whether the wished mocks have room */
    function counts() {
      $$('[name="rev"]').forEach(i => { const n = P.calc({rev: +i.value}).revDays; $('small', i.parentNode).textContent = n ? plural(n, 'day') : ''; });
      const R = P.calc(), n = (R.papers || 0) - (R.earlyMocks || 0); $('#fewm').textContent = R.left > 0 && c.mocks > n ? `Only ${n} of ${c.mocks} fit into these revision days. Keep more days for revision, or allow more mocks on one day.` : '';
    }
    /* keep a change and show what it does to the plan */
    function put(o) { own.write(o); c = own.read(); road(); counts(); const m = $('#mymsg'); if (m) m.textContent = 'Saved.'; const n = $('#fresh'); if (n) n.disabled = !own.mine(); }
    /* many changes at once, with a way back */
    function fill(o, text, place = 's1') { undo = {place, o: Object.fromEntries(Object.keys(o).map(k => [k, own.raw(k)])), text}; own.write(o); c = own.read(); const y = scrollY; draw(); scrollTo(0, y); const b = $('#undo'); if (b) b.focus({preventScroll: true}); }

    /* ---------- parts that are drawn again on their own ---------- */
    /* the hours of a weekday in the last week before the exam */
    const grownTo = h => { const g = c.grow; return h && g ? Math.max(h, Math.min(+g.top, h + g.by * Math.max(0, Math.floor((a.dayNo(c.exam) - Math.max(a.dayNo(g.from), c.start ? a.dayNo(c.start) : 0)) / 7)))) : h; };
    /* a day that starts late can run past midnight: say it instead of showing strange times */
    function late() { const w = own.week(c).map(h => grownTo(+h)), s = own.starts(c), l = MON.filter(d => w[d] > 0 && s[d] * 60 + w[d] * 60 + Math.floor((w[d] * 60 - 1) / c.run) * c.brk > 1440).map(d => DAYS[d]); $('#late').textContent = l.length ? `With the breaks, ${l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] + ' end' : l[0] + ' ends'} after midnight. Start earlier or take fewer hours.` : ''; }
    function drawWeek() {
      const w = own.week(c), s = own.starts(c); $('#week').innerHTML = MON.map(d => `<div class="wd7"><output class="num">${hrs(w[d])}</output><button class="st" data-s="0.5" data-w="${d}" aria-label="30 minutes more on ${DAYS[d]}">+</button><div class="tube"><i style="height:${100 * w[d] / 16}%"></i><input type="range" min="0" max="16" step="0.5" value="${w[d]}" data-d="${d}" aria-label="Hours on ${DAYS[d]}" aria-valuetext="${w[d]} hours"></div><button class="st" data-s="-0.5" data-w="${d}" aria-label="30 minutes less on ${DAYS[d]}">−</button><b><span>${DAYS[d].slice(0, 3)}</span></b>${sel('st' + d, HOURS, s[d], 'Start on ' + DAYS[d])}</div>`).join('');
      const total = () => { late(); $('#wsum').textContent = `${own.week(c).reduce((x, y) => x + +y, 0)} hours a week`; }; total();
      $$('#week [data-d]').forEach(i => {
        const now = () => { const v = [...own.week(c)]; v[+i.dataset.d] = +i.value; return v; };
        i.oninput = () => { const b = i.closest('.wd7'); $('output', b).textContent = hrs(+i.value); $('i', b).style.height = 100 * i.value / 16 + '%'; i.setAttribute('aria-valuetext', i.value + ' hours'); road({week: now(), hday: null}); };
        i.onchange = () => { put({week: now(), hday: null}); total(); drawBoost(); };
      });
      $$('#week .st').forEach(b => b.onclick = () => { const i = $(`#week [data-d="${b.dataset.w}"]`); i.value = +i.value + +b.dataset.s; i.oninput(); i.onchange(); });
      MON.forEach(d => { $('#st' + d).onchange = e => { const v = [...own.starts(c)]; v[d] = +e.target.value; put({starts: v}); late(); }; });
    }
    function drawOff() {
      const l = c.off.map((r, i) => [r, i]).filter(([r]) => r[1] >= a.today()), day = k => P.date(k, {weekday: 'short', day: 'numeric', month: 'short'});
      $('#offl').innerHTML = l.map(([r, i]) => `<li><span><b>${day(esc(r[0]))}${r[1] !== r[0] ? ' to ' + day(esc(r[1])) : ''}</b> ${+r[2] ? plural(+r[2], 'hour') + ' a day' : 'free'}</span><button class="lnk" data-x="${i}" aria-label="Remove ${day(esc(r[0]))}">Remove</button></li>`).join('');
      $$('#offl [data-x]').forEach(b => b.onclick = () => { put({off: c.off.filter((_, i) => i !== +b.dataset.x)}); drawOff(); $('#o1').focus(); });
    }
    function drawTasks() {
      $('#taskl').innerHTML = c.tasks.map((t, i) => `<li><span><b>${esc(t.t)}</b> ${+t.min} min, ${t.days.length === 7 ? 'every day' : MON.filter(d => t.days.includes(d)).map(d => DAYS[d].slice(0, 3)).join(', ')}</span><button class="lnk" data-x="${i}" aria-label="Remove ${esc(t.t)}">Remove</button></li>`).join('');
      $$('#taskl [data-x]').forEach(b => b.onclick = () => { put({tasks: c.tasks.filter((_, i) => i !== +b.dataset.x)}); drawTasks(); $('#t1').focus(); });
    }
    const state = t => c.skip[t] ? 'skip' : c.first[t] ? 'first' : '';
    function unitRow(u, k, n) {
      const U = IX[u], lv = +c.lvl[u] || 0, own1 = U.topics.filter(t => state(t.id)).length;
      return `<li data-u="${u}" class="${lv === 3 ? 'gone' : ''}" style="${uv(u)}"><div class="uh"><i class="num">${k + 1}</i><div><h3>${U.title}</h3><small>${U.topics.filter(t => a.done[t.id]).length} of ${U.topics.length} lessons learnt</small></div><span class="mv"><button data-mv="-1" aria-label="${U.title}: earlier"${k ? '' : ' disabled'}>↑</button><button data-mv="1" aria-label="${U.title}: later"${k < n - 1 ? '' : ' disabled'}>↓</button></span></div>
      ${pick('lv' + u, LV, lv, 'lv')}<details><summary>Single lessons<span>${own1 ? ` (${own1} changed)` : ''}</span></summary><ul>${U.topics.map(t => `<li><span>${t.title}${a.done[t.id] ? ' <span class="tick" aria-label="learnt">✓</span>' : ''}</span><select data-l="${t.id}" aria-label="${t.title}">${[['', 'In its order'], ['first', 'Do it first'], ['skip', 'Leave out']].map(([v, n]) => `<option value="${v}"${v === state(t.id) ? ' selected' : ''}>${n}</option>`).join('')}</select></li>`).join('')}</ul></details></li>`;
    }
    function drawUnits() {
      const o = units(); $('#ul').innerHTML = o.map((u, k) => unitRow(u, k, o.length)).join('');
      $$('#ul > li').forEach(li => {
        const u = +li.dataset.u;
        $$('[data-mv]', li).forEach(b => b.onclick = () => {
          const l = units(), i = l.indexOf(u), j = i + +b.dataset.mv; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; put({order: l});
          const other = $(`#ul > li[data-u="${l[i]}"]`); j < i ? other.before(li) : other.after(li);
          $$('#ul > li').forEach((x, k, all) => { $('.uh i', x).textContent = k + 1; $('[data-mv="-1"]', x).disabled = !k; $('[data-mv="1"]', x).disabled = k === all.length - 1; });
          (b.disabled ? $('[data-mv]:not(:disabled)', li) : b).focus();
        });
        $$(`[name="lv${u}"]`, li).forEach(i => i.onchange = () => { put({lvl: {...c.lvl, [u]: +i.value}}); li.classList.toggle('gone', +i.value === 3); });
        $$('[data-l]', li).forEach(s => s.onchange = () => { const skip = {...c.skip}, first = {...c.first}, t = s.dataset.l; delete skip[t]; delete first[t]; if (s.value === 'skip') skip[t] = 1; if (s.value === 'first') first[t] = 1; put({skip, first}); const n = IX[u].topics.filter(x => state(x.id)).length; $('summary span', li).textContent = n ? ` (${n} changed)` : ''; });
      });
    }

    const undoBox = place => undo && undo.place === place ? `<p class="done1" role="status">${esc(undo.text)} <button class="lnk" id="undo">Undo</button></p>` : '';
    /* ways to more hours. Each gives the new week, or null when it changes nothing */
    const MAX = 16, weekend = d => d === 0 || d === 6;
    const lift = f => { const w = own.week(c).map(Number), n = w.map((h, d) => clamp(f(h, d), 0, MAX)); return n.some((h, d) => h !== w[d]) ? n : null; };
    const usual = () => { const l = own.week(c).map(Number).filter(h => h > 0).sort((x, y) => x - y); return l.length ? l[Math.floor((l.length - 1) / 2)] : 2; };
    /* add half an hour to the shortest study day again and again until the plan has room for everything, so that no day gets extreme */
    function fit() {
      const w = own.week(c).map(Number);
      for (;;) { const low = Math.min(...w.filter(h => h > 0)); if (!(low < MAX)) return null; const d = [6, 0, 5, 4, 3, 2, 1].find(x => w[x] === low); w[d] = Math.min(MAX, low + .5); if (P.calc({week: w, hday: null}).status !== 'over') return w; }
    }
    const BOOST = {
      half: ['30 minutes more on each study day', () => lift(h => h ? h + .5 : 0)],
      one: ['1 hour more on each study day', () => lift(h => h ? h + 1 : 0)],
      end: ['2 hours more on Saturday and Sunday', () => lift((h, d) => weekend(d) ? h + 2 : h)],
      free: ['Study on the free days too', () => { const u = usual(); return lift(h => h || u); }],
      fit: ['As many hours as everything needs', fit]
    };
    function drawBoost() {
      const R = P.calc({hday: null}), w = own.week(c).map(Number), off = {half: !w.some(h => h && h < MAX), end: w[0] >= MAX && w[6] >= MAX, free: w.every(h => h > 0), fit: R.status !== 'over' || !w.some(h => h)}; off.one = off.half;
      $('#boost').innerHTML = Object.entries(BOOST).map(([k, [t]]) => `<button class="btn" data-b="${k}"${off[k] ? ' disabled' : ''}>${t}</button>`).join('');
      $$('[data-b]').forEach(b => b.onclick = () => { const [t, f] = BOOST[b.dataset.b], v = f(); if (v) fill({week: v, hday: null}, `${t}: now ${v.reduce((x, y) => x + y, 0)} hours a week.`, 's3'); else $('#nofit').textContent = `Even ${MAX} hours a day are not enough for everything. Leave out lessons, or choose only past exam questions.`; });
    }
    function draw() {
      const D7 = MON.map(d => [d, DAYS[d]]), mins = (l, auto) => [[-1, auto], ...l.map(m => [m, m ? m + ' min' : 'None'])];
      show(`<div class="my">${crumbs([['#/plan', 'My plan'], ['', 'Change my plan']])}<h1>Change my plan</h1><p class="lead">Every change is saved at once, and the bars show what it does: one bar for each day until the exam, as high as its hours, in the colour of its unit.</p><p class="psync" id="psync"></p>
      <section id="road" aria-label="Your plan until the exam"></section>
      <div class="cols"><nav class="jump" aria-label="Parts of this page">${[['s1', 'Starting point'], ['s2', 'Dates and goal'], ['s3', 'My week'], ['s4', 'Special dates'], ['s5', 'Units and lessons'], ['s6', 'How I study'], ['s7', 'A study day'], ['s11', 'Tests'], ['s8', 'Revision and mocks'], ['s9', 'My own tasks'], ['s10', 'Saved plans']].map(([i, t]) => `<button data-to="${i}">${t}</button>`).join('')}</nav><div class="parts">
      <section id="s1"><h2>Starting point</h2><p>Choose the one closest to your life, then change what does not fit.</p><div class="pre">${PRESETS.map(([n, t], i) => `<button data-p="${i}"><b>${n}</b><span>${t}</span></button>`).join('')}</div>${undoBox('s1')}</section>
      <section id="s2"><h2>Dates and goal</h2><p>Start later, and the work is shared among the days after the starting day. With a day in the past, the calendar shows your days since then.</p><div class="trio"><label>Starting day<input type="date" id="sd" value="${esc(c.start || a.today())}"></label><label>Day of the exam<input type="date" id="ex" value="${esc(c.exam)}"></label><label>Goal in marks, of 100<input type="number" id="gl" min="20" max="100" value="${+c.goal}"></label></div><p id="derr" role="alert"></p></section>
      <section id="s3"><div class="sech"><h2>My week</h2><span class="num" id="wsum"></span></div><p>Pull each day to the hours you really have. Use + and − for steps of 30 minutes. Zero is a free day. The time below is when you start.</p><div id="week"></div><p id="late" role="status"></p>
        <h3>Find more hours</h3><div class="row" id="boost"></div><p id="nofit" role="alert"></p>${undoBox('s3')}
        ${field('Grow week by week', 'Start with the hours above and get used to more. Free days and special dates stay as they are.', pick('grow', [[0, 'Stay the same'], [.5, '30 min more a day, each week'], [1, '1 hour more a day, each week']], c.grow ? c.grow.by : 0) + `<label class="upto"${c.grow ? '' : ' hidden'}>Up to ${sel('gtop', [4, 5, 6, 7, 8, 9, 10, 12, 14, 16].map(h => [h, h + ' hours a day']), c.grow ? c.grow.top : 10)}</label>`)}</section>
      <section id="s4"><h2>Special dates</h2><p>Trips, festivals, college exams, or a holiday with more time than usual. The work moves to the other days.</p><ul class="own" id="offl"></ul><form class="trio" id="offf"><label>From<input type="date" id="o1" min="${a.today()}" required></label><label>To<input type="date" id="o2" min="${a.today()}"></label><label>Time on these days${sel('o3', [[0, 'Free'], ...[1, 2, 3, 4, 5, 6, 8, 10, 12].map(h => [h, plural(h, 'hour')])], 0)}</label><button class="btn">Add these dates</button></form></section>
      <section id="s5"><h2>Units and lessons</h2><p>The first unit comes first. A unit you met before gets 70 % of the lesson time. One you know well gets 40 %, and only past exam questions.</p><ol id="ul"></ol></section>
      <section id="s6"><h2>How I study</h2>
        ${field('Units', '', pick('two', [[false, 'One after the other', 'Finish a unit, then start the next'], [true, 'Two side by side', 'More change, both grow together']], c.two, 'big'))}
        ${field('Questions in the plan', '', pick('qs', [['all', 'All questions', 'Practice and past exams'], ['py', 'Only past exam questions', 'Much less work']], c.qs, 'big'))}
        ${field('Time for a new lesson', 'Reading it and writing the derivations.', pick('less', [30, 50, 75, 100].map(m => [m, m + ' min']), c.less))}
        ${field('Speed with questions', 'With 1 mark and with 2 marks, solution included.', pick('speed', [['fast', '3 and 5 min'], ['exam', '4 and 6 min'], ['slow', '6 and 9 min']], c.speed))}</section>
      <section id="s7"><h2>A study day</h2>
        ${field('Old mistakes and revision, at the start', '', pick('warm', mins([15, 30, 45, 60, 90], 'Fits the day'), c.warm))}
        ${field('Study without a break for about', '', pick('run', [[50, '50 min'], [80, '80 min'], [110, '2 hours'], [170, '3 hours']], c.run))}
        ${field('Length of a break', '', pick('brk', [10, 15, 30, 45, 60, 90].map(m => [m, m + ' min']), c.brk))}</section>
      <section id="s11"><h2>Tests</h2><p>Every question in these tests comes from a real exam paper.</p>
        ${field('Test at the end of each day', '', pick('mix', [[-1, 'Fits the day'], ...[5, 10, 15, 20].map(q => [q * 3, q + ' questions'])], c.mix === 0 ? 15 : c.mix))}
        ${field('Weekly test', 'It takes the place of the daily test. On short days it is shorter.', pick('wq', [15, 20, 30].map(q => [q, q + ' questions']), c.wq) + `<label class="upto">My week ends on ${sel('wday', D7, c.wday)}</label>`)}
        ${field('Chapter test, when a unit is finished', 'With little time in the plan it is shorter.', pick('uq', [15, 30, 45].map(q => [q, q + ' questions']), c.uq))}</section>
      <section id="s8"><h2>Revision and mocks</h2>
        ${field('Days kept for revision before the exam', 'If the plan decides, time to spare becomes revision. Any other choice is kept exactly.', pick('rev', [[-1, 'The plan decides', '…'], [.1, 'One in ten', '…'], [.2, 'One in five', '…'], [.33, 'One in three', '…'], [.5, 'Half', '…']], c.rev))}
        ${field('Learnt lessons come back after', 'Weak ones sooner, forgotten ones the next day.', pick('gap', [['tight', '1, 4, 10, 25 days'], ['normal', '2, 7, 18, 40 days'], ['wide', '3, 10, 25, 60 days']], c.gap))}
        ${field('Full mocks in the revision days', 'All together. Real JAM papers, the newest one last.', pick('mocks', [[-1, 'Fits the time'], ...[0, 2, 4, 6, 8, 10, 12].map(m => [m, m || 'None'])], c.mocks))}<p id="fewm" role="status"></p>
        ${field('Mocks on one mock day', 'Two need a day with 7 hours, three need 10. Shorter days get fewer.', pick('per', [[-1, 'Fits the day'], [1, 'One'], [2, 'Two'], [3, 'Three']], c.per))}
        ${field('After a mock, revise', 'The units that lost the most marks, on the same day and on the repair days between the mocks.', pick('wu', [[1, 'The weakest unit'], [2, 'The two weakest'], [3, 'The three weakest']], c.wu))}
        ${field('Full mocks while still learning', '', pick('early', [[0, 'None'], [7, 'Every week'], [14, 'Every 2 weeks'], [28, 'Every 4 weeks']], c.early))}
        <div class="trio"><label>Mock day${sel('mday', D7, c.mday)}</label><label class="chk"><input type="checkbox" id="monly"${c.monly ? ' checked' : ''}><span>Use only this weekday, also in the revision days</span></label></div></section>
      <section id="s9"><h2>My own tasks</h2><p>Something you do regularly, such as a coaching test or your own notes. It gets a place in the day, and the plan counts its time.</p><ul class="own" id="taskl"></ul><form id="taskf"><div class="trio"><label>Task<input id="t1" maxlength="60" required placeholder="Coaching test"></label><label>Minutes<input type="number" id="t2" min="5" max="300" step="5" value="30" required></label></div><fieldset><legend>On</legend><div class="pick">${MON.map(d => `<label><input type="checkbox" name="td" value="${d}" checked><span>${DAYS[d].slice(0, 3)}</span></label>`).join('')}</div></fieldset><button class="btn">Add this task</button><p id="terr" role="alert"></p></form></section>
      <section id="s10"><h2>Saved plans</h2><p>Keep these choices under a name, for example one plan for college weeks and one for the holidays. Your answers and learnt lessons are the same in all of them.</p><ul class="own">${c.saved.map((s, i) => `<li><b>${esc(s.n)}</b><span><button class="lnk" data-use="${i}">Use</button><button class="lnk" data-del="${i}" aria-label="Delete ${esc(s.n)}">Delete</button></span></li>`).join('')}</ul><form class="trio" id="savef"><label>Name<input id="n1" maxlength="40" required placeholder="College weeks"></label><button class="btn">Save this plan</button></form></section>
      <div class="end"><a class="btn pri" href="#/plan">See my plan</a><button class="btn" id="fresh"${own.mine() ? '' : ' disabled'}>Back to the standard plan</button><span id="mymsg" class="mut" role="status"></span></div></div></div></div>`, 'Change my plan');
      a.planSync(); road(); counts(); drawWeek(); drawBoost(); drawOff(); drawTasks(); drawUnits();
      const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
      $$('[data-to]').forEach(b => b.onclick = () => { const y = $('#' + b.dataset.to).getBoundingClientRect().top + scrollY - $('#road').offsetHeight - 90; scrollTo({top: y, behavior: calm ? 'auto' : 'smooth'}); });
      $$('[data-p]').forEach(b => b.onclick = () => { const [n, , v] = PRESETS[b.dataset.p]; fill({...clone(v), hday: null}, `“${n}” is filled in.`); });
      if ($('#undo')) $('#undo').onclick = () => { const o = undo.o; undo = null; own.write(o); c = own.read(); const y = scrollY; draw(); scrollTo(0, y); $('[data-p]').focus({preventScroll: true}); };
      const dates = (id, k, base) => { $(id).onchange = e => { const v = e.target.value || base(), o = {start: c.start, exam: c.exam, [k]: v}, bad = o.start && o.start >= o.exam; $('#derr').textContent = bad ? 'The starting day must be before the exam. The last change was not saved.' : ''; if (bad) { e.target.value = c[k] || a.today(); return; } e.target.value = v; put({[k]: k === 'start' && v === a.today() && !c.start ? null : v}); drawBoost(); late(); }; }; dates('#sd', 'start', a.today); dates('#ex', 'exam', () => c.exam); $('#gl').onchange = e => { e.target.value = clamp(+e.target.value || 60, 20, 100); put({goal: +e.target.value}); };
      const kinds = {two: v => v === 'true', qs: String, speed: String, gap: String};
      for (const k of ['two', 'qs', 'less', 'speed', 'warm', 'mix', 'wq', 'uq', 'per', 'wu', 'run', 'brk', 'rev', 'gap', 'mocks', 'early']) $$(`[name="${k}"]`).forEach(i => i.onchange = () => { put({[k]: (kinds[k] || Number)(i.value)}); late(); });
      const grow = () => { const by = +$('[name="grow"]:checked').value; $('.upto').hidden = !by; put({grow: by ? {by, top: +$('#gtop').value, from: c.grow ? c.grow.from : a.today()} : null}); late(); drawBoost(); };
      $$('[name="grow"]').forEach(i => i.onchange = grow); $('#gtop').onchange = grow;
      $('#wday').onchange = e => put({wday: +e.target.value}); $('#mday').onchange = e => put({mday: +e.target.value}); $('#monly').onchange = e => put({monly: e.target.checked});
      $('#o1').onchange = e => { $('#o2').min = e.target.value; if ($('#o2').value < e.target.value) $('#o2').value = e.target.value; };
      $('#offf').onsubmit = e => { e.preventDefault(); const f = $('#o1').value, t = $('#o2').value || f; put({off: [...c.off.filter(r => r[1] >= a.today() && !(r[0] === f && r[1] === t)), [f, t < f ? f : t, +$('#o3').value]].sort((x, y) => x[0] < y[0] ? -1 : 1)}); e.target.reset(); drawOff(); $('#o1').focus(); };
      $('#taskf').onsubmit = e => { e.preventDefault(); const days = $$('[name="td"]:checked').map(i => +i.value), t = $('#t1').value.trim(); $('#terr').textContent = !t ? 'Give the task a name.' : days.length ? '' : 'Choose at least one day.'; if (!days.length || !t) return; put({tasks: [...c.tasks, {t, min: clamp(+$('#t2').value, 5, 300), days}]}); e.target.reset(); drawTasks(); $('#t1').focus(); };
      $('#savef').onsubmit = e => { e.preventDefault(); const n = $('#n1').value.trim(); if (!n) return; own.keep(n, clone(Object.fromEntries(PART.map(k => [k, own.raw(k)])))); c = own.read(); const y = scrollY; undo = null; draw(); scrollTo(0, y); $('#mymsg').textContent = `“${n}” is saved.`; };
      $$('[data-use]').forEach(b => b.onclick = () => { const s = c.saved[b.dataset.use]; const v = clone(s.v); if (v.grow) v.grow.from = a.today(); fill({...v, hday: null}, `“${s.n}” is in use.`); $('#s1').scrollIntoView({block: 'center'}); });
      $$('[data-del]').forEach(b => b.onclick = () => { own.keep(c.saved[b.dataset.del].n, null); c = own.read(); const y = scrollY; draw(); scrollTo(0, y); });
      $('#fresh').onclick = () => { fill(Object.fromEntries(['start', ...PART].map(k => [k, null])), 'This is the standard plan again.'); $('#s1').scrollIntoView({block: 'center'}); };
    }
    draw();
    if (/^s\d+$/.test(at || '')) setTimeout(() => { const b = $(`[data-to="${at}"]`); if (b) b.onclick(); }, 60);
  }
  return {store, page, DEF: {...OLD, ...NEW}};
})();
