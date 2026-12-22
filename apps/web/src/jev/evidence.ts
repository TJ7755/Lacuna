/** Which of the learner's own words earned a mark. Jev cannot write text, so it picks from these. */
export interface JevEvidence {
  start: number;
  end: number;
}

/** Longer answers are marked without a highlight. Jev allows 255 options in one question. */
export const JEV_EVIDENCE_MAX_PIECES = 200;
export const JEV_EVIDENCE_MAX_SHOWN = 3;
/** The pieces shown must together hold this much of the probability. */
const COVERAGE = 0.7;
/** A piece less likely than this is a guess, not evidence. */
const MINIMUM = 0.2;

const LIST_MARKER = /^\s*(?:(?:\d+\\?[.)]|[-*•])\s+)?/;
// A sentence end, a semicolon, or a comma that opens a new clause. Decimals and "e.g." do not match.
const BREAK =
  /(?<!\b(?:e\.g|i\.e|etc|vs|approx|(?<!['’])[A-Z]))[.!?]+[*_"'”’)\]]*(?=\s)|;|,(?=\s+(?:because|so|which|and|but|as|therefore|meaning|while|whereas)\b)/gi;

const QUOTATION = /"[^"]*"|“[^”]*”/g;

/** Cuts an answer into sentences and clauses, as offsets into the text exactly as written. */
export function splitJevEvidence(answer: string): JevEvidence[] {
  const pieces: JevEvidence[] = [];
  const add = (from: number, to: number) => {
    const text = answer.slice(from, to);
    // Emphasis marks and closing punctuation are not evidence.
    const start = from + text.match(/^[\s*_]*/)![0].length;
    const end = to - text.match(/[\s*_.,;:!?]*$/)![0].length;
    if (end > start) pieces.push({ start, end });
  };
  let line = 0;
  for (const text of answer.split('\n')) {
    const offset = line + text.match(LIST_MARKER)![0].length;
    const row = answer.slice(offset, line + text.length);
    const quotations = [...row.matchAll(QUOTATION)].map((quote) => ({
      from: quote.index,
      to: quote.index + quote[0].length,
    }));
    let start = offset;
    for (const match of row.matchAll(BREAK)) {
      const to = match.index + match[0].length;
      // A quotation is one piece of evidence, whatever its own punctuation.
      if (quotations.some((quote) => match.index > quote.from && to < quote.to)) continue;
      const end = offset + to;
      add(start, end);
      start = end;
    }
    add(start, line + text.length);
    line += text.length + 1;
  }
  return pieces;
}

/**
 * Every piece likely enough to matter, in reading order. Several pieces can share a mark, but a spread too wide to name returns nothing: no highlight is better than a wrong one.
 */
export function pickJevEvidence(
  pieces: JevEvidence[],
  probabilities: number[],
  maxMarks: number,
): JevEvidence[] {
  const ranked = probabilities
    .map((probability, index) => ({ probability, index }))
    .toSorted((a, b) => b.probability - a.probability || a.index - b.index)
    .slice(0, Math.min(JEV_EVIDENCE_MAX_SHOWN, Math.max(2, maxMarks)));
  const picked = ranked.filter(({ probability }) => probability >= MINIMUM);
  if (picked.reduce((total, { probability }) => total + probability, 0) < COVERAGE) return [];
  return picked.toSorted((a, b) => a.index - b.index).map(({ index }) => pieces[index]);
}
