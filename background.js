// Service worker: looks up ratings on OMDb and caches them.

// The bundled OMDb key lives in config.js, which is git-ignored so the key
// isn't published in the open-source repo. It IS readable inside the
// installed extension, as with any key shipped in client code. Users can
// set their own key in settings, which takes priority.
try {
  importScripts("config.js");
} catch {
  // No config.js (e.g. a fresh clone): users must add their own key.
}
const BUNDLED_KEY = (self.FLICK_CONFIG && self.FLICK_CONFIG.omdbKey) || "";

importScripts("matching.js");
const { titleSimilarity, yearDistance, pickBest, MIN_TITLE_SIMILARITY } = self.FlickMatching;

const HIT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MISS_TTL_MS = 24 * 60 * 60 * 1000; // 1 day — retry partial / not-found titles daily
const RATE_LIMIT_BACKOFF_MS = 60 * 60 * 1000; // after a "limit reached", wait an hour before trying again

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason !== "install") return;
  if (!(await getKey())) chrome.runtime.openOptionsPage();
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "openOptions") {
    chrome.runtime.openOptionsPage();
    return;
  }
  if (msg?.type === "getRatings") {
    getRatings(msg.title, msg.year, msg.kind)
      .then(sendResponse)
      .catch((err) => sendResponse({ error: String(err.message || err) }));
    return true; // keep the channel open for the async response
  }
  if (msg?.type === "testKey") {
    omdbFetch({ i: "tt0111161" }, msg.key)
      .then((data) => sendResponse({ ok: data.Response === "True", error: data.Error }))
      .catch((err) => sendResponse({ ok: false, error: String(err.message || err) }));
    return true;
  }
  if (msg?.type === "keyStatus") {
    chrome.storage.sync.get("omdbKey").then(({ omdbKey }) =>
      sendResponse({ hasOwnKey: !!omdbKey, hasBundledKey: !!BUNDLED_KEY }),
    );
    return true;
  }
});

// The user's own key wins; otherwise the shared bundled key.
async function getKey() {
  const { omdbKey } = await chrome.storage.sync.get("omdbKey");
  return { key: omdbKey || BUNDLED_KEY, own: !!omdbKey };
}

async function getRatings(title, year, kind) {
  if (!title) return { error: "No title" };

  // "r2:" — bumped from "r:" so results cached before the partial-ratings
  // change are fetched again.
  const cacheKey = `r2:${title.toLowerCase()}|${year || ""}|${kind || ""}`;
  const cached = (await chrome.storage.local.get(cacheKey))[cacheKey];
  if (cached && Date.now() - cached.at < ttl(cached.data)) {
    return cached.data;
  }

  const { key, own } = await getKey();
  if (!key) return { error: "NO_KEY" };

  // While rate-limited, don't hit OMDb at all. Serve a stale cached result
  // if there is one; otherwise tell the page.
  const { rateLimitedUntil = 0, rateLimitedKey } = await chrome.storage.local.get(["rateLimitedUntil", "rateLimitedKey"]);
  if (Date.now() < rateLimitedUntil && rateLimitedKey === key) {
    return cached ? cached.data : { error: "RATE_LIMITED", ownKey: own };
  }

  const data = await lookup(title, year, kind, key);
  if (data.error === "RATE_LIMITED") {
    await chrome.storage.local.set({ rateLimitedUntil: Date.now() + RATE_LIMIT_BACKOFF_MS, rateLimitedKey: key });
    return cached ? cached.data : { ...data, ownKey: own };
  }
  if (!data.error) await chrome.storage.local.set({ [cacheKey]: { at: Date.now(), data } });
  return data;
}

// Complete results keep for a week. Anything missing a score (new
// releases OMDb hasn't filled in yet) or not found is retried daily.
function ttl(data) {
  const complete = data.imdb && data.rt && data.metacritic;
  return complete ? HIT_TTL_MS : MISS_TTL_MS;
}

// OMDb reports problems in the JSON body ("Request limit reached!",
// "Invalid API key!"). Turn the ones that should stop the lookup into errors.
function fatalError(res) {
  if (!res.Error) return null;
  if (/limit/i.test(res.Error)) return { error: "RATE_LIMITED" };
  if (/api key/i.test(res.Error)) return { error: res.Error };
  return null;
}

// Try the most specific query first, then loosen it. Netflix shows the
// latest season's year for series, which often isn't OMDb's start year.
async function lookup(title, year, kind, key) {
  const query = { title, year, kind };

  // OMDb's exact-title lookup (t=) sometimes answers with a different film
  // that shares words, or a same-name remake from another decade. Only
  // trust it when the title is close and the year roughly fits.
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
    const res = await omdbFetch(params, key);
    if (res.Response === "True" && trustworthy(res)) return parse(res);
    const fatal = fatalError(res);
    if (fatal) return fatal;
  }

  // Fall back to a search and fuzzy-pick the closest result by title,
  // year and type. Catches near matches ("Mission: Impossible – Dead
  // Reckoning" vs OMDb's "... Part One", "&" vs "and", accents), and
  // returns "not found" rather than a wrong title when nothing is close.
  const searches = kind ? [{ s: title, type: kind }, { s: title }] : [{ s: title }];
  for (const params of searches) {
    const search = await omdbFetch(params, key);
    const fatal = fatalError(search);
    if (fatal) return fatal;
    const best = search.Response === "True" ? pickBest(query, search.Search) : null;
    if (!best) continue;
    const res = await omdbFetch({ i: best.imdbID }, key);
    if (res.Response === "True") return parse(res);
    const fatal2 = fatalError(res);
    if (fatal2) return fatal2;
  }
  return { notFound: true };
}

async function omdbFetch(params, key) {
  const url = new URL("https://www.omdbapi.com/");
  url.searchParams.set("apikey", key);
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
  const r = await fetch(url);
  // OMDb answers both "limit reached" and "invalid key" with 401 plus a
  // JSON body that says which, so read the body either way.
  try {
    return await r.json();
  } catch {
    return { Response: "False", Error: r.status === 401 ? "Invalid API key!" : `OMDb error ${r.status}` };
  }
}

function parse(res) {
  const find = (source) => res.Ratings?.find((r) => r.Source === source)?.Value;
  const imdb = res.imdbRating && res.imdbRating !== "N/A" ? res.imdbRating : null;
  return {
    title: res.Title,
    year: res.Year,
    imdbId: res.imdbID,
    imdb, // "7.8"
    imdbVotes: res.imdbVotes !== "N/A" ? res.imdbVotes : null,
    rt: find("Rotten Tomatoes") || null, // "92%"
    metacritic: find("Metacritic")?.split("/")[0] || null, // "74"
  };
}
