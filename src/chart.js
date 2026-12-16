// Tiny SVG line chart for one series over dates. Used as small multiples
// (one chart per measure) so there is never a second y-axis.

const SVG = 'http://www.w3.org/2000/svg';

function el(name, attrs = {}, text) {
  const node = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

const dayNum = (iso) => Date.parse(`${iso}T00:00:00Z`) / 86400000;

/** Evenly spaced "nice" ticks covering [min, max]. */
export function niceTicks(min, max, count = 3) {
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
  return ticks;
}

/**
 * points: [{ x: 'YYYY-MM-DD', y: number }] sorted by date.
 * Returns a <figure> with an accessible SVG chart.
 */
export function lineChart(points, { title, unit = '' }) {
  const W = 320;
  const H = 150;
  const pad = { l: 36, r: 44, t: 10, b: 22 };
  const xs = points.map((p) => dayNum(p.x));
  const ys = points.map((p) => p.y);
  const ticks = niceTicks(Math.min(...ys), Math.max(...ys));
  const [y0, y1] = [ticks[0], ticks.at(-1)];
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const sx = (x) => pad.l + ((x - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r);
  const sy = (y) => H - pad.b - ((y - y0) / (y1 - y0 || 1)) * (H - pad.t - pad.b);

  const fig = document.createElement('figure');
  fig.className = 'chart';
  const cap = document.createElement('figcaption');
  cap.textContent = unit ? `${title} (${unit})` : title;

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
  svg.append(el('title', {}, `${title}: ${points.map((p) => `${p.x} ${p.y}${unit}`).join(', ')}`));

  for (const t of ticks) {
    svg.append(el('line', { x1: pad.l, x2: W - pad.r, y1: sy(t), y2: sy(t), class: 'grid' }));
    svg.append(el('text', { x: pad.l - 6, y: sy(t) + 4, class: 'axis', 'text-anchor': 'end' }, String(t)));
  }
  const fmtDate = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
  svg.append(el('text', { x: sx(xs[0]), y: H - 6, class: 'axis', 'text-anchor': 'start' }, fmtDate(points[0].x)));
  svg.append(el('text', { x: sx(xs.at(-1)), y: H - 6, class: 'axis', 'text-anchor': 'end' }, fmtDate(points.at(-1).x)));

  const d = points.map((p, i) => `${i ? 'L' : 'M'}${sx(xs[i]).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  svg.append(el('path', { d, class: 'line' }));

  points.forEach((p, i) => {
    const g = el('g', { class: 'pt', tabindex: '0' });
    g.append(el('title', {}, `${p.x}: ${p.y}${unit ? ` ${unit}` : ''}`));
    g.append(el('circle', { cx: sx(xs[i]), cy: sy(p.y), r: 12, class: 'hit' }));
    g.append(el('circle', { cx: sx(xs[i]), cy: sy(p.y), r: 4, class: 'dot' }));
    svg.append(g);
  });

  const last = points.at(-1);
  svg.append(el('text', { x: sx(xs.at(-1)) + 8, y: sy(last.y) + 4, class: 'value' }, String(last.y)));

  fig.append(cap, svg);
  return fig;
}
