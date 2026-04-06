"use client";

import { useCallback, useState } from "react";
import type { FileRejection } from "react-dropzone";
import { useDropzone } from "react-dropzone";
import { appConfig } from "@/lib/config/app";
import { extractTextFromDocx } from "@/lib/docx/textExtractor";
import type { ExtractedMessage } from "@/types";

type Props = {
  onExtracted: (payload: {
    text: string;
    messages: ExtractedMessage[];
    fileName: string;
  }) => void;
  onError: (message: string) => void;
};

function getFileRejectionMessage(fileRejections: FileRejection[]) {
  const firstError = fileRejections[0]?.errors[0];

  if (!firstError) {
    return "No se pudo procesar el archivo seleccionado.";
  }

  if (firstError.code === "file-too-large") {
    return `El archivo supera el límite de ${appConfig.maxUploadSizeMb} MB.`;
  }

  if (firstError.code === "file-invalid-type") {
    return "Solo se permiten archivos con extensión .docx.";
  }

  return firstError.message || "No se pudo procesar el archivo seleccionado.";
}

export default function FileUploader({ onExtracted, onError }: Props) {
  const [isLoading, setIsLoading] = useState(false);

  const onDrop = useCallback(
    async (acceptedFiles: File[], fileRejections: FileRejection[]) => {
      if (fileRejections.length > 0) {
        onError(getFileRejectionMessage(fileRejections));
        return;
      }

      const file = acceptedFiles[0];

      if (!file) return;

      if (!file.name.toLowerCase().endsWith(".docx")) {
        onError("Solo se permiten archivos con extensión .docx.");
        return;
      }

      setIsLoading(true);

      try {
        const result = await extractTextFromDocx(file);
        onExtracted({
          text: result.text,
          messages: result.messages,
          fileName: file.name
        });
      } catch (error) {
        onError(
          error instanceof Error
            ? error.message
            : "No se pudo extraer el texto del archivo."
        );
      } finally {
        setIsLoading(false);
      }
    },
    [onError, onExtracted]
  );

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    multiple: false,
    noClick: true,
    maxSize: appConfig.maxUploadSizeMb * 1024 * 1024,
    accept: {
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [
        ".docx"
      ]
    }
  });

  return (
    <div className="card">
      <h2 className="card-title">1. Carga tu documento</h2>
      <p className="card-subtitle">
        Arrastra el archivo o selecciónalo manualmente para empezar a trabajar
        el contenido.
      </p>

      <div className="uploader-meta">
        <span className="badge badge-neutral">Solo `.docx`</span>
        <span className="badge badge-neutral">Hasta {appConfig.maxUploadSizeMb} MB</span>
      </div>

      <div
        {...getRootProps({
          className: `dropzone ${isDragActive ? "dropzone-active" : ""}`
        })}
      >
        <input {...getInputProps()} />

        <div className="dropzone-copy">
          <p>
            {isLoading
              ? "Extrayendo texto del documento..."
              : isDragActive
              ? "Suelta el archivo aquí para comenzar"
              : "Arrastra el archivo aquí o usa el botón para buscarlo"}
          </p>
          <span className="small-text">
            Después podrás corregir el texto, revisar las referencias y descargar la versión final.
          </span>
        </div>

        <div className="uploader-actions">
          <button
            type="button"
            className="button button-secondary"
            onClick={open}
            disabled={isLoading}
          >
            {isLoading ? "Procesando..." : "Seleccionar archivo"}
          </button>
        </div>
      </div>
    </div>
  );
}
