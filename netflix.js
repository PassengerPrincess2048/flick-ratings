// Content script for netflix.com: finds the open title (detail modal,
// /title/ page, or the preview card that pops up when you hover a tile),
// asks the background worker for ratings, and shows a badge.
//
// Netflix's class names change between releases, so every lookup below tries
// several selectors. If the badge stops appearing, update these lists first.

(() => {
  const { first, runSite, findYear } = window.FlickRatings;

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

  // The card Netflix shows when you rest on a tile. It has no year, so
  // matching leans on the title and type.
  const HOVER_CARD = ".previewModal--container.mini-modal";
  const HOVER_TITLE = ["img.previewModal--boxart[alt]", ".previewModal--player-titleTreatment-logo[alt]"];
  const HOVER_META = ['[data-uia="videoMetadata--container"]', ".videoMetadata--container"];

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
    return { title, year, kind: kindFrom(meta) };
  }

  function kindFrom(meta) {
    if (/\b(Shows?|Seasons?|Episodes?|Limited Series|Parts?)\b|\bS\d+:E\d+/i.test(meta)) return "series";
    if (/\bMovie\b/i.test(meta)) return "movie";
    return null;
  }

  function hoverCard() {
    const card = document.querySelector(HOVER_CARD);
    const title = (first(card || document, HOVER_TITLE)?.getAttribute("alt") || "").trim();
    if (!card || !title) return null;
    // Titles you've started show episode progress ("S6:E20 …") instead of
    // the metadata line; then use the card's info area.
    const meta = first(card, HOVER_META);
    const infoArea = card.querySelector(".previewModal--info");
    if (!meta && !infoArea) return null;
    const text = (meta || infoArea).textContent;
    return {
      info: { title, year: findYear(meta?.textContent), kind: kindFrom(text) },
      insert: (badge) => {
        badge.classList.add("flick-compact");
        if (meta) meta.before(badge);
        else infoArea.prepend(badge);
      },
    };
  }

  runSite("netflix", () => {
    if (!isTitleView()) return hoverCard();
    const container = findContainer();
    const info = container && extract(container);
    if (!info) return null;
    return {
      info,
      insert: (badge) => (first(container, ANCHOR_SELECTORS) || container).prepend(badge),
    };
  });
})();
