# Kohler India Social Promotion Tracker

Campaign-level tracker for Meta, YouTube and LinkedIn social promotion.

- Live: https://kohler-social-promotion.sbprism.com (also https://kohler-social-promotion-tracker.netlify.app)
- Netlify site `kohler-social-promotion-tracker`, id `abeef493-2ca9-4b9e-9a81-46b0875552f1`, team `social-beat-team-2026`
- Owner: Tarun Yadav, Social Beat. Built 29 Dec 2026.

| Path | What it is |
|---|---|
| `site/index.html` | The page, with an embedded data snapshot (`const DATA`, 30 Sep to 29 Dec 2026) |
| `netlify/functions/refresh-data.mjs` | Live refresh function behind the Refresh button |
| `.netlify/state.json` | Site id for the CLI. Git-ignored, so recreate it after a fresh clone (below) |

The full context (scope, metric mapping, function contract, limitations) is in `CLAUDE.md`.

## Deploy
Run from this folder. This publishes to the live site, so deploy only when asked.
`NETLIFY_AUTH_TOKEN` must already be set in the environment. Never write it to a file or print it.

```bash
mkdir -p .netlify && echo '{"siteId":"abeef493-2ca9-4b9e-9a81-46b0875552f1"}' > .netlify/state.json
export NODE_USE_ENV_PROXY=1   # only behind a sandbox proxy (Node 22)
npx --yes netlify-cli@latest deploy --prod --dir site --functions netlify/functions --no-build
```

Always pass `--functions`: a static-only deploy drops the function and Refresh fails.

After deploying: GET the page returns 200, and a POST to `/.netlify/functions/refresh-data` with a date range returns JSON.
A 503 "SB Sources key is not set" means `SB_SOURCES_KEY` is missing, or the site was not redeployed after it was set.
