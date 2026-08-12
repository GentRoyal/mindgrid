import { boardWrap, buildBoard } from './board';
import type { GameController, GameDef, GameHost } from './types';
import { clear, el, grid, shuffle } from '../core/utils';

export const queens: GameDef = {
  key: 'queens',
  name: 'Queens',
  icon: '♛',
  tagline: 'Spatial reasoning',
  blurb: 'Place one queen per colour region so no two can ever touch.',
  rules:
    'Exactly one ♛ per row, per column and per colour region. Queens may not touch — not even diagonally. Tap once for a dot, twice for a queen, again to clear.',
  secondaryLabel: 'Clear',
  difficulties: [
    { id: '6', label: '6×6', tier: 'easy', base: 450, par: 150 },
    { id: '8', label: '8×8', tier: 'medium', base: 800, par: 300 },
    { id: '10', label: '10×10', tier: 'hard', base: 1300, par: 480 },
  ],
  create: (host) => new QueensGame(host),
};

const REGION_COLORS = [
  '#f0b8b8', '#b8e0c8', '#b8cdf0', '#e8c0e0', '#d8e8a8',
  '#f0d8a8', '#a8dce8', '#c8c0f0', '#a8e8d0', '#f0c8a0',
];

class QueensGame implements GameController {
  private size = 6;
  private regions: number[][] = [];
  private marks: number[][] = [];
  private cells: HTMLElement[] = [];
  private active = false;

  constructor(private host: GameHost) {}

  newGame(difficultyId: string) {
    this.size = Number(difficultyId) || 6;
    this.active = false;
    this.marks = grid(this.size, this.size, () => 0);
    this.regions = this.generateRegions();
    this.render();
    this.host.setSubtitle(`${this.size}×${this.size} grid`);
    this.host.setHint('Tap once for a dot · twice for a queen');
    this.host.timer.start();
    this.active = true;
  }

  secondary() {
    this.marks = grid(this.size, this.size, () => 0);
    this.redraw();
    this.host.cue('toggle');
  }

  /** A valid non-attacking placement seeds one region per queen, then grows. */
  private solvePlacement(n: number): number[] | null {
    const cols: number[] = [];
    const backtrack = (r: number): boolean => {
      if (r === n) return true;
      for (const c of shuffle([...Array(n).keys()])) {
        if (cols.includes(c)) continue;
        // Queens must not touch, so adjacent columns on adjacent rows are out.
        if (r > 0 && Math.abs(cols[r - 1] - c) <= 1) continue;
        cols.push(c);
        if (backtrack(r + 1)) return true;
        cols.pop();
      }
      return false;
    };
    return backtrack(0) ? cols : null;
  }

  private generateRegions(): number[][] {
    const n = this.size;
    const reg = grid(n, n, () => -1);
    const placement = this.solvePlacement(n);
    if (!placement) return reg;

    const frontier: { r: number; c: number; id: number }[] = [];
    placement.forEach((c, r) => {
      reg[r][c] = r;
      frontier.push({ r, c, id: r });
    });

    // Randomised multi-source BFS produces organic, connected colour regions.
    while (frontier.length) {
      const idx = Math.floor(Math.random() * frontier.length);
      const { r, c, id } = frontier.splice(idx, 1)[0];
      for (const [dr, dc] of shuffle([[0, 1], [1, 0], [0, -1], [-1, 0]])) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= n || nc < 0 || nc >= n || reg[nr][nc] !== -1) continue;
        reg[nr][nc] = id;
        frontier.push({ r: nr, c: nc, id });
      }
    }
    return reg;
  }

  private render() {
    clear(this.host.board);
    clear(this.host.controls);
    this.cells = [];

    const n = this.size;
    const board = buildBoard({ n, max: 440 });
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const id = this.regions[r][c];
        const cell = el('div', {
          class: 'q-cell',
          style: `background:${id >= 0 ? REGION_COLORS[id % REGION_COLORS.length] : '#999'}`,
        });
        cell.addEventListener('click', () => this.cycle(r, c));
        this.cells.push(cell);
        board.append(cell);
      }
    }
    this.host.board.append(boardWrap(board));

    const legend = el('div', {
      style: 'display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-top:4px',
    });
    for (let i = 0; i < n; i++) {
      legend.append(
        el('span', {
          style:
            `width:14px;height:14px;border-radius:4px;background:${REGION_COLORS[i % REGION_COLORS.length]};` +
            'border:1px solid rgba(0,0,0,.12)',
        })
      );
    }
    this.host.controls.append(legend);
    this.redraw();
  }

  private redraw() {
    const n = this.size;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const cell = this.cells[r * n + c];
        const state = this.marks[r][c];
        clear(cell);
        if (state === 1) cell.append(el('span', { class: 'q-mark' }, '●'));
        else if (state === 2) cell.append(el('span', { class: 'q-queen' }, '♛'));
      }
    }
    this.markConflicts();
  }

  private placedQueens(): { r: number; c: number }[] {
    const out: { r: number; c: number }[] = [];
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) if (this.marks[r][c] === 2) out.push({ r, c });
    }
    return out;
  }

  private markConflicts() {
    const qs = this.placedQueens();
    this.cells.forEach((cell) => cell.classList.remove('cell-conflict'));
    for (let i = 0; i < qs.length; i++) {
      for (let j = i + 1; j < qs.length; j++) {
        const a = qs[i];
        const b = qs[j];
        const touching = Math.abs(a.r - b.r) <= 1 && Math.abs(a.c - b.c) <= 1;
        if (
          a.r === b.r ||
          a.c === b.c ||
          touching ||
          this.regions[a.r][a.c] === this.regions[b.r][b.c]
        ) {
          this.cells[a.r * this.size + a.c]?.classList.add('cell-conflict');
          this.cells[b.r * this.size + b.c]?.classList.add('cell-conflict');
        }
      }
    }
  }

  private cycle(r: number, c: number) {
    if (!this.active) return;
    const before = this.marks[r][c];
    this.marks[r][c] = (before + 1) % 3;
    this.redraw();

    if (this.marks[r][c] === 2) {
      // A queen counts as a move; conflicting placements count against accuracy.
      const conflicted = this.cells[r * this.size + c].classList.contains('cell-conflict');
      this.host.move(!conflicted);
      this.host.cue(conflicted ? 'error' : 'place');
      this.host.buzz(conflicted ? 'error' : 'light');
    } else {
      this.host.cue('tap');
    }

    if (this.isSolved()) {
      this.active = false;
      this.host.win();
    }
  }

  private isSolved(): boolean {
    const n = this.size;
    const qs = this.placedQueens();
    if (qs.length !== n) return false;
    if (new Set(qs.map((q) => q.r)).size !== n) return false;
    if (new Set(qs.map((q) => q.c)).size !== n) return false;
    if (new Set(qs.map((q) => this.regions[q.r][q.c])).size !== n) return false;
    for (let i = 0; i < qs.length; i++) {
      for (let j = i + 1; j < qs.length; j++) {
        if (Math.abs(qs[i].r - qs[j].r) <= 1 && Math.abs(qs[i].c - qs[j].c) <= 1) return false;
      }
    }
    return true;
  }
}
