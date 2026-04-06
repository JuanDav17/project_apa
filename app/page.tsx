import DocumentWorkspace from "@/components/document/DocumentWorkspace";
import { appConfig } from "@/lib/config/app";

export default function HomePage() {
  return (
    <main className="page-shell">
      <section className="hero">
        <div className="hero-grid">
          <div className="hero-copy">
            <span className="eyebrow">Revisa, ordena y descarga</span>
            <h1>{appConfig.name}</h1>
            <p className="hero-text">{appConfig.description}</p>

            <div className="hero-points">
              <span className="hero-point">Carga el documento</span>
              <span className="hero-point">Completa la primera página</span>
              <span className="hero-point">Revisa títulos y referencias</span>
              <span className="hero-point">Detecta citas pendientes</span>
              <span className="hero-point">Descarga la versión final</span>
            </div>
          </div>

          <div className="hero-panel">
            <div className="hero-panel-item">
              <strong>Trabaja sin salir de la pantalla</strong>
              <span>Sube el archivo, ajusta el texto y completa la primera página en un mismo flujo.</span>
            </div>
            <div className="hero-panel-item">
              <strong>Recibe guía clara</strong>
              <span>La revisión resalta secciones, citas y fuentes que conviene ajustar antes de descargar.</span>
            </div>
            <div className="hero-panel-item">
              <strong>Exporta con orden</strong>
              <span>La salida reorganiza la portada, el cuerpo y la lista final para dejar una base mucho más pulida.</span>
            </div>
          </div>
        </div>
      </section>

      <DocumentWorkspace />
    </main>
  );
}
