# Trabajar mi ficha con mi propia IA — diseño

> Estado: **aprobada por el usuario** (2026-12-19), con la revisión técnica del orquestador incorporada. No se construye nada con este documento.
> Origen: auditoría [2026-12-18](../../auditorias/2026-12-18-flujo-y-arquitectura.md), punto 4 (caminos B y C).

## Para qué

Casi todos los jugadores tienen hoy su ficha en Notion o en Google Docs (Obsidian es la excepción) y **van a dejar de usarlos**: la app es la única fuente, también para las notas (A-20). No hay sincronización con ninguno, en ningún sentido. La importación sirve sobre todo para la **mudanza inicial** (sin tipear campo por campo); reimportar sigue permitido, pero no es el uso habitual. Después, cada jugador sigue trabajando lo que ya está en la app con **su** IA (Gemini por API con cuota gratis, o Claude Code en local), no con una que pague la app. Que cada jugador use su IA es parte del núcleo (AI-09: la web no paga ninguna IA).

**No es:** un chat de IA dentro de la web, ni guardar claves de ninguna IA, ni que la IA toque la base.

## Lo que mostraron las fichas reales

Las fichas de Obsidian y de Notion (campaña Rolleandou) son la misma ficha: encabezado (nombre, raza, clase, nivel), vida y maná actuales, un estado (Cansancio), stats con números y texto (`2t`, `hasta nivel 7`, `0/?`), entrenamientos `actual/meta`, monedas, inventario en tabla y libros de hechizos. Cada jugador la arma distinta y los datos viven mezclados con el diseño. **El formato no puede copiar a ninguna de las dos**: la IA lee notas desordenadas y devuelve un formato fijo. Otras campañas tienen otros campos y el GM puede editar el molde, así que **el formato sale del molde de cada ficha, no de uno fijo**.

## Qué le falta a la app para dejar Obsidian y Notion

Comprobado en el código (2026-12-19); «importación» = lo que cubre la primera versión.

| Qué usan hoy | En la app hoy | Importación | Falta |
|---|---|---|---|
| Stats, recursos, estados, monedas, entrenamientos | Sí (molde y campos; `training` es actual/meta) | Sí, primera versión | Nada |
| Inventario | Sí (`sheet_items`: cantidad, tipo, rareza, usos, equipar, catálogo) | No en la primera versión; **PR 4** | Importarlo; es lo que más pedirían a la IA |
| Libros de hechizos e invocaciones | Sí: habilidades por categoría; invocaciones como mini-fichas | No en la primera versión; **PR 5** | Importarlos; sus categorías propias se crean por ficha |
| Notas libres | Sí: pestaña Notas (bloques) | Solo un bloque de texto | Traer páginas con estructura: no existe importador de bóveda (IMP-01, P2) |
| Diario de viaje | Sí (diarios por partida, secciones privadas o compartidas) | No | Pasar entradas viejas: nada lo cubre hoy |
| Lore (bestiario, personajes, mapas) | Sí: páginas, colecciones y mapas | No | Es del GM; lo cubriría IMP-01 |
| Imágenes (retrato, ilustraciones) | Sí: retrato y bloques de imagen | No | Subida en lote: hoy una por una, a mano |

## Qué escribe hoy un jugador (verificado en el código)

Sin escritura directa en tablas. Funciones `security definer` que exigen ficha propia y campo visible: `change_sheet_field` (valor; rechaza oculto o archivado), `add_sheet_field` (campo propio, `origin = 'player'`; no puede pisar una clave oculta), `delete_sheet_field` (solo los propios). Tipos de valor: number, dice, text, checkbox, resource, training (`current/target`), status. Las notas son bloques con la política `blocks_write_sheet_notes`. No existe «deshacer» para valores de ficha (las funciones de deshacer que hay son de páginas y de usos de habilidad). `slot` queda fuera: solo lo cambia el GM.

## Primera versión: archivo, IA, vista previa

**Recorrido.** Iniciar sesión → mundo → partida → personaje (con dos en la misma partida, se elige cuál) → Mi ficha → *Trabajar con mi IA*. El jugador conserva el control total de su ficha en la app; la importación es una vía más, nunca obligatoria:
1. **Descargar** un archivo `.json` con tres partes: instrucciones para la IA, el molde que el jugador ve (clave, nombre, tipo, forma del valor) y los valores actuales. Hay también *Copiar todo* para pegarlo en un chat.
2. El jugador lo trabaja en su IA con sus notas (lo habitual: adjuntar el archivo o pegar el texto en un chat de IA; con una carpeta de Obsidian, Claude Code puede leerla). La IA devuelve el mismo formato con `valores`, `nuevos` (datos fuera del molde) y `notas`.
3. **Importar** (subir o pegar). Se valida y se muestra la vista previa en tres listas: **Entra** (campos vacíos o iguales al valor por defecto), **Se pisa** (valor actual → nuevo, sin tildar), **No reconocido** (cada ítem con destino: campo propio, Notas o descartar).
4. Con varias fichas, el jugador elige cuál; el archivo lleva su `ficha_id` y solo entra en esa.
5. **Guardar** aplica todo en una sola operación, o nada. Queda un registro para **Deshacer importación**. La vista previa muestra el valor que **realmente quedaría** (`change_sheet_field` mezcla con el guardado y recorta `current` de los recursos al máximo); deshacer restaura el valor anterior **exacto**, sin pasar por esa mezcla, y si ese campo se ocultó o archivó después, se rechaza con un mensaje genérico, sin decir la causa.

**Formato** (`wikirol-ficha/1`). Respuesta de la IA: `{formato, ficha_id, valores: {clave: valor}, nuevos: [{nombre, tipo, valor}], notas: "texto"}`. Los valores usan la misma forma que ya valida `fieldValueSchema`. El esquema es estricto: campos desconocidos se rechazan. *Decisión del diseño*: JSON (no Markdown), porque se valida sin ambigüedad y cualquier IA lo produce; el jugador lee la vista previa de la app, no el archivo.

**Alcance.** Identidad, stats, recursos, estados, monedas, entrenamientos, trasfondo (texto). Objetos y habilidades se **adelantan** (decisión del usuario): van después de la pantalla (PR 3) y **antes del escalón MCP**, en los PR 4 a 7 (ver «Caso límite»).

## Reglas de seguridad

- **Dato dudoso.** Todo se valida dos veces: en el navegador (para la vista previa) y en la base (la que manda). Topes: archivo 200 KB, 300 valores, 50 campos nuevos por importación **y un máximo total de campos por ficha fijado por la función** (hoy no hay ninguno), texto 20 000 caracteres por campo, nombre 120, clave `^[a-z0-9_]{1,40}$`.
- **Solo la ficha propia.** **Claves de campos nuevos:** `add_sheet_field` agrega un sufijo al azar si la clave choca con un campo oculto o archivado, y eso le revelaría que hay algo ahí (con 50 campos por importación se podrían probar muchas claves). La importación **siempre** genera la clave con sufijo al azar, choque o no, y la vista previa no muestra diferencias; entra al canario. `add_sheet_field` ya se comporta así hoy: no se arregla acá. Los valores pasan por la misma lógica de `change_sheet_field` y `add_sheet_field` (se extrae a funciones internas compartidas, sin una tercera copia de la regla). Nunca se escribe visibilidad ni ocultamiento, ni campos del molde, ni a otras fichas.
- **La descarga no revela lo oculto.** Se arma con una **lista permitida** de propiedades por campo visible (clave, nombre, tipo, forma del valor y valor): nunca `formula` ni la `config` completa, porque una fórmula puede nombrar la clave de un campo oculto. No incluye el nombre ni la existencia de nada que el jugador no ve. Si la IA devuelve una clave oculta o inexistente, la respuesta es la misma: «No reconocido». Se prueba con un canario.
- **La IA no obedece texto.** Lo que viene en `notas` y en los textos se guarda como texto, nunca se interpreta.
- **Sin claves.** La app no guarda ni paga ninguna IA.

## Casos de error

JSON inválido o formato desconocido: se explica y no se guarda nada. `ficha_id` distinto del de esta ficha: se rechaza. Valor del tipo equivocado o fuera de tope: la línea **queda aparte** como «Para revisar», sin frenar el resto; el jugador la corrige ahí mismo, la pasa a Notas o la descarta. Lo que se guarda sigue siendo una sola operación, todo o nada, y las validaciones de la base no se aflojan: solo viajan a la base las líneas válidas. Campo archivado por el GM desde la descarga: «No reconocido». El valor actual cambió entre la vista previa y guardar: la base lo detecta, rechaza y se rehace la vista previa. Doble toque en Guardar: no duplica (un identificador por importación). Archivo demasiado grande: error antes de leer. Sin sesión o sin ser el dueño: 42501.

## Decisiones tomadas y propuestas

Tomadas por el usuario: formato para cualquier IA, MCP como escalón 2; soportar Gemini por API y Claude Code (local o MCP); empezar sin objetos ni habilidades; **dato fuera del molde: campo propio** (par nombre-valor corto) **o Notas** (párrafo), el jugador cambia o descarta; el molde lo edita el GM y la descarga sigue al molde.
También confirmadas: formato JSON · pisar solo si el jugador lo tilda · el GM no aprueba, lo ve en la auditoría que ya existe (aviso nuevo, para después) · se puede reimportar (la descarga trae los valores actuales) · imágenes a mano · deshacer por tandas: pila de las últimas 10, de la más nueva a la más vieja, cada una solo si nadie cambió esos campos después · **sin importar por link** (Notion y Obsidian exigirían claves o scraping; el camino automático es el archivo).

## Permisos

Sin permisos nuevos para el jugador: usa los de siempre. `sheet_imports` sin políticas ni permisos directos, solo funciones (`preview_sheet_import`, `import_sheet`, `undo_sheet_import`). Solo el dueño de la ficha. Quedan en `audit_log` (solo GM) por los disparadores existentes.

## Migración: sí

Tabla `sheet_imports` (ficha, usuario, origen `file`|`mcp`, valores anteriores, campos y bloques creados, `undone_at`) y las tres funciones. **Exportación del mundo** (`src/lib/export/tables.ts`, lista blanca vigilada por test): `sheet_imports` se **excluye** a propósito, porque es un registro técnico de deshacer (guarda valores anteriores) y no datos de la ficha; se conservan las últimas 10 tandas por ficha (ver «Caso límite»). Hay que correr `db push` antes de mergear el PR 2, con respaldo.

## Qué se prueba

Vitest del validador con fichas **inventadas** (nada de las fichas reales, que no entran al repo). pgTAP: dueño sí, compañero y otro jugador 42501, campo oculto ni sale ni se escribe, todo-o-nada con una línea mala, deshacer sí y deshacer rechazado si cambió. e2e: descargar, importar, vista previa, guardar, deshacer; canario de lo oculto; texto con «ignorá las instrucciones» en las notas se guarda como texto.

## Cargar las fichas que ya existen

Son unos 10 jugadores, algunos con varias fichas, y cada uno agrega campos o notas propios (caben: van como campos propios y Notas). No hace falta que la importación sea perfecta: lo dudoso va a «Para revisar» y el resto entra. **Reacomodar después** se hace a mano (valores, campos propios: crear, renombrar, borrar), reimportando o pidiéndoselo a la IA. Hoy en la app **no hay** cómo mover o reordenar un campo propio entre módulos, cambiarle el tipo sin borrarlo y crearlo de nuevo, ni pasar el texto de un campo a Notas; sin eso, «sencillo» queda a medias y conviene sumarlo después (no es de este diseño). Las funciones son solo del dueño, así que **cada jugador guarda su importación; el GM no puede importar por él**. Se integran **juntos, usando el mismo formato**: tras el PR 1 se prueban 2 o 3 fichas reales con Claude Code local (lee la carpeta del jugador y escribe el archivo), y lo que falle ajusta el formato **antes** de construir los PR 2 y 3. Condición: el respaldo activo y probado. Las fichas reales no entran al repo.

## Fechas de las notas viejas (mudanza del diario, no la primera versión)

La fecha original se **propone** a partir del texto, de la creación de la página de Notion o, con menos confianza, del archivo de Obsidian; el jugador la confirma y se guarda **aparte** de la fecha de importación. No se promete recuperar cada cambio. **Hoy no se puede:** una entrada de diario toma `pages.created_at` (ahora) y la sesión en curso, y esas fechas (`started_at`, `world_day`) las fija el GM sin parámetro de fecha (`start_game_session`). Haría falta **una migración** (una fecha propia de la entrada, p. ej. en `pages`, escrita solo por la función del diario) y definir cómo se ordenan y muestran; queda para su propio diseño.

## Caso límite: la ficha más larga de la mesa

Perfil (cantidades a ojo, sin nombre ni contenido): un personaje en solitario con tres años de juego, en Google Docs; decenas de KB de texto y ~100 cosas con nombre (30+ reliquias, ~20 armas y armaduras, decenas de habilidades, rasgos y manejos); objetos con nivel, calidad, usos y **habilidades propias**, algunos con forma humana; habilidades en cadena con requisitos, costo en otra moneda y recarga por turnos; valores de hasta 100 000, valores repetidos o contradictorios, cosas bloqueadas y un relato largo al final.

**Por tandas.** Cada archivo declara `tanda` (stats, reliquias, armas, habilidades, relato…) y se pide a la IA que no pase de ~40 elementos. Una respuesta cortada es JSON inválido: no se guarda nada y la app lo dice («la respuesta quedó cortada: pedile que siga desde el elemento N o que la parta en tandas más chicas»). Una tanda toca solo lo suyo. Cada elemento nuevo trae un `ref` estable que elige la IA; `sheet_imports` guarda `ref` → campo creado, así que **repetir una tanda actualiza en vez de duplicar** (esto convive con el sufijo al azar de la clave). Sin `ref` o con nombre repetido, va a «Para revisar». El relato se parte en varios bloques de Notas.

**Topes contra este perfil.** Se mantienen archivo 200 KB, 300 valores y 20 000 por texto. Cambia el exceso de campos nuevos: ya no rechaza el archivo; entran los primeros 50 y el resto queda en «Para revisar» con «pasa el tope de 50 por importación: importalo en otra tanda». El máximo total por ficha lo fija la función en 300. Todo tope explica qué pasó y qué hacer, nunca un error genérico. Los topes de objetos y habilidades se fijan con su versión (hoy la base no limita su cantidad). Los valores de hasta 100 000 que trae este perfil entran como números, con sus barras y fórmulas; el tope de 1 000 000 por campo se mantiene, y un valor que lo pase queda en «Para revisar» con la explicación.

**Deshacer por tandas.** Se guardan las últimas 10 tandas por ficha y se deshacen **de la más nueva a la más vieja** (de a una); las anteriores quedan como están hasta que les toque. Una tanda se rechaza si algo de lo que cambió se modificó después. *Confirmado por el usuario (2026-12-19): reemplaza el «solo la última» anterior.*

**Objetos y habilidades complejos** (comprobado en `sheet_items`, `sheet_abilities`, mini-fichas):
- **Ya se puede:** objeto con nombre, cantidad, usos (un número), tipos, rareza (texto libre, sirve de calidad), espacio, descripción de hasta 2 000 caracteres, página propia y efectos numéricos. Habilidad con categoría, nivel, alcance, hasta 5 costos (recurso u objeto), usos actual/máximo, recarga (descanso, ronda o manual), pasiva y efecto al usar. Objeto vivo como mini-ficha con recursos y habilidades (tope 20 por dueño y 40 por partida).
- **Falta:** nivel y usos máximos en el objeto; calidad separada de la rareza; habilidades **dentro** de un objeto (no hay vínculo); vínculo objeto ↔ mini-ficha; requisitos y cadenas entre habilidades; recarga cada N turnos; costo en monedas (son campos numéricos, no recursos); variantes.

**Lo que mostró la primera ficha real (2026-12-19).** La respuesta de la IA era correcta en todo (43 valores y 3 campos nuevos válidos, ninguna clave desconocida) pero el archivo se rechazaba entero porque `notas` traía ~33 600 caracteres contra un tope de 20 000. Cambio, ya hecho en el validador: `notas` acepta texto o una lista de `{titulo, texto}`; el tope de 20 000 es **por nota** (un bloque de la pestaña Notas no tiene tope propio: el único tope de texto de bloques es el de «código», 20 000), el total lo limitan los 200 KB del archivo y hay un máximo de 200 notas. Un texto más largo no se rechaza: se parte primero por títulos (`=== TÍTULO ===`, `#`), después por párrafos y, si un párrafo solo pasa el tope, en un espacio o salto de línea, sin perder caracteres. El validador siempre devuelve una lista. Los errores de forma dicen qué parte falló (`formato`, `ficha_id`, `valores`, `nuevos`, `notas` o la clave que sobra). Los espacios de equipo existen como `slot` en los moldes (Armadura, Escudo, Sintonizados): no se exportan y la IA los trata como cosa del GM.

**Lo que falta para los PR 5 y 6** (sin nombres ni contenido): invocaciones **con etapas**, cada una con sus estadísticas, sus habilidades y un precio de mejora; habilidades **con mejoras a desbloquear**; recarga **en turnos**; **límite de usos por día**; y unas 15 invocaciones rápidas con duración y precio. Contra el tope de 20 mini-fichas por dueño (40 por partida) las 15 entran, pero con las etapas como mini-fichas separadas se pasa: hay que decidir si una etapa es una mini-ficha o un dato de ella. El diario viejo está fechado por **día del juego** («Día 1»), no por fecha real: la nota lleva ese texto como título y la mudanza de fechas (sección anterior) no lo puede inferir.

**Leerla y usarla en el celular.** Objetos: búsqueda, filtros y orden, sin agrupar ni virtualizar filas (la virtualización existe solo en colecciones). Habilidades: agrupadas por categoría y favoritas, **sin búsqueda ni filtros**. **Prueba de rendimiento propuesta:** una ficha inventada con ~120 objetos, ~80 habilidades y ~40 campos, medida en un celular de gama media (abrir pestañas, buscar, equipar y usar); se fija un umbral antes de construir.

**Partir objetos y habilidades en varios PR** (después del PR 3, antes de MCP): **PR 4** importar objetos con las columnas que falten (nivel, usos máximos, calidad); **PR 5** importar habilidades; **PR 6** habilidades dentro de objetos, vínculo con mini-fichas y requisitos; **PR 7** leer y buscar (buscador de habilidades, agrupar y virtualizar) con la prueba de rendimiento.

**Dejarles lugar desde el PR 1 y 2** (para no rehacer la tabla ni romper archivos ya descargados): el formato queda en `wikirol-ficha/1` con **secciones opcionales** (`valores`, `nuevos` y `notas` ahora; `objetos` y `habilidades` después). El número solo sube si cambia el significado de algo que ya existe; así una descarga vieja sigue importando, porque la app nueva siempre acepta archivos viejos. En la base: la función se llama `import_sheet` (no `import_sheet_values`) y recibe el `jsonb` con secciones; `sheet_imports` guarda `antes` y `creado` como objetos con arreglos por tipo (`campos`, `bloques`, `objetos`, `habilidades`), y los `ref` viven en una tabla aparte `sheet_import_refs` (`tipo`, `ref`, `destino`), sin columnas nuevas en `sheet_items` ni `sheet_abilities`. Deshacer y la vista previa recorren esos tipos.

## Escalón 2 (MCP), sin cerrar la puerta

Se reutiliza todo: el validador vive en `src/lib/sheets/import/` sin interfaz; `preview_sheet_import` e `import_sheet` aceptan el mismo `jsonb`; `sheet_imports.origen` ya distingue `mcp`. La IA por MCP solo **propone**: deja una importación pendiente que el jugador aprueba en la misma vista previa (AI-03/04). Falta resolver que la base distinga esas conexiones y les bloquee la escritura directa (auditoría §4, sin probar). El detalle va después.

## Cómo partirlo (PR de hasta 1 500 líneas)

1. **Formato, validador y descarga** (sin base de datos): esquema, instrucciones para la IA, botón de descarga, tests. ~700 líneas. **Primero a construir**: ya permite probar el formato con IAs reales antes de tocar la base.
2. **Migración y funciones** `preview/import/undo` con pgTAP. ~900 líneas.
3. **Pantalla de importación** (vista previa, destinos, deshacer) y e2e. ~900 líneas.
4. **A 7.** Objetos y habilidades (ver «Caso límite»), uno por PR. Después, MCP.

## Abierto para quien construya

Insertar las Notas desde la función de importación (bloques con campos calculados) puede ser complejo: si lo es, Notas pasa al PR 3 y en el PR 2 solo se ofrece campo propio o descartar.
