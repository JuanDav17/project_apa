"use client";

import { appConfig } from "@/lib/config/app";

type Props = {
  canRun: boolean;
  language: string;
  onLanguageChange: (value: string) => void;
  onAnalyzeDocument: () => void;
  onValidateReferences: () => void;
  onCheckGrammar: () => void;
  onFormatDocument: () => void;
  loading: {
    analyzingDocument: boolean;
    validatingReferences: boolean;
    checkingGrammar: boolean;
    formattingDocx: boolean;
  };
};

export default function Controls({
  canRun,
  language,
  onLanguageChange,
  onAnalyzeDocument,
  onValidateReferences,
  onCheckGrammar,
  onFormatDocument,
  loading
}: Props) {
  return (
    <div className="card">
      <h2 className="card-title">3. Revisa y corrige</h2>
      <p className="card-subtitle">
        Haz una revisión general del contenido, comprueba las fuentes y prepara
        la versión final sin salir del editor.
      </p>

      <div className="controls-grid">
        <div className="control-field control-field-wide">
          <label htmlFor="language">Idioma del texto</label>
          <select
            id="language"
            value={language}
            onChange={(event) => onLanguageChange(event.target.value)}
          >
            {appConfig.supportedLanguages.map((item) => (
              <option key={item.code} value={item.code}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          className="button button-secondary"
          onClick={onAnalyzeDocument}
          disabled={!canRun || loading.analyzingDocument}
        >
          {loading.analyzingDocument ? "Revisando documento..." : "Revisar documento"}
        </button>

        <button
          type="button"
          className="button button-secondary"
          onClick={onValidateReferences}
          disabled={!canRun || loading.validatingReferences}
        >
          {loading.validatingReferences
            ? "Revisando fuentes..."
            : "Revisar fuentes"}
        </button>

        <button
          type="button"
          className="button button-secondary"
          onClick={onCheckGrammar}
          disabled={!canRun || loading.checkingGrammar}
        >
          {loading.checkingGrammar ? "Revisando redacción..." : "Revisar redacción"}
        </button>

        <button
          type="button"
          className="button"
          onClick={onFormatDocument}
          disabled={!canRun || loading.formattingDocx}
        >
          {loading.formattingDocx ? "Generando documento..." : "Formatear a APA 7"}
        </button>
      </div>
    </div>
  );
}
