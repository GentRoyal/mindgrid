import { getPath, href, onNavigate } from '../core/router';
import { el, svgIcon } from '../core/utils';

const ITEMS = [
  { path: '/', label: 'Home', icon: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/>' },
  { path: '/games', label: 'Games', icon: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>' },
  { path: '/stats', label: 'Stats', icon: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>' },
  { path: '/settings', label: 'Settings', icon: '<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4a1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15a1.7 1.7 0 0 0-1.6-1H1a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 3 8.6a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 8.6 3 1.7 1.7 0 0 0 10 1.4V1a2 2 0 1 1 4 0v.1A1.7 1.7 0 0 0 15.4 3a1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1A1.7 1.7 0 0 0 21.6 9H22a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>' },
];

/** Highlight the tab owning the current route (/play/x belongs to Games). */
function activeFor(path: string): string {
  if (path.startsWith('/play')) return '/games';
  if (path.startsWith('/games')) return '/games';
  if (path.startsWith('/stats')) return '/stats';
  if (path.startsWith('/settings')) return '/settings';
  return '/';
}

function link(item: (typeof ITEMS)[number], withLabel: boolean) {
  const a = el('a', { href: href(item.path), 'data-path': item.path });
  a.append(svgIcon(item.icon));
  if (withLabel) a.append(el('span', {}, item.label));
  return a;
}

export function mountNav(root: HTMLElement) {
  const bottom = el('nav', { class: 'bottom-nav', 'aria-label': 'Primary' });
  const top = el('nav', { class: 'top-nav', 'aria-label': 'Primary' });
  top.append(el('span', { class: 'brand' }, 'MindGrid'));

  for (const item of ITEMS) {
    bottom.append(link(item, true));
    top.append(link(item, true));
  }
  root.append(top, bottom);

  const sync = (path: string) => {
    const active = activeFor(path);
    root.querySelectorAll<HTMLAnchorElement>('nav a[data-path]').forEach((a) => {
      if (a.dataset.path === active) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  };

  onNavigate(sync);
  sync(getPath());
}
