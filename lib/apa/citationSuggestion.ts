import { parseReferenceCandidate } from "@/lib/references/referenceParser";
import type { ReferenceValidationItem } from "@/types";

function getFallbackAuthors(reference: ReferenceValidationItem) {
  if (reference.matchedAuthors.length > 0) {
    return reference.matchedAuthors;
  }

  return parseReferenceCandidate(reference.reference).authors;
}

function buildShortTitle(reference: ReferenceValidationItem) {
  const candidate =
    reference.matchedTitle || parseReferenceCandidate(reference.reference).title || "Fuente";

  return candidate
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .slice(0, 4)
    .join(" ");
}

export function buildParentheticalCitationSuggestion(
  reference: ReferenceValidationItem
) {
  const authors = getFallbackAuthors(reference).filter(Boolean);
  const year = reference.year || "s. f.";

  if (authors.length === 1) {
    return `(${authors[0]}, ${year})`;
  }

  if (authors.length === 2) {
    return `(${authors[0]} & ${authors[1]}, ${year})`;
  }

  if (authors.length >= 3) {
    return `(${authors[0]} et al., ${year})`;
  }

  return `(${buildShortTitle(reference)}, ${year})`;
}
