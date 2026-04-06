import { buildParentheticalCitationSuggestion } from "@/lib/apa/citationSuggestion";
import { serverEnv } from "@/lib/config/env";
import {
  formatCrossrefReferenceToApa,
  formatManualReferenceToApa,
  formatOpenAlexReferenceToApa
} from "@/lib/references/apaFormatter";
import {
  fetchCrossrefWorkByDoi,
  mapCrossrefMatch,
  searchReferenceInCrossref
} from "@/lib/references/crossref";
import { mapOpenAlexMatch, searchReferenceInOpenAlex } from "@/lib/references/openAlex";
import {
  buildReferenceSearchQuery,
  parseReferenceCandidate
} from "@/lib/references/referenceParser";
import type { ReferenceSource, ReferenceValidationItem } from "@/types";

type CacheEntry = {
  expiresAt: number;
  value: ReferenceValidationItem;
};

const referenceCache = new Map<string, CacheEntry>();

function buildCacheKey(reference: string) {
  return reference.trim().toLowerCase();
}

function getCachedReference(reference: string) {
  const cacheKey = buildCacheKey(reference);
  const cachedItem = referenceCache.get(cacheKey);

  if (!cachedItem) {
    return null;
  }

  if (cachedItem.expiresAt < Date.now()) {
    referenceCache.delete(cacheKey);
    return null;
  }

  return cachedItem.value;
}

function setCachedReference(reference: string, value: ReferenceValidationItem) {
  referenceCache.set(buildCacheKey(reference), {
    value,
    expiresAt: Date.now() + serverEnv.referenceCacheTtlMs
  });
}

function getAuthorSurname(name: string) {
  const parts = name.trim().split(/\s+/);
  return parts[parts.length - 1] || name;
}

function buildReferenceItem(params: {
  reference: string;
  status: "found" | "possible-match" | "not-found";
  matchedTitle: string | null;
  doi: string | null;
  score: number | null;
  year: string | null;
  source: ReferenceSource;
  matchedAuthors: string[];
  normalizedReference: string | null;
}): ReferenceValidationItem {
  return {
    reference: params.reference,
    status: params.status,
    matchedTitle: params.matchedTitle,
    doi: params.doi,
    score: params.score,
    year: params.year,
    source: params.source,
    matchedAuthors: params.matchedAuthors,
    normalizedReference: params.normalizedReference,
    relevance: "unknown",
    warning: null,
    citedInText: false,
    citationSuggestion: null
  };
}

function scoreToStatus(score: number | null) {
  if (score === null) return "possible-match" as const;
  if (score >= 45) return "found" as const;
  if (score >= 20) return "possible-match" as const;
  return "not-found" as const;
}

async function buildManualReference(reference: string) {
  const parsedReference = parseReferenceCandidate(reference);

  const item = buildReferenceItem({
    reference,
    status: "not-found",
    matchedTitle: parsedReference.title,
    doi: parsedReference.doi,
    score: null,
    year: parsedReference.year,
    source: "manual",
    matchedAuthors: parsedReference.authors.map(getAuthorSurname),
    normalizedReference: await formatManualReferenceToApa(reference)
  });

  return {
    ...item,
    citationSuggestion: buildParentheticalCitationSuggestion(item)
  };
}

export async function resolveReference(reference: string): Promise<ReferenceValidationItem> {
  const cachedReference = getCachedReference(reference);

  if (cachedReference) {
    return cachedReference;
  }

  let crossrefCandidate: ReferenceValidationItem | null = null;
  const parsedReference = parseReferenceCandidate(reference);
  const searchQuery = buildReferenceSearchQuery(reference) || reference;

  try {
    const crossrefWork = parsedReference.doi
      ? await fetchCrossrefWorkByDoi(parsedReference.doi)
      : await searchReferenceInCrossref(searchQuery);

    if (crossrefWork) {
      const mappedMatch = mapCrossrefMatch(crossrefWork);
      const formattedReference = await formatCrossrefReferenceToApa(crossrefWork);
      const item = buildReferenceItem({
        reference,
        status: scoreToStatus(mappedMatch.score),
        matchedTitle: mappedMatch.title || null,
        doi: mappedMatch.doi || null,
        score: mappedMatch.score,
        year: mappedMatch.year,
        source: "crossref",
        matchedAuthors: mappedMatch.authors,
        normalizedReference: formattedReference || null
      });
      const enrichedItem = {
        ...item,
        citationSuggestion: buildParentheticalCitationSuggestion(item)
      };

      if (enrichedItem.status === "found") {
        setCachedReference(reference, enrichedItem);
        return enrichedItem;
      }

      crossrefCandidate = enrichedItem;
    }
  } catch {
    // Intentamos con una fuente secundaria antes de dar por perdida la referencia.
  }

  try {
    const openAlexWork = await searchReferenceInOpenAlex(searchQuery);

    if (openAlexWork) {
      const mappedMatch = mapOpenAlexMatch(openAlexWork);
      const formattedReference = mappedMatch.title
        ? await formatOpenAlexReferenceToApa(mappedMatch)
        : null;
      const item = buildReferenceItem({
        reference,
        status: mappedMatch.title ? "possible-match" : "not-found",
        matchedTitle: mappedMatch.title || null,
        doi: mappedMatch.doi,
        score: null,
        year: mappedMatch.year,
        source: "openalex",
        matchedAuthors: mappedMatch.authors.map(getAuthorSurname),
        normalizedReference: formattedReference
      });
      const enrichedItem = {
        ...item,
        citationSuggestion: buildParentheticalCitationSuggestion(item)
      };

      setCachedReference(reference, enrichedItem);
      return enrichedItem;
    }
  } catch {
    // Si también falla la fuente secundaria, devolvemos la referencia original.
  }

  if (crossrefCandidate) {
    setCachedReference(reference, crossrefCandidate);
    return crossrefCandidate;
  }

  const fallbackReference = await buildManualReference(reference);
  setCachedReference(reference, fallbackReference);

  return fallbackReference;
}

export async function resolveReferences(references: string[]) {
  const items: ReferenceValidationItem[] = [];

  for (const reference of references) {
    items.push(await resolveReference(reference));
  }

  return items;
}
