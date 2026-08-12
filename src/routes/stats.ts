import { href } from '../core/router';
import { getState } from '../core/store';
import type { Session } from '../core/types';
import { dayKey, el, fmtDuration, fmtTime, relativeDay } from '../core/utils';
import { GAMES } from '../games/index';
import { barChart, type Point } from '../ui/charts';

/** Buckets sessions into the last `days` calendar days, oldest first. */
function dailyBuckets(sessions: Session[], days: number): Point[] {
  const counts = new Map<string, number>();
  for (const s of sessions) {
    const key = dayKey(s.ts);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const out: Point[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = dayKey(d);
    const value = counts.get(key) ?? 0;
    out.push({
      label:
        days <= 7
          ? d.toLocaleDateString(undefined, { weekday: 'narrow' })
          : String(d.getDate()),
      title:
        `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} · ` +
        `${value} puzzle${value === 1 ? '' : 's'}`,
      value,
    });
  }
  return out;
}

function card(title: string, ...children: (Node | string | null | false)[]): HTMLElement {
  return el('section', { class: 'card' },
    el('h2', { class: 't-label', style: 'margin-bottom:10px' }, title),
    ...children
  );
}

function tile(value: string, label: string): HTMLElement {
  return el('div', { class: 'tile' },
    el('div', { class: 'tile-val' }, value),
    el('div', { class: 'tile-lbl' }, label)
  );
}

export function statsRoute(outlet: HTMLElement) {
  const state = getState();
  const screen = el('div', { class: 'screen' });

  screen.append(
    el('header', { style: 'margin-bottom:16px' },
      el('h1', { class: 't-title' }, 'Statistics'),
      el('p', { class: 't-body', style: 'margin-top:4px' },
        state.totalGames > 0
          ? `All time · ${state.totalGames} puzzle${state.totalGames === 1 ? '' : 's'} completed`
          : 'Your progress will appear here.')
    )
  );

  if (state.totalGames === 0) {
    screen.append(
      el('div', { class: 'empty-state' },
        el('div', { class: 'emoji' }, '📊'),
        el('p', { class: 't-body' }, 'No sessions recorded yet.'),
        el('a', { class: 'btn btn-primary', href: href('/games'), style: 'margin-top:16px' },
          'Play your first puzzle')
      )
    );
    outlet.append(screen);
    return;
  }

  /* ── headline numbers ── */
  const wins = Object.values(state.games).reduce((a, g) => a + g.wins, 0);
  const totalScore = Object.values(state.games).reduce((a, g) => a + g.totalScore, 0);
  const bestScore = Object.values(state.games).reduce((a, g) => Math.max(a, g.bestScore), 0);
  const totalMoves = Object.values(state.games).reduce((a, g) => a + g.moves, 0);
  const totalCorrect = Object.values(state.games).reduce((a, g) => a + g.correct, 0);
  const avgScore = wins > 0 ? Math.round(totalScore / wins) : 0;
  const accuracy = totalMoves > 0 ? Math.round((totalCorrect / totalMoves) * 100) : 100;

  screen.append(
    el('div', { class: 'grid-2' },
      tile(String(state.totalGames), 'Played'),
      tile(String(avgScore), 'Avg score'),
      tile(String(bestScore), 'Best score'),
      tile(`${accuracy}%`, 'Accuracy')
    ),
    el('div', { class: 'grid-3', style: 'margin-top:12px' },
      tile(String(state.currentStreak), 'Streak'),
      tile(String(state.longestStreak), 'Longest'),
      tile(fmtDuration(state.totalPlayTime), 'Play time')
    )
  );

  /* ── charts ── */
  screen.append(
    el('div', { class: 'section-head' }, el('h2', { class: 't-h2' }, 'Progress')),
    card('Last 7 days', barChart({ data: dailyBuckets(state.sessions, 7), tickEvery: 1, unit: 'puzzles' })),
    el('div', { style: 'height:12px' }),
    card('Last 30 days', barChart({ data: dailyBuckets(state.sessions, 30), tickEvery: 5, unit: 'puzzles' }))
  );

  /* ── per-game table ── */
  const table = el('table', { class: 'stats' });
  table.append(
    el('thead', {},
      el('tr', {},
        el('th', {}, 'Game'),
        el('th', {}, 'Played'),
        el('th', {}, 'Won'),
        el('th', {}, 'Best'),
        el('th', {}, 'Fastest'),
        el('th', {}, 'Streak')
      )
    )
  );
  const tbody = el('tbody');
  for (const game of GAMES) {
    const g = state.games[game.key];
    if (!g || g.played === 0) continue;
    tbody.append(
      el('tr', {},
        el('td', {}, `${game.icon} ${game.name}`),
        el('td', {}, String(g.played)),
        el('td', {}, `${g.wins} (${Math.round((g.wins / g.played) * 100)}%)`),
        el('td', {}, g.bestScore ? String(g.bestScore) : '—'),
        el('td', {}, fmtTime(g.bestTime)),
        el('td', {}, String(g.bestStreak))
      )
    );
  }
  table.append(tbody);
  screen.append(
    el('div', { class: 'section-head' }, el('h2', { class: 't-h2' }, 'By game')),
    el('section', { class: 'card' }, el('div', { class: 'table-scroll' }, table))
  );

  /* ── recent sessions ── */
  const recent = [...state.sessions].reverse().slice(0, 12);
  const list = el('div', { class: 'stack-2' });
  for (const s of recent) {
    const game = GAMES.find((g) => g.key === s.game);
    list.append(
      el('div', { class: 'spread', style: 'padding:8px 0' },
        el('div', { class: 'row', style: 'gap:10px;min-width:0' },
          el('span', { style: 'font-size:20px' }, game?.icon ?? '🎯'),
          el('div', { style: 'min-width:0' },
            el('div', { class: 't-h2' }, game?.name ?? s.game),
            el('div', { class: 't-sm' }, `${relativeDay(s.ts)} · ${fmtTime(s.seconds)}`)
          )
        ),
        el('div', { style: 'text-align:right;flex-shrink:0' },
          el('div', { class: 't-num', style: `color:${s.won ? 'var(--success)' : 'var(--text-faint)'}` },
            s.won ? `+${s.score}` : 'Lost'),
          el('div', { class: 't-sm' }, s.difficulty)
        )
      )
    );
  }
  screen.append(
    el('div', { class: 'section-head' }, el('h2', { class: 't-h2' }, 'Recent sessions')),
    el('section', { class: 'card' }, list)
  );

  outlet.append(screen);
}
