import { boardWrap, buildBoard } from './board';
import type { GameController, GameDef, GameHost } from './types';
import { clear, el, grid, range, shuffle } from '../core/utils';

const SUN = 1;
const MOON = 2;

export const tango: GameDef = {
  key: 'tango',
  name: 'Tango',
  icon: '☯️',
  tagline: 'Pattern recognition',
  blurb: 'Balance suns and moons across every row and column without three in a row.',
  rules:
    'Each row and column needs an equal number of ☀️ and 🌙, and never three identical symbols in a row. <b>=</b> means the two cells match, <b>✕</b> means they differ.',
  secondaryLabel: 'Reset',
  difficulties: [
    { id: '6', label: '6×6', tier: 'easy', base: 500, par: 180 },
    { id: '8', label: '8×8', tier: 'medium', base: 900, par: 360 },
  ],
  create: (host) => new TangoGame(host),
};

interface Constraint {
  r1: number; c1: number; r2: number; c2: number;
  horizontal: boolean;
  sign: '=' | 'x';
}

class TangoGame implements GameController {
  private size = 6;
  private board: number[][] = [];
  private givens: boolean[][] = [];
  private solution: number[][] = [];
  private constraints: Constraint[] = [];
  private cells: HTMLElement[] = [];
  private active = false;

  constructor(private host: GameHost) {}

  newGame(difficultyId: string) {
    this.size = Number(difficultyId) || 6;
    this.active = false;
    this.generate();
    this.render();
    this.host.setSubtitle(`${this.size}×${this.size} grid`);
    this.host.timer.start();
    this.active = true;
  }

  secondary() {
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) if (!this.givens[r][c]) this.board[r][c] = 0;
    }
    this.redraw();
    this.host.cue('toggle');
  }

  private generate() {
    const n = this.size;
    // Retry rather than recurse into newGame — a failed fill must not restart the timer.
    let solution: number[][] | null = null;
    for (let attempt = 0; attempt < 40 && !solution; attempt++) {
      const candidate = grid(n, n, () => 0);
      if (this.fill(candidate, 0, 0)) solution = candidate;
    }
    if (!solution) solution = grid(n, n, () => (0 as number));

    this.solution = solution;
    this.board = grid(n, n, () => 0);
    this.givens = grid(n, n, () => false);

    for (const i of shuffle(range(n * n)).slice(0, Math.ceil(n * n * 0.42))) {
      const r = Math.floor(i / n);
      const c = i % n;
      this.board[r][c] = solution[r][c];
      this.givens[r][c] = true;
    }

    const pairs: Constraint[] = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (c + 1 < n) pairs.push({ r1: r, c1: c, r2: r, c2: c + 1, horizontal: true, sign: '=' });
        if (r + 1 < n) pairs.push({ r1: r, c1: c, r2: r + 1, c2: c, horizontal: false, sign: '=' });
      }
    }
    this.constraints = shuffle(pairs)
      .slice(0, Math.ceil(pairs.length * 0.26))
      .map((p) => ({
        ...p,
        sign: solution![p.r1][p.c1] === solution![p.r2][p.c2] ? ('=' as const) : ('x' as const),
      }));
  }

  private fill(b: number[][], r: number, c: number): boolean {
    const n = this.size;
    if (r === n) return true;
    const nr = c + 1 === n ? r + 1 : r;
    const nc = c + 1 === n ? 0 : c + 1;
    for (const v of shuffle([SUN, MOON])) {
      b[r][c] = v;
      if (this.partialOk(b, r, c) && this.fill(b, nr, nc)) return true;
      b[r][c] = 0;
    }
    return false;
  }

  private partialOk(b: number[][], r: number, c: number): boolean {
    const n = this.size;
    const half = n / 2;
    if (c >= 2 && b[r][c - 1] === b[r][c] && b[r][c - 2] === b[r][c]) return false;
    if (r >= 2 && b[r - 1][c] === b[r][c] && b[r - 2][c] === b[r][c]) return false;
    if (b[r].filter((v) => v === SUN).length > half) return false;
    if (b[r].filter((v) => v === MOON).length > half) return false;
    const col = range(r + 1).map((i) => b[i][c]);
    if (col.filter((v) => v === SUN).length > half) return false;
    if (col.filter((v) => v === MOON).length > half) return false;
    return true;
  }

  private render() {
    clear(this.host.board);
    clear(this.host.controls);
    this.cells = [];

    const n = this.size;
    const board = buildBoard({ n, max: 420, className: 'board-overflow' });
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const cell = el('div', { class: 'tango-cell', 'data-r': r, 'data-c': c });
        if (!this.givens[r][c]) cell.addEventListener('click', () => this.cycle(r, c));
        this.cells.push(cell);
        board.append(cell);
      }
    }

    for (const con of this.constraints) {
      const host = this.cells[con.r1 * n + con.c1];
      host.append(
        el('div', { class: `sign ${con.horizontal ? 'sign-h' : 'sign-v'}` }, con.sign === '=' ? '=' : '✕')
      );
    }

    this.host.board.append(boardWrap(board));
    this.redraw();
  }

  private redraw() {
    const n = this.size;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const cell = this.cells[r * n + c];
        const v = this.board[r][c];
        // Keep the constraint badge; only swap the symbol text node.
        const glyph = v === SUN ? '☀️' : v === MOON ? '🌙' : '';
        const text = cell.childNodes[0];
        if (text && text.nodeType === Node.TEXT_NODE) text.nodeValue = glyph;
        else cell.prepend(document.createTextNode(glyph));
        cell.classList.toggle('cell-given', this.givens[r][c]);
      }
    }
    this.markConflicts();
  }

  private markConflicts() {
    const n = this.size;
    this.cells.forEach((cell) => cell.classList.remove('cell-conflict'));
    for (const con of this.constraints) {
      const v1 = this.board[con.r1][con.c1];
      const v2 = this.board[con.r2][con.c2];
      if (!v1 || !v2) continue;
      const same = v1 === v2;
      if ((con.sign === '=' && !same) || (con.sign === 'x' && same)) {
        this.cells[con.r1 * n + con.c1]?.classList.add('cell-conflict');
        this.cells[con.r2 * n + con.c2]?.classList.add('cell-conflict');
      }
    }
  }

  private cycle(r: number, c: number) {
    if (!this.active || this.givens[r][c]) return;
    const before = this.board[r][c];
    this.board[r][c] = (before + 1) % 3;
    this.redraw();

    if (this.board[r][c]) {
      this.host.move(this.board[r][c] === this.solution[r][c]);
      this.host.cue('place');
      this.host.buzz('light');
    } else {
      this.host.cue('tap');
    }

    if (this.isSolved()) {
      this.active = false;
      this.host.win();
    }
  }

  private isSolved(): boolean {
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        if (this.board[r][c] !== this.solution[r][c]) return false;
      }
    }
    return true;
  }
}
