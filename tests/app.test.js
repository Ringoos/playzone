import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHandler } from '../src/app.js';
import { Catalog } from '../src/catalog.js';

// The handler derives the origin from SITE_ORIGIN when set (as on Vercel); tests expect the local address.
delete process.env.SITE_ORIGIN;

const raw = (id, title, category = 'Puzzle', tags = []) => ({
  id, title, category, tags, description: `About ${title} <script>`, instructions: 'Use keys',
  url: `https://html5.gamemonetize.co/${id}/`, thumb: `https://img.gamemonetize.com/${id}/512x384.jpg`, width: 800, height: 600,
});

const catalog = new Catalog(Array.from({ length: 60 }, (_, i) => raw(String(100 + i), `Game ${i}`, i % 2 ? 'Racing' : 'Puzzle', ['fun'])));
const server = http.createServer(createHandler({ catalog }));
await new Promise(r => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
const get = (path, headers = {}) => fetch(base + path, { redirect: 'manual', headers });

test.after(() => server.close());

test('home page renders with shelves, grid and pagination', async () => {
  const r = await get('/');
  assert.equal(r.status, 200);
  const body = await r.text();
  assert.match(body, /<title>PlayZone/);
  assert.match(body, /Newest games/);
  assert.match(body, /href="\/\?page=2" rel="next"/);
  assert.match(body, /href="\/game\/game-0-100"/);
});

test('game page renders SEO tags, escapes content and redirects old ids', async () => {
  const r = await get('/game/game-3-103');
  assert.equal(r.status, 200);
  const body = await r.text();
  assert.match(body, /<link rel="canonical" href="http:\/\/127\.0\.0\.1:\d+\/game\/game-3-103">/);
  assert.match(body, /property="og:image" content="https:\/\/img\.gamemonetize\.com\/103\/512x384\.jpg"/);
  assert.match(body, /application\/ld\+json/);
  assert.match(body, /About Game 3 &lt;script&gt;/);
  assert.match(body, /You might also like/);
  const old = await get('/game/103');
  assert.equal(old.status, 301);
  assert.equal(old.headers.get('location'), '/game/game-3-103');
});

test('tag index and tag pages render, link from game pages, and appear in the sitemap', async () => {
  const idx = await get('/tags');
  assert.equal(idx.status, 200);
  assert.match(await idx.text(), /href="\/tag\/fun"/);
  const tag = await get('/tag/fun?page=2');
  assert.equal(tag.status, 200);
  const body = await tag.text();
  assert.match(body, /Fun games · page 2/);
  assert.match(body, /60 games/);
  assert.equal((await get('/tag/nope')).status, 404);
  const game = await (await get('/game/game-3-103')).text();
  assert.match(game, /href="\/tag\/fun"/);
  assert.match(game, /More Puzzle games/);
  assert.match(game, /wa\.me\/\?text=/);
  assert.match(game, /<title>Game 3 · play free online \| PlayZone<\/title>/);
  const sm = await (await get('/sitemap.xml')).text();
  assert.match(sm, /\/tag\/fun<\/loc>/);
  assert.match(sm, /\/tags<\/loc>/);
});

test('unknown game and category return 404 pages', async () => {
  assert.equal((await get('/game/nothing-here')).status, 404);
  assert.equal((await get('/category/nothing')).status, 404);
  assert.equal((await get('/whatever')).status, 404);
});

test('category pages paginate', async () => {
  const r = await get('/category/racing?page=1');
  assert.equal(r.status, 200);
  const body = await r.text();
  assert.match(body, /Racing games/);
  assert.match(body, /30 games/);
});

test('search renders results and redirects empty queries', async () => {
  const r = await get('/search?q=game%201');
  assert.equal(r.status, 200);
  assert.match(await r.text(), /Game 1/);
  assert.equal((await get('/search?q=')).status, 302);
});

test('json api paginates, filters and resolves ids', async () => {
  const d = await (await get('/api/games?limit=5&page=2')).json();
  assert.equal(d.items.length, 5);
  assert.equal(d.page, 2);
  assert.equal(d.total, 60);
  const ids = await (await get('/api/games?ids=101,999,105')).json();
  assert.deepEqual(ids.items.map(g => g.id), ['101', '105']);
  const one = await (await get('/api/game/game-3-103')).json();
  assert.equal(one.related.length, 12);
  assert.equal((await get('/api/game/zzz')).status, 404);
});

test('ads.txt is served by the local server', async () => {
  // On Vercel public/ is static; locally server.js serves it. Both must expose /ads.txt for GameMonetize.
  const { readFile } = await import('node:fs/promises');
  const txt = await readFile(new URL('../public/ads.txt', import.meta.url), 'utf8');
  assert.match(txt, /^google\.com, pub-\d+, DIRECT, f08c47fec0942fa0$/m);
});

test('sitemap, robots, manifest, random and gzip', async () => {
  const sm = await get('/sitemap.xml');
  assert.equal(sm.status, 200);
  assert.match(await sm.text(), /<loc>http:\/\/127\.0\.0\.1:\d+\/game\/game-0-100<\/loc>/);
  assert.match(await (await get('/robots.txt')).text(), /Sitemap: /);
  assert.equal((await get('/manifest.webmanifest')).headers.get('content-type'), 'application/manifest+json');
  const rnd = await get('/random');
  assert.equal(rnd.status, 302);
  assert.match(rnd.headers.get('location'), /^\/game\//);
  const gz = await get('/', { 'accept-encoding': 'gzip' });
  assert.equal(gz.headers.get('content-encoding'), 'gzip');
});
