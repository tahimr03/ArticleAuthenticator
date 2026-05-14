import { useState } from "react";
import { Link } from "react-router-dom";
import { postDiscover } from "../api.js";
import "./Home.css";

export default function Home() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setResult(null);
    setLoading(true);
    try {
      const data = await postDiscover(query);
      setResult(data);
    } catch (err) {
      setError(err.message || "Request failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="home">
      <section className="hero">
        <h1>Find cross-checked scholarly articles</h1>
        <p className="lede">
          Ask a question in plain language. We merge Crossref and Semantic Scholar, pick three papers, and (with an API
          key) return a short evidence-based summary. Results save under an AI-labeled topic in{" "}
          <Link to="/found">Found studies</Link>.
        </p>
      </section>

      <form className="search-card" onSubmit={onSubmit}>
        <label htmlFor="q">What are you researching?</label>
        <textarea
          id="q"
          rows={3}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="e.g. Does sleep improve memory?"
          required
        />
        <div className="row">
          <button type="submit" disabled={loading || !query.trim()}>
            {loading ? "Searching…" : "Discover sources"}
          </button>
          {error ? <span className="err">{error}</span> : null}
        </div>
      </form>

      {result ? (
        <section className="results" aria-live="polite">
          <div className="results-head">
            <h2>Saved under “{result.topic}”</h2>
            <Link className="ghost-link" to="/found">
              Open library →
            </Link>
          </div>
          {result.summary ? <p className="summary-block">{result.summary}</p> : null}
          <ul className="article-list">
            {(result.studies || result.articles || []).map((a) => (
              <li key={a.url} className={a.trustworthy ? "article trustworthy" : "article"}>
                <div className="article-top">
                  <span className={`pill ${a.trustworthy ? "ok" : "warn"}`}>
                    {a.trustworthy ? "Trustworthy pick" : "Review"}
                  </span>
                  <a href={a.url} target="_blank" rel="noreferrer">
                    {a.title}
                  </a>
                </div>
                <div className="meta">
                  {a.source_name}
                  {Array.isArray(a.provenance) && a.provenance.length ? (
                    <span className="prov"> · {a.provenance.join(" + ")}</span>
                  ) : null}
                </div>
                {a.trust_reason ? <p className="reason">{a.trust_reason}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
