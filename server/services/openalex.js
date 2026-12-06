/**
 * OpenAlex lookups by DOI. Used to "read" a paper before we classify it:
 * it fills in abstracts that Crossref lacks and tells us the publication type
 * (article, review, editorial, letter, ...). Free, no API key.
 */
const OPENALEX = "https://api.openalex.org/works";

/** OpenAlex stores abstracts as { word: [positions] }; rebuild the text. */
function abstractFromInvertedIndex(inv) {
  if (!inv || typeof inv !== "object") return "";
  const words = [];
  for (const [word, positions] of Object.entries(inv)) {
    for (const p of positions) words[p] = word;
  }
  return words.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

function normDoi(doi) {
  return String(doi || "")
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .trim()
    .toLowerCase();
}

/**
 * @param {string[]} dois
 * @returns {Promise<Map<string, {type: string|null, abstract: string}>>} keyed by lower-case DOI
 */
async function lookupByDoi(dois) {
  const clean = [...new Set(dois.map(normDoi).filter((d) => d && !d.includes("|") && !d.includes(",")))];
  const out = new Map();
  if (!clean.length) return out;

  const params = new URLSearchParams({
    filter: `doi:${clean.join("|")}`,
    select: "doi,type,abstract_inverted_index",
    "per-page": String(Math.min(clean.length, 50)),
  });
  if (process.env.CROSSREF_MAILTO) params.set("mailto", process.env.CROSSREF_MAILTO);

  const res = await fetch(`${OPENALEX}?${params}`, {
    headers: { "User-Agent": "ArticleAuthenticator/1.0" },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`OpenAlex error ${res.status}`);
  const data = await res.json();
  for (const w of data.results || []) {
    out.set(normDoi(w.doi), {
      type: w.type || null,
      abstract: abstractFromInvertedIndex(w.abstract_inverted_index),
    });
  }
  return out;
}

/**
 * Returns copies of the works with longer abstracts and extra publication types where OpenAlex has them.
 * Never throws: if OpenAlex is down we classify with what we already have.
 */
async function enrichWorks(works) {
  let found;
  try {
    found = await lookupByDoi(works.map((w) => w.doi).filter(Boolean));
  } catch (err) {
    console.error("OpenAlex:", err.message);
    return works;
  }
  return works.map((w) => {
    const extra = w.doi ? found.get(normDoi(w.doi)) : null;
    if (!extra) return w;
    const abstract = (extra.abstract || "").length > (w.abstract || "").length ? extra.abstract.slice(0, 4000) : w.abstract;
    const pubTypes = [...new Set([...(w.pub_types || []), ...(extra.type ? [extra.type] : [])])];
    const sources = extra.abstract || extra.type ? [...new Set([...(w.sources || []), "openalex"])] : w.sources;
    return { ...w, abstract, pub_types: pubTypes, sources };
  });
}

module.exports = { enrichWorks, lookupByDoi, abstractFromInvertedIndex };
