import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const BASE = (process.env.QA_BASE_URL || 'https://websity.tech').replace(/\/$/, '');
const CONCURRENCY = Number(process.env.QA_CONCURRENCY || 5);
const GAME_LIMIT = Number(process.env.QA_GAME_LIMIT || 20);
const SHARD_COUNT = Number(process.env.QA_SHARD_COUNT || 1);
const SHARD_INDEX = Number(process.env.QA_SHARD_INDEX || 0);
const FRAME_WAIT_MS = Number(process.env.QA_FRAME_WAIT_MS || 12_000);
const REPORT_PATH = resolve(process.env.QA_REPORT_PATH || 'qa-report.json');

if (!Number.isInteger(CONCURRENCY) || CONCURRENCY < 1 || CONCURRENCY > 20) {
  throw new Error('QA_CONCURRENCY must be an integer between 1 and 20 per runner.');
}
if (!Number.isInteger(GAME_LIMIT) || GAME_LIMIT < 1 || GAME_LIMIT > 100) {
  throw new Error('QA_GAME_LIMIT must be an integer between 1 and 100.');
}
if (!Number.isInteger(SHARD_COUNT) || SHARD_COUNT < 1 || SHARD_COUNT > 20
  || !Number.isInteger(SHARD_INDEX) || SHARD_INDEX < 0 || SHARD_INDEX >= SHARD_COUNT) {
  throw new Error('Set QA_SHARD_COUNT (1–20) and QA_SHARD_INDEX (0 to count minus 1).');
}

const blockedHosts = new Set([
  'api.gamemonetize.com',
  'googleads.g.doubleclick.net',
  'securepubads.g.doubleclick.net',
  'pagead2.googlesyndication.com',
  'tpc.googlesyndication.com',
  'adservice.google.com',
]);

function shouldBlock(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return (url.hostname === 'api.gamemonetize.com' && url.pathname.startsWith('/sdk.js'))
      || blockedHosts.has(url.hostname);
  } catch {
    return false;
  }
}

async function getGames() {
  const health = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(10_000) });
  if (!health.ok) throw new Error(`Health check failed: HTTP ${health.status}`);

  const response = await fetch(`${BASE}/api/games?limit=${GAME_LIMIT}`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Catalog API failed: HTTP ${response.status}`);
  const payload = await response.json();
  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw new Error('Catalog API returned no games.');
  }
  return payload.items;
}

async function runSession(browser, game, sessionNumber) {
  const result = {
    session: sessionNumber,
    game: game.title || game.slug || String(game.id),
    slug: game.slug,
    startedAt: new Date().toISOString(),
    ok: false,
    errors: [],
    failedRequests: 0,
    frameUrl: null,
    pageLoadMs: null,
    frameLoadMs: null,
  };
  const started = Date.now();
  const context = await browser.newContext();
  await context.route('**/*', route => (
    shouldBlock(route.request().url()) ? route.abort('blockedbyclient') : route.continue()
  ));
  const page = await context.newPage();
  page.setDefaultNavigationTimeout(25_000);
  page.on('pageerror', error => result.errors.push(`pageerror: ${error.message}`));
  page.on('requestfailed', request => {
    if (!shouldBlock(request.url())) result.failedRequests += 1;
  });

  try {
    const response = await page.goto(`${BASE}/game/${encodeURIComponent(game.slug)}`, {
      waitUntil: 'domcontentloaded',
    });
    if (!response || !response.ok()) {
      throw new Error(`Game page returned HTTP ${response?.status() ?? 'no response'}`);
    }
    result.pageLoadMs = Date.now() - started;

    const iframe = page.locator('iframe#game');
    await iframe.waitFor({ state: 'attached', timeout: 10_000 });
    const expectedSrc = await iframe.getAttribute('src');
    if (!expectedSrc) throw new Error('Game iframe has no src attribute.');

    const frameStarted = Date.now();
    const deadline = Date.now() + FRAME_WAIT_MS;
    while (Date.now() < deadline) {
      const frame = page.frames().find(item => item !== page.mainFrame()
        && item.url() !== 'about:blank');
      if (frame) {
        result.frameUrl = frame.url();
        result.frameLoadMs = Date.now() - frameStarted;
        break;
      }
      await page.waitForTimeout(250);
    }
    if (!result.frameUrl) throw new Error('Embedded game frame did not navigate before timeout.');

    result.ok = result.errors.length === 0;
  } catch (error) {
    result.errors.push(error.message);
  } finally {
    result.finishedAt = new Date().toISOString();
    await context.close();
  }
  return result;
}

const catalogGames = await getGames();
const games = catalogGames.filter((_, index) => index % SHARD_COUNT === SHARD_INDEX);
if (games.length === 0) throw new Error('This shard has no games to test.');
const browser = await chromium.launch({ headless: true });
const results = [];
let cursor = 0;

async function worker() {
  while (true) {
    const index = cursor++;
    if (index >= games.length) return;
    const game = games[index % games.length];
    results.push(await runSession(browser, game, index + 1));
  }
}

try {
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
} finally {
  await browser.close();
}

const report = {
  baseUrl: BASE,
  concurrency: CONCURRENCY,
  gamesSampled: games.length,
  shardIndex: SHARD_INDEX,
  shardCount: SHARD_COUNT,
  passed: results.filter(item => item.ok).length,
  failed: results.filter(item => !item.ok).length,
  generatedAt: new Date().toISOString(),
  results: results.sort((a, b) => a.session - b.session),
};
await mkdir(dirname(REPORT_PATH), { recursive: true });
await writeFile(REPORT_PATH, JSON.stringify(report, null, 2));
console.log(JSON.stringify({
  baseUrl: report.baseUrl,
  concurrency: report.concurrency,
  shard: `${report.shardIndex + 1}/${report.shardCount}`,
  passed: report.passed,
  failed: report.failed,
  report: REPORT_PATH,
}, null, 2));

if (report.failed > 0) process.exitCode = 1;
