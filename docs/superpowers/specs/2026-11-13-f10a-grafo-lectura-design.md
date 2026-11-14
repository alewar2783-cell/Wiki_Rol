# F10a — Grafo de conexiones: datos, seguridad y visor de solo lectura

Fecha: 2026-11-13. Estado: borrador para aprobación.

Primera mitad de la F10 (la segunda, 10b, suma conexiones manuales y posiciones fijas; está esbozada al final). Requisitos de esta
parte: **GR-01** (menciones + relaciones), **GR-04** (ocultamiento calculado en el servidor), **GR-05** (filtros y grafo local) y
**GR-06** (clic y vista previa). PERM-03, EXP-04 y PERMISSIONS F-05 aplican de lleno. Reutiliza de la F3 los enlaces, `can_see` y
las vistas previas de menciones; de la F4 los enlaces de relación; de la F8b/F9 el patrón de widgets imperativos (carga solo en
cliente, remontar bajo `Activity`, partes `*View` testeables).

## Objetivo

Que cualquier miembro del mundo vea **cómo se conectan las páginas**: una pantalla **Grafo** con todo lo que ve (con filtros) y,
en cada página, un panel **Conexiones** con su grafo local. Lo que alguien no puede ver **no existe** para su navegador: ni como
nodo, ni como arista, ni como «???». Es una herramienta de orientación, no de edición (la edición llega en la 10b).

## Decisiones tomadas con la persona usuaria (2026-11-13)

- **Dónde vive:** pantalla «Grafo» en la barra lateral (todos los miembros) **y** grafo local dentro de cada página.
- **Partir la F10:** 10a (esto) y 10b, cada una con su spec, plan y PR.
- **Mundo de tamaño desconocido:** hay un **tope de nodos** (1 500) y, al pasarlo, la pantalla pide filtrar. Sigma.js queda como
  plan B si Cytoscape no alcanza.
- **«Ver como…»:** la función acepta la participación simulada (`p_as_participation`), igual que Infobox y páginas.
- **Nodos:** ícono de la página (emoji o imagen de F7), borde con el color de su colección (sale del tema, con contraste) y
  **tamaño según la cantidad de conexiones**.
- **Aristas:** tres estilos según el origen. Mención = línea fina gris. Relación = línea sólida con el nombre de la propiedad como
  etiqueta. (Manual = color propio, flecha y etiqueta: llega en la 10b.) Varias menciones entre las mismas dos páginas se dibujan
  como **una sola línea**. Los filtros prenden y apagan cada tipo.
- **Celular:** un toque selecciona el nodo y abre una **tarjeta con la vista previa y un botón «Abrir página»**. En escritorio:
  hover = vista previa, clic = abrir (GR-06). Pan y zoom con los dedos.
- **Actualización:** sin canal en vivo. El grafo se vuelve a pedir al abrir la pantalla y al volver el foco a la pestaña.
- **Grafo local:** 1 salto por defecto, selector hasta 3.
- **Posiciones (10b):** una disposición por mundo, **dejando abierta una por campaña** más adelante (una campaña puede suceder 30
  años antes que otra); por eso la tabla de la 10b tendrá una columna opcional de campaña que hoy no se usa.

## Decisiones técnicas (mías, a revisar)

- **Una función en la base arma el grafo ya filtrado.** `get_graph(p_world_id, p_center_page_id, p_hops, p_collection_ids,
  p_include_orphans, p_as_participation)` es `security definer` como `get_page_backlinks` (la tabla `links` no tiene políticas:
  nadie la lee directo) y filtra **todo** con `can_see` y las reglas de abajo. Descarté bajar todo el grafo al navegador y filtrar
  ahí: llegarían datos que el jugador no debe ver.
- **Qué es un nodo:** páginas `kind` `page` o `folder` del mundo, no borradas (la papelera nunca aparece, tampoco para el GM),
  visibles para quien mira (`can_see` sobre la visibilidad efectiva, que ya cubre expansiones inactivas, EXP-04). **No** entran
  las páginas `item` ni `ability` (fichas modulares) **ni las de diario** (las entradas del diario son un espacio personal; [mía],
  se pueden sumar después). **Páginas sin ninguna conexión visible** («huérfanas») no se dibujan salvo que se prenda «Mostrar
  páginas sin conexiones» (apagado por defecto: con un bestiario de 300 criaturas sueltas taparían todo).
- **Qué es una arista:** una fila de `links` con las **mismas reglas que los backlinks**. Mención: la página origen, el **bloque** y
  la página destino se ven, y el bloque no está borrado. Relación: la página origen, la **definición de propiedad**, el **valor** y
  la página destino se ven. Origen distinto del destino. Se agrupan por (origen, destino, tipo y, en relaciones, propiedad). Solo
  se devuelve una arista si **ambos extremos** son nodos devueltos.
- **Grafo local = recorrido sobre las aristas visibles**, no sobre todas: un camino que pasa por una página oculta **no cuenta**
  (si no, el número de saltos filtraría que existe). Se hace en la base con una consulta recursiva, no en el navegador.
- **Tope:** si, con los filtros aplicados y sin página central, los nodos visibles pasan de **1 500**, la función no devuelve
  nodos ni aristas: devuelve `truncated: true`, el total y la lista de colecciones visibles con su cantidad de páginas (conteos
  siempre con RLS, F-08), y la pantalla pide elegir una colección o abrir el grafo local. El grafo local tiene su propio tope
  (500 nodos; si lo pasa, se recorta por cercanía y se avisa).
- **Colecciones en la respuesta:** `id`, nombre (título de la carpeta raíz) y cantidad, solo de las que quien mira ve. Un nodo cuya
  colección no se ve sale **sin colección** (así no se filtra la existencia de la colección oculta).
- **Forma de la respuesta:** un `jsonb` con `nodes` (`id`, `title`, `icon`, `kind`, `collection_id`, `degree`), `edges` (`id`
  estable, `kind`, `source`, `target`, `label`), `collections`, `truncated`, `total_nodes`. Sin fechas ni ids secuenciales (F-13).
- **Filtros en la URL:** `/w/<slug>/grafo?c=<colecciónId>&foco=<páginaId>&saltos=1&huerfanas=1`. El servidor lee los parámetros
  y pide el grafo; así se puede compartir el enlace, y «Ver como…» se aplica igual que en el resto de las pantallas. Los
  interruptores de **tipo de arista** son solo del navegador (no cambian qué se pide).
- **Cytoscape.js directo, sin wrapper**, con el layout **`fcose`** (mejor y más rápido que el `cose` incluido). Se carga solo en el
  cliente (`next/dynamic` con `ssr: false`) y se remonta con una `key` nueva desde un `useLayoutEffect` cuando `Activity` lo
  oculta y lo muestra (mismo patrón que `map-canvas.tsx`). El layout corre en el hilo principal: con el tope de nodos se acepta;
  por encima de 300 nodos sin animación y con calidad «draft». **La 10a no guarda posiciones:** cada apertura reacomoda.
- **Colores:** salen de los tokens `--wiki-*` leídos al montar (y al cambiar el tema). El color de cada colección es una función
  pura del orden de la colección y del tema, con **contraste mínimo 3:1 contra el fondo** (testeada). Nada de colores fijos.
- **Íconos:** emoji → SVG chico con el emoji como imagen del nodo; imagen → ruta estable `/w/<slug>/imagen/<assetId>`. Si no carga,
  el nodo queda como círculo de color con la inicial.
- **Vista previa:** se reutiliza la misma pieza y la misma consulta que las menciones (`mention-preview`, RPC de vista previa con
  RLS, F-16), posicionada con la posición del nodo en pantalla.
- **«Ver como lista»:** un interruptor que muestra las mismas conexiones como una **tabla** (origen → destino, tipo, etiqueta). Es
  la alternativa accesible (el `<canvas>` no se lee con lector de pantalla) y lo que permite probar con Playwright qué llegó a
  cada cuenta.
- **Panel «Conexiones» en cada página:** junto a «Páginas que mencionan esto»; plegado por defecto en todos los tamaños (se corrigió durante la ejecución), y el grafo
  se carga (con Cytoscape) recién al desplegarlo, para que las páginas no paguen el costo de la librería. Muestra 1 salto con
  selector hasta 3 y un enlace «Ver en el grafo» a la pantalla con `foco` y `saltos`.
- **Barra lateral:** entrada «Grafo» para todos los miembros (`graphHref`, como `mapsHref`).
- **Índice:** `links (world_id)` para la lectura del mundo entero.

## Qué hace cada rol

- **Jugador (Ana, Bruno):** ve el grafo de lo que ve; sin editar. Con participación activa, lo mismo que ya ve en las páginas.
- **GM:** ve todo lo no borrado. Con «Ver como…», exactamente lo del jugador simulado.

## Seguridad (lo que hay que probar sí o sí)

- Una página oculta no aparece como nodo **ni como extremo de arista**, y no se enmascara con «???» (revelaría que existe).
- Una mención en un **bloque oculto**, una relación en un **valor o columna oculta**, o hacia una página oculta: la arista no llega.
- Una página en la **papelera**, de **expansión inactiva**, `item`, `ability` o de **diario** no llega.
- Los conteos (`degree`, cantidades por colección, `total_nodes`) cuentan solo lo visible.
- Un grafo local no recorre páginas ocultas; con un centro oculto o inexistente la respuesta es igual a la de «no existe».
- `p_as_participation` solo funciona para el GM del mundo; un jugador que lo mande no cambia nada.
- **Canario e2e:** se amplía el test `CANARIO-` de la navegación de Ana/Bruno (ya recorre «grafo»): una página, un bloque y una
  relación ocultos con `CANARIO-` no pueden aparecer en la respuesta de la función, en el HTML ni en la vista de lista, tampoco
  con «Ver como…».

## Pruebas

- **pgTAP:** nodos y aristas por rol y por «ver como», cada caso de arriba, el recorrido por saltos, el tope y los conteos, y que
  `anon` y los no miembros no puedan llamar a la función.
- **Vitest:** piezas puras en `src/lib/graph/` (convertir la respuesta a elementos de Cytoscape, tamaño por conexiones,
  color por colección con contraste, filtros por tipo de arista, lectura y escritura de los parámetros de la URL) y las partes
  `*View` (barra de filtros, lista, tarjeta de vista previa, panel «Conexiones», aviso de tope).
- **Playwright:** abrir el grafo como GM y como Ana, filtrar por colección, cambiar a lista, grafo local desde una página, la
  tarjeta en tamaño celular, y el canario. El canvas no se puede leer por DOM; se prueba con la vista de lista y exponiendo en el
  elemento del canvas atributos de datos con la cantidad de nodos y aristas.

## Fuera de alcance de la 10a

Conexiones manuales, posiciones fijas y arrastrar nodos (10b); recargar en vivo; Sigma.js; grafo de campaña o de partida;
mostrar entradas de diario; exportar la imagen del grafo; reconstruir el grafo con «línea de tiempo».

## Parte 10b (esbozo, se detalla cuando llegue)

- **`links.kind = 'manual'`** con `label`, `color` (del tema o de una lista corta), `directed`, visibilidad propia
  (`visibility`, `visible_to`; **nace oculta**) y `source_page_id`/`target_page_id`. Visibilidad efectiva = propia ∩ origen ∩
  destino, calculada al leer (no guardada) para no tener que recalcularla cuando cambian las páginas.
- **Crear:** en el grafo (modo «Editar», solo GM y escritorio), arrastrando de un nodo a otro; y desde una página con
  «Conectar con…» (buscador de las menciones). Formulario con etiqueta, color, dirección y quién la ve.
- **`graph_positions`:** `world_id`, `campaign_id` (opcional, hoy siempre nulo), `page_id`, `x`, `y`, `pinned`; solo escribe el GM.
  Arrastrar un nodo lo fija; un candado lo suelta; las páginas sin posición se acomodan solas; las posiciones de páginas que
  quien mira no ve no se devuelven.
- **Filtro** por tipo de arista suma «Manuales»; el panel «Conexiones» de cada página las lista.

## Qué queda a criterio de quien lo construya

El diseño exacto de la barra de filtros y de la tarjeta, la escala de tamaños de nodo (propuesta: 24–56 px, raíz cuadrada de las
conexiones), el texto de los avisos, el nombre de las claves en la URL si chocan con algo existente, y cuándo conviene mostrar
etiquetas de arista según el zoom (propuesta: solo desde cierto zoom, para no llenar la pantalla).
