// Content script for tv.apple.com: on a movie or show page, shows ratings
// at the start of the year / runtime line under the description.

(() => {
  const { runSite, cleanText, findYear } = window.FlickRatings;

  runSite("appletv", () => {
    // /ca/movie/dune-part-two/umc.cmc.… or /us/show/slow-horses/umc.cmc.…
    const kindMatch = location.pathname.match(/\/(movie|show)\//);
    if (!kindMatch) return null;

    const logo = document.querySelector(".content-logo");
    // The logo is an image; Apple keeps the title in a visually hidden h1.
    const title =
      cleanText(logo?.querySelector("h1")?.textContent) ||
      cleanText(document.title.replace(/^\s*\W*Watch\s+/i, "").replace(/\s*-\s*Apple TV.*$/i, ""));
    if (!title) return null;

    // The "2022 · 53m · 18+" line under the description. The badge goes at
    // the start of that line (the header itself uses an overlay layout that
    // badges don't sit well in).
    const yearLine = [...document.querySelectorAll('[class*="metadata-list"]')].find(
      (e) => findYear(e.textContent) && e.getClientRects().length > 0,
    );
    let row = yearLine?.parentElement;
    while (row && getComputedStyle(row).display === "contents") row = row.parentElement;
    if (!row) return null;

    return {
      info: { title, year: findYear(yearLine.textContent), kind: kindMatch[1] === "show" ? "series" : null },
      insert: (badge) => row.prepend(badge),
    };
  });
})();
