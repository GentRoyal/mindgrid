import { boardWrap, buildBoard, buildKeypad } from './board';
import type { GameController, GameDef, GameHost } from './types';
import { clear, el, grid, range, shuffle } from '../core/utils';

const MAX_ERRORS = 3;

export const futoshiki: GameDef = {
  key: 'futoshiki',
  name: 'Futoshiki',
  icon: '⚖️',
  tagline: 'Ordering & inference',
  blurb: 'A Latin square where the greater-than signs do the talking.',
  rules:
    'Place 1–N once per row and column, and respect every <b>&lt;</b> / <b>&gt;</b> sign between neighbouring cells. Three mistakes ends the run.',
  maxErrors: MAX_ERRORS,
  secondaryLabel: 'Reset',
  difficulties: [
    { id: '4', label: '4×4', tier: 'easy', base: 350, par: 90 },
    { id: '5', label: '5×5', tier: 'medium', base: 650, par: 180 },
    { id: '6', label: '6×6', tier: 'hard', base: 1000, par: 300 },
  ],
  create: (host) => new FutoshikiGame(host),
};

class FutoshikiGame implements GameController {
  private size = 5;
  private board: number[][] = [];
  private initial: number[][] = [];
  private given: boolean[][] = [];
  /** ineqH[r][c] sits between (r,c) and (r,c+1); ineqV[r][c] between (r,c) and (r+1,c). */
  private ineqH: string[][] = [];
  private ineqV: string[][] = [];
  private sel: { r: number; c: number } | null = null;
  private cells: HTMLElement[] = [];
  private errors = 0;
  private active = false;

  constructor(private host: GameHost) {}

  newGame(difficultyId: string) {
    const n = Number(difficultyId) || 5;
    this.size = n;
    this.active = false;
    this.errors = 0;
    this.sel = null;
    this.host.setErrors(0);

    this.generate();
    this.render();
    this.host.setSubtitle(`${n}×${n} grid`);
    this.host.timer.start();
    this.active = true;
  }

  secondary() {
    this.board = this.initial.map((r) => [...r]);
    this.errors = 0;
    this.active = true;
    this.sel = null;
    this.host.setErrors(0);
    this.redraw();
    this.host.cue('toggle');
  }

  private generate() {
    const n = this.size;
    let solution: number[][] | null = null;
    for (let attempt = 0; attempt < 40 && !solution; attempt++) {
      const candidate = grid(n, n, () => 0);
      if (this.fillLatin(candidate, 0, 0)) solution = candidate;
    }
    if (!solution) {
      // Deterministic fallback: a cyclic Latin square is always valid.
      solution = grid(n, n, () => 0).map((row, r) => row.map((_, c) => ((r + c) % n) + 1));
    }
    this.ineqH = grid(n, n - 1, () => '');
    this.ineqV = grid(n - 1, n, () => '');

    const hPairs = range(n).flatMap((r) => range(n - 1).map((c) => ({ r, c })));
    for (const { r, c } of shuffle(hPairs).slice(0, Math.ceil(hPairs.length * 0.35))) {
      this.ineqH[r][c] = solution[r][c] < solution[r][c + 1] ? '<' : '>';
    }
    const vPairs = range(n - 1).flatMap((r) => range(n).map((c) => ({ r, c })));
    for (const { r, c } of shuffle(vPairs).slice(0, Math.ceil(vPairs.length * 0.25))) {
      this.ineqV[r][c] = solution[r][c] < solution[r + 1][c] ? '∧' : '∨';
    }

    this.board = grid(n, n, () => 0);
    this.given = grid(n, n, () => false);
    for (const i of shuffle(range(n * n)).slice(0, Math.ceil(n * n * 0.25))) {
      const r = Math.floor(i / n);
      const c = i % n;
      this.board[r][c] = solution[r][c];
      this.given[r][c] = true;
    }
    this.initial = this.board.map((r) => [...r]);
  }

  private fillLatin(b: number[][], r: number, c: number): boolean {
    const n = this.size;
    if (r === n) return true;
    const nr = c + 1 === n ? r + 1 : r;
    const nc = c + 1 === n ? 0 : c + 1;
    for (const v of shuffle(range(n).map((i) => i + 1))) {
      let ok = true;
      for (let i = 0; i < n && ok; i++) if (b[r][i] === v || b[i][c] === v) ok = false;
      if (!ok) continue;
      b[r][c] = v;
      if (this.fillLatin(b, nr, nc)) return true;
      b[r][c] = 0;
    }
    return false;
  }

  private render() {
    clear(this.host.board);
    clear(this.host.controls);
    this.cells = [];

    const n = this.size;
    // Cells alternate with narrow tracks that hold the inequality signs.
    const tracks = `repeat(${n - 1}, minmax(0, 1fr) 0.3fr) minmax(0, 1fr)`;
    const board = buildBoard({
      n: Math.round(n * 1.3),
      max: 420,
      cols: tracks,
      rows: tracks,
      gap: '2px',
      className: 'board-plain',
    });

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const cell = el('div', { class: 'futo-cell', 'data-r': r, 'data-c': c });
        if (!this.given[r][c]) cell.addEventListener('click', () => this.select(r, c));
        this.cells.push(cell);
        board.append(cell);
        if (c < n - 1) board.append(el('div', { class: 'futo-ineq' }, this.ineqH[r][c]));
      }
      if (r < n - 1) {
        for (let c = 0; c < n; c++) {
          board.append(el('div', { class: 'futo-ineq' }, this.ineqV[r][c]));
          if (c < n - 1) board.append(el('div', { class: 'futo-ineq' }));
        }
      }
    }

    this.host.board.append(boardWrap(board));
    this.host.controls.append(buildKeypad(n, (d) => this.input(d), () => this.erase()));
    this.redraw();
  }

  private at = (r: number, c: number) => this.cells[r * this.size + c];

  private redraw() {
    const n = this.size;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const cell = this.at(r, c);
        cell.textContent = this.board[r][c] ? String(this.board[r][c]) : '';
        cell.className = 'futo-cell';
        cell.classList.add(this.given[r][c] ? 'cell-given' : 'cell-editable');
        if (!this.given[r][c] && this.board[r][c] && !this.cellValid(r, c)) {
          cell.classList.add('cell-err');
        }
        if (this.sel && this.sel.r === r && this.sel.c === c) cell.classList.add('cell-sel');
      }
    }
  }

  /** True when this cell breaks no Latin-square rule and no adjacent inequality. */
  private cellValid(r: number, c: number): boolean {
    const n = this.size;
    const v = this.board[r][c];
    if (!v) return true;
    for (let i = 0; i < n; i++) {
      if (i !== c && this.board[r][i] === v) return false;
      if (i !== r && this.board[i][c] === v) return false;
    }
    const left = c > 0 ? this.ineqH[r][c - 1] : '';
    if (left && this.board[r][c - 1]) {
      if (left === '<' && !(this.board[r][c - 1] < v)) return false;
      if (left === '>' && !(this.board[r][c - 1] > v)) return false;
    }
    const right = c < n - 1 ? this.ineqH[r][c] : '';
    if (right && this.board[r][c + 1]) {
      if (right === '<' && !(v < this.board[r][c + 1])) return false;
      if (right === '>' && !(v > this.board[r][c + 1])) return false;
    }
    const up = r > 0 ? this.ineqV[r - 1][c] : '';
    if (up && this.board[r - 1][c]) {
      if (up === '∧' && !(this.board[r - 1][c] < v)) return false;
      if (up === '∨' && !(this.board[r - 1][c] > v)) return false;
    }
    const down = r < n - 1 ? this.ineqV[r][c] : '';
    if (down && this.board[r + 1][c]) {
      if (down === '∧' && !(v < this.board[r + 1][c])) return false;
      if (down === '∨' && !(v > this.board[r + 1][c])) return false;
    }
    return true;
  }

  private select(r: number, c: number) {
    this.sel = { r, c };
    this.redraw();
    this.host.cue('tap');
  }

  private input(n: number) {
    if (!this.active || !this.sel) return;
    const { r, c } = this.sel;
    if (this.given[r][c]) return;

    const isClear = this.board[r][c] === n;
    this.board[r][c] = isClear ? 0 : n;
    this.redraw();
    if (isClear) return;

    const valid = this.cellValid(r, c);
    this.host.move(valid);

    if (!valid) {
      this.errors++;
      this.host.setErrors(this.errors);
      this.host.cue('error');
      this.host.buzz('error');
      if (this.errors >= MAX_ERRORS) {
        this.active = false;
        this.host.lose();
      }
      return;
    }

    this.host.cue('place');
    this.host.buzz('light');
    if (this.isSolved()) {
      this.active = false;
      this.host.win();
    }
  }

  private erase() {
    if (!this.active || !this.sel) return;
    const { r, c } = this.sel;
    if (this.given[r][c]) return;
    this.board[r][c] = 0;
    this.redraw();
    this.host.cue('tap');
  }

  private isSolved(): boolean {
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        if (!this.board[r][c] || !this.cellValid(r, c)) return false;
      }
    }
    return true;
  }

  onKey(e: KeyboardEvent) {
    if (!this.sel) return;
    const { r, c } = this.sel;
    const n = this.size;
    if (e.key === 'Backspace' || e.key === 'Delete') return this.erase();
    if (e.key === 'ArrowUp' && r > 0) return this.select(r - 1, c);
    if (e.key === 'ArrowDown' && r < n - 1) return this.select(r + 1, c);
    if (e.key === 'ArrowLeft' && c > 0) return this.select(r, c - 1);
    if (e.key === 'ArrowRight' && c < n - 1) return this.select(r, c + 1);
    const d = Number(e.key);
    if (d >= 1 && d <= n) this.input(d);
  }
}
