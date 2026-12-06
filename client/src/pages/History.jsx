import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import Icon from "../components/Icon.jsx";
import EvidenceGroups from "../components/EvidenceGroups.jsx";

function breakdown(articles) {
  const n = (t) => articles.filter((a) => a.evidence_type === t).length;
  const parts = [];
  if (n("scientific")) parts.push(`${n("scientific")} ${n("scientific") === 1 ? "finding" : "findings"}`);
  if (n("opinion")) parts.push(`${n("opinion")} opinion`);
  return parts.length ? parts.join(" · ") : `${articles.length} papers`;
}

function friendlyDate(iso) {
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (days < 1 && new Date().getDate() === d.getDate()) {
    return `Today, ${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
  }
  if (days < 2) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export default function History() {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [topic, setTopic] = useState("All");
  const [openId, setOpenId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.history(debounced);
      setItems(data.collections);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [debounced]);

  useEffect(() => {
    load();
  }, [load]);

  const topics = useMemo(() => ["All", ...new Set(items.map((i) => i.topic.name))], [items]);
  const visible = topic === "All" ? items : items.filter((i) => i.topic.name === topic);

  async function remove(item) {
    if (!window.confirm(`Delete "${item.query}" from your history?`)) return;
    const before = items;
    setItems((list) => list.filter((i) => i.id !== item.id)); // optimistic
    try {
      await api.deleteHistory(item.id);
    } catch (e) {
      setItems(before);
      setError(e.message);
    }
  }

  const isEmptyAccount = !loading && !error && !items.length && !debounced;

  return (
    <div className="history">
      <header className="page-head">
        <h1 className="page-title">My history</h1>
        <p className="muted">Every question you've asked, with the papers we found.</p>
      </header>

      {isEmptyAccount ? (
        <div className="empty card">
          <Icon name="bookmark" size={32} />
          <h2>Nothing saved yet</h2>
          <p className="muted">Your searches will appear here automatically.</p>
          <Link to="/" className="btn btn-dark">
            Ask your first question
          </Link>
        </div>
      ) : (
        <>
          <div className="history-tools">
            <label className="history-search">
              <Icon name="search" size={18} />
              <span className="sr-only">Search your history</span>
              <input
                type="search"
                placeholder="Search your history"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            {topics.length > 2 ? (
              <div className="chips chips-scroll" role="group" aria-label="Filter by topic">
                {topics.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`chip ${topic === t ? "chip-active" : ""}`}
                    aria-pressed={topic === t}
                    onClick={() => setTopic(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {error ? (
            <div className="notice notice-error" role="alert">
              <Icon name="alert" />
              <div>
                <p>{error}</p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={load}>
                  Try again
                </button>
              </div>
            </div>
          ) : null}

          {loading && !items.length ? (
            <div className="history-list">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton skeleton-row" />
              ))}
            </div>
          ) : null}

          {!loading && !visible.length && !error ? <p className="muted center-pad">No searches match that.</p> : null}

          <ul className="history-list">
            {visible.map((item) => {
              const open = openId === item.id;
              return (
                <li key={item.id} className={`history-item card ${open ? "open" : ""}`}>
                  <button
                    type="button"
                    className="history-toggle"
                    onClick={() => setOpenId(open ? null : item.id)}
                    aria-expanded={open}
                  >
                    <span className="history-main">
                      <span className="history-query">{item.query}</span>
                      <span className="history-meta">
                        <span className="tag">{item.topic.name}</span>
                        {friendlyDate(item.created_at)} · {breakdown(item.articles)}
                      </span>
                    </span>
                    <Icon name="chevron" className="chev" />
                  </button>

                  {open ? (
                    <div className="history-body">
                      {item.summary ? (
                        <div className="summary">
                          <p className="summary-label">What the studies found</p>
                          <p className="summary-text">{item.summary}</p>
                        </div>
                      ) : null}
                      <EvidenceGroups studies={item.articles} />
                      <div className="history-actions">
                        <Link to={`/?q=${encodeURIComponent(item.query)}`} className="btn btn-ghost btn-sm">
                          <Icon name="refresh" size={15} /> Search again
                        </Link>
                        <button type="button" className="btn btn-ghost btn-sm btn-danger-text" onClick={() => remove(item)}>
                          <Icon name="trash" size={15} /> Delete
                        </button>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
