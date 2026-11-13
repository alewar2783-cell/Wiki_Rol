# F9a — Editor de imágenes (anotaciones, filtros y exportar)

Fecha: 2026-11-12. Estado: implementada (PR 54, 2026-11-12).

Primera mitad de la F9 (la segunda, **9b Niebla de guerra**, tendrá su propia spec, plan y PR). Requisitos: IMG-01, IMG-02,
IMG-05, IMG-06. Reutiliza de la F8b la subida directa a Storage con URL firmada, el patrón de "widget imperativo que se
remonta" de `MapCanvas` y las reglas de lectura de archivos (`can_read_asset`).

## Objetivo

Que el GM abra una imagen de la wiki en una pantalla de edición, dibuje encima (pincel, flechas, formas, texto) y le aplique
filtros, y que al terminar la wiki use una **imagen nueva** en lugar de la vieja. **La original nunca se toca ni se borra**, y
las ediciones quedan guardadas para volver a editarlas.

## Decisiones tomadas (con la persona usuaria, 2026-11-12)

- **F9 se parte en dos:** 9a Editor → 9b Niebla (cada una con spec, plan y PR).
- **A qué imágenes se aplica:** al **bloque de imagen** de las páginas y a las imágenes de **mapas** (la base y cada capa).
  Retratos, propiedades de imagen, galerías y la Infobox quedan para más adelante.
- **Cómo se ve el resultado:** «Aplicar» genera una **imagen WebP nueva** y reemplaza a la anterior en ese bloque o mapa. Las
  páginas cargan una sola imagen liviana (nada de Konva para los lectores). Es "no destructivo" en el sentido de que la
  original se conserva y las anotaciones y filtros se guardan para seguir editando.
- **Dónde:** pantalla aparte, solo escritorio, solo GM.
- **Herramientas:** pincel a mano alzada, línea, flecha, rectángulo, elipse, texto y borrador, con colores, grosores y
  deshacer/rehacer.
- **Filtros (los 9):** brillo, contraste, saturación, tono, sepia, blanco y negro, pixelado, posterizado y tinte con un color
  del tema.
- **Mapas:** solo se edita y reemplaza la imagen (la capa de anotaciones "viva", `map_layers.kind = 'annotations'`, queda para
  después). El tamaño en píxeles no cambia, así que los pines no se mueven.
- **Hueco de F8:** se cierra aquí que un jugador pueda insertar un bloque de imagen que apunte a un archivo oculto.

## Decisiones técnicas (mías, a revisar)

- **Konva + react-konva** (`konva` ^10, `react-konva` 19.3.x, que pide React ^19.3 como el proyecto). Se carga solo en el
  navegador con `next/dynamic` (`ssr: false`) desde un componente cliente, como Leaflet.
- **Tope de edición: 4 096 px de lado.** Un mapa de 8 000 px con filtros costaría cientos de MB de memoria. Si la imagen es
  más grande, el botón «Editar imagen» avisa «demasiado grande para el editor» y no abre nada (achicarla movería los pines).
  Los bloques de imagen miden como mucho 1 920 px, así que nunca llegan al tope.
- **Sin borradores:** la sesión de edición es abrir → editar → «Aplicar» o salir. Salir sin aplicar descarta (con aviso si hay
  cambios sin aplicar). Las ediciones se guardan al aplicar.
- **Las anotaciones son datos, no píxeles:** formas en coordenadas de la imagen (x hacia la derecha, y hacia abajo). Se
  dibujan en una capa Konva encima de la foto. Los filtros afectan solo a la foto, no a las anotaciones.
- **El borrador borra formas**, no píxeles de la foto (eso sería destructivo): arrastrándolo sobre una anotación, la elimina.
  Todo es deshacible.
- **No hay seleccionar/mover/redimensionar formas** en la v1: para corregir se deshace o se borra y se redibuja.
- **Filtros:** brillo, contraste, saturación/tono (HSL), sepia, blanco y negro, pixelado y posterizado usan los filtros de
  Konva. El **tinte** es una función propia y pura (mezcla cada píxel hacia un color con una intensidad 0–1), por eso se puede
  probar en Vitest con un arreglo de píxeles, sin DOM. El color del tinte sale de los tokens `--wiki-*` del tema (F7), pero se
  guarda como `#rrggbb` para que el resultado sea el mismo aunque el tema cambie después.
- **Exportar con un escenario Konva fuera de pantalla** a tamaño real (escala 1): así el archivo mide exactamente lo mismo que
  la imagen de origen, sin importar el zoom de la pantalla. Se codifica a WebP (calidad 0,9, bajando si pasa de 10 MB) y se
  hace una miniatura de 480 px.
- **Zoom:** «Ajustar a pantalla» (por defecto) y «100 %», con desplazamiento por la barra del contenedor. Sin gestos.

## Modelo de datos

Una migración nueva (`…_image_edits.sql`) más otra para el disparador de bloques.

**`image_edits`** — una fila por cada imagen **resultante** de una edición:

- `asset_id` (pk, a `assets`, `on delete cascade`): el archivo nuevo que salió de «Aplicar».
- `world_id`; clave foránea compuesta con `assets (id, world_id)` para que sea del mismo mundo.
- `source_asset_id` (a `assets`, del mismo mundo): la **original** sobre la que se aplican las ediciones. Siempre es un
  archivo sin fila en `image_edits` (la raíz): editar de nuevo una imagen ya editada parte de la misma original.
- `annotations jsonb` (arreglo de formas), `filters jsonb` (objeto de parámetros).
- `width`, `height` (iguales a los de `assets`), `created_by`, `created_at`.
- Topes en la base: `annotations` es un arreglo de como mucho 400 elementos y pesa < 256 KB; `filters` es un objeto de < 4 KB.

**Formas (validadas con Zod en cliente y servidor):** `pencil` (`points: number[]`, ≤ 2 000 números, simplificados al dibujar),
`line` y `arrow` (`points` de 4 números), `rect` (`x, y, width, height`), `ellipse` (`x, y, radiusX, radiusY`) y `text`
(`x, y, text` ≤ 200, `fontSize`). Todas con `color` (`#rrggbb`) y `strokeWidth` (1–40) salvo el texto, que usa `color` y
`fontSize`. Coordenadas dentro de `[0,width]×[0,height]` (se recortan al guardar).

**Filtros:** `brightness` (−1…1), `contrast` (−100…100), `saturation` (−1…1), `hue` (−180…180), `sepia` (sí/no), `grayscale`
(sí/no), `pixelate` (0 = apagado, 2…40), `posterize` (0 = apagado, 2…32) y `tint` (`null` o `{ color, amount 0…1 }`).

**Qué guarda el apuntador:** el bloque, el mapa o la capa pasan a apuntar al `asset_id` nuevo. La fila vieja (la anterior) queda
intacta, así que «Volver a la original» es apuntar de nuevo a `source_asset_id`.

## Permisos

- `image_edits`: **solo el GM del mundo** lee y escribe (políticas y permisos por columna). Un jugador no recibe nunca las
  anotaciones (pueden llevar texto del GM).
- **Archivos:** no hay cláusula nueva en `can_read_asset`. La imagen aplicada la lee quien ya podía ver el bloque (cláusula del
  bloque de imagen), el mapa o la capa (cláusulas de F8b), todas con el chequeo de "mismo mundo". Un archivo editado que nada
  referencia solo lo lee el GM.
- **Hueco de F8b:** disparador `blocks_image_gm_only` (mismo patrón que `blocks_audio_gm_only`): un bloque `image` solo lo
  inserta o cambia el GM del mundo (`auth.uid()` nulo = servidor/seed, permitido). Se prueba en pgTAP con un jugador que
  intenta insertar y cambiar el `asset_id`.
- **Acciones:** todas comprueban GM y encadenan `.select("id")`: un update denegado por RLS devuelve 0 filas y se trata como
  fallo (lección de la 8b).
- **Ruta del editor:** `/w/<mundo>/imagen/<assetId>/editar` hace `notFound()` para quien no es GM del mundo.

## Flujo «Aplicar»

1. El navegador dibuja el escenario fuera de pantalla a tamaño real y obtiene el WebP y su miniatura.
2. Pide un permiso de subida y sube **directo a Storage** (las acciones de la 8b se generalizan con un `kind: 'image' | 'map'`
   para que el archivo quede registrado con el tipo correcto).
3. Una acción del servidor (`applyImageEdit`) registra y comprueba el archivo (tamaño y tipo reales), inserta la fila de
   `image_edits` y cambia el apuntador según el destino. Si el cambio del apuntador falla se borra la fila nueva; si algo
   falla antes, el asset queda en la papelera y se borran los objetos (como `finalizeMapImage`).
4. El navegador vuelve a la pantalla de origen (`volver`, validada como ruta relativa del mismo mundo) y refresca.

**Destinos:** `bloque:<blockId>` (cambia `content.asset_id` conservando el pie de foto), `mapa:<mapId>` (cambia `base_asset_id`
con el mismo `width`/`height`) y `capa:<layerId>` (cambia `asset_id` de la capa; necesita una acción nueva porque
`updateLayer` no lo permite hoy).

## Pantalla

`/w/<mundo>/imagen/<assetId>/editar?para=bloque:<id>&volver=<ruta>`. Servidor: comprueba GM, el tope de tamaño y que el
destino exista; carga la fila de `image_edits` (si la hay) para saber la original y las ediciones previas; devuelve la URL
firmada de la original. Cliente: barra de herramientas (herramienta, color, grosor), panel de filtros con deslizadores y
«Restablecer», deshacer/rehacer, zoom, «Descargar», «Aplicar» y «Cancelar». Debajo de `md` solo muestra «El editor es para
escritorio». Un `beforeunload` avisa si hay cambios.

**Entradas:** botón «Editar imagen» en el bloque de imagen (solo se ofrece al GM, igual que hoy la subida), en los ajustes de
la imagen base y en cada capa del mapa. En el bloque que ya fue editado se suma «Volver a la original».

La original se lee desde la URL firmada con `fetch` → `blob` → `createImageBitmap`: así el lienzo nunca queda "contaminado"
por orígenes cruzados y se puede exportar.

## Estructura de archivos (a precisar en el plan)

- `src/lib/image-edit/`: `schema.ts` (formas y filtros, Zod), `history.ts` (deshacer/rehacer), `filters.ts` (parámetros →
  filtros de Konva y el tinte puro), `export.ts` (tamaño de exportación, calidad), `targets.ts` (destino, validación de
  `volver`).
- `src/components/image-editor/`: `editor-screen.tsx` (cliente, carga dinámica), `editor-stage.tsx` (Konva),
  `toolbar.tsx`, `filter-panel.tsx` y vistas puras `*View` para Vitest.
- `src/server/actions/image-edit.ts` y `src/server/queries/image-edit.ts`; `src/server/storage/map-images.ts` y
  `src/server/actions/map-images.ts` generalizados.
- `src/app/w/[worldSlug]/imagen/[assetId]/editar/page.tsx`.
- `src/i18n/es.ts`: sección `imageEditor`.

## Pruebas

- **Vitest:** esquema de formas y filtros (topes, valores fuera de rango, formas mal formadas), historial (deshacer, rehacer,
  tope de 50, borrar la rama rehacer), tinte y orden de filtros, tamaño de exportación igual a la original, destino y
  validación de `volver`, acciones del servidor con mocks (GM, 0 filas, compensación), vistas puras de la barra y los filtros.
- **pgTAP:** `image_edits` (solo GM lee/escribe, mismo mundo, topes, cascada al borrar el asset), disparador de bloques de
  imagen (jugador no inserta ni cambia, GM sí), y que el archivo aplicado lo lee quien ve el bloque/mapa/capa y nadie más.
- **e2e:** el GM abre la imagen de un bloque, dibuja una línea, aplica sepia y «Aplicar»: el bloque muestra un archivo nuevo del
  mismo tamaño; reabre y las ediciones están; «Volver a la original». En un mapa, aplicar un filtro a la base no mueve los
  pines. Ana ve la imagen nueva en la página, no ve el botón y la ruta del editor le da 404. **Canario:** una anotación con
  texto «CANARIO-anotación-oculta» en una `image_edits` sembrada nunca llega a Ana ni a Bruno.

## Documentación

ROADMAP («Hecho 9a»), DATA_MODEL (tabla `image_edits`), PERMISSIONS (§3 y §6), DESIGN (el editor), STRUCTURE (rutas,
carpetas y Konva), QUESTIONS, y una guía `docs/guias/F9a-editor-imagenes.md`.

## Límites y fuera de esta fase

- Niebla de guerra (9b); capas de anotaciones vivas en mapas; retratos, propiedades, galerías y la Infobox; recortar o rotar;
  mover o redimensionar formas; edición desde el móvil; borradores guardados.
- **Almacenamiento:** cada «Aplicar» suma un archivo (≈ 0,3–1,5 MB) y no se limpian los anteriores (sigue pendiente el panel
  de uso y la limpieza de huérfanos). Con el plan gratuito (≈ 1 GB) conviene editar con criterio.
- La caché del service worker no interviene: la ruta `imagen` no se guarda en el worker.

## Riesgos

- **Konva y Cache Components:** `Activity` oculta pantallas y los widgets imperativos se destruyen; se remonta con un `key`
  nuevo desde un `useLayoutEffect` (patrón de `MapCanvas`).
- **Imágenes grandes en la memoria:** de ahí el tope de 4 096 px y el escenario de exportación que se destruye al terminar.
- **CORS al leer la original:** se verifica en el plan que la URL firmada de Storage permite el `fetch` desde el origen de la
  app (local y Vercel); si no, la lectura pasa por una ruta del servidor.
- **Caché de bloques de la página:** el cambio de `asset_id` desde una acción debe invalidar la página que se está mostrando;
  se verifica cómo se refrescan los bloques antes de implementarlo.
