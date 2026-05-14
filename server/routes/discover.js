const express = require("express");
const { searchWorks } = require("../services/crossref");
const { searchPapers } = require("../services/semanticScholar");
const { mergeScholarly } = require("../services/scholarlyMerge");
const { classifyTopic, pickThreeStudiesAndSummarize, resolveThreePapers } = require("../services/aiDiscover");
const { getOrCreateTopic, createCollection, insertArticle, getTopicTree } = require("../db");

const router = express.Router();

router.post("/discover", async (req, res) => {
  try {
    const query = (req.body?.query || "").trim();
    if (!query) {
      return res.status(400).json({ error: "Missing query" });
    }

    const [crossrefResult, s2Result] = await Promise.allSettled([
      searchWorks(query, 18),
      searchPapers(query, 18),
    ]);

    const crossrefWorks = crossrefResult.status === "fulfilled" ? crossrefResult.value : [];
    const s2Works = s2Result.status === "fulfilled" ? s2Result.value : [];

    if (crossrefResult.status === "rejected") console.error("Crossref:", crossrefResult.reason?.message);
    if (s2Result.status === "rejected") console.error("Semantic Scholar:", s2Result.reason?.message);

    const merged = mergeScholarly(crossrefWorks, s2Works);
    if (!merged.length) {
      return res.status(404).json({
        error: "No scholarly works found from Crossref or Semantic Scholar. Try different keywords.",
      });
    }

    const { topic } = await classifyTopic(query);
    const evaluation = await pickThreeStudiesAndSummarize(query, merged);
    const triple = resolveThreePapers(merged, evaluation);

    const topicRow = await getOrCreateTopic(topic);
    const collectionId = await createCollection(topicRow.id, query, evaluation.summary);

    for (let i = 0; i < triple.length; i++) {
      const { work, index, sel } = triple[i];
      const provenance = Array.isArray(work.sources) ? work.sources.join(";") : "";
      await insertArticle({
        collection_id: collectionId,
        url: work.url,
        title: work.title,
        source_name: work.source_name,
        publisher: work.publisher || null,
        is_trustworthy: Boolean(sel?.trustworthy),
        trust_reason: sel?.reason || "Selected from merged scholarly index.",
        consensus_note: null,
        provenance,
      });
    }

    res.json({
      question: query,
      topic: topicRow.name,
      summary: evaluation.summary,
      studies: triple.map(({ work, sel }) => ({
        url: work.url,
        title: work.title,
        source_name: work.source_name,
        trustworthy: Boolean(sel?.trustworthy),
        trust_reason: sel?.reason,
        provenance: work.sources || [],
      })),
      collectionId,
      articles: triple.map(({ work, sel }) => ({
        url: work.url,
        title: work.title,
        source_name: work.source_name,
        trustworthy: Boolean(sel?.trustworthy),
        trust_reason: sel?.reason,
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || "Discover failed" });
  }
});

router.get("/library", async (req, res) => {
  try {
    const topics = await getTopicTree();
    res.json({ topics });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || "Library read failed" });
  }
});

module.exports = router;
