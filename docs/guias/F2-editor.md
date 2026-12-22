# Guía F2 — Editor de bloques e Infobox

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo (ROADMAP F2): que cada página tenga contenido de verdad, armado con **bloques** (como Notion) y una
> **Infobox** a la derecha (como las wikis de Fandom), con secretos por bloque y por propiedad.
> **DoD:** una página de NPC con 2 columnas, un panel "Trasfondo oscuro" oculto y una propiedad
> "Verdadera lealtad" visible solo para un personaje; los jugadores ven lo que les toca (con advertencia cuando
> corresponde) y no reciben lo oculto.

Es la fase más grande. Como en F1, se hace **en local** y cada parte se prueba (tests + navegador + canario) antes de seguir.

## Partes

| Parte | Qué | Estado |
|---|---|---|
| **F2.1** | Tabla `blocks` (árbol con `parent_block_id`), visibilidad **heredada** del bloque padre y de la página (PERMISSIONS §3.5), RLS, lectura filtrada (`get_page_blocks`) y escritura por **operaciones** en una transacción (`apply_block_ops`, ADR-003), validadas con Zod + 24 tests pgTAP | ✅ |
| **F2.2** | Editor básico: TipTap dentro de cada bloque de texto (párrafo, títulos, cita, listas), Enter/Backspace entre bloques, atajos Markdown, **autoguardado** con indicador; vista estática para jugadores | ✅ |
| **F2.3** | Menú `/`, separador, transformar bloques, menú ⋮⋮ (duplicar, borrar, convertir), arrastrar y Ctrl+Shift+↑/↓, deshacer/rehacer de la página + 6 tests pgTAP | ✅ |
| **F2.4** | Contenedores: columnas (2 y 3), panel con título y estilo, desplegable, aviso destacado; arrastrar dentro y fuera; en el móvil se apilan | ✅ |
| **F2.5** | Imágenes en Supabase Storage (WebP y miniatura al subir), bloque de imagen con pie y URLs firmadas según permisos + 14 tests pgTAP | ✅ |
| **F2.6** | Infobox: pestañas de imagen y propiedades sueltas (texto, número, opciones, casilla, imagen) agrupadas por sección; cada fila con visibilidad heredada en la base + 17 tests pgTAP | ✅ |
| **F2.7a** | Visibilidad por bloque (menú ⋮⋮, deshacer incluido), por fila y por pestaña de la Infobox; indicadores del GM (borde punteado + candado/ojo con a quién se reveló) | ✅ |
| **F2.7b** | **"Ver como…"**: el GM ve el árbol, las páginas y la Infobox como los vería un personaje en una partida (lo decide la base) + 13 tests pgTAP | ✅ |
| **F2.8** | Botón **Guardar** (y Ctrl+S) con nombre opcional, autoguardados compactados, historial de versiones con antes/después, **restaurar** (GM, deshacible) y borrado protegido + 17 tests pgTAP | ✅ |
| **F2.9** | Página de NPC del DoD en el mundo demo ("Capitana Vesna") y canario ampliado a bloques, propiedades y pestañas de imagen, con Ana y Bruno | ✅ |

## Decisiones aplicadas

- **Un bloque = una fila** (ADR-001): así PostgreSQL puede esconder un bloque concreto; un documento único no se puede filtrar.
- **Se guarda por operaciones** (`insert`, `update`, `move`, `delete`, `setVisibility`), nunca reemplazando la página entera (ADR-003): quien no ve un bloque no puede borrarlo sin querer al guardar.
- **Los bloques nacen "como su página"** (`all` = la misma visibilidad que la página). Como la página nace oculta (R-06), el contenido nuevo sigue naciendo oculto, pero el GM no tiene que revelar párrafo por párrafo. Para esconder un bloque concreto se le pone `gm` o `custom`.
- **Un hijo nunca es más visible que su padre** (LAY-07): la visibilidad efectiva de un bloque es la combinación de la suya, la de su bloque padre y la de la página (regla `combine`, PERMISSIONS §3.5).
- Solo el GM edita bloques en las páginas del mundo (R-04); los jugadores escribirán en fichas y diarios (F5, F6).

## Cómo funcionan los bloques por dentro (F2.1)

- Cada bloque guarda su visibilidad **declarada** (`visibility`, `visible_to`) y la **efectiva** (`eff_*`), que calcula un trigger combinando la del bloque padre (o la página) con la suya.
- Si cambia la visibilidad de una página o de un bloque, sus hijos se recalculan **en cascada**: esconder un panel esconde todo lo que tiene dentro, hasta el último nieto.
- El editor nunca manda "la página entera": manda una lista de operaciones y `apply_block_ops` las ejecuta **todas o ninguna** (transacción). Si una falla (por ejemplo, otro borró ese bloque), no se aplica nada a medias.
- Antes de llegar a la base, Zod comprueba cada operación y que el contenido corresponda al tipo de bloque (`src/lib/blocks/schema.ts`).

## Cómo funciona el editor (F2.2)

- Cada bloque de texto tiene su **propio TipTap** con un solo párrafo (negrita `Ctrl+B`, cursiva `Ctrl+I`, subrayado `Ctrl+U`, salto de línea `Shift+Enter`). Títulos, listas, tareas y citas son **tipos de bloque**.
- Teclas entre bloques: **Enter** parte el bloque (en una lista vacía, sale de la lista); **Backspace** al principio quita el formato y, si ya es párrafo, lo une al de arriba; las **flechas** saltan de bloque.
- Atajos al principio de un bloque: `# ` `## ` `### ` títulos · `- ` lista · `1. ` numerada · `[] ` tarea · `> ` cita.
- **Autoguardado** ~1 s después de dejar de escribir. Arriba a la derecha: "Cambios sin guardar" → "Guardando…" → "Guardado". Si falla, aparece "Reintentar" y no se pierde nada (lo que falló vuelve a la cola). Cerrar la pestaña con cambios pendientes pide confirmación.
- La **cola** junta las operaciones: diez cambios seguidos al mismo bloque viajan como una sola (`src/lib/blocks/op-queue.ts`, con tests).
- Los **jugadores** ven la página dibujada en el servidor (`renderToReactElement` de TipTap): no reciben el editor, solo HTML de los bloques que pueden ver, con ⚠ en los que su personaje activo no conoce.

## Menús, arrastrar y deshacer (F2.3)

- **Menú `/`**: en un bloque vacío escribe `/` y, si quieres, parte del nombre (`/tit`, `/tarea`, `/sep`). Se elige con ↑/↓ y Enter (o con el ratón); Escape lo cierra. Busca sin importar tildes.
- **Asa ⋮⋮** a la izquierda de cada bloque (en el ordenador aparece al pasar el ratón): clic → *Convertir en*, *Duplicar*, *Eliminar*; arrastrar → mover el bloque (una línea marca dónde caerá). Sin ratón: **Ctrl+Shift+↑/↓**.
- **Deshacer / rehacer** (Ctrl+Z, Ctrl+Shift+Z o los botones ↶ ↷): el historial es de **toda la página**, no de un bloque. Antes de cada cambio se guarda una "foto"; escribir seguido en un mismo bloque cuenta como un solo paso. Deshacer compara la página con la foto anterior y manda solo lo necesario (`src/lib/blocks/history.ts`, con tests); un bloque borrado vuelve con su **mismo id** gracias a la operación `restore`.

## Contenedores (F2.4)

- Desde el menú `/`: **2 columnas**, **3 columnas**, **Panel**, **Desplegable** y **Aviso destacado**. El panel tiene título opcional y estilo (normal, destacado, peligro, nota); el aviso, estilo (información, advertencia, peligro, éxito). El estilo se cambia en el menú ⋮⋮.
- Para **salir** de un contenedor: Enter en un renglón vacío al final. En un desplegable, Enter en el título escribe dentro.
- **Arrastrar** sirve también para meter un bloque en un contenedor o sacarlo; si un contenedor queda vacío aparece un hueco "Vacío" donde soltar o hacer clic.
- En el móvil las columnas se apilan solas (LAY-08). Los jugadores ven el desplegable cerrado y lo abren con un clic (funciona sin JavaScript).
- Por dentro el editor guarda la página como **árbol** (`src/lib/blocks/tree.ts`, con tests): cada bloque sabe quién es su padre. Deshacer también entiende el árbol: restaura primero el contenedor y después lo de dentro, y borra de dentro hacia fuera.
- Pendiente para más adelante: ancho de columnas ajustable (LAY-01), grilla (LAY-03) y pestañas (LAY-04).

## Imágenes (F2.5)

- `/imagen` crea un bloque de imagen: eliges un archivo (JPG, PNG, WebP…) y el **navegador** lo reduce a 1920 px y lo convierte a WebP, más una miniatura de 480 px. Una foto de 2,6 MB queda en unos 16 KB: así el plan gratuito (1 GB) dura mucho.
- Se guarda en el bucket privado `world-assets` como `{mundo}/{id}.webp`: **nunca** con el nombre original del archivo (podría ser un spoiler, como `traidor_final.png`).
- La tabla `assets` guarda los datos (tamaño, medidas, quién la subió). Solo el GM sube.
- **Quién puede ver una imagen**: el GM siempre; un jugador solo si algún bloque **visible para él** la usa. Si el bloque, su panel o su página se ocultan (o van a la papelera), la imagen deja de poder leerse. Si la usan un bloque visible y otro oculto, se ve.
- El servidor pide las URLs **con la sesión del usuario** y caducan en 1 hora: si PostgreSQL no le deja leer el archivo, no hay URL. (Una URL ya entregada sigue sirviendo hasta que caduca: margen aceptado, F-23.)

## Infobox (F2.6)

- A la derecha de la página en el ordenador (fija al hacer scroll); arriba y plegable en el móvil (PG-02). Lleva el título de la página, las **pestañas de imagen** ("Joven / Adulto") y las **propiedades** agrupadas por **sección**.
- El GM añade propiedades de cinco tipos: **texto, número, opciones** (se crean desde el propio desplegable con "Nueva opción…"), **casilla** (sí/no) e **imagen**. Cada cambio se guarda al salir del campo. Con "⋯" se cambia la sección o se elimina.
- Cada propiedad tiene una **clave** sacada de su nombre ("Verdadera lealtad" → `verdadera_lealtad`) para las fórmulas de más adelante.
- **Seguridad**: cada fila (definición), su valor y cada pestaña tienen visibilidad propia, heredada como los bloques: si la página se oculta, toda su Infobox también. Un valor oculto no viaja aunque su fila se vea, y una fila oculta no deja ver ni su nombre. Las imágenes de pestañas y propiedades siguen la regla de las imágenes (F2.5).
- Lo nuevo nace "como la página"; para ocultar o revelar una fila, ver F2.7a.

## Ocultar y revelar dentro de la página (F2.7a)

- **Bloques**: menú ⋮⋮ → *¿Quién puede verlo?* → **Como la página** (o "como lo que lo contiene"), **Oculto** o **Revelar a…** partidas, personajes en una partida, personajes o campañas. Se aplica al momento y se puede deshacer con Ctrl+Z.
- **Infobox**: en cada fila, "⋯" → el mismo selector (oculta el nombre y el valor); en cada pestaña de imagen, *¿Quién lo ve?* debajo del pie.
- **Indicadores del GM** (PERM-07): un bloque oculto lleva un **borde punteado** del color de "oculto" y un **candado**; uno revelado a algunos, el color de "revelado" y un **ojo**. Al pasar el ratón por el ícono se ve a quién se reveló ("Revelado a: Lyra · Los Lobos"). En la Infobox, el ícono va junto a la fila o la pestaña.
- Recuerda la regla: lo de dentro nunca es más visible que lo que lo contiene (un párrafo "como su contenedor" dentro de un panel oculto queda oculto).

## "Ver como…" (F2.7b)

- Arriba, el GM tiene **👁 Ver como…**: elige un personaje en una partida ("Lyra · Los Lobos (Ana)") y la wiki se muestra como la vería ese jugador: árbol, páginas, Infobox, imágenes y avisos "¡El personaje no sabe esto!". Un aviso arriba recuerda que está puesto, con el botón **Volver a ver como GM**. Mientras tanto no se puede editar.
- Si ese personaje no ve una página, en vez de un 404 aparece "… no ve esta página".
- **Lo decide la base de datos**, no la pantalla: las funciones de lectura reciben "ver como", comprueban que quien pide es el GM del mundo y calculan lo que vería el jugador con todos sus personajes (el aviso "no lo sabe" usa el personaje elegido). Un jugador no puede usarlo, y escribir la nota a mano no le da nada.
- La elección se guarda en una cookie del navegador del GM (dura un día).

## Guardar, versiones y restaurar (F2.8)

- **Dos niveles de guardado.** El **autoguardado** (cada ~1 s) protege lo que escribes: nunca se pierde nada. El botón **Guardar** (o **Ctrl+S**) crea un **punto de guardado**, una versión a la que se puede volver. Al pulsar el botón se le puede poner nombre ("Antes del combate"); Ctrl+S guarda sin preguntar.
- Junto al botón, **Sin versión guardada** avisa que hay ediciones (en los bloques, la Infobox o el título) desde el último punto.
- **Compactar (AUDIT-08):** al guardar, todos los autoguardados de la página desde el punto anterior pasan a ser de este punto, y se juntan **una entrada por fila** (primer "antes", último "después"). Lo que se creó y se borró antes de guardar no cuenta. Así el historial no crece con cada tecla.
- **Versiones** (en Herramientas del GM): cada punto con fecha, autor y sus cambios legibles ("Cambiado · Texto: ~~hola~~ → adiós"). Solo el GM lo ve: el antes/después puede tener secretos, así que la base no se lo da a nadie más.
- **Volver a esta versión (ROLL-01):** cada punto guarda una **foto** de la página (bloques, Infobox y título). Restaurar deja la página como en la foto. Si había algo sin guardar, antes se guarda solo en un punto **"Antes de restaurar"**, y la restauración queda como un punto más: **todo se puede deshacer**.
- **Borrado protegido (ROLL-03):** mandar a la papelera una página con subpáginas o con 15 bloques o más pide escribir su nombre.
- **Pendiente para más adelante:** "deshacer mis últimos 5 guardados" para jugadores (ROLL-04) llega con las fichas y el diario (F5/F6), que es donde los jugadores editan; cerrar el lote solo tras 30 min sin cambios queda para cuando haya varios editores a la vez.

## La página de NPC del DoD (F2.9)

- En el mundo demo (`pnpm db:reset`) está **Personajes › Capitana Vesna**, armada en `supabase/seed.sql`:
  - un párrafo de presentación y debajo **2 columnas** ("Apariencia" y "Lo que se rumorea");
  - en la columna derecha, un párrafo revelado a **Lyra · Solo de Ana** y otro a **Tork · Los Lobos**;
  - un panel **"Trasfondo oscuro" oculto** (`gm`) con un párrafo dentro que queda oculto por herencia;
  - una Infobox con sección **Datos** (Raza, Cargo y "Nombre real" con el valor oculto) y sección **Secretos**: **"Verdadera lealtad"** revelada solo a Lyra · Los Lobos, una deuda revelada a Tork y un plan oculto; más una pestaña de imagen oculta.
- **Qué ve cada uno** (probado en el navegador y en `e2e/canary.spec.ts`):
  - **GM**: todo, con los bordes punteados y los íconos de candado y ojo.
  - **Ana** jugando con Lyra · Los Lobos: las 2 columnas, la "Verdadera lealtad" y el párrafo de la cueva con ⚠ (lo sabe por "Solo de Ana"). Si cambia a Lyra · Solo de Ana, el ⚠ pasa a la "Verdadera lealtad". Ve la fila "Nombre real", pero sin valor.
  - **Bruno** (Tork): lo de Tork (párrafo y deuda), pero ni la lealtad de Lyra ni el párrafo de la cueva.
  - **Nadie más que el GM** recibe el panel oculto, el plan, el nombre real ni la pestaña oculta: todo eso lleva textos `CANARIO-…` y el test canario falla si alguno llega al navegador de Ana.
- Como el contenido viene del seed y no del editor, al abrirla el GM ve **Sin versión guardada** hasta que pulse «Guardar versión» por primera vez.

## F2 completa (en local) 🎉

Las páginas tienen contenido de verdad: bloques con columnas, paneles e imágenes, una Infobox con propiedades, secretos por bloque y por propiedad que **PostgreSQL filtra antes de enviar**, "Ver como…", puntos de guardado e historial. El DoD se cumple con la Capitana Vesna y lo vigila el test canario. Lo siguiente es la **F3 — Enlaces, backlinks y búsqueda**, que cierra el MVP.
