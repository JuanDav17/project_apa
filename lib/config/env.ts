function parsePositiveNumber(value: string | undefined, fallback: number) {
  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const appName = process.env.NEXT_PUBLIC_APP_NAME?.trim() || "Editor APA 7 para DOCX";
const appDescription =
  process.env.NEXT_PUBLIC_APP_DESCRIPTION?.trim() ||
  "Sube tu documento, revisa títulos, citas y referencias, y descarga una versión ordenada en APA 7.";
const defaultLanguage = process.env.NEXT_PUBLIC_DEFAULT_LANGUAGE?.trim() || "es";
const maxUploadSizeMb = parsePositiveNumber(
  process.env.NEXT_PUBLIC_MAX_UPLOAD_SIZE_MB,
  15
);
const crossrefMailto = process.env.CROSSREF_MAILTO?.trim() || "";

export const publicEnv = {
  appName,
  appDescription,
  defaultLanguage,
  maxUploadSizeMb
} as const;

export const serverEnv = {
  referenceCacheTtlMs: parsePositiveNumber(
    process.env.REFERENCE_CACHE_TTL_MS,
    43200000
  ),
  crossrefBaseUrl:
    process.env.CROSSREF_API_BASE_URL?.trim() || "https://api.crossref.org",
  crossrefMailto,
  crossrefUserAgent:
    process.env.CROSSREF_USER_AGENT?.trim() ||
    `APA7-DOCX-Editor/1.0${crossrefMailto ? ` (mailto:${crossrefMailto})` : ""}`,
  crossrefTimeoutMs: parsePositiveNumber(process.env.CROSSREF_TIMEOUT_MS, 15000),
  openAlexBaseUrl:
    process.env.OPENALEX_API_BASE_URL?.trim() || "https://api.openalex.org",
  openAlexMailto: process.env.OPENALEX_MAILTO?.trim() || crossrefMailto,
  openAlexTimeoutMs: parsePositiveNumber(process.env.OPENALEX_TIMEOUT_MS, 15000),
  languageToolApiUrl:
    process.env.LANGUAGETOOL_API_URL?.trim() ||
    "https://api.languagetool.org/v2/check",
  languageToolTimeoutMs: parsePositiveNumber(
    process.env.LANGUAGETOOL_TIMEOUT_MS,
    20000
  )
} as const;
