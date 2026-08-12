export interface RouteMatch {
  path: string;
  params: Record<string, string>;
}

export type RouteRender = (
  outlet: HTMLElement,
  match: RouteMatch
) => void | (() => void);

interface Route {
  pattern: string;
  render: RouteRender;
}

const routes: Route[] = [];
let outlet: HTMLElement;
let cleanup: (() => void) | null = null;
let current = '';

const subscribers = new Set<(path: string) => void>();

/** Deploy-path prefix, taken from <base href>. Lets the app live in a subdirectory. */
export const base = (() => {
  const href = document.querySelector('base')?.getAttribute('href') ?? '/';
  return href.endsWith('/') ? href.slice(0, -1) : href;
})();

const stripBase = (p: string) =>
  base && p.startsWith(base) ? p.slice(base.length) || '/' : p;

export const href = (path: string) => `${base}${path}`;

export function addRoute(pattern: string, render: RouteRender) {
  routes.push({ pattern, render });
}

function match(path: string): { route: Route; params: Record<string, string> } | null {
  for (const route of routes) {
    const pp = route.pattern.split('/').filter(Boolean);
    const ap = path.split('/').filter(Boolean);
    if (pp.length !== ap.length) continue;

    const params: Record<string, string> = {};
    let ok = true;
    for (let i = 0; i < pp.length; i++) {
      if (pp[i].startsWith(':')) params[pp[i].slice(1)] = decodeURIComponent(ap[i]);
      else if (pp[i] !== ap[i]) { ok = false; break; }
    }
    if (ok) return { route, params };
  }
  return null;
}

function render(path: string) {
  const found = match(path) ?? match('/');
  if (!found) return;

  cleanup?.();
  cleanup = null;
  outlet.replaceChildren();

  current = path;
  const result = found.route.render(outlet, { path, params: found.params });
  if (typeof result === 'function') cleanup = result;

  for (const fn of subscribers) fn(path);
}

export function navigate(path: string, opts: { replace?: boolean } = {}) {
  const full = href(path);
  if (path === current && !opts.replace) return;
  if (opts.replace) history.replaceState({}, '', full);
  else history.pushState({}, '', full);
  render(path);
  // A route change should always land at the top of the new screen.
  window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
}

export const getPath = () => current;

export function onNavigate(fn: (path: string) => void): () => void {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

export function startRouter(mount: HTMLElement) {
  outlet = mount;

  window.addEventListener('popstate', () => render(stripBase(location.pathname)));

  // Intercept in-app links so navigation never round-trips to the network.
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement)?.closest?.('a');
    if (!a) return;
    const url = a.getAttribute('href');
    if (!url || a.target === '_blank' || url.startsWith('http') || url.startsWith('#')) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(stripBase(url));
  });

  render(stripBase(location.pathname));
}
