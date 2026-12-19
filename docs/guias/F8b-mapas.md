# Guía F8b — Mapas (capas, pines, mapas anidados y bloque de mapa)

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo (ROADMAP F8, segunda mitad): que el GM suba la imagen de un mapa, ponga pines que lleven a páginas u otros
> mapas, sume capas y decida qué ve cada jugador. La spec y el plan están en
> `docs/superpowers/specs/2026-11-09-f8b-mapas-design.md` y `docs/superpowers/plans/2026-11-09-f8b-mapas.md`.

## Qué hay

| Qué | Dónde |
|---|---|
| **Piezas puras** — límites, íconos y colores de pin, coordenadas, HTML escapado del pin, enmascarado | `src/lib/maps/limits.ts`, `pins.ts`, `types.ts`, `viewer.ts`, `editor.ts`, `upload.ts` |
| **Esquemas** de mapa, capa y pin (zod) | `src/lib/maps/schema.ts` |
| **Tablas y visibilidad en cadena** — `maps`, `map_layers`, `map_pins`, disparadores `eff_*`, función `map_visibility_info` | `supabase/migrations/20261119120000_maps.sql` |
| **Lectura de archivos, bucket a 30 MiB y expansiones** | `…120100_maps_assets.sql` (`can_read_asset` con dos cláusulas más) |
| **Bloque `map_embed` solo del GM** | `…120200_map_embed_gm_only.sql` |
| **Subida directa de imágenes** (permiso, confirmación, URL firmada) | `src/server/storage/map-images.ts`, `src/server/actions/map-images.ts`, `src/components/maps/use-map-upload.ts` |
| **Ruta estable** `/w/<slug>/mapa/<assetId>` (302 a la URL firmada; `?t=thumb` = miniatura) | `src/app/w/[worldSlug]/mapa/[assetId]/route.ts` |
| **Consultas** con enmascarado de pines y **acciones** del GM | `src/server/queries/maps.ts`, `src/server/actions/maps.ts` |
| **Visor Leaflet** (solo cliente) y panel de capas | `src/components/maps/map-viewer.tsx`, `map-canvas.tsx`, `layer-panel.tsx`, `pin-icons.tsx` |
| **Pantallas** — lista, mapa, alta con subida | `src/app/w/[worldSlug]/mapas/`, `new-map-form.tsx`, `map-card.tsx` |
| **Modo edición** del GM | `map-screen.tsx`, `map-editor-panel.tsx`, `pin-form.tsx`, `layer-editor.tsx`, `map-settings.tsx` |
| **Bloque «Mapa»** | `src/components/maps/map-embed.tsx`, `block-view.tsx`, `block-editor.tsx` |
| **Service worker** (rutas y clave de caché aparte) | `public/sw.js`, `public/sw-routes.js` |

## Decisiones

- **El mapa es la raíz de la visibilidad.** Cadena: mapa ← capa ← pin; un pin sin capa hereda del mapa. Todo nace oculto
  (`gm`). Solo el mapa puede ser de una **expansión**: si la expansión no está activa en la partida, el mapa (y todo lo suyo)
  no se ve. Las columnas de visibilidad no se pueden leer desde el navegador; el GM las ve con la función `map_visibility_info`.
- **Coordenadas en píxeles de la imagen** (`x` a la derecha, `y` hacia abajo). La base comprueba que cada pin caiga dentro del
  mapa, aunque el navegador mande otra cosa. Imagen de hasta 8 000 px y 30 MB; 12 capas y 300 pines por mapa.
- **Pin enmascarado en el servidor.** Un pin hacia una página o mapa que quien mira no ve (oculto, en la papelera, de otro
  mundo) llega como un «???» gris con el ícono genérico, sin nombre, sin id y sin enlace. El ícono de la página tampoco se envía.
- **Los enlaces de los pines no recargan la página.** Los clics van por el router de Next (si no, se cortaría el audio de la
  F8a). Los pines de página reutilizan las vistas previas de las menciones (`data-mention-id`); el texto del GM se escapa
  siempre antes de dibujarse.
- **Subida directa, igual que el audio.** El registro del archivo va primero y después se comprueba el objeto; si algo falla,
  la fila queda en la papelera y se borran los objetos. La miniatura (480 px) es opcional y va aparte en la caché del worker.
- **Pines de una capa apagada se ocultan con ella.** Cada persona prende y apaga las capas por su cuenta (no se guarda).
- **Modo edición solo en escritorio.** Clic en el mapa pone un pin, los pines se arrastran sin navegar, borrar mapa pide
  escribir el nombre. Borrar una capa borra sus pines.
- **Bloque «Mapa»:** solo el GM lo inserta (disparador en la base, el mismo del audio); un mapa que el lector no ve dice
  «Mapa no disponible» sin revelar nada.

## Qué probar a mano (local y en Vercel)

1. Como GM, entrá a **Mapas** → nombre + imagen → «Crear»: aparece la pantalla del mapa encajado, con zoom limitado.
2. «Editar» → clic en el mapa: nace un pin; cambiale ícono y color, enlazalo a una página y a otro mapa; arrastralo (no navega).
3. Subí una capa, bajale la opacidad, subila/bajala de orden, apagala y prendela.
4. Dejá el mapa en **Todos** (o «Revelar a…» una partida) y entrá como Ana: ve solo lo revelado; un pin hacia una página
   oculta sale «???».
5. Pasá el ratón por un pin de página (vista previa) y hacé clic: abre la página **sin recargar** (si hay audio sonando, sigue).
6. En una página nueva escribí `/mapa`, elegí un mapa: se ve el visor y «Abrir mapa» lleva a la pantalla completa.
7. **Solo en Vercel/móvil:** un mapa de 8 000 px en un teléfono (memoria y fluidez), Safari/iOS y Chrome de Android, y en
   DevTools → Application → Cache Storage `wiki-audio-v1` con la imagen una sola vez (la miniatura aparte).

## Pruebas

- **Vitest** (`src/lib/maps`, `src/server/queries|actions|storage` de mapas, la ruta, `src/components/maps`): límites, escape
  de HTML, enmascarado, esquemas, acciones (incluida la que no cambia filas), subida, clave de caché del worker, formularios.
- **pgTAP** (`maps.test.sql`, `maps_assets.test.sql`, `map_embed_blocks.test.sql`): quién lee qué en la cadena (mapa, capa,
  pin, sin capa, personalizado), cascadas, expansiones, entrada a una partida, límites, pin dentro de la imagen, pin con capa
  de otro mapa, archivos de otro mundo y que un jugador no escribe.
- **e2e** (`e2e/maps.spec.ts`): el GM crea y edita, Ana ve lo revelado, vista previa y clic sin recarga, mapa anidado con
  «volver», arrastre sin navegar, bloque en página, service worker y el **canario**: un mapa, una capa y un pin ocultos
  («CANARIO-mapa-oculto», ids `e1d00000-0000-4000-8000-000000000e90..e92`) nunca llegan a Ana ni a Bruno.

## Lo que queda para más adelante

- **«Ver como…»** no aplica a los mapas (el GM los ve todos); un pin del GM hacia una página en la papelera muestra su título
  (QUESTIONS M-05 y M-06).
- Limpiar **archivos huérfanos** (capas o bases reemplazadas, subidas cortadas) y el panel de uso de almacenamiento.
- La caché del worker (`wiki-audio-v1`, 50 entradas) es compartida entre audios y mapas: un tope por tipo evitaría que las
  imágenes desalojen audios. La miniatura sin `thumb_path` se guarda duplicada; `getMapImageUrls` firma las dos URLs aunque
  se pida una; `MapData.expansionId` llega al navegador sin usarse; «Volver a …» carga el mapa de origen completo.
- Edición con la ventana por debajo de `md` sigue activa; subir/bajar capas seguidas puede usar el orden viejo unos
  instantes; quitar el destino de un pin de página deja el ícono «ícono de la página».
- Cobertura: pgTAP de mover un pin entre capas, e2e del selector del bloque y del menú «/» para jugadores, esperas más
  robustas en algunos e2e.
- Pines personales de jugadores (M-04, F12), niebla de guerra y capas de anotaciones (F9).
