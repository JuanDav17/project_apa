import { getCitationPresenceWarning } from "@/lib/apa/citationUtils";
import { detectNumberedHeading } from "@/lib/apa/headingUtils";
import { extractBodyParagraphs } from "@/lib/references/referenceUtils";
import type { ClaimValidationResponse } from "@/types";

const MONTH_REGEX =
  /\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b/i;
const YEAR_REGEX = /\b(1[89]\d{2}|20\d{2})\b/;
const QUOTE_REGEX = /["“”'‘’]/;
const STAT_REGEX = /\b\d+(?:[.,]\d+)?\s*(?:%|por ciento|millones?|miles?)\b/i;
const SOURCE_CUE_REGEX =
  /\b(seg[uú]n|de acuerdo con|como afirma|como se[nñ]ala|como indica|de conformidad con)\b/i;
const NAMED_ENTITY_SEQUENCE_REGEX =
  /\b[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)+\b/;

function buildExcerpt(paragraph: string) {
  const normalized = paragraph.replace(/\s+/g, " ").trim();

  if (normalized.length <= 180) {
    return normalized;
  }

  return `${normalized.slice(0, 177)}...`;
}

function getClaimReason(paragraph: string) {
  if (SOURCE_CUE_REGEX.test(paragraph)) {
    return "El párrafo introduce una atribución o apoyo externo sin cita visible.";
  }

  if (QUOTE_REGEX.test(paragraph)) {
    return "El párrafo contiene comillas o fragmentos citables sin respaldo autor-año.";
  }

  if (YEAR_REGEX.test(paragraph) || MONTH_REGEX.test(paragraph)) {
    return "El párrafo contiene fechas o hechos cronológicos que deberían respaldarse con fuente.";
  }

  if (STAT_REGEX.test(paragraph)) {
    return "El párrafo incluye cifras o datos que normalmente requieren referencia.";
  }

  if (NAMED_ENTITY_SEQUENCE_REGEX.test(paragraph)) {
    return "El párrafo parece describir hechos o actores específicos sin cita visible.";
  }

  return null;
}

export function analyzeClaimsRequiringCitation(text: string): ClaimValidationResponse {
  const paragraphs = extractBodyParagraphs(text);
  const claims = paragraphs.reduce<ClaimValidationResponse["claims"]>(
    (accumulator, paragraph, index) => {
      const normalizedParagraph = paragraph.trim();

      if (!normalizedParagraph) {
        return accumulator;
      }

      if (detectNumberedHeading(normalizedParagraph, index)) {
        return accumulator;
      }

      if (!getCitationPresenceWarning(normalizedParagraph)) {
        return accumulator;
      }

      const reason = getClaimReason(normalizedParagraph);

      if (!reason) {
        return accumulator;
      }

      accumulator.push({
        id: `claim-${index}`,
        paragraphIndex: index,
        excerpt: buildExcerpt(normalizedParagraph),
        paragraphText: normalizedParagraph,
        reason,
        hasCitation: false
      });

      return accumulator;
    },
    []
  );

  return {
    claims,
    summary: {
      total: claims.length,
      uncitedClaims: claims.length
    }
  };
}
