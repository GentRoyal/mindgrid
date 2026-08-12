# Legacy prototype

These are the original v1 files, kept for reference. Nothing here is built,
served, or imported by the current app.

| File | What it was |
|---|---|
| `mindgrid.html` | The entire v1 app — 1,360 lines of inline HTML/CSS/JS with all eight puzzles |
| `manifest.json` | v1 web manifest (`start_url` pointed at `mindgrid.html`) |
| `sw.js` | v1 service worker (cache-first for *everything*, including HTML) |
| `icon-192.png`, `icon-512.png` | v1 icons |

The v2 app lives in `src/` and builds to `dist/`. Statistics saved by v1 under
the `mg_stats` localStorage key are migrated automatically on first load — see
`src/core/store.ts`.

Safe to delete this folder; it is already in git history at commit `285f31d`.
