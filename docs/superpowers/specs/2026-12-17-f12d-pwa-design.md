# F12d · App instalable (PWA) — diseño corto

Cuarta entrega de la F12 («Pulido y extras»), primera de la parte B «Cómodo de usar». Requisito: NFR-04b. Rendimiento y
accesibilidad (NFR-02/03/05) van en entregas aparte.

## Para qué

Que los jugadores (todos en Chrome para Android, NFR-08) puedan instalar la wiki con un ícono en la pantalla de inicio y
abrirla a pantalla completa, como una app más.

## Metas y no-metas

- **Meta:** que Chrome ofrezca «Instalar app» / «Agregar a la pantalla de inicio»; que se abra sin la barra del navegador;
  que sin internet salga una pantalla amable en vez del error del navegador.
- **No-meta:** leer páginas sin internet. Ningún dato del mundo se guarda en el celular (decisión del usuario).
- **Anti-meta:** que por instalarla quede guardado en el celular algo que un jugador no debería ver (secretos del GM) o
  que sobreviva al cerrar sesión.
- No hay botón propio de «Instalar» ni soporte de iPhone (Safari no es objetivo).

## Decisiones del usuario

- Ícono: uno simple armado por Claude, sin costo; se puede cambiar después.
- Nombre bajo el ícono: **Wiki Rol**.
- Sin conexión: pantalla amable de «sin conexión» con botón de reintentar; nada del mundo guardado.
- Al tocar el ícono abre en **tu panel** (`/`): si ya entraste el proxy te lleva a `/panel`; si no, al login.

## Enfoques considerados

1. **Manifest + íconos + pantalla offline guardada por el service worker (elegido).** Cumple lo pedido con el mínimo de
   cosas nuevas y sin guardar datos.
2. Lo anterior + guardar las últimas páginas vistas. Más cómodo, pero guarda contenido en el celular y obliga a cuidar
   filtraciones y el cierre de sesión. Entrega aparte, si algún día se pide.
3. Librería de terceros para PWA. Suma una dependencia y su propio sistema de caché para algo que son ~40 líneas.

## Cómo queda

- `src/app/manifest.ts`: `name` y `short_name` «Wiki Rol», `start_url` `/`, `display` `standalone`, `lang` `es`,
  colores del tema por defecto, íconos de 192 y 512 px (también `maskable`).
- Íconos PNG (192, 512, maskable 512 y `apple-icon` 180) generados una vez desde un SVG simple y guardados en el repo.
- `public/sin-conexion.html`: pantalla **estática, autosuficiente y pública** (estilos dentro del mismo archivo, sin
  JavaScript externo, sin datos, sin sesión) con el aviso y un botón «Reintentar». No es una página de Next a propósito:
  sin internet no se cargarían sus archivos de estilos y código (`/_next/static/...`), y la pantalla saldría rota. Como
  vive en `public/`, su texto va en el mismo archivo y no en `es.ts`.
- `public/sw.js` (ya existente, atiende audio y mapas): suma dos cosas, y nada más:
  1. al instalarse guarda **solo** `/sin-conexion.html` en una caché nueva `wiki-shell-v1`;
  2. si un pedido de **navegación** (abrir una página) falla por falta de red, responde esa página guardada.
     Las navegaciones con red siguen yendo al servidor sin pasar por ninguna caché.
- Registro del service worker en **todas** las pantallas: un componente chico en el layout raíz; se saca el `register` que
  hoy vive en el reproductor de audio.
- El proxy (`src/proxy.ts`) deja pasar `manifest.webmanifest` y `sw.js` igual que hoy; se verifica que `/sin-conexion`
  responda sin sesión.

## Seguridad (lo que más cuidamos)

- La única página guardada es `/sin-conexion.html`, idéntica para todos y sin datos.
- Las cachés de audio y mapas siguen con sus propias reglas (preguntar permiso al servidor antes de servir).
- Un test del service worker verifica que no guarda ninguna otra ruta.

## Cómo se prueba

- Vitest: el manifest tiene lo mínimo para instalar (nombre, `start_url`, `standalone`, íconos 192/512); la lógica de
  «navegación sin red → página guardada» y «nada más se guarda» (en un módulo aparte, como `sw-routes.js`).
- e2e: `/manifest.webmanifest` responde; `/sin-conexion.html` carga sin sesión; con el navegador sin red, abrir una página
  muestra la pantalla de sin conexión.
- A mano en tu Android (único paso que no se automatiza): instalar y abrir. Lo anoto en la guía `docs/guias/F12d-pwa.md`.

## Riesgos

- Chrome decide cuándo ofrecer instalar (puede tardar una visita o dos); no depende del código.
- Si algún día se agregan «datos sin conexión», esa entrega debe pasar por la lista de secretos antes de guardar nada.
- Sin migración, sin `db push`.
