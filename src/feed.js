// Fetches and parses the GameMonetize RSS feed (feed.php), which returns XML
// even when format=json is requested. No dependencies: a small, tolerant
// regex-based parser is enough for this flat, well-formed structure.

const DEFAULT_FEED = 'https://gamemonetize.com/feed.php?format=json';
const PAGE_SIZE = 100;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodeEntities(text) {
  return String(text)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&([a-z]+);/gi, (match, name) => ENTITIES[name.toLowerCase()] ?? match);
}

function field(item, name) {
  const match = item.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, 'i'));
  return match ? decodeEntities(match[1]).replace(/<[^>]+>/g, '').trim() : '';
}

/** Parse feed XML into plain game objects. Unknown or broken items are skipped. */
export function parseFeed(xml) {
  const items = String(xml).match(/<item>[\s\S]*?<\/item>/g) || [];
  const games = [];
  for (const item of items) {
    const id = field(item, 'id');
    const title = field(item, 'title');
    const url = field(item, 'url');
    if (!id || !title || !url) continue;
    games.push({
      id,
      title,
      type: field(item, 'type'),
      description: field(item, 'description'),
      instructions: field(item, 'instructions'),
      category: field(item, 'category') || 'Other',
      tags: field(item, 'tags').split(',').map(t => t.trim()).filter(Boolean),
      url,
      thumb: field(item, 'thumb'),
      width: Number(field(item, 'width')) || 0,
      height: Number(field(item, 'height')) || 0,
    });
  }
  return games;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** Fetch one page of the feed with retries; returns [] when it stays empty. */
export async function fetchPage(page, { feedUrl = DEFAULT_FEED, retries = 4, timeout = 30000, log = () => {} } = {}) {
  const url = new URL(feedUrl);
  url.searchParams.set('num', String(PAGE_SIZE));
  url.searchParams.set('page', String(page));
  let last = [];
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(timeout), headers: { 'user-agent': 'PlayZone catalog builder' } });
      if (res.status === 429) {
        log(`page ${page}: rate limited (attempt ${attempt})`);
        await sleep(3000 * attempt);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      last = parseFeed(await res.text());
      if (last.length) return last;
      log(`page ${page}: empty response (attempt ${attempt})`);
    } catch (error) {
      log(`page ${page}: ${error.message} (attempt ${attempt})`);
    }
    await sleep(1000 * attempt);
  }
  return last;
}

/** Fetch pages 1..pages with limited concurrency (the feed rate-limits parallel requests). Stops early after two consecutive empty pages. */
export async function fetchCatalog({ pages = 40, concurrency = 1, pause = 400, ...options } = {}) {
  const results = new Map();
  let next = 1;
  let emptyStreak = 0;
  async function worker() {
    while (next <= pages && emptyStreak < 2) {
      const page = next++;
      const games = await fetchPage(page, options);
      if (games.length) {
        emptyStreak = 0;
        results.set(page, games);
      } else {
        emptyStreak++;
      }
      await sleep(pause);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return [...results.keys()].sort((a, b) => a - b).flatMap(page => results.get(page));
}
