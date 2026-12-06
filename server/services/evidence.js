/**
 * Reads a paper's title, abstract and publication type and decides whether it
 * reports scientific findings (data, methods, results) or is an opinion piece
 * (argument, commentary, editorial). This is separate from trust: a reputable
 * journal can still publish opinion.
 *
 * Deliberately conservative: when there isn't enough text to judge, the answer
 * is "unclear" rather than a guess.
 */

const OPINION_TYPES = new Set([
  "editorial", "letter", "comment", "lettersandcomments", "news", "erratum", "paratext", "peer-review", "retraction",
]);
const SCIENCE_TYPES = new Set(["clinicaltrial", "metaanalysis", "study", "casereport", "dataset"]);
const REVIEW_TYPES = new Set(["review"]); // summarises other studies' evidence

const TYPE_LABELS = {
  editorial: "an editorial",
  letter: "a letter to the editor",
  comment: "a comment",
  lettersandcomments: "a letter/comment",
  news: "a news item",
  erratum: "a correction notice",
  paratext: "front matter",
  "peer-review": "a peer-review report",
  retraction: "a retraction notice",
  clinicaltrial: "a clinical trial",
  metaanalysis: "a meta-analysis",
  study: "a study",
  casereport: "a case report",
  dataset: "a dataset",
  review: "a review of existing research",
};

const MIN_TEXT = 150; // characters of abstract needed before we judge from language

// Each signal: [pattern, weight, plain-English description shown to the user]
const SCIENCE_SIGNALS = [
  [/\b(n\s*=\s*\d[\d,]*|\d[\d,]*\s+(participants|patients|adults|children|subjects|students|respondents|individuals|women|men|people|volunteers|mice|rats|households))\b/i, 2, "reports data from a sample"],
  [/\b(randomi[sz]ed|controlled trial|double[- ]blind|placebo|cohort|cross[- ]sectional|longitudinal|case[- ]control|prospective|retrospective|mixed[- ]methods?|quasi[- ]experimental)\b/i, 2, "describes a study design"],
  [/\b(questionnaires?|interviews|focus groups|surveyed|survey data|observational data|field data)\b/i, 1, "collected data from people"],
  [/\b(model(l)?ing approach|simulations?|projections|econometric|quantitative analysis|qualitative analysis|thematic analysis)\b/i, 1.5, "uses a formal analysis or model"],
  [/\b(meta[- ]analys[ie]s|systematic review)\b/i, 2, "pools results from many studies"],
  [/\b(p\s*[<=>≤]\s*0?\.\d+|95\s*%\s*(ci|confidence)|confidence interval|odds ratio|hazard ratio|relative risk|effect size|standard deviation|regression|statistically significant)\b/i, 2, "gives statistical results"],
  [/\b(we (measured|recruited|analy[sz]ed|assessed|collected|conducted|tested|surveyed|randomi[sz]ed|followed)|data (were|was) (collected|analy[sz]ed|obtained)|participants (were|completed)|were (recruited|randomi[sz]ed|assigned|enrolled))\b/i, 1.5, "explains its methods"],
  [/\b(we found|(results|findings|the (study|analysis|data)) (show|showed|shows|indicate[sd]?|suggest(ed|s)?|reveal(ed|s)?|demonstrate[sd]?|found)|(was|were) (significantly )?associated with|significantly (higher|lower|greater|increased|decreased|reduced|improved))\b/i, 1.5, "reports measured results"],
  [/\b(to collect data|data (from|on) \d|collected data|was employed to)\b/i, 1, null],
  [/\b(experiment(s|al)?|trial|survey|sample|dataset|measurements?)\b/i, 0.5, null],
  [/\d+(\.\d+)?\s*%/, 0.5, null],
];

const OPINION_SIGNALS = [
  [/\b(we|i) (argue|contend|believe|maintain|suggest that we|propose that)\b/i, 2, "argues for a position"],
  [/\bin (this|the present) (commentary|editorial|essay|perspective|viewpoint|opinion|op-ed|letter)\b/i, 2.5, "describes itself as commentary"],
  [/\bin (our|my) (view|opinion)\b/i, 2, "states personal views"],
  [/\b(this|the present) (essay|commentary|editorial|perspective|piece) /i, 2, "describes itself as commentary"],
  [/\b(this|the present) (paper|article|chapter) (discusses|reflects on|explores|considers|questions|critiques)\b/i, 1, "discusses ideas rather than reporting data"],
  [/\b(call (for|on)|we urge|it is time (to|for)|must be|ought to|recommends?|we propose)\b/i, 1, "makes recommendations or calls to action"],
  [/\bin this (position|policy|consensus) (statement|paper)\b/i, 2.5, "is a position statement"],
];
const NORMATIVE = /\b(should|must|need to|ought)\b/gi; // counted, small weight each

const OPINION_TITLE = /^(editorial|commentary|perspective|viewpoint|opinion|letter|reply|response|comment|in my opinion|op-ed|position statement|policy statement|consensus statement)\b|[:–—-]\s*(a )?(commentary|perspective|viewpoint|personal view|editorial|opinion|reply|response|position statement|policy statement)\b/i;

const MIN_SCIENCE = 3; // needs more than one weak cue before we call something a finding
const DISCURSIVE_TEXT = 400; // a long abstract with no data at all is discussion, not findings

function collect(signals, text) {
  let score = 0;
  const reasons = [];
  for (const [re, weight, label] of signals) {
    if (re.test(text)) {
      score += weight;
      if (label && !reasons.includes(label)) reasons.push(label);
    }
  }
  return { score, reasons };
}

function sentenceCase(list) {
  const s = list.join("; ");
  return s.charAt(0).toUpperCase() + s.slice(1) + ".";
}

/**
 * @returns {{ type: "scientific"|"opinion"|"unclear", reason: string, scores: {science: number, opinion: number} }}
 */
function classifyEvidence(work) {
  const types = (work.pub_types || []).map((t) => String(t).toLowerCase().replace(/[^a-z-]/g, ""));
  const title = String(work.title || "");
  const abstract = String(work.abstract || "");
  const text = `${title}. ${abstract}`;

  // 1. Publication type from the indexes is the strongest signal.
  const opinionType = types.find((t) => OPINION_TYPES.has(t));
  if (opinionType) {
    return {
      type: "opinion",
      reason: `Published as ${TYPE_LABELS[opinionType] || opinionType}, not as original research.`,
      scores: { science: 0, opinion: 5 },
    };
  }
  if (OPINION_TITLE.test(title)) {
    return {
      type: "opinion",
      reason: "The title marks it as commentary, a response or a position statement, not original research.",
      scores: { science: 0, opinion: 4 },
    };
  }

  // 2. Read the text.
  const sci = collect(SCIENCE_SIGNALS, text);
  const op = collect(OPINION_SIGNALS, text);
  const normativeHits = (abstract.match(NORMATIVE) || []).length;
  op.score += Math.min(normativeHits * 0.5, 2);
  if (normativeHits >= 2) op.reasons.push("uses a lot of \"should\"/\"must\" language");

  const scienceType = types.find((t) => SCIENCE_TYPES.has(t));
  if (scienceType) {
    sci.score += MIN_SCIENCE; // indexed as a trial/meta-analysis/etc: enough by itself
    sci.reasons.unshift(`indexed as ${TYPE_LABELS[scienceType]}`);
  }
  const reviewType = types.find((t) => REVIEW_TYPES.has(t));
  if (reviewType) {
    sci.score += 1;
    sci.reasons.unshift(`indexed as ${TYPE_LABELS[reviewType]}`);
  }

  const scores = { science: sci.score, opinion: op.score };

  if (abstract.length < MIN_TEXT && !scienceType && !reviewType) {
    return {
      type: "unclear",
      reason: "No abstract was available to read, so we can't tell whether it reports findings or opinion.",
      scores,
    };
  }

  if (sci.score >= MIN_SCIENCE && sci.score >= op.score * 1.5) {
    return { type: "scientific", reason: sentenceCase(sci.reasons.slice(0, 3)), scores };
  }
  if (op.score >= 2 && op.score > sci.score) {
    const why = op.reasons.slice(0, 2);
    if (sci.score < 1) why.push("describes no data or methods");
    return { type: "opinion", reason: sentenceCase(why), scores };
  }
  if (abstract.length >= DISCURSIVE_TEXT && sci.score < 1 && !scienceType && !reviewType) {
    return {
      type: "opinion",
      reason: "Discusses the topic without describing any data, methods or measured results.",
      scores,
    };
  }
  return {
    type: "unclear",
    reason: "The text mixes findings and argument (or says too little), so we couldn't classify it confidently.",
    scores,
  };
}

module.exports = { classifyEvidence };
