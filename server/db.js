const { Pool } = require("pg");

let pool;

function requirePool() {
  if (!pool) throw new Error("Database not initialized; call initDb() first");
  return pool;
}

// Each statement runs on its own so the list doubles as a simple, idempotent migration log.
const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS users (
     id SERIAL PRIMARY KEY,
     email TEXT NOT NULL UNIQUE,
     password_hash TEXT NOT NULL,
     created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
   )`,
  `CREATE TABLE IF NOT EXISTS topics (
     id SERIAL PRIMARY KEY,
     name TEXT NOT NULL UNIQUE,
     created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
   )`,
  `CREATE TABLE IF NOT EXISTS study_collections (
     id SERIAL PRIMARY KEY,
     topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
     query_label TEXT NOT NULL,
     ai_summary TEXT,
     created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
   )`,
  `CREATE TABLE IF NOT EXISTS articles (
     id SERIAL PRIMARY KEY,
     collection_id INTEGER NOT NULL REFERENCES study_collections(id) ON DELETE CASCADE,
     url TEXT NOT NULL,
     title TEXT,
     source_name TEXT,
     publisher TEXT,
     is_trustworthy BOOLEAN NOT NULL DEFAULT FALSE,
     trust_reason TEXT,
     consensus_note TEXT,
     provenance TEXT,
     created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
   )`,
  // Columns added after the first release.
  `ALTER TABLE study_collections ADD COLUMN IF NOT EXISTS ai_summary TEXT`,
  `ALTER TABLE study_collections ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE`,
  `ALTER TABLE articles ADD COLUMN IF NOT EXISTS provenance TEXT`,
  `ALTER TABLE articles ADD COLUMN IF NOT EXISTS authors TEXT`,
  `ALTER TABLE articles ADD COLUMN IF NOT EXISTS year INTEGER`,
  `ALTER TABLE articles ADD COLUMN IF NOT EXISTS evidence_type TEXT`,
  `ALTER TABLE articles ADD COLUMN IF NOT EXISTS evidence_reason TEXT`,
  `CREATE INDEX IF NOT EXISTS idx_collections_topic ON study_collections(topic_id)`,
  `CREATE INDEX IF NOT EXISTS idx_collections_user ON study_collections(user_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_articles_collection ON articles(collection_id)`,
];

/**
 * @param {import("pg").Pool} [existingPool] Inject a pool (used by tests with pg-mem).
 */
async function initDb(existingPool) {
  if (existingPool) {
    pool = existingPool;
  } else {
    if (!process.env.DATABASE_URL) {
      throw new Error(
        "DATABASE_URL is required. Example: postgresql://postgres:postgres@localhost:5432/articleauth"
      );
    }
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 12 });
  }
  for (const sql of MIGRATIONS) {
    await pool.query(sql);
  }
}

/* ---------- users ---------- */

async function createUser(email, passwordHash) {
  const r = await requirePool().query(
    "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email, created_at",
    [email, passwordHash]
  );
  return r.rows[0];
}

async function findUserByEmail(email) {
  const r = await requirePool().query(
    "SELECT id, email, password_hash, created_at FROM users WHERE email = $1",
    [email]
  );
  return r.rows[0] || null;
}

async function findUserById(id) {
  const r = await requirePool().query("SELECT id, email, created_at FROM users WHERE id = $1", [id]);
  return r.rows[0] || null;
}

/* ---------- topics & collections ---------- */

async function getOrCreateTopic(name) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Topic name required");
  const p = requirePool();
  const found = await p.query("SELECT id, name FROM topics WHERE name = $1", [trimmed]);
  if (found.rows[0]) return found.rows[0];
  const ins = await p.query("INSERT INTO topics (name) VALUES ($1) RETURNING id, name", [trimmed]);
  return ins.rows[0];
}

/** Saves a search and its papers for one user. Returns the new collection id. */
async function saveCollection({ userId, topicId, query, summary, articles }) {
  const p = requirePool();
  const ins = await p.query(
    `INSERT INTO study_collections (user_id, topic_id, query_label, ai_summary)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [userId, topicId, query.trim(), summary || null]
  );
  const collectionId = ins.rows[0].id;
  for (const a of articles) {
    await p.query(
      `INSERT INTO articles
         (collection_id, url, title, source_name, publisher, is_trustworthy, trust_reason, provenance, authors, year,
          evidence_type, evidence_reason)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        collectionId,
        a.url,
        a.title,
        a.source_name,
        a.publisher || null,
        Boolean(a.trustworthy),
        a.trust_reason || null,
        (a.provenance || []).join(";"),
        a.authors || null,
        a.year || null,
        a.evidence_type || null,
        a.evidence_reason || null,
      ]
    );
  }
  return collectionId;
}

function shapeArticle(a) {
  return {
    id: a.id,
    url: a.url,
    title: a.title,
    source_name: a.source_name,
    publisher: a.publisher,
    authors: a.authors,
    year: a.year,
    trustworthy: a.is_trustworthy,
    trust_reason: a.trust_reason,
    // Searches saved before classification existed have no verdict.
    evidence_type: a.evidence_type || "unclear",
    evidence_reason: a.evidence_reason || (a.evidence_type ? null : "Saved before we started checking for opinion vs findings."),
    provenance: a.provenance ? a.provenance.split(";").filter(Boolean) : [],
  };
}

/**
 * A user's saved searches, newest first, each with its papers.
 * Two queries in total (instead of one per topic and per collection).
 */
async function listCollections(userId, { search = "", limit = 100 } = {}) {
  const p = requirePool();
  const params = [userId];
  let filter = "";
  if (search.trim()) {
    params.push(`%${search.trim().toLowerCase()}%`);
    filter = `AND (LOWER(c.query_label) LIKE $2 OR LOWER(t.name) LIKE $2 OR LOWER(COALESCE(c.ai_summary, '')) LIKE $2)`;
  }
  params.push(Math.min(Math.max(Number(limit) || 100, 1), 500));
  const cols = await p.query(
    `SELECT c.id, c.query_label, c.ai_summary, c.created_at, t.id AS topic_id, t.name AS topic_name
     FROM study_collections c
     JOIN topics t ON t.id = c.topic_id
     WHERE c.user_id = $1 ${filter}
     ORDER BY c.created_at DESC, c.id DESC
     LIMIT $${params.length}`,
    params
  );
  if (!cols.rows.length) return [];

  const ids = cols.rows.map((c) => c.id);
  const arts = await p.query(
    `SELECT id, collection_id, url, title, source_name, publisher, authors, year, is_trustworthy, trust_reason, provenance,
            evidence_type, evidence_reason
     FROM articles WHERE collection_id IN (${ids.map((_, i) => `$${i + 1}`).join(",")}) ORDER BY id`,
    ids
  );
  const byCollection = new Map(ids.map((id) => [id, []]));
  for (const a of arts.rows) byCollection.get(a.collection_id)?.push(shapeArticle(a));

  return cols.rows.map((c) => ({
    id: c.id,
    query: c.query_label,
    summary: c.ai_summary,
    created_at: c.created_at,
    topic: { id: c.topic_id, name: c.topic_name },
    articles: byCollection.get(c.id) || [],
  }));
}

/** Deletes a collection only if it belongs to the user. Returns true if a row was removed. */
async function deleteCollection(userId, collectionId) {
  const r = await requirePool().query(
    "DELETE FROM study_collections WHERE id = $1 AND user_id = $2",
    [collectionId, userId]
  );
  return r.rowCount > 0;
}

async function closeDb() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = {
  initDb,
  closeDb,
  createUser,
  findUserByEmail,
  findUserById,
  getOrCreateTopic,
  saveCollection,
  listCollections,
  deleteCollection,
};
