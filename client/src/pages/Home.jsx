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
          Describe your study focus. We pull real works from Crossref, ask the model to pick reputable venues and
          compare what the abstracts suggest, then save links under an AI-labeled topic in{" "}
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
          placeholder="e.g. cognitive benefits of bilingualism in older adults"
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
          {result.consensus_note ? <p className="consensus">{result.consensus_note}</p> : null}
          <ul className="article-list">
            {result.articles.map((a) => (
              <li key={a.url} className={a.trustworthy ? "article trustworthy" : "article"}>
                <div className="article-top">
                  <span className={`pill ${a.trustworthy ? "ok" : "warn"}`}>
                    {a.trustworthy ? "Trustworthy pick" : "Review"}
                  </span>
                  <a href={a.url} target="_blank" rel="noreferrer">
                    {a.title}
                  </a>
                </div>
                <div className="meta">{a.source_name}</div>
                {a.trust_reason ? <p className="reason">{a.trust_reason}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
