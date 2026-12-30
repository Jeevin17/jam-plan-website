'use strict';
/* The order of the four options. An order is a text such as "2031": first comes option 2 of the data, then 0, 3, 1.
   Answers are always stored with the numbers of the data; only the letters on the screen follow the order. No page needed, so it can be tested alone. */
window.Options = (() => {
  const L = 'ABCD', FIG = /^Figure \(([A-D])\)$/, LAST = /^(none|all|both|neither) of (the |these|them)|^(none|all) of the above/i;
  const isFig = q => q.o.every(o => FIG.test(o)); /* the letters stand in the picture and stay with their option */
  const plain = q => q.o.map((_, i) => i).join('');
  /* a new order in which, compared to the last one, no option stands in its old place; "none of these" stays at the end */
  function next(q, old, rnd = Math.random) {
    const all = q.o.map((_, i) => i), end = all.filter(i => LAST.test(q.o[i])), free = all.filter(i => !end.includes(i)), before = old && old.length === all.length ? [...old].map(Number) : null; let best = null, few = 9;
    for (let k = 0; k < 60; k++) {
      const a = [...free]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      const o = [...a, ...end], same = before ? a.filter((x, i) => before[i] === x).length : 0; if (same < few) { best = o; few = same; } if (!few) break;
    }
    return best.join('');
  }
  /* the letter of option i on the screen */
  const letter = (q, i, order) => isFig(q) ? L[i] : L[(order || plain(q)).indexOf(i)] || '';

  /* Letters in a solution mean the options, unless the question itself has things called A, B, C or D (gases, points, gates).
     Then only the clear forms count: (B), option B, answer B. OWN: things with a letter that the text of the question does not show. */
  const OWN = new Set('35f1e22c 3766897c 1a0fe51a ecffd3ed 164bb2c4 256408a7 0c735dc9 46e01124'.split(' '));
  /* the other way round: the question has such letters, but in the solution they still mean the options. NONE: never. BRACKET: only the form B) */
  const ALL = new Set('e47b6731 ebd5b8d2 d50324fd b37336df 0474898a cda64eef 08597ead'.split(' ')), NONE = new Set(['3a363193']), BRACKET = new Set(['b8093838']);
  const CLEAR = /\(([A-D])\)|\b([Aa]nswers?|[Oo]ptions?) ([A-D])(?![\w'’])/g;
  const BARE = /(?<![\w.'’°$^¹⁰-⁹→&\\{]|\d |→ |[Gg]as |[Pp]oint |[Dd]igit |[Mm]irror |[Cc]entre |[Cc]orner )([A-D])(?![\w'’°$]| →|-)/g;
  /* "A" is mostly the article: it is a letter only before these words, or when no word follows */
  const article = (s, at) => s[at] === 'A' && /^A (?!(is|are|has|the|into|and|or|gives|says|would|contradict|contradicts|belongs|lacks|with \$)\b)[\p{L}<“"\d]/u.test(s.slice(at));
  const words = s => s.split(/(\$[^$]*\$)/);
  const named = q => q.q.concat(q.o).some(x => words(x).some((p, i) => i % 2 ? /(?<![\w\\{])[A-D](?![\w}])/.test(p) && /^\$[A-D]('|,|\$)/.test(p) : [...p.matchAll(BARE)].some(m => !article(p, m.index))));
  function relabel(q, order) {
    if (!order || order === plain(q) || isFig(q) || NONE.has(q.id)) return s => s;
    const to = c => L[order.indexOf(L.indexOf(c))] || c, bare = q.kind !== 'nat' && (ALL.has(q.id) || !OWN.has(q.id) && !named(q)), clear = s => s.replace(CLEAR, (m, a, w, b) => a ? `(${to(a)})` : `${w} ${to(b)}`);
    if (BRACKET.has(q.id)) return s => s && s.replace(/(?<!\()\b([A-D])\)/g, (_, c) => to(c) + ')');
    const text = s => { const hit = {}; for (const m of s.matchAll(CLEAR)) hit[m.index + m[0].search(/[A-D](?=\)?$)/)] = 1; if (bare) for (const m of s.matchAll(BARE)) if (!article(s, m.index)) hit[m.index] = 1; return [...s].length === s.length ? s.replace(/[A-D]/g, (c, i) => hit[i] ? to(c) : c) : clear(s); };
    /* s: a sentence with $maths$, or a whole formula; inside maths only \text{(B)} and \text{so B is ...} */
    const maths = s => s.replace(/\\text\{[^}]*\}/g, x => /so [A-D] is/.test(x) ? x.replace(/so ([A-D]) is/, (_, c) => `so ${to(c)} is`) : clear(x));
    return (s, formula) => !s ? s : formula ? maths(s) : words(s).map((p, i) => i % 2 ? maths(p) : text(p)).join('');
  }
  return {next, letter, relabel, isFig, plain, named};
})();
