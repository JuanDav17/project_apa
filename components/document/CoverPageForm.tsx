"use client";

import type { ApaCoverPageData } from "@/types";

type Props = {
  value: ApaCoverPageData;
  onChange: (field: keyof ApaCoverPageData, nextValue: string) => void;
};

const fields: Array<{
  field: keyof ApaCoverPageData;
  label: string;
  placeholder: string;
  wide?: boolean;
}> = [
  {
    field: "title",
    label: "Título del trabajo",
    placeholder: "Escribe el título principal",
    wide: true
  },
  {
    field: "author",
    label: "Autor",
    placeholder: "Nombre del autor"
  },
  {
    field: "institution",
    label: "Institución",
    placeholder: "Universidad o institución"
  },
  {
    field: "course",
    label: "Curso o asignatura",
    placeholder: "Ej. Historia contemporánea"
  },
  {
    field: "instructor",
    label: "Docente",
    placeholder: "Nombre del docente"
  },
  {
    field: "date",
    label: "Fecha",
    placeholder: "Ej. 1 de abril de 2026"
  }
];

export default function CoverPageForm({ value, onChange }: Props) {
  return (
    <div className="card">
      <h2 className="card-title">2. Completa la primera página</h2>
      <p className="card-subtitle">
        Añade la información principal del trabajo para que la portada salga
        ordenada desde el primer momento.
      </p>

      <div className="form-grid">
        {fields.map((item) => (
          <label
            key={item.field}
            className={`form-field ${item.wide ? "form-field-wide" : ""}`}
          >
            <span>{item.label}</span>
            <input
              type="text"
              value={value[item.field]}
              placeholder={item.placeholder}
              onChange={(event) => onChange(item.field, event.target.value)}
            />
          </label>
        ))}
      </div>
    </div>
  );
}
