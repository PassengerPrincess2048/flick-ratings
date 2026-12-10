// Run: node test/parse-trailer-title.test.js
const assert = require("node:assert");
const { parseTrailerTitle } = require("../youtube.js");

const cases = [
  ["Dune: Part Two | Official Trailer 3", { title: "Dune: Part Two", year: null, kind: null }],
  ["OPPENHEIMER - Official Trailer", { title: "OPPENHEIMER", year: null, kind: null }],
  ["Gladiator II | Official Trailer (2024 Movie) - Paul Mescal, Denzel Washington", { title: "Gladiator II", year: "2024", kind: null }],
  ["The Bear Season 3 Official Trailer | FX", { title: "The Bear", year: null, kind: "series" }],
  ["Squid Game: Season 2 | Official Trailer | Netflix", { title: "Squid Game", year: null, kind: "series" }],
  ["Mission: Impossible – Dead Reckoning Part One | Official Trailer (2023 Movie)", { title: "Mission: Impossible – Dead Reckoning Part One", year: "2023", kind: null }],
  ["Blade Runner 2049 - Official Trailer", { title: "Blade Runner 2049", year: null, kind: null }],
  ["Inside Out 2 | Official Teaser Trailer", { title: "Inside Out 2", year: null, kind: null }],
  ["Official Trailer | Wicked (2024)", { title: "Wicked", year: "2024", kind: null }],
  ["Deadpool & Wolverine | Teaser", { title: "Deadpool & Wolverine", year: null, kind: null }],
  ["THE BATMAN – Main Trailer", { title: "THE BATMAN", year: null, kind: null }],
  ["Severance — Season 2 Official Trailer | Apple TV+", { title: "Severance", year: null, kind: "series" }],
  ["Top 10 movies of 2024", null],
  ["Making of Dune: Part Two", null],

  // Movie clips and scenes
  ["Iron Man Takes Spider-Man's Suit Scene - Spider-Man: Homecoming (2017) Movie CLIP HD", { title: "Spider-Man: Homecoming", year: "2017", kind: null }],
  ["John Wick (2014) - Red Circle Club Fight Scene (6/10) | Movieclips", { title: "John Wick", year: "2014", kind: null }],
  ["The Dark Knight (2008) - The Interrogation Scene (6/10) | Movieclips", { title: "The Dark Knight", year: "2008", kind: null }],
  ["Wicked | Official Clip 'Popular'", { title: "Wicked", year: null, kind: null }],
  ["Funny cat clip compilation", null],
  ["My favourite scene from last night", null],
];

let failed = 0;
for (const [input, expected] of cases) {
  try {
    assert.deepStrictEqual(parseTrailerTitle(input), expected);
    console.log("ok  ", input);
  } catch {
    failed++;
    console.log("FAIL", input, "→", parseTrailerTitle(input));
  }
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
