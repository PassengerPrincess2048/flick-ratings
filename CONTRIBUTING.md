# Contributing to Flick Ratings

Thanks for helping! Bug reports with the page URL and what you expected are just as welcome as code.

## Setup

1. Clone the repo.
2. `cp config.example.js config.js` and put your free OMDb key in it (get one at https://www.omdbapi.com/apikey.aspx). `config.js` is git-ignored — never commit a key.
3. In Chrome, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the repo folder.
4. After editing, click the extension's reload icon and refresh the site.

## Tests

```bash
node test/parse-trailer-title.test.js   # YouTube trailer/clip title parsing
node test/matching.test.js              # fuzzy title matching
```

`test/states.html` shows every badge state (light and dark) — serve the folder (`python3 -m http.server`) and open it.

## How it fits together

| File | Role |
| --- | --- |
| `common.js` | Badge UI, loading state, and `runSite()` which handles lookups, caching and page changes for every site. |
| `netflix.js`, `primevideo.js`, `disneyplus.js`, `appletv.js`, `youtube.js` | One per site: find the title, year and type on the page, and where to put the badge. |
| `background.js` | OMDb lookups, caching, rate-limit handling. |
| `matching.js` | Fuzzy title matching used to pick the right OMDb result. |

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
