// Framework-free request handler shared by server.js (local) and api/index.js (Vercel).

import { gzipSync } from 'node:zlib';
import { loadCatalog, paginate, Catalog } from './catalog.js';
import { homePage, categoryPage, tagPage, tagsIndexPage, searchPage, favoritesPage, gamePage, notFoundPage } from './render.js';

const PER_PAGE = 48;
const HTML_CACHE = 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400';
const API_CACHE = 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400';
const SHELVES = [
  { title: '🏎 Racing & driving', match: /racing|driving|car/i },
  { title: '🧩 Puzzle challenge', match: /puzz/i },
  { title: '⚡ Action & adventure', match: /action|adventure/i },
  { title: '👥 Multiplayer fun', match: /multiplayer|2 player|\.io/i },
  { title: '🏆 Sports', match: /sport|soccer|football|basketball/i },
];

function originOf(req) {
  if (process.env.SITE_ORIGIN) return process.env.SITE_ORIGIN.replace(/\/$/, '');
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0];
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  return `${proto}://${host}`;
}

function send(req, res, status, body, type, cache) {
  const headers = { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Vary': 'Accept-Encoding' };
  if (cache) headers['Cache-Control'] = cache;
  let payload = Buffer.from(body);
  if (payload.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    headers['Content-Encoding'] = 'gzip';
    payload = gzipSync(payload);
  }
  res.writeHead(status, headers);
  res.end(req.method === 'HEAD' ? undefined : payload);
}

const html = (req, res, body, status = 200, cache = HTML_CACHE) => send(req, res, status, body, 'text/html; charset=utf-8', cache);
const json = (req, res, data, status = 200, cache = API_CACHE) => send(req, res, status, JSON.stringify(data), 'application/json; charset=utf-8', cache);

function redirect(res, location, status = 301) {
  res.writeHead(status, { Location: location, 'Cache-Control': status === 301 ? HTML_CACHE : 'no-store' });
  res.end();
}

function shelvesFor(catalog) {
  const used = new Set();
  const shelves = [];
  for (const def of SHELVES) {
    const cat = catalog.categories.find(c => def.match.test(c.name));
    const games = catalog.games.filter(g => def.match.test(g.category) && !used.has(g.id)).slice(0, 10);
    if (games.length < 4) continue;
    for (const g of games) used.add(g.id);
    shelves.push({ title: def.title, games, href: cat ? `/category/${cat.slug}` : '' });
  }
  return shelves;
}

function sitemap(catalog) {
  const urls = [
    { loc: '/', priority: '1.0', changefreq: 'daily' },
    ...catalog.categories.map(c => ({ loc: `/category/${c.slug}`, priority: '0.8', changefreq: 'daily' })),
    { loc: '/tags', priority: '0.5', changefreq: 'weekly' },
    ...catalog.tags.filter(t => t.count >= 3).map(t => ({ loc: `/tag/${t.slug}`, priority: '0.6', changefreq: 'weekly' })),
    ...catalog.games.map(g => ({ loc: `/game/${g.slug}`, priority: '0.6', changefreq: 'weekly' })),
  ];
  const lastmod = new Date(catalog.updated).toISOString().slice(0, 10);
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u => `<url><loc>${catalog.origin}${u.loc}</loc><lastmod>${lastmod}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`).join('')}</urlset>`;
}

export function createHandler({ catalog: provided } = {}) {
  return async function handler(req, res) {
    try {
      const catalog = provided || loadCatalog();
      catalog.origin = originOf(req);
      const url = new URL(req.url, catalog.origin);
      const path = url.pathname.replace(/\/+$/, '') || '/';

      if (path === '/health') return send(req, res, 200, 'ok', 'text/plain', 'no-store');

      if (path === '/') {
        const page = paginate(catalog.games, url.searchParams.get('page'), PER_PAGE);
        return html(req, res, homePage({ catalog, newest: catalog.games, shelves: shelvesFor(catalog), page }));
      }

      if (path === '/random') {
        const g = catalog.random();
        return g ? redirect(res, `/game/${g.slug}`, 302) : redirect(res, '/', 302);
      }

      if (path === '/favorites') return html(req, res, favoritesPage({ catalog }));

      if (path === '/search') {
        const query = (url.searchParams.get('q') || '').slice(0, 80);
        if (!query.trim()) return redirect(res, '/', 302);
        return html(req, res, searchPage({ catalog, query, results: catalog.search(query) }), 200, 'no-store');
      }

      if (path.startsWith('/game/')) {
        const key = decodeURIComponent(path.slice(6));
        const game = catalog.get(key);
        if (!game) return html(req, res, notFoundPage({ catalog, suggestions: catalog.games.slice(0, 12) }), 404, 'no-store');
        if (key !== game.slug) return redirect(res, `/game/${game.slug}`);
        const related = catalog.related(game, 12);
        const skip = new Set([game.id, ...related.map(g => g.id)]);
        const moreInCategory = catalog.inCategory(game.categorySlug).filter(g => !skip.has(g.id)).slice(0, 10);
        return html(req, res, gamePage({ catalog, game, related, moreInCategory, newest: catalog.games.filter(g => !skip.has(g.id)).slice(0, 10) }));
      }

      if (path === '/tags') return html(req, res, tagsIndexPage({ catalog }));

      if (path.startsWith('/tag/')) {
        const tag = catalog.tag(path.slice(5));
        if (!tag) return html(req, res, notFoundPage({ catalog, suggestions: catalog.games.slice(0, 12) }), 404, 'no-store');
        const page = paginate(catalog.inTag(tag.slug), url.searchParams.get('page'), PER_PAGE);
        return html(req, res, tagPage({ catalog, tag, page }));
      }

      if (path.startsWith('/category/')) {
        const category = catalog.category(path.slice(10));
        if (!category) return html(req, res, notFoundPage({ catalog, suggestions: catalog.games.slice(0, 12) }), 404, 'no-store');
        const games = catalog.inCategory(category.slug);
        const page = paginate(games, url.searchParams.get('page'), PER_PAGE);
        return html(req, res, categoryPage({ catalog, category, page, games }));
      }

      if (path === '/api/games') {
        const q = url.searchParams.get('q');
        const cat = url.searchParams.get('category');
        const ids = url.searchParams.get('ids');
        let list = catalog.games;
        if (ids) list = ids.split(',').map(id => catalog.get(id.trim())).filter(Boolean);
        else if (q) list = catalog.search(q);
        else if (cat) list = catalog.inCategory(cat);
        const limit = Math.min(100, Number(url.searchParams.get('limit')) || PER_PAGE);
        const page = paginate(list, url.searchParams.get('page'), limit);
        return json(req, res, { ...page, items: page.items.map(Catalog.summary), updated: catalog.updated }, 200, ids ? 'no-store' : API_CACHE);
      }

      if (path.startsWith('/api/game/')) {
        const game = catalog.get(decodeURIComponent(path.slice(10)));
        if (!game) return json(req, res, { error: 'Not found' }, 404, 'no-store');
        return json(req, res, { ...game, related: catalog.related(game, 12).map(Catalog.summary) });
      }

      if (path === '/api/categories') return json(req, res, { categories: catalog.categories });

      if (path === '/sitemap.xml') return send(req, res, 200, sitemap(catalog), 'application/xml; charset=utf-8', HTML_CACHE);

      if (path === '/robots.txt') return send(req, res, 200, `User-agent: *\nAllow: /\nDisallow: /search\nDisallow: /favorites\nDisallow: /random\nDisallow: /api/\nSitemap: ${catalog.origin}/sitemap.xml\n`, 'text/plain; charset=utf-8', HTML_CACHE);

      if (path === '/manifest.webmanifest') return send(req, res, 200, JSON.stringify({ name: 'PlayZone', short_name: 'PlayZone', start_url: '/', display: 'standalone', background_color: '#0b0a1a', theme_color: '#0b0a1a', description: 'Free browser games, instantly.', icons: [{ src: 'data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 100 100\'%3E%3Ctext y=\'.9em\' font-size=\'90\'%3E🎮%3C/text%3E%3C/svg%3E', sizes: 'any', type: 'image/svg+xml' }] }), 'application/manifest+json', HTML_CACHE);

      return html(req, res, notFoundPage({ catalog, suggestions: catalog.games.slice(0, 12) }), 404, 'no-store');
    } catch (error) {
      console.error(error);
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Server error');
    }
  };
}
