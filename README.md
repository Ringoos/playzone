# PlayZone prototype

Node 20+; run `npm start`, then open http://localhost:3000. No dependencies. Railway can run `npm start` and assign PORT.

Optional `GAME_FEED_URL` should be the official generated GameMonetize JSON feed. Catalog is cached in memory and refreshed daily; database, complete catalog pagination, Arabic, server-rendered SEO and monetization are future work.

No extra ad scripts or automated gameplay. Provider games may contain their own ads; only load games manually on an approved domain according to publisher terms.

Feed schema and host allowlist require live verification; no catalog completeness guarantee.
