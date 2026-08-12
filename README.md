# MindGrid

**Train memory, focus, and pattern recognition.**

Eight logic puzzles — Sudoku, Killer Sudoku, Tango, Queens, Nonogram, Futoshiki,
Kakuro and Nurikabe — as a mobile-first, installable, offline-capable PWA built
for iPhone Safari.

No accounts, no network calls, no tracking. Everything lives in `localStorage`.

---

## Quick start

```bash
npm install
npm run build
npm start
```

Then open <http://localhost:3000>.

| Script | What it does |
| --- | --- |
| `npm run dev` | Rebuild on change and serve (`localhost:3000`) |
| `npm run build` | Production bundle into `dist/` |
| `npm start` | Serve `dist/` on `0.0.0.0:3000` (set `PORT` to change) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run icons` | Regenerate every PWA icon from `scripts/make-icons.mjs` |
| `npm run clean` | Delete `dist/` |

---

## Testing on an iPhone

The dev server binds to `0.0.0.0`, so any device on the same Wi-Fi can reach it.

**1. Build and start the server on your computer:**

```bash
npm install
npm run build
npm start
```

`npm start` prints the addresses it is reachable on, listing real network
interfaces first and flagging virtual ones (WSL, Docker, VMware) that a phone
cannot reach:

```text
  MindGrid is running

  Local:      http://localhost:3000
  On device:  http://192.168.1.42:3000   (WiFi)
```

If you need to find the address yourself:

```bash
# macOS
ipconfig getifaddr en0

# Linux
hostname -I | awk '{print $1}'

# Windows (PowerShell)
(Get-NetIPAddress -AddressFamily IPv4 -InterfaceAlias 'Wi-Fi').IPAddress
```

**2. On the iPhone**, connected to the *same* Wi-Fi network, open **Safari** and
go to the `On device:` URL — for example `http://192.168.1.42:3000`.

> If it does not load, your firewall is likely blocking the port. On Windows:
> `netsh advfirewall firewall add rule name="MindGrid" dir=in action=allow protocol=TCP localport=3000`

**3. Install it to the Home Screen:**

1. Tap the **Share** button (the square with an arrow, in the Safari toolbar).
2. Scroll down and tap **Add to Home Screen**.
3. Tap **Add**.

MindGrid now launches full screen with no Safari chrome, respects the notch and
home indicator, and works with Wi-Fi off.

### Service workers and HTTPS

Safari allows service workers on `http://localhost` but **not** on a plain-HTTP
LAN address. Over `http://192.168.x.x` the app still installs and runs — you just
won't get offline caching. To test offline on-device, serve over HTTPS with a
tunnel:

```bash
npx localtunnel --port 3000
# or
ngrok http 3000
```

Open the resulting `https://…` URL in Safari and install from there.

---

## Project layout

```text
mindgrid/
├── package.json            esbuild + typescript, no runtime dependencies
├── tsconfig.json
├── scripts/
│   ├── build.mjs           bundle, hash, copy, stamp the service worker
│   ├── serve.mjs           zero-dependency static server with SPA fallback
│   └── make-icons.mjs      generates every PNG icon from code
├── public/
│   ├── index.html          app shell (iOS meta, inline boot styles)
│   ├── manifest.webmanifest
│   ├── sw.js               precache template — %CACHE_VERSION% / %PRECACHE%
│   └── icons/              generated, do not hand-edit
├── src/
│   ├── main.ts             entry: settings, audio, routes, nav, SW
│   ├── core/
│   │   ├── types.ts        MindGridStats schema + defaults
│   │   ├── store.ts        versioned persistence, migrations, sessions
│   │   ├── settings.ts     theme/text application, system-theme watching
│   │   ├── sound.ts        WebAudio cues + ambient pad (off by default)
│   │   ├── haptics.ts      Vibration API wrapper
│   │   ├── timer.ts        wall-clock timer that pauses on backgrounding
│   │   ├── router.ts       History API SPA router
│   │   └── utils.ts        DOM factory, formatting, grid helpers
│   ├── games/
│   │   ├── types.ts        GameDef / GameHost / GameController + scoring
│   │   ├── board.ts        fluid grid + keypad + tool builders
│   │   ├── sudokuCore.ts   shared solver, uniqueness check, carver
│   │   ├── index.ts        registry
│   │   └── {sudoku,killer,tango,queens,nonogram,futoshiki,kakuro,nurikabe}.ts
│   ├── routes/             home, games, play, stats, settings
│   ├── ui/                 nav, charts, overlay/toast, install prompt
│   └── styles/app.css      the whole design system
└── legacy/                 the original v1 prototype, for reference only
```

---

## Data

Everything persists under one versioned key, `mindgrid.state`:

```ts
type MindGridStats = {
  version: 1;
  totalGames: number;
  totalPlayTime: number;
  currentStreak: number;      // consecutive calendar days played
  longestStreak: number;
  lastPlayedDay: string | null;
  games: Record<string, GameStats>;
  sessions: Session[];        // capped at the most recent 300
  settings: Settings;
};
```

To change the shape later: bump `SCHEMA_VERSION` in `src/core/types.ts` and append
a function to the `migrations` array in `src/core/store.ts`. Index `n` upgrades
version `n` to `n + 1`, and they run in sequence, so old installs catch up no
matter how far behind they are. `migrations[0]` already converts the v1 prototype's
`mg_stats` key.

`normalize()` runs after every migration and coerces missing or corrupt fields
back to defaults, so hand-edited or partially-written storage cannot crash the app.

---

## Deploying

`vercel.json` configures a Vercel deploy from the repository root:

- **Build** `npm run typecheck && npm run build` → `dist/`
- **SPA fallback** — `/(.*)` rewrites to `/index.html`. Vercel checks the
  filesystem *before* applying rewrites, so `/assets/*`, `/sw.js`, `/icons/*`
  and `/manifest.webmanifest` are still served as real files; only unmatched
  paths like `/stats` fall through to the shell.
- **Caching** — `/assets/*` is immutable for a year (filenames are
  content-hashed), while `/sw.js` and the manifest must always revalidate.
  A long-lived cache on `sw.js` would pin a broken worker for that duration.

Import the repo at <https://vercel.com/new> and accept the detected settings,
or run `vercel --prod` from the project root.

Vercel serves from the domain root, which is what the app expects, so no path
changes are needed.

### Hosting under a subdirectory

To host at, say, `example.com/mindgrid/` instead, change three things and rebuild:

1. `public/index.html` — `<base href="/mindgrid/">`
2. `public/manifest.webmanifest` — `"id"`, `"start_url"`, `"scope"`, and every
   icon `src`
3. `public/sw.js` — `const SHELL = '/mindgrid/index.html'`

The router reads `<base href>` at startup, so links and route matching follow
automatically.

---

## Browser support

Chromium, Safari 14+, and Firefox. The build targets `es2020` + `safari14`.

Two capabilities degrade rather than break: the Vibration API does not exist in
iOS Safari, so the Haptics toggle is inert there (it is labelled as such in
Settings), and `beforeinstallprompt` is Chromium-only, so iOS gets a
Share-sheet instruction banner instead of a one-tap install button.
