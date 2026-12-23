import { createRoot } from "react-dom/client";
import { App } from "./app";
import { Changing } from "./changing";
import { load, nothing } from "./data";
import { watchConnection } from "./reconnect";
import { Rolling } from "./rolling";
import { Writing } from "./writing";

// La app sin conexión (T6a). La compila scripts/sin-conexion/compilar.mjs en un solo archivo HTML, que guarda el service
// worker (public/sw-offline.js) y aparece cuando se abre cualquier página sin internet. No puede pedir nada a la red.
// Si algo falla antes de dibujar, queda el aviso fijo de index.html, con su botón «Reintentar».

watchConnection();
// Si nunca se guardó nada, o el navegador no deja leerlo, es la pantalla «Sin conexión» de siempre
void load()
  .catch(() => ({ saved: nothing, account: null, unsent: [], changes: [], rolls: [] }))
  .then((device) =>
    createRoot(document.getElementById("app")!).render(
      <Writing account={device.account} initial={device.unsent}>
        <Changing account={device.account} initial={device.changes}>
          <Rolling account={device.account} initial={device.rolls}>
            <App saved={device.saved} />
          </Rolling>
        </Changing>
      </Writing>,
    ),
  );
