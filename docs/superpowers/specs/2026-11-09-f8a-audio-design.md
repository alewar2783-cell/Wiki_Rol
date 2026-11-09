# F8a — Audio persistente (bloque, propiedad y mini-reproductor)

Fecha: 2026-11-09. Estado: aprobada e implementada (PR 52, 2026-11-09).

La F8 se parte en dos sub-proyectos, cada uno con su spec, plan y PR: **8a Audio** (este documento) y **8b Mapas**.
8b reutiliza de 8a la subida directa a Storage, el service worker y las reglas de lectura de assets.

## Objetivo

Que el GM suba música y sonidos al mundo y los ponga en una página (bloque) o en una ficha de NPC o colección
(propiedad), y que **el audio siga sonando al navegar** en un mini-reproductor flotante. Requisitos: AUD-01, AUD-02,
AUD-03 y AUD-04. **Queda fuera** AUD-05 (audio sincronizado del GM, va a la F12).

## Decisiones tomadas (con el usuario, 2026-11-09)

- **Partir la F8** en 8a Audio y 8b Mapas, en ese orden.
- **Subida directa a Storage con URL firmada de subida**: el audio pesa hasta 20 MB y Vercel corta las peticiones de unos
  4,5 MB, así que el archivo no puede pasar por una Server Action.
- **Service worker en 8a** para no gastar transferencia (cada audio se descarga una vez por dispositivo). 8b lo reutiliza
  para los mapas.
- **Panel de uso de almacenamiento: fuera de 8a.** Queda como pendiente.
- **Mini-reproductor abajo a la izquierda** (el panel de dados ocupa el borde derecho). En el móvil, una barra fina
  sobre la barra de navegación.
- **Tras recargar la pestaña:** el mini-reproductor reaparece **en pausa** con la última pista y su minuto. El
  navegador no deja reproducir solo, así que siempre hace falta pulsar play.
- **Título del audio vacío al subir**: lo escribe el GM. Sin título se muestra «Audio». El nombre del archivo nunca se
  muestra ni se guarda (puede ser un spoiler).

## Decisiones técnicas (mías, a revisar)

- **Dirección estable** `/w/<mundo>/audio/<assetId>` (como la de imágenes de F7): responde con un redireccionamiento a la URL
  firmada de Storage. El permiso lo decide PostgreSQL (`can_read_asset`); sin permiso, 404. Una URL firmada vence a la
  hora y cambia en cada pedido, así que sola no sirve para la caché del navegador.
- **Solo el GM sube.** Las reglas de Storage ya limitan la escritura a la carpeta de los mundos donde se es GM.
- **Las personas del mundo escuchan lo que ven.** Quien ve el bloque o la propiedad puede reproducir el archivo.
- **Un archivo de audio nunca cambia**: uno nuevo es un id nuevo. Eso permite cachear sin riesgo de datos viejos.
- **Zustand** (`zustand`, aún no instalado) para el estado del reproductor, como manda STRUCTURE §7.

## Modelo de datos

Una migración (`..._audio.sql`) y otra aparte para el valor del enum (Postgres no deja usar un valor de enum recién creado
en la misma transacción; ya se hizo así en `20261028120000_property_types.sql`).

| Cambio | Detalle |
|---|---|
| `assets.duration_s` | `numeric`, nullable, `check (duration_s > 0)`. Estaba en DATA_MODEL y faltaba en la tabla. |
| `property_type` | Se suma `'audio'`. Valor de la propiedad: `{ asset_id }`. |
| Bucket `world-assets` | `allowed_mime_types` se amplía con `audio/mpeg`, `audio/ogg`, `audio/wav`, `audio/x-wav`, `audio/mp4`, `audio/x-m4a`; `file_size_limit` pasa de 5 MiB a 20 MiB. Cada tipo de archivo tiene su tope en la aplicación (imagen 5 MB, audio 20 MB). 8b lo sube a 30 MiB. |
| Bloque `audio` | `blocks.type` ya es texto libre. `content`: `{ asset_id, title, cover_asset_id, loop }` (DATA_MODEL §4), validado en `src/lib/blocks/schema.ts`. |
| `can_read_asset` | Nuevas reglas (ver Permisos). |

Los audios no tienen miniatura (`thumb_path` nulo). Una portada es una imagen normal del mundo.

## Permisos

`can_read_asset(asset)` suma estas condiciones; **todas** exigen ver el objeto que referencia, con las mismas funciones que ya
se usan para las imágenes:

1. Un bloque `audio` no borrado, en una página no borrada, con `content.asset_id` **o** `content.cover_asset_id` igual al
   asset y `can_see(...)` verdadero sobre la visibilidad efectiva del bloque (que ya incluye su página y contenedores).
2. Un valor de propiedad cuyo tipo es `audio` (`value.asset_id`), en una página visible, y visible el valor.
3. El GM sigue leyendo todo lo de su mundo.

Un asset de audio en otro mundo no se abre aunque el bloque sea visible: el bloque y el asset deben ser del mismo mundo (la
acción que guarda el bloque lo comprueba, y la regla también, como en F7 `icon_asset_same_world`).

Todo contenido nuevo del GM nace oculto (PERM-02); el audio no tiene visibilidad propia: hereda la del bloque o valor.
`audio` aparece en `PERMISSIONS` como un caso más de la lectura de assets.

## Subida de un audio (flujo)

1. En el navegador se elige el archivo. Se validan **tipo** (mp3, ogg, wav, m4a) y **tamaño** (rechazo > 20 MB; aviso si
   > 10 MB, con la recomendación OGG/MP3 de 96–128 kbps). La duración se lee con un elemento `<audio>` oculto.
2. `requestAudioUpload({ worldId, mime, size })` (Server Action): verifica sesión y que sea GM del mundo, genera el
   `assetId` y la ruta `{world_id}/{assetId}.{ext}`, y devuelve una **URL firmada de subida** (`createSignedUploadUrl`).
3. El navegador sube directo a Storage (`uploadToSignedUrl`) mostrando «Subiendo…» (la librería no informa el avance, así
   que no hay barra de progreso).
4. `confirmAudioUpload({ worldId, assetId, mime, durationS })`: Storage solo deja leer un objeto si ya existe su fila en
   `assets`, así que el servidor **crea primero la fila** (`kind = 'audio'`, tamaño 0), consulta a Storage el tamaño y el tipo
   **reales** del objeto (no confía en lo que dijo el navegador) y, si cumple, le pone el tamaño real. Si no cumple, borra el
   objeto y deja la fila en la papelera (`deleted_at`), sin uso.
5. El bloque o la propiedad guarda el `asset_id`.

Si se corta el paso 3, el objeto queda sin fila en `assets` y nadie lo ve. Limpiar esos huérfanos queda como pendiente.

## Dónde aparece

- **Bloque `audio`** (menú «/» → «Audio»), solo GM en el editor. Vacío: «Elegir un audio». Con archivo: título editable,
  portada opcional (se sube como imagen normal), casilla «Repetir» y el reproductor. Para jugadores no aparece en el menú
  de bloques (como la imagen).
- **Propiedad de tipo `audio`** en la Infobox y las colecciones: el editor del GM sube o reemplaza el archivo; la vista
  muestra un botón de play compacto con el nombre de la propiedad (sin título propio).
- **Vista de jugador** (`BlockView`): el servidor dibuja el bloque con los controles; los datos llegan solo si PostgreSQL
  dejó pasar el bloque.

## Reproductor global

- `<AudioPlayerHost/>` en `src/app/layout.tsx`: el único `<audio>` de la app, más el mini-reproductor. Es un componente
  de cliente que no dibuja nada si no hay pista.
- Estado en `src/stores/audio.ts` (Zustand): pista actual `{ worldSlug, assetId, title, coverAssetId }`, origen
  `{ pageId, blockId | propertyId, href, label }`, `playing`, `time`, `duration`, `volume`, `loop` y un registro de
  **vistas montadas**.
- **Una sola pista** (AUD-04): `play(track, origin)` reemplaza la pista actual y empieza desde 0.
- **Controles conectados:** un bloque o propiedad se registra al montarse. Si la pista actual es la suya, muestra play/pausa,
  barra de progreso y bucle del reproductor global. Si la pista actual es otra, muestra el play de siempre.
- **Mini-reproductor:** aparece cuando hay pista y **ninguna vista montada es su origen**. Tiene play/pausa, volumen,
  bucle, barra de progreso con el tiempo, «volver al origen» (lleva a la página y al bloque con `#b-<id>`) y cerrar.
  Usa los tokens del tema (`--wiki-*`, `rounded-wiki`, `wiki-surface`, `wiki-shadow`) y respeta el contraste. Fuera de un
  mundo (por ejemplo «Mis mundos») usa los colores por defecto.
- **Persistencia ligera** en `localStorage` (con `try/catch`; la app funciona sin él): volumen, y `{ pista, origen,
  minuto }` para recuperarlos en pausa tras recargar. Si al recargar la ruta da 404 (ya no hay permiso), se descarta la
  pista sin mensaje de error.
- **Accesibilidad:** botones con `aria-label`, barra de progreso como `input type=range`, la barra espaciadora no se roba
  dentro de campos de texto, y el reproductor anuncia errores de carga en una región `aria-live`.
- **Errores:** si el archivo no carga (404, red), el mini-reproductor muestra «No se pudo reproducir» con «Cerrar».

## Caché y service worker

- `public/sw.js` se registra una sola vez desde `AudioPlayerHost`. Atiende solo `GET /w/*/audio/*`. Todo lo demás pasa de
  largo.
- **Cada pedido empieza preguntando al servidor si hay permiso**: `fetch(url, { redirect: "manual" })`.
  - Respuesta `opaqueredirect` (hay permiso): si el archivo ya está en la caché `wiki-audio-v1`, se sirve desde ahí (con
    soporte de `Range`, devolviendo 206 para que el reproductor pueda adelantar y retroceder); si no está, se baja de
    la red y se guarda mientras se reproduce.
  - Cualquier otra respuesta (404…): se devuelve tal cual y se **borra** esa entrada de la caché.
  Así ni un GM que oculta el audio ni otra persona en el mismo dispositivo pueden reproducir desde la caché lo que ya no
  les corresponde. El costo es una consulta mínima al servidor por reproducción; no hay reproducción sin conexión (eso
  es PWA, F12).
- **Cerrar sesión** vacía la caché (`postMessage` al worker).
- La ruta estable responde con `cache-control: private, no-store` (la caché la maneja el worker, no el navegador).
- Límite de la caché: 50 audios; al pasarlo se borran los más viejos.

## Textos nuevos

En `src/i18n/es.ts`: nombres del bloque y de la propiedad, mensajes de subida (tipo no válido, demasiado grande, aviso de
más de 10 MB, falló la subida), reproductor («Reproducir», «Pausa», «Volumen», «Repetir», «Volver al origen», «Cerrar»,
«No se pudo reproducir», «Audio»).

## Pruebas

- **Vitest:** el store (reemplazo de pista, vista montada oculta el mini, bucle, cerrar, recuperar de `localStorage`
  inválido); esquema del bloque `audio`; validación de archivo (tipos, límites 10/20 MB); la ruta estable (UUID inválido,
  sin sesión, sin permiso → 404, con permiso → 302); lógica de `Range` del worker (función pura aparte).
- **pgTAP:** `can_read_asset` para audio: jugador con bloque visible lee; con bloque oculto no; la portada sigue la misma
  regla; propiedad `audio` visible/oculta; otro mundo no; GM siempre; un bloque borrado (papelera) no da acceso. Y que un
  jugador no pueda insertar un asset de audio.
- **e2e (Playwright):** el GM sube un WAV mínimo generado en la prueba, lo pone en un bloque, reproduce, navega a otra
  página y comprueba el mini-reproductor (pausa, volumen, volver al origen, cerrar); reproducir otro bloque reemplaza el
  primero. Ana ve y reproduce el bloque cuando es visible.
- **Canario:** el seed suma un bloque de audio oculto con título «CANARIO-…» y su fila en `assets`; Ana no recibe el
  título y `/w/eldoria/audio/<id>` le da 404.
- El service worker se prueba con Playwright (segunda reproducción desde la caché: sin pedido a Storage; sin permiso: 404 y
  borrado de la entrada).

## Documentación

Al terminar: ROADMAP («Hecho…»), DATA_MODEL (§3.8), PERMISSIONS (§6), DESIGN (mini-reproductor), STRUCTURE (§6 y §7: se
documenta que el acceso a Storage se mantiene en `src/server/` por ahora, sin carpeta `storage/`; ver Riesgos) y una
guía `docs/guias/F8a-audio.md` siguiendo el modelo de la F7.

## Límites y fuera de esta fase

- AUD-05 (audio para todos, F12), PWA y reproducción sin conexión (F12).
- Lista de reproducción o cola: no, una sola pista (M-01).
- Panel de uso de almacenamiento, limpiar archivos huérfanos, transcodificar a una calidad menor en el navegador.
- Reproductor con letra, ecualizador o visualizaciones.
- Miniatura o forma de onda del audio.

## Riesgos

- **`src/server/storage/`**: STRUCTURE §6 pide que todo acceso a archivos pase por esa carpeta, pero hoy no existe y las
  imágenes usan `src/server/upload-image.ts` y `queries/assets.ts`. En 8a se crea `src/server/storage/` solo con lo nuevo
  (URL de subida, confirmación y lectura de metadatos de audio) y se anota en STRUCTURE que el código de imágenes se mueve
  más adelante. Mover todo ahora ampliaría el cambio sin ganar nada para el audio.
- **Service worker en desarrollo:** `next dev` no lo toca, pero un worker viejo cacheado en el navegador puede confundir.
  `sw.js` lleva una versión y se desregistra solo si cambia.
- **Seek en la primera reproducción:** la primera vez el worker sirve el archivo entero con 200 mientras lo guarda; el
  adelantar solo funciona sobre lo ya bajado hasta que termina. Desde la segunda vez, 206 completo.
- **Safari/iOS** es más estricto con `Range` y con audios sin gesto: la reproducción empieza siempre con un clic, y
  se prueba a mano en iOS tras el merge (e2e solo corre Chromium).
- **Transferencia**: un audio de 20 MB bajado por 10 personas son 200 MB; con la caché se descarga una vez por dispositivo.
