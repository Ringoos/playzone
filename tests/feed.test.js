import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, decodeEntities } from '../src/feed.js';

const SAMPLE = `<?xml version="1.0"?><rss><channel><title>Feed</title>
<item><id>1</id><title>Tom &amp; Jerry &#x1F600;</title><type>html5</type><description>A &lt;b&gt;fun&lt;/b&gt; game</description><instructions>WASD</instructions><category>Puzzle</category><tags>cats, dogs,
</tags><url>https://html5.gamemonetize.co/abc/</url><thumb>https://img.gamemonetize.com/abc/512x384.jpg</thumb><width>800</width><height>600</height></item>
<item><id></id><title>Broken</title></item>
<item><id>2</id><title>No url</title></item>
</channel></rss>`;

test('parseFeed extracts complete items and skips broken ones', () => {
  const games = parseFeed(SAMPLE);
  assert.equal(games.length, 1);
  const [g] = games;
  assert.equal(g.id, '1');
  assert.equal(g.title, 'Tom & Jerry 😀');
  assert.equal(g.description, 'A fun game');
  assert.deepEqual(g.tags, ['cats', 'dogs']);
  assert.equal(g.width, 800);
  assert.equal(g.category, 'Puzzle');
});

test('parseFeed returns [] for empty or non-XML input', () => {
  assert.deepEqual(parseFeed('[]'), []);
  assert.deepEqual(parseFeed(''), []);
});

test('decodeEntities handles named, numeric and CDATA', () => {
  assert.equal(decodeEntities('<![CDATA[x &amp; y]]> &#65; &#x42; &nbsp;z'), 'x & y A B  z');
});
