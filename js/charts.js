'use strict';
/* Two small SVG charts with tooltip and table: a line of daily percent and columns of daily marks. */
function chartBox(html, rows, heads) {
  const d = document.createElement('div'); d.className = 'chart'; d.innerHTML = html + `<details class="sm"><summary class="mut">Show as table</summary><div class="tw"><table><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td class="num">${c}</td>`).join('')}</tr>`).join('')}</table></div></details>`; return d;
}
function hover(box, pts, txt) {
  const svg = box.querySelector('svg'), W = +svg.viewBox.baseVal.width, H = +svg.viewBox.baseVal.height, tip = document.createElement('div'), ln = svg.querySelector('.hl'); tip.className = 'tip'; tip.hidden = true; box.append(tip);
  const mv = e => { const b = svg.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * W; let k = 0; pts.forEach((p, i) => { if (Math.abs(p[0] - x) < Math.abs(pts[k][0] - x)) k = i; }); tip.textContent = txt[k]; tip.hidden = false; tip.style.left = Math.max(60, Math.min(b.width - 60, pts[k][0] / W * b.width)) + 'px'; tip.style.top = pts[k][1] / H * b.height + 'px'; if (ln) { ln.setAttribute('x1', pts[k][0]); ln.setAttribute('x2', pts[k][0]); ln.style.display = ''; } };
  svg.addEventListener('pointermove', mv); svg.addEventListener('pointerdown', mv); svg.addEventListener('pointerleave', () => { tip.hidden = true; if (ln) ln.style.display = 'none'; });
}
const dayName = k => { const [y, m, d] = k.split('-'); return `${+d} ${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[m - 1]}`; };
/* days: [{k:'2026-12-25', got, max, n, ok}] */
function lineChart(days, color, target) {
  const W = Math.min(900, Math.max(320, (document.getElementById('main').clientWidth || 700) - 60)), H = 220, L = 38, R = 58, T = 14, B = 28, n = days.length, X = i => n < 2 ? (L + W - R) / 2 : L + i * (W - L - R) / (n - 1), p = days.map(d => Math.max(0, 100 * d.got / d.max)), Y = v => H - B - v / 100 * (H - T - B);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Marks scored each day in percent of the marks tried">`;
  for (const v of [0, 25, 50, 75, 100]) s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--${v ? 'grid' : 'axis'})"/><text x="${L - 7}" y="${Y(v) + 4}" text-anchor="end">${v}%</text>`;
  if (target) s += `<line x1="${L}" x2="${W - R}" y1="${Y(target)}" y2="${Y(target)}" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${W - R + 5}" y="${Y(target) + 4}">goal ${target}</text>`;
  const st = Math.max(1, Math.ceil(n / Math.floor((W - L - R) / 64))); days.forEach((d, i) => { if (i % st === 0 || (i === n - 1 && i % st > st / 2)) s += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${dayName(d.k)}</text>`; });
  s += `<line class="hl" y1="${T}" y2="${H - B}" stroke="var(--axis)" style="display:none"/>`; if (n > 1) s += `<path d="M${p.map((v, i) => X(i) + ' ' + Y(v)).join('L')}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  p.forEach((v, i) => { if (n <= 31 || i === n - 1) s += `<circle cx="${X(i)}" cy="${Y(v)}" r="4.5" fill="${color}" stroke="var(--card)" stroke-width="2"/>`; }); s += '</svg>';
  const box = chartBox(s, days.map((d, i) => [dayName(d.k), Math.round(p[i]) + ' %', d.got.toFixed(1) + ' / ' + d.max, d.n]), ['Day', 'Marks', 'Got / tried', 'Questions']); hover(box, p.map((v, i) => [X(i), Y(v)]), days.map((d, i) => `${dayName(d.k)}\n${Math.round(p[i])} % of the marks\n${d.got.toFixed(1)} of ${d.max}, ${d.n} questions`)); return box;
}
function columnChart(days, color) {
  const W = Math.min(900, Math.max(320, (document.getElementById('main').clientWidth || 700) - 60)), H = 180, L = 38, R = 8, T = 16, B = 28, n = days.length, top = Math.max(5, ...days.map(d => d.got)), k = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find(s => top / s <= 4) || 1000, M = Math.ceil(top / k) * k, bw = (W - L - R) / n, w = Math.min(24, bw - 2), Y = v => H - B - v / M * (H - T - B), X = i => L + bw * (i + .5);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Marks collected each day">`; for (let v = 0; v <= M; v += k) s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--${v ? 'grid' : 'axis'})"/><text x="${L - 7}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`;
  const st = Math.max(1, Math.ceil(n / Math.floor((W - L - R) / 64))); days.forEach((d, i) => { const h = Y(0) - Y(Math.max(0, d.got)); if (h > 0) { const r = Math.min(4, h, w / 2), x = X(i) - w / 2, y = Y(0) - h; s += `<path d="M${x} ${Y(0)}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${Y(0)}Z" fill="${color}"/>`; } if (i % st === 0) s += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${dayName(d.k)}</text>`; }); s += '</svg>';
  const box = chartBox(s, days.map(d => [dayName(d.k), d.got.toFixed(1), d.n]), ['Day', 'Marks', 'Questions']); hover(box, days.map((d, i) => [X(i), Y(Math.max(0, d.got))]), days.map(d => `${dayName(d.k)}\n${d.got.toFixed(1)} marks\n${d.n} questions, ${d.ok} right`)); return box;
}
