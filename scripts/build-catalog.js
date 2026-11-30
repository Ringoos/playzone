#!/usr/bin/env node
// Refresh data/catalog.json from the GameMonetize feed.
// Keeps the previous snapshot when the feed is unavailable, so a bad feed day
// never produces an empty site. Newly seen games go first; older ones are kept
// (up to MAX_GAMES) so the catalog only grows.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fetchCatalog } from '../src/feed.js';
import { normalize } from '../src/catalog.js';

const SNAPSHOT = new URL('../data/catalog.json', import.meta.url);
const PAGES = Number(process.env.CATALOG_PAGES || 40);
const MAX_GAMES = Number(process.env.CATALOG_MAX_GAMES || 8000);
const MIN_FRESH = Number(process.env.CATALOG_MIN_FRESH || 100);

async function readSnapshot() {
  try {
    return JSON.parse(await readFile(SNAPSHOT, 'utf8'));
  } catch {
    return { games: [], updated: 0 };
  }
}

const previous = await readSnapshot();
console.log(`Previous snapshot: ${previous.games.length} games`);

const fetched = await fetchCatalog({
  pages: PAGES,
  feedUrl: process.env.GAME_FEED_URL || undefined,
  log: message => console.warn('  ' + message),
});
console.log(`Fetched ${fetched.length} games from the feed`);

if (fetched.length < MIN_FRESH) {
  if (!previous.games.length) {
    console.error('Feed unavailable and no previous snapshot exists.');
    process.exit(1);
  }
  console.warn(`Feed returned fewer than ${MIN_FRESH} games; keeping the previous snapshot.`);
  process.exit(0);
}

const fresh = normalize(fetched);
const seen = new Set(fresh.map(g => g.id));
const kept = previous.games.filter(g => !seen.has(String(g.id)));
const games = [...fresh, ...kept].slice(0, MAX_GAMES).map(({ slug, categorySlug, ...g }) => g);

await mkdir(new URL('../data/', import.meta.url), { recursive: true });
await writeFile(SNAPSHOT, JSON.stringify({ updated: Date.now(), source: 'gamemonetize', games }));
console.log(`Wrote ${games.length} games (${fresh.length} fresh, ${kept.length} kept) to data/catalog.json`);
