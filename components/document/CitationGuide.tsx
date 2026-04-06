"use client";

import { useMemo, useState } from "react";
import type { ClaimReviewItem, ReferenceValidationItem } from "@/types";

type Props = {
  claims: ClaimReviewItem[];
  references: ReferenceValidationItem[];
  onInsertCitation: (paragraphText: string, citationText: string) => void;
};

const STOP_WORDS = new Set([
  "ante",
  "bajo",
  "cada",
  "como",
  "con",
  "contra",
  "cual",
  "cuando",
  "de",
  "del",
  "desde",
  "donde",
  "durante",
  "el",
  "ella",
  "ellas",
  "ellos",
  "en",
  "entre",
  "era",
  "esta",
  "este",
  "estos",
  "fue",
  "fueron",
  "ha",
  "han",
  "hasta",
  "la",
  "las",
  "lo",
  "los",
  "para",
  "pero",
  "por",
  "que",
  "se",
  "segun",
  "sin",
  "sobre",
  "sus",
  "the",
  "un",
  "una",
  "y"
]);

function normalizeToken(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractKeywords(value: string) {
  return normalizeToken(value)
    .split(" ")
    .filter((token) => token.length > 3 && !STOP_WORDS.has(token));
}

function scoreReferenceForClaim(
  claim: ClaimReviewItem,
  reference: ReferenceValidationItem
) {
  const claimKeywords = new Set(extractKeywords(claim.paragraphText));
  const referenceKeywords = extractKeywords(
    `${reference.matchedTitle || ""} ${reference.normalizedReference || ""} ${
      reference.reference
    }`
  );

  return referenceKeywords.reduce(
    (score, token) => (claimKeywords.has(token) ? score + 1 : score),
    0
  );
}

export default function CitationGuide({
  claims,
  references,
  onInsertCitation
}: Props) {
  const eligibleReferences = useMemo(
    () => references.filter((reference) => Boolean(reference.citationSuggestion)),
    [references]
  );
  const [selectedReferences, setSelectedReferences] = useState<Record<string, string>>(
    {}
  );
  const [citationDrafts, setCitationDrafts] = useState<Record<string, string>>({});

  if (claims.length === 0) {
    return (
      <div className="result-list">
        <div className="result-item">
          <p>
            No se detectaron párrafos con señales claras de requerir cita
            adicional.
          </p>
        </div>
      </div>
    );
  }

  if (eligibleReferences.length === 0) {
    return (
      <div className="result-list">
        <div className="result-item">
          <p>
            Todavía no hay fuentes suficientes para sugerir citas. Primero revisa
            o corrige la lista de referencias.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="result-list">
      {claims.map((claim) => {
        const rankedReferences = [...eligibleReferences].sort((left, right) => {
          const rightScore = scoreReferenceForClaim(claim, right);
          const leftScore = scoreReferenceForClaim(claim, left);

          return rightScore - leftScore;
        });
        const selectedReferenceValue =
          selectedReferences[claim.id] || rankedReferences[0]?.reference || "";
        const selectedReference =
          rankedReferences.find(
            (reference) => reference.reference === selectedReferenceValue
          ) || rankedReferences[0];
        const citationDraft =
          citationDrafts[claim.id] || selectedReference?.citationSuggestion || "";

        return (
          <div className="result-item" key={claim.id}>
            <div className="badge-row">
              <span className="badge badge-warning">Requiere cita</span>
            </div>
            <h4>Párrafo {claim.paragraphIndex + 1}</h4>
            <p>{claim.excerpt}</p>
            <p className="small-text">{claim.reason}</p>

            <div className="review-form">
              <label className="review-field">
                <span>Fuente para respaldar este párrafo</span>
                <select
                  className="review-select"
                  value={selectedReferenceValue}
                  onChange={(event) => {
                    const nextReference = eligibleReferences.find(
                      (reference) => reference.reference === event.target.value
                    );

                    setSelectedReferences((current) => ({
                      ...current,
                      [claim.id]: event.target.value
                    }));
                    setCitationDrafts((current) => ({
                      ...current,
                      [claim.id]: nextReference?.citationSuggestion || ""
                    }));
                  }}
                >
                  {rankedReferences.map((reference) => (
                    <option key={reference.reference} value={reference.reference}>
                      {(reference.citationSuggestion || "Cita sugerida")} ·{" "}
                      {reference.matchedTitle || reference.reference.slice(0, 80)}
                      {scoreReferenceForClaim(claim, reference) > 0
                        ? " · recomendada"
                        : ""}
                    </option>
                  ))}
                </select>
              </label>

              <label className="review-field">
                <span>Cita sugerida</span>
                <input
                  className="review-input"
                  type="text"
                  value={citationDraft}
                  onChange={(event) =>
                    setCitationDrafts((current) => ({
                      ...current,
                      [claim.id]: event.target.value
                    }))
                  }
                />
              </label>
            </div>

            <div className="result-actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={() =>
                  selectedReference?.citationSuggestion
                    ? setCitationDrafts((current) => ({
                        ...current,
                        [claim.id]: selectedReference.citationSuggestion || ""
                      }))
                    : null
                }
              >
                Restaurar sugerencia
              </button>
              <button
                type="button"
                className="button"
                disabled={!citationDraft.trim()}
                onClick={() => onInsertCitation(claim.paragraphText, citationDraft)}
              >
                Insertar en el editor
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
