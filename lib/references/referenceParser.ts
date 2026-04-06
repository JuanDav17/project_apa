export type ParsedReferenceCandidate = {
  raw: string;
  cleaned: string;
  doi: string | null;
  year: string | null;
  authors: string[];
  title: string | null;
};

const DOI_REGEX = /10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i;

function normalizeWhitespace(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function stripHtml(value: string) {
  return value.replace(/<[^>]+>/g, " ");
}

function stripReferenceNumbering(value: string) {
  return value.replace(/^\s*(?:\[\d+\]|\d+[\.\)])\s*/, "").trim();
}

function extractReferenceYear(value: string) {
  const match = value.match(/\((19|20)\d{2}[a-z]?\)|\b(19|20)\d{2}[a-z]?\b/);

  if (!match) {
    return null;
  }

  return match[0].replace(/[()]/g, "");
}

function extractReferenceAuthors(value: string) {
  const authorSegment =
    value.split(/\((?:19|20)\d{2}[a-z]?\)/)[0] ||
    value.split(/\b(?:19|20)\d{2}[a-z]?\b/)[0] ||
    "";

  const surnameMatches = Array.from(
    authorSegment.matchAll(/([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ'’.-]+)\s*,/g)
  )
    .map((match) => normalizeWhitespace(match[1] || ""))
    .filter(Boolean);

  if (surnameMatches.length > 0) {
    return surnameMatches;
  }

  return authorSegment
    .split(/\b(?:and|y|&)\b|;/i)
    .map((author) => normalizeWhitespace(author))
    .filter(Boolean)
    .map((author) => author.replace(/\bet al\.\b/gi, "").trim())
    .filter(Boolean);
}

function extractReferenceTitle(value: string) {
  const afterYear = value.split(/\((?:19|20)\d{2}[a-z]?\)\.?\s*/)[1] || value;
  const withoutUrl = afterYear.replace(/https?:\/\/\S+/gi, "");
  const sentences = withoutUrl
    .split(/\.\s+/)
    .map((sentence) => normalizeWhitespace(sentence))
    .filter(Boolean);

  return sentences[0] || null;
}

export function extractDoi(reference: string) {
  return reference.match(DOI_REGEX)?.[0] || null;
}

export function parseReferenceCandidate(reference: string): ParsedReferenceCandidate {
  const cleaned = normalizeWhitespace(stripReferenceNumbering(stripHtml(reference)));

  return {
    raw: reference,
    cleaned,
    doi: extractDoi(cleaned),
    year: extractReferenceYear(cleaned),
    authors: extractReferenceAuthors(cleaned),
    title: extractReferenceTitle(cleaned)
  };
}

export function buildReferenceSearchQuery(reference: string) {
  const parsed = parseReferenceCandidate(reference);

  if (parsed.doi) {
    return parsed.doi;
  }

  return [parsed.title, parsed.authors[0], parsed.year]
    .filter(Boolean)
    .join(" ")
    .trim();
}
