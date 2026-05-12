const express = require("express");
const { searchWorks } = require("../services/crossref");
const { classifyTopic, evaluateConsensus } = require("../services/aiDiscover");
const { getOrCreateTopic, createCollection, insertArticle, getTopicTree } = require("../db");

const router = express.Router();

router.post("/discover", async (req, res) => {
  try {
    const query = (req.body?.query || "").trim();
    if (!query) {
      return res.status(400).json({ error: "Missing query" });
    }

    const works = await searchWorks(query, 22);
    if (!works.length) {
      return res.status(404).json({ error: "No scholarly works found for that query. Try different keywords." });
    }

    const { topic } = await classifyTopic(query);
    const evaluation = await evaluateConsensus(query, works);

    const byIndex = new Map();
    for (const s of evaluation.selections) {
      if (typeof s.index === "number" && s.index >= 0 && s.index < works.length) {
        byIndex.set(s.index, s);
      }
    }

    const withIndex = works.map((w, index) => ({ ...w, index }));
    const chosen = withIndex
      .filter((w) => {
        const sel = byIndex.get(w.index);
        return sel && sel.trustworthy;
      })
      .slice(0, 5);

    let finalList = chosen.slice(0, 5);
    const used = new Set(finalList.map((f) => f.url));
    const rest = withIndex.filter((w) => !used.has(w.url));
    for (const w of rest) {
      if (finalList.length >= 3) break;
      finalList.push(w);
    }
    finalList = finalList.slice(0, 5);

    const topicRow = getOrCreateTopic(topic);
    const collectionId = createCollection(topicRow.id, query);

    finalList.forEach((w, i) => {
      const sel = byIndex.get(w.index);
      const trustworthy = Boolean(sel?.trustworthy);
      insertArticle({
        collection_id: collectionId,
        url: w.url,
        title: w.title,
        source_name: w.source_name,
        publisher: w.publisher || null,
        is_trustworthy: trustworthy ? 1 : 0,
        trust_reason:
          sel?.reason ||
          (trustworthy ? "Model-selected trustworthy source." : "Added for breadth; review manually."),
        consensus_note: i === 0 ? evaluation.consensus_note : null,
      });
    });

    res.json({
      topic: topicRow.name,
      collectionId,
      consensus_note: evaluation.consensus_note,
      articles: finalList.map((w) => {
        const sel = byIndex.get(w.index);
        const trustworthy = Boolean(sel?.trustworthy);
        return {
          url: w.url,
          title: w.title,
          source_name: w.source_name,
          trustworthy,
          trust_reason:
            sel?.reason ||
            (trustworthy ? "Model-selected trustworthy source." : "Added for breadth; review manually."),
        };
      }),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || "Discover failed" });
  }
});

router.get("/library", (req, res) => {
  try {
    res.json({ topics: getTopicTree() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || "Library read failed" });
  }
});

module.exports = router;
