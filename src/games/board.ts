import { el } from '../core/utils';

export interface BoardOptions {
  /** Track count used for font scaling — usually the number of columns. */
  n: number;
  cols?: string;
  rows?: string;
  max?: number;
  gap?: string;
  square?: boolean;
  /** Explicit width/height ratio for non-square boards, e.g. "9 / 6". */
  aspect?: string;
  className?: string;
}

/**
 * All boards are fluid grids: columns are fr units and the whole board is
 * `min(100%, max)` wide, so nothing can ever overflow a 320px viewport.
 */
export function buildBoard(o: BoardOptions): HTMLDivElement {
  const node = el('div', { class: `board ${o.className ?? ''}`.trim() });
  const style = node.style;
  style.setProperty('--n', String(o.n));
  if (o.max) style.setProperty('--board-max', `${o.max}px`);
  if (o.gap) style.setProperty('--gap', o.gap);
  style.gridTemplateColumns = o.cols ?? `repeat(${o.n}, minmax(0, 1fr))`;
  if (o.rows) style.gridTemplateRows = o.rows;
  if (o.aspect) style.aspectRatio = o.aspect;
  else if (o.square === false) style.aspectRatio = 'auto';
  return node;
}

export function boardWrap(board: HTMLElement): HTMLDivElement {
  return el('div', { class: 'board-wrap' }, board);
}

/** A 1..n keypad plus erase, sized for thumbs. */
export function buildKeypad(
  n: number,
  onDigit: (d: number) => void,
  onErase: () => void
): HTMLDivElement {
  const pad = el('div', { class: 'keypad' });
  // Keep keys comfortably large: 9 across only when there is room for it.
  const perRow = n <= 6 ? n + 1 : Math.ceil((n + 1) / 2);
  pad.style.gridTemplateColumns = `repeat(${perRow}, minmax(0, 1fr))`;

  for (let d = 1; d <= n; d++) {
    pad.append(
      el('button', {
        class: 'key',
        type: 'button',
        'data-key': d,
        'aria-label': `Enter ${d}`,
        onclick: () => onDigit(d),
      }, String(d))
    );
  }
  pad.append(
    el('button', {
      class: 'key',
      type: 'button',
      'aria-label': 'Erase',
      onclick: onErase,
    }, '⌫')
  );
  return pad;
}

export function toolButton(
  label: string,
  iconPath: string,
  onClick: () => void
): HTMLButtonElement {
  const btn = el('button', { class: 'tool', type: 'button', onclick: onClick });
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.innerHTML = iconPath;
  btn.append(svg, el('span', {}, label));
  return btn;
}

export const ICONS = {
  pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  bulb: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  eraser: '<path d="M20 20H7l-4-4 9.5-9.5 7.5 7.5-2 2.5"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
};
