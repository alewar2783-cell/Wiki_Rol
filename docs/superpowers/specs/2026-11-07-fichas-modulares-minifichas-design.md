# Fichas modulares — Parte 5: Mini-fichas

Fecha: 2026-11-07. Estado: aprobada e implementada.

## Objetivo

Que una partida pueda llevar, además de los personajes, **fichas compactas** para sus invocaciones y espíritus, compañeros
y familiares, objetos con estadísticas propias y aliados o secuaces. Una mini-ficha tiene lo mismo que una ficha de personaje
(vida y recursos, stats con fórmulas, tiradas, estados, habilidades con **Usar**, efectos y temporales, inventario, retrato y
notas), pero **existe por sí sola** y se asigna a un personaje. Como en las partes anteriores, es para **llevar el control**
durante la partida, sobre todo desde el celular.

## Decisiones tomadas

- **Casos de uso:** invocaciones y espíritus, compañeros y familiares, objetos con stats propias, aliados y secuaces. Por eso
  la mini-ficha no es un tipo fijo: se arma con un molde.
- **Una mini-ficha es una ficha más.** Se generaliza `character_sheets` con un tipo (`character`, `mini` o `model`) en lugar de
  duplicar tablas. Campos, módulos, objetos, efectos, habilidades, tiradas y avisos de las partes 1 a 4 sirven sin cambios de
  fondo. Los personajes no cambian.
- **Vive en la partida.** Cada partida tiene las suyas, con su vida y su estado. El mundo guarda un **catálogo de modelos**
  opcional, del que se sacan copias independientes a cualquier partida.
- **Moldes de mini-ficha:** varios por mundo, con el mismo editor de Ajustes que el molde de personaje. Vienen cuatro de
  fábrica: **Invocación**, **Compañero**, **Objeto vivo** y **Aliado**. Al crear una mini-ficha se elige el molde.
- **Dueño:** una mini-ficha está **sin asignar** (solo la ve el GM) o asignada a **un** personaje de su partida. Un personaje
  puede tener muchas. El jugador crea las suyas ya asignadas a su personaje y puede **soltarlas** o despedirlas; **asignar y
  reasignar es del GM**.
- **Quién ve qué:** igual que una ficha de personaje. Su dueño la ve entera (menos los campos que el GM oculta), un compañero
  de grupo ve solo los **módulos públicos**, y **solo el GM** decide qué es público y qué se oculta.
- **Pantalla:** en la ficha del personaje, una pestaña **Mini-fichas** con tarjetas. Cada una se abre en **su propia
  pantalla**, con el aspecto de una ficha. Una estrella la deja **fijada en la barra superior** de la ficha.
- **Fórmulas:** cada mini-ficha tiene sus números. **No** pueden leer los del dueño (`@dueño.nivel` queda para más adelante).
- **Duración:** una mini-ficha se despide **a mano** y, si quien la crea lo elige, tiene una duración **en rondas** o **hasta
  descansar**. Despedir la **archiva** (se puede traer de vuelta); **Borrar** es un paso aparte, definitivo y pide confirmar.
- **Catálogo:** el GM decide qué modelos ven los jugadores. Un jugador **invoca** un modelo público y recibe una copia
  independiente asignada a su personaje; el GM puede sacar cualquiera y asignarla. Desde una mini-ficha, el GM puede **Guardar
  como modelo**.
- **Límites** (los pone esta spec): 40 mini-fichas vivas por partida, 20 por personaje y 100 modelos por mundo.

**Fuera de esta parte:** fórmulas que leen números del dueño, varios dueños a la vez, dar objetos entre un personaje y una
mini-ficha, mini-fichas dentro de mini-fichas, y deshacer un borrado.

## Modelo de datos

### `character_sheets` (cambia)

| Columna | Qué guarda |
|---|---|
| `kind` | `character` (hoy, por defecto), `mini` o `model` |
| `playthrough_id` | La partida de la ficha. Se rellena en las existentes desde su participación. Nulo solo en `model` |
| `participation_id` | Pasa a ser **nulo**: solo los personajes la tienen (y sigue siendo única). Check: `character` ⇔ tiene participación |
| `owner_participation_id` | Quién la maneja. En un `character` es su propia participación; en una `mini`, la asignada o nulo si está suelta; en un `model`, nulo. Al borrarse la participación, la mini-ficha queda suelta |
| `name`, `portrait_asset_id` | Nombre (1 a 80 letras) y retrato de una `mini` o `model`. Un personaje sigue leyendo los suyos de `characters` |
| `duration_kind`, `rounds_left` | Duración opcional: `rounds` o `rest`, y las rondas que quedan |
| `starred`, `position` | Fijada en la barra superior y orden de las tarjetas |
| `dismissed_at` | Despedida (archivada). Nulo si está viva |
| `is_public` | Solo en un `model`: lo ven e invocan los jugadores |
| `source_model_id` | De qué modelo salió, solo como referencia (sin llave que borre) |

`page_id` (la página de notas) se conserva: la de una `mini` vive en la carpeta oculta `Fichas · <partida>`, y la de un `model`
en una carpeta oculta del mundo, solo para el GM.

### `sheet_templates` (cambia)

Suma `kind` (`character` o `mini`). El molde predeterminado del mundo (`worlds.default_sheet_template_id`) sigue siendo solo de
personaje. Los cuatro moldes de fábrica de mini-ficha (`preset`: `mini_invocacion`, `mini_companero`, `mini_objeto`,
`mini_aliado`) los crea el trigger de un mundo nuevo y una migración para los existentes. Sus definiciones salen de una función
SQL, como las demás, y las valida el mismo esquema de Zod.

### Módulo `minifichas`

Los moldes de personaje suman un módulo `minifichas` (`group: "minifichas"`, sin campos) igual que `objetos` y `habilidades`:
el GM lo prende o apaga y decide si el grupo ve la lista. D&D Simplificado y Rolleandou lo traen; los moldes que ya existían lo
reciben con la misma mezcla que las habilidades, y las fichas **no cambian hasta que el GM aplique el molde**, con la vista
previa de siempre. Los moldes `mini` no lo llevan (sin mini-fichas dentro de mini-fichas).

## Permisos

Todo se hace cumplir en PostgreSQL. `sheet_viewer` devuelve:

| Ficha | Quien mira | Resultado |
|---|---|---|
| `character` | como hoy | `gm`, `owner`, `mate` o nada |
| `mini` | GM del mundo | `gm` |
| `mini` | dueño (`owner_participation_id` entre las suyas) | `owner` |
| `mini` | otra persona de la misma partida | `mate`, con módulos públicos |
| `mini` | sin dueño: cualquiera que no sea GM | nada |
| `mini` | despedida | solo `gm` y `owner`, solo lectura salvo **Traer de vuelta** |
| `model` | GM | `gm` |
| `model` | otras personas | nada (los públicos solo se leen con `get_world_minis`) |

| Acción | Jugador dueño | Compañero | GM |
|---|---|---|---|
| Crear (desde molde o modelo) | Sí, asignada a su personaje | No | Sí, suelta o asignada |
| Editar números, recursos, estados, objetos, habilidades, notas | Sí | No | Sí |
| Soltar, despedir, traer de vuelta, fijar con estrella, poner duración | Sí | No | Sí |
| Borrar | Sí, la suya | No | Sí |
| Asignar o reasignar a otro personaje | No | No | Sí |
| Módulos públicos, ocultar campos o habilidades | No | No | Sí |
| Modelos | Ve e invoca los públicos | Igual | Crea, edita, publica, borra |

Reglas que cuidan los casos raros: un personaje solo puede recibir una mini-ficha de **su misma partida**; al reasignar o
soltar, el dueño anterior **pierde el acceso al instante** y la mini-ficha conserva sus objetos y efectos; un objeto o una
habilidad oculta de un modelo no llega al jugador que lo invoca; **nunca** se lee `model` ni una `mini` suelta fuera de las
funciones que filtran por quien mira.

## Funciones que cambian

Hoy dependen de «el personaje de esta ficha». Pasan a usar `playthrough_id` y `owner_participation_id`, y para el nombre en los
avisos, el de la mini-ficha:

`sheet_viewer`, `get_sheet`, `sheet_touch_session`, `build_participation_sheet`, las comprobaciones de página
(`is_my_sheet_page`, `is_my_item_page`, `is_my_ability_page`, `ensure_item_page`, `ensure_ability_page`), `take_catalog_item`,
`take_world_ability`, `set_sheet_ability_hidden`, `use_sheet_ability`, `undo_sheet_ability_use`, la tirada y el registro, y
`advance_sheet_round` y `rest_sheet`. `send_sheet_item` rechaza las mini-fichas (Dar queda entre personajes) y
`set_character_portrait` sigue siendo solo de personajes. La lista exacta sale de recorrer las migraciones al armar el plan.

## Funciones nuevas

- `create_mini_sheet(partida, molde o modelo, nombre, dueño)`: valida límites, permisos y partida; crea módulos y campos desde
  el molde (o la copia desde el modelo) y su página de notas.
- `assign_mini_sheet`, `release_mini_sheet`, `dismiss_mini_sheet`, `restore_mini_sheet`, `delete_mini_sheet`.
- `update_mini_sheet` (nombre, duración, estrella), `set_mini_portrait`.
- `get_owned_minis` y `get_playthrough_minis`: las tarjetas (nombre, retrato, molde, primer recurso, estados prendidos,
  duración, dueño para el GM), ya filtradas por quien mira.
- Catálogo: `create_world_mini`, `set_world_mini_public`, `delete_world_mini`, `get_world_minis`, `take_world_mini` (copia
  completa) y `save_mini_as_model`.

## Rondas, descansos y duración

- **Pasó una ronda** en la ficha de un personaje avanza **también a sus mini-fichas vivas**: bajan sus efectos temporales,
  recuperan los usos que se recuperan por ronda y descuentan su duración. Una mini-ficha que llega a 0 rondas se **despide
  sola** y el aviso dice «Terminó: Lobo». **Descansé** hace lo mismo con los efectos «hasta descansar», los usos «al descansar»
  y las mini-fichas «hasta descansar». El resultado de ambas acciones suma las mini-fichas terminadas.
- Una mini-ficha suelta, o la propia pantalla de una mini-ficha, tiene sus botones **Pasó una ronda** y **Descansé**, que solo
  la afectan a ella.

## Tiradas y avisos

Las tiradas usan los números de la mini-ficha y el registro dice **«Lobo (de Lyra) tiró…»**; si está suelta, solo «Lobo tiró…».
**Usar** gasta los recursos y objetos de la mini-ficha y avisa «Lobo usó Mordisco». Un aviso de una mini-ficha oculta o de «solo
GM» sigue las reglas de la parte 4. Las notas de la mini-ficha son una página de bloques oculta como la de los personajes: no
aparece en la wiki, las búsquedas ni los backlinks.

## Pantallas

- **Pestaña Mini-fichas** (en la ficha del personaje, si el módulo está prendido): tarjetas con retrato, nombre, la barra del
  primer recurso del molde y los estados prendidos; la estrella; **Nueva mini-ficha** (elegir molde), **Invocar del catálogo** y
  **Despedidas** (con **Traer de vuelta**). Un compañero con el módulo público ve solo las tarjetas con lo público.
- **Barra superior:** las mini-fichas con estrella aparecen como tarjetas chicas, como Habilidades favoritas.
- **Pantalla de la mini-ficha:** `/w/<mundo>/fichas/<id>`, la misma pantalla de ficha (HUD, Stats, Inventario, Habilidades,
  Notas). Arriba, «Volver a la ficha de Lyra», el nombre editable, **Despedir**, la duración y, solo para el GM, **Asignar a…**.
- **Fichas (GM):** una sección «Mini-fichas de la partida», con las asignadas y las sueltas, y **Nueva mini-ficha**.
- **Catálogo → Mini-fichas:** lista de modelos; el GM los abre con la pantalla completa de ficha, marca cuáles ven los
  jugadores y borra; los jugadores ven los públicos con **Invocar**.
- **Ajustes → Moldes:** el editor de moldes lista los de personaje y los de mini-ficha por separado.

## Riesgos y cómo se cubren

1. **Romper las fichas de personaje:** se fijan con pruebas antes de tocar (las 1.390 de la base y las e2e deben seguir en
   verde) y cada función cambiada tiene su prueba nueva.
2. **Filtraciones:** pruebas pgTAP de mini-ficha suelta, modelo no público, campo oculto, otra partida y dueño anterior tras
   reasignar; y un **canario** e2e con datos inventados (`CANARIO-…`) que recorre Ana, Bruno y el GM.
3. **Registro y avisos:** los textos usan el nombre de la mini-ficha y su dueño; hay prueba de cada combinación (suelta,
   asignada, oculta).
4. **Reasignar con cosas en juego:** objetos, efectos y habilidades se quedan con la mini-ficha y el acceso cambia de inmediato.
5. **Límites y carreras:** los límites se comprueban con la partida bloqueada; dos creaciones simultáneas no pasan de 40.

## Pruebas

pgTAP de las funciones cambiadas y nuevas (crear, asignar, soltar, despedir, duración, rondas y descansos, catálogo, copia,
límites, permisos), Vitest de la lógica y las tarjetas, y e2e del recorrido: Ana invoca un lobo, lo hiere, lo usa en una
tirada y le sube un estado; el GM lo reasigna a Bruno y Ana ya no lo ve; un modelo sin publicar nunca le llega; el canario.

## Tramos de trabajo

1. **Datos:** tipo de ficha, partida y dueño, retratos, moldes `mini` y las funciones ajustadas (con las pruebas de que los
   personajes no cambian).
2. **Ciclo de vida:** crear, asignar, soltar, despedir, traer de vuelta, borrar, límites y duración.
3. **Pantallas:** tarjetas, pestaña, pantalla propia y barra superior.
4. **Juego:** rondas y descansos, tiradas y avisos de uso.
5. **Catálogo:** modelos, invocar y guardar como modelo.
6. **Cierre:** moldes de fábrica, e2e con canario, documentación y revisión final.
