const { test } = require("node:test");
const assert = require("node:assert/strict");
const { classifyTopic, keywordQuery, cleanTitle, summarize, relevance, queryTerms, trustFor } = require("../services/ranking");
const { mergeScholarly } = require("../services/scholarlyMerge");

test("classifyTopic maps common questions to folders", () => {
  assert.equal(classifyTopic("Does coffee make you anxious?"), "Psychology");
  assert.equal(classifyTopic("How much protein do I need?"), "Nutrition");
  assert.equal(classifyTopic("history of the roman empire"), "General research");
});

test("keywordQuery strips conversational filler and cleanTitle strips abstract numbers", () => {
  assert.equal(keywordQuery("Is coffee bad for your heart?"), "coffee heart");
  assert.equal(keywordQuery("the of"), "the of");
  assert.equal(cleanTitle("0071 Does Training Help"), "Does Training Help");
  assert.equal(cleanTitle("2020 Census results"), "2020 Census results");
  assert.equal(cleanTitle("Start at 8:30<scp>am</scp> or later"), "Start at 8:30am or later");
});

test("relevance rewards title matches over abstract matches", () => {
  const terms = queryTerms("sleep memory");
  const inTitle = relevance({ title: "Sleep and memory", abstract: "" }, terms);
  const inAbstract = relevance({ title: "A study", abstract: "sleep and memory" }, terms);
  assert.ok(inTitle > inAbstract);
  assert.equal(relevance({ title: "Bananas", abstract: "" }, terms), 0);
});

test("summarize extracts finding sentences and never returns an empty string for real papers", () => {
  const s = summarize("sleep memory", [
    { abstract: "Introduction text here that sets the scene for sleep. We found that sleep improves memory in older adults by a large margin." },
  ]);
  assert.match(s, /We found that sleep improves memory/);
  assert.ok(summarize("sleep", [{ abstract: "" }]).length > 0);
});

test("trustFor flags unknown venues for review", () => {
  assert.equal(trustFor({ source_name: "Random Blog", sources: ["crossref"] }).trustworthy, false);
  assert.equal(trustFor({ source_name: "The Lancet", sources: ["crossref"], doi: "1" }).trustworthy, true);
});

test("mergeScholarly combines records that share a DOI", () => {
  const merged = mergeScholarly(
    [{ title: "A", url: "https://doi.org/10.1/x", doi: "10.1/X", abstract: "" }],
    [{ title: "A", url: "https://doi.org/10.1%2Fx", doi: "10.1/x", abstract: "longer abstract" }]
  );
  assert.equal(merged.length, 1);
  assert.deepEqual(merged[0].sources, ["crossref", "semanticscholar"]);
  assert.equal(merged[0].abstract, "longer abstract");
});
