import type { Buzz } from '../core/haptics';
import type { Cue } from '../core/sound';
import type { GameTimer } from '../core/timer';
import type { GameKey } from '../core/types';

export interface Difficulty {
  id: string;
  label: string;
  tier: 'easy' | 'medium' | 'hard';
  /** Score awarded for a flawless, par-time solve. */
  base: number;
  /** Target solve time in seconds; beating it scales the score up. */
  par: number;
}

/** Everything a game may ask of the shell it is mounted in. */
export interface GameHost {
  board: HTMLElement;
  controls: HTMLElement;
  setSubtitle(text: string): void;
  setHint(text: string): void;
  setErrors(count: number): void;
  /** Tally an input for the accuracy metric. */
  move(correct: boolean): void;
  win(): void;
  lose(): void;
  cue(c: Cue): void;
  buzz(b: Buzz): void;
  timer: GameTimer;
}

export interface GameController {
  newGame(difficultyId: string): void;
  /** Backs the game's secondary button (Reset / Clear / Check). */
  secondary?(): void;
  onKey?(e: KeyboardEvent): void;
  destroy?(): void;
}

export interface GameDef {
  key: GameKey;
  name: string;
  icon: string;
  tagline: string;
  blurb: string;
  rules: string;
  difficulties: Difficulty[];
  /** Strikes allowed before a loss; omit for games with no fail state. */
  maxErrors?: number;
  secondaryLabel?: string;
  create(host: GameHost): GameController;
}

export const difficultyOf = (def: GameDef, id: string): Difficulty =>
  def.difficulties.find((d) => d.id === id) ?? def.difficulties[0];

/**
 * Score = difficulty base, scaled by pace against par and by input accuracy.
 * Bounded so a lucky fast solve can't dwarf everything else on the chart.
 */
export function computeScore(
  d: Difficulty,
  seconds: number,
  moves: number,
  correct: number
): number {
  const pace = Math.min(2.5, Math.max(0.35, d.par / Math.max(seconds, 5)));
  const accuracy = moves > 0 ? Math.min(1, Math.max(0.4, correct / moves)) : 1;
  return Math.round((d.base * pace * accuracy) / 10) * 10;
}

export type { GameKey };
