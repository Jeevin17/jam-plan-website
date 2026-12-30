#!/usr/bin/env python3
"""Compiles content/<unit>*.txt into data/*.json and data/*.js, and refreshes sw.js.
Usage: python3 tools/build.py [--partial] [unit ...]     (--partial: allow lessons that are not written yet)

Source format, one line = one item:
  @@ topic-id            start of a lesson
  # Heading              section
  text                   paragraph ($...$ is maths)
  = maths                display equation (or the maths of the step above)
  ## Title [0,3]         derivation; [..] = formula numbers it proves
  - step                 step of a derivation or a worked example
  ex Title               worked example: next plain lines = question, then steps
  fig name | caption     interactive figure
  key / warn / tip ...   highlighted boxes
  * item                 bullet list
  tab Caption            table, rows follow as:  | a ;; b ;; c
  <<n                    block n of tools/base-lessons.json (figures and tables of the first version)
  !! expr ~ value        numeric check done by the build, not shown
"""
import json, re, sys, math, hashlib, subprocess, pathlib
import sys; sys.dont_write_bytecode = True
import papers
R = pathlib.Path(__file__).resolve().parent.parent
base = json.loads((R/'tools/base-lessons.json').read_text())
args = [a for a in sys.argv[1:] if a[0] != '-']; partial = '--partial' in sys.argv
errs = []; checks = 0; figs = set(re.findall(r"^fig\('([^']+)'", (R/'js/figures.js').read_text(), re.M))
ENV = {k: getattr(math, k) for k in dir(math) if k[0] != '_'}
ENV.update(h=6.626e-34, hbar=1.0546e-34, c=2.998e8, q=1.602e-19, me=9.109e-31, mp=1.6726e-27, kB=1.381e-23, NA=6.022e23, Rg=8.314, eps0=8.854e-12, mu0=4e-7*math.pi, sb=5.67e-8, G=6.674e-11, a0=5.292e-11)

def check(x, at):
    global checks
    a, b = x.rsplit('~', 1)
    try:
        a, b = eval(a, dict(ENV)), eval(b, dict(ENV)); checks += 1
        if abs(a-b) > 0.012*max(abs(a), abs(b), 1e-300): errs.append(f'{at} check failed: {a} vs {b}')
    except Exception as e: errs.append(f'{at} {e}')

def parse(path):
    out = {}; tid = None; L = None; cur = None; mode = None
    for n, raw in enumerate(path.read_text().split('\n'), 1):
        s = raw.strip(); at = f'{path.name}:{n}'
        if not s: 
            if mode == 'ul': mode = None
            continue
        if s.count('$') % 2: errs.append(f'{at} odd number of $')
        if s.startswith('@@ '): tid = s[3:].strip(); L = out[tid] = []; mode = None; continue
        if s.startswith('!!'):
            check(s[2:], at)
            continue
        if s.startswith('## '):
            m = re.match(r'## (.*?)(?:\s*\[([\d,\s]+)\])?$', s); cur = {'t': 'derive', 'x': m[1], 's': []}
            if m[2]: cur['f'] = [int(x) for x in m[2].split(',')]
            L.append(cur); mode = 'steps'
        elif s.startswith('say '):
            if mode == 'steps' and not cur['s']: cur['w'] = s[4:]
            else: errs.append(f'{at} "say" must stand directly below a ## line')
        elif s.startswith('# '): L.append({'t': 'h', 'x': s[2:]}); mode = None
        elif s.startswith('ex '): cur = {'t': 'ex', 'x': s[3:], 'q': [], 's': []}; L.append(cur); mode = 'ex'
        elif s.startswith('- ') and mode in ('steps', 'ex'): cur['s'].append([s[2:], ''])
        elif s.startswith('= '):
            if mode in ('steps', 'ex') and (cur['s'] or mode == 'steps'):
                if cur['s'] and not cur['s'][-1][1]: cur['s'][-1][1] = s[2:]
                else: cur['s'].append(['', s[2:]])
            else: L.append({'t': 'eq', 'x': s[2:]})
        elif s.startswith('fig '):
            a, _, b = s[4:].partition('|'); a = a.strip()
            if a not in figs: errs.append(f'{at} no figure {a}')
            L.append({'t': 'fig', 'n': a, 'x': b.strip()}); mode = None
        elif re.match(r'<<\d+$', s): L.append(base[tid][int(s[2:])]); mode = None
        elif s.startswith('* '):
            if mode != 'ul': L.append({'t': 'ul', 'x': []}); mode = 'ul'
            L[-1]['x'].append(s[2:])
        elif s.startswith('tab'): cur = {'t': 'table', 'x': s[4:], 'r': []}; L.append(cur); mode = 'tab'
        elif s.startswith('| ') and mode == 'tab':
            cur['r'].append([x.strip() for x in s[2:].split(';;')])
            if len(cur['r'][-1]) != len(cur['r'][0]): errs.append(f'{at} table row length')
        elif m := re.match(r'(key|warn|tip) ', s): L.append({'t': m[1], 'x': s[len(m[0]):]}); mode = None
        elif mode == 'ex' and not cur['s']: cur['q'].append(s)
        elif s.startswith(('- ', '| ')): errs.append(f'{at} line outside a derivation, example or table: {s[:50]}')
        else: L.append({'t': 'p', 'x': s}); mode = None
    return out

index = json.loads((R/'data/index.json').read_text()); strings = []; tot = proved = 0; size = {}
data = [json.loads((R/f'data/{i}.json').read_text()) for i in range(1, len(index)+1)]
mocks = papers.merge(data, index, check, errs)
(R/'data/index.json').write_text(json.dumps(index, ensure_ascii=False, separators=(',', ':')))
(R/'data/papers.js').write_text('JAM.papers(' + json.dumps(mocks, separators=(',', ':')) + ');\n')
for ui, u in enumerate(index, 1):
    f = R/f'data/{ui}.json'; d = data[ui-1]; src = {}
    for p in sorted((R/'content').glob(f'{ui}*.txt')): src.update(parse(p))
    known = {t['id'] for t in d['topics']}
    errs += [f'unknown topic {x}' for x in src if x not in known]
    for t in d['topics']:
        L = src.get(t['id'])
        if L is None:
            if not partial: errs.append(f"unit {ui}: {t['id']} is not written")
            continue
        t['lesson'] = L; size[t['id']] = sum(len(json.dumps(b, ensure_ascii=False)) for b in L)
        have = {i for b in L for i in b.get('f', [])}; need = set(range(len(t['formulas'])))
        tot += len(need); proved += len(need & have)
        if need - have: errs.append(f"{t['id']}: formulas without derivation {sorted(need-have)}")
        if have - need: errs.append(f"{t['id']}: formula numbers do not exist {sorted(have-need)}")
        for b in L:
            if b['t'] == 'derive' and not b.get('w'): errs.append(f"{t['id']}: no explanation (say) for {b['x']}")
        if not any(b['t'] == 'ex' for b in L): errs.append(f"{t['id']}: no worked example")
    def walk(x, w):
        if isinstance(x, dict):
            if x.get('t') == 'eq': strings.append([w, 1, x['x']])
            elif 's' in x and x.get('t') in ('derive', 'ex'):
                for a, b in x['s']:
                    walk(a, w)
                    if b: strings.append([w, 1, b])
                walk(x['x'], w); walk(x.get('q', []), w); walk(x.get('w'), w)
            else: walk(x.get('x'), w); walk(x.get('r'), w)
        elif isinstance(x, list): [walk(y, w) for y in x]
        elif isinstance(x, str):
            parts = re.split(r'(\$[^$]*\$)', x)
            strings.extend([w, 0, y[1:-1]] for y in parts[1::2])
            if re.search(r'\\[a-zA-Z]', ''.join(parts[::2])): errs.append(f'{w}: LaTeX outside $: {x[:70]}')
    for t in d['topics']:
        for q in t['questions']:
            w = f"{t['id']}/{q['id']} ({q['src']})"; [walk(x, w) for x in q['q']+q['o']]
            for a, b in q['s']:
                walk(a, w)
                if b: strings.append([w, 1, b])
    for t in d['topics']: walk(t['lesson'], t['id']); [strings.append([t['id'], 1, b]) for a, b in t['formulas']]
    txt = json.dumps(d, ensure_ascii=False, separators=(',', ':')); f.write_text(txt)
    (R/f'data/{ui}.js').write_text(f'JAM.unit({ui-1},{txt});\n')
(R/'data/index.js').write_text('JAM.index(' + json.dumps(index, ensure_ascii=False, separators=(',', ':')) + ');\n')
js = "const k=require(process.argv[1]);let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{let n=0;for(const [w,d,x] of JSON.parse(s)){try{k.renderToString(x,{displayMode:!!d,throwOnError:true,strict:'ignore'})}catch(e){if(n++<25)console.log(w+': '+e.message.slice(0,150))}}})"
r = subprocess.run(['node', '-e', js, str(R/'vendor/katex/katex.min.js')], input=json.dumps(strings), capture_output=True, text=True)
errs += r.stdout.splitlines() + ([r.stderr[:300]] if r.returncode else [])
files = ['./'] + sorted(str(p.relative_to(R)) for d in ('css', 'data', 'icons', 'img', 'js', 'vendor') for p in (R/d).rglob('*') if p.is_file() and p.suffix not in ('.txt', '.json') and p.name != 'LICENSE' and 'source-serif' not in p.name) + ['manifest.webmanifest']
# the version stands behind every script and style in index.html, so that no browser keeps an old one
page = re.sub(r'\?v=[0-9a-f]+', '', (R/'index.html').read_text()); (R/'index.html').write_text(page)
hh = hashlib.sha256(b''.join((R/(x if x != './' else 'index.html')).read_bytes() for x in files)).hexdigest()[:10]
(R/'index.html').write_text(re.sub(r'((?:src|href)="(?:js|css|vendor)/[^"?]+\.(?:js|css))"', rf'\1?v={hh}"', page))
sw = (R/'sw.js').read_text(); sw = re.sub(r"V = P \+ '[^']*', FILES = \[.*?\];", lambda m: f"V = P + '{hh}', FILES = {json.dumps(files)};", sw, count=1, flags=re.S); (R/'sw.js').write_text(sw)
print(f'lessons {len(size)}/107  formulas proved {proved}/{tot}  numeric checks {checks}  maths strings {len(strings)}  questions {sum(len(t['questions']) for d in data for t in d['topics'])}  papers {len(mocks)}')
if size: print('shortest:', sorted((v, k) for k, v in size.items())[:4])
if errs: print(f'{len(errs)} PROBLEMS'); print('\n'.join(errs[:40])); sys.exit(1)
