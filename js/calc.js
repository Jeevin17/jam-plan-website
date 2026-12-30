'use strict';
/* The on-screen scientific calculator, with the same keys as the one in the exam.
   CalcEngine only computes (no page needed); Calc draws it. As in the exam, functions work on the number that is already in the display: 30, then sin. */
window.CalcEngine = () => {
  const RANK = {'+': 1, '−': 1, '×': 2, '÷': 2, mod: 2, '^': 3, yroot: 3, logy: 3};
  const OPS = {'+': (a, b) => a + b, '−': (a, b) => a - b, '×': (a, b) => a * b, '÷': (a, b) => b === 0 ? NaN : a / b, mod: (a, b) => a % b, '^': (a, b) => a ** b, yroot: (a, b) => a < 0 && Math.abs(b % 2) === 1 ? -((-a) ** (1 / b)) : a ** (1 / b), logy: (a, b) => Math.log(a) / Math.log(b)};
  let tokens = [], cur = '0', fresh = true, mem = 0, deg = true, note = ''; /* fresh: the next digit starts a new number */
  const rad = x => deg ? x * Math.PI / 180 : x, back = x => deg ? x * 180 / Math.PI : x, snap = x => Math.abs(x) < 1e-14 ? 0 : x;
  const fact = n => { if (n < 0 || n > 170 || n % 1) return NaN; let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
  const FN = {
    sin: x => snap(Math.sin(rad(x))), cos: x => snap(Math.cos(rad(x))), tan: x => snap(Math.cos(rad(x))) === 0 ? NaN : snap(Math.tan(rad(x))), asin: x => back(Math.asin(x)), acos: x => back(Math.acos(x)), atan: x => back(Math.atan(x)),
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
    ln: x => x > 0 ? Math.log(x) : NaN, log: x => x > 0 ? Math.log10(x) : NaN, log2: x => x > 0 ? Math.log2(x) : NaN, exp: Math.exp, ten: x => 10 ** x,
    sqrt: Math.sqrt, cbrt: Math.cbrt, sq: x => x * x, cube: x => x ** 3, inv: x => x === 0 ? NaN : 1 / x, abs: Math.abs, fact, pct: x => x / 100
  };
  const show = x => { if (!Number.isFinite(x)) return 'Error'; const r = +x.toPrecision(12), a = Math.abs(r); return a && (a >= 1e15 || a < 1e-9) ? r.toExponential().replace(/(\.\d*?)0+e/, '$1e') : String(r); };
  function evaluate(list) {
    const v = [], o = [], step = () => { const b = v.pop(), a = v.pop(); v.push(OPS[o.pop()](a, b)); };
    for (const t of list) {
      if (typeof t === 'number') v.push(t); else if (t === '(') o.push(t);
      else if (t === ')') { while (o.length && o[o.length - 1] !== '(') step(); o.pop(); }
      else { while (o.length && RANK[o[o.length - 1]] >= RANK[t]) step(); o.push(t); }
    }
    while (o.length) { if (o[o.length - 1] === '(') o.pop(); else step(); }
    return v[0];
  }
  const put = x => { cur = show(x); fresh = true; }, closed = () => tokens[tokens.length - 1] === ')', open = () => tokens.filter(t => t === '(').length - tokens.filter(t => t === ')').length;
  const reset = () => { tokens = []; cur = '0'; fresh = true; note = ''; };
  function press(k) {
    if (cur === 'Error' && !['deg', 'rad'].includes(k)) reset();
    note = '';
    if (/^\d$/.test(k)) { if (closed()) return; cur = fresh || cur === '0' ? k : cur + k; fresh = false; }
    else if (k === '.') { if (closed()) return; if (fresh) cur = '0.'; else if (!/[.e]/.test(cur)) cur += '.'; fresh = false; }
    else if (k === 'EXP') { if (!closed() && !/e/.test(cur)) { cur += 'e+'; fresh = false; } }
    else if (k === '±') { if (/e[+-]/.test(cur) && !fresh) cur = cur.replace(/e([+-])/, (_, s) => 'e' + (s === '+' ? '-' : '+')); else if (cur !== '0') cur = cur[0] === '-' ? cur.slice(1) : '-' + cur; }
    else if (k === '⌫') { if (!fresh) { cur = cur.replace(/(e[+-]|.)$/, ''); if (cur === '' || cur === '-') cur = '0'; } }
    else if (k === 'C') reset();
    else if (k === 'deg' || k === 'rad') deg = k === 'deg';
    else if (k === 'π') { if (!closed()) put(Math.PI); } else if (k === 'e') { if (!closed()) put(Math.E); }
    else if (k === 'MS') mem = num(); else if (k === 'MR') { if (!closed()) put(mem); } else if (k === 'MC') mem = 0; else if (k === 'M+') { mem += num(); fresh = true; } else if (k === 'M-') { mem -= num(); fresh = true; }
    else if (k === '(') { if (!closed()) { tokens.push('('); cur = '0'; fresh = true; } }
    else if (k === ')') { if (open() > 0) { if (!closed()) tokens.push(num()); tokens.push(')'); cur = show(value()); fresh = true; } }
    else if (k in RANK) { if (fresh && !closed() && k !== '(' && k in RANK && tokens.length && tokens[tokens.length - 1] in RANK && idle) tokens[tokens.length - 1] = k; else { if (!closed()) tokens.push(num()); tokens.push(k); } fresh = true; idle = true; return; }
    else if (k in FN) { const x = num(); if (closed()) dropGroup(); put(FN[k](x)); note = k; }
    else if (k === '=') { if (!closed()) tokens.push(num()); const r = evaluate(tokens); tokens = []; put(r); }
    idle = false;
  }
  let idle = false; /* true directly after an operator: a second operator replaces the first */
  const num = () => { const x = Number(cur.replace(/e[+-]$/, '')); return Number.isFinite(x) ? x : NaN; };
  /* a function after ")" works on the whole bracket */
  const groupStart = () => { let d = 0; for (let i = tokens.length - 1; i >= 0; i--) { if (tokens[i] === ')') d++; if (tokens[i] === '(' && !--d) return i; } return 0; };
  const value = () => evaluate(tokens.slice(groupStart())), dropGroup = () => { tokens = tokens.slice(0, groupStart()); };
  const NAMES = {mod: 'mod', yroot: 'yroot', logy: 'log base'};
  return {press, get display() { return cur; }, get line() { return tokens.map(t => typeof t === 'number' ? show(t) : NAMES[t] || t).join(' '); }, get deg() { return deg; }, get memory() { return mem; }};
};

window.Calc = (() => {
  /* [key, label, columns] ; an empty key is a gap */
  const KEYS = [
    ['mod', 'mod'], ['deg', 'Deg'], ['rad', 'Rad'], ['', '', 3], ['MC', 'MC'], ['MR', 'MR'], ['MS', 'MS'], ['M+', 'M+'], ['M-', 'M−'],
    ['sinh', 'sinh'], ['cosh', 'cosh'], ['tanh', 'tanh'], ['EXP', 'Exp'], ['(', '('], [')', ')'], ['⌫', '⌫', 2], ['C', 'C'], ['±', '+/−'], ['sqrt', '√'],
    ['asinh', 'sinh<sup>−1</sup>'], ['acosh', 'cosh<sup>−1</sup>'], ['atanh', 'tanh<sup>−1</sup>'], ['log2', 'log<sub>2</sub>x'], ['ln', 'ln'], ['log', 'log'], ['7', '7'], ['8', '8'], ['9', '9'], ['÷', '÷'], ['pct', '%'],
    ['π', 'π'], ['e', 'e'], ['fact', 'n!'], ['logy', 'log<sub>y</sub>x'], ['exp', 'e<sup>x</sup>'], ['ten', '10<sup>x</sup>'], ['4', '4'], ['5', '5'], ['6', '6'], ['×', '×'], ['inv', '1/x'],
    ['sin', 'sin'], ['cos', 'cos'], ['tan', 'tan'], ['^', 'x<sup>y</sup>'], ['cube', 'x<sup>3</sup>'], ['sq', 'x<sup>2</sup>'], ['1', '1'], ['2', '2'], ['3', '3'], ['−', '−'], ['=', '=', 1, 2],
    ['asin', 'sin<sup>−1</sup>'], ['acos', 'cos<sup>−1</sup>'], ['atan', 'tan<sup>−1</sup>'], ['yroot', '<sup>y</sup>√x'], ['cbrt', '<sup>3</sup>√'], ['abs', '|x|'], ['0', '0', 2], ['.', '.'], ['+', '+']
  ];
  const engine = CalcEngine(); let box = null;
  const draw = () => { box.querySelector('.cl').textContent = engine.line; box.querySelector('.cd').textContent = engine.display; box.querySelector('.cm').textContent = engine.memory ? 'M' : ''; for (const k of ['deg', 'rad']) box.querySelector(`[data-k="${k}"]`).setAttribute('aria-pressed', engine.deg === (k === 'deg')); };
  function build() {
    box = document.createElement('section'); box.id = 'calc'; box.setAttribute('aria-label', 'Scientific calculator');
    box.innerHTML = `<header><b>Scientific calculator</b><button data-close aria-label="Close the calculator">✕</button></header><div class="scr"><div class="cl"></div><span class="cm"></span><div class="cd" role="status">0</div></div><div class="keys">${KEYS.map(([k, t, w = 1, h = 1]) => k ? `<button data-k="${k}" class="${/^[\d.]$/.test(k) ? 'd' : k === '=' ? 'eq' : k === 'C' || k === '⌫' ? 'cx' : ''}" style="grid-column:span ${w}${h > 1 ? `;grid-row:span ${h}` : ''}">${t}</button>` : `<i style="grid-column:span ${w}"></i>`).join('')}</div>`;
    box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if ('close' in b.dataset) return hide(); engine.press(b.dataset.k); draw(); });
    /* drag it by its title */
    const h = box.querySelector('header'); let from = null;
    h.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; const r = box.getBoundingClientRect(); from = [e.clientX - r.left, e.clientY - r.top]; h.setPointerCapture(e.pointerId); });
    h.addEventListener('pointermove', e => { if (!from) return; const x = Math.max(0, Math.min(innerWidth - box.offsetWidth, e.clientX - from[0])), y = Math.max(0, Math.min(innerHeight - 60, e.clientY - from[1])); Object.assign(box.style, {left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto'}); });
    h.addEventListener('pointerup', () => { from = null; });
    document.body.append(box); draw();
  }
  const hide = () => { if (box) box.hidden = true; };
  return {hide, toggle() { if (!box) return build(); box.hidden = !box.hidden; }};
})();
