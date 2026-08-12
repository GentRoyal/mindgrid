import { el } from '../core/utils';

const NS = 'http://www.w3.org/2000/svg';

export interface Point {
  /** Axis tick text; only a few are drawn to avoid collisions. */
  label: string;
  /** Full description used by the tooltip and the accessible summary. */
  title: string;
  value: number;
}

const svgEl = <K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {}
): SVGElementTagNameMap[K] => {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
};

/** Bar with only its top corners rounded, anchored flat to the baseline. */
function barPath(x: number, y: number, w: number, h: number, r: number): string {
  const radius = Math.min(r, w / 2, h);
  return (
    `M${x} ${y + h}` +
    `V${y + radius}` +
    `a${radius} ${radius} 0 0 1 ${radius} ${-radius}` +
    `h${w - radius * 2}` +
    `a${radius} ${radius} 0 0 1 ${radius} ${radius}` +
    `V${y + h}Z`
  );
}

export interface BarChartOptions {
  data: Point[];
  /** Draw a tick label every Nth bar. */
  tickEvery?: number;
  height?: number;
  unit?: string;
}

/**
 * Single-series daily activity. One series means no legend is needed — the
 * card heading names it — and identity is never carried by color alone.
 */
export function barChart(opts: BarChartOptions): HTMLElement {
  const { data, unit = '' } = opts;
  const W = 320;
  const H = opts.height ?? 116;
  const padB = 14;
  const padT = 6;
  const plotH = H - padB - padT;

  const max = Math.max(1, ...data.map((d) => d.value));
  const slot = W / data.length;
  const gap = Math.min(2, slot * 0.18);
  const barW = Math.max(2, slot - gap);
  const tickEvery = opts.tickEvery ?? Math.ceil(data.length / 7);

  const frame = el('div', { class: 'chart-frame' });
  const tip = el('div', { class: 'chart-tip' });

  const svg = svgEl('svg', {
    class: 'chart',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label':
      `Activity chart. ${data.filter((d) => d.value > 0).length} active ` +
      `of ${data.length} days, peak ${max}${unit ? ' ' + unit : ''}.`,
  });

  data.forEach((d, i) => {
    const x = i * slot + gap / 2;
    const h = d.value > 0 ? Math.max(3, (d.value / max) * plotH) : 2;
    const y = padT + plotH - h;

    // Hit area first so the CSS sibling selector can tint the bar behind it.
    const hit = svgEl('rect', {
      class: 'hit',
      x: i * slot,
      y: 0,
      width: slot,
      height: H - padB,
    });
    const bar = svgEl('path', {
      class: d.value > 0 ? 'bar' : 'bar-empty',
      d: barPath(x, y, barW, h, 4),
    });

    const show = () => {
      tip.textContent = d.title;
      tip.style.left = `${((i * slot + slot / 2) / W) * 100}%`;
      tip.style.top = `${(y / H) * 100}%`;
      tip.classList.add('show');
      hit.classList.add('on');
    };
    const hide = () => {
      tip.classList.remove('show');
      hit.classList.remove('on');
    };
    hit.addEventListener('pointerenter', show);
    hit.addEventListener('pointerdown', show);
    hit.addEventListener('pointerleave', hide);
    svg.addEventListener('pointercancel', hide);

    svg.append(hit, bar);
  });

  svg.append(
    svgEl('line', { class: 'baseline', x1: 0, y1: padT + plotH, x2: W, y2: padT + plotH })
  );

  data.forEach((d, i) => {
    if (i % tickEvery !== 0 && i !== data.length - 1) return;
    const text = svgEl('text', {
      class: 'axis',
      x: i * slot + slot / 2,
      y: H - 3,
      'text-anchor': 'middle',
    });
    text.textContent = d.label;
    svg.append(text);
  });

  frame.append(svg, tip);
  return frame;
}

/** Compact inline trend line for a stat card. */
export function sparkline(values: number[], width = 96, height = 26): SVGSVGElement {
  const svg = svgEl('svg', {
    class: 'chart',
    viewBox: `0 0 ${width} ${height}`,
    'aria-hidden': 'true',
  });
  if (values.length < 2) return svg;

  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const step = width / (values.length - 1);
  const pts = values.map((v, i) => [i * step, height - 2 - ((v - min) / span) * (height - 4)]);

  svg.append(
    svgEl('path', {
      class: 'spark-line',
      d: pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' '),
    })
  );
  return svg;
}
