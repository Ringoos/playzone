# Websity gameplay QA runner

This is a separate, non-production smoke-test runner for `https://websity.tech`.
It verifies that catalog APIs, game pages and their embedded game frames load. It
does not attempt to generate real users, ad impressions, ad clicks or revenue.

## Requirements

- Node.js 22+
- Install dependencies: `npm install`
- Install Chromium: `npx playwright install --with-deps chromium`

## Run

From this directory:

```bash
QA_BASE_URL=https://websity.tech QA_CONCURRENCY=5 QA_GAME_LIMIT=20 npm test
```

Optional environment variables:

- `QA_BASE_URL`: site under test (default `https://websity.tech`)
- `QA_CONCURRENCY`: simultaneous browser sessions per runner (default 5, maximum 20)
- `QA_GAME_LIMIT`: number of catalog entries to sample (default 20, maximum 100)
- `QA_FRAME_WAIT_MS`: maximum wait for the embedded game frame (default 12000)
- `QA_REPORT_PATH`: JSON report path (default `qa-report.json`)

## Scale safely

Start with 5 sessions, then 10, then 20 per runner while watching CPU, RAM,
network and third-party game-provider limits. To reach 50–100 test sessions,
run multiple isolated runner replicas (for example, five replicas at 10–20
sessions each) against an agreed test window. Do not launch 100 full Chromium
instances on the website's web-service container.

The runner blocks the GameMonetize SDK loader at `api.gamemonetize.com/sdk.js`
and a small set of known ad endpoints in its own browser context. It never calls
`sdk.showBanner()`. Confirm the provider's testing requirements and any additional
ad-serving hostnames with GameMonetize before relying on this as an ad-free test
environment.

## What this does and does not test

- Checks `/health` and `/api/games`.
- Opens game pages and checks that `iframe#game` is present and navigates away
  from `about:blank`.
- Records navigation failures, page errors, frame URLs and load timings.
- Does not prove that a player can complete a level. Game content is cross-origin
  and each title has different controls; add a game-specific adapter for actual
  gameplay assertions.
- Does not click ads, request ads, or attempt to conceal automation.
