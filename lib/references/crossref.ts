import type { Reference as CiteworkCrossrefWork } from "citework";
import { serverEnv } from "@/lib/config/env";

export type CrossrefWork = CiteworkCrossrefWork & {
  issued?: {
    "date-parts"?: Array<Array<number>>;
  };
  "container-title"?: string[];
  publisher?: string;
  URL?: string;
  type?: string;
};

export type CrossrefMatch = {
  title: string;
  doi: string;
  score: number | null;
  year: string | null;
  authors: string[];
  sourceName: string | null;
};

function buildCrossrefHeaders() {
  return {
    Accept: "application/json",
    "User-Agent": serverEnv.crossrefUserAgent
  };
}

export async function searchReferenceInCrossref(
  reference: string
): Promise<CrossrefWork | null> {
  const params = new URLSearchParams({
    "query.bibliographic": reference,
    rows: "1"
  });

  if (serverEnv.crossrefMailto) {
    params.set("mailto", serverEnv.crossrefMailto);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), serverEnv.crossrefTimeoutMs);

  try {
    const response = await fetch(
      `${serverEnv.crossrefBaseUrl}/works?${params.toString()}`,
      {
        method: "GET",
        headers: buildCrossrefHeaders(),
        cache: "no-store",
        signal: controller.signal
      }
    );

    if (!response.ok) {
      throw new Error("CrossRef devolvió una respuesta no válida.");
    }

    const data = (await response.json()) as {
      message?: {
        items?: CrossrefWork[];
      };
    };

    return data.message?.items?.[0] || null;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("CrossRef tardó demasiado en responder.");
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchCrossrefWorkByDoi(
  doi: string
): Promise<CrossrefWork | null> {
  const normalizedDoi = doi.replace(/^https?:\/\/doi\.org\//i, "").trim();

  if (!normalizedDoi) {
    return null;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), serverEnv.crossrefTimeoutMs);

  try {
    const response = await fetch(
      `${serverEnv.crossrefBaseUrl}/works/${encodeURIComponent(normalizedDoi)}`,
      {
        method: "GET",
        headers: buildCrossrefHeaders(),
        cache: "no-store",
        signal: controller.signal
      }
    );

    if (!response.ok) {
      throw new Error("CrossRef no devolvió datos para el DOI enviado.");
    }

    const data = (await response.json()) as {
      message?: CrossrefWork;
    };

    return data.message || null;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("CrossRef tardó demasiado en responder.");
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

export function mapCrossrefMatch(match: CrossrefWork | null): CrossrefMatch {
  if (!match) {
    return {
      title: "",
      doi: "",
      score: null,
      year: null,
      authors: [],
      sourceName: null
    };
  }

  return {
    title: match.title?.[0] || "",
    doi: match.DOI || "",
    score: typeof match.score === "number" ? match.score : null,
    year: match?.issued?.["date-parts"]?.[0]?.[0]
      ? String(match.issued["date-parts"][0][0])
      : null,
    authors:
      match.author
        ?.map((author) => author.family || author.given || "")
        .filter(Boolean) || [],
    sourceName: match["container-title"]?.[0] || match.publisher || null
  };
}
