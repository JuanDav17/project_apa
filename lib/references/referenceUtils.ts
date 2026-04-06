import { validateCitationsInText } from "@/lib/apa/citationUtils";
import { resolveReferences } from "@/lib/references/referenceLookup";
import { parseReferenceCandidate } from "@/lib/references/referenceParser";
import type {
  ReferenceRelevance,
  ReferenceValidationItem,
  ReferenceValidationResponse
} from "@/types";

const REFERENCE_HEADING_REGEX = /^(references|referencias|bibliograf[ií]a)$/i;
const STOP_WORDS = new Set([
  "ante",
  "bajo",
  "cada",
  "como",
  "con",
  "contra",
  "cual",
  "cuales",
  "cuando",
  "desde",
  "donde",
  "durante",
  "entre",
  "esta",
  "este",
  "estos",
  "estas",
  "fue",
  "han",
  "hasta",
  "hacia",
  "las",
  "los",
  "para",
  "pero",
  "por",
  "que",
  "segun",
  "sin",
  "sobre",
  "sus",
  "the",
  "una",
  "unas",
  "uno",
  "unos",
  "y"
]);

type ReferenceSection = {
  heading: string | null;
  references: string[];
  startIndex: number;
};

function normalizeText(text: string) {
  return text.replace(/\r\n/g, "\n").trim();
}

function splitIntoLines(text: string) {
  return normalizeText(text)
    .split("\n")
    .map((line) => line.trim());
}

function collapseInnerLineBreaks(text: string) {
  return text.replace(/\n+/g, " ").replace(/\s+/g, " ").trim();
}

function normalizeToken(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripReferenceNumbering(value: string) {
  return value.replace(/^\s*(?:\[\d+\]|\d+[\.\)])\s*/, "").trim();
}

function findReferenceHeadingIndex(paragraphs: string[]) {
  return paragraphs.findIndex((paragraph) =>
    REFERENCE_HEADING_REGEX.test(paragraph.trim())
  );
}

function findTrailingReferenceBlockStart(paragraphs: string[]) {
  let startIndex = -1;

  for (let index = paragraphs.length - 1; index >= 0; index -= 1) {
    if (isLikelyReferenceParagraph(paragraphs[index])) {
      startIndex = index;
      continue;
    }

    if (startIndex !== -1) {
      break;
    }
  }

  return startIndex;
}

function getReferenceSectionFromParagraphs(paragraphs: string[]): ReferenceSection {
  const headingIndex = findReferenceHeadingIndex(paragraphs);

  if (headingIndex >= 0) {
    return {
      heading: paragraphs[headingIndex] || null,
      references: paragraphs.slice(headingIndex + 1).filter(Boolean),
      startIndex: headingIndex
    };
  }

  const trailingStart = findTrailingReferenceBlockStart(paragraphs);

  if (trailingStart >= 0) {
    return {
      heading: null,
      references: paragraphs.slice(trailingStart).filter(Boolean),
      startIndex: trailingStart
    };
  }

  return {
    heading: null,
    references: [],
    startIndex: -1
  };
}

function isReferenceEntryStart(line: string) {
  const candidate = stripReferenceNumbering(line);

  if (!candidate) {
    return false;
  }

  return (
    /^[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ'’.-]+,\s/.test(candidate) ||
    /^[A-ZÁÉÍÓÚÑ][^0-9]{2,}?\((?:19|20)\d{2}[a-z]?\)/.test(candidate) ||
    /^doi[:\s]/i.test(candidate) ||
    /^https?:\/\//i.test(candidate)
  );
}

function assembleReferenceEntries(lines: string[]) {
  const entries: string[] = [];
  let currentEntry = "";

  for (const rawLine of lines) {
    const line = stripReferenceNumbering(rawLine);

    if (!line) {
      if (currentEntry) {
        entries.push(currentEntry.trim());
        currentEntry = "";
      }

      continue;
    }

    if (!currentEntry) {
      currentEntry = line;
      continue;
    }

    if (isReferenceEntryStart(line)) {
      entries.push(currentEntry.trim());
      currentEntry = line;
      continue;
    }

    currentEntry = `${currentEntry} ${line}`.trim();
  }

  if (currentEntry) {
    entries.push(currentEntry.trim());
  }

  return entries.filter(Boolean);
}

function extractReferenceEntriesFromLines(text: string) {
  const lines = splitIntoLines(text);
  const headingLineIndex = lines.findIndex((line) =>
    REFERENCE_HEADING_REGEX.test(line)
  );

  if (headingLineIndex < 0) {
    return [];
  }

  return assembleReferenceEntries(lines.slice(headingLineIndex + 1));
}

export function splitIntoParagraphs(text: string): string[] {
  return normalizeText(text)
    .split(/\n\s*\n+/)
    .map(collapseInnerLineBreaks)
    .filter(Boolean);
}

export function isLikelyReferenceParagraph(paragraph: string): boolean {
  const candidate = paragraph.trim();

  if (candidate.length < 30) return false;

  const hasYear = /(?:\(|\[)?(19|20)\d{2}[a-z]?(?:\)|\])/.test(candidate);
  const hasAuthorLikeStart = /^[A-ZÁÉÍÓÚÑ][^0-9]{2,}/.test(candidate);
  const hasSentenceLikeStructure = /\.\s/.test(candidate);
  const hasSourceCue = /(doi\.org|https?:\/\/|vol\.|pp\.|editorial|journal)/i.test(
    candidate
  );

  return hasYear && hasAuthorLikeStart && (hasSentenceLikeStructure || hasSourceCue);
}

export function getReferenceSection(text: string): ReferenceSection {
  const paragraphSection = getReferenceSectionFromParagraphs(splitIntoParagraphs(text));
  const lineEntries = extractReferenceEntriesFromLines(text);

  if (lineEntries.length > 0) {
    return {
      ...paragraphSection,
      references: lineEntries
    };
  }

  return paragraphSection;
}

export function extractReferenceCandidates(text: string): string[] {
  const lineEntries = extractReferenceEntriesFromLines(text);

  if (lineEntries.length > 0) {
    return lineEntries;
  }

  const paragraphs = splitIntoParagraphs(text);
  const referenceSection = getReferenceSectionFromParagraphs(paragraphs);

  if (referenceSection.references.length > 0) {
    return referenceSection.references;
  }

  return paragraphs.filter(isLikelyReferenceParagraph);
}

export function extractBodyParagraphs(text: string): string[] {
  const paragraphs = splitIntoParagraphs(text);
  const referenceSection = getReferenceSectionFromParagraphs(paragraphs);

  if (referenceSection.startIndex >= 0) {
    return paragraphs.slice(0, referenceSection.startIndex).filter(Boolean);
  }

  return paragraphs;
}

export function hasReferenceSection(text: string): boolean {
  return (
    extractReferenceEntriesFromLines(text).length > 0 ||
    getReferenceSection(text).references.length > 0
  );
}

function extractTopicKeywords(text: string) {
  const frequency = new Map<string, number>();
  const bodyText = extractBodyParagraphs(text).join(" ");

  for (const token of normalizeToken(bodyText).split(/\s+/)) {
    if (!token || token.length < 4 || STOP_WORDS.has(token)) {
      continue;
    }

    frequency.set(token, (frequency.get(token) || 0) + 1);
  }

  return Array.from(frequency.entries())
    .sort((left, right) => right[1] - left[1])
    .slice(0, 20)
    .map(([token]) => token);
}

function getReferenceSearchText(reference: ReferenceValidationItem) {
  return normalizeToken(
    [
      reference.matchedTitle,
      reference.normalizedReference,
      reference.reference
    ]
      .filter(Boolean)
      .join(" ")
  );
}

function buildReferenceWarning(
  reference: ReferenceValidationItem,
  isPossiblyUnrelated: boolean
) {
  const warnings: string[] = [];
  const parsed = parseReferenceCandidate(reference.reference);

  if (reference.status === "not-found") {
    warnings.push("No se pudo verificar automáticamente esta referencia.");
  }

  if (reference.source === "manual") {
    warnings.push("La referencia sigue en modo manual y requiere revisión humana.");
  }

  if (reference.matchedAuthors.length === 0 && parsed.authors.length === 0) {
    warnings.push("No se identificó con claridad el autor principal.");
  }

  if (isPossiblyUnrelated) {
    warnings.push("La referencia parece poco relacionada con los temas dominantes del texto.");
  }

  return warnings.length > 0 ? warnings.join(" ") : null;
}

function enrichReferencesWithContentSignals(
  text: string,
  references: ReferenceValidationItem[]
) {
  const topicKeywords = extractTopicKeywords(text);
  const citationValidation = validateCitationsInText(
    extractBodyParagraphs(text).join("\n\n"),
    references
  );

  return references.map((reference) => {
    const referenceText = getReferenceSearchText(reference);
    const overlap = topicKeywords.filter(
      (keyword) => keyword && referenceText.includes(keyword)
    ).length;
    const relevance: ReferenceRelevance =
      topicKeywords.length === 0
        ? "unknown"
        : overlap > 0
        ? "related"
        : "possibly-unrelated";
    const citedInText = citationValidation.citations.some(
      (citation) =>
        citation.matchedReference === reference.normalizedReference ||
        citation.matchedReference === reference.reference
    );

    return {
      ...reference,
      relevance,
      citedInText,
      warning: buildReferenceWarning(reference, relevance === "possibly-unrelated")
    };
  });
}

export async function validateReferencesAgainstCrossref(
  text: string
): Promise<ReferenceValidationResponse> {
  const references = extractReferenceCandidates(text);
  const results = enrichReferencesWithContentSignals(
    text,
    await resolveReferences(references)
  );

  return {
    references: results,
    summary: {
      total: results.length,
      found: results.filter((item) => item.status === "found").length,
      possibleMatches: results.filter((item) => item.status === "possible-match")
        .length,
      notFound: results.filter((item) => item.status === "not-found").length
    }
  };
}
