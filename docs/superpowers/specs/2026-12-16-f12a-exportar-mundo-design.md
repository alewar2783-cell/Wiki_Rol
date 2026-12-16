# F12a — Exportar el mundo completo (diseño)

Primera entrega de la F12 («Pulido y extras»). Requisito: NFR-07 (y prepara BAK-03). La F12 es continua: se entrega de a pedazos chicos (ver «Orden de la F12»).

## Para qué

Hoy, si el proyecto de Supabase se rompe o se pierde, el único respaldo es el volcado diario cifrado de toda la base. No hay forma de sacar **un mundo** en un formato que se pueda leer y guardar. El GM quiere un botón que baje a su PC un `.zip` con todo lo de ese mundo, para tener una copia propia, poder leerla sin la Wiki y, más adelante, restaurarla.

## Objetivos

- Botón **«Exportar mundo»** (solo el GM) en los ajustes del mundo.
- El `.zip` lleva: datos crudos en JSON (una tabla por archivo), todos los archivos del mundo (imágenes, audios, mapas) y cada página como `.md` legible en carpetas que copian el árbol.
- Barra de progreso y botón «Cancelar». Sin límite de tamaño por el servidor.
- Costo cero: nada de servicios nuevos ni pagos.

## Fuera de alcance (decididos por la usuaria)

- **Restaurar/importar** un mundo desde el ZIP (queda para una entrega posterior; por eso el JSON crudo conserva los IDs y un `manifest.json` con versión).
- CSV de colecciones (DB-12): entrega aparte.
- Guía de restauración BAK-03: entrega aparte.
- Que un jugador exporte lo que ve.
- Incluir el historial de auditoría (`audit_log`, `change_batches`) y la papelera (filas con `deleted_at`).
- Incluir datos personales de otros usuarios (correos, ids de login).

## Anti-objetivos

- Que el servidor arme el ZIP o devuelva archivos pesados (Vercel gratis corta a ~4,5 MB por respuesta y por tiempo).
- Tocar `maps` o `map_fog`: solo se **leen**; nunca se escribe.
- Dejar una tabla nueva fuera de la exportación sin que nadie se entere (ver Pruebas).

## Enfoques

1. **Armado en el navegador** (elegido por la usuaria). El servidor entrega JSON por partes y URLs firmadas; el navegador baja todo y arma el ZIP con `fflate`. Gratis, sin tope del servidor. Costo: hay que dejar la pestaña abierta y la memoria del navegador limita mundos enormes.
2. Solo datos, sin archivos. Más simple, pero un respaldo sin imágenes queda a medias. Descartado.
3. ZIPs por tandas armados en el servidor. Choca con el tiempo máximo de Vercel gratis y es más complejo. Descartado.

## Diseño

**Quién y cómo lee.** Todo corre con la sesión del GM, así que las reglas de RLS que ya existen siguen mandando. Dos Server Actions, ambas rechazan a quien no sea GM del mundo:

- `exportWorldChunk(worldId, table, cursor)`: devuelve hasta N filas (por ejemplo 1 000) de una tabla del mundo ordenadas por `id`, y el cursor siguiente. Solo acepta tablas de una **lista blanca** en código (`export-tables.ts`), cada una con cómo se filtra por mundo (directo con `world_id` o por su padre) y qué columnas se omiten.
- `exportWorldFileUrls(worldId, assetIds)`: firma por lote las URLs de los archivos (`assets.storage_path`; solo el original, sin miniaturas). Las URLs vencen en pocos minutos y se piden por tandas.

**Qué se omite.** Auditoría y papelera (filas con `deleted_at`). De `profiles`/miembros solo `id` interno de la wiki, nombre visible y rol (nada de email ni ids de login). Secretos y tokens nunca (invitaciones: sin el código).

**El navegador** (`export-world.ts`, con `fflate` y sin servidor propio):

1. Pide el esquema (lista de tablas) y cuenta filas y bytes de archivos para mostrar «Este mundo pesa ≈ X MB» antes de empezar. Si la estimación pasa de ~1,5 GB avisa que puede fallar en el navegador y deja seguir.
2. Baja las tablas por partes y las agrega al ZIP como `datos/<tabla>.json`.
3. Baja los archivos de a pocos a la vez (4 en paralelo) como `archivos/<asset_id>.<ext>`; si uno falla lo reintenta una vez y, si sigue fallando, sigue y lo anota en el informe.
4. Arma `paginas/<ruta del árbol>/<Título>.md` por cada página (ver abajo).
5. Escribe `manifest.json` (versión del formato, fecha, mundo, conteos por tabla, archivos que faltaron) y `LEEME.txt` (qué es cada carpeta y que **contiene secretos sin revelar**).
6. Descarga el `.zip` con el nombre `mundo-<slug>-<fecha>.zip`.

**Páginas en Markdown.** Frontmatter con título, colección, visibilidad y las propiedades de la Infobox; cuerpo con los bloques: texto, títulos, listas y citas se convierten; menciones y enlaces como `[[Título]]`; imagen, audio y mapa como enlace relativo al archivo en `archivos/` o una línea `> [Mapa: nombre]`; bloques sin equivalente (mazmorra, línea de tiempo, etc.) como una línea `> [Bloque <tipo>: ver datos/blocks.json]`. Nombres de archivo sin caracteres prohibidos y sin repetirse (se agrega el id corto si chocan). Es una vista de lectura; la fuente de verdad para restaurar es el JSON.

**Pantalla.** En los ajustes del mundo, sección «Respaldo»: texto que explica qué baja, el botón, la estimación de tamaño, la barra con la etapa actual («Tablas 12/70», «Archivos 40/310»), «Cancelar» y, al terminar, un resumen con lo que no se pudo bajar. El botón no aparece para jugadores y la acción lo rechaza igual.

## Pruebas

- Vitest: conversor bloque→Markdown (cada tipo), nombres de archivo seguros y sin choques, construcción del `manifest`, reintentos y cancelación con un `fetch` simulado.
- **Test guardián:** lee todas las tablas con `world_id` (o cuyo padre lo tiene) del esquema local y falla si alguna no está ni en la lista de exportadas ni en la de excluidas expresamente. Así una tabla futura no se olvida.
- pgTAP/Vitest de permisos: un jugador y un GM de otro mundo reciben rechazo en ambas acciones; las columnas omitidas no viajan.
- e2e: el GM exporta el mundo demo, se abre el ZIP y se comprueba que están `manifest.json`, una tabla, un archivo y una página `.md`; el jugador no ve el botón.
- A mano (guía «Qué probar»): exportar con archivos reales, abrir las páginas en Obsidian.

## Calls míos (para corregir)

- Lista blanca explícita en vez de recorrer el esquema: más segura (nada sale por accidente) y el test guardián cubre el olvido.
- Archivos: solo originales, sin miniaturas (se regeneran).
- Lote de 1 000 filas y 4 descargas en paralelo: valores iniciales, ajustables.
- Biblioteca `fflate` (pequeña, gratis, MIT) para el ZIP.
- Sin migración de base: todo usa tablas y Storage ya existentes. Si el plan descubre que falta una función de lectura, se agrega entonces.

## Orden de la F12 (acordado)

1. **F12a Exportar mundo** (esta entrega).
2. Después, a decidir con la usuaria en brainstormings propios, en este orden provisorio: CSV (DB-12) y guía de restauración → B «Cómodo de usar» (PWA, rendimiento, accesibilidad) → C «Contenido listo» (plantillas, presets, importador de Obsidian) → D «Extras de juego», de a uno según lo que se use en las partidas.
