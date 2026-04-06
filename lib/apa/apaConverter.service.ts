import { analyzeClaimsRequiringCitation } from "@/lib/apa/claimUtils";
import { analyzeNumberedHeadings } from "@/lib/apa/headingUtils";
import { validateCitationsInText } from "@/lib/apa/citationUtils";
import {
  extractBodyParagraphs,
  getReferenceSection,
  validateReferencesAgainstCrossref
} from "@/lib/references/referenceUtils";
import type {
  ComplianceReport,
  DocumentAnalysisResponse,
  DocumentSuggestion
} from "@/types";

function buildSuggestions(
  analysis: Omit<DocumentAnalysisResponse, "suggestions">
): DocumentSuggestion[] {
  const suggestions: DocumentSuggestion[] = [];

  if (analysis.summary.numberedHeadings > 0) {
    suggestions.push({
      id: "heading-detected",
      title: "Se detectaron secciones numeradas",
      description:
        "Al preparar la versión final, esas secciones se convertirán al estilo de títulos APA y se eliminará la numeración.",
      tone: "success"
    });
  } else {
    suggestions.push({
      id: "heading-missing",
      title: "No se detectaron títulos numerados",
      description:
        "Si tu documento tiene secciones, escribirlas en líneas independientes ayuda a ordenarlas mejor en la salida final.",
      tone: "info"
    });
  }

  if (!analysis.summary.referenceSectionFound) {
    suggestions.push({
      id: "reference-section",
      title: "Conviene separar las referencias al final",
      description:
        "Agregar un bloque claro de referencias mejora la revisión y permite ordenar mejor las fuentes encontradas.",
      tone: "warning"
    });
  }

  if (analysis.citationValidation.summary.missing > 0) {
    suggestions.push({
      id: "missing-citations",
      title: "Hay citas pendientes de respaldo",
      description:
        "Se encontraron citas en el texto que todavía no tienen una referencia clara al final del documento.",
      tone: "warning"
    });
  }

  if (analysis.citationValidation.summary.total === 0) {
    suggestions.push({
      id: "citation-absent",
      title: "No se detectaron citas en el cuerpo del texto",
      description:
        "El documento puede quedar bien presentado, pero no puede considerarse bibliográficamente sólido sin citas visibles.",
      tone: "warning"
    });
  }

  if (analysis.claimValidation.summary.uncitedClaims > 0) {
    suggestions.push({
      id: "uncited-claims",
      title: "Hay afirmaciones que requieren fuente",
      description:
        "Se detectaron párrafos con fechas, datos o atribuciones que deberían llevar una cita autor-año.",
      tone: "warning"
    });
  }

  if (analysis.referenceValidation.summary.notFound > 0) {
    suggestions.push({
      id: "reference-review",
      title: "Algunas referencias necesitan revisión manual",
      description:
        "Revisa las fuentes que no pudieron localizarse para completar datos faltantes o corregir el texto original.",
      tone: "warning"
    });
  }

  if (analysis.summary.uncitedReferences > 0) {
    suggestions.push({
      id: "unused-references",
      title: "Hay referencias finales sin uso visible en el texto",
      description:
        "Toda referencia final debería estar conectada con al menos una cita dentro del contenido.",
      tone: "warning"
    });
  }

  if (analysis.summary.suspiciousReferences > 0) {
    suggestions.push({
      id: "suspicious-references",
      title: "Algunas fuentes parecen poco relacionadas con el tema",
      description:
        "Conviene revisar las referencias marcadas como dudosas para evitar bibliografía irrelevante o incompleta.",
      tone: "warning"
    });
  }

  if (
    analysis.referenceValidation.summary.total > 0 &&
    analysis.citationValidation.summary.total > 0 &&
    analysis.referenceValidation.summary.possibleMatches === 0 &&
    analysis.referenceValidation.summary.notFound === 0 &&
    analysis.citationValidation.summary.missing === 0 &&
    analysis.claimValidation.summary.uncitedClaims === 0 &&
    analysis.summary.uncitedReferences === 0 &&
    analysis.summary.suspiciousReferences === 0 &&
    analysis.compliance.mode === "bibliographic"
  ) {
    suggestions.push({
      id: "ready-to-export",
      title: "El documento está bien encaminado",
      description:
        "Las citas detectadas tienen respaldo y las referencias localizadas están listas para organizarse en la salida final.",
      tone: "success"
    });
  }

  return suggestions;
}

function buildComplianceReport(
  analysis: Omit<DocumentAnalysisResponse, "suggestions" | "compliance">
): ComplianceReport {
  const blockers: string[] = [];

  if (!analysis.summary.referenceSectionFound) {
    blockers.push("No hay una sección final de referencias verificable.");
  }

  if (analysis.citationValidation.summary.total === 0) {
    blockers.push("No se detectaron citas autor-año dentro del cuerpo del texto.");
  }

  if (analysis.citationValidation.summary.missing > 0) {
    blockers.push("Existen citas que no encuentran una referencia final correspondiente.");
  }

  if (analysis.summary.uncitedReferences > 0) {
    blockers.push("Hay referencias finales que no están citadas dentro del texto.");
  }

  if (analysis.claimValidation.summary.uncitedClaims > 0) {
    blockers.push("Hay afirmaciones del texto que requieren fuente y hoy no muestran cita.");
  }

  if (analysis.referenceValidation.summary.notFound > 0) {
    blockers.push("Hay referencias que no pudieron verificarse con evidencia externa.");
  }

  if (analysis.summary.suspiciousReferences > 0) {
    blockers.push("Se detectaron referencias posiblemente poco relacionadas con el contenido.");
  }

  if (blockers.length === 0) {
    return {
      mode: "bibliographic",
      label: "Cumplimiento bibliográfico APA",
      blockers: []
    };
  }

  return {
    mode: "visual-only",
    label: "Solo formato APA",
    blockers
  };
}

export async function analyzeDocumentText(
  text: string
): Promise<DocumentAnalysisResponse> {
  const bodyParagraphs = extractBodyParagraphs(text);
  const headings = analyzeNumberedHeadings(bodyParagraphs);
  const referenceValidation = await validateReferencesAgainstCrossref(text);
  const citationValidation = validateCitationsInText(
    bodyParagraphs.join("\n\n"),
    referenceValidation.references
  );
  const claimValidation = analyzeClaimsRequiringCitation(text);
  const uncitedReferences = referenceValidation.references.filter(
    (reference) => !reference.citedInText
  ).length;
  const suspiciousReferences = referenceValidation.references.filter(
    (reference) => reference.relevance === "possibly-unrelated"
  ).length;
  const summary = {
    bodyParagraphs: bodyParagraphs.length,
    numberedHeadings: headings.length,
    referencesDetected: referenceValidation.summary.total,
    referenceSectionFound: getReferenceSection(text).references.length > 0,
    uncitedReferences,
    suspiciousReferences,
    uncitedClaims: claimValidation.summary.uncitedClaims
  };

  const baseAnalysis = {
    headings,
    referenceValidation,
    citationValidation,
    claimValidation,
    summary
  };
  const compliance = buildComplianceReport(baseAnalysis);

  return {
    ...baseAnalysis,
    compliance,
    suggestions: buildSuggestions({
      ...baseAnalysis,
      compliance
    })
  };
}
