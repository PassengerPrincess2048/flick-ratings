// Content script for Prime Video (primevideo.com and amazon.*/gp/video):
// on a title's detail page, shows ratings above the IMDb / year row.
//
// Prime's class names are generated, so this relies on its
// data-automation-id / data-testid attributes, which have been stable.

(() => {
  const { first, runSite, cleanText, findYear } = window.FlickRatings;

  // Prime renders some blocks twice (one hidden), so pick the visible one.
  function visible(selector) {
    return [...document.querySelectorAll(selector)].find((el) => el.getClientRects().length > 0) || null;
  }

  function isDetailPage() {
    return /\/detail\//.test(location.pathname);
  }

  function getTitle() {
    const art = document.querySelector('h1[data-testid="title-art"] img[alt]');
    if (art?.alt) return cleanText(art.alt);
    const h1 = cleanText(document.querySelector("h1")?.textContent);
    if (h1) return h1;
    // "Prime Video: The Boys - Season 1"
    return cleanText(document.title.replace(/^Prime Video:\s*/i, "").replace(/\s*[-–]\s*Season\s+\d+.*$/i, ""));
  }

  runSite("primevideo", () => {
    if (!isDetailPage()) return null;
    const title = getTitle();
    if (!title) return null;

    const yearBadge = visible('[data-automation-id="release-year-badge"]');
    const anchorRow =
      visible('[data-automation-id="imdb-rating-badge"]')?.parentElement ||
      yearBadge?.parentElement ||
      visible('[data-automation-id="metadata-badge"]')?.parentElement;
    if (!anchorRow) return null;

    const rowText = anchorRow.textContent || "";
    const isSeries =
      /\b\d+\s+seasons?\b/i.test(rowText) ||
      /\bSeason\s+\d+/i.test(document.title) ||
      !!document.querySelector('[data-automation-id="btf-episodes-tab"]');

    return {
      info: { title, year: findYear(yearBadge?.textContent), kind: isSeries ? "series" : null },
      insert: (badge) => anchorRow.before(badge),
    };
  });
})();
