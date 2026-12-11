// Service worker: gets ratings and caches them.
//
// Where ratings come from:
//   - Normally: the Flick Ratings API (a Cloudflare Worker, see worker/),
//     which holds the shared OMDb key. No key ships in the extension.
//   - If the user adds their own OMDb key in settings: straight from OMDb,
//     using the same matching code (lookup.js) the worker uses.

// The Cloudflare Worker URL. Not a secret. If you fork this project, deploy
// your own worker and put its URL here and in manifest.json host_permissions.
const API_URL = "https://flick-ratings.flick-ratings.workers.dev";

importScripts("matching.js", "lookup.js");
const { lookupRatings, omdbFetcher, ttlSeconds } = self.FlickLookup;

const BACKOFF_MS = {
  install: 60 * 1000, // this install (or its IP) hit a per-minute limit
  shared: 60 * 60 * 1000, // the shared OMDb quota is used up for now
  own: 60 * 60 * 1000, // the user's own OMDb key is used up for now
};

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason !== "install") return;
  if (!(await getSource())) chrome.runtime.openOptionsPage();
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
    omdbFetcher(msg.key)({ i: "tt0111161" })
      .then((data) => sendResponse({ ok: data.Response === "True", error: data.Error }))
      .catch((err) => sendResponse({ ok: false, error: String(err.message || err) }));
    return true;
  }
  if (msg?.type === "keyStatus") {
    chrome.storage.sync.get("omdbKey").then(({ omdbKey }) =>
      sendResponse({ hasOwnKey: !!omdbKey, hasSharedService: !!API_URL }),
    );
    return true;
  }
});

// The user's own key wins; otherwise the shared API.
async function getSource() {
  const { omdbKey } = await chrome.storage.sync.get("omdbKey");
  if (omdbKey) return { type: "own", key: omdbKey, id: `own:${omdbKey}` };
  if (API_URL) return { type: "api", id: "api" };
  return null;
}

// A random ID per install, so the worker can rate-limit fairly per user
// without knowing who anyone is.
async function installId() {
  const { installId } = await chrome.storage.local.get("installId");
  if (installId) return installId;
  const id = crypto.randomUUID();
  await chrome.storage.local.set({ installId: id });
  return id;
}

async function fromApi({ title, year, kind }) {
  const url = new URL("/ratings", API_URL);
  url.searchParams.set("title", title);
  if (year) url.searchParams.set("year", year);
  if (kind) url.searchParams.set("kind", kind);
  let r;
  try {
    r = await fetch(url.toString(), { headers: { "X-Flick-Install": await installId() } });
  } catch {
    return { error: "OFFLINE" };
  }
  const body = await r.json().catch(() => ({}));
  if (r.status === 429) return { error: "RATE_LIMITED", scope: body.scope === "install" || body.scope === "ip" ? "install" : "shared" };
  if (!r.ok) return { error: "SERVICE_DOWN" };
  return body;
}

async function getRatings(title, year, kind) {
  if (!title) return { error: "No title" };

  // The number is bumped when matching changes, so older (possibly wrong)
  // results are fetched again. r3: main-title fallback ("Glass Onion").
  const cacheKey = `r3:${title.toLowerCase()}|${year || ""}|${kind || ""}`;
  const cached = (await chrome.storage.local.get(cacheKey))[cacheKey];
  if (cached && Date.now() - cached.at < ttlSeconds(cached.data) * 1000) {
    return cached.data;
  }

  const source = await getSource();
  if (!source) return { error: "NO_KEY" };
  const ownKey = source.type === "own";

  // While rate-limited, don't send requests at all. Serve a stale cached
  // result if there is one; otherwise tell the page.
  const { rateLimitedUntil = 0, rateLimitedSource } = await chrome.storage.local.get(["rateLimitedUntil", "rateLimitedSource"]);
  if (Date.now() < rateLimitedUntil && rateLimitedSource === source.id) {
    return cached ? cached.data : { error: "RATE_LIMITED", ownKey };
  }

  const query = { title, year, kind };
  const data = ownKey ? await lookupRatings(query, omdbFetcher(source.key)) : await fromApi(query);

  if (data.error === "RATE_LIMITED") {
    const backoff = ownKey ? BACKOFF_MS.own : BACKOFF_MS[data.scope] || BACKOFF_MS.shared;
    await chrome.storage.local.set({ rateLimitedUntil: Date.now() + backoff, rateLimitedSource: source.id });
    return cached ? cached.data : { error: "RATE_LIMITED", ownKey };
  }
  if (data.error) return cached ? cached.data : data;

  await chrome.storage.local.set({ [cacheKey]: { at: Date.now(), data } });
  return data;
}
