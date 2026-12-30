"""Past JAM papers: content/papers/<year>.txt -> questions in the topics of data/N.json and data/papers.js.
Used by build.py. One question:
  # 14 1.8 A c627d2ee     number, unit.topic (topic counted from 0), our own answer, and the id of the same question if the course already has it
  text                    lines of the question
  A) option               the four options ("graphs" = the options are drawn in the figure)
  - step / = maths        the solution; without steps the solution of the course question is kept
  !! expr ~ value         numeric check
The answer is compared with the official key in keys.json. "MTA" there means marks to all, "or" several accepted answers.
A figure is used when img/papers/<year>-<number>.webp exists. Kind and marks follow from the number.
Papers before 2015 were written by hand and had another pattern: their objective questions are in old.txt and only go into the question bank
  # 2013.17 5.7 360.3:359:362 [id]     year.number; a letter or  answer:lowest:highest  for a number"""
import json, re, hashlib, pathlib
R = pathlib.Path(__file__).resolve().parent.parent; D = R/'content/papers'
KEYS = json.loads((D/'keys.json').read_text())
kind = lambda n: ('mcq', 1) if n <= 10 else ('mcq', 2) if n <= 30 else ('msq', 2) if n <= 40 else ('nat', 1) if n <= 50 else ('nat', 2)
tex = lambda s: '$' + s + '$'

def choices(v, ranges, seed):
    """four numbers for practice with options: the right one and three wrong ones of the same look"""
    places = len(v.split('.')[1]) if '.' in v else 0; x = float(v); f = [.5, 1.5, 2, .75, 1.25, .25, 3, 4]; h = int(seed, 16)
    near = [x*k for k in f[h % 3:] + f[:h % 3]] + [x+1, x+2, x-1, x+3, x+4] if x else [1, 2, -1, .5]
    out = [v]
    for y in near:
        t = f'{y:.{places}f}'
        if t not in out and float(t) and not any(a <= float(t) <= b for a, b in ranges): out.append(t)
        if len(out) == 4: break
    out.sort(key=float); return [tex(t) for t in out], out.index(v)

def parse(path, check, errs):
    qs = {}; q = None
    for n, raw in enumerate(path.read_text().split('\n'), 1):
        s = raw.strip(); at = f'papers/{path.name}:{n}'
        if not s: continue
        if s.count('$') % 2: errs.append(f'{at} odd number of $')
        if m := re.match(r'# (?:(\d{4})\.)?(\d+) (\d)\.(\d+) (\S+)(?: ([0-9a-f]{8}))?$', s): q = {'no': f'{m[1]}-{m[2]}' if m[1] else int(m[2]), 'u': int(m[3]), 't': int(m[4]), 'ans': m[5], 'old': m[6], 'q': [], 'o': [], 's': [], 'at': at}; qs[q['no']] = q
        elif s.startswith('#') or not q: errs.append(f'{at} not understood: {s[:50]}')
        elif s.startswith('!!'): check(s[2:], at)
        elif s == 'graphs': q['o'] = ['Figure (A)', 'Figure (B)', 'Figure (C)', 'Figure (D)']
        elif re.match(r'[A-D]\) ', s): q['o'].append(s[3:])
        elif s.startswith('- '): q['s'].append([s[2:], ''])
        elif s.startswith('= '):
            if q['s'] and not q['s'][-1][1]: q['s'][-1][1] = s[2:]
            else: q['s'].append(['', s[2:]])
        elif q['s']: errs.append(f'{at} text after the solution: {s[:50]}')
        else: q['q'].append(s)
    return qs

def take(units, qid):
    """removes a question from the topics and returns it"""
    old = None
    for u in units:
        for t in u['topics']:
            for x in t['questions']:
                if x['id'] == qid: old = x
            t['questions'] = [x for x in t['questions'] if x['id'] != qid]
    return old

def figure(q, p, name, errs):
    if (R/f'img/papers/{name}.webp').exists(): q['img'] = f'img/papers/{name}.webp'
    elif re.search(r'(?i)in the figure|see the figure|figure below|shown below|below figure', ' '.join(p['q']+p['o'])) or p['o'][:1] == ['Figure (A)']: errs.append(f"{p['at']} speaks of a figure, but there is none")

def bank(units, check, errs):
    """the questions of old.txt"""
    for no, p in parse(D/'old.txt', check, errs).items():
        y, n = no.split('-'); at = p['at']; sid = hashlib.sha1(f'jam{no}'.encode()).hexdigest()[:8]; new = take(units, sid); old = take(units, p['old']) if p['old'] else new
        if p['old'] and not old: errs.append(f"{at} no question {p['old']}")
        q = {'kind': 'mcq', 'm': 1 if y == '2014' and int(n) <= 10 else 2, 'src': f'JAM {y}', 'tag': f'JAM {y} Q.{n}', 'q': p['q'], 'o': p['o'], 's': p['s'] or (old or {}).get('s', []), 'id': p['old'] or sid, 'pyq': 1}
        if ':' in p['ans']:
            v, lo, hi = p['ans'].split(':'); q['kind'] = 'nat'; q['lo'], q['hi'] = float(lo), float(hi); q['o'], i = choices(v, [[float(lo), float(hi)]], sid); q['ok'] = [i]
        else: q['ok'] = ['ABCD'.index(p['ans'])]
        if len(q['o']) != 4 or not q['s'] or not q['q']: errs.append(f'{at} text, options or solution missing')
        figure(q, p, no, errs); units[p['u']-1]['topics'][p['t']]['questions'].append(q)

def merge(units, index, check, errs):
    """puts the questions of all papers into the units (list of the data files) and the index; returns [[year, [ids]], ...]"""
    out = []; bank(units, check, errs)
    for f in sorted(D.glob('[12]*.txt'), reverse=True):
        y = f.stem; ids = []; P = parse(f, check, errs); key = KEYS[y]
        if sorted(P) != list(range(1, 61)): errs.append(f'paper {y}: missing {[i for i in range(1, 61) if i not in P]}')
        for no in sorted(P):
            p = P[no]; at = p['at']; k, m = kind(no); K = key[no-1]; sid = hashlib.sha1(f'jam{y}-{no}'.encode()).hexdigest()[:8]; qid = p['old'] or sid
            old = take(units, sid); old = take(units, qid) or old
            if p['old'] and old and old['id'] != qid: old = None
            if p['old'] and not old: errs.append(f'{at} no question {qid}')
            if not p['q']: errs.append(f'{at} no text')
            q = {'kind': k, 'm': m, 'src': f'JAM {y}', 'tag': f'JAM {y} Q.{no}', 'q': p['q'], 'o': p['o'], 's': p['s'] or (old or {}).get('s', []), 'id': qid, 'pyq': 1, 'paper': [int(y), no]}
            if not q['s']: errs.append(f'{at} no solution')
            if K == 'MTA': q['mta'] = 1
            if k == 'nat':
                r = [[float(z) for z in w.split()] for w in K.split(' or ')] if K != 'MTA' else [[float(p['ans'])]*2]; r = [[w[0], w[-1]] for w in r]
                if not any(a-1e-9 <= float(p['ans']) <= b+1e-9 for a, b in r): errs.append(f"{at} our answer {p['ans']} is not in the official range {K}")
                r.sort(key=lambda w: not w[0]-1e-9 <= float(p['ans']) <= w[1]+1e-9); num = lambda z: int(z) if z == int(z) else z
                q['lo'], q['hi'] = num(r[0][0]), num(r[0][1])
                if len(r) > 1: q['alt'] = [[num(a), num(b)] for a, b in r[1:]]
                if q['o']: q['ok'] = [i for i, o in enumerate(q['o']) if o.strip('$') == p['ans']]
                else: q['o'], i = choices(p['ans'], r, sid); q['ok'] = [i]
                if len(q['ok']) != 1: errs.append(f'{at} no single right choice')
            else:
                if len(q['o']) != 4: errs.append(f"{at} {len(q['o'])} options")
                sets = [p['ans']] if K == 'MTA' else K.split(' or ')
                if p['ans'] not in sets: errs.append(f"{at} our answer {p['ans']}, official {K}")
                q['ok'] = ['ABCD'.index(c) for c in p['ans']]
                if len(sets) > 1: q['alt'] = [['ABCD'.index(c) for c in s] for s in sets if s != p['ans']]
            figure(q, p, f'{y}-{no}', errs)
            units[p['u']-1]['topics'][p['t']]['questions'].append(q); ids.append(qid)
        out.append([int(y), ids])
    seen = [i for _, l in out for i in l]
    if len(seen) != len(set(seen)): errs.append('a question id is used by two papers')
    for u, x in zip(units, index):
        for t, z in zip(u['topics'], x['topics']): z['q'] = [[q['id'], q['m'], q['kind'], 1 if q.get('pyq') else 0] + ([1] if q.get('mta') else []) for q in t['questions']]
    return out
