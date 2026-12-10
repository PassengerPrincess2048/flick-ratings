// Fuzzy title matching for OMDb results. Shared by background.js (via
// importScripts) and the Node tests (via require).

// Lowercase, unify "&"/"and", drop punctuation, accents and a leading
// article, so "The Lord of the Rings: The Two Towers" ≈ "lord of the rings two towers".
function normalizeTitle(s) {
  return (s || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // accents
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/^(the|a|an) /, "")
    .trim();
}

function bigrams(s) {
  const t = s.replace(/ /g, "");
  const out = new Map();
  for (let i = 0; i < t.length - 1; i++) {
    const g = t.slice(i, i + 2);
    out.set(g, (out.get(g) || 0) + 1);
  }
  return out;
}

// 0–1 similarity (Sørensen–Dice on letter pairs). Robust to small typos,
// word order and punctuation differences.
function titleSimilarity(a, b) {
  const x = normalizeTitle(a);
  const y = normalizeTitle(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const A = bigrams(x);
  const B = bigrams(y);
  let overlap = 0;
  let total = 0;
  for (const [g, n] of A) {
    overlap += Math.min(n, B.get(g) || 0);
    total += n;
  }
  for (const n of B.values()) total += n;
  let score = total ? (2 * overlap) / total : 0;
  // One title containing the other as whole words is a decent match when
  // it's most of the longer title ("Mission Impossible Dead Reckoning" vs
  // "... Dead Reckoning Part One"), but not when it's a small piece of it
  // ("Wicked" vs "Wicked Little Letters", "Up" vs "Upgrade").
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  if (` ${long} `.includes(` ${short} `) && short.length / long.length >= 0.6) score = Math.max(score, 0.75);
  return score;
}

// OMDb years look like "2019", "2019–2024" or "2019–". Distance in years
// from what the page showed (series pages often show the latest season).
function yearDistance(wanted, omdbYear) {
  if (!wanted || !omdbYear) return null;
  const [startStr, endStr] = omdbYear.split(/[–-]/);
  const start = parseInt(startStr, 10);
  const end = parseInt(endStr, 10); // NaN when there's no end year
  const w = parseInt(wanted, 10);
  if (Number.isNaN(start) || Number.isNaN(w)) return null;
  // "2019–" is still running; "2019" is a single year.
  const last = Number.isNaN(end) ? (/[–-]\s*$/.test(omdbYear) ? 9999 : start) : end;
  if (w >= start && w <= last) return 0;
  return Math.min(Math.abs(w - start), Math.abs(w - last));
}

// Overall score for one OMDb result against what the page showed.
function scoreCandidate({ title, year, kind }, cand) {
  let score = titleSimilarity(title, cand.Title);
  const d = yearDistance(year, cand.Year);
  if (d === 0) score += 0.15;
  else if (d === 1) score += 0.08;
  else if (d !== null && d > 3) score -= 0.15;
  if (kind && cand.Type) score += cand.Type === kind ? 0.05 : -0.1;
  return score;
}

const MIN_TITLE_SIMILARITY = 0.6; // below this, it's probably a different title

// Picks the best OMDb search result, or null if nothing is close enough.
function pickBest(query, candidates) {
  let best = null;
  for (const c of candidates || []) {
    if (titleSimilarity(query.title, c.Title) < MIN_TITLE_SIMILARITY) continue;
    const s = scoreCandidate(query, c);
    if (!best || s > best.score) best = { cand: c, score: s };
  }
  return best ? best.cand : null;
}

const FlickMatching = { normalizeTitle, titleSimilarity, yearDistance, scoreCandidate, pickBest, MIN_TITLE_SIMILARITY };
if (typeof module !== "undefined") module.exports = FlickMatching;
else self.FlickMatching = FlickMatching;
