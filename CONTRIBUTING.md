# Contributing to Flick Ratings

Thanks for helping! Bug reports with the page URL and what you expected are just as welcome as code.

## Setup

1. Clone the repo.
2. Get a free OMDb key at https://www.omdbapi.com/apikey.aspx. Either paste it into the extension's settings after loading it, or deploy your own worker (see [worker/README.md](worker/README.md)) and set `API_URL` in `background.js`. Never commit a key.
3. In Chrome, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the repo folder.
4. After editing, click the extension's reload icon and refresh the site.

## Tests

```bash
node test/parse-trailer-title.test.js   # YouTube trailer/clip title parsing
node test/matching.test.js              # fuzzy title matching
node test/background.test.js            # source choice, caching, rate-limit back-off
node worker/test.mjs                    # the Cloudflare Worker, with a fake OMDb
```

`test/states.html` shows every badge state (light and dark) — serve the folder (`python3 -m http.server`) and open it.

## How it fits together

| File | Role |
| --- | --- |
| `common.js` | Badge UI, loading state, and `runSite()` which handles lookups, caching and page changes for every site. |
| `netflix.js`, `primevideo.js`, `disneyplus.js`, `appletv.js`, `youtube.js` | One per site: find the title, year and type on the page, and where to put the badge. |
| `background.js` | Picks the source (worker or the user's own key), caches results, handles rate limits. |
| `lookup.js` | OMDb lookup strategy, shared by the extension and the worker. |
| `matching.js` | Fuzzy title matching used to pick the right OMDb result. |
| `worker/` | Cloudflare Worker that holds the shared OMDb key. |

## Fixing a site that broke, or adding one

Streaming sites change their page structure often. Each site script only has to return:

```js
runSite("sitename", () => {
  // return null when no title is showing
  return {
    info: { title: "Dune: Part Two", year: "2024", kind: null /* or "series" */ },
    insert: (badge) => someElement.before(badge),
  };
});
```

Prefer stable hooks (`data-testid`, `data-automation-id`, `aria-label`, the URL, `document.title`) over generated class names. Then add the site to `content_scripts` and `host_permissions` in `manifest.json`, and a `.flick-site-<name>` spacing rule in `content.css`.

**Disney+ needs checking:** its pages require a signed-in account, so `disneyplus.js` is a first pass built around its page title format. If you have Disney+, PRs that check it against the live page are very welcome.

## Pull requests

- Keep changes focused; one site or fix per PR.
- Add a test case when you fix a title-matching bug.
- Don't add analytics, tracking, or new data collection.
