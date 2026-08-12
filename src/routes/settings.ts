import { hapticsSupported } from '../core/haptics';
import { navigate } from '../core/router';
import { getSettings, setSetting } from '../core/settings';
import { playCue, syncMusic } from '../core/sound';
import { resetStatistics } from '../core/store';
import type { Settings, ThemeMode } from '../core/types';
import { el } from '../core/utils';
import { hideModal, showModal, toast } from '../ui/overlay';
import { isIOS, isStandalone } from '../ui/install';

function toggleRow(
  title: string,
  description: string,
  key: keyof Settings,
  onChange?: (value: boolean) => void
): HTMLElement {
  const value = getSettings()[key] as boolean;
  const button = el('button', {
    class: 'switch',
    type: 'button',
    role: 'switch',
    'aria-checked': String(value),
    'aria-label': title,
  });

  button.addEventListener('click', () => {
    const next = button.getAttribute('aria-checked') !== 'true';
    button.setAttribute('aria-checked', String(next));
    setSetting(key, next as never);
    onChange?.(next);
  });

  return el('div', { class: 'setting-row' },
    el('div', { class: 'grow' },
      el('div', {}, title),
      el('div', { class: 't-sm' }, description)
    ),
    button
  );
}

function themeRow(): HTMLElement {
  const modes: { id: ThemeMode; label: string }[] = [
    { id: 'light', label: 'Light' },
    { id: 'dark', label: 'Dark' },
    { id: 'system', label: 'System' },
  ];
  const current = getSettings().theme;
  const group = el('div', { class: 'segmented', role: 'tablist', 'aria-label': 'Appearance' });
  const buttons = modes.map((m) =>
    el('button', {
      type: 'button',
      role: 'tab',
      'aria-selected': String(m.id === current),
      onclick: () => {
        setSetting('theme', m.id);
        buttons.forEach((b, i) => b.setAttribute('aria-selected', String(modes[i].id === m.id)));
      },
    }, m.label)
  );
  group.append(...buttons);

  return el('div', { class: 'stack-2', style: 'padding:8px 0' },
    el('div', {},
      el('div', { style: 'font-size:15px;font-weight:600' }, 'Appearance'),
      el('div', { class: 't-sm' }, 'System follows your device setting.')
    ),
    group
  );
}

export function settingsRoute(outlet: HTMLElement) {
  const screen = el('div', { class: 'screen' });

  screen.append(
    el('header', { style: 'margin-bottom:16px' },
      el('h1', { class: 't-title' }, 'Settings'),
      el('p', { class: 't-body', style: 'margin-top:4px' }, 'Saved on this device.')
    )
  );

  /* ── audio & feedback ── */
  screen.append(
    el('section', { class: 'card' },
      el('h2', { class: 't-label', style: 'margin-bottom:4px' }, 'Sound & feedback'),
      toggleRow('Sound effects', 'Taps, placements and results', 'sound', (on) => {
        // Audio only ever starts from this explicit interaction.
        if (on) playCue('toggle');
      }),
      toggleRow('Music', 'Quiet ambient pad while you play', 'music', () => syncMusic()),
      toggleRow(
        'Haptics',
        hapticsSupported()
          ? 'Vibrate on placements and mistakes'
          : 'Not supported by this browser',
        'haptics'
      )
    )
  );

  /* ── appearance ── */
  screen.append(
    el('section', { class: 'card', style: 'margin-top:12px' },
      el('h2', { class: 't-label', style: 'margin-bottom:4px' }, 'Appearance'),
      themeRow(),
      toggleRow('Large text', 'Increase text size across the app', 'largeText')
    )
  );

  /* ── install hint on iOS ── */
  if (isIOS() && !isStandalone()) {
    screen.append(
      el('section', { class: 'card', style: 'margin-top:12px' },
        el('h2', { class: 't-label', style: 'margin-bottom:6px' }, 'Install'),
        el('p', { class: 't-sm' },
          'Tap the Share button in Safari, then “Add to Home Screen” to run MindGrid full screen and offline.')
      )
    );
  }

  /* ── data ── */
  screen.append(
    el('section', { class: 'card', style: 'margin-top:12px' },
      el('h2', { class: 't-label', style: 'margin-bottom:10px' }, 'Data'),
      el('p', { class: 't-sm', style: 'margin-bottom:12px' },
        'Statistics live only in this browser. Clearing site data removes them.'),
      el('button', {
        class: 'btn btn-danger btn-block',
        type: 'button',
        onclick: confirmReset,
      }, 'Reset statistics')
    )
  );

  screen.append(
    el('p', { class: 't-sm', style: 'text-align:center;margin-top:24px;color:var(--text-faint)' },
      'MindGrid · v2.0.0')
  );

  outlet.append(screen);
}

function confirmReset() {
  showModal({
    emoji: '⚠️',
    title: 'Reset statistics?',
    body: 'This permanently deletes every session, score and streak. Your settings are kept.',
    actions: [
      { label: 'Cancel', variant: 'soft', run: hideModal },
      {
        label: 'Reset',
        variant: 'danger',
        run: () => {
          resetStatistics();
          hideModal();
          toast('Statistics reset');
          navigate('/settings', { replace: true });
        },
      },
    ],
  });
}
