# Guía F3 — Enlaces, backlinks y búsqueda

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo (ROADMAP F3): que las páginas se **enlacen** entre sí como en una wiki de verdad, que cada página
> muestre **quién la menciona** y que se pueda **buscar** en todo el mundo con Ctrl+K. Con esto la wiki llega al **MVP**.
> **DoD (MVP):** el mundo que estás preparando puede vivir en la app y usarse como wiki con secretos durante una sesión.

Como en F1 y F2, todo se hace **en local** y cada parte se prueba (tests + navegador + canario) antes de seguir.

## Partes

| Parte | Qué | Estado |
|---|---|---|
| **F3.1** | Base de datos: tabla `links` que un **trigger** llena con las menciones de cada bloque, el nodo `mention` guarda solo el id de la página, `get_page_blocks` pone el **título actual** o **`???`**, alias de página, selector de páginas (`find_pages`) y backlinks (`get_page_backlinks`) filtrados por permisos + 30 tests pgTAP | ✅ |
| **F3.2** | Menciones en el editor: `@` y `[[` abren el selector, "Crear página «X»" al vuelo, alias en Herramientas del GM, `???` sin enlace para quien no ve el destino; menciones en el mundo demo y canario ampliado | ✅ |
| **F3.3** | Sección **"Páginas que mencionan esto"** al final de cada página y **tarjeta de vista previa** al pasar el ratón por una mención (en el móvil, pulsación larga) + 8 tests pgTAP | ✅ |
| **F3.4** | **Búsqueda global (Ctrl+K)**: títulos, alias, texto de los bloques y valores de la Infobox, con fragmento resaltado y ruta completa; sin tildes ni mayúsculas; filtrada en la base; prueba de rendimiento con 5 000 páginas; canario de búsqueda + 20 tests pgTAP | ✅ |

## Decisiones

- **La mención no guarda texto** (DATA_MODEL §4, PERMISSIONS F-01): dentro del bloque solo queda
  `{"type": "mention", "attrs": {"page_id": "…"}}`. El título se pone **al leer**. Así, si renombras la página,
  todas sus menciones cambian solas, y si la página está oculta para alguien, su título nunca viaja.
- **Quien no ve la página destino recibe `???`** sin enlace y **sin el id** de la página: la base de datos cambia el
  nodo por `{"hidden": true}` antes de enviarlo. Así un jugador ni siquiera puede saber si dos `???` son la misma página.
- **Los enlaces los mantiene la base** (STRUCTURE §5): cada vez que se guarda un bloque, un trigger lee sus menciones y
  reescribe sus filas en `links`. La app nunca escribe en `links`, así que backlinks y contenido no se desincronizan.
- **Un backlink solo aparece si ves el bloque que menciona** (NAV-03). Si el párrafo que menciona a Aldric está oculto
  para ti, en la página de Aldric no aparece nada.
- **Los alias** ("Rey Aldric" ↔ "Aldric III") sirven para encontrar la página en el selector y en la búsqueda; la mención
  siempre muestra el título actual (NAV-02, NAV-04).
- **Una página creada desde una mención** nace oculta (R-06), como todas, y en la misma carpeta que la página que estás
  editando. Luego la puedes mover o revelar.
- **Pendiente para más adelante:** menciones dentro de valores de la Infobox (llegan con las propiedades enriquecidas, F4),
  mencionar un bloque concreto (`@Aldric › Trasfondo`, NAV-09) y pedir información desde un `???` (REQ-01, F5).

## Cómo funcionan los enlaces por dentro (F3.1)

- **Guardar:** cuando el editor guarda un bloque, PostgreSQL hace dos cosas solo (con *triggers*):
  1. **limpia** cada mención para que quede solo `page_id` (si el editor mandó el título, se descarta);
  2. **reescribe** las filas de ese bloque en `links` (`source_block_id` → `target_page_id`). Una mención a una página de
     otro mundo no crea enlace.
- **Leer:** `get_page_blocks` recorre las menciones y pone el **título actual** (y el ícono) de cada página. Si quien lee no
  ve la página destino, la mención llega como `{"hidden": true}`: ni título ni id. El GM ve también las páginas de la papelera
  (marcadas como `trashed`).
- **Backlinks:** `get_page_backlinks(página)` junta `links` con los bloques y páginas de origen y deja solo los que quien
  pregunta puede ver (con `can_see`, la misma regla de siempre, y "Ver como…" incluido). Trae el texto del bloque, con
  cada mención leída como su título o `???`.
- **Selector:** `find_pages(mundo, texto)` busca por título y alias sin tildes ni mayúsculas: primero lo que es igual,
  luego lo que empieza igual, luego lo que contiene el texto y, con 4 letras o más, lo que **se parece** (erratas como
  "aldirc" → "Aldric", gracias a la extensión `pg_trgm`). Devuelve también la ruta, con `???` en las carpetas ocultas.
- La tabla `links` **no se puede leer directamente**: diría qué páginas ocultas existen. Solo se usa a través de esas funciones.

## Menciones en el editor (F3.2)

- En cualquier bloque de texto escribe **`@`** (al principio o después de un espacio) o **`[[`** (en cualquier sitio, y
  admite espacios: `[[Puerto Niebla`). Aparece el **selector**: busca por título y alias, sin tildes, y tolera erratas.
  Se elige con ↑/↓ y Enter (o con el ratón); Escape lo cierra.
- Cada opción muestra la **ruta** de la página (`Lugares › …`) y, si la encontró por un alias, cuál ("alias: Rey Aldric").
- Si ninguna página se llama exactamente así, la última opción es **Crear página «X»**: se crea al momento (oculta, en la
  misma carpeta que la página que editas), aparece en el árbol y queda enlazada.
- La mención se ve como un enlace con el título actual. Para quien no puede ver la página, es **`???`** gris, sin enlace.
- **Alias**: en Herramientas del GM, debajo de Renombrar, escribe otros nombres separados por comas ("Rey Aldric, El Viejo").
- En el mundo demo (`pnpm db:reset`): la Capitana Vesna menciona a **Puerto Niebla** (todos lo ven) y a **El traidor**
  (oculto: Ana ve `???`); Puerto Niebla menciona a Vesna, y Aldric III la menciona en un párrafo oculto con un texto
  `CANARIO-…`. Aldric tiene el alias "Rey Aldric" y Vesna, "La Capitana".
- Detalle técnico: los datos de TipTap no son objetos "normales" de JavaScript y React no los sabía enviar al servidor
  (salían como `"$T"`). Ahora el editor manda una copia en JSON puro; esto arreglaba también los enlaces externos.

## Backlinks y vista previa (F3.3)

- Al final de cada página, **"Páginas que mencionan esto"** (PG-06): cada página que la menciona, con el texto del
  párrafo desde donde lo hace (las menciones de ese texto también salen como título o `???`). Solo aparecen los párrafos
  que tú puedes ver; el GM ve todos, y con "Ver como…" ve los del personaje elegido.
- **Tarjeta de vista previa**: pasa el ratón por una mención (o por un backlink) y, tras un instante, aparece una tarjeta
  con la imagen de la Infobox, el título, la ruta, el primer párrafo que puedes ver y hasta 4 propiedades. En el **móvil**,
  mantén pulsada la mención medio segundo. Los `???` no tienen tarjeta.
- La tarjeta la arma la base con `get_page_preview` (título, ruta y resumen filtrados) más `get_page_infobox` (imagen y
  propiedades, ya filtradas desde F2.6). Si no puedes ver la página, no hay tarjeta.
- Hacer clic en una mención **navega dentro de la app**, sin recargar. En el editor del GM el clic solo pone el cursor;
  para ir a la página usa "Abrir página" en la tarjeta.

## Búsqueda global (F3.4)

- **Ctrl+K** (⌘K en Mac) o clic en "Buscar en el mundo…" (en el móvil, la lupa) abre el buscador. Los resultados
  aparecen mientras escribes: ↑/↓ para elegir, Enter para abrir, Escape para cerrar.
- Busca en **títulos y alias** (tolera erratas), en el **texto de los bloques** y en la **Infobox** (nombre y valor de
  cada propiedad). Sin tildes ni mayúsculas, y cada palabra cuenta como principio ("drag" encuentra "dragón";
  "dragones" también, porque usa la raíz de las palabras en español).
- Cada resultado dice si es una **Página**, un **Texto** o una propiedad de la **Infobox**, muestra la **ruta completa**
  (`Eldoria › Lugares › Puerto Niebla`, con `???` en las carpetas ocultas) y el **fragmento** con lo encontrado resaltado.
- **Seguridad:** la búsqueda se hace en la base (`search_world`) y descarta todo lo que no puedes ver: páginas, bloques,
  propiedades y valores ocultos, y la papelera. El índice de texto **no guarda los títulos de las menciones**: si los
  guardara, buscar "traidor" encontraría el párrafo que menciona a "El traidor" y delataría que esa página existe.
  En los fragmentos, las menciones salen como título o `???`, como en la página. Con "Ver como…", el GM busca como ese
  personaje.
- **Rendimiento** (ROADMAP: benchmark con 5 000 páginas y 20 000 bloques): la primera versión tardaba ~5 s por búsqueda.
  Dos causas: comprobar permisos llamando a una función en cada fila, y funciones con `set search_path` que PostgreSQL no
  puede "copiar" dentro de la consulta (y que buscaban el diccionario de tildes en cada llamada). Ahora los permisos de
  quien busca se calculan **una vez** (`viewer_scope` + `scope_sees`, la misma regla que `can_see`), los títulos candidatos
  salen del **índice de trigramas** y la puntuación se copia dentro de la consulta. Resultado: **5–25 ms** en búsquedas
  normales y ~190 ms en el peor caso (miles de títulos casi iguales). El selector de menciones usa lo mismo.

## F3 completa (en local) 🎉 — MVP

La wiki ya funciona como una wiki de verdad: las páginas se enlazan con `@` y `[[`, cada página dice quién la menciona,
las menciones muestran una tarjeta al pasar el ratón y Ctrl+K busca en todo el mundo. Y todo respeta los secretos:
quien no ve una página solo ve `???`, sin título ni id, y ni los backlinks ni la búsqueda dejan pasar nada oculto
(lo vigilan 58 tests pgTAP nuevos y el test canario). Lo siguiente es **FP (publicar)** cuando quieras jugar con tus
jugadores, o la **F4 — Colecciones y plantillas**.
