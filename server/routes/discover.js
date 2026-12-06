const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { searchWorks } = require("../services/crossref");
const { searchPapers } = require("../services/semanticScholar");
const { mergeScholarly } = require("../services/scholarlyMerge");
const { classifyTopic, keywordQuery, pickTopThree, summarize } = require("../services/ranking");
const { getOrCreateTopic, saveCollection, listCollections, deleteCollection } = require("../db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

const discoverLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: Number(process.env.DISCOVER_RATE_LIMIT) || 15,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "You're searching quickly! Please wait a moment and try again." },
});

const MAX_QUERY = 500;

/**
 * Searches both indexes, picks three papers and summarises them.
 * Signed-in users get the result saved to their history; guests just see it.
 */
router.post("/discover", discoverLimiter, async (req, res) => {
  const query = String(req.body?.query || "").trim();
  if (!query) return res.status(400).json({ error: "Please type a question to search for." });
  if (query.length > MAX_QUERY) {
    return res.status(400).json({ error: `Please keep your question under ${MAX_QUERY} characters.` });
  }

  const keywords = keywordQuery(query);
  const [crossrefResult, s2Result] = await Promise.allSettled([searchWorks(keywords, 20), searchPapers(keywords, 20)]);
  if (crossrefResult.status === "rejected") console.error("Crossref:", crossrefResult.reason?.message);
  if (s2Result.status === "rejected") console.error("Semantic Scholar:", s2Result.reason?.message);

  const merged = mergeScholarly(
    crossrefResult.status === "fulfilled" ? crossrefResult.value : [],
    s2Result.status === "fulfilled" ? s2Result.value : []
  );
  if (!merged.length) {
    const bothDown = crossrefResult.status === "rejected" && s2Result.status === "rejected";
    return res.status(bothDown ? 502 : 404).json({
      error: bothDown
        ? "The research databases aren't responding right now. Please try again in a minute."
        : "We couldn't find any papers for that. Try different or simpler words.",
    });
  }

  const picks = pickTopThree(query, merged);
  const summary = summarize(query, picks.map((p) => p.work));
  const topicName = classifyTopic(query);

  const studies = picks.map(({ work, trustworthy, reason }) => ({
    url: work.url,
    title: work.title,
    source_name: work.source_name,
    publisher: work.publisher || null,
    authors: work.authors || null,
    year: work.year || null,
    trustworthy,
    trust_reason: reason,
    provenance: work.sources || [],
  }));

  let collectionId = null;
  if (req.user) {
    const topic = await getOrCreateTopic(topicName);
    collectionId = await saveCollection({
      userId: req.user.id,
      topicId: topic.id,
      query,
      summary,
      articles: studies,
    });
  }

  res.json({ question: query, topic: topicName, summary, studies, saved: Boolean(collectionId), collectionId });
});

/** The signed-in user's saved searches, newest first. Optional ?q= filters them. */
router.get("/history", requireAuth, async (req, res) => {
  const collections = await listCollections(req.user.id, {
    search: String(req.query.q || "").slice(0, 200),
    limit: req.query.limit,
  });
  res.json({ collections });
});

router.delete("/history/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Invalid id" });
  const removed = await deleteCollection(req.user.id, id);
  if (!removed) return res.status(404).json({ error: "Not found" });
  res.status(204).end();
});

module.exports = router;
