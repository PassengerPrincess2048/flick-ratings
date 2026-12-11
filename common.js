// Shared helpers for the site scripts (netflix.js, youtube.js).
// Loaded first in every content_scripts entry, so it sets a global.

(() => {
  const BADGE_CLASS = "flick-ratings-badge";
  const SVG_NS = "http://www.w3.org/2000/svg";

  function first(root, selectors) {
    for (const s of selectors) {
      const el = root.querySelector(s);
      if (el) return el;
    }
    return null;
  }

  // Icons are built with createElementNS rather than innerHTML: YouTube
  // enforces Trusted Types, which blocks innerHTML strings.
  function svg(size, viewBox, shapes) {
    const el = document.createElementNS(SVG_NS, "svg");
    el.setAttribute("width", size);
    el.setAttribute("height", size);
    el.setAttribute("viewBox", viewBox);
    el.setAttribute("aria-hidden", "true");
    el.classList.add("flick-mark");
    for (const [tag, attrs, text] of shapes) {
      const s = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
      if (text) s.textContent = text;
      el.append(s);
    }
    return el;
  }

  // Simple stand-ins for each site's mark — not the official logo files.
  const ICONS = {
    fresh: () =>
      svg(16, "0 0 16 16", [
        ["circle", { cx: 8, cy: 9, r: 6, fill: "#FA320A" }],
        ["path", { d: "M5 3.5 Q8 5 11 3.5 Q9 5.5 8 4.5 Q7 5.5 5 3.5Z", fill: "#00912D" }],
      ]),
    rotten: () =>
      svg(16, "0 0 16 16", [
        [
          "path",
          {
            d: "M8 3.2 C9.6 3.2 10.4 4.4 11.6 4.1 C12.9 3.8 13.6 5 12.9 6.1 C12.4 6.9 13.8 7.6 13.6 8.9 C13.4 10.1 12.1 10.2 11.7 11 C11.3 11.9 11.4 13.2 10.1 13.1 C9.1 13 8.8 12.2 8 12.4 C7 12.6 6.6 13.6 5.4 13.1 C4.4 12.7 4.9 11.5 4.1 11 C3.2 10.4 2.2 10.1 2.5 8.8 C2.7 7.8 3.8 7.7 3.6 6.6 C3.4 5.5 3.9 4.4 5.1 4.6 C6.3 4.8 6.6 3.2 8 3.2Z",
            fill: "#0AC855",
          },
        ],
        ["circle", { cx: 2.4, cy: 5, r: 0.9, fill: "#0AC855" }],
        ["circle", { cx: 13.8, cy: 12.6, r: 0.8, fill: "#0AC855" }],
      ]),
    metacritic: () =>
      svg(17, "0 0 18 18", [
        ["circle", { cx: 9, cy: 9, r: 8, fill: "#F2C94C" }],
        ["circle", { cx: 9, cy: 9, r: 6.3, fill: "#111" }],
        ["text", { x: 9, y: 12.2, "text-anchor": "middle", "font-family": "Arial, sans-serif", "font-weight": 700, "font-size": 9, fill: "#fff" }, "m"],
      ]),
    imdb: () => {
      const el = document.createElement("span");
      el.className = "flick-mark flick-imdb-mark";
      el.textContent = "IMDb";
      return el;
    },
  };

  function el(tag, className, text) {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text != null) e.textContent = text;
    return e;
  }

  // A chip is: [mark] [value]. `missing` dims the mark and shows a dash.
  function scoreChip(mark, value, { missing = false, extraClass = "" } = {}) {
    const c = el("span", `flick-chip ${missing ? "flick-missing" : ""} ${extraClass}`.trim());
    c.append(mark, typeof value === "string" ? el("span", "flick-value", value) : value);
    return c;
  }

  function textChip(text, extraClass = "") {
    return el("span", `flick-chip flick-text ${extraClass}`.trim(), text);
  }

  function link(child, href) {
    const a = document.createElement("a");
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.addEventListener("click", (e) => e.stopPropagation());
    a.append(child);
    return a;
  }

  // Metacritic's own colour bands.
  function mcBand(score) {
    if (score >= 61) return "good";
    if (score >= 40) return "mixed";
    return "bad";
  }

  function newBadge(info, site) {
    const badge = el("div", `${BADGE_CLASS} flick-site-${site}`);
    badge.dataset.title = info.title;
    return badge;
  }

  // Grey placeholder chips shown while the lookup runs.
  function buildLoadingBadge(info, site) {
    const badge = newBadge(info, site);
    badge.classList.add("flick-loading");
    badge.setAttribute("aria-label", "Loading ratings");
    for (const w of [62, 62, 56]) {
      const s = el("span", "flick-skeleton");
      s.style.width = `${w}px`;
      badge.append(s);
    }
    return badge;
  }

  // Builds the badge for a lookup result. `info.title` is what we searched
  // for; it's stored on the badge so callers can skip re-renders.
  function buildBadge(info, data, site) {
    const badge = newBadge(info, site);

    if (data.error === "NO_KEY") {
      const c = textChip("Add your OMDb key to see ratings →", "flick-setup");
      c.addEventListener("click", (e) => {
        e.stopPropagation();
        chrome.runtime.sendMessage({ type: "openOptions" });
      });
      badge.append(c);
      return badge;
    }
    if (data.error === "RATE_LIMITED") {
      const c = textChip("Daily ratings limit reached · Try again later", "flick-limited");
      c.title = data.ownKey
        ? "Your OMDb key has used up today's lookups. Ratings you've already seen still show."
        : "The shared ratings service is busy or has used up its lookups for now. Ratings you've already seen still show. Click to add your own free OMDb key and skip the shared limit.";
      if (!data.ownKey) {
        c.classList.add("flick-clickable");
        c.addEventListener("click", (e) => {
          e.stopPropagation();
          chrome.runtime.sendMessage({ type: "openOptions" });
        });
      }
      badge.append(c);
      return badge;
    }
    if (data.error) {
      const messages = {
        INVALID_KEY: "Your OMDb key isn't working · Check settings",
        SERVICE_DOWN: "Ratings service unavailable · Try again later",
        OFFLINE: "Can't reach the ratings service",
        RELOAD: "Flick Ratings was updated · Reload this page",
      };
      badge.append(textChip(messages[data.error] || `Ratings unavailable: ${data.error}`, "flick-dim"));
      return badge;
    }
    if (data.notFound) {
      badge.append(textChip(`No ratings found for "${info.title}"`, "flick-dim"));
      return badge;
    }

    // Always show all three, so a missing score reads as "not rated yet"
    // rather than a broken extension. OMDb often lags on new releases.
    const missing = "Not in OMDb yet — new releases can take a while";

    const imdb = scoreChip(ICONS.imdb(), data.imdb || "–", { missing: !data.imdb });
    imdb.title = data.imdb
      ? `IMDb user rating out of 10${data.imdbVotes ? ` (${data.imdbVotes} votes)` : ""}. Click to open on IMDb.`
      : `${missing}. Click to check on IMDb.`;
    badge.append(data.imdbId ? link(imdb, `https://www.imdb.com/title/${data.imdbId}/`) : imdb);

    // OMDb gives no Rotten Tomatoes or Metacritic page URL, and their URL
    // slugs can't be reliably guessed, so these open each site's search.
    const q = encodeURIComponent(data.title || info.title);

    // Rotten Tomatoes: fresh tomato at 60%+, rotten splat below.
    const rtPct = parseInt(data.rt, 10);
    const fresh = rtPct >= 60;
    const rt = data.rt
      ? scoreChip(fresh ? ICONS.fresh() : ICONS.rotten(), data.rt)
      : scoreChip(ICONS.fresh(), "–", { missing: true });
    rt.title = data.rt
      ? `Rotten Tomatoes: ${data.rt} of critics' reviews are positive (${fresh ? "Fresh" : "Rotten"}). Click to search Rotten Tomatoes.`
      : `${missing}. Click to search Rotten Tomatoes.`;
    badge.append(link(rt, `https://www.rottentomatoes.com/search?search=${q}`));

    // Metacritic: score in a solid box coloured by Metacritic's bands.
    const mcScore = parseInt(data.metacritic, 10);
    const box = data.metacritic
      ? el("span", `flick-mc-box flick-mc-${mcBand(mcScore)}`, data.metacritic)
      : el("span", "flick-mc-box flick-mc-none", "–");
    const mc = scoreChip(ICONS.metacritic(), box, { missing: !data.metacritic, extraClass: "flick-mc-chip" });
    mc.title = data.metacritic
      ? "Metacritic: weighted average of critics' scores, out of 100. Click to search Metacritic."
      : `${missing}. Click to search Metacritic.`;
    badge.append(link(mc, `https://www.metacritic.com/search/${q}/`));

    // On YouTube the title is guessed from the video name, so show what
    // it matched. On Netflix, only mention it in a tooltip.
    const matched = data.title ? `${data.title} (${data.year})` : "";
    if (site === "youtube" && matched) badge.append(el("span", "flick-matched", matched));
    else if (matched) badge.title = `Matched: ${matched}`;

    return badge;
  }

  function removeBadges(root = document) {
    root.querySelectorAll(`.${BADGE_CLASS}`).forEach((b) => b.remove());
  }

  function findBadge(root = document) {
    return root.querySelector(`.${BADGE_CLASS}`);
  }

  function getRatings(info) {
    return chrome.runtime.sendMessage({ type: "getRatings", ...info });
  }

  // Runs `fn` whenever the page's DOM changes: after `delay` ms of quiet,
  // but at least every `maxWait` ms, so pages that never go quiet (a playing
  // preview updating subtitles) still get checked. Returns a function that
  // schedules a run; `.stop()` on it disconnects.
  function watch(fn, delay = 300, maxWait = 1000) {
    let timer = null;
    let firstAt = 0;
    const run = () => {
      timer = null;
      firstAt = 0;
      fn();
    };
    const schedule = () => {
      const now = Date.now();
      if (!firstAt) firstAt = now;
      clearTimeout(timer);
      timer = setTimeout(run, Math.max(0, Math.min(delay, firstAt + maxWait - now)));
    };
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    schedule();
    schedule.stop = () => {
      observer.disconnect();
      clearTimeout(timer);
    };
    return schedule;
  }

  // False once the extension has been reloaded or updated while this tab
  // stayed open: this copy of the script can no longer reach it.
  function extensionAlive() {
    try {
      return !!chrome.runtime?.id;
    } catch {
      return false;
    }
  }

  const RETRY_AFTER_MS = 5000;

  // Wires up a site. `detect()` looks at the current page and returns
  //   { info: { title, year, kind }, insert: (badgeEl) => void }
  // or null when no title is showing. This handles everything else: the
  // loading state, skipping repeat lookups, dropping stale results when the
  // user moves to another title mid-lookup (all these sites are single-page
  // apps that swap content without reloading), and waiting a little before
  // retrying a lookup that failed.
  function runSite(site, detect) {
    let pending = null;
    let stopped = false;
    const failedAt = new Map();
    let schedule = null;

    // The extension was reloaded under this tab. Say so once and stop,
    // rather than retrying a lookup that can never work.
    function stopForReload() {
      stopped = true;
      schedule?.stop();
      const ctx = detect();
      removeBadges();
      if (ctx) ctx.insert(buildBadge(ctx.info, { error: "RELOAD" }, site));
    }

    function failed(title) {
      failedAt.set(title, Date.now());
      setTimeout(() => schedule?.(), RETRY_AFTER_MS);
    }

    async function update() {
      if (stopped) return;
      if (!extensionAlive()) return stopForReload();
      const ctx = detect();
      if (!ctx) {
        removeBadges();
        return;
      }
      const { info } = ctx;
      if (findBadge()?.dataset.title === info.title || pending === info.title) return;
      if (Date.now() - (failedAt.get(info.title) || 0) < RETRY_AFTER_MS) return;

      pending = info.title;
      removeBadges();
      ctx.insert(buildLoadingBadge(info, site));
      let data;
      try {
        data = await getRatings(info);
      } catch {
        data = null;
      }
      pending = null;
      if (!extensionAlive()) return stopForReload();
      const now = detect();
      if (now?.info.title !== info.title) return; // user moved on
      removeBadges();
      if (data) now.insert(buildBadge(info, data, site));
      else failed(info.title);
    }

    schedule = watch(update);
    return schedule;
  }

  // Strips invisible direction/joiner characters some sites put in titles.
  function cleanText(s) {
    return (s || "").replace(/[​-‏⁠﻿]/g, "").replace(/\s+/g, " ").trim();
  }

  function findYear(text) {
    return (text || "").match(/\b(19|20)\d{2}\b/)?.[0] || null;
  }

  window.FlickRatings = {
    first, buildBadge, buildLoadingBadge, removeBadges, findBadge, getRatings, watch,
    runSite, cleanText, findYear,
  };
})();
