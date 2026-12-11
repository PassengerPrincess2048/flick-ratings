# Flick Ratings

<img src="icons/icon128.png" width="64" align="right" alt="">

A Chrome extension that shows **IMDb**, **Rotten Tomatoes** and **Metacritic** ratings right where you browse: Netflix, Prime Video, Disney+, Apple TV, and YouTube trailers and movie clips. No more opening a new tab to check whether something is worth watching.

## Where it works

| Site | Where the ratings appear |
| --- | --- |
| Netflix | A title's detail view, above the year / maturity line, and the preview card that pops up when you rest on a tile |
| Prime Video | A title's page, above Prime's IMDb / year line (also `amazon.com`, `.ca`, `.co.uk` `/gp/video`) |
| Apple TV | A movie or show page (tv.apple.com), at the start of the year / runtime line |
| Disney+ | A movie or series page *(first pass, see [CONTRIBUTING.md](CONTRIBUTING.md))* |
| YouTube | Under the video title, for trailers, teasers and movie clips |

On YouTube, a video counts when its title says "trailer" or "teaser", or says "clip" / "scene" along with a bracketed year (`… - Spider-Man: Homecoming (2017) Movie CLIP HD`) or "Official Clip". The badge also shows which title it matched, since that's guessed from the video name.

## What the badge shows

Each chip is a site mark plus its score. The marks are simple stand-ins drawn for this project, not the official logos.

- **IMDb**: yellow IMDb label and the user rating out of 10. Links to the IMDb page.
- **Rotten Tomatoes**: red tomato when 60%+ of critics are positive (Fresh), green splat below 60% (Rotten). Opens a Rotten Tomatoes search.
- **Metacritic**: "m" mark and the score in a box coloured like metacritic.com: green 61–100, yellow 40–60, red 0–39. Opens a Metacritic search.

Other states: grey placeholders while loading, a dimmed mark with `–` when a score isn't available yet (common for new releases; re-checked daily), "No ratings found" when nothing matches closely enough, and an amber "Daily ratings limit reached" when the shared ratings service is out of lookups for now.

## How it finds the right title

Each site script reads the title, year and type (movie or series) from the page. The lookup tries OMDb's exact-title match first and only trusts it if the title and year are close. Otherwise it searches and **fuzzy-matches** the results on title similarity (ignoring punctuation, accents, "&" vs "and" and a leading "The"), year and type. If nothing is close enough it shows "No ratings found" rather than another film's scores.

## Ratings data and API key

Ratings come from the [OMDb API](https://www.omdbapi.com), through a small Cloudflare Worker ([`worker/`](worker/)) that holds the shared OMDb key, so **no key ships in the extension**. The worker caches results for everyone and rate-limits each install and each IP address, which keeps the shared daily quota from running out. Anyone can add their own free OMDb key in the extension's settings to skip the shared service; the extension then calls OMDb directly with the same matching code.

## Install

- **From the Chrome Web Store**: link coming soon.
- **From source**: see [CONTRIBUTING.md](CONTRIBUTING.md#setup).

## Privacy

Only the title, year and type of what you're viewing are sent, to the Flick Ratings API and OMDb. No accounts, analytics or tracking. See [PRIVACY.md](PRIVACY.md).

## Contributing

Streaming sites change often, so fixes and new sites are very welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
