// Run: node worker/test.mjs   (no Cloudflare account needed)
// Exercises the worker with a fake OMDb, fake edge cache and fake limiter.
import assert from "node:assert";
import worker from "./src/index.js";

const SECRET = "test-secret-key-123";

function makeEnv({ limiterAllows = true, ipLimiterAllows = true, omdb }) {
  const store = new Map();
  const cache = {
    async match(req) {
      const v = store.get(req.url);
      return v ? new Response(v) : undefined;
    },
    async put(req, res) {
      store.set(req.url, await res.text());
    },
  };
  const calls = [];
  const limits = [];
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    calls.push(Object.fromEntries(u.searchParams));
    return new Response(JSON.stringify(omdb(u.searchParams)), { status: 200 });
  };
  return {
    env: {
      OMDB_KEY: SECRET,
      TEST_CACHE: cache,
      LIMITER: { limit: async ({ key }) => (limits.push(key), { success: limiterAllows }) },
      IP_LIMITER: { limit: async ({ key }) => (limits.push(key), { success: ipLimiterAllows }) },
    },
    calls,
    limits,
  };
}

async function call(env, qs, headers = {}) {
  const pending = [];
  const res = await worker.fetch(new Request(`https://api.test/ratings?${qs}`, { headers }), env, {
    waitUntil: (p) => pending.push(p),
  });
  await Promise.all(pending);
  const text = await res.text();
  assert.ok(!text.includes(SECRET), "response must never contain the key");
  return { status: res.status, body: JSON.parse(text), cache: res.headers.get("x-flick-cache") };
}

const DUNE = {
  Response: "True",
  Title: "Dune: Part Two",
  Year: "2024",
  imdbID: "tt15239678",
  imdbRating: "8.5",
  imdbVotes: "700,000",
  Type: "movie",
  Ratings: [
    { Source: "Rotten Tomatoes", Value: "92%" },
    { Source: "Metacritic", Value: "79/100" },
  ],
};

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

await check("lookup, then served from cache", async () => {
  const { env, calls } = makeEnv({ omdb: () => DUNE });
  const a = await call(env, "title=Dune%3A%20Part%20Two&year=2024");
  assert.strictEqual(a.status, 200);
  assert.strictEqual(a.cache, "miss");
  assert.strictEqual(a.body.imdb, "8.5");
  assert.strictEqual(a.body.metacritic, "79");
  const before = calls.length;
  const b = await call(env, "title=Dune%3A%20Part%20Two&year=2024");
  assert.strictEqual(b.cache, "hit");
  assert.strictEqual(calls.length, before, "cache hit must not call OMDb");
});

await check("key is sent to OMDb, not to the client", async () => {
  const { env, calls } = makeEnv({ omdb: () => DUNE });
  await call(env, "title=Dune%3A%20Part%20Two");
  assert.strictEqual(calls[0].apikey, SECRET);
});

await check("bad requests rejected", async () => {
  const { env } = makeEnv({ omdb: () => DUNE });
  assert.strictEqual((await call(env, "")).status, 400);
  assert.strictEqual((await call(env, "title=Dune&year=abcd")).status, 400);
  assert.strictEqual((await call(env, "title=Dune&kind=podcast")).status, 400);
  assert.strictEqual((await call(env, "title=" + "x".repeat(201))).status, 400);
});

await check("per-install rate limit → 429 install", async () => {
  const { env, calls } = makeEnv({ limiterAllows: false, omdb: () => DUNE });
  const r = await call(env, "title=Dune", { "X-Flick-Install": "0123456789abcdef0123" });
  assert.strictEqual(r.status, 429);
  assert.deepStrictEqual(r.body, { error: "RATE_LIMITED", scope: "install" });
  assert.strictEqual(calls.length, 0);
});

await check("per-IP rate limit → 429 ip, even with a fresh install ID", async () => {
  const { env, calls } = makeEnv({ ipLimiterAllows: false, omdb: () => DUNE });
  const r = await call(env, "title=Dune", { "X-Flick-Install": "fedcba9876543210fedc", "CF-Connecting-IP": "203.0.113.7" });
  assert.strictEqual(r.status, 429);
  assert.deepStrictEqual(r.body, { error: "RATE_LIMITED", scope: "ip" });
  assert.strictEqual(calls.length, 0);
});

await check("both limits are checked: by IP and by install", async () => {
  const { env, limits } = makeEnv({ omdb: () => DUNE });
  await call(env, "title=Dune", { "X-Flick-Install": "0123456789abcdef0123", "CF-Connecting-IP": "203.0.113.7" });
  assert.deepStrictEqual(limits, ["ip:203.0.113.7", "install:0123456789abcdef0123"]);
});

await check("cache hits skip both limits", async () => {
  const { env, limits } = makeEnv({ omdb: () => DUNE });
  await call(env, "title=Dune");
  const before = limits.length;
  await call(env, "title=Dune");
  assert.strictEqual(limits.length, before);
});

await check("OMDb limit → 429 shared, then backs off without calling OMDb", async () => {
  const { env, calls } = makeEnv({ omdb: () => ({ Response: "False", Error: "Request limit reached!" }) });
  const r = await call(env, "title=Dune");
  assert.strictEqual(r.status, 429);
  assert.strictEqual(r.body.scope, "shared");
  const before = calls.length;
  const r2 = await call(env, "title=Wicked");
  assert.strictEqual(r2.status, 429);
  assert.strictEqual(calls.length, before, "should not call OMDb during back-off");
});

await check("OMDb returns a different film for t= → falls back to fuzzy search", async () => {
  const { env } = makeEnv({
    omdb: (p) => {
      if (p.get("t")) return { Response: "True", Title: "Wicked Little Letters", Year: "2023", imdbID: "tt1", Type: "movie" };
      if (p.get("s")) return { Response: "True", Search: [{ Title: "Wicked", Year: "2024", imdbID: "tt2", Type: "movie" }] };
      if (p.get("i") === "tt2") return { Response: "True", Title: "Wicked", Year: "2024", imdbID: "tt2", imdbRating: "7.5", Ratings: [] };
      return { Response: "False", Error: "Movie not found!" };
    },
  });
  const r = await call(env, "title=Wicked&year=2024");
  assert.strictEqual(r.body.title, "Wicked");
  assert.strictEqual(r.body.imdbId, "tt2");
});

await check("unrated full-title match → tries the main title (Glass Onion)", async () => {
  const { env } = makeEnv({
    omdb: (p) => {
      const t = p.get("t");
      if (t === "Glass Onion: A Knives Out Mystery")
        return { Response: "True", Title: "Glass Onion: A Knives Out Mystery (2022)", Year: "2022", imdbID: "tt24734444", imdbRating: "N/A", Ratings: [{ Source: "Rotten Tomatoes", Value: "91%" }] };
      if (t === "Glass Onion")
        return { Response: "True", Title: "Glass Onion", Year: "2022", imdbID: "tt11564570", imdbRating: "7.1", Ratings: [{ Source: "Metacritic", Value: "81/100" }] };
      return { Response: "False", Error: "Movie not found!" };
    },
  });
  const r = await call(env, "title=Glass%20Onion%3A%20A%20Knives%20Out%20Mystery&year=2022");
  assert.strictEqual(r.body.imdbId, "tt11564570");
  assert.strictEqual(r.body.imdb, "7.1");
});

await check("main title from another year is not used", async () => {
  const { env } = makeEnv({
    omdb: (p) => {
      const t = p.get("t");
      if (t === "Dorothy: The Return") return { Response: "True", Title: "Dorothy: The Return", Year: "2026", imdbID: "tt1", imdbRating: "N/A", Ratings: [] };
      if (t === "Dorothy") return { Response: "True", Title: "Dorothy", Year: "2008", imdbID: "tt2", imdbRating: "6.0", Ratings: [] };
      return { Response: "False", Error: "Movie not found!" };
    },
  });
  const r = await call(env, "title=Dorothy%3A%20The%20Return&year=2026");
  assert.strictEqual(r.body.imdbId, "tt1");
});

await check("nothing close → notFound (not a wrong film)", async () => {
  const { env } = makeEnv({
    omdb: (p) =>
      p.get("s")
        ? { Response: "True", Search: [{ Title: "Snowpiercer", Year: "2013", imdbID: "tt3", Type: "movie" }] }
        : { Response: "False", Error: "Movie not found!" },
  });
  const r = await call(env, "title=Clashing%20Through%20the%20Snow");
  assert.deepStrictEqual(r.body, { notFound: true });
});

await check("bad server key → 502 without leaking details", async () => {
  const { env } = makeEnv({ omdb: () => ({ Response: "False", Error: "Invalid API key!" }) });
  const r = await call(env, "title=Dune");
  assert.strictEqual(r.status, 502);
  assert.deepStrictEqual(r.body, { error: "SERVER_ERROR" });
});

await check("origin lock rejects other origins when configured", async () => {
  const { env } = makeEnv({ omdb: () => DUNE });
  env.ALLOWED_ORIGINS = "chrome-extension://abc";
  assert.strictEqual((await call(env, "title=Dune", { Origin: "https://evil.example" })).status, 403);
  assert.strictEqual((await call(env, "title=Dune", { Origin: "chrome-extension://abc" })).status, 200);
});

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
