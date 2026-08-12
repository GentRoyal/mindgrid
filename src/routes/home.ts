import { href, navigate } from '../core/router';
import { getState } from '../core/store';
import { el, fmtDuration } from '../core/utils';
import { GAMES } from '../games/index';

function wordmark(): HTMLElement {
  const glyph = el('span', { class: 'wordmark-glyph', 'aria-hidden': 'true' });
  const pattern = [2, 0, 1, 0, 1, 0, 1, 0, 2];
  for (const kind of pattern) {
    glyph.append(el('i', { class: kind === 1 ? 'on' : kind === 2 ? 'alt' : '' }));
  }
  return el('span', { class: 'wordmark' }, glyph);
}

export function homeRoute(outlet: HTMLElement) {
  const stats = getState();
  const screen = el('div', { class: 'screen' });

  const hero = el('section', { class: 'hero' });
  hero.append(
    el('div', { class: 'hero-orb a', 'aria-hidden': 'true' }),
    el('div', { class: 'hero-orb b', 'aria-hidden': 'true' }),
    el('div', { class: 'row', style: 'gap:10px;margin-bottom:14px' }, wordmark()),
    el('h1', { class: 't-hero' }, 'MindGrid'),
    el('p', { class: 'hero-tagline' }, 'Train memory, focus, and pattern recognition.')
  );

  const cta = el('div', { class: 'stack-2', style: 'margin-top:26px' });
  cta.append(
    el('button', {
      class: 'btn btn-accent btn-lg btn-block',
      type: 'button',
      onclick: () => navigate('/games'),
    }, 'Play Now'),
    el('div', { class: 'row', style: 'gap:8px' },
      el('a', {
        class: 'btn btn-block',
        href: href('/stats'),
        style: 'background:rgba(255,255,255,.16);color:#fff;flex:1',
      }, 'Statistics'),
      el('a', {
        class: 'btn btn-block',
        href: href('/settings'),
        style: 'background:rgba(255,255,255,.16);color:#fff;flex:1',
      }, 'Settings')
    )
  );
  hero.append(cta);
  screen.append(hero);

  // Only surface the summary strip once there is something real to show.
  if (stats.totalGames > 0) {
    screen.append(
      el('div', { class: 'grid-3', style: 'margin-top:16px' },
        tile(String(stats.totalGames), 'Puzzles'),
        tile(String(stats.currentStreak), stats.currentStreak === 1 ? 'Day streak' : 'Day streak'),
        tile(fmtDuration(stats.totalPlayTime), 'Trained')
      )
    );
  }

  screen.append(
    el('div', { class: 'section-head' },
      el('h2', { class: 't-h2' }, 'Eight ways to train'),
      el('a', { class: 't-sm', href: href('/games'), style: 'color:var(--primary);font-weight:650' }, 'See all')
    )
  );

  const list = el('div', { class: 'stack-2' });
  for (const game of GAMES) {
    list.append(
      el('a', { class: 'game-card', href: href(`/play/${game.key}`) },
        el('span', { class: 'game-icon', 'aria-hidden': 'true' }, game.icon),
        el('span', { class: 'grow' },
          el('span', { class: 't-h2', style: 'display:block' }, game.name),
          el('span', { class: 't-sm', style: 'display:block' }, game.tagline)
        )
      )
    );
  }
  screen.append(list);

  screen.append(
    el('p', { class: 't-sm', style: 'text-align:center;margin-top:28px;color:var(--text-faint)' },
      'Works offline · No account · Your data stays on this device')
  );

  outlet.append(screen);
}

function tile(value: string, label: string): HTMLElement {
  return el('div', { class: 'tile' },
    el('div', { class: 'tile-val' }, value),
    el('div', { class: 'tile-lbl' }, label)
  );
}
