import { serverEnv } from "@/lib/config/env";

type OpenAlexAuthor = {
  author?: {
    display_name?: string;
  };
};

export type OpenAlexWork = {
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

export type OpenAlexMatch = {
  title: string;
  doi: string | null;
  year: string | null;
  authors: string[];
  sourceName: string | null;
  score: number | null;
};

export async function searchReferenceInOpenAlex(
  reference: string
): Promise<OpenAlexWork | null> {
  const params = new URLSearchParams({
    search: reference,
    "per-page": "1"
  });

  if (serverEnv.openAlexMailto) {
    params.set("mailto", serverEnv.openAlexMailto);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), serverEnv.openAlexTimeoutMs);

  try {
    const response = await fetch(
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

    if (!response.ok) {
      throw new Error("No se pudo consultar la fuente bibliográfica secundaria.");
    }

    const data = (await response.json()) as {
      results?: OpenAlexWork[];
    };

    return data.results?.[0] || null;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("La búsqueda bibliográfica tardó demasiado en responder.");
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

export function mapOpenAlexMatch(match: OpenAlexWork | null): OpenAlexMatch {
  if (!match) {
    return {
      title: "",
      doi: null,
      year: null,
      authors: [],
      sourceName: null,
      score: null
    };
  }

  return {
    title: match.display_name || match.title || "",
    doi: match.doi || match.ids?.doi || null,
    year: match.publication_year ? String(match.publication_year) : null,
    authors:
      match.authorships
        ?.map((authorship) => authorship.author?.display_name || "")
        .filter(Boolean) || [],
    sourceName: match.primary_location?.source?.display_name || null,
    score: null
  };
}
