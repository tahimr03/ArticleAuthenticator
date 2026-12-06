const S2_SEARCH = "https://api.semanticscholar.org/graph/v1/paper/search";

function authorLine(authors) {
  if (!Array.isArray(authors) || !authors.length) return null;
  return authors
    .slice(0, 4)
    .map((a) => a.name)
    .filter(Boolean)
    .join(", ");
}

function paperUrl(p) {
  const doi = p.externalIds?.DOI;
  if (doi) return `https://doi.org/${encodeURIComponent(doi)}`;
  if (p.url) return p.url;
  return `https://www.semanticscholar.org/paper/${p.paperId}`;
}

function normalizePaper(p) {
  const abstract = (p.abstract || "").replace(/\s+/g, " ").trim().slice(0, 2500);
  const doi = p.externalIds?.DOI || null;
  return {
    url: paperUrl(p),
    title: p.title || "Untitled work",
    authors: authorLine(p.authors),
    source_name: p.venue || p.publicationVenue?.name || "Semantic Scholar",
    publisher: p.publicationVenue?.publisher || null,
    doi,
    abstract,
    year: p.year || null,
    pub_types: Array.isArray(p.publicationTypes) ? p.publicationTypes : [],
    paperId: p.paperId,
  };
}

async function searchPapers(query, limit = 15) {
  const params = new URLSearchParams({
    query: query.slice(0, 400),
    limit: String(limit),
    fields: "paperId,title,abstract,year,authors,url,externalIds,venue,publicationVenue,publicationTypes",
  });
  const res = await fetch(`${S2_SEARCH}?${params}`, {
    headers: {
      "User-Agent": "ArticleAuthenticator/1.0 (academic research)",
      ...(process.env.SEMANTIC_SCHOLAR_API_KEY ? { "x-api-key": process.env.SEMANTIC_SCHOLAR_API_KEY } : {}),
    },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Semantic Scholar error ${res.status}: ${text.slice(0, 200)}`);
  }
  const data = await res.json();
  const rows = data.data || [];
  const out = [];
  for (const p of rows) {
    if (!p.paperId) continue;
    out.push(normalizePaper(p));
  }
  return out;
}

module.exports = { searchPapers, paperUrl };
