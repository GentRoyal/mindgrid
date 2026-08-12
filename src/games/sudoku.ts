import { buildBoard, buildKeypad, boardWrap, ICONS, toolButton } from './board';
import { carvePuzzle, generateSolution, type Board } from './sudokuCore';
import { difficultyOf, type GameController, type GameDef, type GameHost } from './types';
import { clear, el, grid, nextFrame } from '../core/utils';

const MAX_ERRORS = 3;
const MAX_HINTS = 3;

export const sudoku: GameDef = {
  key: 'sudoku',
  name: 'Classic Sudoku',
  icon: '🔢',
  tagline: 'Logic & working memory',
  blurb: 'Fill the 9×9 grid so every row, column and 3×3 box holds 1–9 exactly once.',
  rules:
    'Every row, column and 3×3 box must contain 1–9 exactly once. Tap <b>Notes</b> to pencil in candidates. Three mistakes ends the run.',
  maxErrors: MAX_ERRORS,
  secondaryLabel: 'Reset',
  difficulties: [
    { id: 'medium', label: 'Medium', tier: 'medium', base: 700, par: 420 },
    { id: 'hard', label: 'Hard', tier: 'hard', base: 1000, par: 600 },
    { id: 'expert', label: 'Expert', tier: 'hard', base: 1400, par: 900 },
  ],
  create: (host) => new SudokuGame(host),
};

const REMOVED: Record<string, number> = { medium: 40, hard: 46, expert: 54 };

class SudokuGame implements GameController {
  private solution: Board = [];
  private board: Board = [];
  private initial: Board = [];
  private given: boolean[][] = [];
  private notes: Set<number>[][] = [];
  private sel: { r: number; c: number } | null = null;
  private cells: HTMLElement[] = [];
  private errors = 0;
  private hints = MAX_HINTS;
  private active = false;
  private noteMode = false;

  private noteBtn!: HTMLButtonElement;
  private hintBtn!: HTMLButtonElement;
  private keypad!: HTMLElement;

  constructor(private host: GameHost) {}

  async newGame(difficultyId: string) {
    this.active = false;
    this.errors = 0;
    this.hints = MAX_HINTS;
    this.noteMode = false;
    this.sel = null;
    this.host.setErrors(0);
    this.host.setSubtitle('Generating…');
    this.renderSkeleton();

    // Let the skeleton paint before the (blocking) generator runs.
    await nextFrame();

    this.solution = generateSolution();
    const puzzle = carvePuzzle(this.solution, REMOVED[difficultyId] ?? 46);
    this.board = puzzle.map((r) => [...r]);
    this.initial = puzzle.map((r) => [...r]);
    this.given = puzzle.map((r) => r.map((v) => v !== 0));
    this.notes = grid(9, 9, () => new Set<number>());

    this.render();
    this.host.setSubtitle(`${difficultyOf(sudoku, difficultyId).label} · 9×9`);
    this.host.timer.start();
    this.active = true;
  }

  secondary() {
    if (!this.solution.length) return;
    this.board = this.initial.map((r) => [...r]);
    this.notes = grid(9, 9, () => new Set<number>());
    this.errors = 0;
    this.active = true;
    this.host.setErrors(0);
    this.redrawAll();
    this.host.cue('toggle');
  }

  private renderSkeleton() {
    clear(this.host.board);
    clear(this.host.controls);
    this.host.board.append(
      el('div', { class: 'board-wrap' }, el('div', { class: 'skeleton skeleton-board' }))
    );
  }

  private render() {
    clear(this.host.board);
    clear(this.host.controls);
    this.cells = [];

    const board = buildBoard({ n: 9, max: 460 });
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const cell = el('div', {
          class: 'cell',
          role: 'button',
          tabindex: '-1',
          'data-r': r,
          'data-c': c,
        });
        // 3x3 box separators, drawn as inset shadows so they cost no layout.
        const rEdge = (c + 1) % 3 === 0 && c < 8;
        const bEdge = (r + 1) % 3 === 0 && r < 8;
        const edge = rEdge && bEdge ? 'bx-rb' : rEdge ? 'bx-r' : bEdge ? 'bx-b' : '';
        if (edge) cell.dataset.edge = edge;

        cell.addEventListener('click', () => this.select(r, c));
        this.cells.push(cell);
        board.append(cell);
      }
    }
    this.host.board.append(boardWrap(board));

    this.keypad = buildKeypad(9, (d) => this.input(d), () => this.erase());
    this.noteBtn = toolButton('Notes', ICONS.pencil, () => this.toggleNotes());
    this.noteBtn.setAttribute('aria-pressed', 'false');
    this.hintBtn = toolButton(`Hint (${this.hints})`, ICONS.bulb, () => this.hint());

    this.host.controls.append(
      this.keypad,
      el('div', { class: 'tools' }, this.noteBtn, this.hintBtn)
    );

    this.redrawAll();
  }

  private at = (r: number, c: number) => this.cells[r * 9 + c];

  private drawCell(r: number, c: number) {
    const cell = this.at(r, c);
    if (!cell) return;
    const value = this.board[r][c];
    const notes = this.notes[r][c];

    cell.className = `cell ${cell.dataset.edge ?? ''}`.trim();
    cell.classList.add(this.given[r][c] ? 'cell-given' : 'cell-editable');
    clear(cell);

    if (!value && notes.size) {
      const box = el('div', { class: 'notes' });
      for (let n = 1; n <= 9; n++) box.append(el('span', {}, notes.has(n) ? String(n) : ''));
      cell.append(box);
    } else if (value) {
      cell.textContent = String(value);
      if (!this.given[r][c] && value !== this.solution[r][c]) cell.classList.add('cell-err');
    }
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
        cell.classList.remove('cell-sel', 'cell-peer', 'cell-same');
        if (!sel) continue;
        const sameUnit =
          r === sel.r ||
          c === sel.c ||
          (Math.floor(r / 3) === Math.floor(sel.r / 3) &&
            Math.floor(c / 3) === Math.floor(sel.c / 3));
        if (sameUnit) cell.classList.add('cell-peer');
        const selValue = this.board[sel.r][sel.c];
        if (selValue && this.board[r][c] === selValue) cell.classList.add('cell-same');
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
      const d = Number(btn.dataset.key);
      btn.classList.toggle('done', counts[d] >= 9);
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

    if (this.noteMode) {
      if (this.board[r][c]) return;
      const notes = this.notes[r][c];
      notes.has(n) ? notes.delete(n) : notes.add(n);
      this.drawCell(r, c);
      this.host.cue('tap');
      return;
    }

    const isClear = this.board[r][c] === n;
    this.notes[r][c].clear();
    this.board[r][c] = isClear ? 0 : n;
    this.drawCell(r, c);
    this.highlight();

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
    this.clearPeerNotes(r, c, n);
    this.updateKeypad();
    if (this.isSolved()) {
      this.active = false;
      this.host.win();
    }
  }

  private clearPeerNotes(r: number, c: number, n: number) {
    for (let i = 0; i < 9; i++) {
      if (this.notes[r][i].delete(n)) this.drawCell(r, i);
      if (this.notes[i][c].delete(n)) this.drawCell(i, c);
    }
    const br = Math.floor(r / 3) * 3;
    const bc = Math.floor(c / 3) * 3;
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        if (this.notes[br + dr][bc + dc].delete(n)) this.drawCell(br + dr, bc + dc);
      }
    }
  }

  private erase() {
    if (!this.active || !this.sel) return;
    const { r, c } = this.sel;
    if (this.given[r][c]) return;
    this.board[r][c] = 0;
    this.notes[r][c].clear();
    this.drawCell(r, c);
    this.highlight();
    this.updateKeypad();
    this.host.cue('tap');
  }

  private toggleNotes() {
    this.noteMode = !this.noteMode;
    this.noteBtn.setAttribute('aria-pressed', String(this.noteMode));
    this.host.cue('toggle');
  }

  private hint() {
    if (!this.active || !this.sel || this.hints <= 0) return;
    const { r, c } = this.sel;
    if (this.given[r][c] || this.board[r][c] === this.solution[r][c]) return;

    this.hints--;
    this.hintBtn.querySelector('span')!.textContent = `Hint (${this.hints})`;
    this.board[r][c] = this.solution[r][c];
    this.given[r][c] = true;
    this.notes[r][c].clear();
    this.drawCell(r, c);
    this.clearPeerNotes(r, c, this.solution[r][c]);
    this.highlight();
    this.updateKeypad();
    this.host.cue('place');

    if (this.isSolved()) {
      this.active = false;
      this.host.win();
    }
  }

  private isSolved(): boolean {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (this.board[r][c] !== this.solution[r][c]) return false;
      }
    }
    return true;
  }

  onKey(e: KeyboardEvent) {
    if (!this.sel) return;
    const { r, c } = this.sel;
    if (e.key === 'Backspace' || e.key === 'Delete') return this.erase();
    if (e.key.toLowerCase() === 'n') return this.toggleNotes();
    if (e.key === 'ArrowUp' && r > 0) return this.select(r - 1, c);
    if (e.key === 'ArrowDown' && r < 8) return this.select(r + 1, c);
    if (e.key === 'ArrowLeft' && c > 0) return this.select(r, c - 1);
    if (e.key === 'ArrowRight' && c < 8) return this.select(r, c + 1);
    const n = Number(e.key);
    if (n >= 1 && n <= 9) this.input(n);
  }
}
