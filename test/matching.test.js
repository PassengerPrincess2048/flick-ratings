// Run: node test/matching.test.js
const assert = require("node:assert");
const { titleSimilarity, pickBest, MIN_TITLE_SIMILARITY } = require("../matching.js");

let failed = 0;
function check(name, fn) {
  try {
    fn();
    console.log("ok  ", name);
  } catch (e) {
    failed++;
    console.log("FAIL", name, "→", e.message);
  }
}

// Similar enough
for (const [a, b] of [
  ["Deadpool & Wolverine", "Deadpool and Wolverine"],
  ["The Lord of the Rings: The Two Towers", "Lord of the Rings - The Two Towers"],
  ["Spider-Man: Homecoming", "Spider Man Homecoming"],
  ["Amélie", "Amelie"],
  ["Mission: Impossible – Dead Reckoning", "Mission: Impossible - Dead Reckoning Part One"],
  ["Slow Horses", "slow horses"],
]) {
  check(`similar: "${a}" ≈ "${b}"`, () => assert.ok(titleSimilarity(a, b) >= MIN_TITLE_SIMILARITY, String(titleSimilarity(a, b))));
}

// Different titles
for (const [a, b] of [
  ["Wicked", "Wicked Little Letters"],
  ["Up", "Upgrade"],
  ["Her", "Hereditary"],
  ["Dune", "Dunkirk"],
]) {
  check(`different: "${a}" ≠ "${b}"`, () => assert.ok(titleSimilarity(a, b) < MIN_TITLE_SIMILARITY, String(titleSimilarity(a, b))));
}

// Picking among search results
const results = [
  { Title: "Dune", Year: "1984", Type: "movie" },
  { Title: "Dune", Year: "2021", Type: "movie" },
  { Title: "Dune: Part Two", Year: "2024", Type: "movie" },
  { Title: "Dune", Year: "2000", Type: "series" },
];
check("year picks the right remake", () => assert.strictEqual(pickBest({ title: "Dune", year: "2021" }, results).Year, "2021"));
check("type picks the series", () => assert.strictEqual(pickBest({ title: "Dune", year: null, kind: "series" }, results).Type, "series"));
check("sequel matches its own title", () => assert.strictEqual(pickBest({ title: "Dune Part Two", year: "2024" }, results).Title, "Dune: Part Two"));
check("series running years count as a match", () =>
  assert.strictEqual(
    pickBest({ title: "The Boys", year: "2024", kind: "series" }, [
      { Title: "The Boys", Year: "2019–", Type: "series" },
      { Title: "The Boys", Year: "2024", Type: "movie" },
    ]).Type,
    "series",
  ));
check("nothing close → null", () => assert.strictEqual(pickBest({ title: "Clashing Through the Snow" }, results), null));

const { mainTitle } = require("../lookup.js");
check("main title: subtitle after a colon", () => assert.strictEqual(mainTitle("Glass Onion: A Knives Out Mystery", "2022"), "Glass Onion"));
check("main title: subtitle after a dash", () => assert.strictEqual(mainTitle("Prahaar - The Untold Story", null), null));
check("main title: dash with two-word main", () => assert.strictEqual(mainTitle("Glass Onion - A Knives Out Mystery", null), "Glass Onion"));
check("main title: one word needs a year", () => {
  assert.strictEqual(mainTitle("Mission: Impossible", null), null);
  assert.strictEqual(mainTitle("Mission: Impossible", "1996"), "Mission");
});
check("main title: none without a subtitle", () => assert.strictEqual(mainTitle("Spider-Man", "2002"), null));

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
