'use strict';
/* The sizes of a quiz, and the exact list of question types for a size, before the quiz starts.
   A cell is a type with its marks: 'mcq1', 'mcq2', 'msq2' ... ; have = {cell: how many questions the course has}. */
window.Setup = (() => {
  const KINDS = ['mcq', 'msq', 'nat'], SECONDS_PER_MARK = 108; /* 180 minutes for 100 marks */
  /* the pattern of the real exam, and a quarter, a half and three quarters of it */
  const SIZES = {
    small: {name: 'Small', n: 15, marks: 25, minutes: 45, cells: {mcq1: 3, mcq2: 5, msq2: 2, nat1: 2, nat2: 3}},
    medium: {name: 'Medium', n: 30, marks: 50, minutes: 90, cells: {mcq1: 5, mcq2: 10, msq2: 5, nat1: 5, nat2: 5}},
    large: {name: 'Large', n: 45, marks: 75, minutes: 135, cells: {mcq1: 8, mcq2: 15, msq2: 7, nat1: 7, nat2: 8}},
    full: {name: 'Full length', n: 60, marks: 100, minutes: 180, cells: {mcq1: 10, mcq2: 20, msq2: 10, nat1: 10, nat2: 10}}
  };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sum = o => Object.values(o).reduce((a, x) => a + x, 0);
  const ofMark = (have, m) => KINDS.reduce((a, k) => a + (have[k + m] || 0), 0);
  const total = have => ofMark(have, 1) + ofMark(have, 2);

  /* the totals that n questions can have: [lowest, highest], or null when there are not enough questions */
  function range(have, n) {
    const one = ofMark(have, 1), two = ofMark(have, 2);
    return Number.isInteger(n) && n > 0 && n <= one + two ? [n + Math.max(0, n - one), n + Math.min(n, two)] : null;
  }
  /* the total nearest to the real exam (100 marks for 60 questions) */
  const suggest = (have, n) => { const r = range(have, n); return r && clamp(Math.round(n * 5 / 3), ...r); };

  /* give out n places one by one, always to the type that is furthest behind its weight */
  function share(n, weight, cap) {
    const got = {};
    for (; n > 0; n--) {
      const k = KINDS.filter(x => (got[x] || 0) < (cap[x] || 0)).sort((a, b) => weight[b] / ((got[b] || 0) + 1) - weight[a] / ((got[a] || 0) + 1))[0];
      got[k] = (got[k] || 0) + 1;
    }
    return got;
  }
  /* exact number of questions of every cell, or null if it is not possible */
  function plan(have, n, marks) {
    const r = range(have, n); if (!r || !Number.isInteger(marks) || marks < r[0] || marks > r[1]) return null;
    const paper = Object.values(SIZES).find(p => p.n === n && p.marks === marks);
    if (paper && Object.entries(paper.cells).every(([c, x]) => (have[c] || 0) >= x)) return {...paper.cells};
    const cap = m => Object.fromEntries(KINDS.map(k => [k, have[k + m] || 0])), one = cap(1), two = cap(2), n2 = marks - n;
    /* MSQ are one sixth of the paper and almost always carry 2 marks; MCQ and NAT stand 3 to 2 */
    const msq = clamp(Math.round(n / 6), Math.max(0, n2 - two.mcq - two.nat), Math.min(n2, two.msq));
    const b = share(n2 - msq, {mcq: 3, nat: 2, msq: 0}, {...two, msq: 0}), a = share(n - n2, {mcq: 3, nat: 2, msq: .01}, one), out = {};
    for (const k of KINDS) { if (a[k]) out[k + 1] = a[k]; const y = k === 'msq' ? msq : b[k]; if (y) out[k + 2] = y; }
    return out;
  }
  /* what a quiz of this size looks like with the questions there are; null if there are too few. The small one takes what it gets. */
  function quiz(have, size) {
    const z = SIZES[size], n = size === 'small' ? Math.min(z.n, total(have)) : z.n, marks = suggest(have, n); if (!marks) return null;
    return {size, name: z.name, n, marks, minutes: n === z.n && marks === z.marks ? z.minutes : Math.ceil(marks * SECONDS_PER_MARK / 60), cells: plan(have, n, marks)};
  }
  const kindsOf = cells => KINDS.map(k => [k, (cells[k + 1] || 0) + (cells[k + 2] || 0)]).filter(x => x[1]);
  return {KINDS, SIZES, SECONDS_PER_MARK, range, suggest, plan, quiz, total, sum, kindsOf};
})();
