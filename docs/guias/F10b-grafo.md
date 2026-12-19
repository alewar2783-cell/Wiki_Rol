# Guía F10b — Grafo editable (conexiones a mano, posiciones fijas y más rápido)

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Segunda mitad de la F10 (SPECS GR-02, GR-03 y GR-07). La primera mitad está en la [guía F10a](F10a-grafo.md).
> La spec y el plan están en `docs/superpowers/specs/2026-12-09-f10b-grafo-edicion-design.md` y
> `docs/superpowers/plans/2026-12-09-f10b-grafo-edicion.md`.

## Qué es (y qué no es)

En la 10a el grafo era de solo lectura: mostraba lo que la wiki deduce sola (menciones y relaciones). Ahora el GM puede:

- **Dibujar conexiones a mano** entre dos páginas («Odia a», «Hijo de», «Aliados»), con etiqueta, color y flecha.
- **Revelarlas de a poco:** nacen **ocultas** y el GM decide quién las ve.
- **Ordenar el dibujo:** arrastra un nodo y queda **fijo** donde lo dejó. Todos los miembros ven ese ordenamiento.

Lo de seguridad es igual que antes: lo que alguien no puede ver **no existe** para su navegador. Un jugador solo recibe una
conexión si puede ver la conexión **y** las dos páginas. Una conexión oculta no cuenta para el tamaño del nodo, no «salva» a
una página suelta, no suma saltos en el grafo local y no entra en el tope.

Lo que **no** hace: no se edita el grafo desde el celular, no hay deshacer, no hay tiempo real, no se conectan cosas que no
sean páginas o carpetas (ni fichas modulares ni diarios) y no hay una disposición distinta por campaña.

## Qué hay

| Qué | Dónde |
|---|---|
| **Conexiones manuales**: columnas nuevas en `links`, validaciones, visibilidad y las funciones `create_manual_link`, `update_manual_link`, `delete_manual_link` | `supabase/migrations/20261130120000_graph_manual_links.sql` |
| **Posiciones fijas**: tabla `graph_positions` y las funciones `pin_graph_nodes`, `unpin_graph_nodes` | `supabase/migrations/20261130120100_graph_positions.sql` |
| **`get_graph` más rápida** (misma salida) | `supabase/migrations/20261130120200_graph_perf.sql` |
| **`get_graph` con manuales, posiciones y datos de gestión** | `supabase/migrations/20261130120300_graph_manual_edges.sql` |
| **Acciones del servidor** (validan, comprueban que sos GM y llaman a la base) | `src/server/actions/graph-edit.ts` |
| **Lienzo y pantalla**: fijar, «Conectar», clic en la línea, «Soltar» | `src/components/graph/graph-canvas.tsx` y `graph-screen.tsx` |
| **Formulario y panel lateral** de una conexión | `src/components/graph/manual-link-form.tsx` y `manual-link-panel.tsx` |
| **Lista de conexiones manuales** en el panel «Conexiones» de cada página | `src/components/graph/local-graph-panel.tsx` |
| **Textos** | `src/i18n/es.ts` (sección `graph`) |
| **Pruebas** | `supabase/tests/graph_manual.test.sql`, `graph_positions.test.sql`, `e2e/graph-edit.spec.ts`, `e2e/graph.spec.ts`, `e2e/canary.spec.ts` |

## Cómo funciona

### Una conexión manual es una fila más de `links`

Las menciones y las relaciones ya vivían en la tabla `links`. La conexión manual es una fila con `kind = 'manual'`, sin bloque
ni propiedad de origen, que además guarda etiqueta, color, dirección y **su propia visibilidad**. La tabla sigue sin permisos
directos: se escribe solo con las tres funciones de la base, que exigen ser GM de ese mundo.

Reglas que vigila la base: las dos páginas tienen que ser distintas, del mismo mundo, páginas o carpetas, fuera de la
papelera y sin ser de diario; la etiqueta admite hasta 60 caracteres (puede ir vacía); el color es uno de 8; y cada mundo
admite hasta **1 000** conexiones manuales. Se pueden crear varias entre las mismas dos páginas.

Si una de las páginas va a la **papelera**, la conexión deja de dibujarse; al restaurar la página vuelve igual. Si la página se
borra para siempre, la conexión se borra con ella. Las conexiones manuales **no** aparecen en «Páginas que mencionan esto».

### Las posiciones fijas

Al soltar un nodo arrastrado, se guarda su posición (`x`, `y`) en `graph_positions`, una por página para todo el mundo.
**«Soltar» borra esa fila**: el nodo vuelve a ser libre. Los demás miembros reciben solo las posiciones de páginas que ven.

Cuando el grafo se arma de nuevo, los nodos fijos se quedan en su lugar y los demás se acomodan alrededor. Como los libres
se acomodan alrededor de los fijos, con un solo nodo fijado puede parecer que «no cambió nada» al recargar: probá con dos o
más. El grafo chico del panel de una página **ignora** las posiciones.

### Más rápido (G-05)

Lo caro de `get_graph` es preguntar «¿esta persona puede ver esto?» (`can_see`). Ahora lo pregunta solo para los enlaces cuyas
dos páginas ya son visibles, y una sola vez por bloque, propiedad y valor. Se comprobó que devuelve exactamente lo mismo.

Tiempos medidos en la base local (antes → después):

| Caso | GM | Ana |
|---|---|---|
| Mundo demo (Eldoria: 349 páginas, 300 relaciones) | ≈ 0,26 s → 0,21 s | ≈ 0,19 s → 0,14 s |
| Base de prueba con 3 000 relaciones | ≈ 1,4 s → 0,23 s | ≈ 0,95 s → 0,18 s |

La meta de la spec para Eldoria (bajar a menos de la mitad) **no se cumplió**: ahí lo que más pesa es preguntar por la
visibilidad de las 349 páginas, y eso no se tocó. Los casos con miles de relaciones, que eran los que iban a fallar, sí
mejoraron mucho. Estos tiempos se midieron antes de sumar las conexiones manuales y no se volvieron a medir.

## Cómo se usa (GM)

### En la pantalla «Grafo» (solo escritorio, con ratón)

- **Fijar:** arrastrá un nodo y soltalo. Queda con un borde más grueso. Ojo: cualquier arrastre tuyo lo fija.
- **Soltar uno:** **clic derecho** sobre el nodo fijado → aparece el botón **«Soltar»** arriba a la izquierda del lienzo. El
  clic izquierdo, en cambio, abre la página.
- **Soltar todos:** botón **«Soltar todos»** (pide confirmación). Los nodos quedan donde están en pantalla; se acomodan solos
  la próxima vez que se arme el grafo.
- **Conectar:** prendé **«Conectar»**, arrastrá desde una página hasta otra (se ve una línea punteada mientras arrastrás) y
  soltá encima. Se abre el panel «Nueva conexión». Soltar en el vacío cancela. Con el modo prendido no se mueven nodos ni se
  abren páginas; apagalo para volver a la normalidad.
- **Editar o borrar:** con «Conectar» apagado, **clic en una línea manual**. En el panel podés cambiar etiqueta, color,
  flecha y visibilidad, **«Invertir»** el sentido (se aplica al guardar) y **«Borrar»** (pide confirmación).
- **Filtro:** la casilla **«Manuales»** las muestra u oculta (solo en tu navegador).
- Las conexiones que solo vos ves se dibujan **punteadas**.

### En el panel «Conexiones» de una página (también en el celular)

El panel nace plegado. Al desplegarlo, el GM tiene debajo del grafo chico la lista **«Conexiones manuales»** de esa página,
con **«Editar»** y la palabra «oculta» en las que no revelaste, y el botón **«Agregar conexión»**: buscás la otra página,
completás los datos y **«Crear conexión»**.

### Revelar

En «¿Quién puede verlo?» elegís **«Oculto (solo tú)»** (así nace), **«Todos los que vean las dos páginas»** o **«Revelar a…»**
(campañas, partidas o personajes).

### Quién no ve estas herramientas

Jugadores, el GM con **«Ver como…»** (ve exactamente lo que recibiría ese jugador) y, en la pantalla «Grafo», cualquiera sin
ratón. Un jugador puede mover nodos en su pantalla, pero eso no se guarda.

## Límites

- La pantalla «Grafo» no se edita desde el celular ni desde tablets táctiles (el panel de la página sí).
- Sin deshacer. Borrar una conexión es definitivo. El historial de auditoría registra las conexiones, **no** las posiciones.
- Sin tiempo real: los demás ven los cambios al volver a abrir o al volver a la pestaña.
- Hasta **1 000** conexiones manuales por mundo; hasta **500** nodos fijados por guardado.
- Una conexión cuya otra página está en la papelera no aparece en la lista de la página hasta que se restaure.
- Los colores son fijos (los mismos de los pines de mapa): «Blanco» o «Negro» pueden verse poco según el tema.
- Después de borrar, la fila puede seguir visible un instante hasta que el panel vuelve a pedir los datos.
- Para que guardar no pliegue el panel «Conexiones», `CanonicalPagePath` depende de un detalle interno de Next (`__NA`). Si
  se actualiza Next, hay que volver a probarlo. Es posible (razonado, no probado) que después de usar Atrás o Adelante la
  página se vuelva a montar en la siguiente acción.

## Qué probar

> **Estado (2026-12-09):** en local pasaron `supabase test db` (2 763 pruebas), `pnpm check` y los 12 e2e del grafo. El
> canario dio 11 de 13: las dos fallas son anteriores al bloque del grafo o no lo tocan (la base local tiene páginas de más, y
> una prueba de fichas en celular se pasó de tiempo). No se corrió la suite e2e completa ni el seed desde cero.
>
> **Sin verificar en un navegador real:** nada con **dedos** (celular o tablet de verdad), el aspecto de la **línea punteada
> mientras se arrastra**, cancelar soltando en el vacío, y qué pasa cuando **falla el guardado** de una posición (el nodo
> debería volver a su lugar).

### En local, con el mundo demo

Cuentas: **GM** (`gm@wiki.local`), **Ana** (`ana@wiki.local`, jugá «Lyra · Los Lobos») y **Bruno** (`bruno@wiki.local`, jugá
«Tork · Los Lobos»). Conviene un navegador o ventana privada por cuenta.

Si hacés `supabase db reset` (**borra todo lo que tengas en la base local**), el seed trae además ejemplos: «Aliados» (visible
para todos, entre «Puerto Niebla» y «Araña de sangre»), dos conexiones ocultas y dos arañas fijadas. Los pasos de abajo no
dependen de eso.

**Como GM:**

1. Abrí «Aldric III», desplegá **«Conexiones»** → **«Agregar conexión»** → buscá «Puerto Niebla» → etiqueta «Prueba» →
   **«Crear conexión»**. Tiene que aparecer en la lista con «oculta», y el panel tiene que **seguir desplegado**.
2. Tocá **«Ver en el grafo»**. La línea nueva se ve punteada.
3. Prendé **«Conectar»** y arrastrá de «Aldric III» a «Capitana Vesna». Mirá la línea mientras arrastrás. Creala con otra
   etiqueta y con flecha.
4. Arrastrá de un nodo al vacío: no tiene que abrirse nada. Apagá «Conectar».
5. Hacé clic en la línea nueva → cambiá el color → **«Invertir»** → **«Guardar»**. La flecha apunta al otro lado.
6. Apagá la casilla **«Manuales»**: desaparecen. Prendela de nuevo.
7. Arrastrá dos nodos (borde grueso), esperá un segundo y recargá (F5): siguen fijados. **Clic derecho** en uno →
   **«Soltar»**.
8. **«Soltar todos»** → confirmá.

**Revelar a Ana y no a Bruno:**

9. Como GM, editá «Prueba» → **«Revelar a…»** → «Lyra · Los Lobos» → **«Guardar»**.
10. Como Ana, abrí «Grafo» → **«Ver como lista»**: está «Prueba», entre «Aldric III» y «Puerto Niebla». La otra (oculta) no.
11. Como Bruno, hacé lo mismo: **no** está ninguna de las dos.
12. Ana y Bruno no tienen «Conectar», «Soltar todos», ni «Agregar conexión».
13. Como GM, elegí **«Ver como…»** «Lyra · Los Lobos»: ves lo mismo que Ana, sin herramientas.

**Papelera:**

14. Creá una página «Prueba grafo», conectala con «Aldric III», mandala a la papelera: la línea desaparece. Restaurala: vuelve
    igual. Después borrá lo que creaste.

### En Vercel y en el móvil

Primero tiene que estar mergeado el PR y aplicadas las migraciones en la nube (con respaldo y `--dry-run` antes). **Nada del
seed existe en la nube:** no hay conexiones ni posiciones de ejemplo, así que empezá creando una. Usá tu mundo, tu cuenta de
GM y, donde diga «Ana» o «Bruno», dos cuentas de jugador con partidas o personajes distintos.

1. Como GM en la computadora: creá una conexión desde el panel «Conexiones» de una página. Revisá que nazca «oculta».
2. En «Grafo»: conectá otras dos arrastrando, fijá un par de nodos, recargá.
3. Revelá una conexión al personaje de «Ana». Entrá como «Ana» (la ve) y como «Bruno» (no la ve).
4. **GM en el celular**, en «Grafo»: no tienen que aparecer «Conectar» ni «Soltar todos», y mover un nodo con el dedo no se
   guarda.
5. **GM en el celular**, en el panel de una página: «Agregar conexión», editar, revelar y borrar. ¿Entran bien el formulario y
   el selector de visibilidad en la pantalla?
6. **Jugador en el celular:** ve los nodos donde los fijaste y la conexión revelada; tocar un nodo abre la tarjeta.
7. Cambiá el tema del mundo y mirá que los colores de las líneas se distingan.

## Pruebas

- **pgTAP:** `graph_manual.test.sql` (permisos, validaciones, re-expansión al entrar a una partida, `get_graph` como jugador,
  GM y «Ver como…», tope) y `graph_positions.test.sql`. Las 76 pruebas de la 10a siguen pasando sin cambios.
- **Vitest:** acciones, lectura de la respuesta, estilos, formulario, panel y barra.
- **e2e:** `graph-edit.spec.ts` (crear, editar y borrar desde la página; arrastrar para conectar; fijar y soltar; «Ver como» y
  Ana sin herramientas; revelar a Ana y no a Bruno) y el **canario**, con conexiones ocultas `CANARIO-conexion…` que ni Ana ni
  Bruno pueden recibir.

## Decisiones que conviene recordar

Están en [QUESTIONS](../QUESTIONS.md): G-05 y G-08 (resueltas) y G-11 a G-17.

## Lo que queda para más adelante

- Editar el grafo desde el celular, deshacer y una disposición por campaña (la columna ya está reservada).
- Entradas de diario en el grafo (G-06) y Sigma.js si Cytoscape no alcanza (G-07).
- Bajar más el tiempo en mundos como el demo (el costo es la visibilidad de las páginas).
