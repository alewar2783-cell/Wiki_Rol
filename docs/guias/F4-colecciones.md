# Guía F4 — Colecciones, plantillas y expansiones

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo (ROADMAP F4): que el GM pueda tener **listas grandes de cosas parecidas** (un bestiario, un catálogo de
> objetos, las facciones…) y verlas como **tabla** o como **galería**; que las páginas nuevas salgan de **plantillas**;
> y que haya **expansiones** (DLC) cuyo contenido solo existe en las partidas donde las activas.
> **DoD:** un bestiario de 300 criaturas editable en tabla y visible como galería; nuevas criaturas salen de una
> plantilla; una expansión con 20 criaturas nuevas solo aparece en la partida donde la activaste.

Como en las fases anteriores, todo se hace **en local** y cada parte se prueba (tests + navegador + canario) antes de seguir.

## Partes

| Parte | Qué | Estado |
|---|---|---|
| **F4.1** | Base de datos de colecciones: tabla `collections`, columnas (`property_definitions` de colección), tipos nuevos **Etiquetas** (multi-select) y **Relación**, visibilidad de columna y de celda, enlaces de relación (backlinks), `get_collection_entries` filtrada por permisos; bestiario de 300 criaturas en el mundo demo + 34 tests pgTAP | ✅ |
| **F4.2** | **Vista Tabla**: la carpeta de la colección muestra la tabla; editar celdas en línea, ordenar, filtrar, agrupar, cambiar varias filas a la vez, añadir/renombrar/ocultar columnas, crear entradas; solo se dibujan las filas que se ven (virtualizada) + 7 tests pgTAP | ✅ |
| **F4.3** | **Vista Galería**, **vistas guardadas** (nombre, filtros, orden, columnas) y el **bloque "vista de colección"** para incrustar una tabla o galería dentro de cualquier página + 10 tests pgTAP | ✅ |
| **F4.4** | **Plantillas**: crear, "Guardar página como plantilla", "Nueva página desde plantilla" y plantilla por defecto de una colección + 18 tests pgTAP | ✅ |
| **F4.5** | **Expansiones (DLC)**: crear, asignarles páginas, columnas y plantillas, habilitar por campaña, activar/desactivar por partida, insignia; su contenido no existe para las demás partidas + 29 tests pgTAP | ✅ |
| **F4.6** | **Lore de campaña** (ámbito de una página: mundo, campaña o partida), expansión de 20 criaturas en el mundo demo, canario ampliado y comprobación del DoD + 7 tests pgTAP | ✅ |

## Decisiones

- **Una colección vive en una carpeta.** Al convertir una carpeta en colección, esa carpeta pasa a mostrar la tabla o la
  galería en lugar de la lista de subpáginas. Cada entrada es una **página completa** (con su lienzo y su Infobox, DB-01) y
  pertenece como mucho a una colección. En el árbol de la izquierda las entradas no se listan una por una (con 300
  criaturas no se podría usar): aparece la carpeta con el número de entradas.
- **Las columnas son propiedades compartidas.** Una columna es una `property_definition` de la colección (en lugar de una
  página). Aparece sola en la Infobox de cada entrada (DB-03), junto a sus propiedades sueltas, que siguen funcionando igual.
- **Quién ve una celda** = quien ve la entrada **y** la columna **y** la propia celda (PERM-06). Ejemplo: la columna
  "Debilidad secreta" oculta solo la ve el GM; una celda concreta ("Debilidad" del Dragón) se puede ocultar aunque la
  columna se vea. Lo oculto **no viaja**: la base no manda esa columna o ese valor, así que el jugador tampoco puede
  ordenar ni filtrar por ella (DB-11).
- **Tipos nuevos en F4:** **Etiquetas** (varias opciones a la vez) y **Relación** (enlaza con otras páginas, opcionalmente
  solo de una colección; una o varias). Las relaciones crean enlaces como las menciones: aparecen en "Páginas que mencionan
  esto" y, si la página enlazada está oculta para ti, ves `???` (DB-06). Fórmula y Tirada llegan con los dados (F5),
  Fecha con los calendarios (F11) y Audio con el audio (F8).
- **Ordenar, filtrar y agrupar se hace en el navegador**, con lo que ya llegó filtrado por la base. Para cientos o pocos
  miles de filas es instantáneo y no hay riesgo: lo que no puedes ver nunca llegó.
- **Solo el GM cambia colecciones, vistas y plantillas** (PERMISSIONS §2). Los jugadores ven las vistas con las filas y
  columnas que les tocan, y pueden ordenar o filtrar para ellos sin guardar.
- **Las plantillas copian, no enlazan** (TPL-03, E-02): cambiar una plantilla no cambia las páginas ya creadas con ella.
- **Expansiones:** se siguen PERMISSIONS §3.9. Una página, columna o plantilla con expansión solo existe para las
  participaciones de las partidas donde está **activa**: la base recorta su visibilidad efectiva a esas participaciones.
  Dentro de esas partidas, cada cosa sigue naciendo oculta (X-02). Activar o desactivar recalcula la visibilidad sola.
- **Pendiente para más adelante:** bloques sueltos de expansión dentro de páginas del juego base y expansiones que
  **cambian** información (EXP-09, X-07), propiedades de ficha de expansión (EXP-05, llega con las fichas en F5),
  relaciones bidireccionales automáticas (DB-05), importar/exportar CSV (DB-12) y plantillas de ejemplo (TPL-05).

## Cómo funcionan las colecciones por dentro (F4.1)

- **Tablas nuevas:** `collections` (una fila por colección, apunta a su carpeta con `root_page_id`). Las páginas tienen
  `collection_id` (de qué colección son entrada) y las propiedades pueden ser de una página (`page_id`) **o** de una
  colección (`collection_id`), nunca de las dos.
- **Una celda** es una fila de `page_property_values` (página + columna). Un trigger comprueba que la columna sea de la
  colección de esa página. Si una página sale de la colección, sus celdas se borran.
- **Visibilidad efectiva de una celda** = la de la página ∩ la de la columna ∩ la suya (se calcula sola con triggers, como
  en los bloques). Si cambias quién ve una entrada o una columna, sus celdas se recalculan.
- **Relaciones:** se guardan como `{"page_ids": [...]}`. Antes de guardar, la base las limpia (solo páginas del mismo mundo,
  sin repetir, sin apuntarse a sí misma, de la colección destino si la columna lo pide, y una sola si la columna es "de una
  sola página"). Después, un trigger escribe un enlace `relation` por cada página en `links`.
- **Leer:** `get_collection_entries(colección)` devuelve las columnas que quien lee puede ver y las entradas que puede ver,
  cada una con sus celdas visibles. Una relación llega como `{"pages": [{"id", "title"}, {"hidden": true}]}`: la página
  oculta llega sin id ni título. Para ir rápido (300 entradas en ~150 ms) usa la misma regla que `can_see` calculada una
  sola vez (`viewer_scope`/`scope_sees`, como la búsqueda de F3).
- **Infobox:** `get_page_infobox` añade arriba las columnas de la colección (marcadas `collection`). En una columna, el GM
  elige quién ve la **celda** de esa entrada; el nombre y quién ve la columna entera se cambian desde la tabla (F4.2).
- **Backlinks y búsqueda:** las relaciones salen en "Páginas que mencionan esto" ("La enlaza en su propiedad «Aparece en»")
  solo si ves esa celda. La búsqueda encuentra el texto de las celdas (y el nombre de las opciones y etiquetas), pero no el
  nombre de la columna: si no, buscar "nivel" devolvería todo el bestiario.
- **Árbol:** las entradas no se listan en el árbol de la izquierda; la carpeta de la colección muestra un ícono de tabla y
  el número de entradas que puedes ver.
- **Mundo demo:** la carpeta **Bestiario** tiene 300 criaturas (288 visibles para los jugadores). La columna "Debilidad
  secreta" solo la ve el GM, y la celda "Notas" de "Lobo de hielo" está oculta. Cada criatura "Aparece en" Puerto Niebla,
  la Fortaleza de Hierro (solo Los Lobos) o el Oasis de Sal (solo Arena → Ana ve `???`).

## La vista Tabla (F4.2)

- **Dónde está:** al abrir la carpeta de una colección (por ejemplo **Bestiario**) aparece la tabla en lugar de la lista de
  subpáginas. Para crear una colección: en una carpeta, **Herramientas del GM → Convertir en colección** (sus subpáginas
  pasan a ser entradas). "Dejar de ser colección" la deshace (las páginas se quedan; las columnas y sus valores se borran).
- **Todos (GM y jugadores):** buscar en la colección (en el nombre y en todas las celdas, sin tildes), **filtrar** por una
  columna (una opción, una etiqueta, Sí/No, o números como `>5`, `<=3` o `3-8`), **agrupar** por una columna de opciones,
  etiquetas o casilla, **ordenar** pulsando el nombre de una columna (sube, baja, sin orden) y **cambiar el ancho**
  arrastrando el borde de la cabecera. Nada de esto se guarda (las vistas guardadas llegan en F4.3).
- **Solo el GM:**
  - **Editar una celda:** clic en ella. Texto y número se guardan con Enter o al salir (Escape cancela); opciones,
    etiquetas y relaciones, con cada cambio; la casilla se marca con un clic. Las imágenes se cambian en la página.
  - **Columnas:** el botón **+** de la cabecera añade una; el **⋯** de cada columna abre su menú: nombre, opciones,
    a qué colección enlaza una relación y si admite varias, **quién la ve** (ocultarla o revelarla a algunos), moverla
    a izquierda/derecha y borrarla.
  - **Varias filas a la vez:** marca las casillas de la izquierda (o la de la cabecera para todas las que se ven) y aparece
    una barra para poner el mismo valor en una columna, **Revelar a todos** u **Ocultar**. Lo hacen dos funciones de la base
    (`set_cell_values` y `set_pages_visibility`) que se ejecutan con tus permisos: si un jugador las llamara, las reglas
    RLS no le dejarían cambiar nada.
  - **Nueva entrada:** el campo de debajo de la tabla crea una página dentro de la colección. Nace oculta, como todas.
  - Indicadores: candado en las entradas ocultas, ojo en las reveladas a algunos, candado pequeño en las celdas ocultas
    y un ojo tachado en las columnas ocultas.
- **Virtualizada:** de 300 filas solo se dibujan las ~40 que caben en la caja (más unas pocas por arriba y por abajo); al
  hacer scroll se cambian. Por eso va igual de fluida con 300 que con 3 000.
- **El jugador** recibe la tabla ya recortada por la base: sin las entradas, columnas ni celdas que no puede ver. El test
  canario abre el Bestiario como Ana y comprueba que llegan 288 criaturas y no la columna "Debilidad secreta".

## Galería, vistas guardadas y bloque incrustado (F4.3)

- **Tabla o galería:** los botones **Tabla / Galería** de la barra cambian cómo se ve la colección. Cada tarjeta muestra
  la imagen de la entrada (la primera pestaña de imagen de su Infobox que puedes ver o, si no hay, la primera columna de
  tipo imagen; si no, su ícono), su nombre y hasta **3 propiedades**. En **Columnas** eliges qué propiedades salen en las
  tarjetas y su tamaño (pequeñas, medianas, grandes). En la tabla, **Columnas** sirve para esconder columnas en esa vista.
- **Vistas guardadas:** arriba aparecen las pestañas **Todas** y las vistas que guardó el GM. Una vista recuerda tabla o
  galería, filtro, orden, agrupación, columnas escondidas, anchos y tarjetas (no la búsqueda de texto, que es del momento).
  El GM crea una con **Guardar como vista…**, guarda cambios con **Guardar cambios** (aparece cuando cambias algo) y la borra
  con la papelera. Todos pueden usar las vistas; cada uno puede ordenar y filtrar para sí sin guardarlo.
- **Seguridad (DB-11):** el GM podría guardar un filtro sobre una columna oculta (por ejemplo "Debilidad contiene plata").
  Por eso la configuración de las vistas **no se puede leer directamente**: llega con la colección y, a quien no es GM,
  **recortada** a las columnas que ve (`view_config_for`). En el mundo demo, la vista "Notas del GM" hace eso; Ana la ve
  sin el filtro (le salen las 288) y el canario comprueba que el texto del filtro nunca le llega.
- **Bloque "Vista de colección" (ED-09):** en el editor escribe `/colección` y elige la colección (y, si tiene, con qué
  vista empieza). Muestra la tabla o la galería dentro de la página, en una caja más baja, con un enlace a la colección. No
  se edita ahí: para eso se abre la colección. Se carga con la sesión de quien lee: si no ve la carpeta de la colección,
  ve `???`. En el mundo demo, **Puerto Niebla** tiene incrustada la vista "Criaturas del puerto".

## Plantillas (F4.4)

- **Crear una plantilla:** en cualquier página, **Herramientas del GM → Guardar como plantilla** (por defecto con el nombre
  de la página). Se copia tal como está: los bloques (con quién ve cada uno), las propiedades sueltas con su valor (que pasa
  a ser el valor por defecto), las pestañas de imagen **vacías** y, si es una entrada de una colección, los valores de sus
  columnas. Si ya hay una plantilla con ese nombre, se reemplaza. Para hacer una "desde cero", crea una página nueva,
  prepárala y guárdala como plantilla.
- **Usarla:** al crear una página (en el árbol o en "Nueva subpágina") aparece **Desde plantilla**. La página nueva nace
  **oculta** como todas, con ids nuevos para cada bloque, y es **independiente**: cambiar o borrar la plantilla no la cambia.
- **Plantilla por defecto de una colección (TPL-04):** en la carpeta de la colección, Herramientas del GM → **Plantilla
  para las entradas nuevas**. Desde entonces, "Nueva entrada…" en la tabla usa esa plantilla (los valores de columnas se
  copian por la clave de la columna, así que una plantilla sirve también para otra colección con columnas iguales).
- **Gestionarlas:** en **Ajustes del mundo → Plantillas** se cambia el nombre o se borran.
- **Por dentro:** la tabla `templates` guarda la copia en JSON (`blocks`, `infobox`). La copian y la usan dos funciones de
  la base (`save_page_as_template`, `create_page_from_template`) que comprueban que quien llama es el GM. Los jugadores no
  pueden leer la tabla ni llamar a esas funciones. Si una partida o un personaje al que se reveló algo ya no existe, esa
  audiencia se descarta al copiar.

## Expansiones (F4.5)

- **Crear y gestionar:** **Ajustes del mundo → Expansiones**. Cada expansión tiene nombre, ícono y descripción. Debajo
  salen las campañas: marca **una** para habilitarla ahí y, dentro, marca las partidas donde quieres **activarla**, de una
  en una (nunca todas de golpe, X-04/X-06). Desmarcar una partida la **desactiva**: su contenido deja de verse ahí, pero no
  se borra nada (aparece "desactivada, se conserva todo") y al volver a marcarla todo vuelve (X-03). Deshabilitarla en la
  campaña la quita de sus partidas.
- **Qué es de una expansión:** en una página, **Herramientas del GM → Expansión** (o en el menú ⋯ de una columna de
  colección). Una página creada con una plantilla de la expansión también es de la expansión.
- **Quién ve el contenido:** solo los personajes de las partidas donde está **activa**. Dentro de esas partidas, cada cosa
  sigue su propia visibilidad: una página oculta sigue oculta (X-02). El botón **Revelar sus páginas ocultas** las pasa a
  "todos los de esas partidas"; lo oculto dentro de cada página (bloques, propiedades) sigue oculto.
- **Si juegas en varias partidas:** Ana juega con Lyra en "Los Lobos" (con Magia oscura) y en "Solo de Ana" (sin ella). Ve
  las criaturas de Magia oscura, pero con Lyra · Solo de Ana activa salen con **"¡El personaje no sabe esto!"**.
- **Insignia (EXP-08):** las páginas de una expansión muestran su nombre e ícono junto al título, y en la tabla de una
  colección llevan una pieza de puzle. Un jugador solo ve el nombre de las expansiones activas en alguna de sus partidas:
  el de una expansión que todavía no ha llegado a su mesa es secreto.
- **Por dentro (PERMISSIONS §3.9):** al calcular la visibilidad efectiva de una página o columna con `expansion_id`, la base
  la recorta a las participaciones de las partidas con la expansión activa (`limit_to_expansion`): "todos" pasa a "esas
  participaciones" y "revelado a algunos" se queda con los que además estén en ellas. Activar, desactivar o que alguien se
  una a una de esas partidas recalcula todo solo (y baja a bloques y celdas por las cascadas de siempre).
- **Mundo demo:** "Magia oscura" 🌑 (activa solo en Los Lobos) trae **20 criaturas** al Bestiario y la columna
  "Corrupción". "El abismo" (activa solo en Arena) tiene una criatura y un nombre con CANARIO: Ana no debe recibir ninguno
  de los dos, y el canario lo vigila.
- **Pendiente:** propiedades de ficha de una expansión (EXP-05, con las fichas en F5), registrar en qué sesión se activó
  (con las sesiones, F5) y bloques sueltos de expansión dentro de páginas del juego base.

## Lore de campaña (F4.6)

- **Ámbito de una página (HIER-10):** en **Herramientas del GM → Ámbito** eliges si la página es de **todo el mundo**
  (común), **lore de una campaña** (común a sus partidas) o **de una partida**. Junto al título aparece la insignia
  ("Lore de la campaña La guerra del norte").
- **El ámbito no decide quién la ve** (eso lo decide su visibilidad, como siempre). Decide **qué sabe cada personaje**: si un
  jugador ve una página de otra campaña u otra partida (porque se la revelaste), con ese personaje activo sale
  **"¡El personaje no sabe esto!"** (PERM-10).
- **Mundo demo:** "Rumores de la guerra" es lore de La guerra del norte.

## DoD de la F4 ✅ (en local)

| Lo que pedía el ROADMAP | Dónde se ve |
|---|---|
| Un bestiario de **300 criaturas editable en tabla** | Carpeta **Bestiario**: tabla virtualizada, edición en línea y en bloque (F4.2) |
| **Visible como galería** | Botón **Galería** o la vista guardada **Dragones** (F4.3) |
| **Nuevas criaturas salen de una plantilla** | Guarda una criatura como plantilla y elígela en **Plantilla para las entradas nuevas** del Bestiario: "Nueva entrada…" la usa (F4.4) |
| **Una expansión con 20 criaturas nuevas solo aparece en la partida donde la activaste** | **Magia oscura** (activa solo en Los Lobos): Ana ve 308 criaturas; quien solo juega en Arena, 288 y ni su nombre. Lo comprueban los tests pgTAP y el canario (F4.5) |

**F4 completa (en local) 🎉** — Siguen pendientes, para fases futuras: propiedades de ficha de expansión y sesiones (F5),
relaciones bidireccionales automáticas (DB-05), importar/exportar CSV (DB-12), plantillas de ejemplo (TPL-05) y la vista
de línea de tiempo (DB-09, con los calendarios en F11).
