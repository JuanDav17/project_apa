import type {
  ApaHeadingLevel,
  HeadingAnalysisItem
} from "@/types";

const DECIMAL_HEADING_REGEX =
  /^(\d+(?:\.\d+){0,4})(?:\s*[\.\)]\s*|\s+)(.+)$/;
const ROMAN_HEADING_REGEX =
  /^([IVXLCDM]+)(?:\s*[\.\)]\s*|\s+)(.+)$/i;
const LETTER_HEADING_REGEX =
  /^([A-Z])(?:\s*[\.\)]\s*|\s+)(.+)$/;
const EMPHASIS_HEADING_REGEX = /^\*\*(.+)\*\*$/;
const COMMON_SECTION_HEADING_REGEX =
  /^(introducci[oó]n|desarrollo|metodolog[ií]a|resultados|discusi[oó]n|conclusiones?|recomendaciones?|an[aá]lisis|marco te[oó]rico|referencias|bibliograf[ií]a|anexos?)$/i;

function normalizeHeadingText(text: string) {
  return text
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*[:.;]\s*$/, "")
    .trim();
}

function buildHeading(
  paragraph: string,
  paragraphIndex: number,
  numbering: string,
  rawTitle: string,
  depth: number
): HeadingAnalysisItem | null {
  const cleanedText = normalizeHeadingText(rawTitle || "");
  const wordCount = cleanedText ? cleanedText.split(/\s+/).length : 0;
  const hasSentenceEnding = /[.!?]$/.test(cleanedText);

  if (!cleanedText || wordCount === 0 || wordCount > 16 || hasSentenceEnding) {
    return null;
  }

  const apaLevel = getApaLevelFromDepth(depth);

  return {
    id: `${paragraphIndex}-${numbering || "plain"}-${cleanedText}`,
    rawText: paragraph.trim(),
    cleanedText,
    numbering,
    depth,
    apaLevel,
    paragraphIndex
  };
}

function getApaLevelFromDepth(depth: number): ApaHeadingLevel {
  if (depth <= 1) return 1;
  if (depth === 2) return 2;
  if (depth === 3) return 3;
  if (depth === 4) return 4;
  return 5;
}

function inferMarkedHeadingDepth(text: string, paragraphIndex: number) {
  const wordCount = normalizeHeadingText(text).split(/\s+/).filter(Boolean).length;

  if (paragraphIndex <= 2 && wordCount <= 10) {
    return 1;
  }

  return 2;
}

function detectMarkedHeading(
  candidate: string,
  paragraphIndex: number
): HeadingAnalysisItem | null {
  const match = candidate.match(EMPHASIS_HEADING_REGEX);

  if (!match) {
    return null;
  }

  return buildHeading(
    candidate,
    paragraphIndex,
    "",
    match[1] || "",
    inferMarkedHeadingDepth(match[1] || "", paragraphIndex)
  );
}

function detectStandaloneHeading(
  candidate: string,
  paragraphIndex: number
): HeadingAnalysisItem | null {
  const cleanedCandidate = normalizeHeadingText(candidate);

  if (!COMMON_SECTION_HEADING_REGEX.test(cleanedCandidate)) {
    return null;
  }

  return buildHeading(candidate, paragraphIndex, "", cleanedCandidate, 1);
}

export function stripHeadingMarkers(paragraph: string) {
  return normalizeHeadingText(paragraph);
}

export function detectNumberedHeading(
  paragraph: string,
  paragraphIndex: number
): HeadingAnalysisItem | null {
  const candidate = paragraph.trim();

  const markedHeading = detectMarkedHeading(candidate, paragraphIndex);

  if (markedHeading) {
    return markedHeading;
  }

  const standaloneHeading = detectStandaloneHeading(candidate, paragraphIndex);

  if (standaloneHeading) {
    return standaloneHeading;
  }

  const decimalMatch = candidate.match(DECIMAL_HEADING_REGEX);

  if (decimalMatch) {
    const numbering = (decimalMatch[1] || "").trim();
    return buildHeading(
      candidate,
      paragraphIndex,
      numbering,
      decimalMatch[2] || "",
      numbering.split(".").length
    );
  }

  const romanMatch = candidate.match(ROMAN_HEADING_REGEX);

  if (romanMatch) {
    return buildHeading(
      candidate,
      paragraphIndex,
      romanMatch[1] || "",
      romanMatch[2] || "",
      1
    );
  }

  const letterMatch = candidate.match(LETTER_HEADING_REGEX);

  if (letterMatch) {
    return buildHeading(
      candidate,
      paragraphIndex,
      letterMatch[1] || "",
      letterMatch[2] || "",
      2
    );
  }

  return null;
}

export function analyzeNumberedHeadings(paragraphs: string[]) {
  return paragraphs.reduce<HeadingAnalysisItem[]>((accumulator, paragraph, index) => {
    const heading = detectNumberedHeading(paragraph, index);

    if (heading) {
      accumulator.push(heading);
    }

    return accumulator;
  }, []);
}
