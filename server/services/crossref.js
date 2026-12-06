const CROSSREF = "https://api.crossref.org/works";

function pickUrl(item) {
  const doi = item.DOI;
  if (doi) return `https://doi.org/${doi}`;
  const link = item.link?.find((l) => l["content-type"] === "text/html" || l["content-type"] === "unspecified");
  if (link?.URL) return link.URL;
  return null;
}

function normalizeWork(item) {
  const titleArr = item.title;
  const title = Array.isArray(titleArr) && titleArr[0] ? titleArr[0] : "Untitled work";
  const url = pickUrl(item);
  if (!url) return null;

  const authors = (item.author || [])
    .slice(0, 6)
    .map((a) => [a.given, a.family].filter(Boolean).join(" "))
    .filter(Boolean)
    .join(", ");

  const container = item["container-title"]?.[0] || null;
  const publisher = item.publisher || null;
  const type = item.type || "journal-article";
  const parts = item["published-print"]?.["date-parts"]?.[0] || item["published-online"]?.["date-parts"]?.[0];
  const year = parts?.[0] || null;

  return {
    url,
    title,
    authors: authors || null,
    source_name: container || publisher || type,
    publisher,
    doi: item.DOI || null,
    abstract: typeof item.abstract === "string" ? stripTags(item.abstract) : "",
    year,
    pub_types: item.type ? [item.type] : [],
  };
}

function stripTags(html) {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 2500);
}

async function searchWorks(query, rows = 20) {
  const params = new URLSearchParams({
    query,
    rows: String(rows),
    select: "DOI,title,author,link,container-title,publisher,type,abstract,published-print,published-online",
  });
  const res = await fetch(`${CROSSREF}?${params}`, {
    headers: {
      // Crossref routes requests with a contact address to its faster "polite" pool.
      "User-Agent": `ArticleAuthenticator/1.0${process.env.CROSSREF_MAILTO ? ` (mailto:${process.env.CROSSREF_MAILTO})` : ""}`,
    },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Crossref error ${res.status}: ${text.slice(0, 200)}`);
  }
  const data = await res.json();
  const items = data.message?.items || [];
  const out = [];
  for (const item of items) {
    const n = normalizeWork(item);
    if (n) out.push(n);
  }
  return out;
}

module.exports = { searchWorks };
