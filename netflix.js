// Content script for netflix.com: finds the open title (detail modal or
// /title/ page), asks the background worker for ratings, and shows a badge.
//
// Netflix's class names change between releases, so every lookup below tries
// several selectors. If the badge stops appearing, update these lists first.

(() => {
  const { first, runSite } = window.FlickRatings;

  const CONTAINER_SELECTORS = [
    ".previewModal--container.detail-modal", // detail modal on /browse?jbv=…
    ".detail-modal-container",
    '[data-uia="previewModal-wrapper"]',
    ".title-info", // logged-out /title/… page
    "main",
  ];

  const TITLE_SELECTORS = [
    ".previewModal--player-titleTreatment-logo[alt]", // title-art image
    ".about-header strong", // "About <Title>" section
    ".previewModal--section-header strong",
    '[data-uia="title-info-title"]',
    "h1.title-title",
    "h1",
  ];

  const METADATA_SELECTORS = [
    ".videoMetadata--container",
    '[data-uia="videoMetadata--container"]',
    ".previewModal--detailsMetadata-left",
    '[data-uia="title-info-metadata-wrapper"]',
    ".title-info-metadata-wrapper",
  ];

  const ANCHOR_SELECTORS = [
    ".previewModal--detailsMetadata-left",
    ".videoMetadata--container",
    '[data-uia="title-info-metadata-wrapper"]',
    ".title-info-metadata-wrapper",
  ];

  function isTitleView() {
    const { pathname, search } = location;
    return /^\/(\w{2}(-\w{2})?\/)?title\/\d+/.test(pathname) || new URLSearchParams(search).has("jbv");
  }

  function findContainer() {
    for (const s of CONTAINER_SELECTORS) {
      const el = document.querySelector(s);
      if (el && first(el, TITLE_SELECTORS)) return el;
    }
    return null;
  }

  function extract(container) {
    const titleEl = first(container, TITLE_SELECTORS);
    let title = (titleEl?.getAttribute("alt") || titleEl?.textContent || "").trim();
    title = title.replace(/^About\s+/i, "");
    if (!title) return null;

    const meta = first(container, METADATA_SELECTORS)?.textContent || "";
    const year = meta.match(/\b(19|20)\d{2}\b/)?.[0] || null;
    const kind = /\b(Seasons?|Episodes?|Limited Series|Parts?)\b/i.test(meta) ? "series" : null;
    return { title, year, kind };
  }

  runSite("netflix", () => {
    if (!isTitleView()) return null;
    const container = findContainer();
    const info = container && extract(container);
    if (!info) return null;
    return {
      info,
      insert: (badge) => (first(container, ANCHOR_SELECTORS) || container).prepend(badge),
    };
  });
})();
