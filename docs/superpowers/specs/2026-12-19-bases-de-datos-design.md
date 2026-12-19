# Bases de datos dentro de las páginas (inventarios primero)

**Estado:** borrador para que el dueño lo lea y conteste las preguntas del final. Solo diseño, sin código. Todo ejemplo es inventado.
**Pedido por:** el dueño (2026-12-19). Los jugadores dejan Notion y Obsidian: las tablas con las que hoy llevan sus objetos tienen que sentirse igual de bien acá.
**No es:** el editor de texto (otra sesión mejora TipTap: formatos, arrastre y la «tabla simple» de texto) ni la ficha del personaje. Las tres cosas se tocan, pero no se pisan (ver «Qué se reutiliza»).

---

## 1. Lo primero: ya tenemos casi la mitad

Antes de inventar nada conviene saber que la wiki **ya tiene bases de datos**; se llaman **colecciones** (DB-01 a DB-12 en [SPECS.md](../../SPECS.md), F4):

| Ya existe | Dónde |
|---|---|
| Columnas con tipo: texto, número, selección, varias etiquetas, casilla, fecha del calendario del mundo, relación a páginas, fórmula, imagen, audio, tirada | `property_definitions`, `src/lib/infobox/` |
| Vistas guardadas: tabla, galería y línea de tiempo; un filtro, un orden, agrupar, columnas escondidas, anchos | `collection_views`, `src/lib/collections/views.ts` |
| Tabla con filas «virtualizadas» (solo se dibujan las que se ven), edición en bloque, importar y exportar CSV | `src/components/collections/*` |
| Bloque que incrusta una colección en una página (ED-09) | `collection-embed.tsx` |
| Seguridad por columna y por celda, y la lectura ya recortada por la base | `get_collection_entries` (PERMISSIONS F-07) |

Lo que **no** existe, y por eso hoy no sirve para reemplazar Notion en un inventario:

1. **Solo el GM crea y edita** colecciones. Un jugador no puede tener una tabla propia (ROLE-09: el jugador no crea páginas).
2. **Cada fila es una página completa.** Para 100 objetos son 100 páginas con sus propiedades: pesado de guardar, de leer y de revisar permisos, y las filas «livianas» (un objeto con tres datos) no caben.
3. **Un solo filtro a la vez**, un solo orden, sin totales abajo (el peso total de la mochila, la cantidad de usos).
4. **La tabla no está pensada para el celular** (se desplaza de costado y se edita en la celda).
5. **El inventario de la ficha es otra cosa** y vive aparte (`sheet_items`).

Conclusión del diseño: **no se construye un segundo sistema de cero.** Se agrega un tipo de base **«liviana»** (filas que no son páginas, que puede tener cualquier dueño) que **usa el mismo motor de vistas** que las colecciones, y se mejora ese motor para las dos.

---

## 2. Qué es una base (versión 1)

Una **base** es una tabla dentro del mundo. Se ve como un bloque en cualquier página y también en su propia pantalla.

- **Filas.** Cada fila es un registro liviano con un título y valores. No es una página: no sale en el árbol, en la búsqueda global ni en el grafo (igual que hoy la página de un objeto, `pages.kind = 'item'`).
- **Columnas** con tipo. Una base tiene hasta 30 columnas.
- **Vistas.** Se guardan por base.
- **Dueño** (los tres niveles de [informacion-del-jugador](2026-12-19-informacion-del-jugador-design.md)):

| Ámbito | Quién la crea | Quién la ve | Quién edita |
|---|---|---|---|
| **Del mundo** | GM | Lo que el GM revele (nace oculta) | GM |
| **De una partida** (ej. botín o tienda de «Los Lobos») | GM | Lo que el GM revele, solo esa partida | GM |
| **Del jugador** (por participación; su mochila extra, sus reliquias conocidas) | El jugador | Él y el GM; puede compartirla con su partida | Él (y el GM) |

El GM siempre lee todo, también lo privado del jugador; la pantalla dice «Solo vos y el GM», nunca «secreto» (decisión ya tomada).

### 2.1 Tipos de columna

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

### 2.2 Vistas

| Vista | v1 | Para qué |
|---|---|---|
| **Tabla** | Sí | Escritorio; en el celular con la primera columna fija |
| **Lista** | Sí | La vista del celular: una línea por fila |
| **Tarjetas** (galería) | Sí | Reusa la galería de colecciones |
| Tablero (columnas por estado, arrastrar) | No | Después, si lo piden |
| Línea de tiempo | No | Ya existe para colecciones; se suma si hace falta |

En cada vista: **filtros** (varios, todos deben cumplirse; «o» queda para después), **orden** (hasta 2 criterios), **agrupar** por selección, casilla o relación, **columnas visibles**, y **totales al pie** (contar, sumar, promedio, mínimo, máximo) para columnas de número.

Una vista guardada la crea quien edita la base. Un jugador que mira una base que no es suya puede filtrar y ordenar «para mirar», pero eso no se guarda (así nadie cambia la vista de los demás).

### 2.3 Qué queda para después

Fórmulas, relación a filas de otra base, tablero, «convertir una fila en página», que una fila aparezca en el grafo o en los vínculos de la página relacionada, buscar filas desde Ctrl+K, bases dentro de una expansión, ocultar una celda suelta (hoy solo filas y columnas), filtros con «o», imagen en la fila.

---

## 3. Qué se reutiliza y qué no se duplica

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

### 3.1 Qué NO reemplaza: el inventario de la ficha

El inventario de la ficha (`sheet_items`, `sheet_abilities`, monedas, espacios, equipar, efectos, dar a un compañero, catálogo del mundo) tiene **reglas** que una tabla no tiene: equipar con límite de espacio, sumar efectos a los números del personaje, usar una habilidad que gasta recursos, convertir monedas. **Se queda donde está.** Convertirlo en una base obligaría a rehacer todo eso y a repetir sus pruebas.

| Para qué cosa… | Se usa |
|---|---|
| Lo que el personaje **lleva y usa** (equipa, suma efectos, tiene usos y habilidades) | **La ficha** (`sheet_items`). La mudanza de Katu va por los PR 4 a 6 de [ficha con tu IA](2026-12-19-ficha-con-tu-ia-design.md) |
| Leer, buscar, filtrar y agrupar esa lista a 100 objetos en el celular | El **motor de vistas** de esta spec (PR 1), aplicado en el PR 7 de la ficha con IA. No se hace dos veces |
| **Alijo del grupo**, botín por repartir, tienda de un NPC, «mochila de viaje» que no cuenta para los espacios, biblioteca de reliquias que un jugador conoce, bestiario propio | **Una base** |
| Lore y entradas con texto largo e imágenes (razas, criaturas, facciones) | **Una colección** (cada fila es una página) |

Un paso posterior (§9): botón «Pasar a mi ficha» en una fila de base, que llama a la misma función de crear objeto que ya usa el catálogo. Así lo repartido del botín entra a la ficha sin copiar a mano.

---

## 4. Permisos

Se lee con [PERMISSIONS.md](../../PERMISSIONS.md) al lado. La regla madre: **el secreto no viaja**. Todo se decide en la base de datos; la pantalla solo dibuja lo que llegó.

### 4.1 Cómo se guarda

Tres tablas nuevas, todas con RLS, auditoría y `world_id`:

- `bases`: `world_id`, `scope` (`world`, `playthrough`, `participation`), `playthrough_id`, `participation_id`, `name`, `icon`, `visibility`, `visible_to`, `editable_by` (`gm` o `owner`; `party` en v1.5).
- `base_columns`: `base_id`, `key`, `label`, `type`, `config`, `position`, `visibility`, `visible_to`.
- `base_rows`: `base_id`, `title`, `values` (un solo `jsonb`, clave = columna), `notes`, `position`, `visibility`, `visible_to`, `deleted_at`.
- Las vistas guardadas se agregan como `base_views` (mismo esquema que `collection_views`).

Las filas guardan los valores en **un solo `jsonb`** y no una fila por celda: 100 filas se leen en una consulta y se revisan permisos una vez por fila, no una por celda.

**Nadie toca las tablas directo.** Lecturas con `get_base` y escrituras con funciones `security definer` (`search_path = ''`, comentario `-- DEFINER`, sin `execute` para `anon`), como la ficha, el inventario y el grafo.

### 4.2 Reglas de lectura

- Visibilidad efectiva de una fila = la de la **base** ∩ la de la **fila**. Una columna = la de la **base** ∩ la de la **columna**. Misma tabla `combine()` de PERMISSIONS §3.5, mismas audiencias expandidas a participaciones.
- `get_base` calcula **una vez** qué ve quien pregunta (`viewer_scope` + `scope_sees`, CODESTYLE §6) y devuelve **columnas y filas ya recortadas**, y por fila **solo los valores de columnas visibles**. No manda `visible_to` a un jugador (solo el booleano que corresponda), ni la expansión del `visible_to` de nadie.
- «Ver como…»: `p_as_participation` solo lo respeta si quien llama es GM del mundo; si lo manda un jugador se ignora en silencio. En «Ver como…» no hay herramientas y las acciones se rechazan.
- Una base de otro mundo, borrada, inexistente u oculta responde **lo mismo**: «Base no disponible» (como el bloque «Mazmorra no disponible»). Nunca «sin permiso».
- El bloque que incrusta una base en una página muestra ese mismo texto cuando no se puede leer, sin nombre ni conteo.

### 4.3 Lo que un jugador no debe poder deducir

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

### 4.4 Quién escribe

| Acción | GM | Jugador (base propia) | Jugador (base ajena) |
|---|---|---|---|
| Crear, borrar o cambiar columnas | Sí | Sí, en sus bases | No |
| Crear, editar y borrar filas | Sí | Sí, en sus bases | No (v1.5: solo en un alijo marcado `party`) |
| Cambiar visibilidad de base, columna o fila | Sí | Solo «compartida con mi partida» en su base | No |
| Guardar vistas | Sí | Sí, en sus bases | No (filtra sin guardar) |

Cambiar el **esquema** (columnas) lo hace quien lo ve **todo** (el GM o el dueño de la base). Así nadie descubre una columna oculta porque «ya existe una con ese nombre».

Las escrituras **mezclan** en vez de pisar: cambiar el valor de una columna actualiza solo esa clave del `jsonb` (`values || patch`). Dos personas que cambian columnas distintas de la misma fila no se pisan, como en el inventario («escribir en la cantidad no se pisa con un aviso en tiempo real»).

### 4.5 Validación

Los valores se validan **dos veces**: en la acción (zod, CODESTYLE §5) y en la base (`base_values_valid`): clave de columna que exista y sea visible para quien escribe, tipo correcto, una opción de selección que exista, números dentro del rango, texto con tope, `values` de hasta 8 KB. Un dato inválido da `22023`. Tope: **500 filas por base** (jugador: 300) y 30 columnas, para quedar bajo el corte de 1 000 filas de la API (ROADMAP, «Rendimiento»). Un texto que empieza con `=` o `@` se guarda como texto, nunca se evalúa (lección de F12b).

---

## 5. Rendimiento y el celular a 375 px

**Meta:** una base de 100 filas (y 500 como techo) se abre sin tirones en un celular de gama media, y escribir una cantidad se siente instantáneo.

- **Una sola lectura** por base (`get_base`, un `jsonb`): 100 filas × 12 columnas pesan unos 30 a 60 KB. Sin una consulta por fila.
- **Filtrar, ordenar y agrupar en el navegador**, sobre lo ya recortado. Es lo que hace hoy la colección y es lo que hace seguras las cuentas (§4.3).
- **Virtualizar** tabla y lista con `useVirtualRows` (altura fija de fila). Las tarjetas se dibujan de a 40 con «Mostrar más», porque su altura varía.
- **Guardar sin trabar:** el cambio se ve al instante (optimista), se guarda con una espera corta, y si falla se deshace en pantalla con aviso. Un toque en una casilla no pisa lo que cambió otro (ver el caso de `e2e/inventory.spec.ts`).
- **Prueba de rendimiento antes de dar por buena la v1**, con el mismo arnés de F12e (`src/lib/rendimiento`): una base **inventada** de 120 objetos (nombres como «Daga de ejemplo 14») sembrada solo en la base de pruebas. Umbrales que se fijan antes de construir: abrir la pantalla, escribir en el buscador, aplicar un filtro y cambiar de vista, en 4G simulada y CPU lenta. La salvedad conocida: hoy una página de 200 bloques tarda ~6,5 s por la hidratación; un bloque de base debe cargarse **después** del resto de la página para no empeorarlo.

### 5.1 A 375 px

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

## 6. Cómo se ve cada caso de uso (v1)

1. **Alijo de la partida (GM).** El GM crea la base en «Los Lobos», columnas: Nombre, Tipo (selección), Cantidad (número), Peso (número), Quién lo tiene (relación a personaje). Nace oculta. Revela filas de a una a medida que se hallan; el jugador ve solo esas.
2. **Tienda de un NPC.** Una base del mundo incrustada en la página del NPC, con la columna «Precio» oculta hasta que el GM la revela.
3. **Mochila extra de un jugador.** Base propia: «Solo vos y el GM». Si quiere, la comparte con la partida.
4. **Reliquias que conozco.** Base propia con tipo y notas; más adelante se vincula con la página base (spec de información del jugador).

---

## 7. Importar desde Notion y Obsidian

**Principio** (ya decidido el 2026-12-19): importar es una **mudanza**, nunca sincronizar.

### 7.1 El caso de Katu: unos 100 objetos con habilidades propias

Son dos cosas distintas y entran por dos puertas:

- **Lo que el personaje lleva y usa** (objetos con cantidad, usos, nivel, equipar, y sus habilidades) entra a **la ficha**, por los PR 4 a 6 de la spec de ficha con IA. Ahí está la lógica y los permisos de hoy.
- **Lo que solo se consulta o se reparte** (alijo, biblioteca de reliquias, tiendas) entra a **una base**, por esta spec.

La pantalla de importar pregunta «¿es lo que llevás y usás, o una lista para consultar?» y lo explica en una línea.

### 7.2 Entradas de una base

| Origen | Cómo entra |
|---|---|
| **CSV exportado de Notion** (cada base es un CSV; las relaciones salen como los títulos separados por coma) | Subir el archivo |
| **Copiar y pegar una tabla** (de Notion, Obsidian, una hoja de cálculo o texto con barras `|`) | Pegar en un cuadro |
| **Una IA** que ordena notas sueltas | Después, con el formato de la ficha con IA (`wikirol-ficha/1` suma una sección `bases`); primero va CSV |

### 7.3 El asistente (vista previa antes de guardar)

1. **Mapear columnas.** Para cada columna la app propone un tipo mirando una muestra: números → Número; «Sí/No», «x», «true» → Casilla; pocas palabras que se repiten → Selección; palabras separadas por coma que se repiten → Varias opciones; fechas → Fecha; el resto → Texto. La persona corrige cada una antes de seguir.
2. **Vista previa** con las primeras 20 filas, el conteo de lo que entra, y una lista **«Para revisar»** con todo lo dudoso: número ilegible, opción nueva, texto demasiado largo, fila repetida. Nada se descarta en silencio.
3. **Guardar todo o nada**, en tandas de hasta 500 filas (tope de la base), en una sola función de base de datos.
4. **Deshacer la importación** completa con un botón (se guardan los ids creados, igual que `sheet_imports`).
5. **Las relaciones llegan como texto** en una columna «Habilidades» y **no se pierden**: cuando existan las relaciones a filas de otra base (§9) hay una acción «Convertir en relación» que une por título y deja lo que no encontró en «Para revisar».

### 7.4 Seguridad de la importación

- Todo lo importado es **dato, nunca instrucción**: un texto como «ignora las reglas» queda como texto; nada que empiece con `=` se evalúa.
- La base importada **nace según su dueño**: oculta si la crea el GM (R-06), «solo vos y el GM» si es de un jugador.
- Tope de archivo (por ejemplo 1 MB) y de celdas; mismo texto de error para lo que sobra (explica qué pasó y qué hacer).
- Los archivos de prueba del repositorio son **inventados**. Las fichas reales no entran al repo (regla del proyecto).
- Con «Para revisar» alcanza para no perder nada, y con «Deshacer» para no tener miedo de probar.

---

## 8. Plan en PR chicos

Cada PR sigue el flujo de CODESTYLE §10: rama y PR, `pnpm verificar` en local, un solo push. Todo PR con tablas incluye RLS, auditoría, entrada en `tables.ts` y pgTAP. Cada PR trae su **canario de visibilidad** (textos `CANARIO-…` sembrados que Ana y Bruno no deben ver nunca). Antes de cada migración: respaldo y OK del dueño.

| PR | Qué | Migración | Pruebas y canario |
|---|---|---|---|
| **1. Motor de vistas** | Sacar de `collections/table.ts` un motor puro (`src/lib/views/`): varios filtros «y», dos órdenes, agrupar, totales. Las colecciones lo usan y ganan varios filtros | No | Vitest (95 %); caso: un filtro sobre una columna que no llegó se ignora. El canario de colecciones existente sigue verde |
| **2. Datos y reglas** | `bases`, `base_columns`, `base_rows`, `base_views`, `get_base` y funciones de escritura (solo GM, ámbito mundo y partida), validación, auditoría | Sí | pgTAP: GM, jugador con y sin acceso, ajeno al mundo, otro mundo, «Ver como…»; todos los casos de §4.3. Seed con base, fila y columna `CANARIO-` ocultas |
| **3. Pantalla del GM y bloque** | Crear base, columnas (texto, número, selección, varias, casilla, fecha), tabla y lista, editar fila en hoja, bloque `base_embed` en páginas (solo GM lo inserta) | No (o mínima) | e2e: Ana y Bruno navegan todo y no aparece `CANARIO-`; a 375 px; «base no disponible» |
| **4. Tarjetas, filtros y totales** | Tarjetas, filtros guardados, agrupar, totales, hoja de filtros en el celular, medición con 120 filas | No | e2e a 375 px y prueba de rendimiento; canario: totales y conteos no cuentan lo oculto |
| **5. Relaciones a páginas y personajes** | Columna relación, selector que solo ofrece lo que ve | Sí (chica) | pgTAP: destino oculto/inexistente/de otro mundo se comportan igual; canario con página `CANARIO-` |
| **6. Bases del jugador** | Ámbito participación, «solo vos y el GM», compartir con la partida, topes | Sí | pgTAP: Bruno nunca lee la de Ana; dejar de compartir la oculta al instante; el GM sí la lee. **Depende** del PR 1 de información del jugador (diario y secciones) |
| **7. Importar** | CSV y pegar tabla, asistente con vista previa, «Para revisar», deshacer; extender el CSV de F12b | Sí (chica) | Vitest del mapeo con tablas inventadas; pgTAP de todo-o-nada y deshacer; e2e: importar 120 filas y deshacer |

**Versión 1 = PR 1 a 7.** Los PR 1 y 2 no tocan pantallas del rediseño y se pueden hacer ya; el PR 3 en adelante conviene ordenarlo con el rediseño (puntos 2 y 4) para no rehacer la barra y los paneles.

---

## 9. Después de la v1

- **Alijo del grupo** (editable por todos los de la partida), con aviso en tiempo real sin datos, y cada cambio en el historial.
- **«Pasar a mi ficha»** desde una fila (reusa la función que crea objetos del catálogo).
- **Fórmulas de la misma fila** (`cantidad * peso`) con el motor que ya existe (`src/engines/formula`); nunca entre filas, así que no hay cómo sumar sin querer algo oculto. El total al pie ya cubre lo que más se pide.
- **Relación a filas de otra base** (objeto ↔ habilidades), con «Convertir en relación» para lo importado. La visibilidad del destino se calcula igual que el origen.
- **Fila → página** (el patrón de `pages.kind = 'item'`), junto con el punto 4 del rediseño (anclas y vínculos derivados), para que una fila pueda aparecer en «Vínculos» y en el grafo.
- Tablero, filtros con «o», imagen en la fila, buscar filas desde Ctrl+K (cada fila indexada con las mismas reglas de visibilidad), bases dentro de expansiones (riesgo F-26: contenido de una expansión en partidas sin ella).

---

## 10. Preguntas abiertas para el dueño

Cada una con mi recomendación. Si algo no se entiende, se explica de nuevo con un ejemplo.

1. **¿Una cosa o dos?** Hoy la wiki tiene «colecciones» (cada fila es una página completa, para el lore). Esta spec agrega «bases» (filas livianas, para listas e inventarios). *Recomiendo:* dos por ahora, con un solo nombre en pantalla («Base de datos») y una pregunta al crearla: «¿cada fila es una página completa o una fila simple?». Más adelante se pueden juntar.
2. **El inventario de Katu, ¿dónde vive?** Si el personaje lo usa (equipar, efectos, usos), tiene que estar en la ficha. Si es una lista para consultar, va en una base. *Recomiendo:* lo que el personaje lleva y usa va a la ficha (PR 4 a 6 de la IA); la base queda para el alijo, la tienda y la biblioteca.
3. **¿Los jugadores pueden crear sus propias bases?** Hoy un jugador no crea nada. *Recomiendo:* sí, en su espacio: solo él y el GM la ven, y puede compartirla con la partida. Tope de 10 bases y 300 filas por jugador, para cuidar el espacio gratis.
4. **¿Todos pueden editar el alijo del grupo?** *Recomiendo:* sí, pero no en la v1; primero que el GM lo maneje solo, y después abrirlo con historial de quién cambió qué.
5. **¿Cuántas filas como máximo?** *Recomiendo:* 500 por base (300 las de un jugador). Alcanza para los 100 objetos de Katu con mucho margen y queda bajo el límite de la API.
6. **¿Ocultar una celda suelta o solo filas y columnas?** Las colecciones ya ocultan celdas sueltas. *Recomiendo:* en la v1 solo filas y columnas (es más simple de explicar y de probar); la celda suelta se suma si la piden.
7. **¿Fórmulas en la v1?** *Recomiendo:* no. Los totales al pie cubren «cuánto pesa todo». Las fórmulas de la misma fila llegan después.
8. **¿Qué se importa primero?** *Recomiendo:* CSV de Notion y pegar una tabla (de Notion u Obsidian); el formato para IAs después, compartido con la ficha, para no hacer dos formatos distintos.
9. **¿Las filas livianas tienen que poder convertirse en página?** *Recomiendo:* sí, pero más adelante y junto con el rediseño (vínculos y anclas); en la v1 una fila tiene un título, sus columnas y unas notas.
10. **¿Cuándo?** El rediseño y la mudanza de fichas están en marcha. *Recomiendo:* hacer ya los PR 1 y 2 (no tocan pantallas), y el resto después de que el rediseño deje barra y paneles; la importación de fichas con IA (que trae a Katu) va primero porque es lo que bloquea «en producción».

---

## 11. Riesgos y qué los frena

| Riesgo | Qué lo frena |
|---|---|
| Una cuenta (total, conteo, grupo) incluye algo oculto | Las cuentas son del navegador, sobre lo ya recortado; el servidor nunca manda un total |
| Una columna oculta se delata por su nombre, opciones o una vista guardada | No viaja; la vista que la usa tampoco |
| Dos sistemas parecidos (colección y base) confunden | Un nombre en pantalla y una pregunta al crear; juntarlos más adelante |
| Una lista de 100 objetos se siente lenta en el celular | Una lectura, virtualizar, medir con una base inventada de 120 antes de dar por buena la v1 |
| Pisar lo que escribió otro | Escrituras que mezclan por columna, no por fila entera |
| Un PR enorme que nadie puede revisar | Siete PR chicos, cada uno con su canario |
| Se duplica el inventario de la ficha | No se toca `sheet_items`; el motor de vistas es lo único compartido |
