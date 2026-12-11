// Flick Ratings API — a Cloudflare Worker that holds the shared OMDb key so
// it never ships inside the extension.
//
//   GET /ratings?title=Dune%3A%20Part%20Two&year=2024&kind=   → rating JSON
//   GET /health                                               → { ok: true }
//
// Protections:
//   - The OMDb key is a Worker secret (OMDB_KEY), never sent to clients.
//   - Results are cached at Cloudflare's edge (7 days, 1 day if incomplete),
//     so a popular title costs one OMDb request, not one per user.
//   - Each install (X-Flick-Install header, else IP) is rate limited, and so
//     is each IP address, so inventing new install IDs doesn't get around it.
//   - When OMDb says the shared daily limit is used up, the worker stops
//     calling it for an hour and answers RATE_LIMITED.

import Lookup from "../../lookup.js";

const { lookupRatings, omdbFetcher, ttlSeconds } = Lookup;

const CACHE_ORIGIN = "https://flick-ratings.cache";
const OMDB_LIMITED_KEY = `${CACHE_ORIGIN}/omdb-limited`;
const OMDB_LIMIT_BACKOFF_S = 60 * 60;

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}

// Accepts only what the extension sends; rejects anything odd.
function readQuery(url) {
  const title = (url.searchParams.get("title") || "").replace(/\s+/g, " ").trim();
  const year = (url.searchParams.get("year") || "").trim();
  const kind = (url.searchParams.get("kind") || "").trim();
  if (!title || title.length > 200) return null;
  if (year && !/^(19|20)\d{2}$/.test(year)) return null;
  if (kind && kind !== "series" && kind !== "movie") return null;
  return { title, year: year || null, kind: kind || null };
}

function cacheKey({ title, year, kind }) {
  // Versioned so a matching change doesn't serve old cached results.
  const u = new URL(`${CACHE_ORIGIN}/v2/ratings`);
  u.searchParams.set("t", title.toLowerCase());
  u.searchParams.set("y", year || "");
  u.searchParams.set("k", kind || "");
  return new Request(u.toString());
}

function clientId(request) {
  const install = request.headers.get("X-Flick-Install") || "";
  if (/^[a-f0-9-]{16,64}$/i.test(install)) return `install:${install}`;
  return `ip:${request.headers.get("CF-Connecting-IP") || "unknown"}`;
}

function originAllowed(request, env) {
  if (!env.ALLOWED_ORIGINS) return true; // not configured: allow all
  const origin = request.headers.get("Origin");
  if (!origin) return true; // non-browser clients; rate limits still apply
  return env.ALLOWED_ORIGINS.split(",").map((s) => s.trim()).includes(origin);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/health") return json({ ok: true });
    if (url.pathname !== "/ratings") return json({ error: "NOT_FOUND" }, 404);
    if (request.method !== "GET") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
    if (!originAllowed(request, env)) return json({ error: "FORBIDDEN" }, 403);

    const query = readQuery(url);
    if (!query) return json({ error: "BAD_REQUEST" }, 400);

    const cache = env.TEST_CACHE || caches.default;

    // 1. Cached? Cache hits don't count against anyone's rate limit.
    const key = cacheKey(query);
    const hit = await cache.match(key);
    if (hit) return json(await hit.json(), 200, { "x-flick-cache": "hit" });

    // 2. Rate limits (Cloudflare rate limiting bindings): per IP address,
    //    then per install.
    if (env.IP_LIMITER) {
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const { success } = await env.IP_LIMITER.limit({ key: `ip:${ip}` });
      if (!success) return json({ error: "RATE_LIMITED", scope: "ip" }, 429);
    }
    if (env.LIMITER) {
      const { success } = await env.LIMITER.limit({ key: clientId(request) });
      if (!success) return json({ error: "RATE_LIMITED", scope: "install" }, 429);
    }

    // 3. Shared OMDb quota used up recently? Don't keep hammering it.
    if (await cache.match(new Request(OMDB_LIMITED_KEY))) {
      return json({ error: "RATE_LIMITED", scope: "shared" }, 429);
    }

    if (!env.OMDB_KEY) {
      console.error("OMDB_KEY secret is not set");
      return json({ error: "SERVER_ERROR" }, 500);
    }

    // 4. Look it up.
    const data = await lookupRatings(query, omdbFetcher(env.OMDB_KEY));

    if (data.error === "RATE_LIMITED") {
      ctx.waitUntil(
        cache.put(
          new Request(OMDB_LIMITED_KEY),
          new Response("1", { headers: { "cache-control": `max-age=${OMDB_LIMIT_BACKOFF_S}` } }),
        ),
      );
      return json({ error: "RATE_LIMITED", scope: "shared" }, 429);
    }
    if (data.error) {
      console.error("OMDb error:", data.error);
      return json({ error: "SERVER_ERROR" }, 502);
    }

    ctx.waitUntil(
      cache.put(
        key,
        new Response(JSON.stringify(data), {
          headers: { "content-type": "application/json", "cache-control": `max-age=${ttlSeconds(data)}` },
        }),
      ),
    );
    return json(data, 200, { "x-flick-cache": "miss" });
  },
};
