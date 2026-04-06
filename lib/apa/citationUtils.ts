import type {
  CitationMention,
  CitationValidationResponse,
  ReferenceValidationItem
} from "@/types";

function normalizeToken(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function unique(items: string[]) {
  return Array.from(new Set(items.filter(Boolean)));
}

function normalizeAuthorPart(authorPart: string) {
  return authorPart
    .replace(/\bet al\.\b/gi, "")
    .replace(/\b(and|y|&)\b/gi, ",")
    .replace(/\s+/g, " ")
    .trim();
}

function splitAuthors(authorPart: string) {
  return unique(
    normalizeAuthorPart(authorPart)
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => normalizeToken(item).split(" ").filter(Boolean).pop() || "")
  );
}

function parseReferenceAuthors(reference: string) {
  const referenceStart = reference.split(/\(\d{4}[a-z]?\)/i)[0] || reference;

  return unique(
    referenceStart
      .split(/[,&;]/)
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => normalizeToken(item).split(" ").filter(Boolean).pop() || "")
  );
}

function extractParentheticalCitations(text: string) {
  const mentions: CitationMention[] = [];
  const regex = /\(([^()]*?(?:19|20)\d{2}[a-z]?[^()]*)\)/g;

  for (const match of text.matchAll(regex)) {
    const group = match[1];

    if (!group) continue;

    const segments = group
      .split(";")
      .map((segment) => segment.trim())
      .filter(Boolean);

    segments.forEach((segment, index) => {
      const segmentMatch = segment.match(/^(.+?),(?:\s*)((?:19|20)\d{2}[a-z]?)/);

      if (!segmentMatch) {
        return;
      }

      mentions.push({
        id: `parenthetical-${match.index}-${index}`,
        rawText: segment,
        authors: splitAuthors(segmentMatch[1] || ""),
        year: segmentMatch[2] || "",
        style: "parenthetical",
        matched: false,
        matchedReference: null
      });
    });
  }

  return mentions;
}

function extractNarrativeCitations(text: string) {
  const mentions: CitationMention[] = [];
  const regex =
    /\b([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ'’.-]+(?:\s+(?:y|&)\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ'’.-]+| et al\.)?)\s*\(((?:19|20)\d{2}[a-z]?)\)/g;

  for (const match of text.matchAll(regex)) {
    mentions.push({
      id: `narrative-${match.index}`,
      rawText: match[0],
      authors: splitAuthors(match[1] || ""),
      year: match[2] || "",
      style: "narrative",
      matched: false,
      matchedReference: null
    });
  }

  return mentions;
}

function extractAllCitationMentions(text: string) {
  return [
    ...extractParentheticalCitations(text),
    ...extractNarrativeCitations(text)
  ];
}

function getReferenceAuthors(reference: ReferenceValidationItem) {
  if (reference.matchedAuthors.length > 0) {
    return reference.matchedAuthors.map(normalizeToken);
  }

  return parseReferenceAuthors(reference.reference);
}

function matchCitationToReference(
  citation: CitationMention,
  references: ReferenceValidationItem[]
) {
  const normalizedCitationAuthors = citation.authors.map(normalizeToken);

  return (
    references.find((reference) => {
      if (!reference.year || reference.year !== citation.year) {
        return false;
      }

      const normalizedReferenceAuthors = getReferenceAuthors(reference);

      return normalizedCitationAuthors.some((author) =>
        normalizedReferenceAuthors.includes(author)
      );
    }) || null
  );
}

export function validateCitationsInText(
  text: string,
  references: ReferenceValidationItem[]
): CitationValidationResponse {
  const extractedMentions = extractAllCitationMentions(text);

  const citations = extractedMentions.map((citation) => {
    const matchedReference = matchCitationToReference(citation, references);

    return {
      ...citation,
      matched: Boolean(matchedReference),
      matchedReference: matchedReference?.normalizedReference || matchedReference?.reference || null
    };
  });

  return {
    citations,
    summary: {
      total: citations.length,
      matched: citations.filter((citation) => citation.matched).length,
      missing: citations.filter((citation) => !citation.matched).length
    }
  };
}

export function getCitationPresenceWarning(text: string) {
  const citations = extractAllCitationMentions(text);

  if (citations.length > 0) {
    return null;
  }

  return "No se detectaron citas con formato autor-fecha en el texto.";
}
