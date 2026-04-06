function normalizeText(text: string) {
  return text.replace(/\r\n/g, "\n").trim();
}

function collapseInnerLineBreaks(text: string) {
  return text.replace(/\n+/g, " ").replace(/\s+/g, " ").trim();
}

const REFERENCE_HEADING_REGEX = /^(references|referencias|bibliograf[ií]a)$/i;

function normalizeComparableText(value: string) {
  return collapseInnerLineBreaks(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function splitIntoParagraphsForEditing(text: string) {
  return normalizeText(text)
    .split(/\n\s*\n+/)
    .map(collapseInnerLineBreaks)
    .filter(Boolean);
}

export function joinParagraphsForEditing(paragraphs: string[]) {
  return paragraphs.map((paragraph) => paragraph.trim()).filter(Boolean).join("\n\n");
}

function appendCitation(paragraph: string, citationText: string) {
  const trimmedParagraph = paragraph.trim();
  const trimmedCitation = citationText.trim();

  if (!trimmedParagraph || !trimmedCitation) {
    return paragraph;
  }

  if (trimmedParagraph.includes(trimmedCitation)) {
    return paragraph;
  }

  const sentenceEndingMatch = trimmedParagraph.match(/[.!?]+$/);

  if (!sentenceEndingMatch) {
    return `${trimmedParagraph} ${trimmedCitation}`;
  }

  const ending = sentenceEndingMatch[0];
  const paragraphWithoutEnding = trimmedParagraph.slice(0, -ending.length);

  return `${paragraphWithoutEnding} ${trimmedCitation}${ending}`;
}

function isLikelyReferenceParagraph(paragraph: string) {
  const candidate = paragraph.trim();

  if (candidate.length < 30) {
    return false;
  }

  const hasYear = /(?:\(|\[)?(19|20)\d{2}[a-z]?(?:\)|\])/.test(candidate);
  const hasAuthorLikeStart = /^[A-ZÁÉÍÓÚÑ][^0-9]{2,}/.test(candidate);
  const hasSourceCue = /(doi\.org|https?:\/\/|vol\.|pp\.|editorial|journal|revista)/i.test(
    candidate
  );

  return hasYear && hasAuthorLikeStart && hasSourceCue;
}

function findReferenceSectionStart(paragraphs: string[]) {
  const headingIndex = paragraphs.findIndex((paragraph) =>
    REFERENCE_HEADING_REGEX.test(paragraph.trim())
  );

  if (headingIndex >= 0) {
    return {
      startIndex: headingIndex + 1,
      hasHeading: true
    };
  }

  let trailingStart = -1;

  for (let index = paragraphs.length - 1; index >= 0; index -= 1) {
    if (isLikelyReferenceParagraph(paragraphs[index])) {
      trailingStart = index;
      continue;
    }

    if (trailingStart !== -1) {
      break;
    }
  }

  return {
    startIndex: trailingStart,
    hasHeading: false
  };
}

export function insertCitationIntoText(
  text: string,
  targetParagraph: string,
  citationText: string
) {
  const paragraphs = splitIntoParagraphsForEditing(text);
  const targetKey = normalizeComparableText(targetParagraph);

  const nextParagraphs = paragraphs.map((paragraph) =>
    normalizeComparableText(paragraph) === targetKey
      ? appendCitation(paragraph, citationText)
      : paragraph
  );

  return joinParagraphsForEditing(nextParagraphs);
}

export function replaceReferenceInText(
  text: string,
  originalReference: string,
  nextReference: string
) {
  const paragraphs = splitIntoParagraphsForEditing(text);
  const targetKey = normalizeComparableText(originalReference);
  const replacement = nextReference.trim();
  const referenceSection = findReferenceSectionStart(paragraphs);
  const referenceStartIndex =
    referenceSection.startIndex >= 0 ? referenceSection.startIndex : 0;
  const nextParagraphs = paragraphs.map((paragraph, index) => {
    if (index < referenceStartIndex) {
      return paragraph;
    }

    return normalizeComparableText(paragraph) === targetKey && replacement
      ? replacement
      : paragraph;
  });

  return joinParagraphsForEditing(nextParagraphs);
}

export function removeReferenceFromText(text: string, referenceToRemove: string) {
  const targetKey = normalizeComparableText(referenceToRemove);
  const paragraphs = splitIntoParagraphsForEditing(text);
  const referenceSection = findReferenceSectionStart(paragraphs);
  const referenceStartIndex =
    referenceSection.startIndex >= 0 ? referenceSection.startIndex : 0;

  return joinParagraphsForEditing(
    paragraphs.filter(
      (paragraph, index) =>
        index < referenceStartIndex ||
        normalizeComparableText(paragraph) !== targetKey
    )
  );
}
