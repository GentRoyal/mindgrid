import { el } from '../core/utils';

const DISMISS_KEY = 'mindgrid.installDismissed';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
let banner: HTMLElement | null = null;

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as any).standalone === true;

export const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  // iPadOS 13+ reports as a Mac, so fall back to touch support.
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const dismissed = () => {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
};

function remove() {
  banner?.remove();
  banner = null;
}

function dismiss() {
  try {
    localStorage.setItem(DISMISS_KEY, '1');
  } catch { /* private mode */ }
  remove();
}

function show(body: string, action?: { label: string; run: () => void }) {
  if (banner || dismissed() || isStandalone()) return;
  banner = el(
    'div',
    { class: 'install-banner', role: 'region', 'aria-label': 'Install MindGrid' },
    el('div', { class: 'grow' },
      el('div', { class: 't-h2' }, 'Install MindGrid'),
      el('div', { class: 't-sm' }, body)
    ),
    el('div', { class: 'row' },
      el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: dismiss }, 'Later'),
      action &&
        el('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: action.run }, action.label)
    )
  );
  document.body.append(banner);
}

export function initInstallPrompt() {
  if (isStandalone()) return;

  // Chromium: capture the event and offer a real one-tap install.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    show('Add it to your home screen for offline play.', {
      label: 'Install',
      run: async () => {
        if (!deferred) return;
        void deferred.prompt();
        await deferred.userChoice;
        deferred = null;
        remove();
      },
    });
  });

  window.addEventListener('appinstalled', remove);

  // iOS Safari has no install event, so explain the Share-sheet route instead.
  if (isIOS()) {
    setTimeout(() => show('Tap Share, then “Add to Home Screen”.'), 2500);
  }
}
