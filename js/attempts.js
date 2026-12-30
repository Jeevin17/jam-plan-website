'use strict';
/* One answer = one entry in the log. Entries are only added, never changed.
   Stored as [question id, time (ms), marks got, seconds, details, right 0/1].
   details: {ans, src: 'lesson' | 'practice_quiz', mode: 'practice' | 'quiz', tar: target seconds (only in timed mode), typed: 1 (a typed number), o: order of the options on the screen, see js/options.js}.
   Entries of the first version have only the answer as text in the place of the details; read() understands both.
   The entry must keep exactly 6 parts: devices with an older version throw away everything else when they sync. */
window.Attempts = (() => {
  const SOURCES = {lesson: 'Lesson', practice_quiz: 'Practice / Quiz'}, MODES = {practice: 'Practice', quiz: 'Quiz'};

  function make({id, at, marks, sec, sel, ok, source, mode, target, order}) {
    const typed = typeof sel[0] === 'string', details = {ans: typed ? sel[0] : [...sel].sort().join(''), src: source, mode};
    if (target) details.tar = target;
    if (typed) details.typed = 1; else if (order) details.o = order;
    return [id, at, +marks.toFixed(3), sec, details, ok ? 1 : 0];
  }

  /* quizTimes: hand-in times of old papers. They tell us that an old entry came from a test. */
  function read(entry, quizTimes = new Set()) {
    const [id, at, marks, sec, raw, ok] = entry, now = !!raw && typeof raw === 'object', d = now ? raw : {}, wasTest = !now && quizTimes.has(at);
    return {
      id, at, marks: +marks || 0, sec: +sec || 0, ok: ok ? 1 : 0,
      answer: String((now ? d.ans : raw) ?? ''), typed: now ? !!d.typed : null,
      source: SOURCES[d.src] ? d.src : wasTest ? 'practice_quiz' : null,
      mode: MODES[d.mode] ? d.mode : wasTest ? 'quiz' : null,
      target: +d.tar || 0,
      order: typeof d.o === 'string' ? d.o : ''
    };
  }

  /* g = right (and in time, if there was a target), y = right but over the target time, b = wrong */
  const grade = x => !x.ok ? 'b' : x.target && x.sec > x.target ? 'y' : 'g';
  const label = x => ({g: x.target ? '✓ in time' : '✓ right', y: '✓ over time', b: '✗ wrong'})[grade(x)];
  const tally = list => list.reduce((r, x) => { r[grade(x)]++; return r; }, {g: 0, y: 0, b: 0});

  return {SOURCES, MODES, make, read, grade, label, tally};
})();
