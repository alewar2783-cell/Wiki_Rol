# F10b — Grafo: conexiones manuales, posiciones fijas y optimización (diseño)

> Segunda mitad de la F10 (SPECS GR-02, GR-03, GR-07; QUESTIONS G-01, G-04, G-05, G-08). La 10a (PR 57) dejó el grafo de solo
> lectura. Este documento fija lo decidido con la persona usuaria el 2026-12-09 y las decisiones que tomé yo (marcadas **[mi
> decisión]**). No reabre G-01 a G-10.

## 1. Para qué

El GM quiere **dibujar a mano** lo que la wiki no deduce sola («Odia a», «Hijo de», «Aliados»), **revelarlo de a poco** a los
jugadores y **dejar el mapa mental ordenado** como él lo piensa (nodos fijos). Todo bajo la regla de la 10a: lo que alguien no
puede ver **no existe** para su navegador. Y, de paso, que `get_graph` aguante mundos con miles de relaciones.

### Objetivos
- Conexiones manuales entre dos páginas, con etiqueta, color y dirección; nacen **ocultas**; visibilidad propia (GR-07).
- Crear arrastrando entre nodos **y** desde el panel «Conexiones» de la página.
- Fijar nodos arrastrándolos, soltarlos, y que todos los miembros vean el mismo ordenamiento (solo de páginas que ven).
- Filtro «Manuales» (GR-05 ampliado).
- Optimizar `get_graph` (G-05).

### No objetivos
- Edición desde el celular (solo escritorio; en el celular se crea desde el panel de la página).
- Elegir disposición por campaña: la columna `campaign_id` queda reservada y siempre nula (G-04).
- Deshacer/rehacer, formas de línea nuevas, conexiones entre cosas que no sean páginas (mapas, mazmorras), tiempo real.
- Sigma.js (G-07), diario en el grafo (G-06).

### Anti-objetivo (falla aunque «ande»)
Que un jugador pueda deducir una conexión manual oculta: ni la línea, ni sus nodos extremos (si solo estaban conectados por ella),
ni el conteo de conexiones, ni el tope de 1 500, ni la posición de una página oculta, ni los saltos del grafo local.

## 2. Lo decidido con la persona usuaria

| Tema | Decisión |
|---|---|
| Crear | **Ambos**: arrastrando en el grafo (modo «Conectar») y desde el panel «Conexiones» de la página (botón «Agregar conexión» + buscador de página). |
| Visibilidad | El selector de siempre («¿Quién puede ver esto?»: oculta / para todos / ciertas partidas, campañas o personajes). Nace **oculta**. Un jugador la ve solo si la ve **y** ve las dos páginas. |
| Página borrada | Mientras esté en la papelera la conexión no se dibuja; al restaurar vuelve igual. Si se borra para siempre, se borra con ella. |
| Posiciones | **Arrastrar fija** el nodo; «Soltar» (uno) y «Soltar todos». Todos ven las posiciones del GM (solo de páginas visibles). Una disposición por mundo. |
| Móvil | Solo lectura (ven posiciones fijas). Crear/editar conexiones desde el panel de la página, que sí anda en celular. |
| «Ver como…» | Solo lectura y exactamente lo que recibiría ese jugador (conexiones reveladas, posiciones visibles); se apagan las herramientas de edición. |
| Editar | Clic en la línea abre un panel lateral (etiqueta, color, dirección, visibilidad, «Invertir», «Borrar» con confirmación); lo mismo en el panel «Conexiones» de cada página. |

## 3. Enfoques considerados

**Dónde guardar las conexiones manuales**
- **A (elegido) — filas `kind = 'manual'` en `links`.** Ya está así en DATA_MODEL §3.5 (`label`, `color`, `directed`). Reusa los
  índices y el borrado en cascada de `links`, y `get_graph` solo suma una rama al `union`. Costo: `links` hoy no tiene
  políticas ni acepta escrituras de la app; las escrituras irán por funciones `security definer` solo-GM.
- B — tabla aparte `manual_links` con RLS solo-GM, al estilo `map_pins`. Más prolijo para escribir con el cliente, pero duplica
  índices y obliga a unir dos tablas en backlinks/grafo.

**Cómo se conecta arrastrando**
- **A (elegido) — modo «Conectar» en la barra:** con el modo prendido, arrastrar de un nodo a otro crea la conexión; apagado,
  arrastrar mueve y fija. Sin dependencias nuevas (eventos de Cytoscape + una línea fantasma).
- B — `cytoscape-edgehandles` (manija al pasar el ratón). Más pulido, pero dependencia nueva y choca con arrastrar-para-fijar.

**Cómo aplica el filtro de aristas ocultas en el servidor:** igual que en la 10a, en `get_graph` con `can_see` sobre las
columnas propias de la fila y la intersección con los extremos (que ya salen del `join` con los nodos visibles). **[mi decisión]**

## 4. Diseño

### 4.1 Datos (migraciones nuevas, **posteriores** a `20261129120000`)

**`links`** (`kind = 'manual'`): se amplía el `check` de `kind` y de `links_source_check` para aceptar filas sin bloque ni valor.
Columnas nuevas, solo con sentido en `manual` (nulas/por defecto en las otras): `label text` (≤ 60, puede ir vacía),
`color text` (mismo conjunto de 8 que los pines de mapa, `check`), `directed boolean`, `created_by`, y la visibilidad propia
`visibility`, `visible_to`, `eff_visibility`, `eff_visible_to`, `eff_owner_user_id` (como `map_pins`; `visibility <> 'private'`,
nace `'gm'`). Un disparador calcula la visibilidad efectiva con `expand_audiences` / `combine_visibility` y otro la **re-expande**
cuando alguien entra o sale de una partida (igual que `refresh_maps_audience_expansion`). Un disparador valida: origen ≠ destino,
ambas páginas del mundo, `page` o `folder`, ni `item` ni `ability` ni diario (las mismas reglas de nodo), tope **1 000
conexiones manuales por mundo** **[mi decisión]**. Se permiten varias entre el mismo par (con etiquetas distintas).
`links` sigue sin políticas ni permisos directos.

**`graph_positions`** (tabla nueva, DATA_MODEL ya la prevé): `world_id`, `campaign_id uuid null` (reservado, siempre nulo),
`page_id`, `x`, `y` (`double precision`, acotados ±100 000), `pinned boolean default true`. Única por
`(world_id, campaign_id, page_id)` tratando el nulo como valor (`nulls not distinct`, o índice con `coalesce`). Clave foránea
a `pages (id, world_id)` con cascada. RLS activado, **sin políticas** y sin permisos directos: se lee solo a través de
`get_graph` y se escribe solo por funciones. «Soltar» **borra** la fila (hoy `pinned` es siempre verdadero; la columna queda
para futuras posiciones guardadas sin fijar) **[mi decisión]**.

**Funciones de escritura** (`security definer`, `search_path = ''`, error `42501` si quien llama no es GM del mundo, sin permiso
para `anon`/`public`): `create_manual_link`, `update_manual_link`, `delete_manual_link`, `pin_graph_nodes` (lote de
`(page_id, x, y)`), `unpin_graph_nodes` (lista de páginas, o todas). Validan todo (`22023`) y escriben auditoría como el resto.

### 4.2 `get_graph`

- **Aristas manuales** en el `union`: `kind 'manual'`, `id` = `'m' || id` (estable, sin colisión con los md5), `label`,
  `color`, `directed`; entran si `can_see(eff…)` de la fila **y** ambos extremos están entre los nodos visibles. Cuentan para
  `degree`, nodos huérfanos, tope de 1 500 y grafo local **solo cuando son visibles** (el recorrido de saltos usa solo aristas
  visibles, como ya hace).
- **Posiciones:** `positions: [{id, x, y}]` solo de nodos devueltos. En «Ver como…» y para jugadores, lo mismo (las posiciones
  son de todos).
- **Datos de gestión (solo GM, no en «Ver como…»):** en cada arista manual, `visibility` y `visible_to` declarados. A un jugador
  nunca le llegan.
- Con filtro de colecciones, las posiciones y aristas siguen la misma regla de siempre.
- **Optimización G-05:** evaluar `can_see` de bloques, definiciones y valores **solo en filas cuyos dos extremos ya son nodos
  visibles** (primero el `join` barato, después el chequeo caro; si el planificador no respeta el orden, `materialized`), y en
  el grafo local solo sobre las aristas que tocan el recorrido. Medir antes y después en Eldoria (hoy ≈ 0,8 s) y en una base de
  prueba con ≈ 5 000 relaciones; la meta es **bajar a menos de la mitad** y no pasar de ~1 s con 3 000 relaciones. Se registra en
  QUESTIONS (G-05 resuelta). Sin cambiar ni una fila de lo que devuelve (las pruebas de la 10a deben seguir pasando intactas).

### 4.3 Pantalla (escritorio, GM)

- **Barra:** nuevo interruptor de tipo **«Manuales»** (solo navegador, como los otros dos), y para el GM las herramientas
  **«Conectar»** (modo) y **«Soltar todos»**. En «Ver como…», en el celular y para jugadores no aparecen.
- **Mover/fijar:** arrastrar un nodo lo fija en la soltada (se guarda con un pequeño retardo, agrupando) y se marca con un
  borde distinto; el resto se reacomoda (`fixedNodeConstraint` de fcose, sin animación, G-10). Un clic sin arrastrar sigue
  abriendo la página. Con un nodo seleccionado, el panel lateral ofrece **«Soltar»**. Si reacomodar tras cada fijación resultara
  brusco, se deja el resto donde está hasta el próximo diseño **[a criterio del builder]**.
- **Conectar:** con el modo prendido, arrastrar de un nodo a otro dibuja una línea fantasma y, al soltar sobre otro nodo,
  abre el panel «Nueva conexión» (etiqueta, color, dirección; visibilidad oculta por defecto). Soltar en el vacío cancela.
- **Líneas manuales:** sólidas del color elegido, etiqueta al centro, flecha si es dirigida; las ocultas (solo las ve el GM) con
  trazo punteado y un candado en el panel. Clic en una línea manual abre el panel lateral de edición.
- **Posiciones para todos:** si hay posiciones guardadas, el diseño las respeta (fcose con nodos fijos) y el resto flota.
- **Panel «Conexiones» de la página (GM):** lista de sus conexiones manuales (en cualquier dirección) con editar/borrar, y
  «Agregar conexión» (buscador de páginas del mundo ya existente, etiqueta, color, dirección). Funciona en celular.
- **Textos** en `src/i18n/es.ts` (sección `graph`); colores con los tokens del tema (nunca hex fijos).

### 4.4 Permisos y seguridad (PERMISSIONS)

- Leer: cualquier miembro, por `get_graph` (reglas de 4.2). Escribir (conexiones y posiciones): **solo el GM**, en la base.
- Invariante: el jugador nunca recibe una conexión manual no visible para él, ni sus extremos por ella, ni posiciones de páginas
  que no ve, ni `visibility`/`visible_to`.
- pgTAP: permisos de cada función (GM, jugador, `anon`, otro mundo), validaciones, cascada y papelera, re-expansión al entrar a
  una partida, `get_graph` como jugador/GM/«Ver como…» (aristas, degree, huérfanas, tope, grafo local, posiciones),
  intersección con extremos ocultos, y una prueba de **igualdad** de la salida de las aristas de la 10a antes/después de optimizar.
- e2e: el GM crea arrastrando y desde la página, edita, revela a Ana y no a Bruno, fija/suelta, y «Ver como…» no edita.
- **Canario:** se agrega una conexión manual oculta (y un nodo que solo ella conecta) a `e2e/canary.spec.ts`; ni Ana ni Bruno
  la ven en el DOM, en la lista, ni en el JSON de `get_graph`.

## 5. Queda para el builder
Nombres exactos de funciones y tipos, forma del panel lateral, retardo y agrupado del guardado de posiciones, cómo se redibuja
tras fijar, el detalle del índice único con nulo, medición de la optimización, y la guía `docs/guias/F10b-grafo.md` con «Qué
probar» paso a paso. También actualizar ROADMAP, DATA_MODEL, PERMISSIONS, DESIGN y QUESTIONS (G-05 y G-08 resueltas, nuevas
decisiones G-11…).

## 6. Dependencias y coordinación
- La migración va **después** de `20261129120000_combat_abilities.sql` (PR 65 de «Simulador 2a»). `db push` solo cuando ese PR
  esté mergeado, con respaldo previo y `--dry-run`. No se toca `maps` ni `map_fog`. No se commitea `supabase/config.toml`.
