import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import EstimarTiempo from "./pages/EstimarTiempo.jsx";
import "./styles.css";

// clasificar carga aparte (usa TensorFlow.js y pesa)
const ClasificarFoto = lazy(() => import("./pages/ClasificarFoto.jsx"));

// rutas sin react-router
let path = window.location.pathname;
if (path.endsWith("/") && path.length > 1) {
  path = path.slice(0, -1);
}
if (path === "") path = "/";

let pagina = "otra";
if (path === "/" || path === "/estimar") {
  pagina = "estimar";
} else if (path === "/clasificar") {
  pagina = "clasificar";
}

if (pagina === "clasificar") {
  document.title = "Clasificar foto | RioRutas";
} else {
  document.title = "Estimar tiempo | RioRutas";
}

createRoot(document.getElementById("root")).render(
  <>
    <header className="app-header">
      <nav className="topbar">
        <a className="marca" href="/" aria-label="RioRutas, inicio">
          <span className="marca-icono" aria-hidden="true">
            <svg viewBox="0 0 48 48" role="img">
              <path d="M8 31c8-1 10-9 18-10 6-1 10 2 14-4" />
              <path d="M8 38c8-1 12-7 19-8 5-1 8 1 13-2" />
              <path d="M28 18c1-7 6-11 13-11-1 7-5 11-13 11Z" />
            </svg>
          </span>
          <span>RioRutas</span>
        </a>
        <span className="enlaces">
          <a className={pagina === "estimar" ? "nav-link activo" : "nav-link"} href="/estimar" aria-current={pagina === "estimar" ? "page" : undefined}>Estimar tiempo</a>
          <a className={pagina === "clasificar" ? "nav-link activo" : "nav-link"} href="/clasificar" aria-current={pagina === "clasificar" ? "page" : undefined}>Clasificar foto</a>
        </span>
      </nav>
    </header>
    <main className="app-main">
      {pagina === "estimar" && <EstimarTiempo />}
      {pagina === "clasificar" && (
        <Suspense fallback={<section className="panel loading-panel"><span className="spinner" /> Preparando clasificador...</section>}>
          <ClasificarFoto />
        </Suspense>
      )}
      {pagina === "otra" && (
        <section className="panel pagina-no-encontrada">
          <span className="eyebrow">RioRutas</span>
          <h1>Página no encontrada</h1>
          <p>La ruta que buscas no existe. <a href="/estimar">Ir a estimar un viaje</a>.</p>
        </section>
      )}
    </main>
  </>
);
