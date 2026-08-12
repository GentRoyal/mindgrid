export type GameKey =
  | 'sudoku'
  | 'killer'
  | 'tango'
  | 'queens'
  | 'nonogram'
  | 'futoshiki'
  | 'kakuro'
  | 'nurikabe';

export type ThemeMode = 'light' | 'dark' | 'system';

export interface Settings {
  /** Off by default — audio is never started without an explicit opt-in. */
  sound: boolean;
  music: boolean;
  haptics: boolean;
  theme: ThemeMode;
  largeText: boolean;
}

export interface GameStats {
  played: number;
  wins: number;
  losses: number;
  bestScore: number;
  totalScore: number;
  bestTime: number | null;
  totalTime: number;
  streak: number;
  bestStreak: number;
  lastPlayed: number | null;
  /** Input tallies, used for the accuracy metric. */
  moves: number;
  correct: number;
}

export interface Session {
  id: string;
  game: GameKey;
  difficulty: string;
  won: boolean;
  score: number;
  seconds: number;
  moves: number;
  correct: number;
  ts: number;
}

/** The single persisted root. Bump `version` and add a migration to change shape. */
export interface MindGridStats {
  version: 1;
  totalGames: number;
  totalPlayTime: number;
  currentStreak: number;
  longestStreak: number;
  /** ISO yyyy-mm-dd of the last day a game was completed, for streak math. */
  lastPlayedDay: string | null;
  games: Record<string, GameStats>;
  sessions: Session[];
  settings: Settings;
}

export const SCHEMA_VERSION = 1 as const;

export const DEFAULT_SETTINGS: Settings = {
  sound: false,
  music: false,
  haptics: true,
  theme: 'system',
  largeText: false,
};

export function emptyGameStats(): GameStats {
  return {
    played: 0,
    wins: 0,
    losses: 0,
    bestScore: 0,
    totalScore: 0,
    bestTime: null,
    totalTime: 0,
    streak: 0,
    bestStreak: 0,
    lastPlayed: null,
    moves: 0,
    correct: 0,
  };
}

export function emptyStats(): MindGridStats {
  return {
    version: SCHEMA_VERSION,
    totalGames: 0,
    totalPlayTime: 0,
    currentStreak: 0,
    longestStreak: 0,
    lastPlayedDay: null,
    games: {},
    sessions: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}
