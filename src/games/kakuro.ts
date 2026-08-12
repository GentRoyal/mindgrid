import { boardWrap, buildBoard, buildKeypad } from './board';
import type { GameController, GameDef, GameHost } from './types';
import { clear, el, grid, nextFrame, range, shuffle } from '../core/utils';

const MAX_ERRORS = 3;

export const kakuro: GameDef = {
  key: 'kakuro',
  name: 'Kakuro',
  icon: '➕',
  tagline: 'Mental arithmetic',
  blurb: 'A crossword built from sums — fill each run so it hits its total.',
  rules:
    'Fill white cells with 1–9. Each horizontal or vertical run must add up to the clue at its head, and no digit repeats inside a run. Three mistakes ends the run.',
  maxErrors: MAX_ERRORS,
  secondaryLabel: 'Reset',
  difficulties: [
    { id: 'small', label: 'Small', tier: 'easy', base: 500, par: 180 },
    { id: 'medium', label: 'Medium', tier: 'medium', base: 900, par: 420 },
    { id: 'large', label: 'Large', tier: 'hard', base: 1400, par: 720 },
  ],
  create: (host) => new KakuroGame(host),
};

// 0 = block, 1 = white. Hand-authored so every run is a sane length.
const LAYOUTS: Record<string, { layout: number[][] }> = {
  small: {
    layout: [
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 1, 1, 0, 1, 1],
      [0, 1, 1, 1, 0, 1, 1],
      [0, 1, 1, 0, 1, 1, 1],
      [0, 0, 1, 1, 0, 1, 1],
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
    ],
  },
  medium: {
    layout: [
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 1, 1, 0, 1, 1, 1, 0],
      [0, 1, 1, 1, 1, 1, 1, 1, 0],
      [0, 1, 1, 1, 0, 1, 1, 1, 0],
      [0, 0, 1, 1, 0, 1, 1, 0, 0],
      [0, 1, 1, 1, 1, 1, 1, 0, 0],
      [0, 1, 1, 1, 0, 1, 1, 1, 0],
      [0, 0, 1, 1, 0, 0, 1, 1, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0],
    ],
  },
  large: {
    layout: [
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0],
      [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0],
      [0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0],
      [0, 0, 1, 1, 1, 1, 1, 0, 1, 1, 0],
      [0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0],
      [0, 1, 1, 1, 1, 1, 0, 1, 1, 1, 0],
      [0, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0],
      [0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0],
      [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    ],
  },
};

interface Run {
  dir: 'across' | 'down';
  cells: { r: number; c: number }[];
}
interface Clue {
  r: number; c: number;
  dir: 'across' | 'down';
  sum: number;
}

function runsOf(layout: number[][], rows: number, cols: number): Run[] {
  const runs: Run[] = [];
  for (let r = 0; r < rows; r++) {
    let c = 0;
    while (c < cols) {
      if (layout[r][c] !== 1) { c++; continue; }
      const start = c;
      while (c < cols && layout[r][c] === 1) c++;
      runs.push({ dir: 'across', cells: range(c - start).map((i) => ({ r, c: start + i })) });
    }
  }
  for (let c = 0; c < cols; c++) {
    let r = 0;
    while (r < rows) {
      if (layout[r][c] !== 1) { r++; continue; }
      const start = r;
      while (r < rows && layout[r][c] === 1) r++;
      runs.push({ dir: 'down', cells: range(r - start).map((i) => ({ r: start + i, c })) });
    }
  }
  return runs;
}

/**
 * Trims the all-block padding the layouts carry, keeping exactly one block row
 * above and one block column left of the first white cell — those hold the
 * clues. Without this the small board renders two empty rows of dead space.
 */
function crop(layout: number[][]): number[][] {
  let minR = Infinity, maxR = -1, minC = Infinity, maxC = -1;
  layout.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v !== 1) return;
      minR = Math.min(minR, r); maxR = Math.max(maxR, r);
      minC = Math.min(minC, c); maxC = Math.max(maxC, c);
    })
  );
  if (maxR < 0) return layout;
  const r0 = Math.max(0, minR - 1);
  const c0 = Math.max(0, minC - 1);
  return layout.slice(r0, maxR + 1).map((row) => row.slice(c0, maxC + 1));
}

class KakuroGame implements GameController {
  private rows = 7;
  private cols = 7;
  private layout: number[][] = [];
  private solution: number[][] = [];
  private board: number[][] = [];
  private clues: Clue[] = [];
  private sel: { r: number; c: number } | null = null;
  private cellMap = new Map<string, HTMLElement>();
  private errors = 0;
  private active = false;

  constructor(private host: GameHost) {}

  async newGame(difficultyId: string) {
    this.active = false;
    this.errors = 0;
    this.sel = null;
    this.host.setErrors(0);
    this.host.setSubtitle('Generating…');

    clear(this.host.board);
    clear(this.host.controls);
    this.host.board.append(
      el('div', { class: 'board-wrap' }, el('div', { class: 'skeleton skeleton-board' }))
    );
    await nextFrame();

    const spec = LAYOUTS[difficultyId] ?? LAYOUTS.small;
    this.layout = crop(spec.layout);
    this.rows = this.layout.length;
    this.cols = this.layout[0].length;

    if (!this.solve()) {
      // Layouts are fixed and always solvable, so this is belt-and-braces.
      this.host.setHint('Could not build a puzzle — try again.');
      return;
    }

    this.board = grid(this.rows, this.cols, () => 0);
    this.render();
    this.host.setSubtitle(`Number crossword · ${difficultyId}`);
    this.host.timer.start();
    this.active = true;
  }

  secondary() {
    this.board = grid(this.rows, this.cols, () => 0);
    this.errors = 0;
    this.sel = null;
    this.active = true;
    this.host.setErrors(0);
    this.redraw();
    this.host.cue('toggle');
  }

  /** Fill every white cell so no run repeats a digit, then read sums back off it. */
  private solve(): boolean {
    const { rows, cols } = this;
    const runs = runsOf(this.layout, rows, cols);
    const sol = grid(rows, cols, () => 0);

    const runsAt = grid(rows, cols, () => [] as Run[]);
    for (const run of runs) for (const cell of run.cells) runsAt[cell.r][cell.c].push(run);

    const whites: { r: number; c: number }[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) if (this.layout[r][c] === 1) whites.push({ r, c });
    }

    const place = (i: number): boolean => {
      if (i === whites.length) return true;
      const { r, c } = whites[i];
      for (const v of shuffle(range(9).map((n) => n + 1))) {
        let ok = true;
        for (const run of runsAt[r][c]) {
          for (const cell of run.cells) {
            if ((cell.r !== r || cell.c !== c) && sol[cell.r][cell.c] === v) { ok = false; break; }
          }
          if (!ok) break;
        }
        if (!ok) continue;
        sol[r][c] = v;
        if (place(i + 1)) return true;
        sol[r][c] = 0;
      }
      return false;
    };

    if (!place(0)) return false;
    this.solution = sol;

    this.clues = runs.map((run) => {
      const sum = run.cells.reduce((acc, cell) => acc + sol[cell.r][cell.c], 0);
      const head = run.cells[0];
      return run.dir === 'across'
        ? { r: head.r, c: head.c - 1, dir: 'across' as const, sum }
        : { r: head.r - 1, c: head.c, dir: 'down' as const, sum };
    });
    return true;
  }

  private render() {
    clear(this.host.board);
    clear(this.host.controls);
    this.cellMap.clear();

    const { rows, cols } = this;
    const board = buildBoard({
      n: cols,
      max: 460,
      aspect: `${cols} / ${rows}`,
      rows: `repeat(${rows}, minmax(0, 1fr))`,
    });

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (this.layout[r][c] === 0) {
          const block = el('div', { class: 'kak-black' });
          const across = this.clues.find((cl) => cl.dir === 'across' && cl.r === r && cl.c === c);
          const down = this.clues.find((cl) => cl.dir === 'down' && cl.r === r && cl.c === c);
          if (across || down) {
            block.append(el('div', { class: 'slash' }));
            if (down) block.append(el('div', { class: 'sum-d' }, String(down.sum)));
            if (across) block.append(el('div', { class: 'sum-a' }, String(across.sum)));
          }
          board.append(block);
          continue;
        }
        const cell = el('div', { class: 'kak-cell cell-editable' });
        cell.addEventListener('click', () => this.select(r, c));
        this.cellMap.set(`${r},${c}`, cell);
        board.append(cell);
      }
    }

    this.host.board.append(boardWrap(board));
    this.host.controls.append(buildKeypad(9, (d) => this.input(d), () => this.erase()));
    this.redraw();
  }

  private redraw() {
    for (const [key, cell] of this.cellMap) {
      const [r, c] = key.split(',').map(Number);
      const v = this.board[r][c];
      cell.textContent = v ? String(v) : '';
      cell.classList.toggle('cell-err', !!v && v !== this.solution[r][c]);
      cell.classList.toggle('cell-sel', !!this.sel && this.sel.r === r && this.sel.c === c);
    }
  }

  private select(r: number, c: number) {
    this.sel = { r, c };
    this.redraw();
    this.host.cue('tap');
  }

  private input(n: number) {
    if (!this.active || !this.sel) return;
    const { r, c } = this.sel;
    const isClear = this.board[r][c] === n;
    this.board[r][c] = isClear ? 0 : n;
    this.redraw();
    if (isClear) return;

    const correct = this.board[r][c] === this.solution[r][c];
    this.host.move(correct);

    if (!correct) {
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
    this.board[r][c] = 0;
    this.redraw();
    this.host.cue('tap');
  }

  private isSolved(): boolean {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.layout[r][c] === 1 && this.board[r][c] !== this.solution[r][c]) return false;
      }
    }
    return true;
  }

  onKey(e: KeyboardEvent) {
    if (!this.sel) return;
    if (e.key === 'Backspace' || e.key === 'Delete') return this.erase();
    const d = Number(e.key);
    if (d >= 1 && d <= 9) this.input(d);
  }
}
