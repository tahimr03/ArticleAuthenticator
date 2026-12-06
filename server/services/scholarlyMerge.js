function normDoi(d) {
  if (!d) return null;
  return String(d)
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .trim()
    .toLowerCase();
}

function mergeKey(work) {
  const d = normDoi(work.doi);
  if (d) return `doi:${d}`;
  try {
    const u = new URL(work.url);
    return `url:${u.hostname}${u.pathname}`.toLowerCase();
  } catch {
    return `title:${(work.title || "").slice(0, 80).toLowerCase()}`;
  }
}

/**
 * Merges Crossref and Semantic Scholar rows. Same DOI (or same resolved URL) becomes one row
 * with combined abstract and provenance tags.
 */
function mergeScholarly(crossrefWorks, semanticScholarPapers) {
  const map = new Map();

  function upsert(work, sourceTag) {
    const key = mergeKey(work);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        ...work,
        abstract: work.abstract || "",
        sources: [sourceTag],
      });
      return;
    }
    const abs = [existing.abstract, work.abstract].filter(Boolean).sort((a, b) => b.length - a.length)[0];
    const sources = new Set([...existing.sources, sourceTag]);
    map.set(key, {
      ...existing,
      ...work,
      abstract: abs || existing.abstract,
      title: existing.title?.length >= (work.title || "").length ? existing.title : work.title,
      source_name: existing.source_name || work.source_name,
      publisher: existing.publisher || work.publisher,
      doi: existing.doi || work.doi,
      year: existing.year || work.year,
      pub_types: [...new Set([...(existing.pub_types || []), ...(work.pub_types || [])])],
      url: work.url?.includes("doi.org") ? work.url : existing.url || work.url,
      sources: [...sources],
    });
  }

  for (const w of crossrefWorks) {
    upsert(w, "crossref");
  }
  for (const w of semanticScholarPapers) {
    upsert(w, "semanticscholar");
  }

  return [...map.values()];
}

module.exports = { mergeScholarly, normDoi };
