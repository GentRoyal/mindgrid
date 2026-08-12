import {
  DEFAULT_SETTINGS,
  emptyGameStats,
  emptyStats,
  SCHEMA_VERSION,
  type GameKey,
  type GameStats,
  type MindGridStats,
  type Session,
  type Settings,
} from './types';
import { dayKey, daysBetween, uid } from './utils';

const KEY = 'mindgrid.state';
const LEGACY_KEY = 'mg_stats';
const MAX_SESSIONS = 300;

type Listener = (s: MindGridStats) => void;
const listeners = new Set<Listener>();

/* ── migrations ──────────────────────────────────────────────────
   Each entry upgrades from its index version to the next. Adding a
   future v2 means: bump SCHEMA_VERSION, append a migration here. */

const migrations: Array<(s: any) => any> = [
  // v0 (the original flat `mg_stats` map) → v1
  (old: any) => {
    const next = emptyStats();
    for (const [key, g] of Object.entries<any>(old ?? {})) {
      if (!g || typeof g !== 'object') continue;
      const stats: GameStats = {
        ...emptyGameStats(),
        played: g.played ?? 0,
        wins: g.wins ?? 0,
        losses: g.losses ?? 0,
        bestTime: g.bestTime ?? null,
        totalTime: g.totalTime ?? 0,
        streak: g.streak ?? 0,
        bestStreak: g.bestStreak ?? 0,
      };
      // Legacy history entries become sessions so charts have something to show.
      for (const h of (g.history ?? []) as any[]) {
        next.sessions.push({
          id: uid(),
          game: key as GameKey,
          difficulty: 'legacy',
          won: !!h.won,
          score: 0,
          seconds: h.secs ?? 0,
          moves: 0,
          correct: 0,
          ts: h.ts ?? Date.now(),
        });
        if (h.ts) stats.lastPlayed = Math.max(stats.lastPlayed ?? 0, h.ts);
      }
      next.games[key] = stats;
      next.totalGames += stats.played;
      next.totalPlayTime += stats.totalTime;
    }
    next.sessions.sort((a, b) => a.ts - b.ts);
    next.sessions = next.sessions.slice(-MAX_SESSIONS);
    return next;
  },
];

function migrate(raw: any): MindGridStats {
  let v = typeof raw?.version === 'number' ? raw.version : 0;
  let data = raw;
  while (v < SCHEMA_VERSION) {
    const step = migrations[v];
    if (!step) break;
    data = step(data);
    v = data.version ?? v + 1;
    data.version = v;
  }
  return normalize(data);
}

/** Defend against partially-written or hand-edited storage. */
function normalize(raw: any): MindGridStats {
  const base = emptyStats();
  if (!raw || typeof raw !== 'object') return base;
  return {
    version: SCHEMA_VERSION,
    totalGames: num(raw.totalGames),
    totalPlayTime: num(raw.totalPlayTime),
    currentStreak: num(raw.currentStreak),
    longestStreak: num(raw.longestStreak),
    lastPlayedDay: typeof raw.lastPlayedDay === 'string' ? raw.lastPlayedDay : null,
    games: typeof raw.games === 'object' && raw.games ? raw.games : {},
    sessions: Array.isArray(raw.sessions) ? raw.sessions.slice(-MAX_SESSIONS) : [],
    settings: { ...DEFAULT_SETTINGS, ...(raw.settings ?? {}) },
  };
}

function num(v: any): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function load(): MindGridStats {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored) return migrate(JSON.parse(stored));

    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const migrated = migrate(JSON.parse(legacy));
      persist(migrated);
      return migrated;
    }
  } catch (err) {
    // Corrupt data or unavailable storage (Safari private mode) — start clean,
    // but say so, since a silent catch here can hide real bugs.
    console.warn('MindGrid: could not restore saved data, starting fresh.', err);
  }
  return emptyStats();
}

function persist(s: MindGridStats) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* Quota or private mode: keep running from memory. */
  }
}

function commit(next: MindGridStats) {
  state = next;
  persist(state);
  for (const fn of listeners) fn(state);
}

// Initialised last: load() reaches every helper above, and a const arrow
// function defined below this point would still be in its temporal dead zone.
let state: MindGridStats = load();

/* ── public API ──────────────────────────────────────────────── */

export const getState = (): MindGridStats => state;

export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getGameStats(key: GameKey): GameStats {
  return state.games[key] ?? emptyGameStats();
}

export function updateSettings(patch: Partial<Settings>) {
  commit({ ...state, settings: { ...state.settings, ...patch } });
}

export interface SessionResult {
  game: GameKey;
  difficulty: string;
  won: boolean;
  seconds: number;
  score: number;
  moves: number;
  correct: number;
}

export function recordSession(r: SessionResult): Session {
  const next: MindGridStats = {
    ...state,
    games: { ...state.games },
    sessions: [...state.sessions],
  };

  const g: GameStats = { ...(next.games[r.game] ?? emptyGameStats()) };
  g.played++;
  g.totalTime += r.seconds;
  g.moves += r.moves;
  g.correct += r.correct;
  g.lastPlayed = Date.now();

  if (r.won) {
    g.wins++;
    g.streak++;
    g.bestStreak = Math.max(g.bestStreak, g.streak);
    g.totalScore += r.score;
    g.bestScore = Math.max(g.bestScore, r.score);
    if (g.bestTime == null || r.seconds < g.bestTime) g.bestTime = r.seconds;
  } else {
    g.losses++;
    g.streak = 0;
  }
  next.games[r.game] = g;

  const session: Session = { id: uid(), ts: Date.now(), ...r };
  next.sessions.push(session);
  if (next.sessions.length > MAX_SESSIONS) {
    next.sessions = next.sessions.slice(-MAX_SESSIONS);
  }

  next.totalGames++;
  next.totalPlayTime += r.seconds;

  // Daily streak: consecutive calendar days with at least one completed game.
  const today = dayKey();
  if (next.lastPlayedDay !== today) {
    const gap = next.lastPlayedDay ? daysBetween(next.lastPlayedDay, today) : Infinity;
    next.currentStreak = gap === 1 ? next.currentStreak + 1 : 1;
    next.lastPlayedDay = today;
  } else if (next.currentStreak === 0) {
    next.currentStreak = 1;
  }
  next.longestStreak = Math.max(next.longestStreak, next.currentStreak);

  commit(next);
  return session;
}

/** Wipes statistics but deliberately preserves the user's settings. */
export function resetStatistics() {
  commit({ ...emptyStats(), settings: { ...state.settings } });
}

export function exportState(): string {
  return JSON.stringify(state, null, 2);
}
