const OpenAI = require("openai");

const client = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

const PRESTIGIOUS_HINTS = [
  "university",
  "college",
  "institute",
  "national",
  "academy",
  "laboratory",
  "hospital",
  "medical",
  "press",
  "springer",
  "elsevier",
  "wiley",
  "nature",
  "science",
  "ieee",
  "acm",
  "oxford",
  "cambridge",
  "mit press",
  "plos",
  "frontiers",
  "sleep",
  "lancet",
  "nejm",
  "jama",
  "bmj",
];

function heuristicPrestige(row) {
  const blob = `${row.publisher || ""} ${row.source_name || ""}`.toLowerCase();
  return PRESTIGIOUS_HINTS.some((h) => blob.includes(h));
}

function scoreCandidate(c) {
  const abs = (c.abstract || "").length;
  const prestige = heuristicPrestige(c) ? 2 : 0;
  const merged = (c.sources || []).length >= 2 ? 1 : 0;
  return prestige + merged + Math.min(abs / 250, 1.5) + (c.year ? 0.1 : 0);
}

async function classifyTopic(userQuery) {
  if (!client) {
    const q = userQuery.toLowerCase();
    if (/(psych|mental|cognit|behavior|emotion|therapy|depress|anxiety)/i.test(q)) return { topic: "Psychology" };
    if (/(sleep|insomnia|circadian|dream|memory)/i.test(q)) return { topic: "Sleep science" };
    if (/(climat|carbon|warming|environment|ecolog)/i.test(q)) return { topic: "Climate science" };
    if (/(cardio|heart|diabetes|cancer|medic|clinical|patient)/i.test(q)) return { topic: "Medicine" };
    if (/(learn|education|student|school|teach)/i.test(q)) return { topic: "Education" };
    return { topic: "General research" };
  }

  const completion = await client.chat.completions.create({
    model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    temperature: 0.2,
    messages: [
      {
        role: "system",
        content:
          "You label academic study folders. Given a user's research interest, output ONE short folder name for the broad field (2-4 words), Title Case. Examples: Cognitive psychology, Climate science, Cardiology. JSON only: {\"topic\":\"...\"}",
      },
      { role: "user", content: userQuery.slice(0, 2000) },
    ],
    response_format: { type: "json_object" },
  });

  const raw = completion.choices[0]?.message?.content || "{}";
  let topic = "General";
  try {
    topic = JSON.parse(raw).topic || topic;
  } catch {
    /* ignore */
  }
  return { topic: String(topic).slice(0, 120) };
}

/**
 * Picks exactly three merged scholarly candidates and writes a short answer
 * to the user's question (not just "they agree" — answer the question).
 */
async function pickThreeStudiesAndSummarize(userQuery, candidates) {
  const payload = candidates.map((c, i) => ({
    index: i,
    title: c.title,
    source: c.source_name,
    publisher: c.publisher,
    abstract_excerpt: (c.abstract || "").slice(0, 900),
    url: c.url,
    sources: c.sources || [],
    heuristic_prestige: heuristicPrestige(c),
  }));

  if (!client) {
    const ranked = candidates
      .map((c, index) => ({ index, score: scoreCandidate(c, index) }))
      .sort((a, b) => b.score - a.score);
    const topIdx = ranked.slice(0, 3).map((r) => r.index);
    return {
      summary:
        "Set OPENAI_API_KEY for a concise answer to your question. Below are three high-signal papers from Crossref and Semantic Scholar (merged by DOI when possible), ranked by venue cues and abstract availability.",
      selections: topIdx.map((index) => ({
        index,
        trustworthy: true,
        reason: "Heuristic ranking on merged Crossref + Semantic Scholar metadata.",
      })),
    };
  }

  const completion = await client.chat.completions.create({
    model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    temperature: 0.2,
    messages: [
      {
        role: "system",
        content: `You are helping a student understand evidence from scholarly papers.

The user asked a question in plain language. Candidates are merged records from Crossref and Semantic Scholar (same DOI appears once with combined metadata).

Tasks:
1. Choose exactly THREE indices that best answer the user's question with reputable, peer-reviewed style evidence when possible.
2. Write "summary": 2–4 tight sentences that DIRECTLY answer the user's question (e.g. yes/no/qualified), citing what the abstracts collectively suggest. Do not list paper titles in the summary. If evidence is mixed, say so clearly.
3. Each selection must have trustworthy: true unless the work is clearly non-academic; prefer venues like major journals, societies, or university presses.

Return strict JSON:
{
  "summary": "string",
  "selections": [
    { "index": number, "trustworthy": boolean, "reason": "short" }
  ]
}
The selections array must contain exactly 3 objects with distinct index values when at least 3 candidates exist.`,
      },
      {
        role: "user",
        content: `User question:\n${userQuery}\n\nCandidates (JSON):\n${JSON.stringify(payload)}`,
      },
    ],
    response_format: { type: "json_object" },
  });

  const raw = completion.choices[0]?.message?.content || "{}";
  try {
    const parsed = JSON.parse(raw);
    const summary = String(parsed.summary || "").slice(0, 2000);
    let selections = Array.isArray(parsed.selections) ? parsed.selections : [];
    selections = selections
      .filter((s) => typeof s.index === "number" && s.index >= 0 && s.index < candidates.length)
      .map((s) => ({ ...s, trustworthy: s.trustworthy !== false }));
    const seen = new Set();
    selections = selections.filter((s) => {
      if (seen.has(s.index)) return false;
      seen.add(s.index);
      return true;
    });
    return { summary, selections };
  } catch {
    return { summary: "Could not parse model output.", selections: [] };
  }
}

function rankIndices(candidates) {
  return candidates
    .map((c, index) => ({ index, score: scoreCandidate(c, index) }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.index);
}

/** Ensures exactly three items when merged length >= 3, using AI picks then heuristics. */
function resolveThreePapers(merged, evaluation) {
  const selList = (evaluation.selections || []).filter(
    (s) => typeof s.index === "number" && s.index >= 0 && s.index < merged.length && s.trustworthy !== false
  );
  const out = [];
  const used = new Set();
  for (const s of selList) {
    if (used.has(s.index)) continue;
    out.push({ work: merged[s.index], index: s.index, sel: s });
    used.add(s.index);
    if (out.length >= 3) break;
  }
  if (out.length < 3) {
    for (const idx of rankIndices(merged)) {
      if (used.has(idx)) continue;
      out.push({
        work: merged[idx],
        index: idx,
        sel: { trustworthy: true, reason: "Heuristic ranking on merged metadata." },
      });
      used.add(idx);
      if (out.length >= 3) break;
    }
  }
  return out.slice(0, 3);
}

module.exports = {
  classifyTopic,
  pickThreeStudiesAndSummarize,
  heuristicPrestige,
  resolveThreePapers,
};
