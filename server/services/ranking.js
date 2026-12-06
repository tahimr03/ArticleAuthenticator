/**
 * Key-free ranking, topic labelling and summarising of scholarly search results.
 * Replaces the earlier OpenAI-based version, so the app runs with no API key.
 */

const STOPWORDS = new Set(
  `a about above after again against all am an and any are as at be because been before being below between both
   but by can could did do does doing down during each few for from further had has have having he her here hers
   how i if in into is it its itself just me more most my no nor not now of off on once only or other our out over
   own same she should so some such than that the their them then there these they this those through to too under
   until up very was we were what when where which while who whom why will with would you your yours really much
   many does affect effect effects impact study studies research paper evidence good bad better worse best worst
   true false actually really people someone anyone thing things way ways`
    .split(/\s+/)
    .filter(Boolean)
);

const PRESTIGIOUS_HINTS = [
  "university", "college", "institute", "national", "academy", "laboratory", "hospital", "medical",
  "press", "springer", "elsevier", "wiley", "nature", "science", "ieee", "acm", "oxford", "cambridge",
  "mit press", "plos", "frontiers", "lancet", "nejm", "jama", "bmj", "taylor & francis", "sage",
  "american psychological", "royal society", "cell press",
];

const TOPIC_RULES = [
  ["Psychology", /(psych|mental|cognit|behavio|emotion|therap|depress|anxi|stress|personality|wellbeing)/],
  ["Sleep science", /(sleep|insomnia|circadian|dream|nap|melatonin)/],
  ["Nutrition", /(diet|nutrition|food|vitamin|protein|sugar|fasting|caffeine|coffee|alcohol)/],
  ["Exercise & fitness", /(exercise|fitness|workout|running|strength|muscle|physical activity|sport)/],
  ["Climate science", /(climat|carbon|warming|emission|environment|ecolog|renewable|pollution)/],
  ["Medicine", /(cardio|heart|diabetes|cancer|medic|clinical|patient|disease|vaccine|drug|blood)/],
  ["Neuroscience", /(brain|neuro|dopamine|memory|cortex|alzheim)/],
  ["Education", /(learn|education|student|school|teach|classroom|university)/],
  ["Technology", /(ai\b|artificial intelligence|machine learning|software|computer|internet|social media|screen time|smartphone)/],
  ["Economics", /(econom|income|inflation|market|wage|poverty|finance)/],
];

function tokenize(text) {
  return (String(text || "").toLowerCase().match(/[a-z][a-z0-9-]{1,}/g) || []).filter((w) => !STOPWORDS.has(w));
}

/** Very light stemming so "sleeping"/"sleeps" match "sleep". */
function stem(word) {
  return word.replace(/(ing|ed|es|s)$/, "") || word;
}

function queryTerms(query) {
  return [...new Set(tokenize(query).map(stem))];
}

/**
 * Turns a conversational question into the keywords the search APIs rank well on.
 * "Is coffee bad for your heart?" -> "coffee heart". Falls back to the original text.
 */
function keywordQuery(query) {
  const words = [...new Set(tokenize(query))];
  return words.length ? words.join(" ") : String(query || "").trim();
}

/** Strips noise like conference abstract numbers ("0071 Does ...") from titles. */
function cleanTitle(title) {
  return (
    String(title || "")
      .replace(/<[^>]+>/g, "") // Crossref titles can carry JATS markup like <scp>am</scp>
      .replace(/^\s*0\d{2,4}\s+(?=[A-Z])/, "")
      .replace(/\s+/g, " ")
      .trim() || "Untitled work"
  );
}

function heuristicPrestige(row) {
  const blob = `${row.publisher || ""} ${row.source_name || ""}`.toLowerCase();
  return PRESTIGIOUS_HINTS.some((h) => blob.includes(h));
}

/** 0..1 share of query terms found in the paper (title hits count double). */
function relevance(work, terms) {
  if (!terms.length) return 0;
  const title = new Set(tokenize(work.title).map(stem));
  const abs = new Set(tokenize(work.abstract).map(stem));
  let score = 0;
  for (const t of terms) {
    if (title.has(t)) score += 2;
    else if (abs.has(t)) score += 1;
  }
  return score / (terms.length * 2);
}

function scoreCandidate(work, terms) {
  const rel = relevance(work, terms) * 4;
  const prestige = heuristicPrestige(work) ? 1.5 : 0;
  const crossIndexed = (work.sources || []).length >= 2 ? 1 : 0;
  const hasAbstract = Math.min((work.abstract || "").length / 400, 1);
  const recency = work.year ? Math.max(0, Math.min((work.year - 1990) / 35, 1)) * 0.5 : 0;
  return rel + prestige + crossIndexed + hasAbstract + recency;
}

function classifyTopic(query) {
  const q = String(query || "").toLowerCase();
  for (const [topic, re] of TOPIC_RULES) {
    if (re.test(q)) return topic;
  }
  return "General research";
}

function trustFor(work) {
  const reasons = [];
  const prestige = heuristicPrestige(work);
  const venue = work.source_name && work.source_name !== "Semantic Scholar" ? work.source_name : null;
  if (venue) reasons.push(`Published in ${venue}${work.publisher && !venue.includes(work.publisher) ? ` (${work.publisher})` : ""}`);
  if ((work.sources || []).length >= 2) reasons.push("listed in both Crossref and Semantic Scholar");
  if (work.doi) reasons.push("has a permanent DOI");
  const trustworthy = prestige || ((work.sources || []).length >= 2 && Boolean(work.doi));
  if (!reasons.length) reasons.push("Limited publication details available, so check the source yourself");
  const text = reasons.join(", ");
  return { trustworthy, reason: text.charAt(0).toUpperCase() + text.slice(1) + "." };
}

/** All candidates, best first, each with its trust verdict. */
function rankCandidates(query, merged) {
  const terms = queryTerms(query);
  return merged
    .map((work) => ({ work, score: scoreCandidate(work, terms) }))
    .sort((a, b) => b.score - a.score)
    .map(({ work }) => ({ work: { ...work, title: cleanTitle(work.title) }, ...trustFor(work) }));
}

const LIMITS = { scientific: 3, opinion: 2 };

/**
 * Chooses what to show once each ranked paper has an `evidence` verdict:
 * up to 3 scientific findings and up to 2 opinion pieces. If fewer than 3
 * scientific papers turn up, "unclear" ones fill the gap (labelled as such).
 * Rank order is kept within each group.
 */
function selectByEvidence(classified) {
  const scientific = classified.filter((c) => c.evidence.type === "scientific").slice(0, LIMITS.scientific);
  const opinion = classified.filter((c) => c.evidence.type === "opinion").slice(0, LIMITS.opinion);
  const unclear = classified
    .filter((c) => c.evidence.type === "unclear")
    .slice(0, Math.max(0, 3 - scientific.length));
  return [...scientific, ...opinion, ...unclear];
}

const FINDING_CUES = /\b(found|find|suggest|show|shown|demonstrat|indicat|associat|reveal|conclu|result|improv|reduc|increas|decreas|predict|significant|evidence|linked)/i;
const SECTION_LABEL = /^(abstract|background|objectives?|purpose|introduction|methods?|results?|conclusions?|aims?)\s*[:.-]?\s*/i;

function sentencesOf(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z(])/)
    .map((s) => s.replace(SECTION_LABEL, "").replace(SECTION_LABEL, "").trim())
    .filter((s) => s.length >= 50 && s.length <= 320);
}

/**
 * Builds a short "what the research found" summary by pulling the most relevant
 * finding sentences out of the abstracts. Extractive, so it never invents claims.
 * Each sentence ends with [n], the paper's position in the list it came from.
 * Callers pass only scientific papers so opinion is never presented as a finding.
 */
function summarize(query, works) {
  const terms = queryTerms(query);
  const picked = [];
  works.forEach((work, paperIndex) => {
    const scored = sentencesOf(work.abstract)
      .map((s, i) => {
        const words = new Set(tokenize(s).map(stem));
        const overlap = terms.filter((t) => words.has(t)).length;
        const cue = FINDING_CUES.test(s) ? 1.5 : 0;
        const position = i === 0 ? -0.5 : 0; // first sentence is usually background
        return { s, paperIndex, score: overlap + cue + position };
      })
      .filter((x) => x.score > 1)
      .sort((a, b) => b.score - a.score);
    if (scored[0]) picked.push(scored[0]);
  });

  if (!picked.length) {
    return works.length
      ? "These studies matched your question but their abstracts don't state a clear finding we can quote. Open them below to read the results."
      : "";
  }
  return picked.map((p) => `${p.s.replace(/\s*\.?$/, ".")} [${p.paperIndex + 1}]`).join(" ");
}

/** Summary for the whole result: findings only, with an honest fallback. */
function summarizeResults(query, selected) {
  const scientific = selected.filter((c) => c.evidence.type === "scientific").map((c) => c.work);
  if (scientific.length) return summarize(query, scientific);
  const opinions = selected.filter((c) => c.evidence.type === "opinion").length;
  return opinions
    ? "We couldn't find studies that report measured findings on this. The articles below are opinion or commentary, so treat them as viewpoints rather than evidence."
    : "We couldn't confirm that any of these papers report measured findings. Open them below and check the methods before relying on them.";
}

module.exports = {
  classifyTopic,
  keywordQuery,
  cleanTitle,
  rankCandidates,
  selectByEvidence,
  summarizeResults,
  summarize,
  heuristicPrestige,
  relevance,
  queryTerms,
  trustFor,
};
