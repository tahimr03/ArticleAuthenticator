import { useState } from "react";
import Icon from "./Icon.jsx";

const SOURCE_LABELS = { crossref: "Crossref", semanticscholar: "Semantic Scholar", openalex: "OpenAlex" };
const EVIDENCE_LABELS = { scientific: "Why it's a finding", opinion: "Why it's opinion", unclear: "Why unverified" };

export function citationFor(a) {
  const authors = a.authors ? `${a.authors}. ` : "";
  const year = a.year ? `(${a.year}). ` : "";
  const venue = a.source_name ? ` ${a.source_name}.` : "";
  return `${authors}${year}${a.title}.${venue} ${a.url}`.trim();
}

export default function StudyCard({ study, index }) {
  const [copied, setCopied] = useState(false);
  const trusted = Boolean(study.trustworthy);

  async function copy() {
    try {
      await navigator.clipboard.writeText(citationFor(study));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard unavailable (e.g. insecure context) */
    }
  }

  return (
    <article className="study">
      <div className="study-top">
        {typeof index === "number" ? <span className="study-num">{index + 1}</span> : null}
        <span className={`badge ${trusted ? "badge-ok" : "badge-warn"}`}>
          <Icon name={trusted ? "shield" : "alert"} size={14} />
          {trusted ? "Trusted source" : "Check this one"}
        </span>
        {study.year ? <span className="study-year">{study.year}</span> : null}
      </div>

      <h3 className="study-title">
        <a href={study.url} target="_blank" rel="noreferrer">
          {study.title || study.url}
        </a>
      </h3>

      <p className="study-meta">
        {study.source_name}
        {study.authors ? <span> · {study.authors}</span> : null}
      </p>

      <dl className="study-why">
        {study.evidence_reason ? (
          <div>
            <dt>{EVIDENCE_LABELS[study.evidence_type] || "Content"}</dt>
            <dd>{study.evidence_reason}</dd>
          </div>
        ) : null}
        {study.trust_reason ? (
          <div>
            <dt>Source</dt>
            <dd>{study.trust_reason}</dd>
          </div>
        ) : null}
      </dl>

      <div className="study-actions">
        <a className="btn btn-dark btn-sm" href={study.url} target="_blank" rel="noreferrer">
          Read paper <Icon name="external" size={15} />
        </a>
        <button type="button" className="btn btn-ghost btn-sm" onClick={copy} aria-live="polite">
          <Icon name={copied ? "check" : "copy"} size={15} />
          {copied ? "Copied" : "Copy citation"}
        </button>
        {study.provenance?.length ? (
          <span className="study-prov">
            Found via {study.provenance.map((p) => SOURCE_LABELS[p] || p).join(" + ")}
          </span>
        ) : null}
      </div>
    </article>
  );
}
