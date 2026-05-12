const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

const dataDir = path.join(__dirname, "data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = process.env.SQLITE_PATH || path.join(dataDir, "articles.db");
const db = new Database(dbPath);

db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS topics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS study_collections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    topic_id INTEGER NOT NULL,
    query_label TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS articles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    collection_id INTEGER NOT NULL,
    url TEXT NOT NULL,
    title TEXT,
    source_name TEXT,
    publisher TEXT,
    is_trustworthy INTEGER NOT NULL DEFAULT 0,
    trust_reason TEXT,
    consensus_note TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (collection_id) REFERENCES study_collections(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_collections_topic ON study_collections(topic_id);
  CREATE INDEX IF NOT EXISTS idx_articles_collection ON articles(collection_id);
`);

function getOrCreateTopic(name) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Topic name required");
  const existing = db.prepare("SELECT id, name FROM topics WHERE name = ?").get(trimmed);
  if (existing) return existing;
  const info = db.prepare("INSERT INTO topics (name) VALUES (?)").run(trimmed);
  return { id: info.lastInsertRowid, name: trimmed };
}

function createCollection(topicId, queryLabel) {
  const info = db
    .prepare("INSERT INTO study_collections (topic_id, query_label) VALUES (?, ?)")
    .run(topicId, queryLabel.trim());
  return info.lastInsertRowid;
}

function insertArticle(row) {
  db.prepare(
    `INSERT INTO articles (collection_id, url, title, source_name, publisher, is_trustworthy, trust_reason, consensus_note)
     VALUES (@collection_id, @url, @title, @source_name, @publisher, @is_trustworthy, @trust_reason, @consensus_note)`
  ).run(row);
}

function getTopicTree() {
  const topics = db.prepare("SELECT id, name, created_at FROM topics ORDER BY name COLLATE NOCASE").all();
  const collectionsStmt = db.prepare(
    "SELECT id, query_label, created_at FROM study_collections WHERE topic_id = ? ORDER BY datetime(created_at) DESC"
  );
  const articlesStmt = db.prepare(
    `SELECT id, url, title, source_name, is_trustworthy, trust_reason, consensus_note
     FROM articles WHERE collection_id = ? ORDER BY id`
  );

  return topics.map((t) => {
    const collections = collectionsStmt.all(t.id).map((c) => ({
      ...c,
      articles: articlesStmt.all(c.id),
    }));
    return { ...t, collections };
  });
}

module.exports = {
  db,
  getOrCreateTopic,
  createCollection,
  insertArticle,
  getTopicTree,
};
