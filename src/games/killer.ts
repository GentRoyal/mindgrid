import { boardWrap, buildBoard, buildKeypad, ICONS, toolButton } from './board';
import { generateSolution, type Board } from './sudokuCore';
import { difficultyOf, type GameController, type GameDef, type GameHost } from './types';
import { clear, el, grid, nextFrame, range, shuffle } from '../core/utils';

const MAX_ERRORS = 3;
const MAX_HINTS = 3;

export const killer: GameDef = {
  key: 'killer',
  name: 'Killer Sudoku',
  icon: '🗡️',
  tagline: 'Arithmetic under constraint',
  blurb: 'Sudoku with dashed cages — each cage must add up to its printed total.',
  rules:
    'Standard Sudoku rules apply. Dashed outlines are <b>cages</b>: the small number is the cage total, and no digit repeats inside a cage. Three mistakes ends the run.',
  maxErrors: MAX_ERRORS,
  secondaryLabel: 'Reset',
  difficulties: [
    { id: 'easy', label: 'Easy', tier: 'easy', base: 800, par: 480 },
    { id: 'hard', label: 'Hard', tier: 'hard', base: 1200, par: 720 },
    { id: 'expert', label: 'Expert', tier: 'hard', base: 1600, par: 960 },
  ],
  create: (host) => new KillerGame(host),
};

interface Cage {
  cells: { r: number; c: number }[];
  sum: number;
}

/** Givens per difficulty — the original shipped none, making it unplayable. */
const GIVENS: Record<string, number> = { easy: 26, hard: 16, expert: 8 };
const MAX_CAGE: Record<string, number> = { easy: 4, hard: 5, expert: 6 };

class KillerGame implements GameController {
  private solution: Board = [];
  private board: Board = [];
  private given: boolean[][] = [];
  private cages: Cage[] = [];
  private cageOf: number[][] = [];
  private sel: { r: number; c: number } | null = null;
  private cells: HTMLElement[] = [];
  private errors = 0;
  private hints = MAX_HINTS;
  private active = false;
  private difficulty = 'hard';

  private hintBtn!: HTMLButtonElement;
  private keypad!: HTMLElement;

  constructor(private host: GameHost) {}

  async newGame(difficultyId: string) {
    this.difficulty = difficultyId;
    this.active = false;
    this.errors = 0;
    this.hints = MAX_HINTS;
    this.sel = null;
    this.host.setErrors(0);
    this.host.setSubtitle('Generating…');

    clear(this.host.board);
    clear(this.host.controls);
    this.host.board.append(
      el('div', { class: 'board-wrap' }, el('div', { class: 'skeleton skeleton-board' }))
    );
    await nextFrame();

    this.solution = generateSolution();
    this.buildCages();

    this.board = grid(9, 9, () => 0);
    this.given = grid(9, 9, () => false);
    for (const i of shuffle(range(81)).slice(0, GIVENS[difficultyId] ?? 16)) {
      const r = Math.floor(i / 9);
      const c = i % 9;
      this.board[r][c] = this.solution[r][c];
      this.given[r][c] = true;
    }

    this.render();
    this.host.setSubtitle(`${difficultyOf(killer, difficultyId).label} · Cages`);
    this.host.timer.start();
    this.active = true;
  }

  secondary() {
    if (!this.solution.length) return;
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) if (!this.given[r][c]) this.board[r][c] = 0;
    }
    this.errors = 0;
    this.active = true;
    this.host.setErrors(0);
    this.redrawAll();
    this.host.cue('toggle');
  }

  /** Flood-fills the grid into contiguous cages of 1..maxSize cells. */
  private buildCages() {
    const maxSize = MAX_CAGE[this.difficulty] ?? 5;
    this.cages = [];
    this.cageOf = grid(9, 9, () => -1);

    for (const idx of shuffle(range(81))) {
      const sr = Math.floor(idx / 9);
      const sc = idx % 9;
      if (this.cageOf[sr][sc] !== -1) continue;

      // The original computed this as `2+0|rand`, which parses as `2|rand`.
      const target = 2 + Math.floor(Math.random() * (maxSize - 1));
      const cage: Cage = { cells: [], sum: 0 };
      const id = this.cages.length;
      const queue = [{ r: sr, c: sc }];
      this.cageOf[sr][sc] = id;

      while (queue.length && cage.cells.length < target) {
        const { r, c } = queue.shift()!;
        cage.cells.push({ r, c });
        cage.sum += this.solution[r][c];
        for (const [dr, dc] of shuffle([[0, 1], [1, 0], [0, -1], [-1, 0]])) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr > 8 || nc < 0 || nc > 8) continue;
          if (this.cageOf[nr][nc] !== -1) continue;
          // A cage may not repeat a digit, so skip cells that would collide.
          if (cage.cells.some((cell) => this.solution[cell.r][cell.c] === this.solution[nr][nc])) {
            continue;
          }
          this.cageOf[nr][nc] = id;
          queue.push({ r: nr, c: nc });
          if (cage.cells.length + queue.length >= target) break;
        }
      }
      // Anything queued but never consumed goes back to the pool.
      for (const { r, c } of queue) this.cageOf[r][c] = -1;
      this.cages.push(cage);
    }

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (this.cageOf[r][c] !== -1) continue;
        this.cages.push({ cells: [{ r, c }], sum: this.solution[r][c] });
        this.cageOf[r][c] = this.cages.length - 1;
      }
    }
  }

  private render() {
    clear(this.host.board);
    clear(this.host.controls);
    this.cells = [];

    const board = buildBoard({ n: 9, max: 460 });
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const cell = el('div', { class: 'cell', 'data-r': r, 'data-c': c });

        const rEdge = (c + 1) % 3 === 0 && c < 8;
        const bEdge = (r + 1) % 3 === 0 && r < 8;
        const edge = rEdge && bEdge ? 'bx-rb' : rEdge ? 'bx-r' : bEdge ? 'bx-b' : '';
        if (edge) cell.dataset.edge = edge;

        // Dashed cage outline drawn only on borders between different cages.
        const id = this.cageOf[r][c];
        const dash = '1.5px dashed var(--accent)';
        if (r === 0 || this.cageOf[r - 1][c] !== id) cell.style.borderTop = dash;
        if (c === 8 || this.cageOf[r][c + 1] !== id) cell.style.borderRight = dash;
        if (r === 8 || this.cageOf[r + 1][c] !== id) cell.style.borderBottom = dash;
        if (c === 0 || this.cageOf[r][c - 1] !== id) cell.style.borderLeft = dash;

        const cage = this.cages[id];
        if (cage.cells[0].r === r && cage.cells[0].c === c) {
          cell.append(
            el(
              'div',
              {
                class: 'cage-sum',
                style:
                  'position:absolute;top:2px;left:3px;font-size:calc(var(--fs)*.42);' +
                  'font-weight:800;color:var(--accent);line-height:1;pointer-events:none',
              },
              String(cage.sum)
            )
          );
        }

        cell.append(el('span', { class: 'val' }));
        cell.addEventListener('click', () => this.select(r, c));
        this.cells.push(cell);
        board.append(cell);
      }
    }
    this.host.board.append(boardWrap(board));

    this.keypad = buildKeypad(9, (d) => this.input(d), () => this.erase());
    this.hintBtn = toolButton(`Hint (${this.hints})`, ICONS.bulb, () => this.hint());
    this.host.controls.append(this.keypad, el('div', { class: 'tools' }, this.hintBtn));

    this.redrawAll();
  }

  private at = (r: number, c: number) => this.cells[r * 9 + c];

  private drawCell(r: number, c: number) {
    const cell = this.at(r, c);
    if (!cell) return;
    const value = this.board[r][c];
    cell.querySelector('.val')!.textContent = value ? String(value) : '';
    cell.classList.toggle('cell-given', this.given[r][c]);
    cell.classList.toggle('cell-editable', !this.given[r][c]);
    cell.classList.toggle('cell-err', !!value && value !== this.solution[r][c]);
  }

  private redrawAll() {
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) this.drawCell(r, c);
    this.highlight();
    this.updateKeypad();
  }

  private highlight() {
    const sel = this.sel;
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const cell = this.at(r, c);
        cell.classList.remove('cell-sel', 'cell-peer');
        if (!sel) continue;
        if (
          r === sel.r ||
          c === sel.c ||
          (Math.floor(r / 3) === Math.floor(sel.r / 3) &&
            Math.floor(c / 3) === Math.floor(sel.c / 3))
        ) {
          cell.classList.add('cell-peer');
        }
      }
    }
    if (sel) this.at(sel.r, sel.c).classList.add('cell-sel');
  }

  private updateKeypad() {
    const counts = new Array(10).fill(0);
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (this.board[r][c] === this.solution[r][c]) counts[this.board[r][c]]++;
      }
    }
    this.keypad.querySelectorAll<HTMLElement>('[data-key]').forEach((btn) => {
      btn.classList.toggle('done', counts[Number(btn.dataset.key)] >= 9);
    });
  }

  private select(r: number, c: number) {
    this.sel = { r, c };
    this.highlight();
    this.host.cue('tap');
  }

  private input(n: number) {
    if (!this.active || !this.sel) return;
    const { r, c } = this.sel;
    if (this.given[r][c]) return;

    const isClear = this.board[r][c] === n;
    this.board[r][c] = isClear ? 0 : n;
    this.drawCell(r, c);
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
    this.updateKeypad();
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
    this.drawCell(r, c);
    this.updateKeypad();
    this.host.cue('tap');
  }

  private hint() {
    if (!this.active || !this.sel || this.hints <= 0) return;
    const { r, c } = this.sel;
    if (this.board[r][c] === this.solution[r][c]) return;

    this.hints--;
    this.hintBtn.querySelector('span')!.textContent = `Hint (${this.hints})`;
    this.board[r][c] = this.solution[r][c];
    this.given[r][c] = true;
    this.drawCell(r, c);
    this.updateKeypad();
    this.host.cue('place');
    if (this.isSolved()) {
      this.active = false;
      this.host.win();
    }
  }

  private isSolved(): boolean {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) if (this.board[r][c] !== this.solution[r][c]) return false;
    }
    return true;
  }

  onKey(e: KeyboardEvent) {
    if (!this.sel) return;
    const { r, c } = this.sel;
    if (e.key === 'Backspace' || e.key === 'Delete') return this.erase();
    if (e.key === 'ArrowUp' && r > 0) return this.select(r - 1, c);
    if (e.key === 'ArrowDown' && r < 8) return this.select(r + 1, c);
    if (e.key === 'ArrowLeft' && c > 0) return this.select(r, c - 1);
    if (e.key === 'ArrowRight' && c < 8) return this.select(r, c + 1);
    const n = Number(e.key);
    if (n >= 1 && n <= 9) this.input(n);
  }
}
