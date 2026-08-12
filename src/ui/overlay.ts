import { clear, el } from '../core/utils';

let host: HTMLElement;
let card: HTMLElement;
let onDismiss: (() => void) | null = null;

export interface ModalAction {
  label: string;
  variant?: 'primary' | 'soft' | 'ghost' | 'danger';
  run: () => void;
}

export interface ModalOptions {
  emoji?: string;
  title: string;
  body?: string | Node;
  actions: ModalAction[];
  /** Tapping the backdrop closes unless this is false. */
  dismissible?: boolean;
}

export function initOverlay(root: HTMLElement) {
  host = el('div', { class: 'overlay', role: 'dialog', 'aria-modal': 'true', hidden: 'true' });
  card = el('div', { class: 'modal' });
  host.append(card);
  host.addEventListener('click', (e) => {
    if (e.target === host && onDismiss) onDismiss();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && host.classList.contains('show') && onDismiss) onDismiss();
  });
  root.append(host);
}

export function showModal(opts: ModalOptions) {
  clear(card);
  if (opts.emoji) card.append(el('div', { class: 'modal-emoji' }, opts.emoji));
  card.append(el('h2', { class: 't-title' }, opts.title));
  if (opts.body) {
    card.append(
      typeof opts.body === 'string'
        ? el('p', { class: 't-body', style: 'margin-top:8px' }, opts.body)
        : opts.body
    );
  }

  const actions = el('div', { class: 'modal-actions' });
  for (const action of opts.actions) {
    actions.append(
      el(
        'button',
        {
          class: `btn btn-${action.variant ?? 'soft'}`,
          type: 'button',
          onclick: () => action.run(),
        },
        action.label
      )
    );
  }
  card.append(actions);

  onDismiss = opts.dismissible === false ? null : hideModal;
  host.removeAttribute('hidden');
  // Force a frame so the entry transition actually runs.
  requestAnimationFrame(() => host.classList.add('show'));
}

export function hideModal() {
  host.classList.remove('show');
  onDismiss = null;
  setTimeout(() => {
    if (!host.classList.contains('show')) host.setAttribute('hidden', 'true');
  }, 200);
}

/* ── toast ───────────────────────────────────────────────────── */

let toastNode: HTMLElement | null = null;
let toastTimer: number | null = null;

export function toast(message: string, ms = 2000) {
  if (!toastNode) {
    toastNode = el('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.append(toastNode);
  }
  toastNode.textContent = message;
  toastNode.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastNode?.classList.remove('show'), ms);
}
