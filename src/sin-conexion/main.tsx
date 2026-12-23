import { createRoot } from "react-dom/client";
import { App } from "./app";
import { load, nothing } from "./data";
import { watchConnection } from "./reconnect";

// La app sin conexión (T6a). La compila scripts/sin-conexion/compilar.mjs en un solo archivo HTML, que guarda el service
// worker (public/sw-offline.js) y aparece cuando se abre cualquier página sin internet. No puede pedir nada a la red.
// Si algo falla antes de dibujar, queda el aviso fijo de index.html, con su botón «Reintentar».

watchConnection();
// Si nunca se guardó nada, o el navegador no deja leerlo, es la pantalla «Sin conexión» de siempre
void load()
  .catch(() => nothing)
  .then((saved) => createRoot(document.getElementById("app")!).render(<App saved={saved} />));
