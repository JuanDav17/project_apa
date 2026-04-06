import { serverEnv } from "@/lib/config/env";
import type {
  GrammarCheckResponse,
  GrammarMatch
} from "@/types";

type LanguageToolMatch = {
  message: string;
  shortMessage: string;
  offset: number;
  length: number;
  sentence: string;
  replacements?: Array<{ value: string }>;
  rule?: {
    id?: string;
    category?: {
      name?: string;
    };
  };
  context?: {
    text: string;
    offset: number;
    length: number;
  };
};

type LanguageToolResponse = {
  matches?: LanguageToolMatch[];
  language?: {
    name?: string;
    code?: string;
    detectedLanguage?: {
      name?: string;
      code?: string;
    };
  };
};

function buildChunks(text: string, maxLength = 18000) {
  const chunks: Array<{ text: string; start: number }> = [];
  let start = 0;

  while (start < text.length) {
    let end = Math.min(start + maxLength, text.length);

    if (end < text.length) {
      const lastParagraphBreak = text.lastIndexOf("\n\n", end);

      if (lastParagraphBreak > start + Math.floor(maxLength * 0.5)) {
        end = lastParagraphBreak + 2;
      }
    }

    chunks.push({
      text: text.slice(start, end),
      start
    });

    start = end;
  }

  return chunks;
}

function normalizeMatch(raw: LanguageToolMatch, baseOffset: number): GrammarMatch {
  return {
    id: crypto.randomUUID(),
    message: raw.message,
    shortMessage: raw.shortMessage || "",
    offset: raw.offset + baseOffset,
    length: raw.length,
    sentence: raw.sentence,
    ruleId: raw.rule?.id || "unknown-rule",
    category: raw.rule?.category?.name || "General",
    replacements: (raw.replacements || []).map((item) => ({
      value: item.value
    })),
    context: {
      text: raw.context?.text || raw.sentence || "",
      offset: raw.context?.offset || 0,
      length: raw.context?.length || raw.length
    }
  };
}

function getLanguageLabel(
  requestedLanguage: string,
  latestChunkResponse?: LanguageToolResponse
) {
  const detected = latestChunkResponse?.language?.detectedLanguage;

  if (requestedLanguage === "auto" && detected?.name) {
    return {
      code: detected.code || "auto",
      name: detected.name
    };
  }

  return {
    code: latestChunkResponse?.language?.code || requestedLanguage,
    name:
      latestChunkResponse?.language?.name ||
      (requestedLanguage === "auto"
        ? "Detectado automáticamente"
        : requestedLanguage)
  };
}

async function requestLanguageToolChunk(
  text: string,
  language: string
): Promise<LanguageToolResponse> {
  const form = new URLSearchParams();
  form.set("text", text);
  form.set("language", language);

  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    serverEnv.languageToolTimeoutMs
  );

  try {
    const response = await fetch(serverEnv.languageToolApiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: form.toString(),
      cache: "no-store",
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error("LanguageTool devolvió una respuesta no válida.");
    }

    return response.json();
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("LanguageTool tardó demasiado en responder.");
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function checkGrammarText(
  text: string,
  language: string
): Promise<GrammarCheckResponse> {
  const chunks = buildChunks(text);
  const warnings: string[] = [];

  if (chunks.length > 1) {
    warnings.push(
      "El texto se dividió en varios bloques para respetar los límites del endpoint público de LanguageTool."
    );
  }

  const normalizedMatches: GrammarMatch[] = [];
  let latestChunkResponse: LanguageToolResponse | undefined;

  for (const chunk of chunks) {
    const chunkResponse = await requestLanguageToolChunk(chunk.text, language);
    latestChunkResponse = chunkResponse;

    (chunkResponse.matches || []).forEach((match) => {
      normalizedMatches.push(normalizeMatch(match, chunk.start));
    });
  }

  return {
    matches: normalizedMatches,
    warnings,
    language: getLanguageLabel(language, latestChunkResponse)
  };
}
