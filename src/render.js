// Server-side HTML rendering. Every page is complete without JavaScript;
// public/app.js only adds favorites, recent games and load-more.

const SITE = 'PlayZone';
const ASSET_VERSION = '4'; // bump when public/app.js or style.css change
import { slugify } from './catalog.js';
const DESCRIPTION = 'Play thousands of free browser games instantly. No downloads, no sign-up.';
const ICONS = { all: '🎮', action: '⚡', adventure: '🧭', puzzle: '🧩', puzzles: '🧩', racing: '🏎️', sports: '🏆', arcade: '👾', girls: '✨', shooting: '🎯', io: '🌐', '2-player': '👥', '3d': '🧊', clicker: '👆', hypercasual: '🍬', multiplayer: '👥', cooking: '🍳', soccer: '⚽', boys: '🚀', bejeweled: '💎', baby: '🍼', ai: '🤖', strategy: '♟️', cards: '🃏', casual: '🎈', educational: '📚', fighting: '🥊', driving: '🚗', mahjong: '🀄', others: '🎲', other: '🎲' };

export function h(text) {
  return String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function icon(slug) {
  return ICONS[slug] || ICONS[slug.replace(/s$/, '')] || '🎲';
}

function truncate(text, max = 160) {
  const clean = String(text).replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : clean.slice(0, max - 1).trimEnd() + '…';
}

export function tile(g, { eager = false } = {}) {
  return `<article class="tile" data-cat="${h(g.categorySlug)}"><a href="/game/${h(g.slug)}"><img src="${h(g.thumb)}" alt="" width="512" height="384" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"><strong>${h(g.title)}</strong><small class="tag">${h(g.category)}</small></a><button class="fav" data-id="${h(g.id)}" aria-label="Add ${h(g.title)} to favorites">♡</button></article>`;
}

export function grid(games) {
  return `<div class="grid">${games.map(g => tile(g)).join('')}</div>`;
}

export function shelf(title, games, href) {
  if (!games.length) return '';
  const link = href ? `<a class="seeall" href="${h(href)}">See all →</a>` : '';
  return `<section class="shelf"><div class="heading"><h2>${h(title)}</h2>${link}</div><div class="shelfrow">${games.map(g => `<a class="feature" data-cat="${h(g.categorySlug)}" href="/game/${h(g.slug)}"><img src="${h(g.thumb)}" alt="" loading="lazy" decoding="async" width="512" height="384"><strong>${h(g.title)}</strong></a>`).join('')}</div></section>`;
}

export function tagCloud(tags, limit = 40) {
  if (!tags.length) return '';
  return `<ul class="tags cloud">${tags.slice(0, limit).map(t => `<li><a href="/tag/${h(t.slug)}">${h(t.name)} <span>${t.count}</span></a></li>`).join('')}</ul>`;
}

export function pagination(base, page, pages) {
  if (pages <= 1) return '';
  const link = (p, label, rel) => `<a href="${h(base)}${p > 1 ? `?page=${p}` : ''}"${rel ? ` rel="${rel}"` : ''}>${label}</a>`;
  const span = `<span>Page ${page} of ${pages}</span>`;
  return `<nav class="pagination" aria-label="Pagination">${page > 1 ? link(page - 1, '← Previous', 'prev') : '<span></span>'}${span}${page < pages ? link(page + 1, 'Next →', 'next') : '<span></span>'}</nav>`;
}

export function layout({ title, description = DESCRIPTION, canonical, image, body, categories, active = '', jsonLd, robots, origin = '' }) {
  const fullTitle = title ? `${title} | ${SITE}` : `${SITE} — Free browser games`;
  const nav = [{ name: 'All games', slug: '', href: '/' }, ...categories.map(c => ({ name: c.name, slug: c.slug, href: `/category/${c.slug}` }))]
    .map(c => `<a href="${h(c.href)}" data-cat="${h(c.slug || 'all')}"${c.slug === active ? ' class="active" aria-current="page"' : ''}><span class="ico">${icon(c.slug || 'all')}</span>${h(c.name)}</a>`)
    .join('');
  const meta = [
    `<meta property="og:site_name" content="${SITE}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${h(fullTitle)}">`,
    `<meta property="og:description" content="${h(description)}">`,
    canonical ? `<link rel="canonical" href="${h(origin + canonical)}"><meta property="og:url" content="${h(origin + canonical)}">` : '',
    image ? `<meta property="og:image" content="${h(image)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${h(image)}">` : '<meta name="twitter:card" content="summary">',
    robots ? `<meta name="robots" content="${h(robots)}">` : '',
    process.env.GOOGLE_SITE_VERIFICATION ? `<meta name="google-site-verification" content="${h(process.env.GOOGLE_SITE_VERIFICATION)}">` : '',
    jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : '',
  ].join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${h(fullTitle)}</title><meta name="description" content="${h(description)}"><meta name="theme-color" content="#0b0a1a"><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ctext y='.9em' font-size='90'%3E🎮%3C/text%3E%3C/svg%3E"><link rel="manifest" href="/manifest.webmanifest"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Nunito:wght@600;800;900&display=swap"><link rel="preconnect" href="https://img.gamemonetize.com"><link rel="preconnect" href="https://html5.gamemonetize.co"><link rel="dns-prefetch" href="https://html5.gamemonetize.com"><link rel="stylesheet" href="/style.css?v=${ASSET_VERSION}">${meta}<script defer src="/app.js?v=${ASSET_VERSION}"></script>${process.env.VERCEL ? '<script defer src="/_vercel/insights/script.js"></script>' : ''}</head><body><header><a class="brand" href="/">PLAY<span>ZONE</span></a><form class="search" action="/search" method="get" role="search"><input id="search" name="q" type="search" placeholder="Find your next game…" aria-label="Search games" autocomplete="off"><button type="submit" aria-label="Search">🔍</button></form><a id="favorites" class="favlink" href="/favorites">♡ Favorites</a><button id="menu" class="menu" aria-label="Browse categories" aria-expanded="false">☰</button></header><div class="layout"><aside id="sidebar"><h3>Explore</h3><nav id="categories">${nav}</nav><a class="tagsall" href="/tags">🏷 Browse all tags</a><a id="surprise" class="surprise" href="/random">🎲 Surprise me</a></aside><main id="main">${body}</main></div><footer><p>${SITE} · Games belong to their respective owners and are provided by GameMonetize.</p><p><a href="/sitemap.xml">Sitemap</a></p></footer></body></html>`;
}

export function homePage({ catalog, newest, shelves, page }) {
  const hero = page.page === 1 ? `<section class="hero"><small>🎮 YOUR DAILY DOSE OF FUN</small><h1>Life is more fun<br>when you play.</h1><p>${h(catalog.games.length.toLocaleString('en-US'))} free games. No downloads, just fun.</p><div class="featured">${newest.slice(0, 4).map(g => `<a class="feature" href="/game/${h(g.slug)}"><img src="${h(g.thumb)}" alt="" width="512" height="384" decoding="async"><strong>${h(g.title)}</strong></a>`).join('')}</div></section>` : '';
  const shelfHtml = page.page === 1 ? `<section id="recent" class="shelfhost" hidden></section>${shelves.map(s => shelf(s.title, s.games, s.href)).join('')}` : '';
  const intro = page.page === 1 ? `<section class="intro"><h2>Free online games, no download</h2><p>PlayZone collects ${h(catalog.games.length.toLocaleString('en-US'))} HTML5 games across ${catalog.categories.length} categories: puzzle, racing, action, sports, shooting, multiplayer and more. Every game runs in your browser on desktop and mobile, with new titles added daily. Pick a category on the left, search by name, or hit Surprise me.</p><div class="heading"><h2>Popular tags</h2><a class="seeall" href="/tags">All tags →</a></div>${tagCloud(catalog.tags, 30)}</section>` : '';
  const body = `${hero}${shelfHtml}<section><div class="heading"><h2>${page.page === 1 ? 'Newest games' : `Newest games · page ${page.page}`}</h2><span class="status">${h(page.total.toLocaleString('en-US'))} games</span></div>${grid(page.items)}${pagination('/', page.page, page.pages)}</section>${intro}`;
  const image = catalog.games[0]?.thumb;
  return layout({ body, categories: catalog.categories, canonical: page.page > 1 ? `/?page=${page.page}` : '/', active: '', origin: catalog.origin, image, description: `Play ${catalog.games.length.toLocaleString('en-US')} free online games instantly in your browser. Puzzle, racing, action, sports, multiplayer and more. No downloads, no sign-up.` });
}

function topTags(games, limit = 12) {
  const counts = new Map();
  for (const g of games) for (const t of g.tags) { const slug = slugify(t); counts.set(slug, { name: t, slug, count: (counts.get(slug)?.count || 0) + 1 }); }
  return [...counts.values()].filter(t => t.count >= 2).sort((a, b) => b.count - a.count).slice(0, limit);
}

export function categoryPage({ catalog, category, page, games }) {
  const title = `${category.name} games`;
  const intro = page.page === 1 ? `<p class="lead">Play ${h(page.total.toLocaleString('en-US'))} free ${h(category.name.toLowerCase())} games online. New ${h(category.name.toLowerCase())} titles are added every day, and every game loads instantly in your browser with no download.</p>${tagCloud(topTags(games || page.items))}` : '';
  const body = `<section><div class="heading"><h1>${icon(category.slug)} ${h(title)}</h1><span class="status">${h(page.total.toLocaleString('en-US'))} games</span></div>${intro}${grid(page.items)}${pagination(`/category/${category.slug}`, page.page, page.pages)}</section>`;
  return layout({ title: page.page > 1 ? `${title} · page ${page.page}` : `${title} · play free online`, description: `Play ${page.total} free ${category.name.toLowerCase()} games online. Instant play in your browser, no download.`, body, categories: catalog.categories, canonical: `/category/${category.slug}${page.page > 1 ? `?page=${page.page}` : ''}`, active: category.slug, origin: catalog.origin, image: page.items[0]?.thumb });
}

export function tagPage({ catalog, tag, page }) {
  const title = `${tag.name} games`;
  const intro = page.page === 1 ? `<p class="lead">${h(page.total.toLocaleString('en-US'))} free online games tagged “${h(tag.name)}”. Play instantly in your browser on desktop or mobile.</p>` : '';
  const body = `<section><nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/tags">Tags</a> › <span>${h(tag.name)}</span></nav><div class="heading"><h1>🏷 ${h(title)}</h1><span class="status">${h(page.total.toLocaleString('en-US'))} games</span></div>${intro}${grid(page.items)}${pagination(`/tag/${tag.slug}`, page.page, page.pages)}</section>`;
  return layout({ title: page.page > 1 ? `${title} · page ${page.page}` : `${title} · play free online`, description: `Play ${page.total} free ${tag.name.toLowerCase()} games online. Instant play, no download.`, body, categories: catalog.categories, canonical: `/tag/${tag.slug}${page.page > 1 ? `?page=${page.page}` : ''}`, origin: catalog.origin, image: page.items[0]?.thumb });
}

export function tagsIndexPage({ catalog }) {
  const body = `<section><div class="heading"><h1>🏷 All game tags</h1><span class="status">${catalog.tags.length} tags</span></div><p class="lead">Browse every tag in the PlayZone catalog. Numbers show how many games carry each tag.</p>${tagCloud(catalog.tags, catalog.tags.length)}</section>`;
  return layout({ title: 'All game tags', description: `Browse ${catalog.tags.length} game tags on PlayZone and find free online games by theme, mechanic or style.`, body, categories: catalog.categories, canonical: '/tags', origin: catalog.origin });
}

export function searchPage({ catalog, query, results }) {
  const body = `<section><div class="heading"><h1>Search: “${h(query)}”</h1><span class="status">${results.length} ${results.length === 1 ? 'game' : 'games'}</span></div>${results.length ? grid(results.slice(0, 96)) : '<p class="empty">No games matched. Try a shorter word or browse a category.</p>'}</section>`;
  return layout({ title: `Search “${query}”`, body, categories: catalog.categories, robots: 'noindex', origin: catalog.origin });
}

export function favoritesPage({ catalog }) {
  const body = `<section><div class="heading"><h1>♥ Your favorites</h1><span class="status" id="favcount"></span></div><div id="favgrid" class="grid"></div><p class="empty" id="favempty">No favorites yet. Tap ♡ on any game to keep it here.</p></section>`;
  return layout({ title: 'Your favorites', body, categories: catalog.categories, robots: 'noindex', origin: catalog.origin });
}

export function gamePage({ catalog, game, related, moreInCategory = [], newest = [] }) {
  const ratio = game.width && game.height ? `${game.width} / ${game.height}` : '4 / 3';
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'VideoGame', name: game.title, description: truncate(game.description, 300), image: game.thumb,
    genre: game.category, keywords: game.tags.join(', '), url: `${catalog.origin}/game/${game.slug}`, applicationCategory: 'Game', operatingSystem: 'Web browser', playMode: 'SinglePlayer',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  };
  const breadcrumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${catalog.origin}/` },
    { '@type': 'ListItem', position: 2, name: game.category, item: `${catalog.origin}/category/${game.categorySlug}` },
    { '@type': 'ListItem', position: 3, name: game.title },
  ] };
  const tags = game.tags.length ? `<h2>Tags</h2><ul class="tags">${game.tags.map(t => `<li><a href="/tag/${h(slugify(t))}">${h(t)}</a></li>`).join('')}</ul>` : '';
  const pageUrl = `${catalog.origin}/game/${game.slug}`;
  const shareText = `Play ${game.title} free online`;
  const social = `<div class="social"><span>Share:</span><a href="https://wa.me/?text=${encodeURIComponent(shareText + ' ' + pageUrl)}" target="_blank" rel="noopener noreferrer">WhatsApp</a><a href="https://twitter.com/intent/tweet?url=${encodeURIComponent(pageUrl)}&text=${encodeURIComponent(shareText)}" target="_blank" rel="noopener noreferrer">X</a><a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(pageUrl)}" target="_blank" rel="noopener noreferrer">Facebook</a><a href="https://t.me/share/url?url=${encodeURIComponent(pageUrl)}&text=${encodeURIComponent(shareText)}" target="_blank" rel="noopener noreferrer">Telegram</a><a href="https://www.reddit.com/submit?url=${encodeURIComponent(pageUrl)}&title=${encodeURIComponent(shareText)}" target="_blank" rel="noopener noreferrer">Reddit</a></div>`;
  const instructions = game.instructions ? `<h2>How to play</h2><p class="pre">${h(game.instructions)}</p>` : '';
  const body = `<article class="player" data-id="${h(game.id)}" data-cat="${h(game.categorySlug)}"><nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/category/${h(game.categorySlug)}">${h(game.category)}</a> › <span>${h(game.title)}</span></nav><div class="playerhead"><h1>${h(game.title)} <a class="catbadge" data-cat="${h(game.categorySlug)}" href="/category/${h(game.categorySlug)}">${icon(game.categorySlug)} ${h(game.category)}</a></h1><div class="actions"><button class="fav big" data-id="${h(game.id)}" aria-label="Add ${h(game.title)} to favorites">♡ Favorite</button><button id="fullscreen" type="button">⛶ Full screen</button><button id="share" type="button">↗ Share</button></div></div><div class="frame" style="aspect-ratio:${ratio}"><iframe id="game" src="${h(game.url)}" title="${h(game.title)}" allow="fullscreen; autoplay; gamepad; accelerometer; gyroscope" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" loading="eager"></iframe></div><p class="note">If the game stays blank, <a href="${h(game.url)}" target="_blank" rel="noopener noreferrer">open it in a new tab</a>.</p><h2>About ${h(game.title)}</h2><p>${h(game.description)}</p>${instructions}${tags}${social}</article>${shelf('You might also like', related, `/category/${game.categorySlug}`)}${shelf(`More ${game.category} games`, moreInCategory, `/category/${game.categorySlug}`)}${shelf('New on PlayZone', newest, '/')}`;
  return layout({ title: `${game.title} · play free online`, description: truncate(`Play ${game.title} online for free, no download. ${game.description}`), body, categories: catalog.categories, canonical: `/game/${game.slug}`, image: game.thumb, active: game.categorySlug, jsonLd: [jsonLd, breadcrumbs], origin: catalog.origin });
}

export function notFoundPage({ catalog, suggestions }) {
  const body = `<section><div class="heading"><h1>Game not found</h1></div><p class="empty">That game is no longer in the catalog. Here are some you might like instead.</p>${grid(suggestions)}</section>`;
  return layout({ title: 'Not found', body, categories: catalog.categories, robots: 'noindex', origin: catalog.origin });
}
