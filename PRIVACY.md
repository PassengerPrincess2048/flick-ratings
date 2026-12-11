# Flick Ratings privacy policy

Last updated: December 9, 2026

Flick Ratings shows movie and TV ratings on streaming sites. It is built to collect as little as possible.

## What the extension reads

On supported sites (Netflix, Prime Video, Disney+, Apple TV and YouTube), the extension reads the title, year and type (movie or series) of the title you're viewing, from the page itself. On YouTube it only does this for videos whose titles look like trailers or movie clips.

## What is sent, and where

To look up ratings, the title, year and type are sent to the Flick Ratings API, a small service run on Cloudflare Workers, which looks them up on the OMDb API (omdbapi.com). Requests also carry a random ID created when the extension is installed; it's used only to apply fair rate limits and isn't linked to you. Your IP address, which any web request reveals, is likewise used only for rate limiting and isn't stored. Nothing else is sent: no account details, viewing history, browsing history or personal information.

The Flick Ratings API keeps no logs or database of requests. It caches rating results per title (not per person) to avoid repeat lookups. Cloudflare and OMDb handle requests under their own policies.

If you add your own OMDb key in settings, lookups go straight from your browser to OMDb instead, and the Flick Ratings API isn't used.

## What is stored

- Rating results are cached in your browser (`chrome.storage.local`) for up to 7 days so the same title isn't looked up again.
- If you add your own OMDb key in settings, it's stored with Chrome's sync storage (`chrome.storage.sync`), which Chrome may sync across your signed-in browsers.

You can clear the cache from the extension's settings, or remove everything by uninstalling the extension.

## What is not done

The extension has no analytics, no tracking and no ads. No data is sold or shared with anyone other than the OMDb lookups described above.

## Contact

Questions or concerns: open an issue at https://github.com/PassengerPrincess2048/flick-ratings/issues
