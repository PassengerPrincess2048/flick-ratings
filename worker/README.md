# Flick Ratings API (Cloudflare Worker)

A small Cloudflare Worker that holds the shared OMDb key, so the key never ships inside the extension.

- `GET /ratings?title=…&year=…&kind=series|movie` → the rating JSON the extension shows
- `GET /health` → `{ "ok": true }`

It uses the same lookup and fuzzy-matching code as the extension (`../lookup.js`, `../matching.js`), caches results at Cloudflare's edge (7 days, or 1 day for incomplete results), rate-limits each install to 40 and each IP address to 60 uncached lookups a minute (the IP limit stops scripts dodging the install limit with made-up IDs), and backs off for an hour when OMDb's daily limit is reached.

## Where the key lives

The OMDb key is a Worker **secret** named `OMDB_KEY`, stored encrypted by Cloudflare. Only the worker can read it (as `env.OMDB_KEY`). It isn't in this repo, the extension, or any response. Once saved, it can be replaced but not viewed.

## Deploy

```bash
cd worker
npm install
npx wrangler login              # opens Cloudflare in your browser
npx wrangler secret put OMDB_KEY  # paste your OMDb key when asked
npx wrangler deploy
```

`deploy` prints the worker's URL, e.g. `https://flick-ratings.<your-subdomain>.workers.dev`. Then in the extension:

1. Set `API_URL` in `background.js` to that URL.
2. Add `"<that URL>/*"` to `host_permissions` in `manifest.json`.

Check it: open `<URL>/ratings?title=Dune&year=2021` in a browser.

## Optional: lock it to the extension

`ALLOWED_ORIGINS` in `wrangler.toml` lists the extension IDs allowed to call the API from a browser: the Chrome Web Store build and the maintainer's unpacked copy. If you fork this, replace them with your own IDs (an unpacked extension's ID is shown on `chrome://extensions`) and deploy again. Browsers on other websites then can't use the API. (Scripts outside a browser can still call it, which is what the rate limit and cache are for.)

## Test locally

```bash
node test.mjs     # fake OMDb, no Cloudflare account needed
npx wrangler dev  # real local worker; put OMDB_KEY=… in worker/.dev.vars (git-ignored)
```
