# Bases de datos dentro de las páginas (inventarios primero)

**Estado:** decisiones del dueño incorporadas (2026-12-19): el inventario NO es una base aparte, es `sheet_items` con el motor de vistas; solo el GM crea bases; un solo nombre en pantalla. Solo diseño, sin código. Todo ejemplo es inventado.
**Pedido por:** el dueño (2026-12-19). Los jugadores dejan Notion y Obsidian: las tablas con las que hoy llevan sus objetos tienen que sentirse igual de bien acá.
**No es:** el editor de texto (otra sesión mejora TipTap: formatos, arrastre y la «tabla simple» de texto) ni la ficha del personaje. Las tres cosas se tocan, pero no se pisan (ver «Qué se reutiliza»).

---

## 0. Decisión del dueño que ordena todo

Así llevan hoy el inventario en Notion (descripto sin nombres ni textos reales):

- Una base dentro de la ficha. Cada objeto es una **fila**: nombre, cantidad (número), tipo (**varias opciones**: un objeto puede ser a la vez «Poli» y «Arma»), equipado (casilla), rareza (selección), usos (número) y una descripción corta de efectos.
- Cada objeto **se abre como página propia** (panel lateral) con descripción larga y habilidades en texto rico.
- **Varias vistas guardadas:** tablas con distinto orden (tipo y rareza, tipo, rareza), un **tablero agrupado por tipo con conteo por columna** y un **visor rápido de lo equipado** (nombre y efecto corto) para el combate.
- Los **tipos y rarezas, con colores, se definen por mundo** y cada mundo los cambia.

**Decisión:** no se hace una base aparte para el inventario. `sheet_items` (con espacios, límites, moldes, equipar, efectos, dar y catálogo) se muestra con el **mismo motor de vistas** (PR 1). Nada se duplica.

Por eso la spec tiene **dos etapas**:

- **Etapa A (la prioridad): el inventario de la ficha con el motor de vistas.** Es la v1. §2 a §5.
- **Etapa B (después): bases generales dentro de páginas** (alijo, tienda de un NPC, listas del GM), con filas livianas en tablas nuevas. Solo las crea el GM. §8.

---

## 1. Lo primero: qué ya existe

La wiki ya tiene **colecciones** (tabla, galería, línea de tiempo, relaciones, CSV; DB-01 a DB-12) y un **inventario de ficha** bastante completo. Para el pedido del dueño falta poco:

| Pedido de Notion | Ya existe | Falta |
|---|---|---|
| Nombre, cantidad, equipado, usos, descripción corta | Sí: `sheet_items.name/quantity/equipped/uses/description` (hasta 2 000 caracteres) | Nada |
| Tipo con varias opciones | Sí: `types text[]`. Un objeto «Poli» y «Arma» ya se puede | Nada |
| Rareza | Sí: `rarity` | Nada |
| Tipos y rarezas por mundo | Parcial: las listas viven en el **molde** (`sheet_templates.definition.itemOptions`), que es del mundo; `get_sheet_items` las lee en vivo del molde de la ficha. Un valor que ya no está en la lista se conserva y se muestra | **Colores** por opción. Hoy son solo textos |
| Objeto como página con texto rico | Sí: `sheet_items.page_id` (una página `kind = 'item'` que nace al escribir, con el editor de bloques, fuera del árbol y la búsqueda) y el panel lateral con `?objeto=<id>` | Nada. Las habilidades en texto rico van en ese cuerpo; las habilidades con reglas (usos, costos) ya son `sheet_abilities` |
| Búsqueda, filtros y orden | Sí, pero filtros por tipo y rareza, **un solo orden, no se recuerdan** (`item-filters.tsx`) | **Varios filtros y órdenes, agrupar, totales** (motor PR 1) |
| Varias vistas guardadas | No | **Vistas guardadas por ficha** |
| Tablero agrupado con conteo | No | **Vista tablero** (por tipo, rareza o equipado) |
| Visor rápido de equipados | Parcial: el HUD «Equipo activo» muestra hasta 8 nombres | Vista **«Equipados»** con nombre y efecto corto |
| Lista pensada para celular | Sí: filas con nombre, cantidad con − y +, casilla de equipado | Mantener; sumar la vista lista del motor |
| 100 objetos | Sin virtualizar | Virtualizar (`useVirtualRows`) |

Lo que **no** se toca: reglas de equipar con espacios, efectos, dar y aceptar, monedas, catálogo, borrado suave y todos los permisos de hoy (PERMISSIONS «Fichas»). Se suma lectura y presentación; la escritura sigue por las funciones de siempre.

---

## 2. Etapa A: el inventario con el motor de vistas

### 2.1 El adaptador

Un módulo **puro** (`src/lib/views/inventory.ts`) convierte la lista que ya entrega `get_sheet_items` a la forma que entiende el motor (`Column` y `Entry`):

| Columna | Tipo del motor | De dónde |
|---|---|---|
| Nombre | título | `name` |
| Equipado | casilla | `equipped` |
| Cantidad | número | `quantity` |
| Usos | número (vacío si no usa) | `uses` |
| Tipo | varias opciones | `types` |
| Rareza | selección | `rarity` |
| Efectos | texto | `description` (la línea corta; en la tabla se corta con puntos suspensivos) |
| Espacio | texto | `slot_key` (y `slot_cost`) |

Reglas del adaptador:

- Las **opciones** salen de las listas del molde **más** cualquier valor que un objeto tenga y la lista ya no (se conserva y se muestra, como hoy). Una opción sin lista va sin color.
- Agrupar por **Tipo** pone al objeto en **cada** grupo de sus tipos (así «Poli y Arma» aparece en los dos y el conteo por columna del tablero cuenta lo que se ve en cada una). Es el comportamiento de etiquetas del motor.
- El adaptador no lee nada de la base: solo transforma lo ya recibido. No hay camino nuevo hacia datos.

### 2.2 Vistas

| Vista | Cómo |
|---|---|
| **Tabla** | Columnas elegibles, varios órdenes (por tipo y luego rareza), filtros combinados, agrupar, totales al pie (cantidad total, usos) |
| **Lista** | La del celular. Una línea por objeto: nombre, cantidad con − y +, casilla de equipado; el resto en el panel |
| **Tablero** | Una columna por opción del campo elegido (tipo por defecto; también rareza o equipado), con el **conteo por columna** y tarjetas con nombre y cantidad. Tocar abre el panel. **No se arrastra para cambiar el tipo** (con varios tipos por objeto no está claro qué cambiaría) |
| **Equipados** (el visor rápido) | Lista compacta que filtra «equipado = sí» y muestra **nombre y efecto corto**; pensada para el combate, con tipografía grande y sin botones de edición |

Las vistas de fábrica para una ficha nueva (del molde): «Todos» (orden por tipo y rareza), «Por tipo» (tablero) y «Equipados». El dueño de la ficha puede crear, renombrar, ordenar y borrar las suyas.

### 2.3 Dónde se definen tipos, rarezas y colores: **en el molde de ficha**

Se queda donde ya está (`definition.itemOptions`) y no se pasa a la configuración del mundo. Razones:

1. El molde **ya es del mundo**: `sheet_templates` tiene `world_id` y `worlds.default_sheet_template_id` dice cuál reciben las fichas nuevas. Cada mundo ya cambia sus listas, y Rolleandou ya trae las suyas (preset).
2. Un mundo puede tener **varios moldes** (por ejemplo uno para personajes y otro para mini-fichas): cada uno con su lista, sin forzar una sola.
3. La lectura ya existe y se prueba (`get_sheet_items` y el catálogo leen del molde en vivo). Cambiar de lugar rompería ambas y no gana nada.
4. El editor de moldes ya tiene la sección «Listas de objetos».

Lo que se suma: un mapa de **colores** dentro de `itemOptions` (por ejemplo `colors: { "Arma": "rojo" }`) con los **colores del tema** (los 8 tokens estables; nunca un color libre, para respetar los temas y el modo oscuro). Es una clave opcional: los moldes viejos siguen válidos y las opciones sin color se ven neutras. El catálogo del mundo usa las opciones y colores del molde predeterminado, como hoy.

### 2.4 Vistas guardadas: dónde viven

Tabla nueva `sheet_item_views` (por ficha): `sheet_id`, `name`, `kind` (tabla, lista, tablero, equipados), `config` (la misma forma que `collection_views.config`, ampliada con filtros y órdenes múltiples), `position`.

- **Escribe** quien edita esa ficha (el dueño y el GM), por función (`security definer`), nunca por tabla.
- **Lee** el dueño y el GM. **Un compañero no recibe vistas guardadas**: el nombre de una vista («Mis armas malditas») puede delatar. Lo que ve un compañero se arma en su navegador con las vistas de fábrica sobre lo que ya le llega.
- Una vista cuya `config` cite una columna que quien lee no ve no existe para él (en el inventario no hay columnas ocultas; sí pasa en la Etapa B).
- Las vistas de fábrica se copian a la ficha al crearla o al aplicar el molde, igual que los campos; el GM las puede cambiar en el molde (`definition.itemViews`).

### 2.5 Permisos del inventario: nada nuevo, y qué se cuida

La lectura sigue por `get_sheet_items`: ya distingue dueño, GM y compañero (`v_mate`) y ya devuelve **menos** al compañero (sin borrados, sin entregas, sin listas de opciones). El motor solo recibe lo que esa función devolvió. Por eso:

- **Todo se calcula en el navegador sobre lo recibido:** conteos de grupos, columnas del tablero, totales y «N objetos». Un compañero cuyo módulo no es público recibe `null` y no ve ni la pantalla; uno que lo ve, no ve borrados ni entregas en camino ni sus cuentas.
- **Opciones para el compañero:** hoy no las recibe. Para colorear su tabla necesita los colores, pero **no la lista completa del molde** (una opción como «Mítico» sin uso diría que existe). Regla: el compañero recibe **solo las opciones que usan los objetos que ya ve**.
- **Objetos ocultos del GM** (catálogo, `is_public`): no cambian; el jugador solo ve lo visible.
- **Efectos ocultos** (`effect_lines.is_hidden`): la columna «Efectos» es `description` (texto libre del dueño o del GM). Los renglones de efecto ocultos siguen yendo por sus funciones y **no entran** en el motor. Verificar en el PR 2 que `sheet_item_json` para un compañero no mande nada que el motor pueda mostrar de más.
- **La página del objeto** nunca se abre para un compañero (ya probado en `e2e/inventory.spec.ts`, caso 9 y 6).
- **«Ver como…»:** el GM ve lo del jugador y sin herramientas de edición.

Casos del canario de la Etapa A (se suman a los de `inventory.spec.ts`):

1. Un compañero con el módulo público recibe y ve su tabla, tablero y «Equipados» **sin** borrados, entregas ni opciones sin uso.
2. Un objeto `CANARIO-…` en una ficha con módulo privado no aparece para nadie ajeno: ni en grupos, ni en el conteo, ni en el total.
3. Las vistas guardadas de Ana no llegan a Bruno ni por «Ver como…» de un jugador.
4. Una opción de tipo con nombre `CANARIO-…` que ningún objeto visible usa no llega a un compañero.

### 2.6 Rendimiento y celular (375 px)

- **Una lectura** ya existente; el motor trabaja en el navegador. 100 objetos pesan unos 30 a 50 KB.
- **Virtualizar** tabla y lista (`useVirtualRows`; alto de fila fijo). El tablero se dibuja de a 30 tarjetas por columna con «Mostrar más».
- **Prueba de rendimiento** con una ficha **inventada** de 120 objetos, ~80 habilidades y ~40 campos (el mismo perfil que fija la spec de ficha con IA para su PR 7; se hace **una** medición compartida), en celular de gama media y 4G simulada: abrir la pestaña, buscar, filtrar, cambiar de vista y equipar. Umbrales fijados antes de construir.
- A 375 px: la vista **Lista** por defecto, **Tablero** con las columnas en desplazamiento horizontal con ajuste (una columna por pantalla), **Equipados** a ancho completo; filtros y orden en una hoja inferior, con chips; objetivos táctiles de 44 px; editar columnas y vistas guardadas solo en escritorio (leer y usar, sí). Tokens del tema, íconos del conjunto del proyecto, sin emojis.

```
+---------------------------+
| Objetos  [Lista|Tablero|Equipados|+]
| [Buscar]   [Filtrar 2] [Orden]
| (Arma) (Raro) x           |
+---------------------------+
| [ ] Daga de ejemplo   - 3 +|   nombre, cantidad, casilla
| [x] Cuerda de ejemplo - 1 +|
| ...                       |
| 120 objetos | 84 en total |   pie, solo de lo que se recibió
+---------------------------+
```

---

## 3. Qué se reutiliza y qué no se duplica

| Pieza existente | Qué hacemos |
|---|---|
| **Motor** `collections/table.ts` | PR 1: ordena por varios criterios, totales y `runView`. Lo usan colecciones, inventario, catálogo y, después, las bases |
| **`get_sheet_items`, `sheet_item_json`, funciones de escritura** | Sin cambios (salvo lo del compañero, §2.5) |
| **Moldes** y su editor | Sirven para listas, colores y vistas de fábrica |
| **Panel lateral y página del objeto** | Ya son «cada objeto es una página»; no se rehacen |
| **Habilidades** (`sheet_abilities`) | Siguen aparte; el vínculo objeto ↔ habilidad es el PR 6 de ficha con IA |
| **Catálogo del mundo** (`world_items`) | Pasa al motor en un PR propio |
| **Colecciones** | No cambian de comportamiento; reciben varios filtros y totales gratis |
| **Grafo, menciones, búsqueda global** | No se tocan |
| **Tabla simple de TipTap** | Es otra cosa (texto sin tipos); el menú «/» las nombra distinto |
| **Exportación** (`src/lib/export/tables.ts`) | `sheet_item_views` se suma al ZIP y a los respaldos |

---

## 4. Importar: el formato de la sección `objetos`

El inventario que se mude desde Notion u Obsidian entra **a la ficha** (`sheet_items`), por los PR 4 a 6 de [ficha con tu IA](2026-12-19-ficha-con-tu-ia-design.md). Esta spec **no agrega otra puerta**: define la sección `objetos` del formato `wikirol-ficha/1` (sección opcional, como pide esa spec; no sube el número de formato) y la lista de lo que un objeto necesita.

### 4.1 Un elemento de `objetos`

```json
{
  "ref": "objeto-daga-1",
  "nombre": "Daga de ejemplo",
  "cantidad": 2,
  "tipos": ["Poli", "Arma"],
  "rareza": "Raro",
  "equipado": true,
  "usos": 5,
  "efectos": "Corta; +1 al ataque",
  "espacio": "armas",
  "costo_espacio": 1,
  "cuerpo": "Texto largo del objeto, con párrafos y listas.",
  "habilidades": ["hab-golpe-1", "hab-guardia-1"]
}
```

| Campo | Va a | Reglas |
|---|---|---|
| `ref` | `sheet_import_refs` (`tipo = objeto`) | **Obligatorio.** Estable, lo elige la IA. Repetir la tanda **actualiza** el objeto y no lo duplica. Sin `ref` o repetido: a «Para revisar» |
| `nombre` | `sheet_items.name` | 1 a 120 caracteres |
| `cantidad` | `quantity` | Entero de 0 a 1 000 000; por defecto 1 |
| `tipos` | `types` | Lista de textos (un objeto puede ser «Poli» y «Arma» a la vez). Hasta 10 por objeto. Los tipos **son los del mundo** (lista del molde): ver abajo |
| `rareza` | `rarity` | Un texto o ninguno; los de la lista del molde |
| `equipado` | `equipped` | Si el espacio no alcanza (o el espacio no existe en la ficha), **no se equipa**, se importa sin equipar y va a «Para revisar». Las reglas de espacio no se saltean |
| `usos` | `uses` | Entero ≥ 0 o ausente |
| `efectos` | `description` | El efecto corto, hasta 2 000 caracteres |
| `espacio`, `costo_espacio` | `slot_key`, `slot_cost` | Solo claves de espacio que existan en la ficha; costo de 1 a 99 |
| `cuerpo` | bloques de la página del objeto (`page_id`) | Texto, partido en bloques de párrafo. La página nace al importar solo si hay cuerpo. Tope 20 000 caracteres. **Es texto: nunca instrucciones ni HTML** |
| `habilidades` | `habilidades` de la misma tanda | Lista de `ref` de la sección `habilidades` (PR 5). Mientras el vínculo objeto ↔ habilidad no exista (PR 6), los nombres se agregan al final del `cuerpo` como lista |

### 4.2 Tipos y rarezas del mundo

- La app **ya conoce las listas del mundo** (las del molde de la ficha: `itemOptions.types` y `rarities`). La descarga de la ficha con IA debe incluirlas, así la IA elige entre ellas y no inventa.
- **Un tipo o rareza que no está en la lista** se conserva como texto (el sistema ya lo permite y lo muestra) y va a «Para revisar» con la sugerencia «pedile al GM que lo agregue a la lista del mundo si querés que tenga color». El jugador **no** cambia el molde.
- Los colores no se importan: son del molde.

### 4.3 Tandas y topes

- Una tanda `objetos` no pasa de ~40 elementos (como pide esa spec); una respuesta cortada es JSON inválido y no guarda nada.
- Tope por importación: 100 objetos nuevos (el resto, a «Para revisar» con «importalo en otra tanda»). Tope total por ficha: el que fije esa spec (hoy la base no limita la cantidad).
- Todo o nada por tanda, con vista previa y **deshacer**: `sheet_imports.creado` suma el arreglo `objetos` (y `antes` los valores previos si se actualizó por `ref`).
- Las fichas de prueba son **inventadas**; nada real entra al repo.

### 4.4 Qué se le pide a la spec de ficha con IA

1. Que el PR 4 acepte esta sección tal cual (los campos nuevos del PR 4 que esa spec lista, como nivel o calidad, siguen siendo decisión de ella; la tabla del dueño no los usa).
2. Que `cuerpo` entre en el PR 4 (la página del objeto ya existe; solo se llena).
3. Que un tipo desconocido se trate como en §4.2.
4. Que la prueba de rendimiento del PR 7 de esa spec sea la misma de §2.6 (una sola medición).
5. Que la descarga incluya `tipos` y `rarezas` del mundo.

Notion exporta CSV (una columna por propiedad; las varias opciones, separadas por coma). El asistente de CSV de esa spec mapea esas columnas a los campos de arriba, con vista previa y «Para revisar». Ese mismo mapeo lo reutiliza la Etapa B.

---

## 5. Plan de PR (Etapa A = v1)

Flujo de CODESTYLE §10: rama y PR, `pnpm verificar` en local, un solo push. Todo PR con SQL trae pgTAP; todo PR con pantalla, un e2e y el canario con textos `CANARIO-…`. Antes de cada migración: respaldo y OK del dueño.

| PR | Qué | Migración | Pruebas y canario |
|---|---|---|---|
| **1. Motor de vistas** (hecho en esta rama) | Ordenar por varios criterios, totales, `runView` | No | 70 pruebas; una columna que no llegó se ignora; totales sobre lo recibido |
| **2. Adaptador, colores y opciones del compañero** (hecho en esta rama) | `src/lib/views/inventory.ts`; `itemOptions.colors` (el editor de colores llega con el PR 3); el compañero recibe solo las opciones que usan sus objetos | Sí (`20261220120000_item_option_colors.sql`, probada solo en local) | Vitest del adaptador; pgTAP: compañero sin opciones sin uso, dueño y GM con todas; canario de opción `CANARIO-` |
| **3. Tabla y lista con el motor** | La pestaña Inventario usa el motor: varios filtros y órdenes, agrupar, totales, virtualizar, colores y su editor en el molde; reemplaza `item-filters.tsx` | No | `inventory.spec.ts` sigue verde; e2e a 375 px; canario de §2.5 (1 y 2) |
| **4. Vistas guardadas** | `sheet_item_views`, funciones, vistas de fábrica del molde, editor de vistas en escritorio | Sí | pgTAP: dueño y GM sí, compañero y otro jugador `42501`; canario 3 |
| **5. Tablero y «Equipados»** | Tablero con conteo por columna y visor rápido | No | e2e a 375 px; canario del conteo con un objeto de módulo privado |
| **6. Catálogo con el motor** | `/w/<mundo>/catalogo` usa las mismas vistas, GM y jugador | No | Canario: el jugador no cuenta lo no visible |
| **7. Importar el inventario** | Sección `objetos` y asistente de CSV, dentro de la ficha con IA (sus PR 4 a 6) | Lo define esa spec | Fichas **inventadas**; todo-o-nada y deshacer; «Para revisar» |

Orden sugerido: 1, 2, 3 se pueden hacer ya (no tocan la barra ni los paneles del rediseño); 4 y 5 después de que la ficha con IA tenga su pantalla de importación (PR 3 de esa spec) o en paralelo si no chocan archivos.

---

## 8. Etapa B (después): bases generales dentro de páginas

> Para alijo del grupo, tienda de un NPC y listas del GM. **No bloquea el inventario.** Las crea solo el GM (decisión del dueño). Las secciones numeradas de abajo se leen como parte de esta etapa; donde dicen «v1» o «PR», se refieren a la Etapa B y se reordenan cuando el inventario esté.

### 8.1 Qué es una base

Una **base** es una tabla dentro del mundo. Se ve como un bloque en cualquier página y también en su propia pantalla.

- **Filas.** Cada fila es un registro liviano con un título y valores. No es una página: no sale en el árbol, en la búsqueda global ni en el grafo (igual que hoy la página de un objeto, `pages.kind = 'item'`).
- **Columnas** con tipo. Una base tiene hasta 30 columnas.
- **Vistas.** Se guardan por base.
- **Dueño** (los tres niveles de [informacion-del-jugador](2026-12-19-informacion-del-jugador-design.md)):

| Ámbito | Quién la crea | Quién la ve | Quién edita |
|---|---|---|---|
| **Del mundo** | GM | Lo que el GM revele (nace oculta) | GM |
| **De una partida** (ej. botín o tienda de «Los Lobos») | GM | Lo que el GM revele, solo esa partida | GM |
| **Del jugador** (después de la v1, decisión del dueño: hoy solo el GM crea bases) | — | — | — |

El GM siempre lee todo, también lo privado del jugador; la pantalla dice «Solo vos y el GM», nunca «secreto» (decisión ya tomada).

### 8.1.1 Tipos de columna

| Tipo | v1 | Notas |
|---|---|---|
| Texto corto (hasta 500 caracteres) | Sí | Lo que cuesta más es el texto largo: va en «Notas de la fila» (texto plano, hasta 2 000) |
| Número | Sí | Entero o con decimales; con unidad opcional («kg», «po»); límites ±1 000 000 como los campos de la ficha |
| Selección | Sí | Opciones con nombre y color del tema |
| Varias opciones | Sí | Igual, con tope de 12 etiquetas por celda |
| Casilla | Sí | |
| Fecha | Sí | Reusa el calendario del mundo (`date`, F11a) |
| Relación a página o personaje | Sí, en el PR 5 | Solo a lo que quien mira ya ve. Un personaje se elige por su página de identidad |
| Fórmula | **No en v1** | Después y solo de la misma fila (ver §9) |
| Relación a filas de otra base | **No en v1** | Para «objeto ↔ sus habilidades» (ver §9) |
| Imagen, audio, tirada | **No en v1** | Se pueden sumar sin cambiar el diseño |

Los editores de valores y la validación son los de la Infobox (`src/lib/infobox/values`); no se escriben de nuevo.

### 8.1.2 Vistas

| Vista | v1 | Para qué |
|---|---|---|
| **Tabla** | Sí | Escritorio; en el celular con la primera columna fija |
| **Lista** | Sí | La vista del celular: una línea por fila |
| **Tarjetas** (galería) | Sí | Reusa la galería de colecciones |
| Tablero (columnas por estado, arrastrar) | No | Después, si lo piden |
| Línea de tiempo | No | Ya existe para colecciones; se suma si hace falta |

En cada vista: **filtros** (varios, todos deben cumplirse; «o» queda para después), **orden** (hasta 2 criterios), **agrupar** por selección, casilla o relación, **columnas visibles**, y **totales al pie** (contar, sumar, promedio, mínimo, máximo) para columnas de número.

Una vista guardada la crea quien edita la base. Un jugador que mira una base que no es suya puede filtrar y ordenar «para mirar», pero eso no se guarda (así nadie cambia la vista de los demás).

### 8.1.3 Qué queda para después

Fórmulas, relación a filas de otra base, tablero, «convertir una fila en página», que una fila aparezca en el grafo o en los vínculos de la página relacionada, buscar filas desde Ctrl+K, bases dentro de una expansión, ocultar una celda suelta (hoy solo filas y columnas), filtros con «o», imagen en la fila.

---

### 8.2 Qué se reutiliza y qué no se duplica

| Pieza existente | Qué hacemos |
|---|---|
| **Motor de tabla** `src/lib/collections/table.ts` (filtrar, ordenar, agrupar) | Se **extrae a un motor de vistas puro** (PR 1) y lo usan las colecciones, las bases y, más adelante, la lista de objetos y habilidades de la ficha. Un solo código, un solo lugar donde probar |
| **Componentes** de tabla, galería, columna, celda, `useVirtualRows`, CSV | Se reusan; la fuente de datos cambia (una base entrega la misma forma `Entry`/`Column`: título más celdas por columna) |
| **Tipos y editores de propiedad** de la Infobox | Iguales |
| **Visibilidad por audiencias** (`visibility`, `visible_to`, expansión a participaciones, `viewer_scope`/`scope_sees`) | Se aplica igual a la base, a cada columna y a cada fila; no se inventa un sistema nuevo |
| **El patrón del objeto**: la página «nace cuando alguien va a escribir» | Es el modelo de «fila liviana que más tarde se convierte en página» (§9) |
| **Aviso en tiempo real sin datos** (`map_fog_events`, `dungeon_events`) | Se copia para el alijo del grupo (v1.5): el aviso dice «algo cambió», el dato se vuelve a pedir |
| **Importar con vista previa y deshacer** (`sheet_imports`, spec de la ficha con IA) | Mismo molde para importar una base (§7) |
| **Exportar**: `src/lib/export/tables.ts` y el CSV de F12b | Las tablas nuevas se suman al ZIP y a los respaldos; el CSV se extiende a bases |
| **`get_graph`, menciones, `links`** | **No se tocan en v1.** Las filas no son nodos. Cuando el rediseño (punto 4: anclas y vínculos derivados) esté hecho, una fila podrá mostrarse en «Vínculos» de la página que relaciona |
| **Tabla simple de TipTap** (ED-08) | Es otra cosa: texto sin tipos ni vistas. El menú «/» ofrece las dos con nombres distintos: «Tabla» y «Base de datos». Esta spec no toca el editor |

### 8.2.1 Relación con el inventario de la ficha

El inventario de la ficha **no** usa estas tablas: es `sheet_items` con el motor de vistas (Etapa A). Una base general sirve para lo que no es de una ficha: alijo del grupo, tienda de un NPC, botín por repartir, listas de apoyo del GM. Más adelante, un botón «Pasar a una ficha» en una fila puede llamar a la función que ya crea objetos del catálogo.

### 8.3 Permisos

Se lee con [PERMISSIONS.md](../../PERMISSIONS.md) al lado. La regla madre: **el secreto no viaja**. Todo se decide en la base de datos; la pantalla solo dibuja lo que llegó.

### 8.3.1 Cómo se guarda

Tres tablas nuevas, todas con RLS, auditoría y `world_id`:

- `bases`: `world_id`, `scope` (`world`, `playthrough`, `participation`), `playthrough_id`, `participation_id`, `name`, `icon`, `visibility`, `visible_to`, `editable_by` (`gm` o `owner`; `party` en v1.5).
- `base_columns`: `base_id`, `key`, `label`, `type`, `config`, `position`, `visibility`, `visible_to`.
- `base_rows`: `base_id`, `title`, `values` (un solo `jsonb`, clave = columna), `notes`, `position`, `visibility`, `visible_to`, `deleted_at`.
- Las vistas guardadas se agregan como `base_views` (mismo esquema que `collection_views`).

Las filas guardan los valores en **un solo `jsonb`** y no una fila por celda: 100 filas se leen en una consulta y se revisan permisos una vez por fila, no una por celda.

**Nadie toca las tablas directo.** Lecturas con `get_base` y escrituras con funciones `security definer` (`search_path = ''`, comentario `-- DEFINER`, sin `execute` para `anon`), como la ficha, el inventario y el grafo.

### 8.3.2 Reglas de lectura

- Visibilidad efectiva de una fila = la de la **base** ∩ la de la **fila**. Una columna = la de la **base** ∩ la de la **columna**. Misma tabla `combine()` de PERMISSIONS §3.5, mismas audiencias expandidas a participaciones.
- `get_base` calcula **una vez** qué ve quien pregunta (`viewer_scope` + `scope_sees`, CODESTYLE §6) y devuelve **columnas y filas ya recortadas**, y por fila **solo los valores de columnas visibles**. No manda `visible_to` a un jugador (solo el booleano que corresponda), ni la expansión del `visible_to` de nadie.
- «Ver como…»: `p_as_participation` solo lo respeta si quien llama es GM del mundo; si lo manda un jugador se ignora en silencio. En «Ver como…» no hay herramientas y las acciones se rechazan.
- Una base de otro mundo, borrada, inexistente u oculta responde **lo mismo**: «Base no disponible» (como el bloque «Mazmorra no disponible»). Nunca «sin permiso».
- El bloque que incrusta una base en una página muestra ese mismo texto cuando no se puede leer, sin nombre ni conteo.

### 8.3.3 Lo que un jugador no debe poder deducir

Cada punto es un caso del canario y de pgTAP:

| Pregunta del atacante | Respuesta correcta |
|---|---|
| ¿Cuántas filas hay? | Solo cuentan las visibles: el «N filas» sale de lo recibido, **nunca** de un conteo del servidor |
| ¿Cuánto suma la columna? | Los totales se calculan **en el navegador** con las filas recibidas |
| ¿Cuántas entran en este grupo o filtro? | Igual: sobre lo recibido. No hay paginación del servidor (un desplazamiento revelaría huecos) |
| ¿Existe una fila que se llame «Espada vorpal»? | No se puede buscar en el servidor: la búsqueda de la base es del navegador, sobre lo recibido |
| ¿Hay otra columna? | Una columna oculta no viaja: ni su nombre, ni sus opciones de selección (los nombres de las etiquetas también delatan), ni su orden |
| ¿Puedo ordenar o filtrar por esa columna? | No existe en el navegador. Una vista guardada que usa una columna oculta **no se manda entera** (no se manda recortada: el nombre de la vista puede delatar) |
| ¿Puedo escribir en una fila o columna oculta? | Mismo error y misma demora que si no existiera |
| La relación apunta a una página que no veo | El chip no aparece, sin «???» (una relación oculta no existe, como en el grafo) |
| El nombre de la base | Solo lo recibe quien ve la base; una base oculta no deja título en menús, bloques ni avisos |
| El aviso en tiempo real | Solo dice «cambió la base X» y solo lo reciben quienes ven la base (tabla de avisos con RLS, como `map_fog_events`) |
| El CSV exportado | Pasa por `get_base`: lo que no ves no está |
| Importar «¿ya existe esta fila?» | Solo compara contra filas visibles para quien importa |

### 8.3.4 Quién escribe

| Acción | GM | Jugador (base propia) | Jugador (base ajena) |
|---|---|---|---|
| Crear, borrar o cambiar columnas | Sí | Sí, en sus bases | No |
| Crear, editar y borrar filas | Sí | Sí, en sus bases | No (v1.5: solo en un alijo marcado `party`) |
| Cambiar visibilidad de base, columna o fila | Sí | Solo «compartida con mi partida» en su base | No |
| Guardar vistas | Sí | Sí, en sus bases | No (filtra sin guardar) |

Cambiar el **esquema** (columnas) lo hace quien lo ve **todo** (el GM o el dueño de la base). Así nadie descubre una columna oculta porque «ya existe una con ese nombre».

Las escrituras **mezclan** en vez de pisar: cambiar el valor de una columna actualiza solo esa clave del `jsonb` (`values || patch`). Dos personas que cambian columnas distintas de la misma fila no se pisan, como en el inventario («escribir en la cantidad no se pisa con un aviso en tiempo real»).

### 8.3.5 Validación

Los valores se validan **dos veces**: en la acción (zod, CODESTYLE §5) y en la base (`base_values_valid`): clave de columna que exista y sea visible para quien escribe, tipo correcto, una opción de selección que exista, números dentro del rango, texto con tope, `values` de hasta 8 KB. Un dato inválido da `22023`. Tope: **500 filas por base** (jugador: 300) y 30 columnas, para quedar bajo el corte de 1 000 filas de la API (ROADMAP, «Rendimiento»). Un texto que empieza con `=` o `@` se guarda como texto, nunca se evalúa (lección de F12b).

---

### 8.4 Rendimiento y el celular a 375 px

**Meta:** una base de 100 filas (y 500 como techo) se abre sin tirones en un celular de gama media, y escribir una cantidad se siente instantáneo.

- **Una sola lectura** por base (`get_base`, un `jsonb`): 100 filas × 12 columnas pesan unos 30 a 60 KB. Sin una consulta por fila.
- **Filtrar, ordenar y agrupar en el navegador**, sobre lo ya recortado. Es lo que hace hoy la colección y es lo que hace seguras las cuentas (§4.3).
- **Virtualizar** tabla y lista con `useVirtualRows` (altura fija de fila). Las tarjetas se dibujan de a 40 con «Mostrar más», porque su altura varía.
- **Guardar sin trabar:** el cambio se ve al instante (optimista), se guarda con una espera corta, y si falla se deshace en pantalla con aviso. Un toque en una casilla no pisa lo que cambió otro (ver el caso de `e2e/inventory.spec.ts`).
- **Prueba de rendimiento antes de dar por buena la v1**, con el mismo arnés de F12e (`src/lib/rendimiento`): una base **inventada** de 120 objetos (nombres como «Daga de ejemplo 14») sembrada solo en la base de pruebas. Umbrales que se fijan antes de construir: abrir la pantalla, escribir en el buscador, aplicar un filtro y cambiar de vista, en 4G simulada y CPU lenta. La salvedad conocida: hoy una página de 200 bloques tarda ~6,5 s por la hidratación; un bloque de base debe cargarse **después** del resto de la página para no empeorarlo.

### 8.4.1 A 375 px

Siguiendo el rediseño (un panel por vez, apartados abajo, nada de arrastrar) y [DESIGN.md](../../DESIGN.md) §1.1 (la edición avanzada se hace en escritorio):

```
+---------------------------+
| Alijo de Los Lobos    [+] |   encabezado de la base, botón Nueva fila
| [Lista|Tarjetas|Tabla]    |   las 3 vistas; Lista por defecto
| [Filtrar 2] [Ordenar] [..]|   cada uno abre una hoja inferior
| (Arma) (Raro)  x          |   filtros activos como chips, se quitan con un toque
+---------------------------+
| Daga de ejemplo           |   fila: título + 2 datos elegidos
| Arma · x3 · 1,5 kg        |   + etiquetas con el color del tema
|---------------------------|
| Cuerda de ejemplo         |
| Equipo · x1 · 0,5 kg      |
|---------------------------|
| Total: 120 filas | 84 kg  |   pie con los totales (de lo recibido)
+---------------------------+
```

- **Lista** por defecto en pantallas angostas; **Tabla** con la primera columna fija y desplazamiento horizontal, para quien la prefiera.
- **Tocar una fila abre una hoja inferior** con todas las columnas como campos; sin edición dentro de la celda en el celular. Objetivos táctiles de 44 px como mínimo.
- **Filtros y orden en hojas inferiores**, no en menús chicos. El buscador de texto queda siempre a la vista.
- **Editar columnas, anchos y vistas guardadas**: solo escritorio (se puede leer y llenar filas en el celular; no reordenar el esquema). Esto es coherente con lo ya decidido para columnas y plantillas.
- Colores, tipografías y paneles con los **tokens del tema** (`--wiki-panel-header-bg`, etc.), íconos del conjunto del proyecto, sin emojis. El mockup v3 es la referencia visual (cabeceras de panel azul oscuro, tarjetas con borde fino).
- A 375 px los textos largos se cortan con puntos suspensivos en la lista y se leen completos en la hoja.

---

### 8.5 Casos de uso

1. **Alijo de la partida (GM).** El GM crea la base en «Los Lobos», columnas: Nombre, Tipo (selección), Cantidad (número), Peso (número), Quién lo tiene (relación a personaje). Nace oculta. Revela filas de a una a medida que se hallan; el jugador ve solo esas.
2. **Tienda de un NPC.** Una base del mundo incrustada en la página del NPC, con la columna «Precio» oculta hasta que el GM la revela.
3. **Mochila extra de un jugador.** Base propia: «Solo vos y el GM». Si quiere, la comparte con la partida.
4. **Reliquias que conozco.** Base propia con tipo y notas; más adelante se vincula con la página base (spec de información del jugador).

---

### 8.6 Importar a una base general

**Principio** (ya decidido el 2026-12-19): importar es una **mudanza**, nunca sincronizar.

Para el inventario de una ficha (por ejemplo los ~100 objetos con habilidades propias de un personaje) **no se usa este asistente**: entra por la sección `objetos` de la ficha con IA (ver §4). Este asistente es para bases generales, y comparte con aquel el mapeo de CSV.

### 8.6.1 Entradas de una base

| Origen | Cómo entra |
|---|---|
| **CSV exportado de Notion** (cada base es un CSV; las relaciones salen como los títulos separados por coma) | Subir el archivo |
| **Copiar y pegar una tabla** (de Notion, Obsidian, una hoja de cálculo o texto con barras `|`) | Pegar en un cuadro |
| **Una IA** que ordena notas sueltas | Después, con el formato de la ficha con IA (`wikirol-ficha/1` suma una sección `bases`); primero va CSV |

### 8.6.2 El asistente (vista previa antes de guardar)

1. **Mapear columnas.** Para cada columna la app propone un tipo mirando una muestra: números → Número; «Sí/No», «x», «true» → Casilla; pocas palabras que se repiten → Selección; palabras separadas por coma que se repiten → Varias opciones; fechas → Fecha; el resto → Texto. La persona corrige cada una antes de seguir.
2. **Vista previa** con las primeras 20 filas, el conteo de lo que entra, y una lista **«Para revisar»** con todo lo dudoso: número ilegible, opción nueva, texto demasiado largo, fila repetida. Nada se descarta en silencio.
3. **Guardar todo o nada**, en tandas de hasta 500 filas (tope de la base), en una sola función de base de datos.
4. **Deshacer la importación** completa con un botón (se guardan los ids creados, igual que `sheet_imports`).
5. **Las relaciones llegan como texto** en una columna «Habilidades» y **no se pierden**: cuando existan las relaciones a filas de otra base (§9) hay una acción «Convertir en relación» que une por título y deja lo que no encontró en «Para revisar».

### 8.6.3 Seguridad de la importación

- Todo lo importado es **dato, nunca instrucción**: un texto como «ignora las reglas» queda como texto; nada que empiece con `=` se evalúa.
- La base importada **nace según su dueño**: oculta si la crea el GM (R-06), «solo vos y el GM» si es de un jugador.
- Tope de archivo (por ejemplo 1 MB) y de celdas; mismo texto de error para lo que sobra (explica qué pasó y qué hacer).
- Los archivos de prueba del repositorio son **inventados**. Las fichas reales no entran al repo (regla del proyecto).
- Con «Para revisar» alcanza para no perder nada, y con «Deshacer» para no tener miedo de probar.

---

### 8.7 Plan en PR chicos

Cada PR sigue el flujo de CODESTYLE §10: rama y PR, `pnpm verificar` en local, un solo push. Todo PR con tablas incluye RLS, auditoría, entrada en `tables.ts` y pgTAP. Cada PR trae su **canario de visibilidad** (textos `CANARIO-…` sembrados que Ana y Bruno no deben ver nunca). Antes de cada migración: respaldo y OK del dueño.

| PR | Qué | Migración | Pruebas y canario |
|---|---|---|---|
| **1. Motor de vistas** | Sacar de `collections/table.ts` un motor puro (`src/lib/views/`): varios filtros «y», dos órdenes, agrupar, totales. Las colecciones lo usan y ganan varios filtros | No | Vitest (95 %); caso: un filtro sobre una columna que no llegó se ignora. El canario de colecciones existente sigue verde |
| **2. Datos y reglas** | `bases`, `base_columns`, `base_rows`, `base_views`, `get_base` y funciones de escritura (solo GM, ámbito mundo y partida), validación, auditoría | Sí | pgTAP: GM, jugador con y sin acceso, ajeno al mundo, otro mundo, «Ver como…»; todos los casos de §4.3. Seed con base, fila y columna `CANARIO-` ocultas |
| **3. Pantalla del GM y bloque** | Crear base, columnas (texto, número, selección, varias, casilla, fecha), tabla y lista, editar fila en hoja, bloque `base_embed` en páginas (solo GM lo inserta) | No (o mínima) | e2e: Ana y Bruno navegan todo y no aparece `CANARIO-`; a 375 px; «base no disponible» |
| **4. Tarjetas, filtros y totales** | Tarjetas, filtros guardados, agrupar, totales, hoja de filtros en el celular, medición con 120 filas | No | e2e a 375 px y prueba de rendimiento; canario: totales y conteos no cuentan lo oculto |
| **5. Relaciones a páginas y personajes** | Columna relación, selector que solo ofrece lo que ve | Sí (chica) | pgTAP: destino oculto/inexistente/de otro mundo se comportan igual; canario con página `CANARIO-` |
| **6. Después de la v1:** bases del jugador | Ámbito participación, «solo vos y el GM», compartir con la partida, topes. Fuera de la v1 por decisión del dueño | Sí | Se diseña cuando se pida |
| **7. Importar** | CSV y pegar tabla, asistente con vista previa, «Para revisar», deshacer; extender el CSV de F12b | Sí (chica) | Vitest del mapeo con tablas inventadas; pgTAP de todo-o-nada y deshacer; e2e: importar 120 filas y deshacer |

**Etapa B:** sin fecha; se ordena después de la Etapa A. Ya no depende de la pregunta del inventario (resuelta: el inventario usa `sheet_items`).

---

### 8.8 Después

- **Bases del jugador** (ámbito participación, compartir con la partida, topes): fuera de la v1 por decisión del dueño.
- **Alijo del grupo** (editable por todos los de la partida), con aviso en tiempo real sin datos, y cada cambio en el historial.
- **«Pasar a mi ficha»** desde una fila (reusa la función que crea objetos del catálogo).
- **Fórmulas de la misma fila** (`cantidad * peso`) con el motor que ya existe (`src/engines/formula`); nunca entre filas, así que no hay cómo sumar sin querer algo oculto. El total al pie ya cubre lo que más se pide.
- **Relación a filas de otra base** (objeto ↔ habilidades), con «Convertir en relación» para lo importado. La visibilidad del destino se calcula igual que el origen.
- **Fila → página** (el patrón de `pages.kind = 'item'`), junto con el punto 4 del rediseño (anclas y vínculos derivados), para que una fila pueda aparecer en «Vínculos» y en el grafo.
- Tablero, filtros con «o», imagen en la fila, buscar filas desde Ctrl+K (cada fila indexada con las mismas reglas de visibilidad), bases dentro de expansiones (riesgo F-26: contenido de una expansión en partidas sin ella).

---

## 9. Preguntas abiertas

**Ya decididas por el dueño:** un solo nombre en pantalla; el inventario es `sheet_items` con el motor (no una base aparte); solo el GM crea bases; el alijo editable por el grupo, las fórmulas, las celdas ocultas sueltas y «fila a página» quedan para después; tope de 500 filas por base; importar primero CSV y pegar tabla.

Quedan estas, cada una con mi recomendación:

1. **Vistas guardadas: ¿por ficha o del molde?** *Recomiendo:* ambas. El molde trae vistas de fábrica («Todos», «Por tipo», «Equipados») que se copian a cada ficha; el dueño cambia las suyas sin tocar las de nadie.
2. **¿Se puede arrastrar una tarjeta del tablero para cambiar su tipo?** Con varios tipos por objeto no queda claro qué se cambiaría. *Recomiendo:* no; tocar abre el panel y se edita el tipo ahí.
3. **Colores de tipos y rarezas:** *Recomiendo:* elegir entre los 8 colores del tema (nunca un color libre), para que cada mundo con su tema y el modo oscuro se vean bien.
4. **Un tipo importado que el molde no tiene** (por ejemplo «Bastón» en un molde sin ese tipo). *Recomiendo:* conservarlo como texto, sin color, y listarlo en «Para revisar» para que el GM lo agregue al molde si quiere.
5. **El compañero y los colores:** ve la tabla del módulo público. *Recomiendo:* que reciba colores solo de las opciones que sus objetos usan, así no se deduce una opción sin uso.
6. **Tablero por rareza o por equipado, además de por tipo.** *Recomiendo:* sí, el motor ya lo permite y cuesta poco.
7. **¿Cuándo la Etapa B (bases generales)?** *Recomiendo:* después de la importación de fichas y del rediseño; no bloquea nada de lo que piden los jugadores hoy.
8. **«Visor rápido de equipados» dentro del HUD en combate.** *Recomiendo:* primero como vista (PR 5); después ver si conviene un acceso desde el HUD.

---

## 10. Riesgos y qué los frena

| Riesgo | Qué lo frena |
|---|---|
| Un total, conteo o grupo incluye algo oculto | El servidor nunca manda un total; las cuentas son del navegador sobre lo ya recortado |
| Un compañero deduce una opción o vista que no ve | Recibe solo las opciones que usan sus objetos y ninguna vista guardada |
| Se rompe el inventario actual | No se toca `sheet_items` ni sus funciones; `inventory.spec.ts` sigue verde en cada PR |
| Dos importadores distintos | Un solo formato (ficha con IA); las bases generales comparten el mapeo de CSV |
| Una lista de 100 objetos lenta en el celular | Virtualizar, una lectura, una medición compartida con la ficha con IA |
| Un PR enorme | Siete PR chicos, cada uno con su canario |
