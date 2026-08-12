import { boardWrap, buildBoard } from './board';
import type { GameController, GameDef, GameHost } from './types';
import { clear, el, grid, range, shuffle } from '../core/utils';

export const nurikabe: GameDef = {
  key: 'nurikabe',
  name: 'Nurikabe',
  icon: '🏝️',
  tagline: 'Region & connectivity logic',
  blurb: 'Carve a single connected sea around islands of exactly the right size.',
  rules:
    'Shade cells to form the sea. The sea must be <b>one connected region</b> with <b>no 2×2 block</b>. Every numbered cell belongs to an island of exactly that many cells, and each island contains exactly one number.',
  secondaryLabel: 'Check',
  difficulties: [
    { id: '5', label: '5×5', tier: 'easy', base: 400, par: 120 },
    { id: '7', label: '7×7', tier: 'medium', base: 800, par: 300 },
    { id: '9', label: '9×9', tier: 'hard', base: 1300, par: 540 },
  ],
  create: (host) => new NurikabeGame(host),
};

const UNKNOWN = 0;
const SEA = 1;
const LAND = 2;

const DIRS: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];

/* ── generation ──────────────────────────────────────────────── */

interface Puzzle {
  clues: number[][];
  /** 1 = sea, 0 = island — a reference solution, not the only valid one. */
  sea: number[][];
}

const inBounds = (n: number, r: number, c: number) => r >= 0 && r < n && c >= 0 && c < n;

function seaConnected(sea: number[][], n: number): boolean {
  const cells: [number, number][] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (sea[r][c]) cells.push([r, c]);
  if (!cells.length) return false;

  const seen = grid(n, n, () => false);
  const stack = [cells[0]];
  seen[cells[0][0]][cells[0][1]] = true;
  let count = 1;
  while (stack.length) {
    const [r, c] = stack.pop()!;
    for (const [dr, dc] of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (!inBounds(n, nr, nc) || !sea[nr][nc] || seen[nr][nc]) continue;
      seen[nr][nc] = true;
      count++;
      stack.push([nr, nc]);
    }
  }
  return count === cells.length;
}

function hasSquare(sea: number[][], n: number): boolean {
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      if (sea[r][c] && sea[r + 1][c] && sea[r][c + 1] && sea[r + 1][c + 1]) return true;
    }
  }
  return false;
}

/**
 * Grows non-touching islands, then repairs any 2×2 sea block by promoting one
 * of its cells to a new single-cell island. Retries until the sea is legal.
 */
function generate(n: number): Puzzle {
  for (let attempt = 0; attempt < 200; attempt++) {
    const island = grid(n, n, () => -1);
    const islands: { r: number; c: number }[][] = [];
    const maxSize = n <= 5 ? 3 : n <= 7 ? 4 : 5;
    const target = Math.max(2, Math.round((n * n) / 5.5));

    const canTake = (r: number, c: number, id: number) => {
      if (!inBounds(n, r, c) || island[r][c] !== -1) return false;
      // Never touch a different island — that would merge the two.
      for (const [dr, dc] of DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(n, nr, nc) && island[nr][nc] !== -1 && island[nr][nc] !== id) return false;
      }
      return true;
    };

    for (const idx of shuffle(range(n * n))) {
      if (islands.length >= target) break;
      const sr = Math.floor(idx / n);
      const sc = idx % n;
      const id = islands.length;
      if (!canTake(sr, sc, id)) continue;

      const size = 1 + Math.floor(Math.random() * maxSize);
      const cells = [{ r: sr, c: sc }];
      island[sr][sc] = id;

      while (cells.length < size) {
        const from = cells[Math.floor(Math.random() * cells.length)];
        const options = shuffle([...DIRS]).map(([dr, dc]) => ({ r: from.r + dr, c: from.c + dc }));
        const pick = options.find((p) => canTake(p.r, p.c, id));
        if (!pick) break;
        island[pick.r][pick.c] = id;
        cells.push(pick);
      }
      islands.push(cells);
    }

    const sea = grid(n, n, () => 0);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) sea[r][c] = island[r][c] === -1 ? 1 : 0;

    // Repair 2x2 sea blocks by carving out a fresh 1-cell island.
    let repairs = 0;
    let dirty = true;
    while (dirty && repairs < n * n) {
      dirty = false;
      for (let r = 0; r < n - 1 && !dirty; r++) {
        for (let c = 0; c < n - 1 && !dirty; c++) {
          if (!(sea[r][c] && sea[r + 1][c] && sea[r][c + 1] && sea[r + 1][c + 1])) continue;
          const quad = [
            { r, c }, { r: r + 1, c }, { r, c: c + 1 }, { r: r + 1, c: c + 1 },
          ];
          const id = islands.length;
          const spot = shuffle(quad).find((p) => canTake(p.r, p.c, id));
          if (!spot) break;
          island[spot.r][spot.c] = id;
          islands.push([spot]);
          sea[spot.r][spot.c] = 0;
          repairs++;
          dirty = true;
        }
      }
    }

    if (hasSquare(sea, n)) continue;
    if (!seaConnected(sea, n)) continue;
    if (islands.length < 2) continue;

    const clues = grid(n, n, () => 0);
    for (const cells of islands) {
      const head = cells[Math.floor(Math.random() * cells.length)];
      clues[head.r][head.c] = cells.length;
    }
    return { clues, sea };
  }

  // Extremely unlikely; a checkerboard sea is always connected and square-free.
  const clues = grid(n, n, () => 0);
  const sea = grid(n, n, () => 0);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if ((r + c) % 2 === 0) sea[r][c] = 1;
      else clues[r][c] = 1;
    }
  }
  return { clues, sea };
}

/* ── game ────────────────────────────────────────────────────── */

class NurikabeGame implements GameController {
  private size = 5;
  private clues: number[][] = [];
  private marks: number[][] = [];
  private cells: HTMLElement[] = [];
  private active = false;

  constructor(private host: GameHost) {}

  newGame(difficultyId: string) {
    const n = Number(difficultyId) || 5;
    this.size = n;
    this.active = false;
    const puzzle = generate(n);
    this.clues = puzzle.clues;
    this.marks = grid(n, n, () => UNKNOWN);
    this.render();
    this.host.setSubtitle(`${n}×${n} island logic`);
    this.host.setHint('Tap once to shade sea · twice to mark land');
    this.host.timer.start();
    this.active = true;
  }

  secondary() {
    const result = this.validate();
    this.host.setHint(result.message);
    this.host.cue(result.solved ? 'place' : 'error');
    this.paintErrors(result.bad);
  }

  private render() {
    clear(this.host.board);
    clear(this.host.controls);
    this.cells = [];

    const n = this.size;
    const board = buildBoard({ n, max: 420 });
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const cell = el('div', { class: 'nuri-cell' });
        if (this.clues[r][c]) {
          cell.classList.add('clue');
          cell.textContent = String(this.clues[r][c]);
        } else {
          cell.addEventListener('click', () => this.cycle(r, c));
        }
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
        if (this.clues[r][c]) continue;
        cell.classList.toggle('black', this.marks[r][c] === SEA);
        cell.classList.toggle('dot', this.marks[r][c] === LAND);
        cell.classList.remove('cell-conflict');
      }
    }
  }

  private paintErrors(bad: Set<string>) {
    for (const key of bad) {
      const [r, c] = key.split(',').map(Number);
      this.cells[r * this.size + c]?.classList.add('cell-conflict');
    }
  }

  private cycle(r: number, c: number) {
    if (!this.active || this.clues[r][c]) return;
    this.marks[r][c] = (this.marks[r][c] + 1) % 3;
    this.redraw();
    this.host.cue(this.marks[r][c] === SEA ? 'place' : 'tap');
    this.host.buzz('light');
    this.host.setHint('');

    const result = this.validate();
    if (result.solved) {
      this.active = false;
      // Accuracy for this game is region-level, so count the solve as one clean move.
      this.host.move(true);
      this.host.win();
    }
  }

  /**
   * Judges the board by the actual Nurikabe rules rather than by comparison
   * with the generator's solution, so any legal answer wins.
   */
  private validate(): { solved: boolean; message: string; bad: Set<string> } {
    const n = this.size;
    const bad = new Set<string>();

    const isSea = (r: number, c: number) => !this.clues[r][c] && this.marks[r][c] === SEA;
    const isLand = (r: number, c: number) => this.clues[r][c] > 0 || this.marks[r][c] === LAND;

    let unknown = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!this.clues[r][c] && this.marks[r][c] === UNKNOWN) unknown++;
      }
    }

    // 2x2 sea blocks
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        if (isSea(r, c) && isSea(r + 1, c) && isSea(r, c + 1) && isSea(r + 1, c + 1)) {
          bad.add(`${r},${c}`); bad.add(`${r + 1},${c}`);
          bad.add(`${r},${c + 1}`); bad.add(`${r + 1},${c + 1}`);
        }
      }
    }
    if (bad.size) return { solved: false, message: 'The sea contains a 2×2 block', bad };

    // Island regions
    const seen = grid(n, n, () => false);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (seen[r][c] || !isLand(r, c)) continue;
        const region: [number, number][] = [[r, c]];
        seen[r][c] = true;
        let clueCount = 0;
        let clueValue = 0;
        for (let i = 0; i < region.length; i++) {
          const [cr, cc] = region[i];
          if (this.clues[cr][cc]) { clueCount++; clueValue = this.clues[cr][cc]; }
          for (const [dr, dc] of DIRS) {
            const nr = cr + dr;
            const nc = cc + dc;
            if (!inBounds(n, nr, nc) || seen[nr][nc] || !isLand(nr, nc)) continue;
            seen[nr][nc] = true;
            region.push([nr, nc]);
          }
        }
        if (clueCount !== 1 || region.length !== clueValue) {
          for (const [rr, rc] of region) bad.add(`${rr},${rc}`);
          const why =
            clueCount === 0 ? 'An island has no number'
            : clueCount > 1 ? 'Two numbers share an island'
            : `An island is ${region.length}, not ${clueValue}`;
          return { solved: false, message: why, bad };
        }
      }
    }

    if (unknown > 0) {
      return { solved: false, message: `Looking good — ${unknown} cell${unknown === 1 ? '' : 's'} left`, bad };
    }

    // Sea connectivity, checked last so partial boards get friendlier messages.
    const sea = grid(n, n, () => 0);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) sea[r][c] = isSea(r, c) ? 1 : 0;
    if (!seaConnected(sea, n)) {
      return { solved: false, message: 'The sea is not all connected', bad };
    }

    return { solved: true, message: 'Solved!', bad };
  }
}
