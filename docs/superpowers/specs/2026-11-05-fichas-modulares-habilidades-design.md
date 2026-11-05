# Fichas modulares — Parte 4: Habilidades y magia

Fecha: 2026-11-05. Estado: aprobada e implementada.

## Objetivo

Que cada ficha lleve **sus hechizos, habilidades, pasivas y competencias**, y que gastar un costo sea un toque: **Usar**
descuenta lo que cueste, avisa a la mesa, puede dejar un efecto temporal y se puede deshacer. Como en las partes anteriores,
no es un asistente de creación de personajes: es para **llevar el control** durante la partida, sobre todo desde el celular.

**Quién las arma:** sobre todo cada jugador, con fichas únicas. El GM puede tener un **catálogo** del que se toman copias,
pero no es obligatorio.

## Decisiones tomadas

- **Qué se anota:** hechizos, habilidades activas, pasivas y rasgos, y competencias. Todas son la misma cosa con distintos
  datos; no hay tipos con lógica propia. Una competencia es una habilidad **sin costo, usos ni efectos**: el botón Usar no
  aparece.
- **Categorías:** una lista en el molde (Ajustes, una por línea, como los tipos de objeto) que cada ficha puede **ampliar** con
  las suyas. Una habilidad guarda el nombre de su categoría como texto.
- **Costos:** hasta 5 por habilidad, de dos clases: un **recurso** de la ficha (maná, energía, vida…) o una **cantidad de un
  objeto** del inventario de esa ficha. Además, **usos propios** (`3 por descanso`) que cada habilidad recupera como elija:
  con **Descansé**, con **Pasó una ronda** o a mano. No hay espacios de hechizo por nivel.
- **Usar no tira dados.** Las tiradas siguen siendo las de siempre. Usar descuenta, avisa y aplica efectos.
- **Barras en negativo:** un recurso puede marcarse **«puede quedar en negativo»**. Su mínimo es `1 − máximo`
  (−99/100; con máximo 200, −199/200). Si un uso deja una barra bajo 0 pero dentro de ese mínimo, la app pide confirmar y
  dice cuánto quedaría («Quedaría en −45/100»). Si se pasa del mínimo, o la barra no admite negativo, o falta un uso o un
  objeto, **se bloquea** y dice qué falta. El GM puede poner por mundo **«bloquear siempre que no alcance»**.
- **Efectos:** una habilidad puede tener **efectos pasivos** (renglones de la parte 3 que aplican mientras esté **Activa**) y un
  **efecto al usar** (renglones más una duración en rondas o «hasta descansar», que crea un efecto temporal).
- **Volver a usarla con el efecto activo:** cada habilidad elige un modo, por defecto **Renovar**:
  - **Renovar:** queda un solo efecto; sus rondas vuelven al máximo.
  - **Apilar:** se crea otra copia independiente, cada una con sus rondas; los efectos de las vivas se suman y cada una termina
    sola.
  - **Acumular:** sigue siendo un solo efecto, pero se suman las rondas y también los valores de sus renglones.
  - No hay tope más que los límites técnicos de siempre (9.999 rondas, valores hasta ±1.000.000, 50 temporales por ficha).
- **Deshacer:** revierte el **último uso** de la ficha (costos, usos, cantidad de objeto y efecto, incluso lo sumado en
  Acumular). El aviso del registro **no se borra**: queda tachado como «deshecho».
- **Aviso:** cada uso deja «Lyra usó Bola de fuego» en el **registro de tiradas**, como un tipo nuevo de entrada. Lo ve toda
  la partida; una habilidad puede marcarse para avisar **solo al GM** (y a quien la usó).
- **Lo oculto:** el GM puede ocultar una habilidad. El jugador no la recibe nunca (se filtra en PostgreSQL) y sus efectos
  pasivos le llegan **sin origen**, igual que los de un estado oculto.
- **Favoritas:** una estrella deja la habilidad en el HUD con su botón Usar.
- **Página propia** de cada habilidad, con el editor de bloques, como los objetos.
- **Compañeros:** si el GM marca el módulo como público, ven nombre, categoría, nivel, alcance y descripción de las
  habilidades no ocultas; nunca la página, ni los costos, usos o efectos.
- **Catálogo:** el GM carga habilidades y decide cuáles ven los jugadores; tomar una hace una **copia independiente**. El
  catálogo no lleva costos de objetos (son de cada ficha): al tomar una copia se omiten.

**Fuera de esta parte:** espacios de hechizo por nivel, tirada automática al usar, dar o intercambiar habilidades entre
fichas, condiciones («solo de noche»), costos en porcentaje, requisitos («nivel 5 para aprenderla») y las mini-fichas
(parte 5).

## Modelo de datos

### `sheet_abilities`

| Columna | Qué guarda |
|---|---|
| `id`, `world_id`, `sheet_id` | Identidad y ficha |
| `name` | 1 a 120 caracteres |
| `category` | Texto o nulo (no es una referencia a la lista: borrar una categoría del molde no rompe habilidades) |
| `level` | Número o nulo |
| `range_text` | Alcance, duración o tiempo, hasta 120 caracteres |
| `description` | Hasta 2.000 caracteres |
| `page_id` | Página de bloques, nula hasta que se escribe algo |
| `costs` | Lista de hasta 5: `{kind: "resource", key, amount}` o `{kind: "item", itemId, amount}` |
| `uses_max`, `uses_current`, `recovery` | Usos propios (nulos si no usa) y `rest` \| `round` \| `manual` |
| `is_active` | Interruptor de las pasivas |
| `starred` | Favorita (HUD) |
| `is_hidden` | Oculta para el jugador (solo el GM) |
| `notify` | `all` \| `gm`: a quién avisa un uso |
| `use_name`, `use_kind`, `use_rounds`, `use_mode` | Efecto al usar: nombre del temporal (por defecto el de la habilidad), `rounds` \| `rest`, cuántas rondas y `renew` \| `stack` \| `accumulate` |
| `catalog_ability_id` | De qué habilidad del catálogo salió, solo como referencia |
| `position`, `deleted_at`, `updated_by`, marcas de tiempo | Orden, borrado recuperable y autoría |

Los renglones de efecto viven en `effect_lines`, que suma `ability_id`, `catalog_ability_id` y `ability_part`
(`passive` \| `use`). Un renglón sigue teniendo **un solo** origen y pasa por las mismas validaciones y el mismo filtro de lo
oculto que los de la parte 3.

### `world_abilities`

Los mismos datos que una habilidad de ficha, **sin** `uses_current`, `is_active`, `starred`, `is_hidden` ni costos de objeto, y
con `is_public` (falso por defecto). Sus categorías salen del molde predeterminado del mundo.

### `sheet_ability_uses`

El rastro de cada uso, para poder deshacerlo: `sheet_id`, `ability_id`, `deltas` (qué recurso bajó cuánto, cuántos usos,
cuánto de qué objeto, qué temporal se creó o cambió y cómo estaba antes), `log_id` y `undone_at`. Sin acceso directo.

### Otros cambios

- `roll_log` suma `kind` (`roll` por defecto \| `use`), `message` y `undone_at`. Para `use`, `expression` y `dice` no
  hacen falta. La visibilidad usa las que ya existen (`all`, o `private` para «solo GM y quien la usó»).
- `sheet_temp_effects` suma `ability_id` (de qué habilidad salió, nulo si es manual).
- `character_sheets` suma `extra_ability_categories` (lista de textos de esa ficha).
- `worlds` suma `ability_use_policy` (`warn` por defecto \| `block`).
- Un recurso acepta `config.negative`. Con esa marca, su valor puede bajar de 0 hasta `1 − máximo`; la base usa el máximo
  guardado, o el que la app calculó con fórmulas y efectos y manda al usar, y nunca baja de −1.000.000. Sin la marca, el
  piso sigue siendo 0.
- `definition.abilityOptions.categories` en el molde; módulo `habilidades` (grupo nuevo `habilidades`, sin campos, como
  `objetos`: su `is_public` decide si un compañero ve la lista).
- `pages.kind = 'ability'`: no aparecen en el árbol, la búsqueda, el grafo, los enlaces ni la papelera. Una página de ficha
  es de su participación y el GM; la del catálogo es privada del GM y pasa a `all` mientras la habilidad sea pública.

## Reglas

### Usar

Una sola operación en la base (`use_sheet_ability`), bloqueando la ficha, de todo o nada:

1. Calcula cada costo. **Recurso:** `nuevo = actual − cantidad`. Si `nuevo` es menor que el piso de la barra (0, o `1 − máximo`
   si admite negativo), **bloquea** («Faltan 2 de Maná»). Si queda entre el piso y 0, devuelve **«necesita confirmar»** con lo que
   quedaría, salvo que el mundo diga `block`, y entonces bloquea. **Usos:** sin usos, bloquea. **Objeto:** sin cantidad
   suficiente, o borrado, bloquea.
2. Si todo se puede (y, si hubo aviso, la persona confirmó), descuenta, crea o cambia el temporal según el modo, escribe el
   aviso en el registro y guarda el rastro.
3. Un uso nunca deja un recurso por encima de su máximo ni un objeto en negativo.

El efecto al usar crea un temporal con los renglones `use` de la habilidad. Si ya había uno de esa habilidad: **Renovar**
vuelve sus rondas al máximo; **Apilar** crea otro; **Acumular** suma rondas y valores. Un temporal ya terminado de esa
habilidad se reactiva con los renglones del molde en vez de crear uno nuevo.

### Recuperar

**Pasó una ronda** devuelve al máximo los usos de las habilidades con recuperación `round`. **Descansé**, los de `rest` y
`round`. Las de `manual` solo cambian con − y +. Ambos botones siguen siendo una sola operación, y el mensaje cuenta lo
recuperado.

### Deshacer

Solo el último uso sin deshacer de la ficha. Devuelve los recursos, los usos y la cantidad de objeto **sumando lo que se
restó** (no restaura valores viejos, para no pisar cambios posteriores), quita o revierte el temporal y marca el aviso como
deshecho. Si el objeto de un costo se borró, se avisa y se deshace el resto.

### Efectos pasivos y cálculo

La habilidad es un origen más del cálculo de la parte 3: sus renglones `passive` aplican mientras `is_active`. El desglose la
nombra, salvo que sea oculta. Activar o desactivar es optimista, igual que equipar.

### Borrar

Borrado recuperable, con **Habilidades borradas**. Una página de habilidad borrada sigue sin aparecer en la papelera de la
wiki. Si el recurso de un costo ya no existe en la ficha, el costo se muestra marcado y **bloquea** el uso hasta corregirlo.

## Quién ve qué

| | GM | Dueño | Compañero |
|---|---|---|---|
| Habilidades no ocultas | todo | todo, con página | solo con el módulo público: nombre, categoría, nivel, alcance, descripción |
| Habilidades ocultas | todo | **nunca** | nunca |
| Renglones de efecto | todos | como en la parte 3 (los ocultos y los de un campo oculto, sin origen o nunca) | solo activos y anónimos, como en la parte 3 |
| Rastro de usos | sí | el suyo | no |
| Aviso del registro | todos | los de `all` y los propios | los de `all` |

Edita la ficha su jugador y el GM. «Ver como…» es solo lectura. Solo el GM oculta una habilidad o un renglón de efecto. El
historial usa `audit_row` en las tablas nuevas, y el tiempo real avisa por `sheet_events` sin datos.

## Funciones de la base de datos

Todas con `security definer` y `search_path = ''`; las tablas no tienen acceso directo.

- Habilidades: `create_sheet_ability`, `update_sheet_ability`, `delete_sheet_ability`, `restore_sheet_ability`,
  `set_sheet_ability_hidden`, `get_sheet_abilities`.
- Efectos: `set_effect_lines` y `get_sheet_effects` aceptan el origen `ability`.
- Usar: `use_sheet_ability`, `undo_sheet_ability_use`; `rest_sheet` y `advance_sheet_round` suman la recuperación.
- Catálogo: `create_world_ability`, `update_world_ability`, `delete_world_ability`, `take_world_ability`, `save_sheet_ability_to_catalog`.
- Mundo y ficha: `set_world_ability_policy`, `add_sheet_ability_category`.
- Registro: `get_roll_log` devuelve el tipo y el mensaje.

## Pantallas

- **Pestaña Habilidades:** filas agrupadas por categoría, plegables. Cada fila: nombre, nivel, costo resumido, usos
  (`2/3`) y **Usar**. Tocar la fila abre el **panel lateral** (a pantalla completa en el celular) con el detalle, la página,
  los costos, los usos, los efectos y la estrella. Arriba, **Deshacer último uso** y **Nueva habilidad**. Búsqueda por nombre.
- **Confirmación:** un diálogo «Quedaría en −45/100. ¿Usar igual?» con **Usar** y **Cancelar**.
- **HUD:** las favoritas con **Usar**, y **Deshacer** si hay un uso reciente. Es una zona más, como Equipo activo.
- **Registro de tiradas:** las entradas de uso se ven como línea de texto, y las deshechas, tachadas.
- **Catálogo:** una segunda pestaña en la pantalla del catálogo, con el mismo formato que el de objetos.
- **Ajustes:** categorías (una por línea), el interruptor **Si no alcanza el costo** (avisar o bloquear) y la marca
  **Puede quedar en negativo** en el editor de campos de recurso. El módulo se agrega a un molde con **Agregar módulo de
  habilidades**.

## Presets

Los moldes **D&D Simplificado** y **Rolleandou** suman el módulo con categorías de ejemplo (Hechizos, Técnicas, Pasivas,
Competencias). **En blanco** no lo trae. El módulo «Habilidades y competencias» de D&D (las pruebas de habilidad) y
«Manejos» de Rolleandou no cambian. Las fichas existentes reciben el módulo con **Aplicar a fichas**.

## Pruebas

- **pgTAP:** permisos de dueño, compañero y GM; habilidades ocultas y su canario; costos (recurso, usos, objeto), negativos con
  confirmación, bloqueo y política del mundo; uso atómico (si un costo falla no se descuenta nada); los tres modos del
  efecto; deshacer (incluido Acumular y un objeto borrado); recuperación con Descansé y ronda; catálogo; páginas.
- **Vitest:** texto y resumen de costos, decisión de confirmar o bloquear, los modos, esquemas del molde, lista agrupada.
- **Playwright:** el recorrido de «Qué probar», y un canario: el nombre de una habilidad oculta no llega nunca a Ana ni a
  Bruno, y el GM sí lo recibe.

## Entrega

Se construye por **tramos**, avisándote en cada uno:

1. Habilidades: crear, editar, borrar, categorías, página y lista (sin costos).
2. Usar: costos, negativos, usos, aviso en el registro y Deshacer.
3. Efectos: pasivos, efecto al usar y los tres modos.
4. Favoritas en el HUD, recuperación con Descansé y ronda, catálogo, presets y guía de prueba.

**Documentos a actualizar:** la guía FM, ROADMAP, DATA_MODEL y PERMISSIONS.
