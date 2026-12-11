// Run: node test/background.test.js
// Loads background.js with fake chrome.* APIs and a fake network, and checks
// how it picks a source, caches, and backs off when rate limited.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const API = "https://api.test";

function load({ ownKey = null, apiUrl = API, net }) {
  const local = {};
  const sync = ownKey ? { omdbKey: ownKey } : {};
  const area = (store) => ({
    async get(keys) {
      if (keys == null) return { ...store };
      const list = Array.isArray(keys) ? keys : [keys];
      return Object.fromEntries(list.filter((k) => k in store).map((k) => [k, store[k]]));
    },
    async set(obj) {
      Object.assign(store, obj);
    },
    async remove(keys) {
      for (const k of [].concat(keys)) delete store[k];
    },
  });
  let onMessage;
  const requests = [];
  const ctx = {
    console,
    URL,
    crypto: { randomUUID: () => "11111111-2222-3333-4444-555555555555" },
    fetch: async (url, opts = {}) => {
      requests.push({ url: String(url), headers: opts.headers || {} });
      const { status = 200, body } = net(new URL(String(url)));
      return { status, ok: status < 400, json: async () => body };
    },
    chrome: {
      storage: { local: area(local), sync: area(sync) },
      runtime: { onMessage: { addListener: (f) => (onMessage = f) }, onInstalled: { addListener() {} }, openOptionsPage() {} },
      action: { onClicked: { addListener() {} } },
    },
  };
  ctx.self = ctx;
  ctx.importScripts = (...files) => {
    for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
  };
  vm.createContext(ctx);
  const src = fs.readFileSync(path.join(ROOT, "background.js"), "utf8").replace(/^const API_URL = ".*";$/m, `const API_URL = ${JSON.stringify(apiUrl)};`);
  vm.runInContext(src, ctx, { filename: "background.js" });

  const ask = (title, year = null, kind = null) =>
    new Promise((resolve) => onMessage({ type: "getRatings", title, year, kind }, {}, resolve));
  return { ask, requests, local };
}

// Results come from another vm context, so compare plain copies.
const same = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);

const RATED = { title: "Dune: Part Two", year: "2024", imdbId: "tt15239678", imdb: "8.5", rt: "92%", metacritic: "79" };

let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log("ok  ", name);
  } catch (e) {
    failed++;
    console.log("FAIL", name, "→", e.message);
  }
}

(async () => {
  await check("uses the worker when no own key, with an install ID, and caches", async () => {
    const { ask, requests } = load({ net: () => ({ body: RATED }) });
    const r = await ask("Dune: Part Two", "2024");
    assert.strictEqual(r.imdb, "8.5");
    assert.ok(requests[0].url.startsWith(`${API}/ratings?title=Dune`));
    assert.ok(!requests[0].url.includes("apikey"), "no key in worker requests");
    assert.strictEqual(requests[0].headers["X-Flick-Install"], "11111111-2222-3333-4444-555555555555");
    await ask("Dune: Part Two", "2024");
    assert.strictEqual(requests.length, 1, "second ask served from local cache");
  });

  await check("own key goes straight to OMDb, not the worker", async () => {
    const { ask, requests } = load({
      ownKey: "mykey",
      net: (u) => ({
        body:
          u.hostname === "www.omdbapi.com"
            ? { Response: "True", Title: "Dune: Part Two", Year: "2024", imdbID: "tt1", imdbRating: "8.5", Ratings: [] }
            : { error: "should not be called" },
      }),
    });
    const r = await ask("Dune: Part Two", "2024");
    assert.strictEqual(r.imdb, "8.5");
    assert.ok(requests.every((q) => q.url.startsWith("https://www.omdbapi.com/")));
    assert.strictEqual(new URL(requests[0].url).searchParams.get("apikey"), "mykey");
  });

  await check("no worker and no own key → NO_KEY", async () => {
    const { ask } = load({ apiUrl: "", net: () => ({ body: {} }) });
    same(await ask("Dune"), { error: "NO_KEY" });
  });

  await check("worker 429 → RATE_LIMITED, then backs off without calling", async () => {
    const { ask, requests } = load({ net: () => ({ status: 429, body: { error: "RATE_LIMITED", scope: "shared" } }) });
    same(await ask("Dune"), { error: "RATE_LIMITED", ownKey: false });
    await ask("Wicked");
    assert.strictEqual(requests.length, 1, "no request during back-off");
  });

  await check("worker per-IP 429 → short back-off, retried after a minute", async () => {
    const { ask, requests, local } = load({ net: () => ({ status: 429, body: { error: "RATE_LIMITED", scope: "ip" } }) });
    same(await ask("Dune"), { error: "RATE_LIMITED", ownKey: false });
    const wait = local.rateLimitedUntil - Date.now();
    assert.ok(wait > 0 && wait <= 60 * 1000, `back-off should be about a minute, was ${wait}ms`);
    assert.strictEqual(requests.length, 1);
  });

  await check("worker down → SERVICE_DOWN", async () => {
    const { ask } = load({ net: () => ({ status: 502, body: { error: "SERVER_ERROR" } }) });
    same(await ask("Dune"), { error: "SERVICE_DOWN" });
  });

  console.log(failed ? `${failed} failed` : "all passed");
  process.exit(failed ? 1 : 0);
})();
