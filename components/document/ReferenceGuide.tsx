"use client";

import { useMemo, useState } from "react";
import type { ReferenceValidationItem } from "@/types";

type Props = {
  references: ReferenceValidationItem[];
  onApplyReferenceChange: (
    originalReference: string,
    nextReference: string
  ) => void;
  onRemoveReference: (referenceText: string) => void;
};

function needsManualReview(reference: ReferenceValidationItem) {
  return (
    reference.status !== "found" ||
    !reference.citedInText ||
    Boolean(reference.warning) ||
    Boolean(
      reference.normalizedReference &&
        reference.normalizedReference.trim() !== reference.reference.trim()
    )
  );
}

export default function ReferenceGuide({
  references,
  onApplyReferenceChange,
  onRemoveReference
}: Props) {
  const reviewableReferences = useMemo(
    () => references.filter(needsManualReview),
    [references]
  );
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  if (references.length === 0) {
    return (
      <div className="result-list">
        <div className="result-item">
          <p>
            Aún no hay una lista de referencias detectada para revisar de forma
            guiada.
          </p>
        </div>
      </div>
    );
  }

  if (reviewableReferences.length === 0) {
    return (
      <div className="result-list">
        <div className="result-item">
          <p>
            Las referencias detectadas ya tienen una estructura razonable. Si
            haces cambios en el editor, vuelve a ejecutar la revisión para
            confirmar el vínculo con el texto.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="result-list">
      {reviewableReferences.map((reference, index) => {
        const defaultDraft = reference.normalizedReference || reference.reference;
        const draft = drafts[reference.reference] || defaultDraft;

        return (
          <div className="result-item" key={`${reference.reference}-${index}`}>
            <div className="badge-row">
              {!reference.citedInText ? (
                <span className="badge badge-warning">Sin cita visible</span>
              ) : null}
              {reference.warning ? (
                <span className="badge badge-warning">Revisar pertinencia</span>
              ) : null}
              {reference.status === "not-found" ? (
                <span className="badge badge-error">Fuente incompleta</span>
              ) : reference.status === "possible-match" ? (
                <span className="badge badge-warning">Coincidencia parcial</span>
              ) : (
                <span className="badge badge-success">Fuente localizada</span>
              )}
            </div>

            <h4>Referencia detectada</h4>
            <p>{reference.reference}</p>

            {reference.normalizedReference ? (
              <>
                <h4 className="reference-title">Versión sugerida</h4>
                <p>{reference.normalizedReference}</p>
              </>
            ) : null}

            {reference.warning ? (
              <p className="small-text">{reference.warning}</p>
            ) : null}

            <label className="review-field review-field-stack">
              <span>Referencia que quieres dejar en el documento</span>
              <textarea
                className="review-textarea"
                rows={4}
                value={draft}
                onChange={(event) =>
                  setDrafts((current) => ({
                    ...current,
                    [reference.reference]: event.target.value
                  }))
                }
              />
            </label>

            <div className="result-actions">
              <button
                type="button"
                className="button button-secondary"
                disabled={!reference.normalizedReference}
                onClick={() =>
                  reference.normalizedReference
                    ? setDrafts((current) => ({
                        ...current,
                        [reference.reference]: reference.normalizedReference || ""
                      }))
                    : null
                }
              >
                Usar sugerencia
              </button>
              <button
                type="button"
                className="button"
                disabled={!draft.trim()}
                onClick={() => onApplyReferenceChange(reference.reference, draft)}
              >
                Actualizar en el editor
              </button>
              <button
                type="button"
                className="button button-secondary"
                onClick={() => onRemoveReference(reference.reference)}
              >
                Quitar de la lista
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
