// In-memory catalog built from the committed snapshot in data/catalog.json.
// Provides slugs, categories, search, pagination and related-game lookup.

import snapshot from '../data/catalog.json' with { type: 'json' };

export function slugify(text) {
  return String(text)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'game';
}

export function isSafeUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && /(^|\.)gamemonetize\.(com|co)$/.test(u.hostname);
  } catch {
    return false;
  }
}

/** Normalize raw feed games: validate URLs, dedupe, add slugs. Order is preserved. */
export function normalize(rawGames, { blocked = new Set() } = {}) {
  const games = [];
  const seenIds = new Set();
  const seenTitles = new Set();
  for (const raw of rawGames) {
    const id = String(raw.id || '').trim();
    const title = String(raw.title || '').trim();
    const titleKey = title.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!id || !title || !titleKey || blocked.has(id) || seenIds.has(id) || seenTitles.has(titleKey)) continue;
    if (!isSafeUrl(raw.url) || !isSafeUrl(raw.thumb)) continue;
    if (!String(raw.description || '').trim()) continue;
    seenIds.add(id);
    seenTitles.add(titleKey);
    const category = String(raw.category || 'Other').trim() || 'Other';
    games.push({
      id,
      slug: `${slugify(title)}-${id}`,
      title,
      category,
      categorySlug: slugify(category),
      tags: (raw.tags || []).map(t => String(t).trim()).filter(Boolean).slice(0, 12),
      description: String(raw.description || '').trim(),
      instructions: String(raw.instructions || '').trim(),
      url: raw.url,
      thumb: raw.thumb,
      width: Number(raw.width) || 800,
      height: Number(raw.height) || 600,
    });
  }
  return games;
}

export class Catalog {
  constructor(rawGames, { updated = Date.now(), blocked } = {}) {
    this.games = normalize(rawGames, { blocked });
    this.updated = updated;
    this.byId = new Map(this.games.map(g => [g.id, g]));
    this.bySlug = new Map(this.games.map(g => [g.slug, g]));
    const counts = new Map();
    for (const g of this.games) counts.set(g.category, (counts.get(g.category) || 0) + 1);
    this.categories = [...counts]
      .map(([name, count]) => ({ name, slug: slugify(name), count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    this.byCategorySlug = new Map(this.categories.map(c => [c.slug, c]));
    const tagCounts = new Map();
    for (const g of this.games) {
      for (const t of g.tags) {
        const slug = slugify(t);
        if (!slug || slug === 'game') continue;
        const entry = tagCounts.get(slug) || { name: t.charAt(0).toUpperCase() + t.slice(1), slug, count: 0 };
        entry.count++;
        tagCounts.set(slug, entry);
      }
    }
    this.tags = [...tagCounts.values()]
      .filter(t => t.count >= 2)
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    this.byTagSlug = new Map(this.tags.map(t => [t.slug, t]));
  }

  tag(slug) {
    return this.byTagSlug.get(slug) || null;
  }

  inTag(slug) {
    return this.games.filter(g => g.tags.some(t => slugify(t) === slug));
  }

  get(idOrSlug) {
    return this.bySlug.get(idOrSlug) || this.byId.get(idOrSlug) || null;
  }

  category(slug) {
    return this.byCategorySlug.get(slug) || null;
  }

  inCategory(slug) {
    return this.games.filter(g => g.categorySlug === slug);
  }

  search(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    const words = q.split(/\s+/).filter(Boolean);
    const scored = [];
    for (const g of this.games) {
      const title = g.title.toLowerCase();
      const hay = `${title} ${g.tags.join(' ').toLowerCase()} ${g.category.toLowerCase()}`;
      let score = 0;
      if (title === q) score += 100;
      else if (title.startsWith(q)) score += 50;
      else if (title.includes(q)) score += 25;
      for (const w of words) if (hay.includes(w)) score += 5;
      if (score) scored.push([score, g]);
    }
    return scored.sort((a, b) => b[0] - a[0]).map(([, g]) => g);
  }

  /** Games similar to the given one: same category first, then shared tags. */
  related(game, limit = 12) {
    const tags = new Set(game.tags.map(t => t.toLowerCase()));
    const scored = [];
    for (const g of this.games) {
      if (g.id === game.id) continue;
      let score = g.category === game.category ? 3 : 0;
      for (const t of g.tags) if (tags.has(t.toLowerCase())) score += 2;
      if (score) scored.push([score, g]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    const picks = scored.slice(0, limit).map(([, g]) => g);
    if (picks.length < limit) {
      for (const g of this.games) {
        if (picks.length >= limit) break;
        if (g.id !== game.id && !picks.includes(g)) picks.push(g);
      }
    }
    return picks;
  }

  random() {
    return this.games[Math.floor(Math.random() * this.games.length)] || null;
  }

  /** Lightweight public shape for JSON responses. */
  static summary(g) {
    return { id: g.id, slug: g.slug, title: g.title, category: g.category, categorySlug: g.categorySlug, thumb: g.thumb, tags: g.tags };
  }
}

export function paginate(list, page = 1, perPage = 48) {
  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(Math.max(1, Number(page) || 1), pages);
  const start = (current - 1) * perPage;
  return { items: list.slice(start, start + perPage), page: current, pages, total, perPage };
}

let cached = null;

/** Build the catalog from the committed snapshot once per process. */
export function loadCatalog(data = snapshot) {
  if (cached) return cached;
  const blocked = new Set((process.env.BLOCKED_GAME_IDS || '').split(',').map(s => s.trim()).filter(Boolean));
  cached = new Catalog(data.games || [], { updated: data.updated || Date.now(), blocked });
  return cached;
}
