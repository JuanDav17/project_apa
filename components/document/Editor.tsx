"use client";

type Props = {
  value: string;
  fileName?: string;
  onChange: (value: string) => void;
};

export default function Editor({ value, fileName, onChange }: Props) {
  const characterCount = value.length;
  const wordCount = value.trim() ? value.trim().split(/\s+/).length : 0;

  return (
    <div className="card editor-wrapper">
      <div className="editor-meta">
        <div>
          <h2 className="card-title">4. Ajusta el contenido</h2>
          <p className="card-subtitle">
            Haz cambios libremente antes de revisar las fuentes o preparar la descarga.
          </p>
        </div>

        <div className="editor-stats">
          {fileName ? <span className="badge badge-neutral">{fileName}</span> : null}
          <span className="badge badge-neutral">{wordCount} palabras</span>
          <span className="badge badge-neutral">{characterCount} caracteres</span>
        </div>
      </div>

      <textarea
        className="editor"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Aquí aparecerá el texto extraído del documento..."
        aria-label="Editor de texto del documento"
      />
    </div>
  );
}
