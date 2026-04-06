import type { CrossrefWork } from "@/lib/references/crossref";
import type { OpenAlexMatch } from "@/lib/references/openAlex";
import { parseReferenceCandidate } from "@/lib/references/referenceParser";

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

type DynamicImporter = (modulePath: string) => Promise<unknown>;

const dynamicImport = new Function(
  "modulePath",
  "return import(modulePath);"
) as DynamicImporter;

function sanitizeFormattedText(text: string) {
  return text
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function splitName(name: string): CslName {
  const trimmedName = name.trim();

  if (!trimmedName) {
    return {};
  }

  const commaParts = trimmedName.split(",").map((part) => part.trim()).filter(Boolean);

  if (commaParts.length >= 2) {
    return {
      family: commaParts[0],
      given: commaParts.slice(1).join(" ")
    };
  }

  const parts = trimmedName.split(/\s+/);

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

function createCslItemFromCrossref(work: CrossrefWork): CslItem {
  return {
    id: work.DOI || work.URL || work.title?.[0] || "crossref-reference",
    type: work.type || "article-journal",
    title: work.title?.[0],
    author:
      work.author?.map((author) => ({
        family: author.family,
        given: author.given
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

function createCslItemFromOpenAlex(match: OpenAlexMatch): CslItem {
  return {
    id: match.doi || match.title || "openalex-reference",
    type: "article-journal",
    title: match.title,
    author: match.authors.map(splitName),
    issued: match.year
      ? {
          "date-parts": [[Number(match.year)]]
        }
      : undefined,
    DOI: match.doi?.replace(/^https?:\/\/doi\.org\//i, ""),
    URL: match.doi || undefined,
    "container-title": match.sourceName || undefined
  };
}

function buildManualApaReference(reference: string) {
  const parsedReference = parseReferenceCandidate(reference);
  const authorList = formatAuthorList(parsedReference.authors);
  const year = parsedReference.year ? `(${parsedReference.year}).` : "(s. f.).";
  const title = parsedReference.title || parsedReference.cleaned;
  const doi = parsedReference.doi
    ? ` https://doi.org/${parsedReference.doi.replace(/^https?:\/\/doi\.org\//i, "")}`
    : "";

  if (!authorList) {
    return `${title}. ${year}${doi}`.replace(/\s+/g, " ").trim();
  }

  return `${authorList} ${year} ${title}.${doi}`.replace(/\s+/g, " ").trim();
}

async function formatWithCitationJs(item: CslItem) {
  try {
    const moduleValue = (await dynamicImport("citation-js")) as {
      default?: new (data: unknown) => {
        format: (
          type: string,
          options?: Record<string, unknown>
        ) => string;
      };
      Cite?: new (data: unknown) => {
        format: (
          type: string,
          options?: Record<string, unknown>
        ) => string;
      };
    };
    const CitationConstructor = moduleValue.default || moduleValue.Cite;

    if (!CitationConstructor) {
      return null;
    }

    const citation = new CitationConstructor(item);
    const formatted = citation.format("bibliography", {
      format: "text",
      template: "apa",
      lang: "en-US"
    });

    return sanitizeFormattedText(formatted);
  } catch {
    return null;
  }
}

export async function formatCrossrefReferenceToApa(work: CrossrefWork) {
  const citationJsResult = await formatWithCitationJs(
    createCslItemFromCrossref(work)
  );

  if (citationJsResult) {
    return citationJsResult;
  }

  try {
    const citework = await import("citework");
    return sanitizeFormattedText(citework.toAPA(citework.fromCrossref(work)));
  } catch {
    return buildManualApaReference(work.title?.[0] || "Referencia sin formato");
  }
}

export async function formatOpenAlexReferenceToApa(match: OpenAlexMatch) {
  const citationJsResult = await formatWithCitationJs(
    createCslItemFromOpenAlex(match)
  );

  if (citationJsResult) {
    return citationJsResult;
  }

  return buildManualApaReference(
    [
      formatAuthorList(match.authors),
      match.year ? `(${match.year}).` : "(s. f.).",
      match.title ? `${match.title}.` : "",
      match.sourceName ? match.sourceName : "",
      match.doi ? `https://doi.org/${match.doi.replace(/^https?:\/\/doi\.org\//i, "")}` : ""
    ]
      .filter(Boolean)
      .join(" ")
  );
}

export async function formatManualReferenceToApa(reference: string) {
  const parsedReference = parseReferenceCandidate(reference);
  const citationJsResult = await formatWithCitationJs({
    id: parsedReference.doi || parsedReference.title || parsedReference.cleaned,
    type: "document",
    title: parsedReference.title || parsedReference.cleaned,
    author: parsedReference.authors.map(splitName),
    issued: parsedReference.year
      ? {
          "date-parts": [[Number(parsedReference.year)]]
        }
      : undefined,
    DOI: parsedReference.doi || undefined
  });

  if (citationJsResult) {
    return citationJsResult;
  }

  return buildManualApaReference(reference);
}
