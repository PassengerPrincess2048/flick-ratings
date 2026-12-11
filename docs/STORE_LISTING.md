# Chrome Web Store listing

Copy-paste text for the Chrome Web Store developer dashboard.

## Store listing tab

**Name:** Flick Ratings: Movie & TV Ratings While You Browse

("Flick Ratings" is the brand; the generic words help search. Trademarked names like IMDb and Netflix stay out of the name and appear in the summary and description instead.)

**Summary** (max 132 characters):
> IMDb, Rotten Tomatoes and Metacritic ratings on Netflix, Prime Video, Disney+, Apple TV and YouTube trailers.

**Category:** Entertainment

**Language:** English

**Description:**

> Stop opening a new tab to check if something's worth watching.
>
> Flick Ratings shows IMDb, Rotten Tomatoes and Metacritic scores right on the page as you browse:
>
> • Netflix: on a title's detail view
> • Prime Video: on a title's page
> • Apple TV: on movie and show pages
> • Disney+: on movie and series pages
> • YouTube: under trailers, teasers and movie clips
>
> At a glance:
> • IMDb user rating out of 10, linking to the IMDb page
> • Rotten Tomatoes critics score, with a fresh tomato or rotten splat
> • Metacritic score in a green, yellow or red box
>
> Smart matching reads the title and year from the page and picks the closest match, so remakes and sequels don't get mixed up. New releases that don't have scores yet show a dash and are re-checked daily.
>
> Works out of the box. No account, no tracking, no ads. Open source: https://github.com/PassengerPrincess2048/flick-ratings
>
> Ratings data from the OMDb API. Flick Ratings is an independent project and isn't affiliated with the sites above.

(Don't list brand names in a disclaimer: the first submission was rejected for "keyword spam" over a line naming eight companies.)

**Icon:** `icons/icon128.png`

**Screenshots:** 1280×800 (or 640×400), 1 to 5. Ready-made ones are in `store-screenshots/` (Netflix detail view, Netflix hover card, YouTube trailer), with personal details hidden.

## Privacy practices tab

**Single purpose:**
> Shows movie and TV ratings (IMDb, Rotten Tomatoes, Metacritic) on supported streaming and video sites.

**Permission justifications:**
- `storage`: Caches rating results so the same title isn't looked up repeatedly, and stores the user's optional OMDb API key.
- Host permissions for netflix.com, primevideo.com, amazon.com/.ca/.co.uk (`/gp/video` only), disneyplus.com, tv.apple.com, youtube.com: Needed to read the title being viewed and show the ratings badge on those pages.
- Host permission for the Flick Ratings API (workers.dev): Needed to look up ratings.
- Host permission for omdbapi.com: Used only when the user adds their own OMDb key in settings, to look up ratings directly.

**Remote code:** No, I am not using remote code.

**Data usage:** Check "Website content" only (the title and year of what's on screen, sent to the Flick Ratings API / OMDb for the lookup). Then certify:
- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** https://github.com/PassengerPrincess2048/flick-ratings/blob/main/PRIVACY.md

## Distribution tab

**Visibility:** choose **Unlisted** to share with friends by link first (it won't appear in search). Switch to Public whenever you're ready.
