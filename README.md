# Editor APA 7 para DOCX

Aplicación web construida con **Next.js 14 (App Router)**, **React** y **TypeScript** para:

- subir archivos `.docx`
- extraer texto con `mammoth`
- editar el contenido localmente
- validar referencias con **CrossRef**
- revisar gramática con **LanguageTool**
- generar un nuevo `.docx` con formato **APA 7** usando `docx`
- intentar normalizar referencias a APA mediante `citework`

## Características principales

- Sin almacenamiento persistente en servidor
- Procesamiento de extracción de texto en el cliente
- API Routes usadas como proxies / procesadores en memoria
- Interfaz responsive con CSS puro
- Descarga directa del `.docx` generado

## Estructura

```text
app/
  layout.tsx
  page.tsx
  globals.css
  api/
    analyze-document/
      route.ts
    validate-reference/
      route.ts
    check-grammar/
      route.ts
    format-apa/
      route.ts
components/
  document/
    Controls.tsx
    DocumentWorkspace.tsx
    Editor.tsx
    FileUploader.tsx
    ResultPanel.tsx
lib/
  apa/
    apaConverter.service.ts
    citationUtils.ts
    headingUtils.ts
  config/
    app.ts
    env.ts
  docx/
    docxGenerator.ts
    textExtractor.ts
  grammar/
    languageTool.ts
  references/
    crossref.ts
    openAlex.ts
    referenceLookup.ts
    referenceUtils.ts
types/
  index.ts
.env.example
package.json
tsconfig.json
next.config.js
README.md
