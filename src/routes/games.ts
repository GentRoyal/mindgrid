import { href } from '../core/router';
import { getGameStats } from '../core/store';
import { el, fmtTime, relativeDay } from '../core/utils';
import { GAMES } from '../games/index';

/** The hardest tier a game offers drives its difficulty badge. */
function difficultyChip(tiers: ('easy' | 'medium' | 'hard')[]): HTMLElement {
  const rank = { easy: 0, medium: 1, hard: 2 } as const;
  const top = tiers.reduce((a, b) => (rank[b] > rank[a] ? b : a), 'easy' as const);
  const label = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }[top];
  return el('span', { class: `chip chip-${top}` }, label);
}

export function gamesRoute(outlet: HTMLElement) {
  const screen = el('div', { class: 'screen' });

  screen.append(
    el('header', { style: 'margin-bottom:18px' },
      el('h1', { class: 't-title' }, 'Games'),
      el('p', { class: 't-body', style: 'margin-top:4px' }, 'Eight puzzles, three difficulties each.')
    )
  );

  const grid = el('div', { class: 'game-grid' });

  for (const game of GAMES) {
    const stats = getGameStats(game.key);
    const card = el('div', { class: 'game-card' });

    const meta = el('div', { class: 'game-meta' });
    meta.append(
      el('span', {}, 'Best ', el('b', {}, stats.bestScore ? String(stats.bestScore) : '—')),
      el('span', {}, 'Time ', el('b', {}, fmtTime(stats.bestTime))),
      el('span', {}, relativeDay(stats.lastPlayed))
    );

    card.append(
      el('span', { class: 'game-icon', 'aria-hidden': 'true' }, game.icon),
      el('div', { class: 'grow' },
        el('div', { class: 'row', style: 'gap:8px' },
          el('span', { class: 't-h2' }, game.name),
          difficultyChip(game.difficulties.map((d) => d.tier))
        ),
        el('div', { class: 't-sm', style: 'margin-top:2px' }, game.tagline),
        meta
      ),
      el('a', {
        class: 'btn btn-primary btn-sm',
        href: href(`/play/${game.key}`),
        'aria-label': `Play ${game.name}`,
      }, 'Play')
    );
    grid.append(card);
  }

  screen.append(grid);
  outlet.append(screen);
}
