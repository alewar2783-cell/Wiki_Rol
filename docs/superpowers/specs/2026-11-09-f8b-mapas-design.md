# F8b — Mapas (capas, pines, mapas anidados y bloque de mapa)

Fecha: 2026-11-09. Estado: implementada (PR 53, 2026-11-10).

Segunda mitad de la F8 (la primera, 8a Audio, está en la guía `docs/guias/F8a-audio.md`). Reutiliza de 8a la subida directa a
Storage, el service worker y el patrón de reglas de lectura de archivos.

## Objetivo

Que el GM suba mapas (mundo, región, mazmorra…), los llene de **pines** que enlazan a páginas o a otros mapas, los
organice en **capas** que se prenden y apagan, y los incruste en cualquier página; y que cada jugador vea **solo lo que
le revelaron**, sin que ningún nombre o archivo secreto viaje al navegador. Requisitos: MAP-01..06. **Queda fuera** la niebla
de guerra (`map_fog`, F9), las capas de anotaciones (F9, Konva) y los pines personales de jugadores (M-04, F12).

## Decisiones tomadas (con el usuario, 2026-11-09)

- **Dónde viven:** una sección **«Mapas»** en el menú del mundo (lista + una pantalla por mapa) **y** un bloque «Mapa»
  para incrustarlos en páginas.
- **Pines:** un ícono de una **lista corta** (unos 20) más un **color** de una paleta. Si el pin enlaza a una página cuyo
  ícono (F7) es un emoji, se puede elegir «ícono de la página».
- **Expansiones:** un mapa puede ser de una expansión y solo existe en las partidas donde está activa (EXP-02/04).
- **Capas para jugadores:** cada jugador prende y apaga las capas que ve, solo para él (no se guarda en el mundo).
- **Página asociada:** el encabezado del mapa muestra un enlace «Página: …» si esa página es visible. No se incrusta sola.
- **Tamaño (M-03, por defecto):** hasta **8 000 px** de lado y unos 10 MB en WebP, **sin teselado**; tope **30 MB** por archivo.

## Decisiones técnicas (mías, a revisar)

- **Un mapa es raíz de visibilidad** (como una página, S-01); **capa ← mapa** y **pin ← capa** (o ← mapa si no tiene capa).
  Todo contenido nuevo del GM nace **oculto**. Se reutilizan `combine_visibility`, `expand_audiences`,
  `audiences_belong_to_world` y los disparadores de cascada de la Infobox.
- **Expansión solo en `maps`:** las capas y los pines la heredan por la cadena (el DATA_MODEL la listaba en las tres
  tablas; se corrige). Se reutiliza `limit_to_expansion` y `refresh_expansion`.
- **Borrado definitivo con confirmación** (mapa, capa, pin): no hay papelera de mapas. Los archivos quedan en Storage; la
  limpieza de huérfanos es un pendiente conocido (igual que en 8a).
- **Coordenadas:** píxeles de la imagen base, `x` hacia la derecha e `y` hacia abajo, dentro de `[0,width]×[0,height]`.
- **Leaflet** (`CRS.Simple`) con **react-leaflet**, cargado solo en el navegador (`next/dynamic`, `ssr: false`). Los
  pines son `divIcon` (HTML), no los marcadores de imagen de Leaflet. Versiones exactas en el plan.
- **El pin es un enlace `<a data-mention-id>`:** así la tarjeta de vista previa de las menciones (`MentionPreview`, que ya
  vive en el layout del mundo) funciona al pasar el ratón y la navegación del clic es la de siempre.
- **Edición pensada para escritorio:** en el móvil el mapa se ve, se navega y se abren los pines, pero no se edita.

## Modelo de datos

Migraciones aparte de las de 8a. Las tres tablas llevan `world_id`, claves foráneas compuestas `(id, world_id)` y auditoría
(`audit_row`), como el resto.

**`maps`** — `id`, `world_id`, `name` (1–120), `page_id` (opcional, a `pages`; `on delete set null`), `base_asset_id`
(a `assets`, del mismo mundo), `width`, `height` (enteros > 0, ≤ 8 000), `expansion_id` (opcional),
`visibility`, `visible_to`, `eff_visibility`, `eff_visible_to`, `eff_owner_user_id`, `created_at`, `updated_at`.

**`map_layers`** — `id`, `world_id`, `map_id`, `name` (1–60), `kind` (`'image'`; F9 suma `'annotations'`), `asset_id`
(del mismo mundo), `position` (texto fraccionario, `collate "C"`, orden de apilado), `opacity` (0–1, por defecto 1),
visibilidad (las mismas cinco columnas), fechas.

**`map_pins`** — `id`, `world_id`, `map_id`, `layer_id` (opcional, de ese mismo mapa), `x`, `y`, `label` (≤ 80), `icon`
(una de la lista o `'page'`), `color` (una clave de la paleta), `target_page_id` y `target_map_id` (opcionales, solo uno a la
vez; `on delete set null`), visibilidad, fechas.

**Reglas en la base:** `width`/`height` coinciden con la imagen base; un pin cae dentro del mapa (disparador, porque depende
de `maps`); máximo **12 capas** y **300 pines** por mapa; un pin y su capa son del mismo mapa; el destino es del mismo
mundo. Las columnas de visibilidad efectiva no las lee la aplicación (permisos por columna, como la Infobox).

**Cálculo de la visibilidad efectiva:** `maps` ← (nada) ∩ expansión; `map_layers` ← mapa; `map_pins` ← capa, o mapa si no
tiene capa. Cascadas: cambiar un mapa recalcula sus capas y pines; cambiar una capa, sus pines. Entrar o salir de una
partida (`participations`) y activar o desactivar una expansión recalculan lo revelado a esas audiencias, como en la
Infobox (`refresh_expansion` se amplía para incluir los mapas).

## Permisos

- **Lectura (RLS):** `maps`, `map_layers` y `map_pins` se leen con `can_see` sobre la visibilidad **efectiva**. El GM lee
  todo en su mundo.
- **Escritura:** solo el GM del mundo (políticas y permisos por columna).
- **Archivos:** `can_read_asset` suma dos reglas, ambas del **mismo mundo** y con `can_see`: la imagen base de un mapa
  visible y la imagen de una capa visible. La miniatura sale del mismo asset. Cobertura pgTAP.
- **Pin hacia una página o mapa oculto (S-06 / F-19):** el servidor deja pasar el pin pero **enmascara** su contenido: la
  etiqueta pasa a «???», sin `target`, sin enlace, sin `data-mention-id` y sin ícono de la página. El nombre real nunca sale
  del servidor. Si el pin ya es secreto, ni siquiera llega (RLS).
- **Páginas ocultas no aparecen en mapas (PERM-03)**: un pin solo muestra el título de la página destino si esa página es
  visible para quien mira (se consulta bajo RLS).

## Imágenes y entrega

- **Subida:** el navegador achica el mapa a **8 000 px** como máximo y lo codifica a **WebP** (conserva la transparencia de las
  capas); si pesa más de 10 MB baja la calidad hasta que entre; rechaza lo que siga pasando de **30 MB**. Genera una
  miniatura de 480 px para la lista. Sube **directo a Storage** con URLs firmadas de subida (una para la imagen y otra para
  la miniatura), igual que en 8a, y una acción del servidor lee tamaño y tipo reales antes de registrar el asset
  (`kind = 'map'`, con `width` y `height`). El bucket `world-assets` sube a **30 MiB**.
- **Ruta estable** `/w/<mundo>/mapa/<assetId>` (con `?t=thumb`), como la de imágenes y la de audio: 302 a la URL firmada,
  404 si `can_read_asset` no deja.
- **Service worker:** la expresión de rutas de `public/sw.js` suma `mapa`: cada imagen de mapa o capa se baja una vez por
  dispositivo, siempre con el permiso verificado antes de servirla.

## Pantallas

- **Lista** `/w/<mundo>/mapas`: tarjetas con miniatura y nombre; el GM ve además los ocultos (con su insignia de
  visibilidad) y el botón «Nuevo mapa» (nombre + archivo).
- **Mapa** `/w/<mundo>/mapas/<mapId>`: Leaflet a pantalla completa del contenido. Zoom con rueda, pellizco y botones;
  arrastrar para desplazar; empieza encajado en pantalla; no se puede alejar más que el encaje ni salirse mucho de los
  bordes. Encabezado con el nombre, el enlace «Página: …» y, si se llegó desde otro mapa, «← volver a …».
  Panel de **capas** con una casilla por capa visible (solo local).
- **Pines:** ícono + color con etiqueta. Pasar el ratón sobre un pin que enlaza a una página abre la tarjeta de vista previa
  de las menciones; sobre uno que enlaza a un mapa, un recuadro con su nombre. El clic abre la página o el mapa (con
  `?desde=<mapId>`). Un pin enmascarado es un «???» gris que no hace nada.
- **Modo edición (solo GM, escritorio):** botón «Editar». Clic en el mapa = nuevo pin; arrastrar = mover; panel lateral con
  etiqueta, ícono (lista + «ícono de la página»), color, destino (buscador de páginas del mundo o lista de mapas), capa y
  visibilidad (el mismo selector de audiencias del resto de la app); borrar con confirmación. Panel de capas con alta
  (subir imagen), nombre, opacidad, orden, visibilidad y borrado. Ajustes del mapa: nombre, página asociada, expansión,
  visibilidad, reemplazar imagen base y borrar el mapa.
- **Bloque `map_embed`** (`{ map_id }`; menú «/» → «Mapa»): el GM elige un mapa de una lista; la página lo dibuja en solo
  lectura (alto fijo de 360 px, encajado) con el botón «Abrir mapa». Si el mapa no es visible para quien mira, se muestra «Mapa
  no disponible». Los jugadores no insertan este bloque (como el de imagen y el de audio).
- **Menú del mundo:** entrada «Mapas» (visible para todos; el contenido lo filtra RLS).

## Textos nuevos

`src/i18n/es.ts`: sección `maps` (lista, pantalla, edición, errores de subida y de límites, `???`, «Mapa no disponible») y
el nombre del bloque en el catálogo.

## Pruebas

- **Vitest:** geometría (`fitBounds`, límites, clamp de un pin), lista de íconos y colores, enmascarado de pines, tamaños y
  calidad de la imagen, acciones del servidor (con mocks), esquema del bloque `map_embed`, vistas puras de lista y panel.
- **pgTAP:** cadena mapa ← capa ← pin con audiencias; pin hacia página oculta; expansiones (mapa de una expansión inactiva
  no existe); `can_read_asset` para base y capas (incluido otro mundo y capa oculta); escritura solo del GM; límites y pin
  fuera del mapa; cascadas al entrar o salir de una partida.
- **e2e:** el GM crea un mapa con una imagen generada en la prueba, pone un pin que enlaza a una página y otro a otro mapa,
  sube una capa, revela algo a la partida; Ana ve solo lo revelado, prende y apaga una capa, ve «???» en un pin hacia una
  página oculta y la tarjeta de vista previa en uno visible; el bloque «Mapa» en una página; el service worker guarda la
  imagen (una sola descarga).
- **Canario:** el seed suma un mapa oculto y un pin oculto con textos «CANARIO-…» y una capa oculta; Ana y Bruno nunca los
  reciben, pedir sus archivos da 404, y el recorrido del canario de Ana incluye «Mapas».

## Documentación

ROADMAP («Hecho 8b»), DATA_MODEL §3.9 (columnas reales, expansión solo en `maps`), PERMISSIONS (§3.5 y §6), DESIGN (mapa y
pines), STRUCTURE (rutas y carpetas), SPECS §9.2 si cambia el canario, y una guía `docs/guias/F8b-mapas.md`.

## Límites y fuera de esta fase

- Niebla de guerra y editor de imágenes (F9); capas de anotaciones y dibujo (F9); pines y notas personales de jugadores
  (F12); teselado de imágenes enormes; medir distancias o escalas; rutas dibujadas entre pines.
- Panel de uso de almacenamiento y limpieza de archivos huérfanos (pendientes de 8a).
- Editar mapas desde el móvil.

## Riesgos

- **Cadena de visibilidad con tres niveles y expansiones:** es lo más fácil de equivocar; por eso la cobertura pgTAP es
  amplia y el canario suma un mapa, una capa y un pin ocultos.
- **Leaflet y React 19 / Cache Components:** se carga solo en el navegador; si `react-leaflet` no soporta la versión de
  React del proyecto se usa Leaflet directo dentro de un componente propio (decisión en el plan, tras mirar las versiones).
- **Imágenes de 8 000 px en móviles:** pueden costar memoria; el encaje inicial y el límite de zoom lo suavizan, y se
  prueba a mano en un teléfono.
- **El pin como `<a>` dentro de Leaflet:** los clics de Leaflet y los de `MentionPreview` conviven (el segundo escucha en el
  documento); se prueba que arrastrar un pin en modo edición no navega.
