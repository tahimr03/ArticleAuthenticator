import Icon from "./Icon.jsx";
import StudyCard from "./StudyCard.jsx";

export const GROUPS = [
  {
    type: "scientific",
    title: "Scientific findings",
    icon: "flask",
    blurb: "These report data, methods and measured results. The summary above is drawn only from these.",
  },
  {
    type: "opinion",
    title: "Opinion & commentary",
    icon: "quote",
    blurb: "Editorials, viewpoints and discussion pieces. Useful for context, but they are not evidence.",
  },
  {
    type: "unclear",
    title: "Couldn't verify",
    icon: "help",
    blurb: "We couldn't read enough of these to tell whether they report findings or opinion. Check them yourself.",
  },
];

/** Renders papers in separate sections: scientific findings, opinion, and unverified. */
export default function EvidenceGroups({ studies }) {
  return (
    <div className="evidence-groups">
      {GROUPS.map((g) => {
        const items = studies.filter((s) => (s.evidence_type || "unclear") === g.type);
        if (!items.length) return null;
        return (
          <section key={g.type} className={`evidence-group evidence-${g.type}`} aria-labelledby={`grp-${g.type}`}>
            <header className="evidence-head">
              <span className="evidence-icon" aria-hidden="true">
                <Icon name={g.icon} size={18} />
              </span>
              <div>
                <h3 id={`grp-${g.type}`}>
                  {g.title} <span className="evidence-count">{items.length}</span>
                </h3>
                <p>{g.blurb}</p>
              </div>
            </header>
            <div className="study-list">
              {items.map((s, i) => (
                <StudyCard key={s.id || s.url} study={s} index={i} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
