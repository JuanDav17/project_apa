"use client";

import CitationGuide from "./CitationGuide";
import ReferenceGuide from "./ReferenceGuide";
import type {
  DocumentAnalysisResponse,
  ExtractedMessage,
  GrammarCheckResponse,
  GrammarMatch,
  ReferenceValidationResponse
} from "@/types";

type Props = {
  documentAnalysis: DocumentAnalysisResponse | null;
  extractionMessages: ExtractedMessage[];
  referenceResults: ReferenceValidationResponse | null;
  grammarResults: GrammarCheckResponse | null;
  reviewNeedsRefresh: boolean;
  onApplyGrammarSuggestion: (match: GrammarMatch, replacement: string) => void;
  onInsertCitation: (paragraphText: string, citationText: string) => void;
  onApplyReferenceChange: (
    originalReference: string,
    nextReference: string
  ) => void;
  onRemoveReference: (referenceText: string) => void;
};

function renderStatusBadge(status: string) {
  switch (status) {
    case "found":
      return <span className="badge badge-success">Lista</span>;
    case "possible-match":
      return <span className="badge badge-warning">Revisar</span>;
    default:
      return <span className="badge badge-error">Pendiente</span>;
  }
}

function getHeadingLabel(level: number) {
  switch (level) {
    case 1:
      return "Sección principal";
    case 2:
      return "Subsección";
    case 3:
      return "Apartado interno";
    case 4:
      return "Bloque destacado";
    default:
      return "Párrafo con encabezado";
  }
}

function renderComplianceBadge(mode: string) {
  return mode === "bibliographic" ? (
    <span className="badge badge-success">Cumplimiento real</span>
  ) : (
    <span className="badge badge-warning">Solo formato</span>
  );
}

export default function ResultPanel({
  documentAnalysis,
  extractionMessages,
  referenceResults,
  grammarResults,
  reviewNeedsRefresh,
  onApplyGrammarSuggestion,
  onInsertCitation,
  onApplyReferenceChange,
  onRemoveReference
}: Props) {
  const hasAnyResult =
    extractionMessages.length > 0 ||
    documentAnalysis ||
    referenceResults ||
    grammarResults;

  return (
    <aside className="card results-panel">
      <h2 className="card-title">5. Resultado de la revisión</h2>
      <p className="card-subtitle">
        Aquí verás observaciones claras para corregir el documento antes de
        descargar la versión final.
      </p>

      {!hasAnyResult ? (
        <p className="empty-state">
          Todavía no hay resultados. Carga un documento y usa alguno de los
          botones de revisión para ver recomendaciones.
        </p>
      ) : null}

      {reviewNeedsRefresh ? (
        <div className="alert alert-warning">
          Aplicaste cambios en el editor. Conviene volver a revisar el documento
          para actualizar este panel.
        </div>
      ) : null}

      {documentAnalysis ? (
        <section className="panel-section">
          <h3 className="card-title">Visión general</h3>

          <div className="badge-row">
            {renderComplianceBadge(documentAnalysis.compliance.mode)}
            <span className="badge badge-neutral">
              {documentAnalysis.compliance.label}
            </span>
          </div>

          <div className="overview-grid">
            <div className="overview-item">
              <strong>{documentAnalysis.summary.numberedHeadings}</strong>
              <span>Secciones detectadas</span>
            </div>
            <div className="overview-item">
              <strong>{documentAnalysis.citationValidation.summary.total}</strong>
              <span>Citas encontradas</span>
            </div>
            <div className="overview-item">
              <strong>{documentAnalysis.citationValidation.summary.missing}</strong>
              <span>Citas por revisar</span>
            </div>
            <div className="overview-item">
              <strong>{documentAnalysis.summary.referencesDetected}</strong>
              <span>Referencias detectadas</span>
            </div>
            <div className="overview-item">
              <strong>{documentAnalysis.summary.uncitedReferences}</strong>
              <span>Referencias sin uso</span>
            </div>
            <div className="overview-item">
              <strong>{documentAnalysis.summary.uncitedClaims}</strong>
              <span>Párrafos que piden fuente</span>
            </div>
          </div>

          {documentAnalysis.compliance.blockers.length > 0 ? (
            <div className="result-list">
              {documentAnalysis.compliance.blockers.map((blocker, index) => (
                <div className="result-item" key={`blocker-${index}`}>
                  <div className="badge-row">
                    <span className="badge badge-warning">Pendiente clave</span>
                  </div>
                  <p>{blocker}</p>
                </div>
              ))}
            </div>
          ) : null}

          <div className="result-list">
            {documentAnalysis.suggestions.map((suggestion) => (
              <div className="result-item" key={suggestion.id}>
                <div className="badge-row">
                  <span
                    className={`badge ${
                      suggestion.tone === "warning"
                        ? "badge-warning"
                        : suggestion.tone === "success"
                        ? "badge-success"
                        : "badge-neutral"
                    }`}
                  >
                    {suggestion.tone === "warning"
                      ? "Revisar"
                      : suggestion.tone === "success"
                      ? "Bien"
                      : "Sugerencia"}
                  </span>
                </div>
                <h4>{suggestion.title}</h4>
                <p>{suggestion.description}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {extractionMessages.length > 0 ? (
        <section className="panel-section">
          <h3 className="card-title">Observaciones al cargar</h3>
          <div className="result-list">
            {extractionMessages.map((message, index) => (
              <div className="result-item" key={`${message.type}-${index}`}>
                <div className="badge-row">
                  <span
                    className={`badge ${
                      message.type === "warning"
                        ? "badge-warning"
                        : message.type === "error"
                        ? "badge-error"
                        : "badge-neutral"
                    }`}
                  >
                    {message.type === "warning"
                      ? "Atención"
                      : message.type === "error"
                      ? "Error"
                      : "Aviso"}
                  </span>
                </div>
                <p>{message.message}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {documentAnalysis ? (
        <section className="panel-section">
          <h3 className="card-title">Guía para agregar citas</h3>
          <p className="card-subtitle">
            Elige una fuente real de tu lista y agrega la cita sugerida en el
            párrafo correspondiente. Después vuelve a revisar para confirmar el
            vínculo.
          </p>
          <CitationGuide
            claims={documentAnalysis.claimValidation.claims}
            references={referenceResults?.references || []}
            onInsertCitation={onInsertCitation}
          />
        </section>
      ) : null}

      {documentAnalysis ? (
        <section className="panel-section">
          <h3 className="card-title">Citas dentro del texto</h3>

          <div className="badge-row">
            <span className="badge badge-success">
              Vinculadas: {documentAnalysis.citationValidation.summary.matched}
            </span>
            <span className="badge badge-warning">
              Pendientes: {documentAnalysis.citationValidation.summary.missing}
            </span>
          </div>

          <div className="result-list">
            {documentAnalysis.citationValidation.citations.length === 0 ? (
              <div className="result-item">
                <p>No se detectaron citas reconocibles dentro del texto actual.</p>
              </div>
            ) : null}

            {documentAnalysis.citationValidation.citations.map((citation) => (
              <div className="result-item" key={citation.id}>
                <div className="badge-row">
                  <span
                    className={`badge ${
                      citation.matched ? "badge-success" : "badge-warning"
                    }`}
                  >
                    {citation.matched ? "Con referencia" : "Sin referencia clara"}
                  </span>
                </div>
                <h4>{citation.rawText}</h4>
                <p>
                  {citation.matchedReference
                    ? `Se relaciona con una referencia encontrada.`
                    : "No se encontró una referencia final que respalde esta cita."}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {documentAnalysis?.headings.length ? (
        <section className="panel-section">
          <h3 className="card-title">Secciones reconocidas</h3>

          <div className="result-list">
            {documentAnalysis.headings.map((heading) => (
              <div className="result-item" key={heading.id}>
                <div className="badge-row">
                  <span className="badge badge-neutral">
                    {getHeadingLabel(heading.apaLevel)}
                  </span>
                </div>
                <h4>{heading.cleanedText}</h4>
                <p>
                  {heading.numbering
                    ? `La numeración "${heading.numbering}" se quitará al preparar la versión final.`
                    : "Se conservará como encabezado para mantener una lectura más clara."}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {referenceResults ? (
        <section className="panel-section">
          <h3 className="card-title">Corrección guiada de referencias</h3>
          <p className="card-subtitle">
            Ajusta la lista final sin inventar datos. Puedes conservar el texto
            original, usar una versión sugerida o quitar referencias que no
            correspondan.
          </p>

          <ReferenceGuide
            references={referenceResults.references}
            onApplyReferenceChange={onApplyReferenceChange}
            onRemoveReference={onRemoveReference}
          />
        </section>
      ) : null}

      {referenceResults ? (
        <section className="panel-section">
          <h3 className="card-title">Fuentes y referencias</h3>

          <div className="badge-row">
            <span className="badge badge-neutral">
              Total: {referenceResults.summary.total}
            </span>
            <span className="badge badge-success">
              Encontradas: {referenceResults.summary.found}
            </span>
            <span className="badge badge-warning">
              Posibles: {referenceResults.summary.possibleMatches}
            </span>
            <span className="badge badge-error">
              No encontradas: {referenceResults.summary.notFound}
            </span>
          </div>

          <div className="result-list">
            {referenceResults.references.length === 0 ? (
              <div className="result-item">
                <p>
                  No se detectaron referencias en el texto actual. Si tu lista
                  existe, sepárala con el título "Referencias" o con párrafos
                  independientes.
                </p>
              </div>
            ) : null}

            {referenceResults.references.map((reference, index) => (
              <div className="result-item" key={`${reference.reference}-${index}`}>
                <div className="badge-row">{renderStatusBadge(reference.status)}</div>

                <h4>Texto detectado</h4>
                <p>{reference.reference}</p>

                {reference.normalizedReference ? (
                  <>
                    <h4 className="reference-title">Versión sugerida</h4>
                    <p>{reference.normalizedReference}</p>
                  </>
                ) : null}

                {!reference.normalizedReference && reference.matchedTitle ? (
                  <>
                    <h4 className="reference-title">Fuente relacionada</h4>
                    <p>{reference.matchedTitle}</p>
                  </>
                ) : null}

                {reference.year ? (
                  <p className="small-text">
                    Año detectado: {reference.year}
                  </p>
                ) : null}

                {reference.citedInText ? (
                  <p className="small-text">Esta referencia sí aparece conectada con el texto.</p>
                ) : (
                  <p className="small-text">
                    Esta referencia no tiene una cita visible dentro del cuerpo.
                  </p>
                )}

                {reference.warning ? (
                  <p className="small-text">{reference.warning}</p>
                ) : null}

                {reference.citationSuggestion ? (
                  <p className="small-text">
                    Cita sugerida para usar en el texto:{" "}
                    <span className="inline-code">
                      {reference.citationSuggestion}
                    </span>
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {grammarResults ? (
        <section className="panel-section">
          <h3 className="card-title">Redacción y claridad</h3>

          <div className="badge-row">
            <span className="badge badge-neutral">
              Sugerencias: {grammarResults.matches.length}
            </span>
            <span className="badge badge-neutral">
              Idioma: {grammarResults.language.name}
            </span>
          </div>

          {grammarResults.warnings.length > 0 ? (
            <div className="result-list">
              {grammarResults.warnings.map((warning, index) => (
                <div className="result-item" key={`warning-${index}`}>
                  <div className="badge-row">
                    <span className="badge badge-warning">Aviso</span>
                  </div>
                  <p>{warning}</p>
                </div>
              ))}
            </div>
          ) : null}

          <div className="result-list">
            {grammarResults.matches.length === 0 ? (
              <div className="result-item">
                <p>No se detectaron incidencias con los parámetros actuales.</p>
              </div>
            ) : null}

            {grammarResults.matches.map((match) => (
              <div className="result-item" key={match.id}>
                <h4>{match.message}</h4>
                <p>{match.sentence}</p>

                {match.replacements.length > 0 ? (
                  <div className="result-actions">
                    {match.replacements.slice(0, 3).map((replacement) => (
                      <button
                        key={`${match.id}-${replacement.value}`}
                        type="button"
                        className="button button-secondary"
                        onClick={() =>
                          onApplyGrammarSuggestion(match, replacement.value)
                        }
                      >
                        Aplicar: {replacement.value}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="small-text">
                    Esta sugerencia no incluye reemplazos automáticos.
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </aside>
  );
}
