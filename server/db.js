const { Pool } = require("pg");

let pool;

function requirePool() {
  if (!pool) throw new Error("Database not initialized; call initDb() first");
  return pool;
}

async function initDb() {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      "DATABASE_URL is required. Example: postgresql://postgres:postgres@localhost:5432/articleauth"
    );
  }
  pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 12 });

  await pool.query(`
    CREATE TABLE IF NOT EXISTS topics (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS study_collections (
      id SERIAL PRIMARY KEY,
      topic_id INTEGER NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
      query_label TEXT NOT NULL,
      ai_summary TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS articles (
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
    );
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_collections_topic ON study_collections(topic_id);
    CREATE INDEX IF NOT EXISTS idx_articles_collection ON articles(collection_id);
  `);

  await pool.query(`
    ALTER TABLE study_collections ADD COLUMN IF NOT EXISTS ai_summary TEXT;
    ALTER TABLE articles ADD COLUMN IF NOT EXISTS provenance TEXT;
  `);
}

async function getOrCreateTopic(name) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Topic name required");
  const p = requirePool();
  const found = await p.query("SELECT id, name FROM topics WHERE name = $1", [trimmed]);
  if (found.rows[0]) return found.rows[0];
  const ins = await p.query("INSERT INTO topics (name) VALUES ($1) RETURNING id, name", [trimmed]);
  return ins.rows[0];
}

async function createCollection(topicId, queryLabel, aiSummary) {
  const p = requirePool();
  const ins = await p.query(
    `INSERT INTO study_collections (topic_id, query_label, ai_summary) VALUES ($1, $2, $3) RETURNING id`,
    [topicId, queryLabel.trim(), aiSummary || null]
  );
  return ins.rows[0].id;
}

async function insertArticle(row) {
  const p = requirePool();
  await p.query(
    `INSERT INTO articles (collection_id, url, title, source_name, publisher, is_trustworthy, trust_reason, consensus_note, provenance)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      row.collection_id,
      row.url,
      row.title,
      row.source_name,
      row.publisher,
      Boolean(row.is_trustworthy),
      row.trust_reason,
      row.consensus_note,
      row.provenance || null,
    ]
  );
}

async function getTopicTree() {
  const p = requirePool();
  const topics = await p.query("SELECT id, name, created_at FROM topics ORDER BY LOWER(name)");
  const out = [];
  for (const t of topics.rows) {
    const cols = await p.query(
      `SELECT id, query_label, ai_summary, created_at FROM study_collections WHERE topic_id = $1 ORDER BY created_at DESC`,
      [t.id]
    );
    const collections = [];
    for (const c of cols.rows) {
      const arts = await p.query(
        `SELECT id, url, title, source_name, is_trustworthy, trust_reason, consensus_note, provenance
         FROM articles WHERE collection_id = $1 ORDER BY id`,
        [c.id]
      );
      collections.push({ ...c, articles: arts.rows });
    }
    out.push({ ...t, collections });
  }
  return out;
}

async function closeDb() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = {
  initDb,
  getOrCreateTopic,
  createCollection,
  insertArticle,
  getTopicTree,
  closeDb,
};
