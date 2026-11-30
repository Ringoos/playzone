import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Catalog, normalize, slugify, paginate, isSafeUrl } from '../src/catalog.js';

const raw = (id, title, category = 'Puzzle', tags = []) => ({
  id, title, category, tags, description: `About ${title}`, instructions: '',
  url: `https://html5.gamemonetize.co/${id}/`, thumb: `https://img.gamemonetize.com/${id}/512x384.jpg`, width: 800, height: 600,
});

test('slugify produces URL-safe slugs', () => {
  assert.equal(slugify('Tom & Jerry: Chase!'), 'tom-jerry-chase');
  assert.equal(slugify('Crème Brûlée 3D'), 'creme-brulee-3d');
  assert.equal(slugify('!!!'), 'game');
});

test('isSafeUrl only allows https gamemonetize hosts', () => {
  assert.ok(isSafeUrl('https://html5.gamemonetize.co/x/'));
  assert.ok(isSafeUrl('https://img.gamemonetize.com/x/512x384.jpg'));
  assert.ok(!isSafeUrl('http://html5.gamemonetize.co/x/'));
  assert.ok(!isSafeUrl('https://evil.com/gamemonetize.com'));
  assert.ok(!isSafeUrl('javascript:alert(1)'));
});

test('normalize dedupes by id and title, drops unsafe or incomplete games', () => {
  const games = normalize([
    raw('1', 'Alpha'),
    raw('1', 'Alpha again'),
    raw('2', 'ALPHA'),
    { ...raw('3', 'Beta'), url: 'http://insecure' },
    { ...raw('4', 'Gamma'), description: '   ' },
    raw('5', 'Delta', 'Racing'),
  ], { blocked: new Set(['5']) });
  assert.deepEqual(games.map(g => g.id), ['1']);
  assert.equal(games[0].slug, 'alpha-1');
});

test('Catalog resolves by slug or id, lists categories, searches and relates', () => {
  const c = new Catalog([
    raw('10', 'Moto Racer', 'Racing', ['bike', 'speed']),
    raw('11', 'Speed Kart', 'Racing', ['kart', 'speed']),
    raw('12', 'Block Puzzle', 'Puzzle', ['blocks']),
    raw('13', 'Puzzle Bike', 'Puzzle', ['bike']),
  ]);
  assert.equal(c.get('moto-racer-10').id, '10');
  assert.equal(c.get('10').slug, 'moto-racer-10');
  assert.equal(c.get('nope'), null);
  assert.deepEqual(c.categories.map(x => x.slug), ['puzzle', 'racing']);
  assert.equal(c.category('racing').count, 2);
  assert.deepEqual(c.search('speed').map(g => g.id), ['11', '10']);
  assert.deepEqual(c.search('   '), []);
  const related = c.related(c.get('10'), 3).map(g => g.id);
  assert.equal(related[0], '11');
  assert.ok(related.includes('13'));
  assert.equal(related.length, 3);
});

test('paginate clamps pages and slices', () => {
  const list = Array.from({ length: 10 }, (_, i) => i);
  assert.deepEqual(paginate(list, 2, 4), { items: [4, 5, 6, 7], page: 2, pages: 3, total: 10, perPage: 4 });
  assert.equal(paginate(list, 99, 4).page, 3);
  assert.equal(paginate(list, 'x', 4).page, 1);
  assert.equal(paginate([], 1, 4).pages, 1);
});
