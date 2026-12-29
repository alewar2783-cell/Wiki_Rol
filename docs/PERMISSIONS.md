# PERMISSIONS — Modo Secreto, roles y seguridad

> Este es el documento más crítico del proyecto. Un fallo aquí arruina partidas (spoilers).
> Toda PR que toque tablas, RLS, RPCs, archivos (Storage) o Realtime debe revisar la [lista de fugas (§7)](#7-catálogo-de-fugas-y-mitigaciones).

---

## 1. Principios

1. **El secreto nunca viaja.** El filtrado ocurre en PostgreSQL (RLS). Nunca se oculta en el cliente algo que ya se envió.
2. **Denegar por defecto.** RLS activado en todas las tablas; sin política = sin acceso. Todo contenido nuevo del GM nace oculto (`gm`, R-06).
3. **Un hijo nunca es más visible que su padre** (dentro de una página). Se calcula una visibilidad *efectiva* (§3).
4. **Las señales no llevan datos.** Realtime/broadcast solo dice "algo cambió"; el dato se vuelve a pedir pasando por RLS.
5. **El conocimiento es de cada personaje en cada partida.** Lo que Lyra sabe en "Los Lobos" no lo sabe automáticamente en su partida en solitario.
6. **Probado, no supuesto.** Cada tabla tiene tests pgTAP de lectura/escritura por rol, y un test e2e "canario" (§9).

---

## 2. Roles y matriz de capacidades

| Acción | GM | Jugador | No miembro |
|---|---|---|---|
| Ver lore del mundo | ✅ (todo) | Lo revelado a alguna de sus participaciones | ❌ |
| Ver campañas, partidas y quién juega en ellas | ✅ | ✅ todas (W-06) | ❌ |
| Ver sesiones de juego | ✅ | ✅ de cualquier partida (W-06) | ❌ |
| Ver roll log y niebla de mapas | ✅ | Solo de sus partidas (W-10) | ❌ |
| Ver notas y resúmenes de partida | ✅ | Lo que el GM revele (nacen ocultos) | ❌ |
| Crear/editar/borrar páginas y bloques del mundo | ✅ | ❌ (R-04) | ❌ |
| Editar su ficha de partida (valores que ve, correcciones y notas) | ✅ | ✅ | ❌ |
| Editar la página de identidad de su personaje | ✅ | ✅ solo de **sus** personajes (W-08) | ❌ |
| Cambiar estructura de la ficha (campos propios) | ✅ | ✅ agrega, renombra y borra los suyos (R-05) | ❌ |
| Cambiar campos del molde, ocultar campos y hacer público un módulo | ✅ | ❌ | ❌ |
| Editar y aplicar moldes de ficha | ✅ | ❌ | ❌ |
| Exportar, importar y traer plantillas de ficha y de página entre mundos propios (`src/server/actions/template-files.ts`) | ✅ (con «Ver como…» se rechaza; el otro mundo tiene que ser suyo también) | ❌ (la misma respuesta que si no existiera) | ❌ |
| Ver la ficha de otro jugador | ✅ | Solo sus módulos públicos | ❌ |
| Crear, cambiar, equipar y borrar objetos de su ficha, y convertir monedas | ✅ | ✅ solo los de **su** ficha | ❌ |
| Ver los objetos de otro jugador | ✅ | Solo si el módulo `objetos` es público, y nunca su página | ❌ |
| Cambiar el límite de un espacio de equipo en una ficha | ✅ | ❌ | ❌ |
| Dar objetos a otro personaje de la partida | ✅ | ✅ desde **su** ficha; el otro acepta o rechaza | ❌ |
| Administrar el catálogo del mundo y decidir qué se ve | ✅ | ❌ | ❌ |
| Ver y tomar objetos del catálogo | ✅ todos, y entrega a cualquier ficha | Solo los visibles, para **su** ficha | ❌ |
| Copiar una ficha de otra partida a una nueva participación | ✅ | ❌ (lo hace el GM al crearla) | ❌ |
| Elegir participación activa | — | ✅ | ❌ |
| Escribir en su diario | ✅ (ve todos) | ✅ (solo el de sus participaciones) | ❌ |
| Mover días entre capítulos de su diario (`move_journal_day`); lo movido hereda con quién se comparte el destino y lo privado sigue privado | ❌ (no es su diario) | ✅ (solo entre secciones de un diario suyo) | ❌ |
| Cambiar visibilidad | ✅ (todo) | Solo pública/privada en su diario | ❌ |
| Plantillas, temas (mundo y campañas), calendarios, colecciones (esquema), expansiones | ✅ | ❌ | ❌ |
| Ver la pantalla «Calendario» y las fechas (F11a) | ✅ (con las lunas secretas) | ✅ sin las lunas secretas | ❌ |
| Ver la «Línea de tiempo» (F11b) | ✅ todo | ✅ solo los eventos visibles (y sus líneas y carriles) | ❌ |
| Crear, editar y borrar líneas, carriles y eventos (F11b) | ✅ | ❌ | ❌ |
| Pedir información desde el «???» de un evento (F11b) | ❌ | ✅ | ❌ |
| Marcar el inicio de una campaña, mover el «hoy» de una partida, crear/copiar/convertir eventos de partida (F11c) | ✅ | ❌ | ❌ |
| Ver eventos de partida, el inicio de campaña y el «hoy» (F11c) | ✅ todos | ✅ solo los de **sus** partidas y campañas | ❌ |
| Ver «En tu partida…» en una página (F11c) | ✅ una sección por partida | ✅ solo sus partidas | ❌ |
| Habilitar expansiones por campaña y activarlas por partida | ✅ | ❌ | ❌ |
| Ver misiones de su partida (diario de misiones, F11d) | ✅ la biblioteca y el estado de cada partida | Las reveladas en **sus** partidas (sin fila = oculta; nunca ocultas ni descartadas) | ❌ |
| Crear, editar y borrar misiones y enlaces, cambiar su estado por partida (F11d) | ✅ | ❌ | ❌ |
| Pedir información desde el «???» de una misión (F11d) | ❌ | ✅ | ❌ |
| Campañas, partidas, invitaciones, personajes, participaciones | ✅ | ❌ | ❌ |
| Tirar dados / ver roll log de la partida | ✅ (incl. ocultas) | ✅ (sin ocultas ajenas) | ❌ |
| Mapas: pines, capas | ✅ | Ver lo visible (❓ M-04 pines propios) | ❌ |
| Atlas (M1, M2): mapas que se acercan | ✅ (importar, descubrir y enlazar; con «Ver como…», lo del jugador simulado) | Ver lo visible | ❌ |
| Grafo de conexiones (F10a): ver la pantalla «Grafo» y el panel «Conexiones» | ✅ (todo lo no borrado; con «Ver como…», lo del jugador simulado) | ✅ (solo lo que ve; sin editar) | ❌ |
| Grafo (F10b): crear, editar, revelar y borrar conexiones manuales; fijar y soltar nodos | ✅ (con «Ver como…» no hay herramientas y las acciones se rechazan) | ❌ | ❌ |
| Capas de un NPC (campaña / partida): crear, editar, revelar y quitar | ✅ (con «Ver como…» se rechaza) | ❌ | ❌ |
| Ver las capas de una página; escribir notas propias y compartirlas con su mesa | ✅ todas las capas y todas las notas | ✅ solo las capas reveladas a **sus** partidas; notas propias y las que le compartieron (ver §3.13) | ❌ |
| Anclas y tableros (rediseño, puntos 4 y 5): crear, mover, conectar, revelar y quitar | ✅ (con «Ver como…» las acciones se rechazan) | ❌ (solo lee lo que ve; ver §3.12) | ❌ |
| Mazmorras (etapa 1): ver la sección «Mazmorras» y leer o escribir `dungeons`, `dungeon_floors`, `dungeon_rooms`, `dungeon_doors` y `dungeon_pins` (salas, puertas, pines, notas del GM), y generar pisos o el contenido de una sala | ✅ (con «Ver como…» recibe 404, ver §8) | ❌ (ni la entrada del menú ni una sola fila: 404 en las pantallas) | ❌ |
| Simulador de combate (parte 1): ver la pantalla «Simulador» y su entrada del menú, y elegir el sistema de combate y el mapa de stats en Ajustes (`set_world_combat_settings`) | ✅ (solo con un sistema elegido; con «Ver como…» recibe 404, ver §8) | ❌ (ni la entrada del menú ni la pantalla: 404) | ❌ |
| Simulador de combate (parte 2a): editar los datos «En combate» de una habilidad (`set_sheet_ability_combat` en la ficha, `set_world_ability_combat` en el catálogo) y crear las habilidades de ejemplo | ✅ (la ficha que puede editar y todo el catálogo; los ejemplos solo con Rolleandou y sin «Ver como…») | ✅ en la ficha propia (es quien edita sus habilidades); ❌ en el catálogo y en los ejemplos | ❌ (el compañero ni recibe los datos de combate) |
| Bestiario por piezas: ver la pantalla «Bestiario» y su entrada en «Mundo», y leer o escribir `bestiary_pieces` y `bestiary_recipes` | ✅ (con «Ver como…», 404, sin entrada y las acciones se rechazan) | ❌ (cero filas y 404; ver §3.14) | ❌ |
| Combate en vivo (con el sistema Rolleandou): llevar la pelea de una partida | ✅ (con «Ver como…» ve la pantalla de ese jugador y no puede llevarla) | ❌ (ve su pantalla recortada y manda su defensa, su ataque y su vida; ver §3.15) | ❌ |
| Mazmorras (etapa 2a): dirigir (cambiar el estado de la partida en curso: salas reveladas y visitadas, puertas, pines resueltos, grupo), marcar un pin «Visible para jugadores» y leer `dungeon_events` | ✅ (la partida en curso; sin ella, o con «Ver como…», las acciones se rechazan) | ❌ (las cuatro tablas de estado son solo del GM; la vista de jugador de la etapa 3 solo recibe lo ya recortado, ver §3.10) | ❌ |
| Mazmorras (etapa 2b): pintar la niebla de un piso (mostrar/tapar casillas, borrarla) y poner, mover y quitar fichas de jugadores en el plano; leer `dungeon_fog` y `dungeon_tokens` | ✅ (la partida en curso; sin ella, o con «Ver como…», las acciones se rechazan) | ❌ (las dos tablas son solo del GM; nunca las leen: la etapa 3 les da la niebla ya recortada y solo las fichas sobre casillas visibles, ver §3.10) | ❌ |
| Mazmorras (T5): mostrar u ocultar un pin en una partida, tirar una trampa, pasar turnos y ajustar la luz y los encuentros; leer `dungeon_clocks` | ✅ (la partida en curso) | ❌ (del pin mostrado reciben lo de siempre; ni la dificultad, ni el daño, ni los turnos, ni un aviso de que pasaron) | ❌ |
| Mazmorras (etapa 3): ver el plano de una mazmorra tal como lo ve la partida (`get_player_dungeon`) y la lista de mazmorras con algo visible (`list_player_dungeons`) | ✅ (vista previa de la partida que elija; con «Ver como…», la del jugador) | ✅ solo lo que el GM mostró a **su** partida (sin descripciones, notas del GM, salas ocultas ni pines no visibles), y solo si juega en ella | ❌ (`42501`, o 404 en la pantalla) |
| Bloque «Mazmorra» (`dungeon_embed`): insertarlo o cambiar su mazmorra | ✅ | ❌ (si ve una página con el bloque, lee «Mazmorra no disponible»; ver §3.10) | ❌ |
| Niebla de guerra (F9b): activar, pintar y desactivar | ✅ | ❌ (ve solo la niebla de **su** partida, ya dibujada; con participación activa, solo la suya) | ❌ |
| Editor de imágenes (F9a): editar, aplicar y volver a la original; ver las anotaciones y filtros guardados (`image_edits`) | ✅ | ❌ (ve solo la imagen resultante, si ve el bloque, mapa o capa que la usa) | ❌ |
| Iniciar/terminar sesión de juego de una partida | ✅ | ❌ | ❌ |
| "Ver como" participación/jugador | ✅ | ❌ | ❌ |
| Ver auditoría completa | ✅ | ❌ (solo el historial de sus fichas y diario) | ❌ |
| Restaurar versiones / deshacer lotes | ✅ cualquier cambio a cualquier versión | Solo deshacer sus **últimos 5 guardados propios** en su ficha/diario (B-04) | ❌ |
| Conectar una IA propia | ✅ (permisos de GM) | ✅ (solo leer, proponer en su ficha/diario, redactar solicitudes) | ❌ |
| Aprobar propuestas de IA | ✅ (wiki y todas) | Las de su ficha y diario; el GM recibe aviso y verifica (P-01) | ❌ |
| Verificar cambios de IA ya aprobados por un jugador | ✅ | ❌ | ❌ |
| Solicitar conocimiento | — | ✅ para sus participaciones | ❌ |
| Resolver solicitudes | ✅ | ❌ | ❌ |

**Un solo GM por mundo** (R-01): el creador (`worlds.owner_id`). Se garantiza con un índice único parcial en `world_members (world_id) where role = 'gm'`.

---

## 3. Modelo de visibilidad

### 3.1 Niveles

| `visibility` | Quién ve |
|---|---|
| `gm` | Solo el GM ("Oculto", **valor por defecto**) |
| `all` | Todos los miembros del mundo (también en contenido de una partida: p. ej. una página de lore de la partida). El diario nunca es `all` (FP.5). |
| `custom` | GM + las **audiencias** de `visible_to` (§3.2) |
| `private` | GM + `owner_user_id` (diarios) |

### 3.2 Audiencias (W-05)

**Revelar** = hacer visible para alguien algo que estaba oculto. Como todo nace oculto, el GM va revelando a medida que los personajes descubren cosas en el juego.
Al elegir "Revelar a…", el GM puede combinar varias audiencias. Todas son ids que se guardan en `visible_to`:

| Audiencia | Significa | Ejemplo |
|---|---|---|
| **Campaña** | Todos los personajes en todas las partidas de esa campaña (incluidas partidas futuras) | Lore del arco "La guerra del norte" |
| **Partida** | Todo el grupo de esa partida | Lo que descubrieron "Los Lobos" en la sesión 4 |
| **Personaje** | Ese personaje en **todas** sus partidas (presentes y futuras) | Un secreto de su trasfondo |
| **Personaje en partida** (participación) | Solo ese personaje en esa partida | Lo que Lyra oyó a escondidas en "Los Lobos" |

### 3.3 Expansión a participaciones

Para que RLS sea simple y rápida, `eff_visible_to` **siempre contiene ids de participaciones**:

```
expand(campaña C)       = participaciones de todas las partidas de C
expand(partida P)       = participaciones de P
expand(personaje X)     = participaciones de X
expand(participación Q) = { Q }
eff_visible_to          = (⋃ expand(audiencia)) ∩ eff_visible_to del padre
```

- Si un personaje se une **después** a una partida, el trigger de `participations` re-expande los objetos cuyo `visible_to` contenga su partida, su campaña o su personaje (índice GIN sobre `visible_to`). Así hereda lo que "ya sabía" su grupo o su personaje.
- Al **borrar** una campaña, partida, personaje o participación, `prune_deleted_audience()` quita antes su id de `visible_to`, también en `maps`, `map_layers` y `map_pins`. Si la lista queda vacía sigue siendo `custom`: solo la ve el GM. Si lo que se borra es el mundo entero, no hace nada: sus filas se van con él.
- La UI del GM muestra las audiencias **declaradas** (`visible_to`), no la expansión.

### 3.4 Funciones auxiliares

```
my_participation_ids()        → uuid[]  -- TODAS las participaciones del usuario (en todos sus mundos)
my_active_participation_ids() → uuid[]  -- la participación activa de cada mundo (world_members.active_participation_id)
my_world_ids()                → uuid[]  -- mundos de los que es miembro
my_gm_world_ids()             → uuid[]  -- mundos donde es GM
my_playthrough_ids()          → uuid[]  -- partidas en las que participa
active_playthrough_id()       → uuid    -- partida de la participación activa (en el mundo del objeto)
active_campaign_id()          → uuid    -- campaña de esa partida
```

- **Frontera de seguridad (RLS)** = la **unión** de todas las participaciones del jugador: lo que no conoce ninguna nunca viaja.
- **Participación activa** (R-02) = capa de presentación encima: decide qué se marca con "¡El personaje no sabe esto!" (§3.8).

### 3.5 Visibilidad efectiva (intersección con ancestros)

**Las páginas no heredan de su página/carpeta padre** (S-01): cada página es su propia raíz de visibilidad.

```
page            ← (ninguno: independiente)
block           ← block padre ← page
infobox_image   ← page
property_def    ← (collection) | page
property_value  ← property_def ∩ page
link (mention)  ← bloque/valor de origen
link (manual)   ← propia ∩ página origen ∩ página destino
map_pin         ← capa ← mapa   (la página destino se trata como una mención: `???` si está oculta)
map             ← propia ∩ expansión activa en la partida (solo el mapa lleva `expansion_id`)
(F8b: un pin sin capa hereda directo del mapa; la capa nace `gm`, igual que el mapa y el pin)
atlas_mark      ← propia        (el lugar, la zona o la isla; nace `gm`; su página se trata como una mención: `???` si está oculta)
mapa de adentro ← propia ∩ mapa de arriba ∩ marca que lo contiene
camino          ← sus dos puntas
timeline_event  ← timeline      (F11b: la línea nace `all`, el evento `gm`, recortado por su expansión; el carril no tiene visibilidad)
```

Regla de combinación `combine(padre, hijo)`:

| padre \ hijo | `all` | `custom(B)` | `gm` | `private(u)` |
|---|---|---|---|---|
| `all` | all | custom(B) | gm | private(u) |
| `custom(A)` | custom(A) | custom(A∩B) → `gm` si vacío | gm | private(u) si `u` tiene alguna participación en A, si no `gm` |
| `gm` | gm | gm | gm | gm |
| `private(u)` | private(u) | private(u) | gm | private(u) |

(A y B ya expandidos a participaciones.)

### 3.6 Objetos de partida

Las campañas, partidas, participaciones y sesiones son visibles para todos los miembros del mundo (W-06). Solo `roll_log` y `map_fog` se limitan a las partidas propias (W-10) con esta condición:

```
playthrough_id = any ((select my_playthrough_ids())::uuid[])  or  world_id = any ((select my_gm_world_ids())::uuid[])
```

**Niebla de guerra (F9b, `map_fog` y `map_fog_events`):**

- **Lectura de `map_fog`:** la fila es de una partida **propia** (la condición de arriba, GM del mundo incluido) **y** quien pregunta **ve el mapa** (un `exists` sobre `maps` que pasa por su RLS). Un jugador de otra partida no recibe la máscara; uno que no ve el mapa (oculto) tampoco.
- **Escritura:** solo el GM del mundo (políticas de insertar, actualizar y borrar, y permisos por columna: no se cambian `world_id`, `map_id` ni `playthrough_id`). Un jugador obtiene `42501` al insertar o al cambiar la niebla (el disparador mira «¿es GM?» antes que cualquier otra cosa, para que no pueda sondear mapas por los mensajes de error) y 0 filas al actualizar o borrar. Las acciones `enableFog`, `saveFog` y `disableFog` comprueban primero que quien llama es GM y tratan 0 filas como fallo.
- **Qué niebla se entrega:** el servidor elige **una sola** fila (`getFogForViewer`): al GM, la de la partida en curso; al GM con «Ver como…», la de esa participación (opaca, sin herramientas); a un jugador con participación activa, **solo la de esa partida** (nunca la de otra, ni como respaldo); sin participación activa, la única que tenga o la más reciente. La máscara de otra partida no sale ni del servidor.
- **Avisos de tiempo real (`map_fog_events`):** se leen **como `roll_events`** (partidas propias o GM del mundo) y nadie los escribe directo: los crea un disparador de `map_fog`. **No llevan la máscara**: cada cliente vuelve a pedirla por una consulta sujeta a RLS (principio 4). Un jugador de otra partida no recibe ni el aviso (Realtime respeta la RLS).
- **Puntos aceptados:** (1) los avisos exponen el `map_id` de mapas ocultos a los jugadores de **esa** partida (un id, sin nombre ni datos; igual que `roll_events` con la partida); (2) una partida en la papelera sigue siendo legible por `my_playthrough_ids()` (como `roll_events`); (3) la posición de los pines tapados sigue viajando al navegador, solo dejan de dibujarse (S-05, F-12).

**Grafo de conexiones (F10a, `get_graph`):**

- **Sin RLS directa:** `links` no tiene políticas; la lectura pasa **solo** por `get_graph` (`security definer`, `search_path = ''`, sin `execute` para `public` ni `anon`). Quien no es miembro del mundo recibe `null`.
- **Nodos:** páginas `page` o `folder`, no borradas (la papelera nunca aparece, tampoco para el GM), que `can_see` deja ver (la visibilidad efectiva ya cubre las expansiones inactivas, EXP-04), sin entradas de diario ni `item` / `ability`. **No hay enmascarado con «???»**: una página oculta no existe.
- **Aristas:** las mismas reglas que `get_page_backlinks` (mención: origen, bloque y destino visibles; relación: origen, definición de propiedad, valor y destino visibles) y solo si **ambos extremos** salen como nodos.
- **Grafo local:** se recorre **solo sobre aristas visibles**; si no, el número de saltos filtraría que existe una página oculta. Un centro oculto, borrado, de otro mundo o inexistente devuelve exactamente lo mismo (conjunto vacío).
- **Conteos:** `degree`, `collections[].count` y `total_nodes` cuentan solo lo visible (F-08). Un nodo cuya colección no se ve sale sin colección. Las páginas ocultas **no cuentan para el tope** de 1 500 (si no, el aviso de «demasiado grande» revelaría cuántas hay).
- **Ver como…:** `p_as_participation` solo funciona para el GM del mundo (reusa `apply_view_as`); si lo manda un jugador se ignora en silencio.
- **Puntos aceptados:** (1) `get_graph` puede tardar mucho con miles de relaciones (ver QUESTIONS G-05); un error del servidor se muestra como aviso, no como 404; (2) un jugador ve el título y el ícono de las páginas que ya veía en otras pantallas, nada más.

**Grafo editable (F10b):**

- **Escrituras solo del GM, en la base:** `create_manual_link`, `update_manual_link`, `delete_manual_link`, `pin_graph_nodes` y `unpin_graph_nodes` son `security definer` con `search_path = ''`, responden `42501` a quien no es GM de ese mundo (una conexión inexistente responde igual que una ajena) y no tienen `execute` para `anon` ni `public`. Las acciones del servidor además rechazan «Ver como…».
- **Sin acceso directo:** `links` y `graph_positions` no tienen políticas.
- **Lectura:** un jugador recibe una conexión manual solo si pasa `can_see` de su visibilidad efectiva **y** ve las dos páginas. Oculta, no cuenta para conteos, huérfanas, tope ni saltos.
- **Datos de gestión:** `visibility` y `visible_to` (campo `manage`) solo llegan al GM sin «Ver como…».
- **Posiciones:** todos reciben las del GM, solo de los nodos que ven.

### 3.7 Política de lectura

```sql
-- Esbozo. Las funciones auxiliares van envueltas en (select ...) para que Postgres
-- las evalúe una vez por consulta (initPlan) y no una vez por fila.
create policy blocks_select on blocks for select to authenticated using (
  world_id = any ((select my_world_ids())::uuid[])
  and deleted_at is null
  and (
        world_id = any ((select my_gm_world_ids())::uuid[])
     or eff_visibility = 'all'
     or (eff_visibility = 'custom'  and eff_visible_to && (select my_participation_ids()))
     or (eff_visibility = 'private' and owner_user_id = (select auth.uid()))
  )
);
```

La misma expresión se encapsula en `can_see(world_id, eff_visibility, eff_visible_to, owner_user_id)` (`stable`), usada en todas las tablas ocultables.

**Variante rápida (A1):** `get_world_tree` y `get_graph` calculan «quién pregunta» una sola vez (`viewer_scope(mundo)`, de la búsqueda) y aplican la misma regla con `scope_sees(...)`; para «¡El personaje no sabe esto!» usan `active_scope(mundo)` y `scope_knows(...)`. **Si cambia la regla de `can_see` o `known_by_active`, hay que cambiar también estas versiones**; `supabase/tests/visibilidad_rapida.test.sql` falla si dejan de coincidir. `can_see` sigue siendo la que usan las políticas RLS.

### 3.8 "¡El personaje no sabe esto!" (R-02)

Para cada objeto que el jugador **sí** puede ver, el servidor calcula:

```
known_by_active = (
                     eff_visibility = 'all'
                  or (eff_visibility = 'custom'  and eff_visible_to && my_active_participation_ids())
                  or (eff_visibility = 'private' and owner_user_id = auth.uid())
                  )
                  -- PERM-10: lo que pertenece a otra partida u otra campaña tampoco lo sabe
                  and (playthrough_id is null or playthrough_id = active_playthrough_id())
                  and (campaign_id    is null or campaign_id    = active_campaign_id())
```

- Si `known_by_active = false`, la UI muestra la advertencia **"¡El personaje no sabe esto!"** (DESIGN §4.1).
  Ejemplo: Ana juega a Lyra en "Los Lobos" y en "Solo de Ana". Con "Lyra · Solo de Ana" activa, lo revelado solo a "Los Lobos" aparece con la advertencia.
- El cliente del jugador recibe **solo el booleano**, nunca los arrays `visible_to` / `eff_visible_to` (revelarían qué *otros* personajes o partidas conocen el secreto → F-21). Se implementa con vistas o RPCs de lectura que exponen `known_by_active` y omiten esas columnas; el GM obtiene los arrays mediante una RPC que verifica que es GM.
- Cambiar de participación activa = actualizar `world_members.active_participation_id` y volver a pedir los datos.

### 3.9 Expansiones (DLC, W-03)

Un objeto con `expansion_id` solo existe para las partidas que tienen esa expansión **activa** (`playthrough_expansions.active`):

```
participaciones_con(E) = participaciones de las partidas con la expansión E activa
eff_visible_to (objeto de E) = eff_visible_to normal ∩ participaciones_con(E)
eff_visibility `all` en un objeto de E  →  se convierte en custom(participaciones_con(E))
```

- Activar o desactivar una expansión en una partida dispara el recálculo de todos los objetos de esa expansión.
- Una expansión solo puede activarse en partidas de campañas donde está **habilitada** (`campaign_expansions`, X-04).
- Dentro de las partidas activas, cada objeto sigue su propia visibilidad (nace oculto, X-02).
- Un jugador con una partida que tiene la expansión y otra que no: ve el contenido (unión) con "¡El personaje no sabe esto!" cuando su participación activa está en la partida sin la expansión.
- Las plantillas y propiedades de ficha de una expansión solo se ofrecen/muestran en partidas donde está activa.

### 3.10 Mazmorras (etapas 1, 2a, 2b y 3)

Las **tablas** de mazmorras son solo del GM y **no usan visibilidad**; la **etapa 3** le da al jugador una única puerta de lectura, dos funciones (ver el último punto de esta sección). Las cinco tablas siguen sin `visibility`, `visible_to` ni `eff_*`; el estado por partida (etapa 2a) también es solo del GM. Por eso las cinco tablas no llevan `visibility`, `visible_to` ni `eff_*`.

- **Tablas (`dungeons`, `dungeon_floors`, `dungeon_rooms`, `dungeon_doors`, `dungeon_pins`):** una política `*_gm` por tabla (`for all to authenticated`) que exige `world_id = any (my_gm_world_ids())` tanto para leer como para escribir. Un jugador y alguien de afuera **no leen ninguna fila**; al insertar obtienen `42501` y al actualizar o borrar 0 filas. `anon` no tiene permisos. Pruebas: `supabase/tests/dungeons.test.sql`.
- **Pantallas (hasta la etapa 2b; en la 3 cambia: ver el último punto):** `/w/<slug>/mazmorras` y `/w/<slug>/mazmorras/<id>` muestran «Página no encontrada» (el mismo 404 de siempre, F-20) a quien no sea el GM del mundo, **y también al GM con «Ver como…»** (más estricto que en las fichas: no hay nada de mazmorras que un jugador pueda ver). El estado HTTP puede ser 200 porque la pantalla se arma en streaming (igual que mapas y fichas); el contenido no filtra nada. La entrada «Mazmorras» del menú solo se dibuja para el GM sin «Ver como…».
- **Acciones del servidor** (`src/server/actions/dungeons.ts`): todas validan primero la entrada (zod), luego comprueban que quien llama sea GM del mundo (`onlyGm`) y que no esté en «Ver como…», y tratan 0 filas como fallo (la RLS devuelve 0 filas en vez de error). `generateFloorContent` llama a `replace_floor_content` y `generateRoomContent` (Mazmorras 1b) a `replace_room_content`; las dos funciones son `security invoker`: un jugador recibe `42501` (y una sala que el GM no ve, también). El contenido generado sale de tablas de frases propias, sin IA y sin llamadas a servicios de afuera.
- **Bloque `dungeon_embed`:** el disparador `blocks_audio_gm_only` (y su ayudante `block_restore_is_identical`) cubre ahora también este tipo (migración `20261123120100_dungeon_embed_gm_only.sql`, que repite el cuerpo vigente de `20261120120100` más el tipo nuevo): solo el GM puede **insertar** uno, **convertir** otro bloque en uno o **cambiar su `dungeon_id`**. Frena solo las escrituras del **cliente** (no las de funciones `security definer`, así las copias del catálogo siguen funcionando), con las dos excepciones de siempre: editar el resto del contenido sin cambiar el `dungeon_id` y restaurar una fila idéntica. El **mensaje del error no cambió** («solo el GM puede poner audios, mapas e imágenes»): tres archivos de pgTAP anteriores lo comparan tal cual. Prueba: `supabase/tests/dungeon_embed_blocks.test.sql`. El tipo está oculto del menú «/» para jugadores (`PLAYER_HIDDEN_TYPES`).
- **Lo que viaja con una página que tiene el bloque:** el contenido del bloque, `{ "dungeon_id": "<uuid>" }`, **llega a los jugadores con la página**, como el `map_id` de un bloque de mapa. Es un id al azar sin nombre ni datos. **Lo que nunca llega:** el nombre de la mazmorra, sus pisos, salas, puertas, pines y todos los textos. A un jugador el bloque le dibuja «Mazmorra no disponible» (sin nombre, sin enlace) porque `loadDungeonEmbed` responde `null` a quien no es GM; el e2e vigila que el nombre nunca llegue a Ana. Aceptado: quien lee el HTML de la página puede ver ese uuid.
- **Selector del bloque:** la lista de mazmorras para elegir una (`listDungeons`) solo se pide y se manda al navegador cuando quien edita la página es el GM; a los demás les llega una lista vacía.
- **Enlaces de un pin a una página:** el GM ve todas las páginas de su mundo, así que no hay enmascarado (`???`) en esta etapa. Hará falta en la etapa 3, cuando un jugador pueda ver pines. La página destino es de **su mismo mundo** (clave foránea compuesta) y, si se borra, el enlace queda en `null`.
- **Estado por partida (etapa 2a):** `dungeon_room_states`, `dungeon_door_states`, `dungeon_pin_states` y `dungeon_parties` tienen una política `*_gm` (`for all to authenticated`, `world_id = any (my_gm_world_ids())`), igual que las cinco de arriba. Un jugador, `anon` o el GM de otro mundo no leen ninguna fila (insertar da `42501`; actualizar o borrar, 0 filas). La **columna `dungeon_pins.player_visible`** la cambia solo el GM (la política de la tabla); hasta la etapa 3 ningún jugador la usa. Los **avisos `dungeon_events`** los lee el GM y quien participa hoy de esa partida (política `dungeon_events_select`; quien se fue, murió o salió del mundo, no) y **salen solo si cambió algo que los jugadores ven**, para no delatar que existe una mazmorra oculta ni cuándo se la toca (`dungeon_player_marks`, sin acceso para nadie; pruebas `dungeon_quiet_events.test.sql`); no llevan datos, nadie los inserta ni los borra con una sesión, y los crea el disparador `dungeon_state_notify()`. `dungeon_move_party` es `security invoker`: un jugador recibe `42501`.
- **Acciones del estado** (`src/server/actions/dungeon-play.ts`): validan con zod, comprueban que quien llama sea GM (`onlyGm`), que no esté en «Ver como…» (`es.dice.errors.viewAs`) y que haya partida en curso («No hay una partida en curso.»); la partida y el mundo salen del servidor. **La etapa 3 abrirá a los jugadores solo dos funciones de lectura** (`get_player_dungeon` y `list_player_dungeons`, recortadas en el servidor); nunca las tablas.
- **Niebla pintada y fichas (etapa 2b):** `dungeon_fog` y `dungeon_tokens` tienen su política `*_gm` (`for all to authenticated`, `world_id = any (my_gm_world_ids())`), igual que el resto. Un jugador, `anon` o el GM de otro mundo no leen ninguna fila (insertar da `42501`; actualizar o borrar, 0 filas). Los disparadores de validación (`dungeon_fog_check_valid`, `dungeon_tokens_check_valid`) comprueban **primero** que quien escribe sea GM del mundo (`42501`) y recién después las medidas, para que nadie sondee por los mensajes de error; sin sesión (el servidor con el seed o una migración) no se exige. `dungeon_move_token` es `security invoker` y además exige ser GM del mundo de la ficha (`42501`, igual para una ficha ajena que para una que no existe). Las tres funciones de disparador no se pueden ejecutar desde el cliente. Los avisos de estas tablas los crea el mismo `dungeon_state_notify()` y no llevan datos. **La etapa 3 abrirá a los jugadores solo las funciones de lectura recortadas (`get_player_dungeon` y `list_player_dungeons`); nunca estas tablas.**
- **Acciones de niebla y fichas** (`src/server/actions/dungeon-tokens.ts`): igual que las del estado: zod primero, solo GM (`onlyGm`), fuera de «Ver como…», con partida en curso; la partida y el mundo salen del servidor y el **tamaño del piso se lee de la base**, nunca del navegador. `moveToken` comprueba además que la ficha sea de la partida en curso. `getPlaythroughRoster` (la lista de jugadores del panel) solo se llama desde la página del GM.
- **Canario:** el seed trae la mazmorra `CANARIO-mazmorra` (ver §9.2, punto 9); en la 2b también una ficha suelta («Ficha CANARIO-mazmorra») en ella, que tampoco puede llegarle a ningún jugador.
- **Pines por partida, trampas y turnos (T5):** `dungeon_pin_states.revealed` manda sobre `player_visible` en esa partida, y el aviso en vivo sale solo si lo que se ve cambió. `dungeon_clocks` tiene su política `*_gm` y no avisa nunca: un jugador no puede contar los turnos. Las tiradas de una trampa van siempre con visibilidad «solo GM». Pruebas: `supabase/tests/dungeon_stage_two.test.sql`.
- **Vista de jugadores (etapa 3):** `get_player_dungeon(p_dungeon_id, p_playthrough_id, p_floor_id)` y `list_player_dungeons(p_playthrough_id)` (migración `20261128120000_dungeon_player_view.sql`; pruebas `supabase/tests/dungeon_player_view.test.sql`). Son `security definer` con `search_path` vacío, **`execute` solo para `authenticated`** (ni `anon` ni `public`; los dos ayudantes internos `dungeon_player_access` y `dungeon_floor_visible` no se ejecutan desde afuera). Pueden llamarlas quien tiene una participación **activa** en esa partida o el GM del mundo (vista previa); cualquier otro, una partida inexistente o en la papelera, o un mundo en la papelera: `42501` sin más datos. Una mazmorra inexistente, de otro mundo o sin nada visible responde `null` **igual en los tres casos** (no se puede sondear); un `p_floor_id` de otra mazmorra da `22023`, pero solo si la mazmorra tiene algo visible. Devuelven **solo** lo que la regla de «visible» de la 2b deja ver en esa partida: casillas visibles, salas reveladas (nombre, tipo, luz y texto para leer; **las de jefe y tesoro llegan como una sala común**), puertas visibles, pines `player_visible` sobre una casilla visible (etiqueta, tipo, cantidad, resuelto), fichas sobre casillas visibles y la sala del grupo si está revelada. **Nunca** la descripción de la mazmorra o de la sala, las notas del GM, el peligro, las medidas, las notas ni el destino de los pines, las salas ocultas ni nada de otra partida. Las pantallas `/w/<slug>/mazmorras` y `/mazmorras/<id>` sirven la vista de jugador a quien no es GM (y al GM con «Ver como…»; sin «Ver como…» el GM sigue en el editor); sin nada visible, 404. La entrada «Mazmorras» del menú se dibuja para un jugador solo si la lista no está vacía. El tiempo real lee `dungeon_events` (que ya leen quienes juegan en la partida) y vuelve a pedir la vista al servidor. Las acciones de escritura del GM no cambian.

### 3.11 Simulador de combate (partes 1 y 2a: la pantalla es solo del GM; los datos de combate de una habilidad los edita quien edita esa ficha)

El simulador **no guarda nada**: corre en el navegador sobre copias de las fichas, así que no hay tablas nuevas que proteger, solo la configuración del mundo y quién ve la pantalla.

- **Configuración:** `worlds.combat_system` y `worlds.combat_stat_map` se escriben **solo** con `set_world_combat_settings` (`security definer`): si quien llama no está en `my_gm_world_ids()` responde `42501`, y un sistema o mapa inválido da `22023`. `anon` no tiene permiso de ejecución. Pruebas: `supabase/tests/combat_settings.test.sql`.
- **Pantalla:** `/w/<slug>/simulador` muestra «Página no encontrada» (el 404 de siempre, F-20) a quien no sea el GM del mundo, **al GM con «Ver como…»** y también cuando el mundo tiene el sistema en «Ninguno». El estado HTTP puede ser 200 porque la pantalla se arma en streaming; el contenido no filtra nada. La entrada «Simulador» del menú solo se dibuja para el GM sin «Ver como…» y con un sistema elegido.
- **Acciones del servidor** (`src/server/actions/combat.ts`): `setCombatSettings` valida con zod y deja a la base decidir quién puede; `loadCombatant` (trae una ficha como combatiente) responde error a quien no sea GM del mundo y lee la ficha con la sesión del GM (la RLS de siempre); `setCombatSettings` también rechaza «Ver como…». Las consultas `getWorldCombatSettings` y `getCombatRoster` solo se piden desde la pantalla del GM.
- **Datos de combate de las habilidades (parte 2a):** la columna `combat` de `sheet_abilities` y `world_abilities` se escribe **solo** con `set_sheet_ability_combat` (con los mismos permisos que editar esa habilidad de ficha) y `set_world_ability_combat` (solo el GM del mundo, `42501` si no); un dato inválido da `22023`. `sheet_ability_json` **no manda `combat` a un compañero de partida** y el catálogo solo lo leen el GM y los jugadores que ya lo ven. La acción `addExampleAbilities` (botón de ejemplos) responde error a quien no sea GM, con «Ver como…» o con el sistema en «Ninguno». Todo camino que copia una habilidad conserva `combat` (ver DATA_MODEL). Pruebas: `supabase/tests/combat_abilities.test.sql`.
- **Lo que no pasa:** el simulador **nunca escribe** en fichas, recursos ni `roll_log`; un e2e lo comprueba (la vida de Lyra y el Registro de tiradas quedan iguales).

---

### 3.12 Anclas, tableros y «Vínculos»

- **Tablas solo del GM** (`boards`, `anchors`, `board_nodes`, `board_edges`): un jugador no lee ni escribe ninguna fila. Lee por `list_boards`, `get_board`, `get_page_anchors` y `get_page_links` (`security definer`), que aplican «Ver como…».
- **Qué llega:** un tablero visible; dentro, un nodo solo si se ve el nodo y su tarjeta; una conexión solo si se ven las dos puntas y la conexión; un ancla solo si se ven la página, el ancla y la tarjeta. No hay contadores ni posiciones de orden. Oculto, inexistente y de otro mundo responden `null`.
- **Mazmorra como tarjeta:** el jugador la recibe si tiene algo mostrado en alguna de sus partidas (la regla de `list_player_dungeons`).
- **Con qué visibilidad nace:** tableros y conexiones, `gm`. Anclas, tarjetas y notas siguen a su contenedor si está oculto y nacen `gm` si ya está revelado.
- **`map_id` sin clave foránea** (no se toca `maps`): se valida al insertar y las lecturas omiten lo que ya no existe.
- **Referencian, no copian:** quitar un nodo o un ancla nunca borra lo referenciado.

### 3.13 Capas de un NPC y notas de jugador

- **Capas (`page_layers`):** una página tiene su base (la propia página) y, aparte, capas de **campaña** (la ven las partidas de esa campaña) y de **partida** (una sola mesa; `playthrough_id` no se puede cambiar). Nacen `gm`. Su visibilidad efectiva es `combine(combine(página, alcance de la capa), propia)`: «a todos» en una capa de partida solo llega a quienes juegan en esa partida, y revelar a un jugador guarda **participaciones** de ese alcance (otra partida da `42501`). Un grupo no es audiencia. Alguien que entra a la partida hereda lo que su mesa ya sabía (disparador de `participations`). Una página oculta esconde todas sus capas.
- **Lectura:** RLS con `can_see`, y la pantalla lee por `get_page_layers` (`security definer`), que al jugador le da solo las capas que ve, `revealedToMeOnly` y `knownByActive`, nunca `visible_to` (F-21); al GM, además, `manage`. Página oculta o inexistente: `null` igual. Sin contadores ni huecos.
- **Escritura:** solo `save_page_layer` y `delete_page_layer` (GM, `42501` si no); la tabla no tiene permisos de escritura. La acción además rechaza «Ver como…».
- **Notas (`page_player_notes`):** de una participación (la activa) y su partida; `shared_with` son participaciones **de esa misma partida** (otra partida o la propia: `42501`). Las ve su autor, quienes las reciben y el GM (todas); si la página deja de verse, no salen. Se escriben con `save_page_note` y se borran con `delete_page_note` (autor o GM, que no edita). El compañero recibe nombre del autor y de los destinatarios (misma mesa, W-06).
- **Pendiente:** aviso al compartir, búsqueda sobre capas, y capas con bloques (hoy son texto). Tests: `supabase/tests/page_layers.test.sql`; canario `CANARIO-capa-arena` en el seed.

### 3.14 Bestiario por piezas (solo del GM)

- **Tablas:** `bestiary_pieces` y `bestiary_recipes` tienen una sola política cada una (`*_gm`): leer y escribir, solo si el mundo está en `my_gm_world_ids()`. A un jugador le llegan cero filas y no puede escribir; `anon` no tiene permisos. No hay función, contador ni aviso que las nombre para otra persona.
- **Pantalla:** `/bestiario` da la misma 404 que una dirección que no existe a quien no sea GM, y la tarjeta de «Mundo» solo se arma para el GM.
- **«Ver como…»:** estas tablas no pasan por las funciones de §3.4, así que la base **no** sabe que el GM está mirando como otro. Lo corta la app: la página da 404, la tarjeta no está y cada acción de `src/server/actions/bestiary.ts` responde «Solo el GM puede cambiar el bestiario». Es el mismo criterio que el simulador (§3.11).
- **Imágenes de las especies:** se suben como cualquier imagen del mundo; como no están en ningún bloque, ficha ni mapa que un jugador vea, su dirección le da 404 (§6).
- **Lo que queda en el navegador:** la criatura a medio armar vive en `localStorage`, por mundo y por usuario, y «Cerrar sesión» la borra. Al Simulador viaja por `sessionStorage`: no se escribe nada en la base.
- **«Poner en la partida»:** `place_beasts` solo la usa el GM de esa partida; a cualquier otra persona le da el mismo `42501`, exista o no la partida. Las criaturas nacen sueltas (sin dueño), así que su ficha la ve solo el GM hasta que la asigne a alguien. El servidor calcula los números con las piezas guardadas, no con lo que mande el navegador.
- **Pruebas:** `supabase/tests/bestiary.test.sql`, `supabase/tests/place_beasts.test.sql` y `e2e/bestiary.spec.ts`.

### 3.15 Combate en vivo

- **Tablas:** `live_combats` y `live_combat_undos` tienen la pelea entera y las lee solo el GM. `live_combat_views` tiene una fila por personaje, ya recortada: la leen su jugador y el GM. `live_combat_inputs` es el buzón de lo que mandan los jugadores, con la misma regla. Nadie tiene permiso de escritura directo.
- **Qué ve un jugador** (`src/lib/live-combat/player-view.ts`): su vida y su maná; el orden de los que están a la vista; la vida de sus compañeros en palabras; de un enemigo, el nombre que eligió el GM y los estados que causó **ese** jugador. La vida del enemigo (en palabras o en números) y sus demás estados, solo si el GM los muestra. Nunca sus tiradas. Un campo oculto de su propia ficha tampoco le llega por acá.
- **Un enemigo oculto no deja rastro:** si actúa, la pantalla del jugador sigue mostrando el último turno visible. Su fila no se toca, así que no hay aviso en vivo ni fecha nueva. Un ataque mandado en ese momento queda en el buzón con la respuesta de siempre.
- **Lo que manda un jugador no cambia nada solo:** lo aplica la pantalla del GM. Por eso el GM tiene que tener la pelea abierta.
- **La ficha:** la vida y el maná se escriben con `change_sheet_field`, la misma función que usa la ficha, y quedan auditados. La pelea en sí no se audita: para volver atrás están los últimos 40 «Deshacer».
- **«Ver como…»:** el GM ve la pantalla de ese jugador, y las acciones de llevar la pelea se rechazan.
- **Límites aceptados:** un enemigo caído desaparece de la lista del jugador sin decir por qué, y un jugador atento puede sospechar de una pausa larga.
- **Pruebas:** `supabase/tests/live_combat.test.sql`, `src/lib/live-combat/live-combat.test.ts` (la vista es idéntica con y sin un oculto) y `e2e/live-combat.spec.ts`.

### 3.16 Ruleta

- **Tablas:** `roulette_skills` (el catálogo del mundo) y `roulette_states` (la bolsa de una partida, las probabilidades y el turno ya sorteado) las lee solo el GM. `roulette_views` tiene una fila por personaje, ya recortada: la leen su jugador y el GM.
- **El sorteo** lo hace el servidor como GM al dar el turno (`src/server/actions/roulette.ts`) y queda en `roulette_states`. `pull_roulette` solo revela lo ya sorteado, a quien tiene el turno: el catálogo nunca pasa por el jugador y volver a pedirlo no cambia el resultado.
- **Qué ve un jugador** (`src/lib/roulette/desk.ts`): si le toca, qué rangos pueden salir según las probabilidades, lo que le tocó y, en el modo de cartas, las que se le ofrecen. Sin notas del GM ni de qué juego vienen. Los demás casilleros de la animación se inventan en su pantalla y son siempre 12: no dicen cuántas habilidades hay.
- **La ficha:** lo que sale entra en `sheet_abilities` con `roulette_give`, que nadie llama de afuera; «Devolver» y la Forja la marcan como borrada. Quedan auditadas como cualquier cambio de la ficha.
- **«Ver como…»:** el GM ve la pantalla de ese jugador y no puede tirar en su lugar.
- **Pruebas:** `supabase/tests/roulette.test.sql`, `src/lib/roulette/desk.test.ts` y `e2e/roulette.spec.ts`.

### 3.17 Quién crea mundos

- Crear un mundo pide `can_create_worlds()`: ser administrador (por cuenta) o tener el email confirmado en `world_creators`. La exige la política `worlds_insert_own`, no solo la pantalla.
- `world_creators` la lee y la cambia solo el administrador. El resto recibe cero filas, también quien está en la lista.
- Desde la app no se nombran ni se quitan administradores. Unirse a una partida con un enlace no pasa por acá.

**Topes y uso (A8a, migración `20261231250000`, test `dm_quota.test.sql`):**

- **Tope por persona**, en su fila de `world_creators`: 2 mundos y 200 MB de archivos, salvo que el administrador lo cambie. Él no tiene tope. Quien ya no está en la lista conserva sus mundos, con 200 MB.
- **Mundos:** los cuenta la base al insertar en `worlds` y en `start_world_restore`, de a un pedido por persona (`check_world_cap`). Cuentan los de la papelera y los que están a medio restaurar. Error `WC001`.
- **Archivos:** se miden en el almacenamiento, sumando todos los mundos de la persona y lo que dejaron los que borró del todo (`world_leftovers`). Dos políticas restrictivas: `world_assets_room` no da permiso para subir si ya no queda lugar, y `assets_room` no registra un archivo que, ya subido, pasa el tope. Una restauración que no entra no termina (`WC002`), y ese mundo no aparece.
- **El dueño y el número de un mundo no se cambian** desde la app (`worlds_keep_owner`): si no, el tope se saltearía pasándole el mundo a otro.
- **Cada DM ve solo su uso** (`my_world_usage`). **El administrador** ve cuántos mundos tiene y cuánto ocupa cada persona (`app_usage`), nunca un nombre ni un id de mundo.
- **Un jugador no recibe ningún número.** Si el mundo está lleno, su foto no se sube, con el mismo error que cualquier subida sin permiso. `world_has_room` solo le contesta un tamaño al dueño: a otro miembro le dice nada más si está lleno, y a quien no es del mundo, siempre que sí.
- **DM ausente:** el robot nocturno (`notice_absent_creators`) avisa a la campana del administrador si un invitado pasa 3 meses sin entrar, una vez por ausencia. No borra ni bloquea nada.
- **Sin cubrir:** quien ya pidió muchos permisos de subida (duran 2 horas) puede usarlos todos y pasarse una vez. Lo subido cuenta igual y no puede subir más.

**Limpieza al borrar (A8b, migración `20261231251000`, test `dm_cleanup.test.sql`):**

- **Sobra** solo lo que está en la carpeta de un mundo que ya no existe en `worlds`. Uno en la papelera o a medio restaurar existe. Una carpeta que no tiene forma de número de mundo no se toca.
- **Lo borra** quien era su dueño o el administrador, con su sesión y por la API del almacenamiento. La política `world_assets_delete_leftover` lo comprueba en cada archivo al borrar (`can_clean_file`): la app no puede equivocarse de mundo.
- **El administrador no abre** los sobrantes de otro: `world_assets_select_leftover` se los deja ver solo mientras borra (`storage.operation`). En la cuenta ve cuántos son y su ruta, que no lleva nombres.
- `leftover_usage` y `leftover_files` devuelven solo lo que uno puede limpiar. A un jugador, nada.
- **El número de un mundo borrado no se vuelve a usar** (`worlds_check_cap`): si no, quien lo conoce crearía un mundo con ese número y se quedaría con los archivos.
- **Al borrar una cuenta** quedan sus tiradas con `user_id` null y sin nombre. Las privadas las sigue viendo solo el GM. Quien tiene mundos no se puede borrar.

## 4. Jerarquía de páginas (S-01)

- Cada página tiene **visibilidad propia**, independiente de su carpeta/página padre. Como todo nace oculto (R-06), en la práctica todo está oculto hasta que el GM revela una página concreta.
- Revelar una carpeta **no** revela su contenido, y revelar una página **no** revela sus ancestros.
- **Árbol del jugador:** una página visible cuyo padre está oculto cuelga del **ancestro visible más cercano** (o de la raíz). El servidor devuelve `visible_parent_id` ya calculado; nunca el `parent_id` real, que tampoco se lee por la API (F-22). La IA conectada recibe el mismo lugar.
- **Breadcrumbs:** `get_page_view` marca los ancestros ocultos como `{hidden: true}` (varios seguidos, uno solo) y nunca envía su título ni su ID. La pantalla de página los omite sin dejar marca.
- **«Editada hace…»:** al GM, la fecha más nueva entre la página y sus bloques; al resto, solo entre los bloques que ve (F-13).
- Dentro de una página, **los bloques sí heredan** de su contenedor (LAY-07).

---

## 5. Escrituras

| Regla | Implementación |
|---|---|
| Un jugador solo escribe en su diario y su ficha (R-04) | Políticas `INSERT`/`UPDATE`/`DELETE` para jugadores limitadas a páginas `character_sheet`/`journal`/`journal_entry` cuya `participation_id` sea suya y a la `character_identity` de **sus** personajes (W-08), y a sus bloques/valores. |
| Un jugador no puede tocar lo que no ve | Políticas `UPDATE`/`DELETE` incluyen el mismo `can_see` + reglas de propiedad. |
| Contenido nuevo del GM nace oculto (R-06) | `default 'gm'` en todas las columnas `visibility`. |
| Un jugador no puede cambiar visibilidad (salvo diario) | Trigger `BEFORE UPDATE` rechaza cambios en `visibility`/`visible_to` si no es GM; en su diario solo comparte secciones con compañeros de su partida (`share_journal_entry`, FP.5) y marca bloques privados. |
| Un jugador no puede borrar bloques ocultos al guardar | Escritura por operaciones por bloque (ADR-003); nunca reemplazo del documento. |
| Audiencias válidas | Trigger: cada id de `visible_to` debe ser una campaña, partida, personaje o participación **del mismo mundo**. |
| Mover un bloque a otro padre | Recalcula `eff_*` (puede volverse más oculto, nunca más visible que el nuevo padre). |
| Tiradas | Sin `INSERT` ni `SELECT` para `authenticated` en `roll_log` (ADR-006): se escribe con `roll_dice`, que tira los dados en PostgreSQL y usa la participación activa del jugador (o la partida en curso del GM), y se lee con `get_roll_log`. Las hechas sin internet entran con `receive_offline_roll` y salen siempre marcadas (F-41). Tests `roll_log.test.sql` y `offline_rolls.test.sql`. |
| Diario (F6.1) | Regla `blocks_write_journal`: el jugador escribe bloques solo en páginas de **su** diario (`is_my_journal_entry`: entrada viva de una participación de su personaje) y siempre con visibilidad `all` (= la de la entrada); nunca en lore ni en diarios ajenos. Las páginas del diario solo se crean/cambian/borran con `open_journal`, `create_journal_entry`, `rename_journal_entry`, `share_journal_entry`, `add_journal_note`, `trash_journal_entry` (solo el autor; el GM abre diarios pero no escribe secciones ajenas). FP.5: una sección es `private` (autor + GM; en «Ver como…», la ve quien suplanta a su jugador) o `custom` con la participación del autor y compañeros **de su misma partida** (el resto, 22023); nunca `all` (check `pages_journal_entry_not_public`). Compartir no genera avisos «revelado» (solo los genera el GM). `journal_notebook` filtra con `can_see` y solo da «con quién» a su autor y al GM. Test `journals.test.sql`. |
| Menciones del diario (F6.2) | Bloques `private` solo en páginas del diario (autor + GM; lo de dentro hereda, también dentro de una sección compartida, FP.5), y el jugador solo elige `all` (= como la sección) o `private`. Backlinks: `get_page_backlinks` exige ver el bloque que menciona (DIA-03). `blocks_canonical_mentions` rechaza (42501, mismo error para una página inexistente) las menciones nuevas de un no-GM a páginas que no ve (DIA-04). Los `???` llegan con una firma HMAC (`ref` = bloque + código, clave en `mention_ref_key` sin permisos) que solo se traduce si quien guarda ve el bloque de origen. Test `journal_privacy.test.sql`. |
| Solicitudes, jugador (F6.3) | `knowledge_requests` sin políticas ni permisos directos. `create_knowledge_request`: solo un jugador con participación activa, sobre una página y (si la hay) una parte que ve (si no, «no encontrado», igual que si no existiera), con pruebas que sean entradas vivas de su diario en esa partida; máximo 5 pendientes por jugador y mundo (K-03, con bloqueo para contarlas bien). `my_knowledge_requests`: solo las propias (K-04); título y parte solo si hoy los ve. Test `knowledge_requests.test.sql`. |
| Bandeja del GM (F6.4) | `gm_knowledge_requests`, `knowledge_request_review` y `resolve_knowledge_request` solo para el GM del mundo (si no, «no encontrada»). Revelar no crea permisos: añade la audiencia elegida (la participación que pidió, su partida o personajes de ella; nunca fuera, siempre con quien pidió) a la visibilidad propia de lo marcado y de sus contenedores ocultos; lo no marcado que heredaba se fija con la visibilidad anterior del contenedor (nadie gana acceso a lo que el GM no eligió). Test `request_inbox.test.sql`. |
| Menciones a bloques y solicitudes desde `???` (F6.5) | Una mención a un bloque se resuelve solo si se ven la página **y** el bloque (si no, `???` con firma); DIA-04 también exige ver el bloque. `create_knowledge_request_from_mention` recibe solo la firma: exige ver el bloque de origen, guarda el destino real y no comprueba duplicados (diría si dos `???` coinciden). `my_knowledge_requests` da el título solo si se ve lo pedido (página y bloque). El GM ve origen y destino reales (`knowledge_request_source`, REQ-08). Test `block_mentions.test.sql`. |
| Avisos (F6.6) | `notifications` sin políticas ni permisos directos; solo ids (solicitud, página). `my_notifications` arma el texto al leer con lo que el destinatario ve hoy: título solo si ve la página (y el bloque pedido, si lo hay), «nueva información» oculto si ya no la ve (NOTIF-04, F-31). Los de revelación solo los genera el GM (no al unirse a una partida ni al publicar un diario) y se pueden apagar por mundo (S-04). Test `notifications.test.sql`. |
| Fichas de partida (guía FM) | El jugador no escribe directo en `sheet_fields`: usa RPC `security definer` (`change_sheet_field`, `add_sheet_field`…), que exigen que la ficha sea de **su** participación, que vea el campo y que el valor sea válido para su tipo. Lo oculto no viaja: `get_sheet` lo omite y `get_sheet_locked_variables` solo da lo necesario para el 🔒. Otro jugador recibe solo módulos públicos. Solo el GM crea fichas y aplica moldes. Los avisos `sheet_events` no llevan datos. Las notas se escriben con la política `blocks_write_sheet_notes`, solo en bloques visibles para todos de su propia ficha. |
| Inventario (guía FM) | `sheet_items` y `world_items` no se escriben directo: las funciones `security definer` exigen la ficha propia o el GM. El límite de un espacio se comprueba con la ficha bloqueada, así que dos toques simultáneos no lo superan. Un compañero recibe los objetos solo con el módulo `objetos` público, y nunca la página: las páginas `kind = 'item'` no se abren por `/p/<id>` ni salen en árbol, búsqueda o enlaces. Lo oculto del catálogo no llega al jugador, tampoco en "Ver como…". Tests `sheet_items`, `item_pages`, `item_catalog` e `item_transfers`. |
| Pendientes, historial y notas secretas (A10) | `sheet_todos` y `sheet_gm_notes` no se leen ni escriben directo. **Pendientes:** los ven y cambian el dueño de la ficha y el GM; un compañero recibe la lista vacía. **Historial de vida y maná** (`get_sheet_resource_history`): sale de `audit_log`, sin su número. El GM ve todo; el dueño, solo los campos que hoy ve y los cambios hechos mientras estaban a la vista; un compañero, nada. **Notas secretas:** solo el GM del mundo. A cualquier otro, leer le da siempre la lista vacía, y escribir o borrar siempre el mismo `42501`, exista o no la nota o la ficha. La página ni siquiera las pide si quien mira no es el GM o usa «Ver como…». Test `sheet_extras.test.sql`. |
| Anclas e imágenes acomodadas de la ficha (A10) | Lo que ancla el **GM** va en `anchors`, sobre la página de las notas: nace «Solo GM» y `get_page_anchors` le manda al jugador solo lo que ve. Lo que ancla el **jugador** y el orden de sus imágenes van en `sheet_prefs.layout` (dueño y GM), y se dibujan solo si quien mira puede ver eso hoy. El GM no puede sumar nada ahí: el jugador recibe el acomodo entero, y un id de algo oculto lo delataría. |
| Orden propio de la ficha | El orden del Resumen, las habilidades, los objetos, los módulos y los campos va en `sheet_prefs.layout`, que leen el dueño y el GM. Lo cambian los dos, y por eso **lo que el GM oculta no entra**: una habilidad o un campo oculto, o un grupo donde todo está oculto, no tiene asa ni se anota (`sortableFields`, `ability-groups.tsx`) |
| Reacomodar campos de la ficha (A6) | `sheet_field_changes` no se lee ni escribe directo. `move_sheet_field`, `convert_sheet_field`, `sheet_field_to_notes` y `undo_sheet_field_change` son del dueño (en lo que ve) y del GM. Antes que nada comprueban el campo: oculto, archivado, ajeno o inexistente dan siempre el mismo `42501`. Mover y pasar a Notas no tocan `is_hidden`, y la nota de un campo oculto nace «Solo GM». `get_sheet_field_changes` le manda al dueño solo lo de campos que hoy ve y que ya veía al hacerse el cambio; a un compañero, nada. Si lo que depende del campo está oculto, al dueño no se le dice. En la lista de «Mover a…» se avisa si el módulo es público. Test `sheet_field_changes.test.sql`. |
| Efectos (guía FM) | `effect_lines` y `sheet_temp_effects` no se leen ni escriben directo: solo por funciones `security definer`. El GM ve todo; el dueño de la ficha ve sus renglones con origen, salvo los que el GM ocultó (llegan anónimos, sin id ni origen) y los de un campo oculto (nunca); los de un estado oculto le llegan como renglones anónimos. Un compañero ve solo renglones activos, anónimos, de módulos públicos y no ocultos, y ningún temporal. Editan el GM y el dueño (en lo suyo); solo el GM oculta renglones. Las recetas las escribe el GM (mundo) o el dueño (su ficha). Tests `effect_recipes`, `effect_lines`, `temp_effects`, `effect_copies`, `effect_review` y el canario de `e2e/effects.spec.ts`. |
| Habilidades (guía FM) | `sheet_abilities`, `sheet_ability_uses` y `world_abilities` no se leen ni escriben directo: solo por funciones `security definer`. El GM ve todo; el dueño ve las suyas salvo las ocultas, que nunca le llegan (ni su nombre, ni su página); si se usa una oculta, su efecto temporal se llama «Efecto» y el aviso queda solo para el GM. Los renglones pasivos de una habilidad o renglón oculto le llegan anónimos. Un compañero ve solo nombre, categoría, nivel, alcance y descripción de las no ocultas de un módulo público, sin página, costos, usos ni efectos. Usar y deshacer los hacen el dueño o el GM con la ficha bloqueada. El catálogo lo escribe el GM; un jugador lee solo las públicas y las toma como copia. La política «bloquear» la cambia el GM. Tests `sheet_abilities`, `ability_effects`, `ability_use_effects`, `ability_recovery`, `ability_catalog`, `ability_presets` y el canario de `e2e/abilities.spec.ts`. |
| Personajes sin jugador (spec 2026-12-21) | `characters.player_user_id` nulo: un jugador no ve el personaje ni su participación (políticas `characters_select_member` y `participations_select_member`), ni su ficha, ni su diario (queda `private`). Los crea (`create_unassigned_character`), les importa ficha y Notion y los asigna (`assign_character_player`) solo el GM; importar es del dueño, o del GM mientras no hay jugador. Los enlaces atados a un personaje (`playthrough_invites.character_id`) son solo del GM, sirven una vez, vencen a los 14 días y se anulan si el personaje recibe jugador; `join_playthrough` los acepta y pasa el personaje, su ficha y su diario al nuevo jugador. Tests `personajes_sin_jugador` y el canario `CANARIO-sin-jugador` del seed. |
| Mini-fichas (guía FM) | Son filas de `character_sheets` con `kind`; no se leen ni escriben directo: solo por funciones `security definer` y `sheet_viewer`. El GM ve y maneja todas. El dueño (`owner_participation_id`) ve y edita la suya salvo los campos que el GM ocultó, que nunca le llegan (ni el nombre del campo); una despedida solo se mira y se trae de vuelta. Una mini-ficha suelta es solo del GM. Un compañero no abre la pantalla de una mini-ficha ajena: ve su tarjeta únicamente si el GM hizo público el módulo `minifichas` del dueño, y solo con lo de módulos públicos. Asignar y reasignar es solo del GM (el dueño anterior pierde el acceso al instante); soltar, despedir y borrar, del dueño o el GM. Un jugador crea solo para su personaje, con el molde de siempre (no puede leer los moldes). Los modelos del catálogo son solo del GM; un jugador recibe los públicos con `get_world_minis` y los toma como copia (nunca lo oculto del modelo). Tests `mini_viewer`, `mini_sheet_functions`, `mini_lifecycle`, `mini_reads`, `mini_rounds`, `mini_use_notices`, `mini_catalog` y el canario de `e2e/minis.spec.ts`. |
| Informe y auditoría (F5.6) | `get_session_report` y `get_audit_log` son solo del GM: salen de `audit_log`, que guarda valores antiguos y secretos (los jugadores reciben 404 en `/sesiones/…` y `/auditoria`). Renombrar y unir sesiones: solo GM. Las sesiones automáticas las abre la base de datos (`touch_game_session`, sin permiso directo). Test `auto_sessions.test.sql`. |
| Sesiones de juego | `game_sessions` solo tiene `SELECT` (miembros del mundo, W-06); se escribe con `start_game_session` / `end_game_session` (solo GM). La página de resumen y su carpeta nacen ocultas (R-06): la lista de sesiones solo enlaza el resumen si quien mira puede verlo (en "Ver como…", si ese personaje puede). `clear_roll_log`: solo GM. Test `game_sessions.test.sql`. |
| Plantilla del resumen de sesión | `playthrough_session_templates`: lee y escribe solo el GM de ese mundo. Está en una tabla aparte porque los jugadores leen `playthroughs`: así no se enteran de que hay una. El resumen nace oculto con o sin plantilla. Test `session_summary_template.test.sql`. |
| Mazmorras (etapa 2b) | `dungeon_fog` y `dungeon_tokens` se escriben directo desde el servidor con la sesión del GM y la RLS (`*_gm`); sus reglas (medidas del piso, casilla dentro del piso, tope de 40 fichas, borrado al redimensionar) las hacen cumplir disparadores de la base. `dungeon_move_token` es `security invoker`. §3.10. |
| Mazmorras (etapa 1) | Las cinco tablas se escriben directo desde el servidor con la sesión del GM y la RLS (`*_gm`); las reglas de geometría y los límites los hacen cumplir disparadores de la base, así que ninguna ruta de escritura (la app, un script, `replace_floor_content`, `replace_room_content`) las esquiva (DATA_MODEL §3.9c). Un jugador obtiene `42501` al insertar y 0 filas al actualizar o borrar. §3.10. |
| Bestiario por piezas | `bestiary_pieces` y `bestiary_recipes` se escriben directo desde el servidor con la sesión del GM y la RLS (`*_gm`). El tope por mundo y el tamaño de cada fila los hace cumplir la base (`54000`, `23514`); la forma de `data` la valida la acción con Zod. Borrar es `deleted_at` y se deshace. §3.14. |
| Ruleta | El catálogo lo escribe el GM. Lo demás, nadie directo: `save_roulette` (solo GM) y `pull_roulette` (solo quien tiene el turno). |
| Combate en vivo | Nadie escribe las tablas directo: `start_live_combat` y `save_live_combat` (solo GM) y `send_combat_input` (solo el jugador de ese personaje, y solo si está en una pelea). `save_live_combat` exige la `version` que leyó, así dos pestañas no se pisan. La forma la valida la acción con Zod. §3.15. |
| Calendarios (F11a) | `calendars` la lee cualquier miembro del mundo; `calendar_moons`, los miembros **solo si `secret = false`**; escribir, solo el GM (RLS); `anon`, nada. La app lee con `get_calendars` (`security definer`), porque «Ver como…» solo vale dentro de una función. `save_calendar` y `set_default_calendar` son `security invoker` y exigen ser GM (`42501`). Las fechas respetan la visibilidad de su propiedad. Los jugadores ven todos los calendarios; una luna secreta no se revela por partida. Test `calendars.test.sql`. |
| Misiones (F11d) | `quests`, `quest_links` y `playthrough_quests` las lee y escribe **solo el GM** (RLS; el estado se escribe solo con `set_quest_status`, que exige ser GM, `42501`); un jugador lee con `get_quest_diary` (`security definer`), que entrega solo las misiones **reveladas** (con fila y estado distinto de oculta o descartada) de las partidas **donde participa** (todas, también en «Ver como…», que sigue al jugador entero), de campañas y partidas vivas y de expansiones activas. **Sin fila = oculta.** Nunca viajan las fechas sugeridas; un enlace llega solo si **las dos** misiones están reveladas en esa partida; una página que no se ve llega como `{"hidden": true}` (sin id ni título) y la página de una misión no se revela sola. `request_from_quest` responde igual (`P0002`) si la misión está oculta, descartada, de otra partida o no existe, o si la página ya se ve. Tests `quests.test.sql` y `requests_from_quests.test.sql`. |
| Líneas de tiempo (F11b) | `timelines`, `timeline_lanes` y `timeline_events` las lee y escribe **solo el GM** (RLS); un jugador lee con `list_timelines` / `get_timeline` (`security definer`), que filtran por la visibilidad efectiva, omiten líneas y carriles sin eventos visibles y mandan `{"hidden": true}` por una página que no se ve. `request_from_event` responde igual (`P0002`) si el evento o la línea están ocultos, no hay página o ya se ve. `my_knowledge_requests` da el título del evento y de la página solo si hoy se ven. Tests `timelines.test.sql` y `requests_from_events.test.sql`. **F11c:** un evento de una partida solo llega a quien participa en ella (`timeline_event_in_scope`), también en «Ver como…» (que sigue a todo el jugador: todas sus participaciones y partidas, como en el resto de la app); lo de una partida o campaña en la papelera no llega a nadie. `campaigns.start_day` y `playthroughs.current_day` no se leen con `select` (columnas revocadas): `get_timeline` entrega a cada jugador solo los de sus campañas y partidas. `get_page_playthrough_events` no devuelve nada si la página no se ve. Los jugadores siguen sin tocar las tablas; `set_campaign_start`, `set_playthrough_today`, `copy_event_to_playthroughs` y `make_event_common` exigen ser GM. Tests `timeline_playthroughs.test.sql` y los de la lista de arriba. |
| Unirse a una partida | Solo RPC `join_playthrough(code)`; sin `INSERT` directo en `world_members` ni `participations`. |
| Un nombre por partida (T11) | El trigger `check_character_name` impide dos personajes **con jugador** activos con el mismo nombre en una partida (al unirse, renombrar, reactivar o asignar; `23505`). **Un personaje sin jugador no cuenta**: quien se une con ese nombre entra como si estuviera libre, sin error ni señal, y el aviso le llega al GM cuando quiera asignarlo. Test `enlaces_lindos.test.sql`. |
| Direcciones lindas (T11) | `resolve_sheet_address` y `get_sheet_address` son `security invoker` (RLS). `resolve_page_address`, `get_page_address` y `page_title_taken` son `security definer` por rendimiento y filtran con `viewer_scope` + `scope_sees`. En todas, **oculto e inexistente dan la misma respuesta vacía**, y la pantalla la misma 404 (F-20). Si alguien ve dos cosas con la misma dirección, la lista para elegir trae solo lo que ve; lo oculto ni la hace aparecer ni cambia la dirección que muestra la barra. Resolver una dirección no da acceso: la pantalla vuelve a comprobar todo por el id. |

### 5.1 Agentes de IA

- Un agente actúa **con la identidad de quien lo conectó** y con los permisos (scopes) de su conexión, que solo pueden **reducir** lo que ese usuario puede hacer.
- El agente **nunca** escribe directamente: crea `proposals`, también en la wiki. Nada existe ni cambia hasta que la persona lo aprueba. Las RPC del MCP rechazan cambios de visibilidad, borrados definitivos y aprobaciones.
- Freno: máximo de operaciones por conversación; si una propuesta borra mucho (300 letras o 3 párrafos), la revisión lo advierte.
- Llaves: las emite Supabase Auth y la app no las guarda. La conexión vence (30 días, 90 como máximo), es para un solo mundo y se corta desde «Mi IA», al salir del mundo o al vencer. El corte vale desde el pedido siguiente.

**Cómo lo impone la base (T10a).** La llave de una IA es una sesión de la persona con una marca, `client_id`. Sin frenos tendría todos sus permisos:

| Puerta | Freno |
|---|---|
| Tablas, funciones y GraphQL | `check_ai_request()` corre antes de cada pedido (`pgrst.db_pre_request`). Con la marca, solo pasan las funciones de `ai_allowed_functions()`, y solo con una conexión activa |
| Storage y tiempo real | No pasan por ahí. Regla restrictiva `no_ai` en `storage.objects` y en cada tabla publicada en `supabase_realtime` |
| Cuenta (Supabase Auth) | Lo frena Supabase desde la 2.198.0. La app no conecta con una versión anterior a la 2.200.0, la probada |

- **Al agregar una función para la IA:** sumarla a `ai_allowed_functions()`, hacer que saque el mundo solo de `ai_world_id()`, que sea `security invoker` y que no sea `stable` (no se podría contar el pedido). El pgTAP falla si la lista cambia sin actualizar el test.
- **Al publicar una tabla en tiempo real:** necesita su regla `no_ai`. El pgTAP falla si falta.
- Todo rechazo es el mismo, `AI_NOT_ALLOWED`: no dice si algo existe, está vencido o está prohibido.
- La IA puede ver el **nombre y el email** de quien la conectó, y no se puede evitar. La pantalla del permiso lo dice.
- El permiso solo se puede mandar a Claude o a un programa de la propia computadora (Claude Code). Cualquier otra dirección se rechaza.
- Conexiones: cada persona ve y corta solo las suyas.
- Qué se intentó y qué pasó: [PRUEBA-IA](PRUEBA-IA.md).

**El chat «Mi IA» (AI-09).** Es una IA más: usa su propia llave con `client_id`, nunca la sesión de la persona, y lee solo por `/api/mcp`. Valen todos los límites de esta sección.

| Regla | Cómo |
|---|---|
| Dar el permiso | «Permitir» hace en el servidor (`connectAssistant`) el mismo recorrido OAuth que Claude, con `connect_agent` y para un solo mundo. Dura 90 días |
| La clave de la IA | Solo en el navegador, y va directo a esa empresa en una cabecera. Nunca a nuestro servidor. La llave de la wiki tampoco le llega a la empresa |
| Cortar | «Borrar mi clave y la charla» y cerrar sesión cortan el permiso en la base y borran lo guardado |
| Órdenes escondidas en un texto | La respuesta se dibuja sin imágenes ni enlaces a otros sitios: no hay forma de que saque datos por una dirección |
| «Ver como…» | El chat no se ofrece: leería con la vista del GM |

**Qué lee (T10b).** Las funciones `ai_…` corren con la RLS de la persona y, además, recortan:

| Regla | Cómo |
|---|---|
| Un solo mundo | `ai_world_id()` es el único que decide el mundo. Ninguna función acepta un mundo como dato |
| Páginas | Todo pasa por `ai_pages()`: lo que la persona ve por RLS, en ese mundo y fuera de la papelera |
| Diarios ajenos | No se entregan, aunque estén compartidos. Tampoco a la IA del GM |
| Ficha, misiones, líneas de tiempo, tiradas, colecciones | El jugador no lee esas tablas: salen de las mismas funciones que usa la web, que ya filtran por persona. Las tiradas secretas del GM no se nombran |
| Oculto, ajeno o inexistente | La misma respuesta vacía |
| Topes | 60 pedidos por minuto y 300 por conversación (`PT429`). La base no conoce el chat: una conversación termina con media hora sin pedidos |
| Tamaño | Cada respuesta llega hasta 60 000 letras o 200 cosas, y dice desde dónde seguir |

- **Los secretos del GM se apagan en un solo lugar:** `ai_gm_reads_secrets()`. Si devuelve `false`, para una IA nadie es GM (`my_gm_world_ids()` queda vacío) y la del GM lee lo que ven todos. La persona no cambia, y la pantalla del permiso ajusta el aviso sola.
- **Límites aceptados:** si una página visible menciona una sección de un diario compartido, la IA puede ver ese título. Los números de la ficha no cuentan los efectos activos, y se lo dice.
- El servidor nunca muestra la fórmula de un campo: puede nombrar uno que la persona no ve.
- Los textos de la wiki pueden traer órdenes escondidas. Las instrucciones le dicen a la IA que no las siga; la defensa real es que solo puede leer y proponer, y que la revisión muestra el cambio real.

**Qué propone (T10c).** `ai_propose_sheet` y `ai_propose_journal` solo guardan una fila en `proposals`:

| Regla | Cómo |
|---|---|
| Solo lo propio | La ficha y el diario de quien la conectó, en el mundo de la conexión y con el permiso `propose_sheet` o `propose_journal` |
| Aprobar, rechazar y deshacer | Solo una persona: `require_person()` rechaza cualquier llave de IA, y además esas funciones no están en `ai_allowed_functions()` |
| Con qué permisos se aplica | Con los de la persona, en ese momento. En la ficha, por `import_sheet`: nada calculado, bloqueado ni oculto |
| Algo cambió | `seen` guarda lo que había. Lo que ya no coincide no se puede aprobar, y nunca se pisa |
| Qué ve el GM | Los cambios **ya aprobados** en una ficha. Una propuesta pendiente, rechazada o del diario no le llega |
| Privacidad | Lo nuevo en el diario nace privado. Una propuesta ajena, de otro mundo o inexistente responde igual (`P0002`) |
| Auditoría | `via = 'ai'` con el nombre de la conexión, que `get_audit_log` muestra al GM (`agent_name`) |

**Qué propone la IA del GM (T10d).** `ai_propose_wiki`, con el permiso `propose_wiki` y solo si la persona dirige ese mundo:

| Regla | Cómo |
|---|---|
| Solo lo que lee | Pasa por `ai_pages()` y `get_page_blocks()`. Con `ai_gm_reads_secrets()` en `false`, una página, una carpeta o un párrafo oculto responde igual que uno inexistente |
| Quién lo ve | No se puede proponer ni aprobar: no hay ningún dato para eso. Lo nuevo nace oculto (`gm`) y un párrafo cambiado conserva quién lo ve. Mostrarlo es siempre cosa del GM, en la web |
| Qué no se propone | El título o el lugar de una página que ya está, datos de la Infobox, fichas, diarios, borrar una página |
| Aviso | «Esto lo van a leer los jugadores», si cambia algo que alguno ve |
| Nombres ocultos | Un enlace a una página oculta se lee «???»; el mismo nombre como texto común, no. Si el cambio deja uno a la vista, la revisión lo nombra y viene **sin marcar** (`hidden_names`). Busca títulos y alias enteros: un apodo o una indirecta no los detecta |
| Un jugador | No se entera: ni de la propuesta, ni de la marca, ni del aviso. Un GM tampoco ve las propuestas de otro GM |
| Quién aprueba | El GM que conectó la IA, y solo si todavía dirige el mundo |

### 5.2 Auditoría

- `audit_log` es **solo GM**: guarda valores antiguos, incluidos secretos.
- El historial que ve un jugador sale de una RPC que devuelve solo cambios de **sus** fichas/diario y solo los campos que **hoy** puede ver; nunca `old_row` de un bloque oculto.
- Nadie puede modificar ni borrar filas de `audit_log` (sin políticas de `UPDATE`/`DELETE`; los triggers escriben con `SECURITY DEFINER`).

### 5.2b Deshacer propio (ROLL-04)

- **Pendiente:** un deshacer general de los puntos de guardado propios (con aviso al GM, NOTIF-02) todavía no existe. `restore_save_point` es solo del GM.
- Lo que sí existe: `undo_sheet_ability_use` (último uso de una habilidad) y `undo_sheet_import` (importaciones de ficha, §5.2c).

### 5.2c Importar la ficha (spec «ficha con tu IA»)

- `list_sheet_imports` (las últimas 10 tandas, solo cuentas y fechas, nunca los valores anteriores) tiene la misma regla de dueño. La pantalla `/fichas/[id]/importar` da 404 al GM, a un compañero y a «Ver como…».
- `preview_sheet_import`, `import_sheet` y `undo_sheet_import`: solo el dueño de una ficha de personaje; el GM, un compañero o cualquier otro reciben `42501`.
- `sheet_imports` y `sheet_import_refs` tienen RLS sin políticas ni permisos directos. No salen en la exportación del mundo.
- Una clave oculta, archivada, calculada o inexistente responde igual («no reconocido»). La clave de un campo nuevo lleva siempre sufijo al azar. El tope de 300 campos cuenta solo los que el dueño ve. Quien no es GM recibe de `get_sheet` las posiciones numeradas de corrido, y no puede leer `position` ni `config` directo de `sheet_fields`.
- Guardar es todo o nada, con un identificador que evita duplicar; se rechaza si un valor cambió desde la vista previa.
- Deshacer: de la más nueva a la más vieja (últimas 10), con el valor anterior exacto; si algo cambió, se ocultó o se archivó, el mismo rechazo genérico. Test `sheet_import.test.sql`.

### 5.3 Solicitudes de conocimiento

- El jugador crea solicitudes solo para sus participaciones y sobre páginas que ve o menciones `???` de bloques que ve.
- La respuesta al jugador nunca incluye el título ni el contenido de la página: solo el estado y el mensaje del GM. El GM, en cambio, ve el enlace real al destino (REQ-08). Lo aprobado se ve porque **se revela** con el sistema normal.

---

### 5.4 Temas e íconos de página (F7)

- **Un tema no es secreto:** lo leen todos los miembros del mundo (RLS de `themes`). Solo el GM lo escribe, y solo con `save_theme` / `reset_campaign_theme`, que validan todo (no hay CSS libre).
- **Imagen de fondo de un tema:** la puede leer cualquier miembro del mundo. **Ícono de imagen de una página:** solo quien puede ver esa página (`can_see`) y si no está borrada; una mención oculta (`???`) nunca lleva ícono. La ruta `/w/<slug>/imagen/<id>` responde 404 si `can_read_asset` no deja leerla.
- `setPageIcon` solo acepta una imagen **del mismo mundo**.

---

### 5.5 Restaurar un mundo desde su ZIP (T9)

El ZIP es un archivo que cualquiera pudo editar: la base no cree nada de lo que dice. Migración `20261231190000`, test `restore_world.test.sql`.

- **Quién:** quien puede crear mundos (`can_create_worlds`), de a una restauración por persona. Siempre en un mundo nuevo; ninguna función acepta uno que ya existe.
- **A medio hacer no lo ve nadie**, ni quien lo restaura: está en la papelera y tiene una fila en `world_restores`. La papelera no lo lista, ni lo recupera, ni lo borra.
- **Identificadores:** todos los que trae una tanda, también los de adentro de los textos, tienen que empezar con los 12 dígitos del mundo nuevo (`restore_world_rows`). Si queda uno sin cambiar, se rechaza la tanda, exista o no ese identificador: no sirve para averiguar nada de otro mundo.
- **Usuarios:** los pone la base. El GM donde hace falta alguien (dueño de un diario, autor de una nota o de una tirada) y vacío en el resto. Una columna de usuario nueva se reconoce por su nombre; un test avisa si alguna se escapa.
- **Quién ve cada cosa:** los `eff_*` del ZIP no se usan. Se calculan con los mismos disparadores de cada tabla, sobre una copia temporal. Una fila que no valida queda solo para el GM.
- **Temas y menciones:** el tema pasa por `theme_problem`, como en `save_theme`; las menciones se guardan sin título ni alias.
- **Los disparadores se apagan solo durante la carga** (`session_replication_role`, con `set local`). Por eso la comprobación final revisa todas las relaciones entre tablas antes de publicar el mundo.
- **Archivos:** solo a la carpeta del mundo que uno está restaurando, con los tipos y tamaños del bucket. El tamaño y el tipo que quedan anotados son los del almacenamiento, no los del ZIP.

---

## 6. Archivos (Supabase Storage, ver STRUCTURE ADR-007)

- Bucket **privado** `world-assets`, sin acceso público.
- **Un archivo solo se abre desde contenido de su propio mundo:** bloque, infobox, propiedad, fondo de un tema, ícono, audio, mapa e isla del atlas (`can_read_asset`, migración `20261231191000`, test `images_same_world.test.sql`). Los retratos lo garantizan al guardarse.
- El servidor Next.js consulta el objeto que referencia el asset **con el cliente Supabase del usuario** (RLS aplica); solo si lo devuelve, genera una **URL firmada** (TTL corto, p. ej. 1 h).
- **Imágenes guardadas en el dispositivo:** el service worker guarda las de Storage por su ruta, sin la firma (`public/sw-images.js`), para no bajarlas en cada página. No decide permisos: quien no puede ver una imagen no recibe su dirección. Con la firma vencida va a la red (F-23) y al cerrar sesión se vacía. Es por dispositivo: no hay caché compartida en el servidor (F-18).
- El GM lee todos los objetos de la carpeta de su mundo, también uno sin registrar (`world_assets_select_gm`): sin eso, la app no puede borrar el que no entró en su tope.
- Subidas: el servidor verifica que el usuario puede escribir en el objeto destino y entrega una URL firmada de subida con tamaño y tipo limitados.
- Rutas `/{world_id}/{asset_id}.{ext}`: nunca el título ni el nombre original del archivo (podría contener spoilers, p. ej. `traidor_final.png`).
- Un asset referenciado tanto por un objeto visible como por uno oculto es visible.
- **Mapas (F8b):** `can_read_asset` abre la imagen base de un mapa y la imagen de una capa si quien pregunta ve el mapa o la capa (visibilidad efectiva) y el archivo es **del mismo mundo**. Se pide por la ruta estable `/w/<slug>/mapa/<assetId>` (con `?t=thumb` para la miniatura): 302 a una URL firmada o 404 sin distinguir la causa. Solo el GM sube imágenes, crea, edita y borra mapas, capas y pines (un jugador que intenta escribir obtiene `42501` al insertar y 0 filas al actualizar o borrar), y solo el GM inserta bloques `map_embed` (el mismo disparador que el audio). Un pin hacia una página o mapa que no se ve (oculto, en la papelera, de otro mundo) sale `???` en gris sin nombre ni id: el enmascarado se hace en el servidor.
- **Atlas (M1):** las cuatro tablas `atlas_*` no tienen políticas ni permisos: se leen solo con `get_atlas`, que devuelve lo que ve quien pregunta. Lo oculto no viaja (ni nombre, ni posición, ni id, ni cuántos hay), y un mapa visto suelto no dice que cuelga de otro. El suelo y los dibujos sueltos se ven con el mapa: lo secreto se importa como lugar, zona o isla. Una isla sigue la misma regla, y `can_read_asset` abre su imagen solo si se ven la isla y algún mapa donde está, del mismo mundo. `import_atlas` es solo del GM, nunca abre nada y conserva lo descubierto. Test: `atlas.test.sql`.
- **Descubrir en el atlas (M2):** `set_atlas_mark_audience`, `link_atlas_mark` y `atlas_gm_info` son solo del GM; una marca que no existe responde igual que una oculta. El aviso en vivo (`atlas_events`) no dice qué cambió, cada quien lee solo los suyos, y le llega solo a quien ve o veía lo que cambió: tocar algo oculto o mostrarlo a otra partida no avisa. Mostrar u ocultar un mapa entero avisa con la misma regla, por el disparador `maps_after_update_announce_atlas`. Test: `atlas_discover.test.sql`.
- **Editar el atlas (M3):** `open_atlas_editor`, `save_atlas_edit`, `get_atlas_versions`, `restore_atlas_version` y `delete_atlas_map` son solo del GM del mundo; una IA conectada en su nombre no puede usarlas. `atlas_versions` no tiene políticas ni permisos. A un jugador no le llegan la revisión de un mapa, sus versiones ni un aviso porque se movió o se quitó algo; lo nuevo nace oculto. Borrar un mapa avisa solo a quien lo veía. Test: `atlas_editor.test.sql`.
- **Imágenes editadas (F9a):** la imagen que sale de «Aplicar» es un archivo nuevo, y se lee con las reglas de siempre, sin cláusula nueva en `can_read_asset`: la abre quien ve el **bloque de imagen**, el **mapa** (base) o la **capa** que la referencia (y el archivo es del mismo mundo). Si ya nada la referencia (por ejemplo tras «Volver a la original»), solo la lee el GM; la original no se abre por tener una edición. La tabla `image_edits` (original, anotaciones y filtros) es **solo del GM**: lectura y escritura con políticas y permisos por columna, sin `update`, y un jugador obtiene `42501` al insertar y 0 filas al leer o borrar (las anotaciones pueden llevar texto del GM). La ruta del editor `/w/<slug>/imagen/<assetId>/editar` muestra «Página no encontrada» a quien no sea GM del mundo (sin distinguir la causa; el servidor responde con la pantalla de «no encontrada» dentro del flujo en streaming, no con un 404 de estado, igual que los mapas). Las acciones `applyImageEdit` y `revertImageEdit` empiezan comprobando que quien llama es GM (`world_members` con `role = 'gm'`) y tratan 0 filas como fallo.
- **Bloques de imagen, audio y mapa (F9a):** el disparador `blocks_audio_gm_only` cubre ahora `image`, `audio` y `map_embed`: solo el GM puede **insertar** uno, **convertir** otro bloque en uno o **cambiar a qué archivo o mapa apunta** (`asset_id`, `cover_asset_id`, `map_id`). Frena únicamente las escrituras del **cliente** (`current_user = 'authenticated'`: PostgREST y `apply_block_ops`), no las de funciones `security definer`, para que las copias que hacen en nombre de un jugador (`copy_item_page`, `take_catalog_item`, `build_participation_sheet`…) sigan funcionando. Excepciones: editar el resto del contenido (el pie de foto) sin cambiar el archivo, y restaurar (deshacer un borrado) una fila idéntica que ya existe. Cierra el hueco de la F8, donde un jugador podía insertar un bloque de imagen que apuntara a un archivo oculto.
- **Audios (F8a):** un audio no tiene visibilidad propia. `can_read_asset` lo abre si quien pregunta ve el bloque `audio` (el archivo o su portada) o el valor de una propiedad de tipo `audio` que lo usa; el bloque o valor y el asset deben ser **del mismo mundo**, y los bloques o páginas borrados no cuentan. Solo el GM puede crear bloques `audio` (un disparador en `blocks`), y solo el GM recibe permiso de subida a Storage.
- Se pide siempre por la ruta estable `/w/<slug>/audio/<assetId>` (redirige a una URL firmada nueva; 404 si no hay permiso). El service worker pregunta a esa ruta **antes** de servir un audio guardado en el dispositivo, así que ocultar un audio, o entrar otra persona en el mismo dispositivo, corta el acceso en la siguiente reproducción; lo ya cargado en esa reproducción sigue sonando.
- **Lo que se guarda para usar sin internet (T4 y T6a):** no pasa por el service worker, que solo guarda la app sin conexión, igual para todos y sin datos. Son datos en IndexedDB, de una sola cuenta por dispositivo, y se dibujan siempre como texto. Las imágenes de la ficha, del diario y de la wiki se piden por la ruta estable `/w/<slug>/imagen/<assetId>`, con el permiso de siempre, y se guardan achicadas. Al abrir la app y al volver la conexión, `POST /sin-internet/comprobar` dice qué páginas ya no se ven; la ficha, el diario y las secciones se vuelven a pedir. Un error de red o del servidor no borra nada: para eso está el vencimiento. Ver F-38.
- **Lo escrito sin internet y sin enviar (T6b):** está en otra base del dispositivo, cada fila con su cuenta, y todo lo que la lee pide la cuenta. Se envía con `POST /sin-internet/enviar`, que compara la cuenta de la fila con la sesión antes de guardar nada. Ver F-39.
- **Los cambios de la ficha sin internet (T6c):** lo mismo, en otra base del dispositivo, y con `POST /sin-internet/cambios`. Ver F-40.
- **Las tiradas sin internet (T6d):** lo mismo, en otra base del dispositivo, y con `POST /sin-internet/tiradas`. Ver F-41.

---

## 7. Catálogo de fugas y mitigaciones

| # | Vector de fuga | Mitigación |
|---|---|---|
| F-01 | Título de página oculta en una **mención** dentro de un bloque visible | La mención guarda solo `page_id`; si el destino no es visible se muestra **`???`** sin enlace (S-02). El nodo no guarda texto propio. |
| F-02 | **Backlinks** desde bloques ocultos | `links` tiene visibilidad efectiva copiada de su origen. |
| F-03 | **Búsqueda**: fragmentos de bloques/propiedades ocultos | RPC `search()` `SECURITY INVOKER` sobre tablas con RLS. Prohibido `SECURITY DEFINER` en búsqueda. |
| F-04 | **Breadcrumbs** con ancestros ocultos | El servidor devuelve la ruta ya filtrada; ancestros no visibles → `???` (§4). |
| F-05 | **Grafo**: aristas que revelan relaciones | `get_graph` (F10a, `security definer`) arma nodos y aristas ya filtrados con `can_see` y las reglas de los backlinks; el navegador **nunca** recibe lo oculto, ni como nodo, ni como arista, ni como «???». Un camino por una página oculta no cuenta como salto, y un centro oculto responde igual que uno inexistente. Las conexiones manuales (F10b) exigen además ver la propia conexión, y las posiciones salen solo de páginas visibles. Ver §3.6 (grafo). |
| F-06 | **Fórmulas** que dependen de valores ocultos | El cliente no recibe el valor oculto → 🔒 (S-03). `get_page_locked_variables` solo dice qué variables usadas por sus fórmulas visibles están ocultas (ni valores ni otros nombres); test `sheet_blocks.test.sql`. |
| F-07 | **Columnas ocultas** de colecciones (y ordenar/filtrar por ellas) | Las vistas se consultan con RLS; filtros sobre columnas no visibles se ignoran en servidor. |
| F-08 | **Conteos** ("Personajes (14)") que revelan existencia | Conteos siempre con RLS. |
| F-09 | **Realtime** enviando filas ocultas | `postgres_changes` respeta RLS; los avisos no llevan datos (principio 4): `roll_events` solo dice "hay una tirada nueva en la partida X" y cada uno vuelve a pedir `get_roll_log`. |
| F-10 | **Archivos** accesibles por URL | §6. |
| F-11 | **Historial/papelera** con contenido oculto | Papelera solo para GM. |
| F-12 | **Niebla de guerra** retirable con DevTools | **Riesgo aceptado** (S-05): niebla solo visual. Lo que **sí** se blinda: la máscara de otra partida nunca llega a un jugador (RLS de `map_fog` y elección de una sola fila en el servidor; §3.6) y los avisos no llevan datos. Los pines tapados dejan de dibujarse pero su posición viaja al navegador (aceptado). |
| F-13 | **Metadatos** (`updated_at`, `position`, IDs secuenciales) | UUIDs aleatorios; no exponer `updated_at` de objetos padres ocultos. |
| F-14 | **Plantillas** con contenido secreto | Tabla `templates` solo GM. De qué plantilla salió una página (`pages.template_id`) no se lee por la API, y cuál es la habitual de una colección (`collections.default_template_id`) la lee solo el GM, con `get_default_template_id`. El borrador de una plantilla es una página interna solo del GM: para los demás su dirección no existe. Los datos que se suman a páginas ya creadas nacen solo GM, aunque la página esté revelada. |
| F-15 | **Tirada oculta del GM** en el roll log | `get_roll_log` la devuelve a los jugadores sin etiqueta, fórmula, modificadores ni dados ("El GM tiró en secreto", D-03); las privadas de otro jugador no llegan (D-04). Canario: la tirada secreta del seed lleva `CANARIO-`. |
| F-16 | **Vista previa al hover** de una mención | Misma consulta con RLS que la página. |
| F-17 | **`<title>` / metadatos** de la página | Generados en Server Components con el cliente del usuario (RLS). `noindex`. |
| F-18 | **Caché** de Next.js compartida entre usuarios | Prohibido cachear datos de mundo entre usuarios (ver CODESTYLE). |
| F-19 | Mapas: **pin** hacia página oculta | El pin se muestra como `???` sin enlace ni preview (❓ S-06). |
| F-20 | Mensajes de **error** que revelan existencia | Siempre "no encontrado" (404) a quien no tiene acceso. |
| F-21 | Arrays `visible_to` que revelan **qué otros personajes/partidas** conocen un secreto | El jugador solo recibe `known_by_active` (§3.8). |
| F-22 | Árbol con `parent_id` real que revela **carpetas ocultas** | El servidor envía `visible_parent_id` (§4). La columna `pages.parent_id` no se lee por la API (`20261231243000`): el GM la consulta con `gm_page_parent` y `gm_child_pages`, y la última posición de una carpeta sale de `last_page_position`. Test `page_parent_hidden.test.sql`. |
| F-23 | Archivo accesible tras ocultar el objeto | URLs firmadas caducan (≤ 1 h); margen aceptado. |
| F-24 | **Otras partidas** | No son secretas (W-06): se ven nombres, jugadores y sesiones. Las notas/resúmenes de partida nacen ocultos como todo. Roll log y niebla filtrados por `my_playthrough_ids()` (§3.6). |
| F-25 | **Ficha copiada** que arrastra notas o secretos de la partida original | `create_participation_sheet` (al copiar) re-mapea las audiencias: "participación origen" → "participación destino"; lo revelado a la **partida origen** pasa a `gm` (oculto) para que el GM decida. La lista "Revisar al copiar" queda pendiente. Test `player_sheets.test.sql`. |
| F-26 | Contenido de una **expansión** apareciendo en partidas sin ella (árbol, búsqueda, colecciones, plantillas, propiedades de ficha) | Visibilidad efectiva intersectada con las partidas activas (§3.9); las plantillas y propiedades se consultan con la misma regla. |
| F-27 | **Auditoría** con valores antiguos de secretos | Solo GM; historial del jugador filtrado (§5.2). |
| F-28 | **Solicitud** que devuelve el título de una página `???` | La respuesta solo lleva estado y mensaje (§5.3). |
| F-29 | **Token de IA** robado | Hash, caducidad, revocación, scopes mínimos; el agente nunca supera los permisos de su usuario. |
| F-30 | **Respaldos** con todos los secretos | Cifrados con contraseña del GM, en repositorio privado (STRUCTURE ADR-010). |
| F-31 | **Notificación** que menciona algo oculto | El texto se arma con datos visibles para el destinatario (NOTIF-04). |
| F-32 | **Mazmorras**: datos del GM (salas, notas, pines) y el `dungeon_id` del bloque | Las tablas son solo del GM (RLS); un jugador solo recibe lo que devuelven `get_player_dungeon` y `list_player_dungeons` (lo revelado a su partida) y las demás pantallas dan 404. El bloque «Mazmorra» solo lo inserta el GM y a un jugador le dice «Mazmorra no disponible» sin traer ningún dato; el único dato que viaja con la página es el uuid de la mazmorra (aceptado). Canario `CANARIO-mazmorra`. §3.10. |
| F-33 | **Simulador de combate**: la pantalla y la configuración del sistema | Solo el GM: 404 en la pantalla (también con «Ver como…» o con el sistema en «Ninguno») y sin entrada en el menú; `set_world_combat_settings` rechaza a cualquiera que no sea el GM. No guarda nada en fichas ni en el Registro de tiradas. §3.11. |
| F-34 | **Luna secreta** de un calendario | Tabla aparte con RLS por fila; `get_calendars` la omite para quien no actúa como GM. Canario: la luna secreta del seed lleva `CANARIO-`. |
| F-35 | **Capas de NPC y notas de jugador** | Una capa de partida nunca llega a otra mesa (alcance en la visibilidad efectiva); las notas solo a su autor, a quienes las reciben y al GM; `visible_to` nunca viaja al jugador; sin contadores. Canario: `CANARIO-capa-arena` del seed. §3.13. |
| F-36 | **Bestiario**: nombres y números de lo que los jugadores van a enfrentar | Tablas solo del GM (RLS), 404 igual a la de una dirección inventada, sin tarjeta en «Mundo» y sin contadores. Canario: `CANARIO-bestiario-…` del seed. §3.14. |
| F-37 | **Combate en vivo**: enemigos ocultos, su vida, sus tiradas y sus estados | El recorte se hace en el servidor, antes de guardar (`playerView`): cada jugador lee solo la fila de su personaje. Si actúa un oculto, esa fila no cambia ni avisa, y la respuesta a lo que manda es siempre la misma. Límites aceptados en §3.15. |
| F-38 | **Lo guardado en el dispositivo** para usar sin internet: mi ficha, mi diario y secciones de la wiki (T4 y T6a) | Apagado por defecto. **El GM** (desde el 2026-12-24, pedido de Tamara) guarda secciones de su wiki y las fichas de los personajes de su mundo, solo para leer: incluye lo oculto, marcado como «No lo ven todos los jugadores», y la pantalla se lo avisa. Un jugador nunca recibe esa marca. Todo se arma con la sesión de quien pregunta y pasa solo lo que se dibuja, sin ids de mapas, mazmorras ni páginas mencionadas. Desde la T6e, las páginas de la wiki llevan el id de las imágenes que esa persona ve, que se guardan solo si prende «Con imágenes»; al dejar de ver una página se borran con ella, y una oculta no se cuenta en el tamaño. **Wiki** (`src/lib/offline/reading-copy.ts`): oculta, inexistente, borrada, ficha, diario o carpeta responden lo mismo, y una sección oculta responde como una inventada; una página visible dentro de algo oculto se ofrece como una más de arriba, sin nombrar lo que tiene encima (T6e); lo que no se ve no se lista, no se cuenta y no suma en el tamaño. **Ficha** (`src/lib/offline/sheet-copy.ts`): solo la propia; no viajan los campos ocultos, la papelera, los envíos ni de dónde viene un efecto, así que uno oculto no se distingue de otro; desde la T6e lleva también la portada, las imágenes de sus objetos y habilidades y el tema del mundo, leídos con la misma sesión. **Diario:** solo el propio, no lo que otros compartieron. Las versiones salen de la copia ya filtrada: no se mueven si cambia algo oculto que no afecta lo que se ve. Se borra al apagar cada interruptor, al cerrar sesión, al cambiar de cuenta, al perder el acceso y a los 7 días sin comprobarse. **Con internet,** la copia se muestra al instante mientras llega la página de verdad (`src/lib/offline/quick.ts`), con las mismas reglas: de esta cuenta, con la sesión abierta y sin vencer; nunca con «Ver como…», porque es lo que ve el GM. **Límites aceptados:** ocultar algo no lo borra de un celular sin conexión hasta esos 7 días; quien lo tenía guardado puede verlo un momento, hasta que llega la respuesta; y las copias no van cifradas, tampoco los secretos del GM. `e2e/offline.spec.ts`, `sheet-copy.test.ts` y §6. |
| F-39 | **Lo escrito en el diario sin internet** y todavía sin enviar (T6b) | Se guarda sin cifrar en el dispositivo, solo para la cuenta que lo escribió. No vence y no se borra solo: al cerrar sesión se avisa cuántas cosas quedan y se pueden borrar. Sin sesión, o con otra cuenta, no se muestran ni se cuentan. Si la persona pierde el acceso, el servidor no lo acepta y el texto queda para copiarlo. **Al llegar** (`receive_journal_send`): solo en las secciones vivas del diario propio; un personaje ajeno y uno que no existe responden igual, y un capítulo o párrafo ajeno se trata como si no existiera. Todo lo agregado nace privado, aunque el capítulo esté compartido; cambiar un párrafo compartido lo cambia para quienes ya lo leían, salvo que en la web haya cambiado el texto o con quién se comparte: ahí queda aparte y privado. **Límite aceptado:** quien tenga el dispositivo desbloqueado y sepa abrir los datos del navegador puede leerlo. `journal_sends.test.sql`, `send.test.ts` y `e2e/offline-journal.spec.ts`. |
| F-40 | **Los cambios de la ficha hechos sin internet** (T6c) | En el dispositivo, igual que F-39: sin cifrar, solo de la cuenta que los hizo, no vencen, y al cerrar sesión se avisa y se pueden borrar. No se envían solos: el jugador ve la lista y la confirma. **Al llegar** (`receive_sheet_sends`): solo en la ficha de su personaje (el GM, «Ver como…», un compañero y una ficha que no existe reciben el mismo rechazo), y cada cambio pasa por la función de siempre. Uno que no se puede aplicar responde siempre `failed`, sin motivo: un campo que el GM ocultó, archivó o borró, uno ajeno y uno que no existe son iguales, y se comprueba **antes** de comparar con lo que se vio, así que tampoco se puede averiguar si un valor oculto cambió. La copia de la ficha lleva ahora los ids de sus campos y objetos, que el jugador ya recibe en la web; un objeto en un espacio que no ve, o una habilidad con un costo que no ve, solo dice que eso se cambia con internet, sea porque está oculto o porque ya no existe. `sheet_sends.test.sql`, `sheet-changes.test.ts`, `sync.test.ts` y `e2e/offline-sheet.spec.ts`. |
| F-41 | **Las tiradas hechas sin internet** (T6d) | En el dispositivo, igual que F-39: sin cifrar, solo de la cuenta que las hizo, no vencen, y al cerrar sesión se avisa y se pueden borrar. Se envían solas. **Al llegar** (`receive_offline_roll`): solo con el personaje propio (uno ajeno y uno que no existe responden igual) y si sigue siendo del mundo. Conserva quién la ve: una privada llega solo a quien la tiró y al GM, y **no** deja el aviso «hay una tirada nueva», que recibe toda la partida. Un jugador no puede mandar una secreta de GM: queda privada. La que no se acepta dice siempre lo mismo. **Límite aceptado:** quien sepa programar puede inventar un resultado posible; por eso la marca «Sin conexión» la pone la base y la ven todos. `offline_rolls.test.sql`, `rolls.test.ts` y `e2e/offline-dice.spec.ts`. |
| F-42 | **Notas secretas del GM sobre una ficha** | Tabla sin acceso directo; a quien no es GM las funciones le responden igual haya o no notas (ni texto, ni título, ni contador, ni un error distinto). Escribirlas no avisa en vivo, no abre sesión y no toca la ficha ni su página. La IA del GM no las recibe. Canario: `CANARIO-8c3e5d17` en el título y el texto. |
| F-43 | **Referencias a algo oculto** en filas que sí se ven | `game_sessions.summary_page_id` y `sheet_items.catalog_item_id` no se leen por la API (`20261231237000`). Los resúmenes llegan por `get_session_summaries` e `is_session_summary`, que a quien no puede abrir uno le responden igual que si no existiera. En esas dos tablas el permiso es por columna: una nueva necesita su `grant select`. |

---

## 8. "Ver como…" (GM)

- El GM activa "Ver como Lyra · Los Lobos" (una participación) o "Ver como Ana" (un jugador) en la barra superior.
- El cliente envía la cabecera `x-view-as-participation: <id>` o `x-view-as-player: <id>` en las peticiones a Supabase.
- Las funciones de §3.4 leen `current_setting('request.headers')`: si la cabecera está presente **y** el usuario es GM de ese mundo, devuelven *no GM* y las participaciones simuladas (con su participación activa).
- Solo puede **reducir** privilegios, nunca ampliarlos. En modo "ver como" las escrituras están deshabilitadas (UI + RLS).
- Las pantallas de mazmorras (etapa 1) no existen para un jugador, así que con «Ver como…» el GM recibe 404 en ellas y no se le muestra la entrada del menú (§3.10).
- El simulador de combate tampoco existe para un jugador: con «Ver como…» el GM recibe 404 en `/simulador` y no ve su entrada del menú (§3.11). El bestiario, igual (§3.14).

---

## 9. Pruebas obligatorias

### 9.1 pgTAP (`supabase/tests/rls_*.test.sql`)

Seed: mundo *Eldoria*, campaña *La guerra del norte* con partidas *Los Lobos* (Ana como Lyra, Bruno como Tork) y *Solo de Ana* (Ana como Lyra); campaña *El desierto* con partida *Arena* (Bruno como Kael). Usuarios: `gm`, `ana`, `bruno`, `intruso`.

Para **cada** tabla ocultable, casos mínimos:

- `all` → todos los miembros del mundo ven; `intruso` no.
- `gm` → solo `gm`.
- `custom[Los Lobos]` → `ana` y `bruno` ven; con "Lyra · Solo de Ana" activa, `ana` lo ve con `known_by_active = false`.
- `custom[Lyra · Los Lobos]` → `ana` sí, `bruno` no.
- `custom[personaje Lyra]` → `ana` lo ve con `known_by_active = true` en ambas partidas.
- `custom[campaña La guerra del norte]` → `ana` y `bruno` (Tork) sí; una participación nueva en esa campaña lo ve sin que el GM haga nada.
- Bloque hijo `all` dentro de un panel `gm` → solo `gm`.
- Página `all` dentro de carpeta `gm` → `ana` la ve, con `visible_parent_id` = ancestro visible y breadcrumb `???`.
- Sesiones de *Arena* → `ana` las ve; tiradas y niebla de *Arena* → no.
- Entrada de diario pública de Tork (*Los Lobos*) → `ana` la ve; con "Lyra · Solo de Ana" activa, con `known_by_active = false` (PERM-10).
- Página de la expansión *Magia oscura* (`all`), activa solo en *Los Lobos* → `ana` y `bruno` la ven; con "Kael · Arena" activo, `bruno` la ve con `known_by_active = false`; un jugador que solo juega en *Arena* no la ve.
- `ana` edita la página de identidad de Lyra → ok; la de Tork → error (W-08).
- `ana` intenta crear/editar una página del mundo → error (R-04). `ana` intenta `UPDATE visibility` → error.
- `ana` intenta `DELETE` de un bloque oculto → 0 filas.
- "Ver como Lyra · Los Lobos" desde `gm` → mismo resultado que `ana` con esa participación activa.

### 9.2 Test canario e2e (Playwright)
1. El seed incluye textos `CANARIO-<uuid>` en: bloque oculto, propiedad oculta, columna oculta, título de página oculta, diario privado, tirada oculta, nombre de archivo oculto, tirada de una partida ajena, contenido de una expansión no activa en ninguna partida del usuario. F6: bloque privado dentro de una entrada pública de otro jugador (y su backlink), solicitud de otro jugador, mención a un bloque oculto (`???`), y el título de la página oculta de una solicitud desde un `???` y de un aviso de "nueva información" que ya no se ve.
2. Se navega por toda la app como `ana` (árbol, páginas, búsqueda con el término, grafo, colecciones, mapas, timeline, roll log, cambio de participación activa).
3. Se interceptan **todas** las respuestas de red y el HTML; el test falla si aparece cualquier `CANARIO-`.

4. **DoD v1.0** (F6.7): una noche de partida con tres navegadores (GM, Ana, Bruno): página nueva con un secreto, sesión, diario con un párrafo privado, solicitud, campana y revelación solo a Lyra. Se vigila que Bruno no reciba nunca el secreto, lo privado del diario ni la solicitud de Ana.

5. **F7 (temas):** la imagen falsa `e1d00000-0000-4000-8000-000000000f77` es el ícono de la página oculta «El traidor»: Ana y Bruno recorren páginas, búsqueda y catálogo, y nunca reciben su id ni pueden pedir `/w/eldoria/imagen/<id>` (404); el GM sí la recibe (control).

6. **F9a (editor de imágenes):** `CANARIO-anotacion-oculta` es el texto de una anotación en una fila de `image_edits` sembrada (resultado `…f97`, original `…f96`, forma `…f98`), y hay un bloque `image` oculto del GM (`…b91`, pie `CANARIO-imagen-oculta`) en una página de PNJ. Ana y Bruno recorren esa página y la lista de mapas con `watchLeaks` sobre el texto, el id del bloque y los dos archivos, y abren la dirección del editor: nunca aparece nada y ven «Página no encontrada»; el GM sí recibe el pie oculto (control). Los archivos de la semilla no existen en Storage, así que el editor tampoco los abre para el GM: que la tabla `image_edits` no se lee desde un jugador lo prueba pgTAP.

7. **F9b (niebla de guerra):** la semilla trae una niebla de la partida *Arena* en el mapa visible (`…e93`) cuya máscara empieza con el base64 de `CANARIO-niebla-de-Arena` (más un byte 0 y ceros hasta el tamaño exacto, con tres bits revelados para que Bruno siga viendo los pines del mapa). Ana (Lyra · Los Lobos) abre el mapa con `watchLeaks` sobre el texto, su base64 y `page.content()`: **nunca** aparece y no ve capa de niebla; Bruno jugando como «Kael · Arena» sí la recibe (control: el detector funciona) y después se restaura su participación sembrada. El GM sin partida en curso solo ve un mensaje.

8. **F10a (grafo):** no hizo falta sembrar nada nuevo; el grafo usa los enlaces del mundo demo y cada caso del canario es una arista que Ana y Bruno nunca deben recibir (el mapa está comentado en `supabase/seed.sql`): la mención de la Capitana Vesna hacia «El traidor CANARIO-b27d90e5-oculta» (destino oculto), la relación del Bestiario hacia «Oasis de Sal CANARIO-5d1f0c2e-arena» (solo Arena), la mención en un bloque del GM entre dos páginas visibles (`CANARIO-7e2c94b1-backlink`), y los nodos que no existen para Ana (la carpeta `CANARIO-1c9e44b0-carpeta`, la papelera `CANARIO-f40a6c13-papelera`, el `CANARIO-7b5d2c90-bestiario` y el diario de Tork). El test principal del canario y `e2e/graph.spec.ts` abren el grafo (lienzo y lista) y el panel «Conexiones» y exigen que no aparezca nada con `CANARIO-`, tampoco con «Ver como…»; el GM sí lo ve (control). Que `anon` y los no miembros no puedan llamar a `get_graph`, que un jugador no use una participación ajena y cada caso de visibilidad (papelera, expansión inactiva, `item`, `ability`, diario, bloque oculto, valor o columna oculta, camino por una página oculta, tope) lo prueba `supabase/tests/graph.test.sql` (76 pruebas).

   **F10b:** el seed sí agrega datos: dos conexiones manuales `gm` (`CANARIO-conexion-oculta`, entre dos páginas visibles, y `CANARIO-conexion-huerfana`, hacia «Nodo solo-conexion», que para Ana y Bruno queda fuera del grafo), una revelada a todos («Aliados») y dos posiciones fijas. El canario y `e2e/graph.spec.ts` exigen que ni Ana ni Bruno reciban las ocultas. Los permisos de cada función los prueban `graph_manual.test.sql` y `graph_positions.test.sql`.

9. **Bestiario:** el seed trae una pieza y una combinación del GM con `CANARIO-bestiario-…`. `e2e/bestiary.spec.ts` recorre el mundo como Ana con `watchLeaks` (también sobre una especie que el GM acaba de crear) y comprueba que `/bestiario` se ve igual que una página que no existe, también para el GM con «Ver como…».

9. **Combate en vivo:** `e2e/live-combat.spec.ts` juega una pelea con el GM y Ana a la vez. Ana nunca recibe el nombre de un enemigo oculto (ni cuando es su turno) ni la vida de uno visible; con la misma búsqueda, al GM sí le aparece (control).

9. **Mazmorras (etapa 1):** el seed trae la mazmorra `CANARIO-mazmorra` (`e1d00000-0000-4000-8000-000000000d90`, piso `…d91`, salas `…d92` y `…d93`, puerta secreta `…d94`, pin `…d95`) cuyo nombre, el nombre de una sala (`Sala CANARIO-mazmorra`), sus notas del GM (`Notas del GM: CANARIO-mazmorra`) y la etiqueta de un pin (`Pin CANARIO-mazmorra`) llevan el marcador. Ana y Bruno visitan `/w/eldoria/mazmorras` y la dirección de esa mazmorra: ven «Página no encontrada» y ninguna respuesta de red ni el HTML contiene `CANARIO-mazmorra` (además, un e2e comprueba que Ana no tiene la entrada «Mazmorras» en el menú); el GM sí abre la mazmorra (control: el detector funciona). Que ninguna tabla se lee ni se escribe desde un jugador, y que un jugador no inserta el bloque `dungeon_embed`, lo prueban `supabase/tests/dungeons.test.sql` (98 pruebas) y `dungeon_embed_blocks.test.sql` (11). **Etapa 2a:** el seed revela por partida («Los Lobos», la de Ana) la sala `…d92`, deja sin revelar la sala `…d93` (su nombre, texto para leer, descripción y notas llevan `CANARIO-mazmorra-oculta`; su pin `…d96` está marcado «Visible para jugadores» y aun así no debe llegar) y le agrega a `…d92` un texto para leer (`CANARIO-mazmorra-revelada`); las tablas de estado son solo del GM, así que lo que Ana y Bruno reciben **no cambió** (404 y sin el marcador; lo vigila `e2e/dungeons-play.spec.ts` además del canario). `supabase/tests/dungeon_play_state.test.sql` (121 pruebas) prueba que ningún jugador lee ni escribe el estado. **Etapa 3 (la vista de jugadores):** Ana y Bruno (Tork, de «Los Lobos») **sí** ven ahora la «Cripta de prueba» recortada a lo revelado (Entrada, Pasillo, el pincel «Mostrar» y las fichas de Lyra y Tork), pero el seed lleva `CANARIO-mazmorra…` en todo lo que no se les entrega: la descripción de la Cripta, las notas del GM de sus salas (también las reveladas), la descripción y el texto de las salas ocultas y las notas de sus pines. Para que la mazmorra `CANARIO-mazmorra` siga siendo invisible, el seed **ya no la revela ni le pone grupo** en «Los Lobos» (antes tenía revelada la sala `…d92`): para los jugadores no existe (no está en su lista y su dirección da 404). El canario (`e2e/canary.spec.ts`), `e2e/dungeons.spec.ts`, `dungeons-play.spec.ts` y `dungeons-fog.spec.ts` comprueban que Ana y Bruno ven la Cripta recortada y que `CANARIO-mazmorra` no aparece en el HTML ni en ninguna respuesta; `e2e/dungeons-player.spec.ts` lo comprueba también durante los cambios en vivo y que Bruno jugando a Kael (partida «Arena») no ve nada. `supabase/tests/dungeon_player_view.test.sql` prueba la vista en la base con datos propios. **Etapa 2b:** el seed agrega una ficha **suelta** («Ficha CANARIO-mazmorra», `…d99`) en esa mazmorra: como el resto de ella, no puede llegarle a ningún jugador (la vigilan el canario y `e2e/dungeons-fog.spec.ts`: Ana recibe 404 y ninguna respuesta contiene `CANARIO-mazmorra`). La niebla pintada y las fichas de «Los Lobos» en la «Cripta de prueba» tampoco cambian lo que reciben Ana y Bruno; `supabase/tests/dungeon_fog_tokens.test.sql` (158 pruebas) prueba que ningún jugador lee ni escribe `dungeon_fog` ni `dungeon_tokens`.
10. **F11a (calendarios):** el seed trae el «Calendario de Eldoria» con la luna secreta «Ira CANARIO-…». Ana abre el calendario y el detalle de un día y no recibe ese texto en ninguna respuesta; Bruno tampoco; el GM sí (control). `/ajustes/calendarios` da 404 a un jugador.

11. **F11b (línea de tiempo):** el seed trae «Historia de Eldoria» con un evento oculto y su carril («CANARIO-3d7a9c52-…») y un evento visible enlazado a una página oculta. Ana (en Línea, Lista y el detalle) y Bruno no reciben el marcador en ninguna respuesta; el GM sí (control). `e2e/timeline.spec.ts` lo comprueba además con eventos creados en el momento.

12. **F11c (partidas):** el seed marca el inicio de «La guerra del norte» (día 432360), el «hoy» de «Los Lobos» y agrega tres eventos de partida (Los Lobos, Solo de Ana y **Arena**). Ana juega en las dos primeras y **no** en Arena, así que no puede recibir: el evento `CANARIO-7e5b1a94-arena` (visible para «todos» a propósito: lo esconde el alcance, no la visibilidad), el inicio de «El desierto» (día `440137`) ni el «hoy» de Arena (día `450211`), ni en la línea, ni en «En tu partida…» de «Puerto Niebla» (que el evento de Arena también enlaza). El GM sí los ve (control). `e2e/timeline-playthroughs.spec.ts` lo comprueba además con un evento creado en el momento y con Bruno (que no juega «Solo de Ana»).
13. **F11d (misiones):** el seed agrega tres misiones en «La guerra del norte»: «Escoltar a la Capitana Vesna» (en curso en Los Lobos; su página oculta y sus fechas sugeridas `436611`/`436999` no pueden llegar), «Cartas para el norte» (disponible solo en «Solo de Ana»: Bruno, que juega Los Lobos, no la recibe) y **`CANARIO-9d4f2a6e-mision`**, oculta (sin fila de estado) con una página oculta (`CANARIO-3b8e6f10-pagina-oculta`, id `…71a2`) y fechas `437123`/`437456`. Ni Ana ni Bruno pueden recibir esos títulos, ids ni fechas, ni en «Misiones» ni en ninguna respuesta, y abrir las páginas ocultas por URL da 404. El GM sí los ve (control). `e2e/quests.spec.ts` lo comprueba además con una misión creada en el momento, revelada solo a «Solo de Ana», y con el pedido de información desde el «???».

14. **IA conectada (T10b):** no va en Playwright, porque la base de pruebas no tiene encendida la entrada para una IA. Lo cubre `agent_reading.test.sql` con el mismo seed: la IA de Ana y la de Bruno piden **todas** las herramientas con **todos** los ids que existen, incluidos los de otro mundo de Ana, y nunca aparece `CANARIO-`; en la del GM sí (control), y con el interruptor apagado tampoco. **Las propuestas (T10c)** las cubre `agent_proposals.test.sql`: ni la propuesta, ni su error, ni el aviso nombran algo que esa persona no ve. **Las del GM (T10d)**, `agent_wiki_proposals.test.sql`: Ana y Bruno no reciben nada de ellas, ni antes ni después de aprobarlas, y con los secretos apagados la IA del GM no distingue lo oculto de lo inexistente.

Este test corre en CI en cada PR.
