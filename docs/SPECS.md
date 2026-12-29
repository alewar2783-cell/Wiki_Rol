# SPECS — Especificación funcional

> Documento fuente de verdad sobre **qué** hace el producto. El **cómo** está en
> [STRUCTURE.md](STRUCTURE.md), [DATA_MODEL.md](DATA_MODEL.md) y [PERMISSIONS.md](PERMISSIONS.md).
> Cada requisito tiene un ID (`ED-01`, `DB-03`…) para poder referenciarlo desde issues, PRs y el [ROADMAP](ROADMAP.md).
>
> Prioridad: **P0** = imprescindible para el MVP · **P1** = necesario para la v1 · **P2** = deseable / posterior.
> Los puntos marcados con ❓ dependen de una respuesta en [QUESTIONS.md](QUESTIONS.md).

---

## 0. Visión

Una wiki colaborativa para mundos y campañas de rol que combina:

| Inspiración | Qué tomamos |
|---|---|
| **Notion** | Editor por bloques, bases de datos con vistas, plantillas |
| **Terraria Wiki / Fandom** | Paneles con borde, Infobox lateral, íconos inline en enlaces, identidad visual por wiki |
| **Obsidian** | Enlaces bidireccionales, backlinks, grafo |
| **Kanka / World Anvil / vvd.world** | Mundos cerrados, roles GM/Jugador/Personaje, secretos granulares, líneas de tiempo con calendarios propios |
| **VTTs (Roll20, Foundry)** | Botones de tirada, registro de tiradas en tiempo real, mapas con niebla de guerra |

**Contexto de uso (A-01, A-03, A-07, A-14):** herramienta de uso personal que se abre a **DM invitados**: cada DM tiene sus propios mundos y grupos, y solo puede crear mundos quien el dueño del proyecto habilite (lista del administrador, ver [guía](guias/crear-mundos.md)). Hay **un solo GM por mundo**.
Cada mundo se organiza en **Mundo → Campañas → Partidas → Personajes** (§4.0).
Sistemas **homebrew**, así que nada asume reglas de un sistema concreto. Se juega en persona y online, y los jugadores usan el **móvil** durante la sesión.

**Principio rector — "el secreto nunca viaja":** cualquier dato oculto para un usuario se filtra en
el servidor (PostgreSQL RLS). Nunca se envía al navegador para luego esconderlo con CSS/JS.
Ver [PERMISSIONS.md](PERMISSIONS.md).

### Glosario

| Término | Definición |
|---|---|
| **Mundo** | Raíz de toda la historia y espacio cerrado (tenant): todo dato pertenece a exactamente un mundo. La app permite varios mundos independientes (W-01). Contiene el **lore común** (wiki), calendarios, mapas, plantillas y tema. |
| **Campaña** | Arco que cuenta una parte de la historia del mundo (p. ej. "La guerra del norte"). Agrupa partidas. Tiene su propio **lore de campaña**, su propio **tema visual** y una **marca de inicio** en la línea de tiempo. |
| **Partida** | Un grupo concreto jugando una campaña: desde que sus personajes empiezan a tener peso en la historia. Solo o con compañeros, cada grupo es una partida distinta. Tiene sus sesiones, tiradas, diarios, fecha actual del mundo, niebla de mapas y lo que se le ha revelado. |
| **Personaje** | Identidad de un personaje jugador (nombre, retrato, trasfondo). Pertenece a un jugador y a un mundo, y puede jugar en **varias partidas**, incluso de campañas distintas del mismo mundo (W-03, W-04). |
| **Participación** (personaje en partida) | Un personaje dentro de una partida concreta. Tiene su propia **ficha de partida**, su **diario** y sus **conocimientos**. La UI la muestra como "Lyra · Los Lobos". |
| **Creador / GM / DM** | Usuario con control total sobre un mundo. Hay **un solo GM** por mundo: quien lo creó (R-01). «DM» es lo mismo dicho por quien invita: un DM invitado es alguien habilitado para crear sus propios mundos. |
| **Jugador** | Cuenta de una persona real que participa en al menos una partida del mundo. |
| **Participación activa** | El personaje-en-partida que el jugador tiene seleccionado. Lo que esa participación no conoce se marca con "¡El personaje no sabe esto!" (R-02). |
| **Sesión de juego** | Una reunión de juego de una partida (nº, fecha, resumen). Agrupa tiradas y entradas de diario (D-07). |
| **Expansión (DLC)** | Paquete de contenido extra (lore, objetos, razas, reglas, propiedades de ficha…) que el GM puede **activar en una partida**, al inicio o a mitad. Si no está activa, su contenido no existe para esa partida (W-03). |
| **Inicio de campaña** | Fecha que el GM marca en la línea de tiempo. Lo anterior es **historia común**; lo que se añade después pertenece a **cada partida** (W-02). |
| **Página** | Unidad de contenido (artículo). Tiene lienzo de bloques + Infobox. |
| **Carpeta** | Nodo del árbol de navegación sin contenido propio (técnicamente, una página de tipo `folder`). |
| **Bloque** | Pieza mínima de contenido dentro del lienzo. Puede ser contenedor de otros bloques. |
| **Infobox** | Panel fijo a la derecha con imágenes (pestañas) y tabla de propiedades. |
| **Colección** | Base de datos: conjunto de páginas que comparten un esquema de propiedades. |
| **Plantilla** | Estructura reutilizable (bloques + Infobox + propiedades) para crear páginas. |
| **Visibilidad** | Regla que decide quién ve un objeto: `gm` (oculto), `all` (todos), `custom` (audiencias: campañas, partidas, personajes o personajes-en-partida), `private` (autor + GM). |

---

## 1. Contenido y diseño

### 1.1 Editor de bloques (estilo Notion)

| ID | Requisito | Prio |
|---|---|---|
| ED-01 | El lienzo de una página es un **árbol de bloques**. Cada bloque es independiente y tiene ID estable. | P0 |
| ED-02 | Los bloques se pueden **arrastrar y soltar** (reordenar y mover entre contenedores) con mouse y teclado. | P0 |
| ED-03 | Los bloques se pueden **transformar** de un tipo a otro compatible (p. ej. párrafo → encabezado → cita). | P0 |
| ED-04 | Menú de inserción con `/` (slash menu) con búsqueda por nombre del tipo de bloque. | P0 |
| ED-05 | Tipos de bloque base: párrafo (texto enriquecido), encabezados H1–H3, lista con viñetas, lista numerada, lista de tareas, divisor, cita, callout/alerta (con ícono y color), código (con resaltado), imagen, audio. | P0 |
| ED-06 | Texto enriquecido inline: negrita, cursiva, subrayado, tachado, código inline, color de texto/fondo, enlace externo, **mención** (ver NAV-01), **botón de tirada** (ver DICE-03). | P0 |
| ED-07 | Bloques de rol: contador numérico, barra de progreso (valor/máximo, p. ej. Vida/Maná/Cordura), casillas de estado (checkbox con etiqueta), tabla simple, bloque de fórmula. | P1 |
| ED-08 | Bloque **tabla simple** (no-colección) con celdas de texto enriquecido. | P1 |
| ED-09 | Bloque **vista de colección incrustada** (muestra una vista de tabla/galería dentro de la página). | P1 |
| ED-10 | Bloque **matemático** (LaTeX/KaTeX) para fórmulas de reglas. | P2 |
| ED-11 | Deshacer/rehacer (Ctrl+Z / Ctrl+Shift+Z) a nivel de sesión de edición. | P0 |
| ED-12 | Copiar/pegar bloques dentro de la app y pegar Markdown/HTML desde fuera convirtiéndolo en bloques. | P1 |
| ED-13 | Autoguardado (debounce ~1 s) con indicador de estado ("Guardando…", "Guardado", "Error"). | P0 |
| ED-13b | **Botón "Guardar"** (y Ctrl+S): crea un **punto de guardado** con nombre opcional ("Antes del combate"). El autoguardado sigue protegiendo el texto mientras escribes, pero solo los puntos de guardado aparecen como versiones a las que volver (B-01). Indicador "Cambios sin guardar" mientras haya ediciones desde el último punto. | P0 |
| ED-14 | Cada bloque tiene un menú contextual (⋮⋮ handle): duplicar, eliminar, transformar, **cambiar visibilidad**, copiar enlace al bloque. | P0 |
| ED-15 | Enlaces profundos a un bloque concreto (`/p/<page>#b-<block>`), con scroll y resaltado. | P1 |

### 1.2 Zonas de escritura / layouts de contenedores (estilo Terraria Wiki)

| ID | Requisito | Prio |
|---|---|---|
| LAY-01 | Bloque **Columnas**: divide el ancho en 2–4 columnas redimensionables; cada columna contiene bloques. | P0 |
| LAY-02 | Bloque **Panel** ("caja con borde"): contenedor con título opcional, borde, fondo y estilo tomados del tema (variantes: normal, destacado, peligro, nota). | P0 |
| LAY-03 | Bloque **Grilla**: N columnas × filas automáticas de celdas contenedoras (útil para fichas). | P1 |
| LAY-04 | Bloque **Pestañas**: contenedor con pestañas, cada una con sus bloques. | P2 |
| LAY-05 | Bloque **Desplegable** (toggle): contenedor colapsable. | P1 |
| LAY-06 | Los contenedores se anidan sin límite técnico (límite de UX recomendado: 4 niveles). | P0 |
| LAY-07 | La visibilidad de un contenedor se **hereda** a todo su contenido (un hijo nunca es más visible que su padre). | P0 |
| LAY-08 | En pantallas estrechas las columnas/grillas se apilan verticalmente. | P1 |

### 1.3 Diseño híbrido de página (Lienzo + Infobox)

| ID | Requisito | Prio |
|---|---|---|
| PG-01 | Toda página tiene: título, ícono (emoji/imagen), imagen de portada opcional, lienzo de bloques e Infobox opcional. | P0 |
| PG-02 | La **Infobox** está fija a la derecha (sticky al hacer scroll) en escritorio; en móvil se muestra arriba, colapsable. | P0 |
| PG-03 | Infobox → **imágenes con pestañas** (p. ej. "Fase 1 / Fase 2", "Joven / Adulto"). Cada pestaña tiene etiqueta, imagen y visibilidad propia. | P0 |
| PG-04 | Infobox → **tabla de propiedades** (clave/valor) tipadas (ver DB-02). Agrupables en secciones con subtítulo. | P0 |
| PG-05 | Cada fila de la Infobox tiene visibilidad propia (ver PERM-05). | P0 |
| PG-06 | Al final de la página: sección **"Páginas que mencionan esto"** (backlinks), ver NAV-03. | P0 |
| PG-08 | Sección **"En tu partida…"**: eventos de la línea de tiempo de la partida activa que enlazan o mencionan esta página (p. ej. en la página del rey: "Año 1203 — Los Lobos mataron al rey"). Así el lore común no cambia, pero cada grupo ve lo que pasó en su historia (W-02). | P2 |
| PG-07 | Las páginas pueden ser **favoritas** del usuario y aparecer en una sección "Favoritos" del panel lateral. | P2 |

### 1.4 Jerarquía de páginas y carpetas

| ID | Requisito | Prio |
|---|---|---|
| TREE-01 | Las páginas se anidan dentro de otras páginas sin límite de profundidad. | P0 |
| TREE-02 | **Carpetas**: nodos del árbol que solo agrupan (sin lienzo). Una carpeta puede convertirse en página y viceversa. | P0 |
| TREE-03 | Panel lateral con árbol expandible, carga perezosa por nivel (soporta miles de páginas). | P0 |
| TREE-04 | Arrastrar y soltar en el árbol para mover/reordenar. | P0 |
| TREE-05 | Papelera: borrar es *soft delete*; el GM puede restaurar o vaciar. ❓ | P1 |
| TREE-06 | Breadcrumbs en la cabecera de cada página con la ruta completa. | P0 |
| TREE-07 | Cada página tiene visibilidad **independiente** de su carpeta/página padre (S-01). Una página revelada cuyo padre está oculto aparece en el árbol del jugador bajo el ancestro visible más cercano (o en la raíz), y los ancestros ocultos se muestran como `???` en los breadcrumbs. Ver PERMISSIONS §4. | P0 |

### 1.5 Plantillas

| ID | Requisito | Prio |
|---|---|---|
| TPL-01 | El GM puede **crear una plantilla** desde cero o "Guardar página como plantilla". | P1 |
| TPL-02 | Una plantilla guarda: árbol de bloques (incluido layout y visibilidad), definición de la Infobox (pestañas de imagen vacías, propiedades con tipo y valor por defecto, visibilidad), ícono por defecto y colección destino opcional. | P1 |
| TPL-03 | **Instanciar**: "Nueva página desde plantilla" copia la estructura. La página resultante es independiente (los cambios en la plantilla no se propagan). ❓ | P1 |
| TPL-04 | Una colección puede tener plantilla por defecto para sus nuevas entradas. | P1 |
| TPL-05 | Plantillas de ejemplo **genéricas** (sin reglas de ningún sistema): Personaje (ficha), NPC, Lugar/Ciudad, Objeto, Facción, Criatura (bestiario), Raza, Sistema de poder, Evento. | P2 |
| TPL-06 | Exportar/importar plantillas entre mundos del mismo GM (JSON). | P2 |

### 1.6 Personalizador de tema (Theming Engine)

| ID | Requisito | Prio |
|---|---|---|
| THEME-01 | Cada mundo tiene un **tema base** y **cada campaña su propio tema** (W-09), que parte del tema del mundo y cambia lo que el GM quiera. Editables solo por el GM, con **vista previa en vivo**. | P1 |
| THEME-01b | El tema que se ve depende del **contexto**: la campaña de la participación activa (jugador) o de la partida en curso (GM). La misma página de lore común se ve con el estilo de cada campaña. | P1 |
| THEME-02 | Paleta: fondo de página, fondo del lienzo, superficie de paneles, borde de paneles, encabezados de tabla/Infobox, texto, texto secundario, enlaces, acento, estados (éxito/peligro/aviso). | P1 |
| THEME-03 | Imagen o textura de fondo (con opciones de repetición, opacidad, fijo/scroll). | P1 |
| THEME-04 | Tipografías: una para títulos y una para cuerpo, desde una lista curada de Google Fonts ❓ (o subidas por el GM). | P1 |
| THEME-05 | **Íconos inline**: cada página puede definir un ícono miniatura que acompaña a cualquier enlace/mención hacia ella (estilo Terraria Wiki). | P1 |
| THEME-06 | Estilo de panel: radio de borde, grosor, sombra, "marco ornamental" (imagen 9-slice opcional). | P2 |
| THEME-07 | Validador de contraste: aviso si texto/fondo no cumple WCAG AA. | P1 |
| THEME-08 | Presets de tema (Fantasía oscura, Pergamino, Sci-fi, Terror, Pixel). | P2 |
| THEME-09 | Exportar/importar tema como JSON. | P2 |

---

## 2. Bases de datos relacionales y vistas

| ID | Requisito | Prio |
|---|---|---|
| DB-01 | Una **colección** agrupa páginas que comparten esquema. Una página pertenece como máximo a una colección. Las entradas de la colección son páginas completas (con lienzo e Infobox). | P1 |
| DB-02 | Tipos de propiedad: **Texto** (enriquecido corto), **Número**, **Select**, **Multi-select (etiquetas)**, **Relación** (a páginas, opcionalmente restringida a una colección; simple o múltiple), **Fórmula**, **Imagen**, **Audio**, **Checkbox**, **Fecha de calendario** (del calendario del mundo), **Tirada** (fórmula de dados). | P1 |
| DB-03 | Las propiedades de una colección se muestran automáticamente en la Infobox de cada entrada. | P1 |
| DB-04 | Las páginas fuera de colecciones también pueden tener propiedades ad-hoc en su Infobox. | P0 |
| DB-05 | Las relaciones son **bidireccionales** opcionalmente (al definir "Miembros" en Facción se puede crear "Facción" en Personaje). | P2 |
| DB-06 | Relaciones generan enlaces en el grafo y backlinks (ver NAV). | P1 |
| DB-07 | **Vista Tabla**: hoja de cálculo editable inline, columnas redimensionables/reordenables, ordenar, filtrar, agrupar, edición masiva (seleccionar filas → cambiar propiedad), virtualizada (cientos/miles de filas). | P1 |
| DB-08 | **Vista Galería**: tarjetas con imagen principal (primera pestaña de la Infobox o propiedad Imagen) + 2–3 propiedades elegidas. Tamaño de tarjeta configurable. | P1 |
| DB-09 | **Vista Línea de Tiempo**: ver §2.1. | P2 |
| DB-10 | Una colección puede tener varias vistas guardadas (nombre, tipo, filtros, orden, columnas visibles). | P1 |
| DB-11 | Columnas ocultas por permisos no se envían al cliente (ver PERM-06). Filtros/ordenamientos por columnas ocultas no están disponibles para el jugador. | P1 |
| DB-12 | Importar/exportar colección a CSV. | P2 |

### 2.1 Línea de tiempo y calendarios (estilo vvd.world)

| ID | Requisito | Prio |
|---|---|---|
| TL-01 | El GM define uno o más **calendarios** por mundo (T-01): **cantidad de meses** por año, **nombre y cantidad de días de cada mes**, **lunas** (nombre, duración del ciclo en días, desfase inicial; varias lunas permitidas), semanas con días con nombre (opcional ❓), eras (nombre, abreviatura, año de inicio) y años negativos. Sin años bisiestos. | P2 |
| TL-09 | La vista de calendario muestra la **fase de cada luna** en cada día (calculada a partir del ciclo). | P2 |
| TL-02 | Internamente toda fecha se guarda como **número absoluto de día** (entero, puede ser negativo) respecto a una época; el calendario solo afecta a la presentación. | P2 |
| TL-03 | Eventos **puntuales** (un día) y **de duración** (inicio–fin), con precisión variable (año / mes / día). | P2 |
| TL-04 | Eventos organizados en **carriles paralelos** (p. ej. por reino, por personaje). | P2 |
| TL-05 | Cada evento enlaza a una página (el artículo del suceso). Pasar el cursor muestra vista previa. | P2 |
| TL-06 | Zoom continuo (milenios ↔ días), arrastrar para desplazarse, "ir a fecha". | P2 |
| TL-07 | Los eventos respetan visibilidad. | P2 |
| TL-08 | "Fecha actual del mundo" **por partida** (cada grupo puede ir por un momento distinto de la historia), con marcador de "hoy" en la línea de tiempo. | P2 |
| TL-10 | **Inicio de campaña**: el GM marca en la línea de tiempo la fecha en que empieza cada campaña (W-02). | P2 |
| TL-11 | Todo evento que el GM añade **después del inicio** de una campaña pertenece a una **partida** ("Los Lobos mataron al rey"); los eventos anteriores son **historia común** del mundo. | P2 |
| TL-12 | Vista del jugador: historia común hasta el inicio de su campaña + eventos de su partida a partir de ahí. Vista del GM: todo, con filtro por campaña/partida. | P2 |
| TL-13 | Crear un evento planeado en **varias partidas a la vez** (una copia por partida, que luego cada una puede cambiar) (T-04). | P2 |
| TL-14 | "Convertir en historia del mundo": el GM decide qué eventos de partida pasan a ser historia común (T-05). | P2 |

---

### 2.2 Eventos predeterminados / Misiones (T-04)

| ID | Requisito | Prio |
|---|---|---|
| QST-01 | El GM arma, por campaña, una **lista de eventos predeterminados** (misiones): título, página con la descripción, requisitos en texto, recompensas, fecha sugerida o ventana de fechas opcional. Pueden pertenecer a una expansión. | P2 |
| QST-02 | Cada misión aparece en **todas las partidas** de la campaña con un **estado propio por partida**: oculta · disponible · en curso · completada · fallida · descartada. | P2 |
| QST-03 | Las misiones **no tienen fecha fija**: ocurren antes o después según lo que pase en cada partida. Al marcarla "en curso" o "completada", el GM la coloca en la línea de tiempo de esa partida (por defecto en la fecha actual de la partida). | P2 |
| QST-04 | **Diario de misiones** para los jugadores: lista de las misiones reveladas de su partida con su estado. | P2 |
| QST-05 | Enlaces entre misiones ("desbloquea", "requiere") como ayuda visual; el cambio de estado es manual. | P2 |
| QST-06 | Botón **"Eventos predeterminados"** en la línea de tiempo y en el panel de la partida para ver las misiones pendientes y lanzarlas. | P2 |

---

## 3. Navegación, búsqueda y conexiones

| ID | Requisito | Prio |
|---|---|---|
| NAV-01 | Escribir `@` o `[[` en texto o en un valor de propiedad abre un **selector rápido** (búsqueda difusa por título y alias) para insertar una mención. Opción "Crear página nueva «X»" si no existe. | P0 |
| NAV-02 | Las menciones muestran el título actual de la página (si se renombra, se actualiza) + ícono inline. Hover → **tarjeta de vista previa** (imagen + resumen + propiedades visibles). | P0 |
| NAV-03 | **Backlinks**: cada página lista las páginas/bloques que la mencionan, con el fragmento de contexto. Solo aparecen backlinks cuyo bloque/propiedad de origen sea visible para el usuario. | P0 |
| NAV-04 | Alias por página (p. ej. "Rey Aldric" ↔ "Aldric III") para búsqueda y menciones. | P1 |
| NAV-05 | **Buscador global** (Ctrl+K): resultados instantáneos por título y contenido; cada resultado muestra el **fragmento** con la coincidencia resaltada y la **ruta jerárquica** completa (`Mundo › Continente › Personaje › Arma › «…palabra…»`). | P0 |
| NAV-06 | La búsqueda se ejecuta en el servidor y filtra bloques, propiedades y páginas no visibles. Insensible a mayúsculas y tildes. | P0 |
| NAV-07 | Filtros de búsqueda: por colección, por tipo (página/bloque/propiedad), por carpeta. | P2 |
| NAV-08 | Mención de una página que el usuario no puede ver: se muestra **`???`** como texto plano sin enlace (S-02). El título real nunca llega al cliente. | P0 |
| NAV-09 | Una mención puede apuntar a una **página** o a un **bloque concreto** de una página (`@Aldric › Trasfondo`). Para quien no ve el destino, ambos casos se muestran como `???`. | P1 |

### 3.1 Grafo de conexiones

| ID | Requisito | Prio |
|---|---|---|
| GR-01 | Mapa nodal interactivo del mundo: nodos = páginas, aristas = menciones + relaciones + conexiones manuales. | P2 |
| GR-02 | **Conexiones manuales** creadas por el GM entre dos páginas, con etiqueta libre ("Odia a", "Hijo de"), color y dirección. | P2 |
| GR-03 | Posiciones de nodos **fijables** (pin) y guardadas; el resto se acomoda por simulación de fuerzas. | P2 |
| GR-04 | **Ocultamiento dinámico**: una arista solo se dibuja si su origen (bloque/propiedad/conexión manual) es visible para el usuario; un nodo solo si la página es visible. Calculado en servidor. | P2 |
| GR-05 | Filtros: por colección, por tipo de arista, grafo local (vecinos a N saltos de una página). | P2 |
| GR-06 | Clic en nodo → abre la página; hover → vista previa. | P2 |
| GR-07 | Las conexiones manuales tienen visibilidad propia. | P2 |

---

## 4. Roles, perfiles y permisos (estilo Kanka)

### 4.0 Jerarquía Mundo → Campaña → Partida → Personaje

```
Mundo "Eldoria"  (lore común: wiki, mapas, calendarios, plantillas, tema)
 ├─ Campaña "La guerra del norte"
 │   ├─ Partida "Los Lobos"     → Lyra (Ana), Tork (Bruno)
 │   └─ Partida "Solo de Ana"   → Lyra (Ana)          ← mismo personaje, otra partida
 └─ Campaña "El desierto"
     └─ Partida "Arena"         → Kael (Bruno)
```

| ID | Requisito | Prio |
|---|---|---|
| HIER-01 | El GM crea **campañas** dentro de un mundo (nombre, descripción, página opcional en la wiki, estado). | P0 |
| HIER-02 | El GM crea **partidas** dentro de una campaña (nombre, estado, fecha actual del mundo para esa partida). | P0 |
| HIER-03 | Un **personaje** pertenece a un jugador y a un mundo, y tiene una **página de identidad** común a todas sus partidas (nombre, retrato, trasfondo) (W-03). | P0 |
| HIER-04 | Una **participación** une un personaje con una partida. Un mismo personaje puede tener varias participaciones (en la misma campaña o en otras del mismo mundo, W-04). Cada participación tiene su **ficha de partida**, su **diario** y sus **conocimientos**. | P0 |
| HIER-05 | Al crear una participación, la ficha de partida se crea **desde un molde del mundo** o **copiando la ficha de otra participación** del mismo personaje. La copia es única: después cada ficha evoluciona por separado. Las imágenes se reutilizan, no se duplican. | P1 |
| HIER-06 | Pertenecen a una **partida**: sesiones de juego, roll log, diarios, notas de partida, niebla de guerra de cada mapa, fecha actual del mundo, eventos posteriores al inicio de la campaña y **expansiones activadas**. | P0 |
| HIER-07 | Lo **común** a todas las partidas de una campaña es la historia del **mundo** y la de **esa campaña** (W-03). Lo que cambia en cada partida vive en su espacio: eventos de partida, resúmenes, notas y diarios (W-02). | P0 |
| HIER-10 | **Lore de campaña**: una página puede pertenecer al mundo (común a todo) o a una **campaña** (común a sus partidas). | P1 |
| HIER-08 | Los jugadores ven **todas** las campañas y partidas del mundo y quién juega en cada una (W-06). Ven las sesiones de cualquier partida; el roll log y la niebla de mapas, solo de sus propias partidas (W-10). | P0 |
| HIER-09 | El GM elige en la barra superior la **partida en curso** (contexto para roll log, sesión, niebla y "revelar a esta partida"). | P0 |

| ID | Requisito | Prio |
|---|---|---|
| ROLE-01 | Login **con Google** en producción (Supabase Auth, R-07). En desarrollo local, **email y contraseña** con cuentas de prueba. | P0 |
| ROLE-02 | Quien crea un mundo es su **único GM** (R-01). Cualquier usuario puede unirse a partidas de mundos ajenos como jugador. | P0 |
| ROLE-02b | **DM invitados** (A-14): solo quien el dueño habilite crea mundos propios; cada DM ve únicamente los suyos. Una lista de habilitados que revisa la base (no solo esconder el botón), con tope de mundos por DM y uso de almacenamiento visible. La lista está hecha; tope y uso, pendientes. | P1 |
| ROLE-03 | **Invitación a una partida** por código/enlace generado por el GM, con caducidad y número máximo de usos opcionales, revocable. | P0 |
| ROLE-04 | El GM puede expulsar jugadores y regenerar códigos. | P0 |
| ROLE-05 | **Personajes y participaciones**: tras entrar con el código, el GM asigna al jugador un personaje existente o crea uno nuevo para esa partida (❓ R-03). Un jugador puede tener varios personajes y un personaje varias participaciones. | P0 |
| ROLE-06 | La ficha de partida sale de un molde del mundo y queda enlazada a la participación (HIER-05). Sus notas son una página de bloques. | P1 |
| ROLE-07 | Los permisos de lectura se otorgan a **participaciones** (personaje en partida). El jugador elige su **participación activa**, p. ej. "Lyra · Los Lobos" (selector en la barra superior; se recuerda entre visitas). | P0 |
| ROLE-07b | Si el jugador puede ver algo gracias a **otra** de sus participaciones (otro personaje, o el mismo en otra partida) pero la activa no lo conoce, se muestra con la advertencia **"¡El personaje no sabe esto!"** (en bloques, filas de Infobox, celdas, backlinks, resultados de búsqueda y pines). El cálculo se hace en el servidor (PERMISSIONS §3.6). | P0 |
| ROLE-08 | **"Ver como…"**: el GM puede previsualizar cualquier página/árbol/búsqueda como lo vería una participación ("Lyra · Los Lobos") o un jugador concreto. | P1 |
| ROLE-09 | Los jugadores **solo** pueden escribir en su **diario** y en sus **fichas** (valores, campos propios y notas de la ficha de partida, y la página de identidad, siempre que sean **de sus personajes**, W-08) (R-04). Todo lo demás es solo lectura. | P0 |

### 4.1 Modo Secreto (ver detalle técnico en [PERMISSIONS.md](PERMISSIONS.md))

| ID | Requisito | Prio |
|---|---|---|
| PERM-01 | Opciones de visibilidad por objeto: **Oculto** (solo GM) · **Todos** (todo el mundo) · **Revelar a…** una combinación de **campañas**, **partidas**, **personajes** (en todas sus partidas) y **personajes en una partida concreta** (W-05) · **Privado** (autor + GM, solo en diarios). | P0 |
| PERM-01b | Atajo "Revelar a la partida en curso" (HIER-09) en el menú de cada bloque, página, propiedad y pin. | P0 |
| PERM-01c | **Revelar** = hacer visible para alguien algo que estaba oculto. Como todo nace oculto, el GM "revela" cuando los personajes descubren algo en el juego (p. ej. tras hablar con el NPC, revela su panel "Trasfondo" a la partida). | P0 |
| PERM-10 | Contenido de **otra partida** que el jugador puede leer (p. ej. un diario público de otro grupo) se marca con "¡El personaje no sabe esto!" si no es de la partida de su participación activa. | P1 |
| PERM-02 | Todo contenido nuevo del GM **nace Oculto** (R-06): páginas, bloques, propiedades, pines, eventos. El GM lo revela manualmente. | P0 |
| PERM-03 | **Nivel página**: una página oculta no aparece en árbol, colecciones, búsqueda, backlinks, grafo, menciones, mapas ni líneas de tiempo. | P0 |
| PERM-04 | **Nivel bloque/sección**: cualquier bloque (incluidos contenedores) puede ocultarse; su contenido completo desaparece para quien no tenga acceso. | P0 |
| PERM-05 | **Nivel propiedad (Infobox)**: cada fila de propiedad e imagen de pestaña tiene visibilidad. | P0 |
| PERM-06 | **Nivel columna (colección)**: una propiedad de colección puede ocultarse para todas las entradas; y una celda concreta puede ocultarse en una entrada. | P1 |
| PERM-07 | Indicadores visuales para el GM: borde punteado + candado + color según tipo de visibilidad, y lista de personajes con acceso al pasar el cursor. | P0 |
| PERM-08 | **Revelar**: cambiar visibilidad de un objeto es instantáneo para los jugadores conectados (Realtime). Opcional: notificación "Nueva información disponible". ❓ | P1 |
| PERM-09 | Cambio masivo de visibilidad (seleccionar varios bloques/páginas). | P1 |

### 4.2 Diarios de jugador

| ID | Requisito | Prio |
|---|---|---|
| DIA-01 | Cada **participación** (personaje en partida) tiene su **diario de viaje**: colección de entradas escritas por su jugador (R-10). | P1 |
| DIA-02 | El diario es **privado** (jugador + GM). Su autor puede **compartir una sección** con compañeros elegidos de su partida y, dentro de ella, dejar **bloques privados** (W-07, cambiada en FP.5). | P1 |
| DIA-03 | Una mención `@NPC` en un bloque público genera backlink visible para todos en la página del NPC (con la advertencia de PERM-10 para quien juega en otra partida); en un bloque privado, solo el autor y el GM ven ese backlink. | P1 |
| DIA-04 | El jugador solo puede mencionar páginas que él mismo puede ver. | P1 |
| DIA-05 | Fecha de sesión y fecha de calendario del mundo en cada entrada (opcional). | P2 |

### 4.3 Expansiones (DLC)

| ID | Requisito | Prio |
|---|---|---|
| EXP-01 | El GM crea **expansiones** en el mundo (nombre, descripción, portada) (W-03). | P1 |
| EXP-02 | Cualquier contenido puede **pertenecer a una expansión** (X-01): páginas de lore, entradas de colecciones (objetos, razas, criaturas…), plantillas, propiedades de ficha, mapas, eventos y misiones. | P1 |
| EXP-03 | Activación en dos pasos (X-04, X-06): (1) el GM **habilita** la expansión para una **campaña**, una por una (no existe "habilitar en todas"); (2) dentro de esa campaña, la **activa en cada partida, una por una**, al inicio o durante el juego (queda registrado en qué sesión). No existe activación masiva. | P1 |
| EXP-04 | El contenido de una expansión **solo existe** para las partidas que la tienen activa: para las demás no aparece en el árbol, búsqueda, colecciones, grafo, mapas ni plantillas. Dentro de las partidas activas, cada elemento sigue su propia visibilidad (nace oculto); al activarla, botón opcional "Revelar todo lo público de la expansión" (X-02). | P1 |
| EXP-05 | Las **propiedades de ficha** de una expansión (p. ej. "Corrupción") aparecen en las fichas de partida solo donde está activa. | P1 |
| EXP-06 | **Desactivar** una expansión la oculta otra vez para esa partida sin borrar los valores de las fichas (X-03). | P2 |
| EXP-07 | Solo se puede activar en partidas de campañas donde está habilitada (EXP-03). | P1 |
| EXP-08 | Insignia visual en el contenido que viene de una expansión (ícono + nombre de la expansión). | P1 |
| EXP-09 | **Expansiones que cambian información** (futuro, X-05): mientras está activa, una expansión puede reemplazar o añadir bloques y valores de propiedades de páginas existentes (❓ X-07). | P2 |

### 4.4 Solicitudes de conocimiento (idea del GM)

Los jugadores piden acceso a información que su personaje debería conocer (vieron algo, leyeron un libro…). **El GM decide** siempre.

| ID | Requisito | Prio |
|---|---|---|
| REQ-01 | El jugador pide información de tres formas (K-01): (a) botón **"Solicitar información"** en una página visible; (b) **seleccionar una parte** (un bloque o párrafo que ve) y pedir "más sobre esto"; (c) **clic derecho** (o **mantener pulsado** en Android) sobre un enlace desconocido `???` → "Solicitar información". La solicitud queda asociada a su participación activa, con un motivo y, si quiere, entradas de su diario como prueba. | P1 |
| REQ-02 | El GM tiene una **bandeja de solicitudes**. Al abrir una, ve la página completa marcando lo que ese personaje aún no ve, y elige: **revelar todo** · **revelar solo algunos bloques/propiedades** (parcial) · **rechazar** (con mensaje opcional). | P1 |
| REQ-03 | Al aprobar, el GM elige a quién revelar (K-02): **solo al personaje que lo pidió** (por defecto) · **a toda su partida** · **a ciertos personajes de esa partida** (p. ej. 2 de los 4 que la juegan). Usa el mismo sistema de visibilidad: no existen permisos nuevos. | P1 |
| REQ-04 | **Seguridad**: pedir no revela nada. El jugador no sabe qué bloques están ocultos ni el título de una página `???`; solo pide "más sobre esto". La respuesta llega únicamente como lo que el GM decida revelar. | P1 |
| REQ-05 | El jugador ve el estado de sus solicitudes (pendiente · aprobada · aprobada en parte · rechazada) y recibe aviso cuando cambia. | P1 |
| REQ-06 | Máximo **5 solicitudes pendientes** por jugador a la vez (K-03). Los jugadores no ven las solicitudes de sus compañeros (K-04). | P1 |
| REQ-07 | **Skill de IA**: con permiso del jugador, su IA lee sus notas y diario, detecta cosas que su personaje probablemente sabe y **redacta** solicitudes con pruebas. El jugador las revisa y las envía; la IA nunca concede acceso. | P2 |
| REQ-08 | En la bandeja del GM, una solicitud hecha desde un `???` muestra el **enlace real** a la página o bloque de destino (el GM nunca ve `???`), junto al bloque desde donde se pidió. | P1 |

---

## 5. Fichas, matemática y dados

### 5.1 Fichas y fórmulas

| ID | Requisito | Prio |
|---|---|---|
| SHEET-01 | Las fichas de partida se construyen con **moldes por mundo** (módulos y campos con tipo), no con bloques; D&D Simplificado, Rolleandou y En blanco vienen de fábrica. El texto libre va en la pestaña Notas, una página de bloques enlazada. Cada personaje tiene una **página de identidad** (común) y una **ficha de partida** por cada partida en la que juega (HIER-03..05). | P1 |
| SHEET-02 | Bloques de ficha: **contador** (− valor +, con mín/máx), **barra de progreso** (actual/máx, color, editable con clic), **casillas de estado** (lista de condiciones on/off), **tabla de equipamiento** (tabla con relaciones a objetos). | P1 |
| SHEET-03 | **Variables de página**: cada propiedad numérica tiene una clave (`fuerza`) referenciable como `@fuerza` (o `@{Verdadera Lealtad}` si contiene espacios). Los contadores/barras también exponen su valor como variable. | P1 |
| SHEET-04 | **Fórmulas**: `+ − × ÷ ^ ( )`, funciones `floor, ceil, round, min, max, abs, if(cond, a, b)`, comparadores. Ej.: `floor((@fuerza - 10) / 2)`. | P1 |
| SHEET-05 | Detección de referencias circulares y errores con mensaje claro en el bloque. | P1 |
| SHEET-06 | Referencias a otras páginas (`@[Espada larga].daño`): ❓ | P2 |
| SHEET-07 | Si una fórmula depende de un valor que el usuario no puede ver, el resultado se muestra como 🔒 y no se calcula (S-03). | P1 |
| SHEET-08 | Cambios en valores de la ficha (vida, contadores) se sincronizan en tiempo real con el GM y otros espectadores. | P1 |
| SHEET-09 | Las variables `@fuerza` de un botón de tirada se leen de los campos de la **ficha de partida de la participación activa** (o de la ficha de la página desde donde se tira). | P1 |
| SHEET-10 | **Inventario**: cada ficha tiene una tabla de objetos (nombre, cantidad, usos, tipos, rareza, espacio, descripción y una página de bloques opcional que no aparece en el árbol ni en la búsqueda). Un objeto borrado se puede restaurar. | P1 |
| SHEET-11 | **Monedas**: campos numéricos con valor relativo definidos por el molde. Convertir usa lo que alcanza para monedas enteras, y lo que sobra queda donde estaba. | P1 |
| SHEET-12 | **Espacios de equipo**: el molde define espacios con un límite, que el GM puede cambiar en cada ficha sin que aplicar el molde lo pise. Lo que supera el límite no se equipa; un objeto sin espacio se equipa sin límite. Lo equipado se ve en **Equipo activo**, en el HUD. | P1 |
| SHEET-13 | **Catálogo del mundo**: el GM crea objetos y decide cuáles ven los jugadores. Tomar uno crea una copia independiente en la ficha. | P1 |
| SHEET-14 | **Dar**: un jugador ofrece objetos a otro personaje de su partida; se mueven recién cuando el otro acepta, y se pueden rechazar o cancelar. | P1 |

### 5.2 Motor de dados

| ID | Requisito | Prio |
|---|---|---|
| DICE-01 | Notación `NdX` con **cualquier X entre 2 y 1000** (D-01), combinables: `2d8 + 1d14 + 4`. Constantes, `+ − ×`, paréntesis y variables `@fuerza`. Los dados D2, D4, D6, D8, D10, D12, D14, D16, D18, D20, D22, D24, D26, D28, D30 y D100 aparecen como **botones rápidos** en la bandeja de dados. | P1 |
| DICE-02 | **Quedarse con los mejores/peores** (D-02): `NdXkhK` (*keep highest*: quedarse con los K más altos) y `NdXklK` (*keep lowest*), con cualquier cantidad de dados. Ej.: `2d20kh1` ventaja, `3d20kh1` ventaja doble, `2d20kl1` desventaja, `4d6kh3` tirar 4d6 y sumar los 3 mejores. El desglose muestra tachados los dados descartados. El micro-panel de modificadores (DICE-04) tiene botones rápidos "Ventaja" / "Desventaja" con la cantidad de dados extra. | P1 |
| DICE-02b | Otras notaciones (explosivos `1d6!`, éxitos `5d10>=7`, repetir `1d20r1`) solo si el sistema homebrew las usa. ❓ D-02b | P2 |
| DICE-03 | **Botón de tirada inline** en texto, celdas de tabla y propiedades: sintaxis `[Ataque con Espada: 1d20 + @fuerza]`. Se renderiza como botón con etiqueta. | P1 |
| DICE-04 | Clic → tirada inmediata. Clic secundario / mantener pulsado / ícono ⚙ → **micro-panel de modificadores al vuelo**: sumar/restar N, multiplicar ×N (con etiqueta, p. ej. "+3 ventaja táctica", "×2 crítico"), tirada oculta (solo GM), repetir N veces. No altera la fórmula original. | P1 |
| DICE-05 | Con internet, la aleatoriedad se genera en el **servidor** (CSPRNG) para que ningún cliente pueda falsificar resultados. **Excepción (T6d, 2026-12-23):** las tiradas hechas sin internet las tira el celular. Entran al registro al volver la conexión, con su hora real, y la base les pone la marca «Sin conexión», que ven todos: quien sepa programar puede inventar un resultado. La base rechaza una fórmula que no se lee, un dado fuera de sus caras y una fecha futura o de hace más de 30 días. | P1 |
| DICE-06 | Bandeja de dados libre (escribir una fórmula ad-hoc) accesible desde cualquier pantalla. | P1 |
| DICE-07 | Animación ligera del resultado (sin dados 3D en v1). ❓ | P2 |

### 5.3 Registro de tiradas (Roll Log)

| ID | Requisito | Prio |
|---|---|---|
| LOG-01 | Panel **de la partida** compartido en tiempo real con: quién tiró (jugador + personaje), desde qué botón/página, fórmula, desglose por dado, modificadores aplicados, total, hora. | P1 |
| LOG-02 | **Tiradas ocultas del GM**: son así por defecto; solo el GM las ve, salvo que tilde «Mostrar a los jugadores» (los jugadores ven "El GM tiró en secreto" ❓ o nada). | P1 |
| LOG-03 | Tiradas "solo para mí y el GM" para jugadores (tirada privada). ❓ | P2 |
| LOG-04 | Resaltar críticos/pifias (máximo/mínimo natural en d20, configurable). | P2 |
| LOG-05 | Historial persistente **por partida**, paginado y **agrupado por sesión de juego**; el GM puede limpiarlo. | P1 |

### 5.4 Sesiones de juego (D-07)

| ID | Requisito | Prio |
|---|---|---|
| SES-01 | El GM **inicia** y **termina** una sesión de juego (número automático, título, fecha real, fecha del mundo opcional). Las sesiones pertenecen a una **partida**; solo puede haber una sesión activa por partida. | P1 |
| SES-02 | Mientras hay una sesión activa, cada tirada y cada entrada de diario nueva queda asociada a ella. | P1 |
| SES-03 | Cada sesión tiene una **página de resumen** (página normal de la wiki, nace oculta) con la lista de sesiones en orden. El GM puede elegir por partida con qué plantilla nace. | P1 |
| SES-04 | Vista de sesión: resumen + tiradas de esa sesión + entradas de diario públicas de esa sesión. | P2 |

---

## 6. Multimedia y mapas

### 6.1 Mapas interactivos

| ID | Requisito | Prio |
|---|---|---|
| MAP-01 | Subir imágenes de mapa (mundo, región, mazmorra) de gran tamaño; zoom y desplazamiento fluidos (teselado para imágenes muy grandes ❓). | P2 |
| MAP-02 | **Capas** apilables (p. ej. político, geográfico, rutas), cada una con visibilidad. | P2 |
| MAP-03 | **Pines** con ícono, color, etiqueta y enlace a una página; hover → vista previa; clic → abre la página. | P2 |
| MAP-04 | Visibilidad por pin y por capa. | P2 |
| MAP-05 | Mapas anidados: un pin puede enlazar a otro mapa (ciudad dentro del mapa del reino). | P2 |
| MAP-06 | Un mapa puede incrustarse como bloque en una página. | P2 |

### 6.2 Editor de imágenes integrado

| ID | Requisito | Prio |
|---|---|---|
| IMG-01 | Edición **no destructiva**: la imagen original se conserva; anotaciones y filtros se guardan como capas/parámetros. | P2 |
| IMG-02 | Herramientas de anotación: pincel a mano alzada, flecha, línea, rectángulo/elipse, etiqueta de texto, borrador, colores y grosores. | P2 |
| IMG-03 | **Niebla de guerra por partida**: capa de máscara oscura; el GM revela/oculta zonas con pincel o formas **para la partida en curso** (cada grupo exploró zonas distintas). Los jugadores ven el resultado en tiempo real. | P2 |
| IMG-04 | La niebla es **solo visual** (S-05): se dibuja en el navegador encima del mapa. Se acepta que alguien con conocimientos técnicos podría quitarla. | P2 |
| IMG-05 | Filtros: brillo, contraste, saturación, tono, sepia, blanco y negro, pixelado, posterizado, tinte con color del tema. | P2 |
| IMG-06 | Exportar la imagen resultante como nuevo archivo. | P2 |

### 6.3 Audio con reproductor persistente

| ID | Requisito | Prio |
|---|---|---|
| AUD-01 | Bloque de audio (subir archivo: mp3, ogg, wav, m4a) con título, portada opcional y reproductor inline. | P2 |
| AUD-02 | Propiedad de tipo Audio en la Infobox/colecciones (p. ej. voz del NPC). | P2 |
| AUD-03 | **Persistencia**: al navegar fuera de la página, el audio sigue sonando en un **mini-reproductor flotante** (esquina), con play/pausa, volumen, bucle, barra de progreso, enlace "volver al origen" y cerrar. | P2 |
| AUD-04 | **Una sola pista** a la vez en el reproductor global (M-01): reproducir otra reemplaza la actual. | P2 |
| AUD-05 | **Audio sincronizado del GM** (futuro, M-02): el GM pulsa "reproducir para todos" y suena en los navegadores de los jugadores conectados. | P2 |

---

## 7. Requisitos no funcionales

| ID | Requisito |
|---|---|
| NFR-01 | **Seguridad**: ningún dato oculto llega al cliente de un usuario sin permiso; cubierto por tests automáticos de RLS (ver PERMISSIONS §8). |
| NFR-02 | **Rendimiento**: página típica (< 200 bloques) interactiva en < 2 s en 4G; búsqueda con resultados en < 300 ms para 10 000 páginas. |
| NFR-03 | **Escala objetivo por mundo**: 5 000 páginas, 100 000 bloques, 10 usuarios simultáneos (uso personal). |
| NFR-04 | **Móvil primero** para lo que se usa en sesión (A-07): lectura de la wiki, ficha, dados, roll log y diario. Edición avanzada del GM (layouts, plantillas, editor de imagen, tema) optimizada para escritorio. |
| NFR-04b | Instalable como **PWA** (ícono en la pantalla de inicio del móvil). Hecho: el service worker solo guarda la app sin conexión, un único archivo sin datos que se reemplaza entero en cada publicación. Lo que cada uno guarda para usar sin internet va aparte (NFR-04c). |
| NFR-04c | **Usar la app del jugador sin internet** (decisión del 2026-12-18, ampliada el 2026-12-23 con la T6). **Leer: hecho.** Un jugador elige, en cada dispositivo, guardar su ficha, su diario y secciones de la wiki (todo apagado por defecto; el GM, su wiki y las fichas de su mundo, solo para leer; 1 000 páginas y 20 MB de texto, y 30 MB de imágenes entre la ficha, el diario y la wiki; las de la ficha y las de la wiki se eligen aparte). Vence a los 7 días sin comprobarse y se borra al apagarlo, al cerrar sesión, al cambiar de cuenta o al perder el acceso. Diseño: [PLAN-SIN-INTERNET](PLAN-SIN-INTERNET.md) (T4) y [PLAN-SIN-INTERNET-2](PLAN-SIN-INTERNET-2.md) (T6). **Escribir el diario: hecho** (T6b): notas nuevas, seguir un capítulo y cambiar un párrafo, solo texto, títulos y listas; al volver internet llega una sola vez, lo agregado nace privado y, si en la web cambió lo mismo, quedan los dos. Lo que falta enviar no vence. **Cambiar los valores, los objetos y las habilidades de la ficha: hecho** (T6c): los números viajan como diferencia y se suman a lo que haya; al volver internet el jugador ve la lista, saca lo que no quiere y confirma; lo que no se puede aplicar lo dice sin explicar por qué. Los efectos de estados y objetos se recalculan con internet. Usar una habilidad gasta al llegar, con las reglas de siempre, y si algo quedaría bajo 0 lo vuelve a preguntar. **Tirar los dados: hecho** (T6d): con los valores de la ficha guardada, desde «Dados» o desde la ficha; llegan solas al registro, una sola vez, con su hora y la marca «Sin conexión» (DICE-05). Descansar no entra: el jugador tampoco lo hace a mano en la web. |
| NFR-09 | **Coste cero** de infraestructura mientras sea posible (A-05): planes gratuitos de **Supabase** (incluidos los archivos) y **Vercel**. Ver STRUCTURE ADR-007. |
| NFR-10 | **Presupuesto de almacenamiento**: compresión al subir, caché de archivos en el navegador y panel de uso con aviso al 80 % del límite gratuito de Supabase. |
| NFR-05 | **Accesibilidad**: WCAG 2.2 AA en el tema por defecto, navegación por teclado del editor y menús. |
| NFR-06 | **Idioma**: interfaz en español ❓ (i18n preparado). |
| NFR-07 | **Respaldo**: exportación completa de un mundo (JSON + archivos) por el GM. ❓ |
| NFR-08 | **Navegadores**: en PC, **Chrome** y **Opera GX** (ambos Chromium) son los objetivos principales; en móvil, **Chrome en Android** (H-05: todos los jugadores usan Android). Edge funciona por ser Chromium; Firefox de escritorio, "mejor esfuerzo". Safari/iPhone no es objetivo. |

---

### 7.1 Importación

| ID | Requisito | Prio |
|---|---|---|
| IMP-02 | **Importar una ficha** desde un formato que llena la IA de cada jugador (Obsidian, Notion o cualquier nota): se valida todo, se muestra una vista previa (qué entra, qué no se reconoció, qué se pisa), se guarda todo o nada, solo en la ficha propia, y se puede deshacer entera. Nunca puede marcar algo como oculto o público. Pendiente. | P1 |
| IMP-01 | **Importador de bóveda de Obsidian** (A-06): carpetas → árbol de páginas, Markdown → bloques, `[[enlaces]]` → menciones, frontmatter → propiedades de Infobox, imágenes → assets. Todo lo importado nace oculto. | P2 |

### 7.2 Integración con agentes de IA (I-01..I-08)

**La IA propia de cada jugador es parte del core del producto** (A-17, decisión del 2026-12-18), no un extra: cada jugador usa su IA para armar y mantener su ficha. Se entrega en dos pasos: primero un **formato importable** que cualquier IA llena y la app valida, con vista previa y deshacer (sin conexión directa); después la **conexión MCP**. El orden está en el ROADMAP.

La conexión usa **MCP** (*Model Context Protocol*), un estándar abierto: el mismo servidor sirve para cualquier IA compatible (I-04). Objetivo: **Claude** (escritorio, web y Claude Code), **ChatGPT**, **Codex** y **Antigravity**; el soporte exacto de cada uno se comprueba al implementarlo. Para IAs sin MCP queda la exportación Markdown (AI-08).

Orden acordado (I-08): primero MCP, después Markdown.

| ID | Requisito | Prio |
|---|---|---|
| AI-01 | **MCP de lectura**: la IA puede buscar, leer páginas, colecciones, línea de tiempo, misiones, roll log e informes de sesión. Entra con la identidad de quien la conecta: un jugador solo ve lo que ve su personaje (RLS) (I-02: GM y jugadores). | P2 |
| AI-02 | **Conectar una IA**: pantalla en Ajustes donde cada usuario autoriza a su IA y elige permisos: *solo leer* · *proponer cambios en mi ficha y diario* (jugador) · *proponer cambios en la wiki* (GM) · *redactar solicitudes de conocimiento* (REQ-07). Cada conexión tiene nombre ("Claude de Ana"), caduca y se revoca con un clic. | P2 |
| AI-03 | **La IA nunca cambia nada directamente** (I-03): todo lo que escribe es una **propuesta** con el cartel **"🤖 Pendiente de revisión"**. Contenido nuevo: se crea **oculto** y marcado. Cambios o borrados de contenido existente: quedan **en espera**, sin aplicarse, hasta que alguien los apruebe. Así una IA no puede borrar una ficha "por accidente". | P2 |
| AI-04 | **Revisión** (P-01): las propuestas sobre la **ficha o el diario** de un jugador las aprueba **ese jugador**; al aprobarse, el GM recibe una **notificación** "🤖 La IA cambió la ficha de Lyra" y las verifica después (marca **"Verificado por el GM"** o deshace). Las propuestas sobre la wiki las aprueba el GM. | P2 |
| AI-05 | La IA **no puede**: revelar ni cambiar visibilidad, borrar definitivamente, aprobar propuestas, gestionar conexiones ni tocar ajustes. Freno de seguridad: máximo de operaciones por conversación y bloqueo si intenta borrar mucho de golpe. | P2 |
| AI-06 | Todo lo que hace una IA queda en la **auditoría** (AUDIT-01) marcado con el nombre de la conexión y agrupado por conversación, para **deshacerlo entero** (ROLL-01). | P2 |
| AI-07 | **Instrucciones para IA ("skill")**: archivo descargable con cómo usar la wiki (herramientas, reglas: proponer en vez de cambiar, pedir conocimiento, no inventar lore como si fuera canon). Formatos para Claude y para las demás IAs. | P2 |
| AI-08 | **Exportar a bóveda Markdown estilo Obsidian**, manual (.zip) (I-06): carpetas = árbol, un `.md` por página, propiedades en el *frontmatter*, menciones como `[[enlaces]]`, imágenes en `adjuntos/`. **Sin secretos** (I-07): solo lo visible para todos, o lo que ve una participación concreta si la exporta un jugador. | P2 |
| AI-09 | Chat de IA **dentro** de la web («Mi IA», panel derecho), **con la clave de cada uno** (I-06): Gemini gratis, OpenAI, Claude u OpenRouter. La clave y la charla quedan en el navegador; la web no paga nada ni las recibe. Lee y propone con los mismos límites que una IA conectada por MCP. | Should |

### 7.3 Auditoría, historial, respaldos y recuperación

Tres redes de seguridad, de la más fina a la más gruesa: **historial** (deshacer un cambio concreto) → **papelera** (recuperar lo borrado) → **respaldo** (recuperar todo si algo grave falla).

| ID | Requisito | Prio |
|---|---|---|
| AUDIT-01 | **Registro automático** de toda creación, cambio y borrado de contenido, hecho por la propia base de datos (no depende de que nadie se acuerde): quién, cuándo, **vía** (web · IA "nombre de la conexión" · sistema · restauración), partida y sesión activas, y valores **antes y después**. | P0 |
| AUDIT-02 | **Lotes**: cada **punto de guardado** (ED-13b), propuesta aprobada o conversación de IA forma un lote, para poder deshacerlo de una vez. | P0 |
| AUDIT-03 | **Panel de auditoría** (GM): filtros por persona, partida, sesión, página, vía (p. ej. "todo lo que hizo una IA ayer") y tipo de cambio. | P1 |
| AUDIT-04 | **Historial** de cada página y ficha: lista de cambios con antes/después. El jugador ve el historial de sus fichas y su diario (solo de lo que puede ver). | P1 |
| AUDIT-05 | **Sesión automática**: si en una partida se tiran dados o se cambian fichas sin sesión iniciada, se crea "Sesión sin registrar (fecha)", que se cierra sola tras 3 h sin actividad. El GM puede renombrarla o unirla a otra. | P1 |
| AUDIT-06 | **Informe de sesión** generado con la auditoría + el roll log: tiradas, cambios de vida y estados, objetos ganados o perdidos, revelaciones y páginas creadas. Sirve de base para el resumen (a mano, o una IA como propuesta). | P1 |
| AUDIT-07 | Retención: detalle completo 180 días; después se compacta (queda quién/cuándo/qué, sin los valores) para no llenar la base de datos (❓ B-03). | P2 |
| AUDIT-08 | **Compactar autoguardados**: los autoguardados de un mismo bloque entre dos puntos de guardado se juntan en una sola entrada (primer "antes", último "después"). Así el historial no crece con cada tecla. | P0 |
| ROLL-01 | **Restaurar (GM)**: el GM puede volver **cualquier** bloque, propiedad, página o ficha a **cualquier** punto de guardado anterior, o deshacer un lote completo (p. ej. todo lo que hizo una IA). Restaurar también queda registrado y se puede deshacer. | P1 |
| ROLL-02 | **Papelera**: páginas, bloques y archivos borrados se guardan 30 días antes de borrarse de verdad. | P1 |
| ROLL-03 | **Borrado protegido**: borrar una ficha o una página grande pide escribir su nombre para confirmar. | P1 |
| ROLL-04 | **Deshacer propio (todos)** (B-04): cualquier usuario puede deshacer sus **últimos 5 puntos de guardado** en lo que él mismo puede editar (jugador: su ficha y su diario). Solo deshace **sus propios** cambios: nunca los del GM ni los de otros (p. ej. el daño que el GM aplicó a su vida). El GM recibe una notificación. | P1 |
| BAK-01 | **Respaldo automático** de la base de datos: **cada día**, **al terminar cada sesión de juego** y con un botón **"Respaldar ahora"** para el GM (B-01). También cuando se **cierra sola una sesión automática** (B-05). Cifrado con **candado y llave** (`age`, B-02, ver STRUCTURE ADR-010) y guardado 30 días. | P0 |
| BAK-02 | Archivos: nunca se sobrescriben (cada subida es un archivo nuevo) y los borrados pasan por la papelera. Botón **"Descargar respaldo completo"** (base de datos + archivos), recomendado una vez al mes. | P1 |
| BAK-03 | **Restaurar desde respaldo**: guía paso a paso para el caso grave, y restauración de un solo mundo desde su exportación (NFR-07). Se prueba de verdad al menos una vez (un respaldo que nunca se probó no es un respaldo). | P1 |
| BAK-04 | Panel **Respaldos** en Ajustes: fecha del último respaldo y aviso si falló o tiene más de 2 días. | P1 |

### 7.4 Notificaciones

| ID | Requisito | Prio |
|---|---|---|
| NOTIF-01 | **Campana de notificaciones** dentro de la web, con contador y lista. | P1 |
| NOTIF-02 | Avisos al **GM**: la IA cambió la ficha de un jugador (AI-04), nueva solicitud de conocimiento (REQ-02), un jugador deshizo un guardado (ROLL-04), falló un respaldo (BAK-04). | P1 |
| NOTIF-03 | Avisos al **jugador**: su solicitud cambió de estado (REQ-05), nueva información revelada (❓ S-04), una IA dejó una propuesta para revisar. | P1 |
| NOTIF-04 | El texto de un aviso se arma solo con lo que el destinatario puede ver (nunca un título de página oculta). | P1 |
| NOTIF-05 | Avisos **push** en el móvil Android (web instalada como app). Por ahora basta con la campana (N-01); queda preparado para añadirlo más adelante. | P2 |

---

## 8. Fuera de alcance

- Registro abierto de DM y planes de pago: **gratis ahora, pagar más adelante** si hace falta (A-19). Crear mundos queda limitado a quien el dueño habilite.
- **A futuro** (A-15, A-16; decidido el 2026-12-18, sin fecha): varios DM por mundo, y DM desconocidos con su propia copia de la app (su propio Supabase y Vercel). Hoy un índice de la base impide dos GM en un mundo, a propósito.
- Tablero táctico con tokens y movimiento por casillas (VTT completo).
- Chat de texto/voz.
- Edición colaborativa en tiempo real carácter a carácter (E-01): nunca editan más de 2 personas a la vez. Bloqueo suave por bloque + último en escribir gana (ver STRUCTURE §4.4).
- Niebla de guerra "a prueba de trampas" (S-05).
- App nativa. Modo offline **completo**: lo que sí entra es **lo del jugador**: leer, su ficha, su diario y sus dados (NFR-04c, [plan](PLAN-SIN-INTERNET-2.md), que reemplaza a A-18); el GM solo lee, y el resto sin conexión queda fuera.
- Marketplace público de plantillas/temas.
