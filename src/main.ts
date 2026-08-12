import './styles/app.css';

import { addRoute, base, startRouter } from './core/router';
import { initSettings } from './core/settings';
import { initAudio } from './core/sound';
import { el } from './core/utils';
import { gamesRoute } from './routes/games';
import { homeRoute } from './routes/home';
import { playRoute } from './routes/play';
import { settingsRoute } from './routes/settings';
import { statsRoute } from './routes/stats';
import { initInstallPrompt } from './ui/install';
import { mountNav } from './ui/nav';
import { initOverlay } from './ui/overlay';

const app = document.getElementById('app')!;
const outlet = el('main', { id: 'outlet' });
app.append(outlet);

initSettings();
initAudio();
initOverlay(document.body);

addRoute('/', homeRoute);
addRoute('/games', gamesRoute);
addRoute('/play/:game', playRoute);
addRoute('/stats', statsRoute);
addRoute('/settings', settingsRoute);

mountNav(app);
startRouter(outlet);
initInstallPrompt();

// Remove the pre-hydration splash once the first route has painted.
document.getElementById('boot')?.remove();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${base}/sw.js`, { scope: `${base}/` }).catch(() => {
      /* Offline support is optional; the app works without it. */
    });
  });
}
