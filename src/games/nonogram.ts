import { boardWrap, buildBoard } from './board';
import type { GameController, GameDef, GameHost } from './types';
import { clear, el, grid, range } from '../core/utils';

export const nonogram: GameDef = {
  key: 'nonogram',
  name: 'Nonogram',
  icon: '🖼️',
  tagline: 'Deductive visual logic',
  blurb: 'Read the run-length clues and uncover the hidden picture.',
  rules:
    'Numbers list the lengths of consecutive filled runs in that row or column, in order. Tap to fill, long-press (or right-click) to mark ×. The puzzle completes the moment every clue is satisfied.',
  secondaryLabel: 'Check',
  difficulties: [
    { id: '5', label: '5×5', tier: 'easy', base: 350, par: 90 },
    { id: '8', label: '8×8', tier: 'medium', base: 700, par: 240 },
    { id: '10', label: '10×10', tier: 'hard', base: 1100, par: 420 },
  ],
  create: (host) => new NonogramGame(host),
};

/* ── clue maths ──────────────────────────────────────────────── */

export function runsOf(line: number[]): number[] {
  const runs: number[] = [];
  let cur = 0;
  for (const v of line) {
    if (v === 1) cur++;
    else if (cur) { runs.push(cur); cur = 0; }
  }
  if (cur) runs.push(cur);
  return runs.length ? runs : [0];
}

const sameRuns = (a: number[], b: number[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

/** Every arrangement of `clue` within `n` cells. */
function lineCandidates(clue: number[], n: number): number[][] {
  const blocks = clue.filter((c) => c > 0);
  const out: number[][] = [];
  const line = new Array(n).fill(0);

  const place = (bi: number, start: number) => {
    if (bi === blocks.length) {
      out.push([...line]);
      return;
    }
    const remaining = blocks.slice(bi + 1).reduce((a, b) => a + b + 1, 0);
    const last = n - remaining - blocks[bi];
    for (let s = start; s <= last; s++) {
      for (let i = 0; i < blocks[bi]; i++) line[s + i] = 1;
      place(bi + 1, s + blocks[bi] + 1);
      for (let i = 0; i < blocks[bi]; i++) line[s + i] = 0;
    }
  };
  place(0, 0);
  return out;
}

/** Can this partial column still be completed into `clue`? */
function columnPrefixOk(vals: number[], clue: number[], total: number): boolean {
  const blocks = clue.filter((c) => c > 0);
  const runs: number[] = [];
  let open = 0;
  for (const v of vals) {
    if (v === 1) open++;
    else if (open) { runs.push(open); open = 0; }
  }

  const done = runs.length;
  for (let i = 0; i < done; i++) if (blocks[i] !== runs[i]) return false;
  if (open) {
    if (done >= blocks.length || open > blocks[done]) return false;
  }

  let needed = 0;
  if (open) {
    needed += blocks[done] - open;
    for (const b of blocks.slice(done + 1)) needed += b + 1;
  } else {
    blocks.slice(done).forEach((b, i) => { needed += b + (i > 0 ? 1 : 0); });
  }
  return needed <= total - vals.length;
}

/** Solution count, capped at `limit` — used to keep generated puzzles unique. */
function countSolutions(rowClues: number[][], colClues: number[][], n: number, limit = 2): number {
  const candidates = rowClues.map((clue) => lineCandidates(clue, n));
  const board: number[][] = [];
  let found = 0;

  const walk = (r: number): void => {
    if (found >= limit) return;
    if (r === n) { found++; return; }
    for (const cand of candidates[r]) {
      board[r] = cand;
      let ok = true;
      for (let c = 0; c < n && ok; c++) {
        const colVals = range(r + 1).map((i) => board[i][c]);
        ok = columnPrefixOk(colVals, colClues[c], n);
      }
      if (ok) walk(r + 1);
      if (found >= limit) return;
    }
  };

  walk(0);
  return found;
}

/* ── game ────────────────────────────────────────────────────── */

class NonogramGame implements GameController {
  private size = 5;
  private rowClues: number[][] = [];
  private colClues: number[][] = [];
  private board: number[][] = [];
  private cells: HTMLElement[] = [];
  private rowLabels: HTMLElement[] = [];
  private colLabels: HTMLElement[] = [];
  private active = false;
  private longPressTimer: number | null = null;

  constructor(private host: GameHost) {}

  newGame(difficultyId: string) {
    const n = Number(difficultyId) || 5;
    this.size = n;
    this.active = false;
    this.generate();
    this.board = grid(n, n, () => 0);
    this.render();
    this.host.setSubtitle(`${n}×${n} · Picross`);
    this.host.setHint('');
    this.host.timer.start();
    this.active = true;
  }

  secondary() {
    this.check(true);
  }

  private generate() {
    const n = this.size;
    // Prefer a puzzle with a unique solution; a few tries is plenty at these sizes.
    for (let attempt = 0; attempt < 12; attempt++) {
      const sol = grid(n, n, () => (Math.random() < 0.55 ? 1 : 0));
      for (let r = 0; r < n; r++) {
        if (!sol[r].some((v) => v === 1)) sol[r][Math.floor(Math.random() * n)] = 1;
      }
      for (let c = 0; c < n; c++) {
        if (!sol.some((row) => row[c] === 1)) sol[Math.floor(Math.random() * n)][c] = 1;
      }
      const rowClues = sol.map(runsOf);
      const colClues = range(n).map((c) => runsOf(sol.map((row) => row[c])));

      if (countSolutions(rowClues, colClues, n) === 1) {
        this.rowClues = rowClues;
        this.colClues = colClues;
        return;
      }
      this.rowClues = rowClues;
      this.colClues = colClues;
    }
    // Fell through: clues still fully define a fair puzzle, just not a unique one.
  }

  private render() {
    clear(this.host.board);
    clear(this.host.controls);
    this.cells = [];
    this.rowLabels = [];
    this.colLabels = [];

    const n = this.size;
    const board = buildBoard({
      n: n + 2,
      max: 460,
      cols: `1.7fr repeat(${n}, minmax(0, 1fr))`,
      rows: `1.7fr repeat(${n}, minmax(0, 1fr))`,
    });

    board.append(el('div', { class: 'nono-clue corner' }));
    for (let c = 0; c < n; c++) {
      const label = el('div', { class: 'nono-clue col' });
      for (const v of this.colClues[c]) label.append(el('span', {}, String(v)));
      this.colLabels.push(label);
      board.append(label);
    }

    for (let r = 0; r < n; r++) {
      const label = el('div', { class: 'nono-clue row' });
      label.textContent = this.rowClues[r].join(' ');
      this.rowLabels.push(label);
      board.append(label);

      for (let c = 0; c < n; c++) {
        const cell = el('div', { class: 'nono-cell' });
        cell.addEventListener('click', () => this.toggle(r, c, 1));
        cell.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          this.toggle(r, c, 2);
        });
        // Long-press is the touch equivalent of right-click.
        cell.addEventListener('touchstart', () => {
          this.longPressTimer = window.setTimeout(() => {
            this.longPressTimer = null;
            this.toggle(r, c, 2);
          }, 380);
        }, { passive: true });
        const cancel = () => {
          if (this.longPressTimer != null) {
            clearTimeout(this.longPressTimer);
            this.longPressTimer = null;
          }
        };
        cell.addEventListener('touchend', cancel);
        cell.addEventListener('touchmove', cancel, { passive: true });

        this.cells.push(cell);
        board.append(cell);
      }
    }

    this.host.board.append(boardWrap(board));
    this.redraw();
  }

  private redraw() {
    const n = this.size;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const cell = this.cells[r * n + c];
        cell.classList.toggle('filled', this.board[r][c] === 1);
        cell.classList.toggle('crossed', this.board[r][c] === 2);
      }
    }
    this.markSatisfied();
  }

  /** Dim a clue once its line already matches — standard nonogram affordance. */
  private markSatisfied() {
    const n = this.size;
    for (let r = 0; r < n; r++) {
      const ok = sameRuns(runsOf(this.board[r].map((v) => (v === 1 ? 1 : 0))), this.rowClues[r]);
      this.rowLabels[r].style.opacity = ok ? '.35' : '1';
    }
    for (let c = 0; c < n; c++) {
      const col = range(n).map((r) => (this.board[r][c] === 1 ? 1 : 0));
      const ok = sameRuns(runsOf(col), this.colClues[c]);
      this.colLabels[c].style.opacity = ok ? '.35' : '1';
    }
  }

  private toggle(r: number, c: number, mode: 1 | 2) {
    if (!this.active) return;
    // Cancel a pending long-press so touchend doesn't also fire a fill.
    if (mode === 1 && this.longPressTimer == null && this.board[r][c] === 2) {
      this.board[r][c] = 0;
    } else {
      this.board[r][c] = this.board[r][c] === mode ? 0 : mode;
    }
    this.cells[r * this.size + c].classList.remove('wrong');
    this.redraw();
    this.host.cue(mode === 1 ? 'place' : 'tap');
    this.host.buzz('light');
    this.host.setHint('');

    if (this.isSolved()) {
      this.active = false;
      this.host.win();
    }
  }

  /**
   * Validation is clue-based, not solution-based: any grid whose runs match
   * every clue is correct, even if the generator had a different picture in mind.
   */
  private isSolved(): boolean {
    const n = this.size;
    for (let r = 0; r < n; r++) {
      if (!sameRuns(runsOf(this.board[r].map((v) => (v === 1 ? 1 : 0))), this.rowClues[r])) {
        return false;
      }
    }
    for (let c = 0; c < n; c++) {
      const col = range(n).map((r) => (this.board[r][c] === 1 ? 1 : 0));
      if (!sameRuns(runsOf(col), this.colClues[c])) return false;
    }
    return true;
  }

  private check(explicit: boolean) {
    const n = this.size;
    let bad = 0;
    for (let r = 0; r < n; r++) {
      const ok = sameRuns(runsOf(this.board[r].map((v) => (v === 1 ? 1 : 0))), this.rowClues[r]);
      if (!ok) bad++;
    }
    for (let c = 0; c < n; c++) {
      const col = range(n).map((r) => (this.board[r][c] === 1 ? 1 : 0));
      if (!sameRuns(runsOf(col), this.colClues[c])) bad++;
    }
    if (!explicit) return;
    this.host.setHint(
      bad === 0 ? 'Every clue satisfied!' : `${bad} line${bad === 1 ? '' : 's'} still off`
    );
    this.host.cue(bad === 0 ? 'place' : 'error');
  }
}
