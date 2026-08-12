import { grid, range, shuffle } from '../core/utils';

export type Board = number[][];

export function isValidPlacement(b: Board, r: number, c: number, n: number): boolean {
  for (let i = 0; i < 9; i++) {
    if (b[r][i] === n || b[i][c] === n) return false;
  }
  const br = Math.floor(r / 3) * 3;
  const bc = Math.floor(c / 3) * 3;
  for (let dr = 0; dr < 3; dr++) {
    for (let dc = 0; dc < 3; dc++) {
      if (b[br + dr][bc + dc] === n) return false;
    }
  }
  return true;
}

function fill(b: Board): boolean {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (b[r][c]) continue;
      for (const n of shuffle(range(9).map((i) => i + 1))) {
        if (!isValidPlacement(b, r, c, n)) continue;
        b[r][c] = n;
        if (fill(b)) return true;
        b[r][c] = 0;
      }
      return false;
    }
  }
  return true;
}

export function generateSolution(): Board {
  const b = grid(9, 9, () => 0);
  fill(b);
  return b;
}

/** Counts solutions, bailing out at `limit` — used to keep puzzles unique. */
export function countSolutions(board: Board, limit = 2): number {
  const b = board.map((r) => [...r]);
  let found = 0;

  const solve = (): void => {
    if (found >= limit) return;
    let br = -1;
    let bc = -1;
    let bestOptions: number[] | null = null;

    // Most-constrained cell first: prunes the tree far harder than scan order.
    for (let r = 0; r < 9 && !(bestOptions && bestOptions.length === 1); r++) {
      for (let c = 0; c < 9; c++) {
        if (b[r][c]) continue;
        const opts: number[] = [];
        for (let n = 1; n <= 9; n++) if (isValidPlacement(b, r, c, n)) opts.push(n);
        if (!bestOptions || opts.length < bestOptions.length) {
          bestOptions = opts;
          br = r;
          bc = c;
          if (opts.length <= 1) break;
        }
      }
    }

    if (!bestOptions) {
      found++;
      return;
    }
    for (const n of bestOptions) {
      b[br][bc] = n;
      solve();
      b[br][bc] = 0;
      if (found >= limit) return;
    }
  };

  solve();
  return found;
}

/** Digs holes out of a full solution while preserving a unique answer. */
export function carvePuzzle(solution: Board, targetRemoved: number): Board {
  const p = solution.map((r) => [...r]);
  let removed = 0;
  for (const i of shuffle(range(81))) {
    if (removed >= targetRemoved) break;
    const r = Math.floor(i / 9);
    const c = i % 9;
    const backup = p[r][c];
    p[r][c] = 0;
    if (countSolutions(p) !== 1) p[r][c] = backup;
    else removed++;
  }
  return p;
}
