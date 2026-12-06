const { test } = require("node:test");
const assert = require("node:assert/strict");
const { classifyEvidence } = require("../services/evidence");
const { abstractFromInvertedIndex } = require("../services/openalex");
const { selectByEvidence, summarizeResults } = require("../services/ranking");

const TRIAL =
  "We conducted a randomized controlled trial with 412 adults. Participants were assigned to caffeine or placebo. Caffeine was associated with higher heart rate (95% CI 1.2 to 3.4, p < 0.01).";
const COMMENTARY =
  "In this commentary we argue that coffee guidance is too cautious. Doctors should stop warning patients, and regulators must update their advice. In our view the debate has been distorted.";

test("an empirical abstract is classified as scientific, with readable reasons", () => {
  const r = classifyEvidence({ title: "Caffeine and heart rate", abstract: TRIAL });
  assert.equal(r.type, "scientific");
  assert.match(r.reason, /sample|study design|statistical/);
});

test("argument language is classified as opinion", () => {
  const r = classifyEvidence({ title: "Rethinking coffee advice", abstract: COMMENTARY });
  assert.equal(r.type, "opinion");
  assert.match(r.reason, /argues|commentary|views/i);
});

test("publication type and title override the text", () => {
  assert.equal(classifyEvidence({ title: "Coffee", abstract: TRIAL, pub_types: ["Editorial"] }).type, "opinion");
  assert.equal(classifyEvidence({ title: "Letter: coffee and the heart", abstract: "" }).type, "opinion");
  assert.equal(classifyEvidence({ title: "Coffee: a perspective", abstract: "" }).type, "opinion");
  assert.equal(classifyEvidence({ title: "Coffee and heart", abstract: "", pub_types: ["MetaAnalysis"] }).type, "scientific");
});

test("too little text means unclear, never a guess", () => {
  assert.equal(classifyEvidence({ title: "Coffee and the heart", abstract: "" }).type, "unclear");
  assert.equal(classifyEvidence({ title: "Coffee", abstract: "Coffee is a drink enjoyed worldwide." }).type, "unclear");
});

test("abstractFromInvertedIndex rebuilds word order", () => {
  assert.equal(abstractFromInvertedIndex({ sleep: [0], helps: [1], memory: [2] }), "sleep helps memory");
  assert.equal(abstractFromInvertedIndex(null), "");
});

test("selectByEvidence keeps up to 3 findings, 2 opinions, and fills with unclear only when findings are short", () => {
  const mk = (type, n) => Array.from({ length: n }, (_, i) => ({ work: { title: `${type}${i}` }, evidence: { type } }));
  const lots = selectByEvidence([...mk("scientific", 5), ...mk("opinion", 4), ...mk("unclear", 3)]);
  assert.deepEqual(lots.map((c) => c.evidence.type), ["scientific", "scientific", "scientific", "opinion", "opinion"]);

  const few = selectByEvidence([...mk("scientific", 1), ...mk("unclear", 3)]);
  assert.equal(few.length, 3);
});

test("summary never quotes opinion pieces", () => {
  const onlyOpinion = summarizeResults("coffee heart", [
    { work: { abstract: COMMENTARY }, evidence: { type: "opinion" } },
  ]);
  assert.match(onlyOpinion, /opinion or commentary/);
  assert.doesNotMatch(onlyOpinion, /argue/);

  const mixed = summarizeResults("caffeine heart", [
    { work: { abstract: COMMENTARY }, evidence: { type: "opinion" } },
    { work: { abstract: TRIAL }, evidence: { type: "scientific" } },
  ]);
  assert.match(mixed, /associated with higher heart rate.*\[1\]/);
  assert.doesNotMatch(mixed, /argue/);
});
