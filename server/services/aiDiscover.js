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
];

function heuristicPrestige(row) {
  const blob = `${row.publisher || ""} ${row.source_name || ""}`.toLowerCase();
  return PRESTIGIOUS_HINTS.some((h) => blob.includes(h));
}

async function classifyTopic(userQuery) {
  if (!client) {
    const q = userQuery.toLowerCase();
    if (/(psych|mental|cognit|behavior|emotion|therapy|depress|anxiety)/i.test(q)) return { topic: "Psychology" };
    if (/(sleep|insomnia|circadian|dream)/i.test(q)) return { topic: "Sleep science" };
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

async function evaluateConsensus(userQuery, candidates) {
  const payload = candidates.map((c, i) => ({
    index: i,
    title: c.title,
    source: c.source_name,
    publisher: c.publisher,
    abstract_excerpt: (c.abstract || "").slice(0, 900),
    url: c.url,
    heuristic_prestige: heuristicPrestige(c),
  }));

  if (!client) {
    const trustworthy = candidates
      .map((c, i) => ({ ...c, index: i }))
      .filter((c) => heuristicPrestige(c) || (c.abstract || "").length > 80)
      .slice(0, 5);

    return {
      consensus_note:
        "OpenAI API key not set. Showing Crossref results filtered by publisher heuristics only. Add OPENAI_API_KEY for AI consensus scoring.",
      selections: trustworthy.map((c) => ({
        index: c.index,
        trustworthy: true,
        reason: c.heuristicPrestige ? "Publisher or venue suggests an established academic source." : "Abstract text available from Crossref.",
      })),
    };
  }

  const completion = await client.chat.completions.create({
    model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    temperature: 0.15,
    messages: [
      {
        role: "system",
        content: `You help verify educational / scholarly sources for a user's research question.

Rules:
1. Prefer peer-reviewed journals, university presses, major societies, well-known publishers.
2. Pick 3 to 5 sources that best address the user's question.
3. Mark trustworthy if: (a) sources agree on core claims or complementary evidence, OR (b) the venue is clearly a major academic publisher or institution even if abstracts differ slightly.
4. Reject predatory-looking or non-scholarly URLs if obvious from metadata.
5. Return strict JSON:
{
  "consensus_note": "1-3 sentences on whether findings align across chosen sources",
  "selections": [
    { "index": number, "trustworthy": boolean, "reason": "short" }
  ]
}
Only include indices you recommend. At least 3 trustworthy sources when possible from the list.`,
      },
      {
        role: "user",
        content: `User question / study focus:\n${userQuery}\n\nCandidate works (JSON):\n${JSON.stringify(payload)}`,
      },
    ],
    response_format: { type: "json_object" },
  });

  const raw = completion.choices[0]?.message?.content || "{}";
  try {
    const parsed = JSON.parse(raw);
    return {
      consensus_note: String(parsed.consensus_note || "").slice(0, 1200),
      selections: Array.isArray(parsed.selections) ? parsed.selections : [],
    };
  } catch {
    return {
      consensus_note: "Could not parse model output.",
      selections: [],
    };
  }
}

module.exports = {
  classifyTopic,
  evaluateConsensus,
  heuristicPrestige,
};
