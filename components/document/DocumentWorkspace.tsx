"use client";

import { useMemo, useState } from "react";
import {
  insertCitationIntoText,
  removeReferenceFromText,
  replaceReferenceInText
} from "@/lib/document/textEditorUtils";
import { appConfig } from "@/lib/config/app";
import type {
  ApaCoverPageData,
  DocumentAnalysisResponse,
  ExtractedMessage,
  GrammarCheckResponse,
  GrammarMatch,
  ReferenceValidationResponse
} from "@/types";
import CoverPageForm from "./CoverPageForm";
import Controls from "./Controls";
import Editor from "./Editor";
import FileUploader from "./FileUploader";
import ResultPanel from "./ResultPanel";

type LoadingState = {
  analyzingDocument: boolean;
  validatingReferences: boolean;
  checkingGrammar: boolean;
  formattingDocx: boolean;
};

const initialLoadingState: LoadingState = {
  analyzingDocument: false,
  validatingReferences: false,
  checkingGrammar: false,
  formattingDocx: false
};

function createInitialCoverPage(): ApaCoverPageData {
  return {
    title: "",
    author: "",
    institution: "",
    course: "",
    instructor: "",
    date: new Intl.DateTimeFormat("es-CO", {
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(new Date())
  };
}

function applyGrammarReplacement(
  text: string,
  matches: GrammarMatch[],
  targetMatch: GrammarMatch,
  replacement: string
) {
  const updatedText =
    text.slice(0, targetMatch.offset) +
    replacement +
    text.slice(targetMatch.offset + targetMatch.length);

  const delta = replacement.length - targetMatch.length;

  const updatedMatches = matches
    .filter((match) => match.id !== targetMatch.id)
    .map((match) => {
      if (match.offset >= targetMatch.offset + targetMatch.length) {
        return { ...match, offset: match.offset + delta };
      }

      const overlaps =
        match.offset < targetMatch.offset + targetMatch.length &&
        match.offset + match.length > targetMatch.offset;

      if (overlaps) {
        return null;
      }

      return match;
    })
    .filter(Boolean) as GrammarMatch[];

  return { updatedText, updatedMatches };
}

export default function DocumentWorkspace() {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("documento.docx");
  const [coverPage, setCoverPage] = useState<ApaCoverPageData>(createInitialCoverPage);
  const [language, setLanguage] = useState(appConfig.defaultLanguage);
  const [extractionMessages, setExtractionMessages] = useState<
    ExtractedMessage[]
  >([]);
  const [referenceResults, setReferenceResults] =
    useState<ReferenceValidationResponse | null>(null);
  const [documentAnalysis, setDocumentAnalysis] =
    useState<DocumentAnalysisResponse | null>(null);
  const [grammarResults, setGrammarResults] =
    useState<GrammarCheckResponse | null>(null);
  const [loading, setLoading] = useState<LoadingState>(initialLoadingState);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [reviewNeedsRefresh, setReviewNeedsRefresh] = useState(false);

  const canRunActions = useMemo(() => text.trim().length > 0, [text]);

  const resetMessages = () => {
    setErrorMessage("");
    setSuccessMessage("");
  };

  const handleEditorChange = (value: string) => {
    setText(value);
    setDocumentAnalysis(null);
    setReferenceResults(null);
    setGrammarResults(null);
    setReviewNeedsRefresh(false);
  };

  const handleCoverPageChange = (
    field: keyof ApaCoverPageData,
    nextValue: string
  ) => {
    setCoverPage((currentValue) => ({
      ...currentValue,
      [field]: nextValue
    }));
  };

  const handleExtracted = (payload: {
    text: string;
    messages: ExtractedMessage[];
    fileName: string;
  }) => {
    resetMessages();
    setText(payload.text);
    setFileName(payload.fileName);
    setCoverPage((currentValue) => ({
      ...currentValue,
      title:
        currentValue.title.trim() ||
        payload.fileName.replace(/\.docx$/i, "").replace(/[_-]+/g, " ")
    }));
    setExtractionMessages(payload.messages);
    setDocumentAnalysis(null);
    setReferenceResults(null);
    setGrammarResults(null);
    setReviewNeedsRefresh(false);
    setSuccessMessage("Documento cargado y texto extraído correctamente.");
  };

  const handleError = (message: string) => {
    setErrorMessage(message);
    setSuccessMessage("");
  };

  const handleValidateReferences = async () => {
    if (!canRunActions) return;

    resetMessages();
    setLoading((prev) => ({ ...prev, validatingReferences: true }));

    try {
      const response = await fetch(appConfig.apiRoutes.validateReference, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ text })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudieron validar las referencias.");
      }

      setReferenceResults(data);
      setReviewNeedsRefresh(false);
      setSuccessMessage("La revisión de fuentes está lista.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Ocurrió un error al validar referencias."
      );
    } finally {
      setLoading((prev) => ({ ...prev, validatingReferences: false }));
    }
  };

  const handleAnalyzeDocument = async () => {
    if (!canRunActions) return;

    resetMessages();
    setLoading((prev) => ({ ...prev, analyzingDocument: true }));

    try {
      const response = await fetch(appConfig.apiRoutes.analyzeDocument, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ text })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudo revisar el documento.");
      }

      setDocumentAnalysis(data);
      setReferenceResults(data.referenceValidation);
      setReviewNeedsRefresh(false);
      setSuccessMessage("La revisión general del documento está lista.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Ocurrió un error al revisar el documento."
      );
    } finally {
      setLoading((prev) => ({ ...prev, analyzingDocument: false }));
    }
  };

  const handleCheckGrammar = async () => {
    if (!canRunActions) return;

    resetMessages();
    setLoading((prev) => ({ ...prev, checkingGrammar: true }));

    try {
      const response = await fetch(appConfig.apiRoutes.checkGrammar, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ text, language })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudo revisar la gramática.");
      }

      setGrammarResults(data);
      setReviewNeedsRefresh(false);
      setSuccessMessage("La revisión de redacción está lista.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Ocurrió un error al revisar la gramática."
      );
    } finally {
      setLoading((prev) => ({ ...prev, checkingGrammar: false }));
    }
  };

  const handleApplyGrammarSuggestion = (
    match: GrammarMatch,
    replacement: string
  ) => {
    if (!grammarResults) return;

    const { updatedText, updatedMatches } = applyGrammarReplacement(
      text,
      grammarResults.matches,
      match,
      replacement
    );

    setText(updatedText);
    setGrammarResults({
      ...grammarResults,
      matches: updatedMatches
    });
    setReviewNeedsRefresh(true);
    setSuccessMessage(
      "Corrección aplicada al editor. Conviene volver a revisar para actualizar el análisis."
    );
  };

  const handleInsertCitation = (paragraphText: string, citationText: string) => {
    const updatedText = insertCitationIntoText(text, paragraphText, citationText);

    if (updatedText === text) {
      setErrorMessage(
        "No pude ubicar ese párrafo en el editor actual. Revisa si cambió desde el último análisis."
      );
      return;
    }

    resetMessages();
    setText(updatedText);
    setReviewNeedsRefresh(true);
    setSuccessMessage(
      "La cita se agregó al editor. Vuelve a revisar el documento para confirmar la relación con la referencia."
    );
  };

  const handleApplyReferenceChange = (
    originalReference: string,
    nextReference: string
  ) => {
    const updatedText = replaceReferenceInText(text, originalReference, nextReference);

    if (updatedText === text) {
      setErrorMessage(
        "No pude actualizar esa referencia en el editor actual. Revisa si la lista cambió desde el último análisis."
      );
      return;
    }

    resetMessages();
    setText(updatedText);
    setReviewNeedsRefresh(true);
    setSuccessMessage(
      "La referencia se actualizó en el editor. Ejecuta la revisión otra vez para validar el nuevo formato."
    );
  };

  const handleRemoveReference = (referenceText: string) => {
    const updatedText = removeReferenceFromText(text, referenceText);

    if (updatedText === text) {
      setErrorMessage(
        "No pude quitar esa referencia del editor actual. Revisa si la lista cambió desde el último análisis."
      );
      return;
    }

    resetMessages();
    setText(updatedText);
    setReviewNeedsRefresh(true);
    setSuccessMessage(
      "La referencia se quitó del editor. Vuelve a revisar el documento para confirmar el impacto en las citas."
    );
  };

  const handleFormatApa = async () => {
    if (!canRunActions) return;

    resetMessages();
    setLoading((prev) => ({ ...prev, formattingDocx: true }));

    try {
      const response = await fetch(appConfig.apiRoutes.formatApa, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          text,
          fileName,
          coverPage
        })
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(
          data?.error || "No se pudo generar el documento en formato APA 7."
        );
      }

      const blob = await response.blob();
      const contentDisposition = response.headers.get("Content-Disposition");
      const apaMode = response.headers.get("X-APA-Mode");
      const matchedName =
        contentDisposition?.match(/filename="?([^"]+)"?/)?.[1] ||
        `${fileName.replace(/\.docx$/i, "")}-apa7.docx`;

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = matchedName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      setSuccessMessage(
        apaMode === "bibliographic"
          ? "La versión final del documento ya está descargada con revisión bibliográfica coherente."
          : "La versión final del documento ya está descargada en modo solo formato. Aún debes revisar citas y fuentes."
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Ocurrió un error al generar el documento."
      );
    } finally {
      setLoading((prev) => ({ ...prev, formattingDocx: false }));
    }
  };

  return (
    <section className="workspace-grid">
      <div className="left-column">
        <FileUploader onExtracted={handleExtracted} onError={handleError} />

        <CoverPageForm value={coverPage} onChange={handleCoverPageChange} />

        <Controls
          canRun={canRunActions}
          language={language}
          onLanguageChange={setLanguage}
          onAnalyzeDocument={handleAnalyzeDocument}
          onValidateReferences={handleValidateReferences}
          onCheckGrammar={handleCheckGrammar}
          onFormatDocument={handleFormatApa}
          loading={loading}
        />

        {errorMessage ? <div className="alert alert-error">{errorMessage}</div> : null}
        {successMessage ? (
          <div className="alert alert-success">{successMessage}</div>
        ) : null}

        <Editor value={text} fileName={fileName} onChange={handleEditorChange} />
      </div>

      <div className="right-column">
        <ResultPanel
          documentAnalysis={documentAnalysis}
          extractionMessages={extractionMessages}
          referenceResults={referenceResults}
          grammarResults={grammarResults}
          reviewNeedsRefresh={reviewNeedsRefresh}
          onApplyGrammarSuggestion={handleApplyGrammarSuggestion}
          onInsertCitation={handleInsertCitation}
          onApplyReferenceChange={handleApplyReferenceChange}
          onRemoveReference={handleRemoveReference}
        />
      </div>
    </section>
  );
}
