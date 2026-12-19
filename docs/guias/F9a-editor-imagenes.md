# Guía F9a — Editor de imágenes (dibujar, filtros y «Aplicar»)

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo (ROADMAP F9, primera mitad): que el GM abra una imagen de la wiki (la de un bloque de imagen o la de un mapa) en
> una pantalla de edición, dibuje encima (pincel, líneas, flechas, formas, texto), le ponga filtros y, al terminar, la wiki
> use una **imagen nueva** en lugar de la vieja. La original nunca se toca y las ediciones quedan guardadas para seguir
> editando. La spec y el plan están en `docs/superpowers/specs/2026-11-12-f9a-editor-imagenes-design.md` y
> `docs/superpowers/plans/2026-11-12-f9a-editor-imagenes.md`. La segunda mitad (9b, niebla de guerra) tendrá su propia spec,
> plan y PR.

## Qué hay

| Qué | Dónde |
|---|---|
| **Piezas puras** — esquema de formas y filtros (Zod), historial deshacer/rehacer, plan de filtros y tinte, geometría, tamaños de exportación, destinos y rutas de vuelta, mensaje «imagen nueva» en memoria | `src/lib/image-edit/schema.ts`, `history.ts`, `filters.ts`, `shapes.ts`, `export.ts`, `targets.ts`, `pending.ts`, `applied.ts` |
| **Tabla `image_edits`** (solo GM), topes y disparador de raíz | `supabase/migrations/20261120120000_image_edits.sql` |
| **Bloques de imagen solo del GM** (el hueco de la F8) y el arreglo de las copias y del deshacer | `supabase/migrations/20261120120100_image_blocks_gm_only.sql` |
| **Subida directa de imágenes con `kind`** (`image` o `map`) | `src/server/storage/map-images.ts`, `src/server/actions/map-images.ts` |
| **Consultas** — abrir el editor, saber qué está editado | `src/server/queries/image-edit.ts`, `image-edit-target.ts`, `edited-assets.ts`, `maps.ts` (`getMapEditedFlags`) |
| **Acciones** — aplicar, volver a la original, imagen de la capa | `src/server/actions/image-edit.ts` (`applyImageEdit`, `revertImageEdit`, `getEditedImageInfo`), `maps.ts` (`updateLayer` con `assetId`) |
| **Pantalla del editor** (ruta, solo GM) | `src/app/w/[worldSlug]/imagen/[assetId]/editar/page.tsx` |
| **Componentes** — escenario Konva, barra de herramientas, panel de filtros, estado, exportación, flujo «Aplicar» | `src/components/image-editor/editor-screen.tsx`, `editor-screen-view.tsx`, `editor-stage.tsx`, `scene.ts`, `export-stage.ts`, `toolbar.tsx`, `filter-panel.tsx`, `use-editor-state.ts`, `use-image-apply.ts`, `apply-steps.ts`, `edit-image-link.tsx` |
| **Puntos de entrada** — «Editar imagen» y «Volver a la original» | `src/components/editor/image-block.tsx`, `block-editor.tsx`, `src/components/maps/map-settings.tsx`, `layer-editor.tsx` |
| **Semilla y pruebas e2e** (con el canario) | `supabase/seed.sql` (bloque F9a), `e2e/image-editor.spec.ts` |
| **pgTAP** | `supabase/tests/image_edits.test.sql`, `image_blocks_gm_only.test.sql`, `image_edit_assets.test.sql`, y los de audio y `map_embed` (`audio_assets.test.sql`, `map_embed_blocks.test.sql`) reescritos por el camino real del cliente |

## Decisiones

- **No destructivo con un archivo nuevo.** «Aplicar» exporta una imagen WebP **nueva** (id nuevo, nunca se pisa un archivo) y
  hace que el bloque, la base del mapa o la capa apunten a ella. La original sigue ahí, así que «Volver a la original» es
  apuntar de nuevo a ella. Los lectores cargan una sola imagen liviana (Konva solo se descarga en la pantalla del editor,
  con `next/dynamic` y `ssr: false`, como Leaflet).
- **`image_edits` es solo del GM.** Guarda, por cada imagen resultante, su original (`source_asset_id`, siempre la raíz:
  editar de nuevo una imagen ya editada parte de la misma original), las anotaciones y los filtros. Las anotaciones pueden
  llevar texto del GM, así que un jugador no las recibe nunca. La base impone los topes (400 formas, 256 KB, 4 KB de
  filtros, 4 096 px) y que el resultado y el original sean del mismo mundo.
- **Tope de edición: 4 096 px de lado.** Un mapa de 8 000 px con filtros costaría cientos de MB de memoria. Si la imagen es más
  grande (o no tiene medidas), el botón «Editar imagen» queda apagado con el aviso «demasiado grande para el editor» y la ruta
  no la abre. No se achica porque eso movería los pines.
- **Sin borradores.** La sesión es abrir → editar → «Aplicar» o salir. Salir descarta (con aviso si hay cambios: `beforeunload`
  y confirmación en «Cancelar»). Navegar con enlaces internos descarta sin aviso (aceptado).
- **El borrador borra formas, no píxeles.** Arrastrarlo sobre una anotación la elimina (todo el gesto es un solo paso de
  deshacer). No hay seleccionar, mover ni redimensionar formas: se deshace o se borra y se vuelve a dibujar. Los filtros
  afectan solo a la foto, no a las anotaciones.
- **Las anotaciones son datos.** Formas en coordenadas de la imagen, validadas con Zod en el navegador y otra vez en el
  servidor (`parseDoc`), que además **recorta** las coordenadas a la imagen y **redondea a 1 decimal**. El texto se dibuja
  siempre como texto de Konva, nunca como HTML. Tope de tamaño total: **240 000 bytes** medidos como los mediría la base
  (`jsonb::text`, con el espacio tras `,` y `:`), un poco debajo del `check` de 262 144 de la tabla; así un documento enorme
  da un mensaje claro **antes** de subir el archivo y no un error de la base después de subirlo.
- **Patrón de `Activity`.** Next oculta las pantallas sin destruirlas y los widgets imperativos (Konva) se destruyen al
  ocultarse. Como en `MapCanvas`, la parte con estado del editor se remonta con un `key` nuevo desde la limpieza de un
  `useLayoutEffect`: cada visita nace de cero (por eso reabrir el mismo editor tras aplicar y volver a la original no muestra
  un «Aplicando…» atascado). A cambio, ocultar el editor descarta lo que no se aplicó.
- **El mensaje «imagen nueva» (pending store) y la guarda `fromAssetId`.** El editor de bloques guarda su estado una sola vez
  desde el servidor, así que no se enteraría de que la acción ya cambió el bloque. Antes de volver a la página, el editor
  publica en un store de Zustand `{ assetId, fromAssetId, url… }`; `BlockEditor` lo toma cada vez que se muestra y parchea
  **solo el estado local** (sin encolar guardado, sin tocar el deshacer ni el estado «Autoguardado»; también reescribe las
  instantáneas de deshacer). `fromAssetId` es la guarda: el parche solo se aplica si el bloque sigue apuntando al archivo
  viejo, así que un aviso rancio no pisa nada. Se publica **siempre** el cambio de puntero, aunque falle pedir las URLs
  (si no, el siguiente autoguardado del pie de foto devolvería la imagen vieja al servidor); las URLs que falten se piden al
  volver a mostrarse.
- **Regla del disparador de bloques (`current_user = 'authenticated'`).** `blocks_audio_gm_only` ahora cubre `audio`,
  `map_embed` e `image` y solo frena las escrituras **del cliente** (PostgREST o `apply_block_ops`, que corren como el rol
  `authenticated`) de quien no es GM. Se mira `current_user` y no solo `auth.uid()` porque funciones `security definer` como
  `copy_item_page`, `take_catalog_item` o `build_participation_sheet` copian bloques del GM **en nombre de un jugador**: con
  la regla vieja, tomar un objeto de catálogo con una imagen, un audio o un mapa fallaba. Dos excepciones, para no romper
  el uso normal: (a) un **UPDATE que no cambia a qué archivo o mapa apunta** el bloque (la jugadora puede editar el pie de foto
  de una imagen copiada; `apply_block_ops` manda siempre todo el contenido y, si fallara, se perdería el guardado entero de su
  página); (b) un **INSERT que es la restauración idéntica** de una fila que ya existe (lo que hace «Deshacer» tras borrar ese
  bloque; lo comprueba un ayudante `security definer`, `block_restore_is_identical`, porque la RLS le oculta las filas
  borradas a la jugadora). Lo que se protege es el archivo, no el texto.
- **Los resultados se leen con las reglas de siempre.** No hay cláusula nueva en `can_read_asset`: la imagen aplicada la lee
  quien ya ve el bloque, el mapa o la capa que la usan. Un archivo editado que nada referencia solo lo lee el GM. Para el
  mapa y la capa, el tamaño en píxeles no cambia, así que los pines no se mueven.
- **Archivos nuevos con `kind`.** Un resultado de bloque se registra como `kind = 'image'` y el de la base o una capa de mapa
  como `kind = 'map'` (la subida directa de la F8b ahora recibe el `kind`, `map` por defecto).
- **Conflictos.** `applyImageEdit` comprueba que el destino siga apuntando a la imagen que se abrió (si no, «cambió mientras
  editabas»), que el archivo nuevo exista con las mismas medidas, y cada update usa `.select("id")`: 0 filas es fallo
  (lección de la 8b). Si el cambio de puntero falla se borra la fila de `image_edits` recién creada.

## Qué probar a mano (local, Vercel y móvil)

1. Como GM, abrí una página con un bloque de imagen guardado y pulsá **«Editar imagen»**: se abre la pantalla del editor con la
   foto encajada, barra de herramientas arriba y panel de filtros a la derecha. «Aplicar» está apagado hasta que cambies algo.
2. Dibujá un trazo con el pincel, activá **Sepia** y pulsá **«Aplicar»**: volvés a la página sin recargar y el bloque muestra
   la imagen nueva con las **mismas medidas** (por ejemplo 1200×800) y el trazo y el sepia a la vista.
3. Escribí un pie de foto, esperá «Autoguardado» y **recargá**: sigue la imagen editada y el pie. (Es la prueba de que el
   mensaje «imagen nueva» no se perdió.)
4. Volvé a **«Editar imagen»**: el sepia sigue activo y el trazo está dibujado (las ediciones se recuerdan). Probá el borrador,
   deshacer y rehacer.
5. En el bloque (o en el editor) pulsá **«Volver a la original»** y confirmá: el bloque muestra otra vez la foto original y
   el botón desaparece; el pie de foto se conserva.
6. **Mapa:** en un mapa con pines, Editar → Ajustes → **«Editar imagen base»**, aplicá blanco y negro. La base cambia, las
   medidas no, y los pines siguen en el mismo lugar de la imagen. Lo mismo con una **capa** desde la pestaña Capas (cambia solo
   el archivo de esa capa; una capa translúcida conserva su transparencia).
7. Entrá como **Ana** (jugadora): ve la imagen nueva en la página revelada, **no** ve «Editar imagen» ni «Volver a la original», y
   la dirección del editor (`/w/eldoria/imagen/<id>/editar?para=…`) le muestra «Página no encontrada». Bruno, igual.
8. **«Descargar»** baja un archivo `.webp` con lo que se ve (foto con filtros y anotaciones).
9. **Móvil o ventana angosta (debajo de `md`):** el editor no se carga y dice **«El editor es para escritorio»**.
10. **Solo en Vercel / Android:** abrí el editor con una imagen de ~4 000 px de lado en un Android (memoria y fluidez; los
    filtros corren en el hilo principal y pueden sentirse lentos con los deslizadores), y comprobá que «Aplicar» termina y que
    una imagen de más de 4 096 px muestra el aviso «demasiado grande para el editor».
11. **Almacenamiento:** cada «Aplicar» suma un archivo (entre 0,3 y 1,5 MB) y no se borra el anterior. Mirá el uso en Supabase
    (Storage) si editás mucho: el plan gratuito tiene ≈ 1 GB.

## Pruebas

- **Vitest** (`src/lib/image-edit`, `src/components/image-editor`, `src/server/queries|actions|storage` del editor,
  `src/components/editor`): límites del esquema (401 formas, pincel largo, colores, `NaN`, tamaño total), historial (tope de
  50), plan de filtros y tinte, geometría del borrador, tamaños de exportación, destinos y rutas de vuelta (`volver`
  relativa del mismo mundo), el mensaje pendiente y su guarda, las acciones con mocks (no GM, destino cambiado, 0 filas,
  compensación), el orden de los pasos de «Aplicar» y las vistas puras de barra, filtros y pantalla. Konva no se prueba en
  Vitest (no hay canvas): se verificó a mano en un navegador real y con Playwright.
- **pgTAP** (`image_edits`, `image_blocks_gm_only`, `image_edit_assets`, y los de audio y `map_embed`): solo el GM lee y
  escribe `image_edits`, mundo ajeno, raíz simétrica, topes, cascada al borrar el archivo; el disparador de los tres tipos de
  bloque (insertar, convertir, cambiar el archivo, editar el pie, deshacer un borrado, copias de catálogo hechas por
  jugadores); y quién lee el archivo resultado (por el bloque, la base o la capa visibles, y nadie más).
- **e2e** (`e2e/image-editor.spec.ts`, 6 pruebas): el GM dibuja y aplica sepia, reabre, descarga y vuelve a la original;
  escribir el pie tras aplicar (y recargar) no devuelve la imagen vieja; editar una capa cambia solo ese archivo; aplicar un
  filtro a la base no mueve los pines; Ana ve la imagen nueva sin el botón y ni ella ni Bruno abren el editor; y el
  **canario**: una anotación oculta del GM (`CANARIO-anotacion-oculta`, en una `image_edits` sembrada con una imagen y un
  bloque ocultos, ids `e1d00000-0000-4000-8000-000000000f96..f98` y `…b91`) nunca llega a Ana ni a Bruno.

## Lo que queda para más adelante

- **Archivos huérfanos y panel de uso.** Cada «Aplicar» deja el archivo anterior, y si `applyImageEdit` falla después de
  confirmar la subida queda un archivo sin referencia (solo lo lee el GM). Falta limpiarlos y mostrar el uso de Storage.
- **Reintentar «imagen no disponible».** Si no se pueden pedir las URLs de la imagen nueva, el bloque queda en «no disponible»
  hasta volver a mostrarse (se reintenta una vez por vista); no hay botón de reintento.
- **Salida sin aviso por enlaces internos** (solo hay `beforeunload` y la confirmación de «Cancelar»); el editor queda
  interactivo mientras aplica; no se avisa cuando la exportación pesa entre 10 y 30 MB.
- **Pie de foto durante «Volver a la original»:** queda de solo lectura ese instante (~1 s); y las notas de ficha del GM no
  ofrecen «Volver a la original» para ediciones hechas antes de abrir la página (sí para las de la sesión actual).
- **Leaflet tras volver:** al regresar a un mapa sin recargar, la vista queda más alejada. Es de la F8b (`MapCanvas`) y se
  reproduce sin pasar por el editor; los pines conservan sus coordenadas.
- **Cobertura:** el helper `typeCaption` del e2e podría ser frágil con la red lenta; falta un pgTAP de «restaurar» sobre otra
  página; el oráculo del ayudante `block_restore_is_identical` (¿existe una fila así?) es teórico (solo en mundos propios).
- **Condiciones de carrera menores:** el cambio de puntero de un bloque no tiene guarda optimista (`apply_block_ops` no puede
  condicionar sobre el `asset_id` viejo; solo un GM, solo con dos pestañas). Dos «Aplicar» simultáneos de un mapa o una capa
  sí caen en 0 filas y dan «cambió mientras editabas».
- **QUESTIONS M-05 y M-06 siguen valiendo:** «Ver como…» no aplica a los mapas; lo mismo para sus imágenes editadas.
- **La caché del service worker** (`wiki-audio-v1`, 50 entradas) sigue compartida entre audios y mapas; la ruta `imagen` no se
  guarda en el worker.
- **Fuera de la F9a:** capas de anotaciones **vivas** en mapas (`map_layers.kind = 'annotations'` sigue reservado); retratos,
  propiedades de imagen, galerías y la Infobox; recortar, rotar o mover formas; edición desde el móvil; borradores guardados.
  La niebla de guerra es la **9b**.
