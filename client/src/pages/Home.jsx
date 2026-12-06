import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import Icon from "../components/Icon.jsx";
import HeroArt from "../components/HeroArt.jsx";
import EvidenceGroups from "../components/EvidenceGroups.jsx";

const EXAMPLES = [
  "Does sleep improve memory?",
  "Is coffee bad for your heart?",
  "Do video games affect attention?",
  "Does exercise help with anxiety?",
];

const STEPS = [
  "Searching Crossref…",
  "Checking Semantic Scholar…",
  "Reading each paper…",
  "Separating findings from opinion…",
  "Writing your summary…",
];

export default function Home() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get("q") || "");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const lastRun = useRef("");
  const resultsRef = useRef(null);

  async function run(q) {
    const text = q.trim();
    if (!text || loading) return;
    lastRun.current = text;
    setError("");
    setResult(null);
    setLoading(true);
    setStep(0);
    setParams({ q: text }, { replace: true });
    try {
      const data = await api.discover(text);
      setResult(data);
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // Run automatically when arriving with ?q= (e.g. "Search again" from history, or after signing in).
  useEffect(() => {
    const q = params.get("q");
    if (q && q !== lastRun.current) {
      setQuery(q);
      run(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  useEffect(() => {
    if (!loading) return;
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 1600);
    return () => clearInterval(t);
  }, [loading]);

  function onSubmit(e) {
    e.preventDefault();
    run(query);
  }

  function onKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      run(query);
    }
  }

  async function share() {
    const text = `${result.question}\n\n${result.summary}\n\n${result.studies.map((s) => `• ${s.title} – ${s.url}`).join("\n")}`;
    try {
      await navigator.share({ title: result.question, text });
    } catch {
      /* user cancelled */
    }
  }

  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <div className="home">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Evidence, not opinions</p>
          <h1>
            Ask a question. <em>Get research you can trust.</em>
          </h1>
          <p className="hero-lede">
            We search millions of published papers, read the most relevant ones, and separate real scientific findings
            from opinion, so you know what the evidence actually says.
          </p>
        </div>
        <HeroArt />
      </section>

      <form className="search-card" onSubmit={onSubmit} role="search">
        <label htmlFor="q" className="search-label">
          What would you like to know?
        </label>
        <div className="search-field">
          <Icon name="search" className="search-icon" />
          <textarea
            id="q"
            rows={2}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="e.g. Does sleep improve memory?"
            maxLength={500}
            enterKeyHint="search"
            autoComplete="off"
          />
        </div>
        <div className="search-row">
          <div className="chips chips-scroll" aria-label="Example questions">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                className="chip"
                onClick={() => {
                  setQuery(ex);
                  run(ex);
                }}
                disabled={loading}
              >
                {ex}
              </button>
            ))}
          </div>
          <button type="submit" className="btn btn-dark btn-lg search-submit" disabled={loading || !query.trim()}>
            {loading ? "Searching…" : "Find studies"}
            {!loading ? <Icon name="arrow" size={18} /> : null}
          </button>
        </div>
        {!user ? (
          <p className="search-hint">
            <Icon name="bookmark" size={15} />
            <span>
              <Link to="/register">Create a free account</Link> to save every search to your history.
            </span>
          </p>
        ) : null}
      </form>

      {error ? (
        <div className="notice notice-error" role="alert">
          <Icon name="alert" />
          <div>
            <p>{error}</p>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => run(query)}>
              <Icon name="refresh" size={15} /> Try again
            </button>
          </div>
        </div>
      ) : null}

      {loading ? (
        <section className="results" aria-busy="true" aria-live="polite">
          <p className="loading-step">
            <span className="spinner" aria-hidden="true" /> {STEPS[step]}
          </p>
          <div className="skeleton skeleton-summary" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton skeleton-card" />
          ))}
        </section>
      ) : null}

      {result ? (
        <section className="results" ref={resultsRef} aria-live="polite">
          <div className="results-head">
            <div>
              <p className="eyebrow">{result.topic}</p>
              <h2 className="results-question">{result.question}</h2>
            </div>
            {canShare ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={share}>
                <Icon name="share" size={15} /> Share
              </button>
            ) : null}
          </div>

          {result.summary ? (
            <div className="summary">
              <p className="summary-label">What the studies found</p>
              <p className="summary-text">{result.summary}</p>
              <p className="summary-note">
                Quoted only from papers that report scientific findings, never from opinion pieces. [1], [2]… match the
                numbered studies below.
              </p>
            </div>
          ) : null}

          <EvidenceGroups studies={result.studies} />

          {result.saved ? (
            <p className="saved-note">
              <Icon name="check" size={16} /> Saved to <Link to="/history">your history</Link>.
            </p>
          ) : (
            <div className="notice">
              <Icon name="bookmark" />
              <div>
                <p>
                  <strong>Want to keep this?</strong> Sign in and we'll save your searches so you can come back to them
                  anytime.
                </p>
                <Link
                  to="/register"
                  state={{ from: `/?q=${encodeURIComponent(result.question)}` }}
                  className="btn btn-dark btn-sm"
                >
                  Create free account
                </Link>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {!result && !loading ? (
        <section className="how" aria-label="How it works">
          <div className="how-step">
            <span className="how-num">1</span>
            <h3>Ask in plain English</h3>
            <p>No jargon needed. Type a question the way you'd ask a friend.</p>
          </div>
          <div className="how-step">
            <span className="how-num">2</span>
            <h3>We read the papers</h3>
            <p>We check each source, then read it to separate measured scientific findings from opinion.</p>
          </div>
          <div className="how-step">
            <span className="how-num">3</span>
            <h3>Read, cite, save</h3>
            <p>Open the papers, copy a citation in one tap, and keep everything in your history.</p>
          </div>
        </section>
      ) : null}
    </div>
  );
}
