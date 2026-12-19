# Guía F10a — Grafo de conexiones (ver cómo se enlazan las páginas)

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo (ROADMAP F10, primera mitad: GR-01, GR-04, GR-05 y GR-06): que cualquier miembro del mundo vea **cómo se conectan las
> páginas**, con una pantalla **«Grafo»** y un panel **«Conexiones»** en cada página, sin recibir nunca nada que no pueda ver.
> La spec y el plan están en `docs/superpowers/specs/2026-11-13-f10a-grafo-lectura-design.md` y
> `docs/superpowers/plans/2026-11-13-f10a-grafo-lectura.md`. La segunda mitad (10b: conexiones manuales y posiciones fijas) queda
> para otro PR.

## Qué es (y qué no es)

El grafo dibuja **páginas como círculos y conexiones como líneas**. Hay dos clases de conexión, las mismas que ya mostraban los
backlinks («Páginas que mencionan esto»):

- **Mención:** una página nombra a otra con `@` dentro de un bloque. Línea fina y gris, sin flecha.
- **Relación:** una propiedad de tipo relación de una colección apunta a otra página (por ejemplo «Aparece en»). Línea sólida con
  flecha y el nombre de la propiedad como etiqueta.

Es una herramienta de **orientación**, no de edición: no se crean ni se mueven conexiones (eso llega en la 10b), y cada vez que
abrís la pantalla el dibujo se **reacomoda solo** (todavía no se guardan posiciones).

Lo importante de seguridad: lo que alguien no puede ver **no existe** para su navegador. Una página oculta no sale como círculo,
ni como extremo de una línea, ni como «???». No hay forma de «adivinarla» por la forma del grafo.

## Qué hay

| Qué | Dónde |
|---|---|
| **Función `get_graph`** (nodos, aristas, colecciones, tope y grafo local, todo filtrado con `can_see`) e índice `links_world_idx` | `supabase/migrations/20261122120000_graph.sql` y `20261122120100_graph_local.sql` |
| **Piezas puras** — tipos y lectura de la respuesta, parámetros de la dirección, estilo (tamaño por conexiones, colores por colección con contraste, estilo de aristas, íconos) y elementos de Cytoscape | `src/lib/graph/` (`types`, `data`, `params`, `style`, `elements`) |
| **Consulta y acción** — pedir el grafo del mundo y el local de una página | `src/server/queries/graph.ts` (`getGraph`), `src/server/actions/graph.ts` (`loadLocalGraph`) |
| **Tarjeta de vista previa compartida** con las menciones | `src/components/pages/page-preview-card-view.tsx` (extraída de `mention-preview.tsx`) |
| **Pantalla y piezas** — lienzo Cytoscape, barra de filtros, lista accesible, avisos, vista previa y panel «Conexiones» | `src/components/graph/` y `src/app/w/[worldSlug]/grafo/page.tsx` |
| **Barra lateral y página** — entrada «Grafo» y el panel dentro de cada página | `src/components/shell/sidebar.tsx`, `src/app/w/[worldSlug]/p/[pageId]/page.tsx` |
| **Textos** | `src/i18n/es.ts` (sección `graph`) |
| **pgTAP y e2e** (con el canario) | `supabase/tests/graph.test.sql`, `e2e/graph.spec.ts`, `e2e/canary.spec.ts` |

## Cómo funciona

### La función `get_graph` arma el grafo ya filtrado

Se descartó bajar todo el grafo al navegador y filtrar ahí: llegarían datos que el jugador no debe ver. En cambio, una función en
la base (`security definer`, como `get_page_backlinks`, porque la tabla `links` no tiene políticas) devuelve **solo** lo que quien
llama puede ver, con estas reglas:

- **Nodos:** páginas normales y carpetas del mundo, no borradas, visibles para quien mira. **No** entran las fichas modulares
  (`item`, `ability`) ni las entradas de diario (son un espacio personal). Las páginas **sin ninguna conexión visible** no se
  dibujan salvo que prendas «Mostrar páginas sin conexiones» (un bestiario de 300 criaturas sueltas taparía todo).
- **Aristas:** las mismas reglas que los backlinks. Una mención cuenta si se ven la página origen, el bloque y la destino; una
  relación, si se ven la origen, la propiedad, el valor y la destino. Varias menciones entre las mismas dos páginas son **una
  sola línea**.
- **Conteos:** el tamaño de cada nodo (cantidad de conexiones), la cantidad de páginas de cada colección y el total cuentan solo
  lo visible. Un nodo cuya colección no ves sale sin colección.
- **Ver como…:** el GM puede mirar «como» un jugador y recibe exactamente lo que ese jugador recibiría. Si lo manda un jugador,
  se ignora.
- **Sin ser miembro del mundo:** la función responde `null` (en la práctica el mundo entero ya da 404 antes de llegar al grafo; si igual llegara un `null`, la pantalla muestra el aviso de error).

### El tope

Si, sin página central, los nodos visibles pasan de **1 500**, la función **no devuelve ni nodos ni aristas**: devuelve el total y
la lista de colecciones con su cantidad de páginas, y la pantalla pide **elegir una colección** o abrir el grafo local. Las páginas
ocultas no cuentan para el tope (si no, el aviso revelaría cuántas hay). Si Cytoscape no alcanzara en un mundo enorme, el plan B es
**Sigma.js** (WebGL), anotado en QUESTIONS G-07.

### El grafo local

Con una página como centro (`foco`) y de 1 a 3 `saltos`, la base recorre las conexiones **solo sobre las aristas visibles**: un camino
que pasa por una página oculta no cuenta (si no, el número de saltos revelaría que existe). Si el centro está oculto, borrado o no
existe, la respuesta es **idéntica** en los tres casos (sin ningún título). El grafo local tiene su propio tope de 500 nodos; si lo
pasa, se recorta por cercanía y la pantalla avisa.

### Cómo se dibuja

- **Cytoscape.js** `3.35.0` con el layout **`fcose`** `2.2.0` (versiones exactas). Se carga solo en el navegador con `import()`
  dinámico, y el lienzo se **remonta** cuando `Activity` lo oculta y lo vuelve a mostrar (el mismo patrón que el mapa).
- **Sin animación** (`animate: false`) y con calidad «draft» por encima de 300 nodos. Con animación, tildar dos tipos de conexión
  muy seguido dejaba el grafo sin terminar de acomodarse.
- **Colores del tema:** salen de los `--wiki-*`. El color de cada colección es una función pura del orden y del tema, con
  contraste de al menos 3:1 contra el fondo.
- **Tamaño del nodo:** de 24 a 56 px según la raíz cuadrada de sus conexiones.
- **Íconos:** un emoji se dibuja como un SVG chico; una imagen subida, desde `/w/<slug>/imagen/<assetId>`. Si no carga, queda el
  círculo de color.
- El lienzo expone atributos `data-graph-ready` (`false`, `true` o `error`), `data-graph-nodes`, `data-graph-edges` y
  `data-node-positions` para poder probarlo con Playwright (un `<canvas>` no se lee por el DOM).

### Hover, toque y la lista

- **Escritorio:** pasar el ratón sobre un nodo muestra la vista previa (la misma tarjeta de las menciones, `role="tooltip"`); el
  clic abre la página.
- **Celular:** un toque selecciona el nodo y abre una **tarjeta** (`role="dialog"`) con la vista previa y un botón **«Abrir página»**;
  tocar un nodo **no** navega por sí solo.
- **«Ver como lista»:** una tabla Origen · Conexión · Destino con las mismas conexiones. Es la alternativa accesible para lectores
  de pantalla y la que usa Playwright para comprobar qué llegó a cada cuenta.

### Los filtros y la dirección

`/w/<slug>/grafo?c=<ids de colección>&foco=<página>&saltos=1&huerfanas=1`. El servidor lee los parámetros y pide el grafo, así que
el enlace se puede compartir y «Ver como…» se aplica igual que en las otras pantallas. Los interruptores de **tipo de conexión**
(«Menciones» y «Relaciones») son solo del navegador: no cambian qué se pide, solo qué se dibuja.

### El panel «Conexiones» de cada página

Va después de «Páginas que mencionan esto». **Nace plegado en todos los tamaños** (el spec decía solo en el celular; se corrigió
porque abrirlo por defecto cargaba Cytoscape en cada página). Al desplegarlo carga el grafo local de 1 salto (selector hasta 3),
vuelve a pedirlo si lo cerrás y abrís o si volvés a la pestaña, y tiene un enlace **«Ver en el grafo»** que abre la pantalla con
`foco` y `saltos`.

### Actualización

No hay canal en vivo (decisión del diseño): el grafo se pide al abrir la pantalla y al volver el foco a la pestaña (el panel, al
desplegarlo o al volver el foco).

## Cómo se usa

1. En la barra lateral, pulsá **«Grafo»**. Vas a ver las páginas que podés ver y cómo se conectan.
2. Para achicar el mundo, elegí una **colección**, o apagá **Menciones** o **Relaciones**. «Mostrar páginas sin conexiones» suma las
   sueltas.
3. Pasá el ratón sobre un nodo para ver su vista previa y hacé clic para abrir la página. En el celular, tocalo y usá **«Abrir
   página»**.
4. Dentro de una página, desplegá **«Conexiones»** para ver qué la rodea; los chips **1, 2 o 3 saltos** amplían el círculo y
   **«Ver en el grafo»** lo abre grande.
5. Si preferís texto, **«Ver como lista»** muestra lo mismo como tabla.
6. El GM puede usar **«Ver como…»** para comprobar exactamente qué ve un jugador.

## Límites

- **Solo lectura:** no se crean conexiones ni se mueven nodos (10b).
- **Cada apertura reacomoda** el dibujo (no hay posiciones guardadas todavía), y al apagar o prender un tipo de conexión también.
- **Tope de 1 500 nodos** en el mundo y **500** en el grafo local.
- **Sin entradas de diario, fichas modulares ni páginas borradas.**
- **Sin tiempo real:** hay que volver a abrir o cambiar de pestaña y volver para ver conexiones nuevas.
- **`get_graph` puede ser lenta con miles de relaciones** (ver «Lo que queda para más adelante»).

## Qué probar a mano en Vercel y en el móvil

> Estado: `pgTAP` (76 pruebas del grafo + toda la suite), `Vitest` (1 814 pruebas) y los 7 e2e del grafo pasaron en local; el CI
> del PR 57 también quedó en verde (incluido el bloque del grafo dentro del test principal del canario, que no se pudo correr
> en local). Lo que **no está verificado en un navegador real** es lo visual y lo fino: cómo se ve y se siente, el rendimiento con
> mucho contenido y el comportamiento en un móvil de verdad. Usá el mundo demo con las cuentas de siempre (GM, Ana y Bruno).

### Como GM, en escritorio

1. **Abrir:** barra lateral → **«Grafo»**. Tiene que aparecer el dibujo con círculos de colores (cada colección con el suyo) y
   líneas entre ellos; los círculos con más conexiones se ven más grandes.
2. **Aristas:** una mención es una línea fina gris; una relación, sólida con flecha y etiqueta (por ejemplo «Aparece en»).
3. **Vista previa y clic:** pasá el ratón sobre un nodo → aparece la tarjeta con la vista previa; hacé clic → abre la página. Con
   «Atrás» del navegador, el grafo se vuelve a dibujar.
4. **Filtros:** elegí una colección → quedan solo sus páginas. Apagá «Relaciones» → desaparecen las líneas sólidas. Prendé «Mostrar
   páginas sin conexiones» → aparecen círculos sueltos.
5. **Lista:** «Ver como lista» muestra una tabla con las mismas conexiones.
6. **Panel «Conexiones»:** abrí la «Capitana Vesna» → el panel está **plegado**; desplegalo → carga el grafo local; probá 2 y 3 saltos
   y **«Ver en el grafo»** (abre la pantalla ya enfocada en esa página).
7. **Ver como…:** miralo «como» Ana → el grafo pierde lo que Ana no ve (la carpeta de secretos, el traidor, el Oasis de Sal) y los
   números del mundo cambian.
8. **Tema:** cambiá el tema del mundo y volvé al grafo → los colores siguen siendo legibles sobre el fondo.

### Como jugador (Ana y Bruno), sobre todo en el celular

1. **Abrir** el grafo: tiene que verse menos que para el GM. **No** debe aparecer ninguna página ni línea con `CANARIO-` en el
   nombre, ni nada que Ana no vea en otras pantallas (probalo también con «Ver como lista»).
2. **Celular:** tocá un nodo → se abre una **tarjeta** con la vista previa y **«Abrir página»**; **no** debería abrirse la página
   sola. Tocá «Abrir página» → entra. Pellizcá para hacer zoom y arrastrá para moverte.
3. **Panel «Conexiones»** de una página: plegado de entrada; al abrirlo, el grafo local entra bien en la pantalla del celular.
4. **Enlace compartido:** copiá la dirección de un grafo filtrado (con `c=` o `foco=`) y abrila con la otra cuenta: cada una ve su
   parte.
5. **Una página oculta como foco:** pegá `?foco=<id de una página oculta>` → aviso de «No encontramos esa página, o no tenés
   acceso a ella», sin ningún título.

### Rendimiento y casos raros (marcar como **no verificado en navegador real**)

- Con un mundo grande (cientos de páginas), ¿cuánto tarda en aparecer el grafo? Si pasa de 8 s, aparece el aviso de error: dar
  aviso (ver QUESTIONS G-05).
- Alternar «Menciones» y «Relaciones» muy rápido: el grafo tiene que terminar siempre de dibujarse (fue un bug real, arreglado).
- Cambiar de pantalla y volver con el botón «Atrás»: el grafo no debería quedar en blanco.
- Mundo con más de 1 500 páginas visibles: debe salir el aviso pidiendo elegir una colección.

## Pruebas

- **pgTAP** (`supabase/tests/graph.test.sql`, 76 pruebas): nodos y aristas por rol, página oculta, bloque oculto, valor y columna
  de relación ocultos, papelera, expansión inactiva, `item`, `ability` y diario, mención a sí misma, deduplicación, orden de
  colecciones, huérfanas, «Ver como…» (solo GM), tope de 1 500 (con ocultas que no cuentan), grafo local por saltos (un camino por
  una página oculta no cuenta), respuestas idénticas para centro oculto, borrado o inexistente, y permisos (`anon` y no miembros).
- **Vitest** (`src/lib/graph`, `src/components/graph`, `src/server/queries|actions/graph`): lectura de la respuesta, parámetros de
  la dirección (tolerantes), tamaños, colores con contraste, estilos de aristas, íconos, elementos de Cytoscape, y las partes
  `*View` (barra de filtros, lista, avisos, tarjeta, panel). Al cerrar la fase: 1 814 pruebas en verde.
- **e2e** (`e2e/graph.spec.ts`, 7 pruebas): Ana ve menos que el GM y «Ver como» los iguala; Bruno ve su parte (también Arena);
  filtro por colección, huérfanas y avisos de vacío; panel «Conexiones» de la Capitana Vesna con 1 y 2 saltos y «Ver en el grafo»;
  página oculta o inexistente como foco; hover y clic en escritorio con «Atrás»; y tarjeta con «Abrir página» en tamaño celular.
  Además, el **canario** (`e2e/canary.spec.ts`) abre el grafo y el panel con Ana y Bruno y exige que no aparezca nada con
  `CANARIO-`.

## Decisiones y detalles que conviene recordar

- **El panel «Conexiones» nace plegado siempre** (G-09), no solo en el celular.
- **Sin animación en el layout** (G-10).
- **Un solo `get_graph`** para el mundo y el grafo local (la segunda migración reemplaza la primera con la misma firma).
- **Los ids de las relaciones incluyen la propiedad**, así dos propiedades distintas entre las mismas páginas son dos líneas.
- **Una página en el centro oculta = una página inexistente:** ni siquiera el aviso distingue los dos casos.
- **Una colección que no ves no existe:** el nodo sale sin colección en vez de «???».
- **Cuándo falla `get_graph`** (por ejemplo por el límite de tiempo de la base) la pantalla muestra un aviso de error, no un 404.
- **Posiciones (10b):** una por mundo, con la columna `campaign_id` opcional reservada para una disposición por campaña (una
  campaña puede suceder 30 años antes que otra).
- **La semilla no cambió:** cada caso del canario es una arista que ya existía (el mapa está comentado en `supabase/seed.sql`).

## Lo que queda para más adelante

- **10b:** conexiones manuales (con etiqueta, color y dirección, que nacen ocultas), posiciones fijas, arrastrar para conectar, y el
  filtro «Manuales».
- **Rendimiento de `get_graph`** (QUESTIONS G-05): ≈ 0,8 s en el mundo demo; crece con las relaciones (≈ 2,4 ms por valor de
  propiedad) y toparía con el límite de 8 s con ≈ 3 000. Idea: evaluar `can_see` solo en las filas con ambos extremos visibles y,
  en el grafo local, solo en las aristas que tocan el recorrido.
- **Entradas de diario en el grafo** (G-06) y **Sigma.js** si Cytoscape no alcanza (G-07).
- **Menores diferidos de la revisión:** el observador del cambio de tema no se dispara con un `<style :root>` (el remontaje sí
  relee el tema); el tooltip del ratón no se cierra al hacer scroll de la página; los íconos de imagen subida pueden fallar por
  CORS (cae al círculo); el chip de «huérfanas» es un enlace y no un interruptor; faltan pruebas sin DOM del hook de vista previa y
  de los efectos del panel (los cubre el e2e); la recursión del grafo local no tiene índice propio (si hace falta, usar aristas no
  dirigidas con `union all`).
