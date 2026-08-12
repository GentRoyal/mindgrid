import type { GameKey } from '../core/types';
import { futoshiki } from './futoshiki';
import { kakuro } from './kakuro';
import { killer } from './killer';
import { nonogram } from './nonogram';
import { nurikabe } from './nurikabe';
import { queens } from './queens';
import { sudoku } from './sudoku';
import { tango } from './tango';
import type { GameDef } from './types';

export const GAMES: GameDef[] = [
  sudoku,
  killer,
  tango,
  queens,
  nonogram,
  futoshiki,
  kakuro,
  nurikabe,
];

const byKey = new Map<string, GameDef>(GAMES.map((g) => [g.key, g]));

export const getGame = (key: string): GameDef | undefined => byKey.get(key);
export const isGameKey = (key: string): key is GameKey => byKey.has(key);
