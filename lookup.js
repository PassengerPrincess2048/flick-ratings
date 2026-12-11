// OMDb lookup with fuzzy matching. Shared by:
//   - worker/ (the Cloudflare Worker that holds the shared key), via import
//   - background.js (when a user sets their own key), via importScripts
//   - the Node tests, via require
//
// `omdbGet(params)` does the HTTP call and returns OMDb's JSON; callers
// supply it so the key never has to pass through this file.

(function (root) {
  const M = typeof module !== "undefined" ? require("./matching.js") : root.FlickMatching;
  const { titleSimilarity, yearDistance, pickBest, MIN_TITLE_SIMILARITY } = M;

  // OMDb reports problems in the JSON body ("Request limit reached!",
  // "Invalid API key!"). Turn the ones that should stop the lookup into errors.
  function fatalError(res) {
    if (!res || !res.Error) return null;
    if (/limit/i.test(res.Error)) return { error: "RATE_LIMITED" };
    if (/api key/i.test(res.Error)) return { error: "INVALID_KEY" };
    return null;
  }

  function parse(res) {
    const find = (source) => (res.Ratings || []).find((r) => r.Source === source)?.Value;
    const imdb = res.imdbRating && res.imdbRating !== "N/A" ? res.imdbRating : null;
    return {
      title: res.Title,
      year: res.Year,
      imdbId: res.imdbID,
      imdb, // "7.8"
      imdbVotes: res.imdbVotes && res.imdbVotes !== "N/A" ? res.imdbVotes : null,
      rt: find("Rotten Tomatoes") || null, // "92%"
      metacritic: find("Metacritic")?.split("/")[0] || null, // "74"
    };
  }

  // "Glass Onion: A Knives Out Mystery" → "Glass Onion". Null when there's
  // no subtitle, or when the main part is a single word ("Mission: …"),
  // which is too vague to look up without a year.
  function mainTitle(title, year) {
    const m = (title || "").match(/^(.+?)\s*(?::|\s[-–—]\s)\s*\S/);
    if (!m) return null;
    const main = m[1].trim();
    if (!year && main.split(/\s+/).length < 2) return null;
    return main;
  }

  // Netflix and others often use a film's full title while OMDb files it
  // under the short one, and OMDb can have an unrated duplicate entry under
  // the full title. So when the match has no IMDb rating (or nothing was
  // found), also try the main title, and use it if it's rated and the year
  // fits.
  async function lookupRatings(query, omdbGet) {
    const first = await lookupOnce(query, omdbGet);
    if (first.error || first.imdb) return first;
    const main = mainTitle(query.title, query.year);
    if (!main) return first;
    const alt = await lookupOnce({ ...query, title: main }, omdbGet);
    if (alt.error) return first.notFound ? alt : first;
    const yearFits = !query.year || (yearDistance(query.year, alt.year) ?? 0) <= 1;
    return alt.imdb && yearFits ? alt : first;
  }

  // Try the most specific query first, then loosen it. Netflix shows the
  // latest season's year for series, which often isn't OMDb's start year.
  async function lookupOnce({ title, year, kind }, omdbGet) {
    const query = { title, year, kind };

    // OMDb's exact-title lookup (t=) sometimes answers with a different
    // film that shares words, or a same-name remake from another decade.
    // Only trust it when the title is close and the year roughly fits.
    const trustworthy = (res) => {
      if (titleSimilarity(title, res.Title) < MIN_TITLE_SIMILARITY) return false;
      const d = yearDistance(year, res.Year);
      return d === null || d <= 3;
    };

    const attempts = [];
    if (year) attempts.push({ t: title, y: year, type: kind });
    attempts.push({ t: title, type: kind });
    if (kind) attempts.push({ t: title });

    for (const params of attempts) {
      const res = await omdbGet(params);
      if (res.Response === "True" && trustworthy(res)) return parse(res);
      const fatal = fatalError(res);
      if (fatal) return fatal;
    }

    // Fall back to a search and fuzzy-pick the closest result by title,
    // year and type. Returns "not found" rather than a wrong title when
    // nothing is close.
    const searches = kind ? [{ s: title, type: kind }, { s: title }] : [{ s: title }];
    for (const params of searches) {
      const search = await omdbGet(params);
      const fatal = fatalError(search);
      if (fatal) return fatal;
      const best = search.Response === "True" ? pickBest(query, search.Search) : null;
      if (!best) continue;
      const res = await omdbGet({ i: best.imdbID });
      if (res.Response === "True") return parse(res);
      const fatal2 = fatalError(res);
      if (fatal2) return fatal2;
    }
    return { notFound: true };
  }

  // Builds an omdbGet for a given key using fetch.
  function omdbFetcher(key, fetchImpl = fetch) {
    return async (params) => {
      const url = new URL("https://www.omdbapi.com/");
      url.searchParams.set("apikey", key);
      for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
      const r = await fetchImpl(url.toString());
      // OMDb answers both "limit reached" and "invalid key" with 401 plus a
      // JSON body that says which, so read the body either way.
      try {
        return await r.json();
      } catch {
        return { Response: "False", Error: r.status === 401 ? "Invalid API key!" : `OMDb error ${r.status}` };
      }
    };
  }

  // Complete results keep for a week. Anything missing a score (new
  // releases OMDb hasn't filled in yet) or not found is retried daily.
  const HIT_TTL_S = 7 * 24 * 60 * 60;
  const MISS_TTL_S = 24 * 60 * 60;
  function ttlSeconds(data) {
    return data && data.imdb && data.rt && data.metacritic ? HIT_TTL_S : MISS_TTL_S;
  }

  const FlickLookup = { lookupRatings, omdbFetcher, ttlSeconds, fatalError, mainTitle };
  if (typeof module !== "undefined") module.exports = FlickLookup;
  else root.FlickLookup = FlickLookup;
})(typeof self !== "undefined" ? self : globalThis);
