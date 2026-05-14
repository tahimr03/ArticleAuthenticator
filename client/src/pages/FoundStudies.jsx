import { useEffect, useState } from "react";
import { getLibrary } from "../api.js";
import "./FoundStudies.css";

export default function FoundStudies() {
  const [topics, setTopics] = useState([]);
  const [openTopic, setOpenTopic] = useState(null);
  const [openCollection, setOpenCollection] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await getLibrary();
      setTopics(data.topics || []);
    } catch (e) {
      setError(e.message || "Could not load library");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return <p className="muted">Loading your library…</p>;
  }

  if (error) {
    return (
      <div className="lib-error">
        <p>{error}</p>
        <button type="button" onClick={load}>
          Retry
        </button>
      </div>
    );
  }

  if (!topics.length) {
    return (
      <div className="empty-lib">
        <h1>Found studies</h1>
        <p>No folders yet. Run a search on the Discover page; the AI will create a topic folder and a subfolder named after your query.</p>
      </div>
    );
  }

  return (
    <div className="library">
      <header className="lib-head">
        <h1>Found studies</h1>
        <p className="muted">
          Topics are broad fields (for example Psychology). Inside each topic, every search you save appears as its own
          folder with vetted links.
        </p>
      </header>

      <ul className="topic-list">
        {topics.map((t) => {
          const topicOpen = openTopic === t.id;
          return (
            <li key={t.id} className="topic">
              <button
                type="button"
                className="topic-toggle"
                onClick={() => {
                  setOpenTopic(topicOpen ? null : t.id);
                  setOpenCollection(null);
                }}
                aria-expanded={topicOpen}
              >
                <span className="chev" aria-hidden>
                  {topicOpen ? "▼" : "▶"}
                </span>
                <span className="topic-name">{t.name}</span>
                <span className="topic-count">{t.collections.length}</span>
              </button>

              {topicOpen ? (
                <ul className="collection-list">
                  {t.collections.map((c) => {
                    const collOpen = openCollection === c.id;
                    return (
                      <li key={c.id} className="collection">
                        <button
                          type="button"
                          className="collection-toggle"
                          onClick={() => setOpenCollection(collOpen ? null : c.id)}
                          aria-expanded={collOpen}
                        >
                          <span className="chev" aria-hidden>
                            {collOpen ? "▼" : "▶"}
                          </span>
                          <span className="collection-label">{c.query_label}</span>
                          <span className="collection-meta">{new Date(c.created_at).toLocaleString()}</span>
                        </button>
                        {collOpen ? (
                          <div className="collection-body">
                            {c.ai_summary ? <p className="collection-summary">{c.ai_summary}</p> : null}
                            <ul className="links">
                              {c.articles.map((a) => (
                                <li key={a.id}>
                                  <a href={a.url} target="_blank" rel="noreferrer">
                                    {a.title || a.url}
                                  </a>
                                  <span className="src">
                                    {a.source_name}
                                    {a.provenance ? (
                                      <span className="prov-tag"> · {a.provenance.replace(/;/g, " + ")}</span>
                                    ) : null}
                                  </span>
                                  {a.trust_reason ? (
                                    <p className="trust">
                                      <strong>{a.is_trustworthy ? "Trusted" : "Review"}:</strong> {a.trust_reason}
                                    </p>
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
