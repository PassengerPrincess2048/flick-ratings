// Content script for disneyplus.com: on a movie or series page, shows
// ratings above the details line.
//
// Disney+ needs a signed-in account to view, so these selectors are a first
// pass built around its page title ("Watch Moana 2 | Disney+") and may need
// adjusting against the live page. See CONTRIBUTING.md.

(() => {
  const { first, runSite, cleanText, findYear } = window.FlickRatings;

  const TITLE_SELECTORS = [
    '[data-testid="details-title-treatment"] img[alt]',
    'img[data-testid="title-treatment"][alt]',
    "h1 img[alt]",
    "h1",
  ];

  const METADATA_SELECTORS = [
    '[data-testid="details-metadata"]',
    '[data-testid="metadata"]',
    '[class*="metadata"]',
  ];

  function isDetailPage() {
    // Older UI: /movies/<slug>/<id>, /series/<slug>/<id>. Newer: /browse/entity-<id>.
    return /\/(movies|series|browse\/entity-)/.test(location.pathname);
  }

  function getTitle() {
    const el = first(document, TITLE_SELECTORS);
    const fromPage = cleanText(el?.getAttribute("alt") || el?.textContent);
    if (fromPage) return fromPage;
    // "Watch Moana 2 | Disney+"
    const m = cleanText(document.title).match(/^(?:Watch\s+)?(.+?)\s*\|\s*Disney\+/i);
    return m ? m[1] : "";
  }

  runSite("disneyplus", () => {
    if (!isDetailPage()) return null;
    const title = getTitle();
    if (!title) return null;

    const meta = first(document, METADATA_SELECTORS);
    const metaText = meta?.textContent || "";
    const isSeries = /\/series\//.test(location.pathname) || /\b\d+\s+seasons?\b|\bepisodes?\b/i.test(metaText);
    const anchor = meta || first(document, TITLE_SELECTORS)?.closest("h1, div");
    if (!anchor) return null;

    return {
      info: { title, year: findYear(metaText), kind: isSeries ? "series" : null },
      insert: (badge) => anchor.before(badge),
    };
  });
})();
