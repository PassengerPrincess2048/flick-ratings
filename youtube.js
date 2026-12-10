// Content script for youtube.com: on a watch page whose video title looks like
// a trailer, teaser or movie clip, guesses the movie/show name and shows its
// ratings under the video title.

// Year only when it's inside brackets, e.g. "(2024)" or "(2024 Movie)",
// so titles like "Blade Runner 2049" keep their number.
const BRACKET_YEAR = /[([][^)\]]*?\b((?:19|20)\d{2})\b[^)\]]*[)\]]/;

// Turns a video title like "Dune: Part Two | Official Trailer 3 (2024)" into
// { title: "Dune: Part Two", year: "2024", kind: null }. Returns null if the
// video doesn't look like a trailer or movie clip.
function parseTrailerTitle(raw) {
  if (!raw) return null;
  const year = raw.match(BRACKET_YEAR)?.[1] || null;

  // Trailers always count. Clips and scenes only when the title also has a
  // bracketed year ("Spider-Man: Homecoming (2017) Movie CLIP HD") or says
  // "Official Clip", so random "funny clip" videos are skipped.
  const isTrailer = /\b(trailer|teaser)\b/i.test(raw);
  const isClip = /\b(clips?|scene)\b/i.test(raw) && (year || /\bofficial clip\b/i.test(raw));
  if (!isTrailer && !isClip) return null;

  const isSeries = /\b(season\s+\d+|limited series|series|miniseries|docuseries)\b/i.test(raw);

  const TRAILER_WORDS =
    /\b(?:(?:official|final|main|new|international|exclusive|red band|teaser|movie|film|series|season\s+\d+)\s+)*(?:trailer|teaser)(?:\s*#?\d+)?\b/gi;

  const CLIP_WORDS = /\b(?:(?:official|movie|film|exclusive|new|extended)\s+)*clips?(?:\s*#?\d+)?\b/gi;

  const clean = (s) =>
    s
      .replace(/[([][^)\]]*[)\]]/g, " ") // (2024), [HD], (4K), (6/10)
      .replace(/(^|\s)['"‘“][^'"’”]*['"’”](?=\s|$)/g, " ") // clip names: 'Popular'
      .replace(TRAILER_WORDS, " ")
      .replace(CLIP_WORDS, " ")
      .replace(/\b(scene|movieclips)\b/gi, " ")
      .replace(/\b(season\s+\d+|limited series|miniseries|docuseries)\b/gi, " ")
      .replace(/\b(official|hd|4k|uhd)\b/gi, " ")
      .replace(/\s+/g, " ")
      .replace(/^[\s:\-–—,|]+|[\s:\-–—,|]+$/g, "")
      .trim();

  // "|" always separates parts. Within a part, dash-separated pieces that
  // are only trailer words are dropped and the rest rejoined, so
  // "OPPENHEIMER - Official Trailer" → "OPPENHEIMER" while
  // "Mission: Impossible – Dead Reckoning" stays whole.
  const hasTrailer = (s) => /\b(trailer|teaser|clips?|scene)\b/i.test(s);
  const segs = raw.split("|").map((seg) => seg.split(/\s[-–—]\s/));
  const joinKept = (pieces) => pieces.map(clean).filter(Boolean).join(" – ");

  // Strongest signal: the piece holding the bracketed year is the movie
  // name ("Scene name - Spider-Man: Homecoming (2017) Movie CLIP HD").
  for (const pieces of segs) {
    const p = pieces.find((x) => BRACKET_YEAR.test(x) && clean(x));
    if (p) return { title: clean(p), year, kind: /\b(season\s+\d+|series)\b/i.test(raw) ? "series" : null };
  }

  // Next best: the piece that says "trailer" also has the name in it
  // ("The Bear Season 3 Official Trailer"). Use it plus any pieces before
  // it in the same part. Otherwise take the first part with a name left
  // (cast lists after the trailer words are ignored that way).
  let title = "";
  for (const pieces of segs) {
    const i = pieces.findIndex(hasTrailer);
    if (i !== -1 && clean(pieces[i])) {
      title = joinKept(pieces.slice(0, i + 1));
      break;
    }
  }
  if (!title) title = segs.map(joinKept).find(Boolean) || "";
  if (!title) return null;

  return { title, year, kind: isSeries ? "series" : null };
}

if (typeof module !== "undefined") module.exports = { parseTrailerTitle };

if (typeof window !== "undefined" && window.FlickRatings) {
  (() => {
    const { first, runSite } = window.FlickRatings;

    const TITLE_SELECTORS = [
      "ytd-watch-metadata #title h1 yt-formatted-string",
      "ytd-watch-metadata #title h1",
      "#above-the-fold #title h1",
      "h1.ytd-watch-metadata",
    ];

    const ANCHOR_SELECTORS = ["ytd-watch-metadata #title", "#above-the-fold #title"];

    // YouTube is a single-page app; runSite re-checks whenever the page
    // changes, and the "yt-navigate-finish" event catches video swaps fast.
    const schedule = runSite("youtube", () => {
      if (location.pathname !== "/watch") return null;
      const anchor = first(document, ANCHOR_SELECTORS);
      const info = parseTrailerTitle(first(document, TITLE_SELECTORS)?.textContent.trim());
      if (!anchor || !info) return null;
      return { info, insert: (badge) => anchor.after(badge) };
    });
    document.addEventListener("yt-navigate-finish", schedule);
  })();
}
