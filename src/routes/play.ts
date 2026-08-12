import { buzz } from '../core/haptics';
import { navigate, type RouteMatch } from '../core/router';
import { playCue, type Cue } from '../core/sound';
import { recordSession } from '../core/store';
import { GameTimer } from '../core/timer';
import { clear, el, fmtTime, svgIcon } from '../core/utils';
import { getGame } from '../games/index';
import { computeScore, difficultyOf, type GameController, type GameHost } from '../games/types';
import { hideModal, showModal } from '../ui/overlay';

const PREF_KEY = (key: string) => `mindgrid.diff.${key}`;

function lastDifficulty(key: string, fallback: string): string {
  try {
    return localStorage.getItem(PREF_KEY(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

export function playRoute(outlet: HTMLElement, match: RouteMatch): () => void {
  const def = getGame(match.params.game);
  if (!def) {
    navigate('/games', { replace: true });
    return () => {};
  }

  const screen = el('div', { class: 'screen play' });

  /* ── header ── */
  const subtitle = el('div', { class: 't-sm' });
  const timerLabel = el('div', { class: 'timer' }, '00:00');

  const header = el('div', { class: 'play-bar' },
    el('button', {
      class: 'btn-icon',
      type: 'button',
      'aria-label': 'Back to games',
      onclick: () => navigate('/games'),
    }, svgIcon('<path d="m15 18-6-6 6-6"/>', 22)),
    el('div', { class: 'grow' },
      el('h1', { class: 't-h2' }, def.name),
      subtitle
    ),
    el('div', { class: 'timer-wrap' },
      el('div', { class: 't-label' }, 'Time'),
      timerLabel
    )
  );
  screen.append(header);

  /* ── difficulty ── */
  let difficulty = lastDifficulty(def.key, def.difficulties[0].id);
  if (!def.difficulties.some((d) => d.id === difficulty)) difficulty = def.difficulties[0].id;

  const segmented = el('div', { class: 'segmented', role: 'tablist', 'aria-label': 'Difficulty' });
  const segButtons = def.difficulties.map((d) =>
    el('button', {
      type: 'button',
      role: 'tab',
      'aria-selected': String(d.id === difficulty),
      onclick: () => {
        if (d.id === difficulty) return;
        difficulty = d.id;
        try { localStorage.setItem(PREF_KEY(def.key), d.id); } catch { /* private mode */ }
        segButtons.forEach((b, i) =>
          b.setAttribute('aria-selected', String(def.difficulties[i].id === difficulty))
        );
        startGame();
      },
    }, d.label)
  );
  segmented.append(...segButtons);
  screen.append(segmented);

  /* ── action row ── */
  const errDots = el('div', { class: 'err-dots', 'aria-label': 'Mistakes' });
  if (def.maxErrors) {
    for (let i = 0; i < def.maxErrors; i++) errDots.append(el('span', { class: 'err-dot' }));
  }

  const actions = el('div', { class: 'row', style: 'margin:12px 0 10px' },
    el('button', {
      class: 'btn btn-primary btn-sm',
      type: 'button',
      onclick: () => startGame(),
    }, 'New game'),
    def.secondaryLabel &&
      el('button', {
        class: 'btn btn-ghost btn-sm',
        type: 'button',
        onclick: () => controller?.secondary?.(),
      }, def.secondaryLabel),
    el('div', { class: 'grow' }),
    def.maxErrors ? errDots : null
  );
  screen.append(actions);

  const hintBar = el('div', { class: 'hintbar', role: 'status', 'aria-live': 'polite' });
  const boardHost = el('div');
  const controlsHost = el('div');
  screen.append(hintBar, boardHost, controlsHost);
  screen.append(el('div', { class: 'rules', html: def.rules }));

  outlet.append(screen);

  /* ── host wiring ── */
  let moves = 0;
  let correct = 0;
  let finished = false;

  const timer = new GameTimer((secs) => {
    timerLabel.textContent = fmtTime(secs);
  });

  const host: GameHost = {
    board: boardHost,
    controls: controlsHost,
    timer,
    setSubtitle: (text) => { subtitle.textContent = text; },
    setHint: (text) => { hintBar.textContent = text; },
    setErrors: (count) => {
      errDots.querySelectorAll('.err-dot').forEach((dot, i) => {
        dot.classList.toggle('lit', i < count);
      });
    },
    move: (ok) => {
      moves++;
      if (ok) correct++;
    },
    cue: (c: Cue) => playCue(c),
    buzz,
    win: () => finish(true),
    lose: () => finish(false),
  };

  let controller: GameController | null = null;

  function startGame() {
    finished = false;
    moves = 0;
    correct = 0;
    hintBar.textContent = '';
    host.setErrors(0);
    timer.stop();
    timerLabel.textContent = '00:00';

    controller?.destroy?.();
    controller = def!.create(host);
    controller.newGame(difficulty);
  }

  function finish(won: boolean) {
    if (finished) return;
    finished = true;
    timer.stop();

    const seconds = timer.seconds;
    const diff = difficultyOf(def!, difficulty);
    const score = won ? computeScore(diff, seconds, moves, correct) : 0;

    recordSession({
      game: def!.key,
      difficulty,
      won,
      seconds,
      score,
      moves,
      correct,
    });

    playCue(won ? 'win' : 'lose');
    buzz(won ? 'success' : 'error');

    const accuracy = moves > 0 ? Math.round((correct / moves) * 100) : 100;
    const body = el('div', { class: 'grid-3', style: 'margin-top:18px' },
      stat(fmtTime(seconds), 'Time'),
      stat(won ? String(score) : '—', 'Score'),
      stat(`${accuracy}%`, 'Accuracy')
    );

    // Delay slightly so the final board state is visible before the modal.
    setTimeout(() => {
      showModal({
        emoji: won ? '🏆' : '💥',
        title: won ? 'Solved!' : 'Out of lives',
        body,
        actions: [
          { label: 'Games', variant: 'soft', run: () => { hideModal(); navigate('/games'); } },
          { label: 'Play again', variant: 'primary', run: () => { hideModal(); startGame(); } },
        ],
      });
    }, 380);
  }

  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    controller?.onKey?.(e);
  };
  document.addEventListener('keydown', onKey);

  startGame();

  return () => {
    document.removeEventListener('keydown', onKey);
    controller?.destroy?.();
    timer.destroy();
    hideModal();
    clear(boardHost);
  };
}

function stat(value: string, label: string): HTMLElement {
  return el('div', { class: 'tile' },
    el('div', { class: 'tile-val' }, value),
    el('div', { class: 'tile-lbl' }, label)
  );
}
