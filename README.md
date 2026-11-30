# PlayZone

Live: https://websity.tech

Free browser-games portal. Every page is rendered on the server from a committed
snapshot of the GameMonetize catalog, so the site is fast, indexable and never
depends on the feed being up at request time.

## Run locally

Node 20 or newer, no dependencies.

```bash
npm run build   # refresh data/catalog.json from the feed (optional, a snapshot is committed)
npm start       # http://localhost:3000
npm test
```

## How it works

- `scripts/build-catalog.js` fetches `gamemonetize.com/feed.php` page by page with retries,
  merges new games with the previous snapshot, and writes `data/catalog.json`.
  If the feed is empty or down the previous snapshot is kept.
- `src/catalog.js` loads the snapshot once per process: slugs, categories, search, related games.
- `src/render.js` renders home, category, search, favorites and game pages with
  canonical URLs, Open Graph tags and JSON-LD.
- `src/app.js` is the request handler; `server.js` wraps it in a plain Node HTTP server.
  Vercel runs the same `server.js` through its Node backend preset.
- `public/app.js` only adds favorites, recently played, share and fullscreen on top.
- `.github/workflows/refresh-catalog.yml` refreshes the snapshot daily and commits it.

## Routes

| Path | Purpose |
| --- | --- |
| `/` and `/?page=N` | Newest games with discovery shelves |
| `/game/<slug>` | Game page; old `/game/<id>` links redirect |
| `/category/<slug>` | Category listing with pagination |
| `/tags`, `/tag/<slug>` | Tag index and tag listings with pagination |
| `/search?q=` | Search by title, tags and category |
| `/favorites`, `/random` | Favorites (localStorage) and a random game |
| `/api/games`, `/api/game/<slug>`, `/api/categories` | JSON |
| `/sitemap.xml`, `/robots.txt`, `/manifest.webmanifest` | SEO and PWA |

## Deploy on Vercel

Production is deployed by Vercel's Git integration from the mirror repository
`alisalah101/https-github.com-Ringoos-playzone`, which `.github/workflows/mirror.yml`
syncs from this repo every 15 minutes (or on demand). Push here; the mirror deploys.

Alternative without the mirror:

Import the GitHub repo in Vercel, or run `npx vercel --prod`. The Vercel build only
runs the tests; the snapshot is refreshed by the GitHub workflow. Set `SITE_ORIGIN` (`https://websity.tech`)
so canonical URLs and the sitemap use the public domain.

Environment variables: `GAME_FEED_URL`, `CATALOG_PAGES` (default 40, 100 games each),
`CATALOG_MAX_GAMES` (default 8000), `BLOCKED_GAME_IDS` (comma separated), `SITE_ORIGIN`,
`GOOGLE_SITE_VERIFICATION` (renders the Search Console meta tag).

## Notes

Games are provided by GameMonetize and carry their own ads. Load them only on a
domain approved according to the publisher terms. No extra ad scripts are included.
