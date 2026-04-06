import { AlignmentType, Paragraph, TextRun } from "docx";
import { serverEnv } from "@/lib/config/env";
import { parseReferenceCandidate } from "@/lib/references/referenceParser";

export const DOI_REGEX = /10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i;

const DOUBLE_SPACING = 480;
const HANGING_INDENT_TWIPS = 720; // 1.27 cm

type QueueLike = {
  add<T>(task: () => Promise<T>): Promise<T>;
};

type CitationJsConstructor = new (data: unknown) => {
  format(type: string, options?: Record<string, unknown>): string;
};

type CrossrefAuthor = {
  family?: string;
  given?: string;
  name?: string;
};

type CrossrefWork = {
  DOI?: string;
  URL?: string;
  title?: string[];
  type?: string;
  author?: CrossrefAuthor[];
  issued?: {
    "date-parts"?: Array<Array<number>>;
  };
  "container-title"?: string[];
  publisher?: string;
};

type OpenAlexAuthor = {
  author?: {
    display_name?: string;
  };
};

type OpenAlexWork = {
  id?: string;
  display_name?: string;
  title?: string;
  publication_year?: number;
  doi?: string;
  ids?: {
    doi?: string;
  };
  authorships?: OpenAlexAuthor[];
  primary_location?: {
    source?: {
      display_name?: string;
    };
  };
};

type CslName = {
  family?: string;
  given?: string;
  literal?: string;
};

type CslItem = {
  id: string;
  type: string;
  title?: string;
  author?: CslName[];
  issued?: {
    "date-parts": Array<Array<number>>;
  };
  DOI?: string;
  URL?: string;
  publisher?: string;
  "container-title"?: string;
};

export type NormalizedReferenceResult = {
  raw: string;
  formatted: string;
  warning: string | null;
  source: "crossref" | "openalex" | "original";
  doi: string | null;
  authors: string[];
  year: string | null;
  title: string | null;
  publication: string | null;
  sortKey: string;
};

type DynamicImporter = (modulePath: string) => Promise<unknown>;

const dynamicImport = new Function(
  "modulePath",
  "return import(modulePath);"
) as DynamicImporter;

const referenceCache = new Map<string, Promise<NormalizedReferenceResult>>();
const crossrefCache = new Map<string, Promise<CrossrefWork | null>>();
const openAlexCache = new Map<string, Promise<OpenAlexWork | null>>();

let queuePromise: Promise<QueueLike> | null = null;

function normalizeWhitespace(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function sanitizeFormattedText(value: string) {
  return value
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function getCacheKey(value: string) {
  return normalizeWhitespace(value).toLowerCase();
}

function extractDoi(referenceLine: string) {
  return referenceLine.match(DOI_REGEX)?.[0] || null;
}

function getAuthorSurname(name: string) {
  const parts = normalizeWhitespace(name).split(/\s+/);
  return parts[parts.length - 1] || name;
}

function buildSortKey(authors: string[], title: string | null) {
  return normalizeWhitespace(getAuthorSurname(authors[0] || title || "zzzz"));
}

function splitName(name: string): CslName {
  const cleanedName = normalizeWhitespace(name);

  if (!cleanedName) {
    return {};
  }

  const commaParts = cleanedName.split(",").map((part) => part.trim()).filter(Boolean);

  if (commaParts.length >= 2) {
    return {
      family: commaParts[0],
      given: commaParts.slice(1).join(" ")
    };
  }

  const parts = cleanedName.split(/\s+/);

  if (parts.length === 1) {
    return {
      family: parts[0]
    };
  }

  return {
    family: parts[parts.length - 1],
    given: parts.slice(0, -1).join(" ")
  };
}

function toAuthorInitials(name: string) {
  const parsedName = splitName(name);

  if (!parsedName.family && !parsedName.given) {
    return name.trim();
  }

  const initials = (parsedName.given || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => `${part[0]?.toUpperCase() || ""}.`)
    .join(" ");

  if (!parsedName.family) {
    return initials;
  }

  return initials ? `${parsedName.family}, ${initials}` : parsedName.family;
}

function formatAuthorList(authors: string[]) {
  const normalizedAuthors = authors.filter(Boolean).map(toAuthorInitials);

  if (normalizedAuthors.length === 0) {
    return "";
  }

  if (normalizedAuthors.length === 1) {
    return normalizedAuthors[0];
  }

  if (normalizedAuthors.length === 2) {
    return `${normalizedAuthors[0]}, & ${normalizedAuthors[1]}`;
  }

  return `${normalizedAuthors.slice(0, -1).join(", ")}, & ${
    normalizedAuthors[normalizedAuthors.length - 1]
  }`;
}

function buildManualApaReference(
  rawLine: string,
  authors: string[],
  year: string | null,
  title: string | null,
  doi: string | null
) {
  const authorList = formatAuthorList(authors);
  const normalizedTitle = title || normalizeWhitespace(rawLine);
  const normalizedYear = year ? `(${year}).` : "(s. f.).";
  const doiText = doi
    ? ` https://doi.org/${doi.replace(/^https?:\/\/doi\.org\//i, "")}`
    : "";

  if (!authorList) {
    return `${normalizedTitle}. ${normalizedYear}${doiText}`
      .replace(/\s+/g, " ")
      .trim();
  }

  return `${authorList} ${normalizedYear} ${normalizedTitle}.${doiText}`
    .replace(/\s+/g, " ")
    .trim();
}

async function getQueue() {
  if (!queuePromise) {
    queuePromise = (async () => {
      const moduleValue = (await dynamicImport("p-queue")) as {
        default?: new (options?: Record<string, unknown>) => QueueLike;
      };
      const QueueConstructor = moduleValue.default;

      if (!QueueConstructor) {
        throw new Error(
          'No se pudo cargar "p-queue". Instálalo para habilitar el límite de 50 requests por segundo.'
        );
      }

      return new QueueConstructor({
        concurrency: 10,
        intervalCap: 50,
        interval: 1000,
        carryoverConcurrencyCount: true
      });
    })();
  }

  return queuePromise;
}

async function rateLimitedFetch(url: string, init?: RequestInit) {
  const queue = await getQueue();
  return queue.add(async () => {
    const response = await fetch(url, init);

    if (!response.ok) {
      throw new Error(`La API devolvió ${response.status} para ${url}.`);
    }

    return response;
  });
}

function createCslItemFromCrossref(work: CrossrefWork): CslItem {
  return {
    id: work.DOI || work.URL || work.title?.[0] || "crossref-reference",
    type: work.type || "article-journal",
    title: work.title?.[0],
    author:
      work.author?.map((author) => ({
        family: author.family,
        given: author.given,
        literal:
          !author.family && !author.given ? normalizeWhitespace(author.name || "") : undefined
      })) || [],
    issued: work.issued?.["date-parts"]?.[0]?.[0]
      ? {
          "date-parts": [[work.issued["date-parts"][0][0]]]
        }
      : undefined,
    DOI: work.DOI,
    URL: work.URL,
    publisher: work.publisher,
    "container-title": work["container-title"]?.[0]
  };
}

function createCslItemFromOpenAlex(work: OpenAlexWork, searchTitle: string): CslItem {
  return {
    id: work.doi || work.ids?.doi || work.id || searchTitle,
    type: "article-journal",
    title: work.display_name || work.title || searchTitle,
    author:
      work.authorships
        ?.map((authorShip) => splitName(authorShip.author?.display_name || ""))
        .filter((author) => author.family || author.given || author.literal) || [],
    issued: work.publication_year
      ? {
          "date-parts": [[work.publication_year]]
        }
      : undefined,
    DOI: (work.doi || work.ids?.doi || "").replace(/^https?:\/\/doi\.org\//i, "") || undefined,
    URL: work.doi || work.ids?.doi || undefined,
    "container-title": work.primary_location?.source?.display_name || undefined
  };
}

async function formatWithCitationJs(item: CslItem) {
  const moduleValue = (await dynamicImport("citation-js")) as {
    default?: CitationJsConstructor;
    Cite?: CitationJsConstructor;
  };
  const CitationConstructor = moduleValue.default || moduleValue.Cite;

  if (!CitationConstructor) {
    throw new Error(
      'No se pudo cargar "citation-js". Instálalo para formatear referencias en estilo APA 7.'
    );
  }

  const citation = new CitationConstructor(item);
  const formatted = citation.format("bibliography", {
    format: "text",
    template: "apa",
    lang: "en-US"
  });

  return sanitizeFormattedText(formatted);
}

async function fetchCrossrefWorkByDoi(doi: string) {
  const normalizedDoi = doi.replace(/^https?:\/\/doi\.org\//i, "").trim();

  if (!normalizedDoi) {
    return null;
  }

  const cacheKey = normalizedDoi.toLowerCase();
  const cached = crossrefCache.get(cacheKey);

  if (cached) {
    return cached;
  }

  const promise = (async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), serverEnv.crossrefTimeoutMs);

    try {
      const response = await rateLimitedFetch(
        `${serverEnv.crossrefBaseUrl}/works/${encodeURIComponent(normalizedDoi)}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            "User-Agent": serverEnv.crossrefUserAgent
          },
          cache: "no-store",
          signal: controller.signal
        }
      );

      const data = (await response.json()) as {
        message?: CrossrefWork;
      };

      return data.message || null;
    } finally {
      clearTimeout(timeoutId);
    }
  })();

  crossrefCache.set(cacheKey, promise);
  return promise;
}

async function searchOpenAlexByTitle(title: string) {
  const normalizedTitle = normalizeWhitespace(title);

  if (!normalizedTitle) {
    return null;
  }

  const cacheKey = normalizedTitle.toLowerCase();
  const cached = openAlexCache.get(cacheKey);

  if (cached) {
    return cached;
  }

  const promise = (async () => {
    const params = new URLSearchParams({
      search: normalizedTitle,
      "per-page": "1"
    });

    if (serverEnv.openAlexMailto) {
      params.set("mailto", serverEnv.openAlexMailto);
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), serverEnv.openAlexTimeoutMs);

    try {
      const response = await rateLimitedFetch(
        `${serverEnv.openAlexBaseUrl}/works?${params.toString()}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json"
          },
          cache: "no-store",
          signal: controller.signal
        }
      );

      const data = (await response.json()) as {
        results?: OpenAlexWork[];
      };

      return data.results?.[0] || null;
    } finally {
      clearTimeout(timeoutId);
    }
  })();

  openAlexCache.set(cacheKey, promise);
  return promise;
}

function buildCrossrefResult(raw: string, work: CrossrefWork, formatted: string) {
  const authors =
    work.author
      ?.map((author) => author.family || author.name || author.given || "")
      .filter(Boolean) || [];
  const year = work.issued?.["date-parts"]?.[0]?.[0]
    ? String(work.issued["date-parts"][0][0])
    : null;
  const title = work.title?.[0] || null;
  const publication = work["container-title"]?.[0] || work.publisher || null;

  return {
    raw,
    formatted,
    warning: null,
    source: "crossref" as const,
    doi: work.DOI || null,
    authors,
    year,
    title,
    publication,
    sortKey: buildSortKey(authors, title)
  };
}

function buildOpenAlexResult(
  raw: string,
  work: OpenAlexWork,
  formatted: string,
  fallbackTitle: string
) {
  const authors =
    work.authorships
      ?.map((authorship) => authorship.author?.display_name || "")
      .filter(Boolean) || [];
  const title = work.display_name || work.title || fallbackTitle;
  const publication = work.primary_location?.source?.display_name || null;

  return {
    raw,
    formatted,
    warning: null,
    source: "openalex" as const,
    doi: work.doi || work.ids?.doi || null,
    authors,
    year: work.publication_year ? String(work.publication_year) : null,
    title,
    publication,
    sortKey: buildSortKey(authors, title)
  };
}

function buildOriginalResult(raw: string, warning: string): NormalizedReferenceResult {
  const parsed = parseReferenceCandidate(raw);
  const formatted = buildManualApaReference(
    raw,
    parsed.authors,
    parsed.year,
    parsed.title,
    parsed.doi
  );

  return {
    raw,
    formatted,
    warning,
    source: "original",
    doi: parsed.doi,
    authors: parsed.authors,
    year: parsed.year,
    title: parsed.title,
    publication: null,
    sortKey: buildSortKey(parsed.authors, parsed.title || raw)
  };
}

export async function normalizeReferenceLine(
  referenceLine: string
): Promise<NormalizedReferenceResult> {
  const trimmedLine = normalizeWhitespace(referenceLine);

  if (!trimmedLine) {
    return buildOriginalResult(referenceLine, "La línea de referencia está vacía.");
  }

  const cacheKey = getCacheKey(trimmedLine);
  const cached = referenceCache.get(cacheKey);

  if (cached) {
    return cached;
  }

  const promise = (async () => {
    const parsed = parseReferenceCandidate(trimmedLine);
    const doi = extractDoi(trimmedLine);

    if (doi) {
      try {
        const crossrefWork = await fetchCrossrefWorkByDoi(doi);

        if (crossrefWork) {
          const formatted = await formatWithCitationJs(
            createCslItemFromCrossref(crossrefWork)
          );

          return buildCrossrefResult(trimmedLine, crossrefWork, formatted);
        }
      } catch (error) {
        return buildOriginalResult(
          trimmedLine,
          error instanceof Error
            ? `No se pudo resolver el DOI en Crossref: ${error.message}`
            : "No se pudo resolver el DOI en Crossref."
        );
      }
    }

    const searchTitle = parsed.title || trimmedLine;

    try {
      const openAlexWork = await searchOpenAlexByTitle(searchTitle);

      if (openAlexWork) {
        const formatted = await formatWithCitationJs(
          createCslItemFromOpenAlex(openAlexWork, searchTitle)
        );

        return buildOpenAlexResult(trimmedLine, openAlexWork, formatted, searchTitle);
      }
    } catch (error) {
      return buildOriginalResult(
        trimmedLine,
        error instanceof Error
          ? `No se pudo buscar la referencia por título: ${error.message}`
          : "No se pudo buscar la referencia por título."
      );
    }

    return buildOriginalResult(
      trimmedLine,
      "No se encontraron metadatos automáticos. Se conserva la referencia original."
    );
  })();

  referenceCache.set(cacheKey, promise);
  return promise;
}

export async function normalizeReferenceLines(
  referenceLines: string[]
): Promise<NormalizedReferenceResult[]> {
  const normalizedResults = await Promise.all(
    referenceLines
      .map((line) => normalizeWhitespace(line))
      .filter(Boolean)
      .map((line) => normalizeReferenceLine(line))
  );

  return normalizedResults.sort((left, right) =>
    left.sortKey.localeCompare(right.sortKey, "es", {
      sensitivity: "base"
    })
  );
}

export async function buildReferenceParagraphs(
  referenceLines: string[]
) {
  const normalizedReferences = await normalizeReferenceLines(referenceLines);

  return normalizedReferences.map(
    (reference) =>
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: {
          line: DOUBLE_SPACING,
          before: 0,
          after: 0
        },
        indent: {
          left: HANGING_INDENT_TWIPS,
          hanging: HANGING_INDENT_TWIPS
        },
        children: [
          new TextRun({
            text: reference.formatted,
            font: "Times New Roman",
            size: 24
          })
        ]
      })
  );
}
