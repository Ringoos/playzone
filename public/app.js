// Progressive enhancement only: every page works without this file.
// Adds favorites (localStorage), recently played, share, fullscreen and the
// mobile category menu.

(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const store = {
    get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} },
  };

  // Favorites
  let favorites = new Set(store.get('favorites', []));
  function paintFavorites(root = document) {
    for (const b of $$('.fav', root)) {
      const on = favorites.has(b.dataset.id);
      b.classList.toggle('on', on);
      b.textContent = b.classList.contains('big') ? (on ? '♥ Favorited' : '♡ Favorite') : (on ? '♥' : '♡');
    }
    const link = $('#favorites');
    if (link) link.textContent = favorites.size ? `♥ Favorites (${favorites.size})` : '♡ Favorites';
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('.fav');
    if (!b) return;
    e.preventDefault();
    favorites.has(b.dataset.id) ? favorites.delete(b.dataset.id) : favorites.add(b.dataset.id);
    store.set('favorites', [...favorites]);
    paintFavorites();
  });
  paintFavorites();

  // Mobile menu
  const menu = $('#menu');
  const sidebar = $('#sidebar');
  if (menu && sidebar) menu.onclick = () => { const open = sidebar.classList.toggle('open'); menu.setAttribute('aria-expanded', String(open)); };

  // Render a list of games (from /api/games) into a grid element
  function tile(g) {
    const a = document.createElement('article'); a.className = 'tile';
    a.innerHTML = `<a href="/game/${encodeURIComponent(g.slug)}"><img alt="" width="512" height="384" loading="lazy" decoding="async"><strong></strong><small class="tag"></small></a><button class="fav" aria-label="Add to favorites">♡</button>`;
    a.querySelector('img').src = g.thumb; a.querySelector('strong').textContent = g.title; a.querySelector('.tag').textContent = g.category; a.querySelector('.fav').dataset.id = g.id;
    return a;
  }
  async function fetchGames(ids) {
    if (!ids.length) return [];
    const r = await fetch('/api/games?limit=100&ids=' + encodeURIComponent(ids.join(',')));
    const d = await r.json();
    const byId = new Map(d.items.map(g => [g.id, g]));
    return ids.map(id => byId.get(id)).filter(Boolean);
  }

  // Favorites page
  const favgrid = $('#favgrid');
  if (favgrid) {
    fetchGames([...favorites].reverse()).then(games => {
      favgrid.replaceChildren(...games.map(tile));
      $('#favempty').hidden = games.length > 0;
      $('#favcount').textContent = games.length ? `${games.length} game${games.length === 1 ? '' : 's'}` : '';
      paintFavorites(favgrid);
    }).catch(() => {});
  }

  // Recently played shelf on the home page
  const recentHost = $('#recent');
  if (recentHost) {
    const recent = store.get('recent', []);
    if (recent.length) fetchGames(recent.slice(0, 10)).then(games => {
      if (!games.length) return;
      recentHost.hidden = false;
      recentHost.className = 'shelf';
      recentHost.innerHTML = '<div class="heading"><h2>▶ Continue playing</h2></div><div class="shelfrow"></div>';
      const row = $('.shelfrow', recentHost);
      for (const g of games) {
        const a = document.createElement('a'); a.className = 'feature'; a.href = '/game/' + encodeURIComponent(g.slug);
        a.innerHTML = '<img alt="" loading="lazy" decoding="async" width="512" height="384"><strong></strong>';
        a.querySelector('img').src = g.thumb; a.querySelector('strong').textContent = g.title;
        row.append(a);
      }
    }).catch(() => {});
  }

  // Game page: remember, share, fullscreen
  const player = $('.player');
  if (player) {
    const id = player.dataset.id;
    store.set('recent', [id, ...store.get('recent', []).filter(x => x !== id)].slice(0, 20));
    const frame = $('#game');
    $('#fullscreen').onclick = () => frame?.requestFullscreen?.().catch(() => {});
    $('#share').onclick = async () => {
      const data = { title: document.title, url: location.href };
      try {
        if (navigator.share) await navigator.share(data);
        else { await navigator.clipboard.writeText(location.href); $('#share').textContent = '✓ Link copied'; }
      } catch {}
    };
  }
})();
