# Fichas modulares — Parte 1: Base

Fecha: 2026-11-01. Estado: pendiente de revisión.

## Objetivo

Cada mundo define cómo es su ficha de personaje con módulos, porque cada sistema mide cosas distintas (maná numérico,
spell slots, manejos…). Al unirse a una partida, cada jugador recibe una ficha para llenar y **llevar el control** de un
personaje ya hecho: cambiar stats, recursos y estados, con navegación y vista de datos estilo Notion.

**No es** un asistente de creación de personajes como D&D Beyond o Nivel20.

**Referencias analizadas:** la ficha de Lunaria (mundo Rolleandou) y la plantilla "D&D Simplificado". Comparten el
esqueleto: identidad, trasfondo, recursos, estados, stats, habilidades, economía, inventario y diario.

**Se usa así:** sobre todo durante la sesión y desde el celular. Cambiar un valor debe llevar pocos toques.

## Las cinco partes

Cada una tiene su propia spec y su propio plan.

| Parte | Contenido |
|---|---|
| **1. Base (esta spec)** | Moldes, ficha, campos, HUD, pestañas, identidad, trasfondo, stats, recursos, estados y notas |
| 2. Inventario | Objetos, catálogo del mundo, panel lateral, economía y espacios de equipo |
| 3. Efectos | Modificadores numéricos del equipo con desglose; el resto queda como texto visible |
| 4. Habilidades y magia | Categorías, hechizos, costos y botón **Usar** |
| 5. Mini-fichas | Invocaciones y objetos con stats propias, como fichas compactas |

La Base no construye lo de las otras partes, pero su modelo de datos les deja lugar.

## Decisiones ya tomadas

### En esta parte

- La plantilla (**molde**) se define **por mundo**; ya no por campaña.
- De fábrica vienen **D&D Simplificado** (predeterminado), **Rolleandou** y **En blanco**.
- La ficha es **una por partida** (una por participación), como decidía H-04.
- El master prende y apaga módulos, y renombra, agrega o quita campos. No crea tipos de módulo nuevos con lógica propia.
- Si cambia un molde, **el master elige** si aplicar el cambio a las fichas existentes.
- El jugador edita sus stats libremente, con historial, y puede agregar campos y recursos propios.
- Lo público se define **solo por módulo**. Por defecto, una ficha la ven su jugador y el GM.
- Atributos D&D: el jugador escribe la puntuación; modificador y salvación se calculan y se pueden corregir a mano.
- Los recursos se muestran como barra, casillas o contador, a elección.
- Un entrenamiento avisa al llegar al máximo; el stat se sube a mano.
- Las pestañas abiertas se recuerdan **en cada dispositivo**. En PC se pueden ver dos al lado.
- Las fichas viejas de demostración hechas con bloques **se borran** del seed.

### Para las siguientes partes

- Efectos: lo numérico se aplica solo con desglose; probabilidades y reglas especiales quedan como texto.
- Objetos: se abren en panel lateral; salen de un catálogo o se crean a mano, y cada copia es independiente.
- Espacios de equipo: **bloquean** al llegar al límite, y el GM puede cambiar ese límite por jugador.
- Botón **Usar**: descuenta costos, cantidad o usos, aplica efectos numéricos y se puede deshacer.
- Mini-fichas: ficha compacta dentro de la ficha del personaje.
- Nivel20: se investiga más adelante; solo se pudo leer su portada.

## Modelo de datos

Una ficha mezcla **datos exactos** (tablas propias) y **texto libre** (el editor de bloques actual). Este enfoque híbrido
permite calcular efectos, actualizar fichas desde el molde y editar a la vez sin pisarse.

```text
Mundo ──predeterminado──► sheet_templates (molde)
                                │ se copia al crear la ficha
Participación ──1:1──► character_sheets ──► sheet_modules ──► sheet_fields
                                └──► página de la wiki (notas libres, enlaces)
```

### `sheet_templates`

| Columna | Qué guarda |
|---|---|
| `id`, `world_id` | Identidad y mundo, con clave compuesta `(id, world_id)` como el resto |
| `name`, `preset` | Nombre y de qué preset salió (`dnd_simplificado`, `rolleandou`, `blank` o nulo) |
| `definition` | JSON con módulos y campos, validado con Zod en la app y comprobado en la base |
| `version` | Sube cada vez que se guarda un cambio |

Se agrega `worlds.default_sheet_template_id`. Un trigger al insertar un mundo copia los tres presets y marca D&D como
predeterminado; una migración hace lo mismo con los mundos existentes. Las definiciones de los presets viven en una
función SQL, para que haya una sola fuente. Estas tablas no reemplazan a `templates`, que siguen siendo plantillas de
páginas.

Forma de `definition`:

```json
{
  "modules": [
    {
      "key": "atributos",
      "label": "Atributos",
      "group": "stats",
      "enabled": true,
      "hud": true,
      "public": false,
      "fields": [
        { "key": "fuerza", "label": "STR", "kind": "number", "default": { "number": 10 } },
        { "key": "mod_fuerza", "label": "Mod. STR", "kind": "number",
          "formula": "floor((@fuerza - 10) / 2)" }
      ]
    }
  ]
}
```

- `group` dice dónde vive el módulo: `hud` (solo en el HUD, como identidad, recursos y estados), `trasfondo` o `stats`.
  Las partes 2 y 4 sumarán `inventario` y `habilidades`. **Notas** no es un módulo: es la página de bloques de la ficha.
- `hud: true` además muestra un módulo de otra subpágina en el HUD, como los stats principales.
- `enabled` guarda el interruptor del módulo. Apagarlo equivale a quitarlo del molde. El módulo de identidad no se puede
  apagar.
- `public` y `hidden` (de un campo) son valores **iniciales**, que se usan al crear una ficha o agregar el elemento. Aplicar
  un molde después no cambia lo que el GM ya decidió en cada ficha.
- `key` y `kind` de un campo **no cambian una vez guardados**. Para cambiar un tipo se agrega otro campo.

**De dónde salen nombre, jugador y retrato:** nombre y jugador se leen de `characters` y `profiles`, sin duplicarlos en la
ficha. El retrato es del personaje, según W-03, y hoy no tiene dónde guardarse: se agrega `characters.portrait_asset_id`,
reutilizando la subida de imágenes existente.

**Trasfondo por ficha:** W-03 dice que el trasfondo es común al personaje, pero en esta Base se guarda en cada ficha, porque
el personaje todavía no tiene una página de identidad. Al copiar una ficha a otra partida se copia con ella.

### `character_sheets`

`id`, `world_id`, `participation_id` (único), `template_id` (nulo si el molde se borró), `applied_version`, `page_id` y
marcas de tiempo. La página sigue en la carpeta oculta `Fichas · <partida>` y se ve solo por su participación y el GM.

### `sheet_modules`

`id`, `world_id`, `sheet_id`, `key`, `label`, `group`, `hud`, `is_public`, `position`, `archived_at`. Es una fila por
módulo de cada ficha. Guarda lo público **por ficha**, porque ese es el nivel en que decide el master.

### `sheet_fields`

| Columna | Qué guarda |
|---|---|
| `id`, `world_id`, `sheet_id`, `module_id` | Pertenencia |
| `key`, `label` | Variable (`@fuerza`, única por ficha) y nombre visible |
| `kind` | Tipo del campo (ver tabla) |
| `config` | Unidad, mínimo, paso, forma de mostrarse… |
| `value` | Valor actual en JSON, según el tipo |
| `formula` | Fórmula opcional del número o del máximo |
| `origin` | `template` o `player` |
| `is_hidden` | Oculto para el jugador (lo decide el GM) |
| `position`, `archived_at`, `updated_by`, marcas de tiempo | Orden, ocultado sin borrar y autoría |

| Tipo | `value` | Ejemplo |
|---|---|---|
| `number` | `{ number, override? }` | `26`; `2t` guarda 2 con unidad `t` en `config` |
| `dice` | `{ notation }` | `D34`, validada con el motor de dados |
| `text` | `{ text }` | `hasta nivel 7` |
| `checkbox` | `{ checked }` | Competencia; vale 1 o 0 en fórmulas |
| `resource` | `{ current, max }` | `65/65`; `config.display` es `bar`, `pips` o `counter` |
| `training` | `{ current, target }` | `61/260`; `target` nulo se muestra `0/?` |
| `status` | `{ on }` | Envenenada; vale 1 o 0 en fórmulas |

### Valores calculados

- Con `formula` y sin `override`, el valor sale de la fórmula. La corrección manual guarda `override`, y un botón la quita.
- Se reutiliza `src/engines/formula/`: una función pura `sheetVariables(fields, locked)` arma las variables, con las mismas
  reglas de `pageVariables`: claves repetidas, ciclos y errores claros en el campo.
- Un recurso expone `@vida` y `@vida_max`. Un entrenamiento expone `@clave`, su valor actual. Un dado no entra en fórmulas,
  pero sí en tiradas como `@clave`.
- Las tiradas hechas desde la ficha usan estas variables. Los botones de tirada de las páginas que antes leían los bloques
  de la ficha de la participación activa pasan a leer `sheetVariables` (SHEET-09).

## Crear y actualizar fichas

### Crear

- `join_playthrough` llama a `build_participation_sheet`, que copia el **molde predeterminado del mundo**. Se reemplaza
  `campaigns.sheet_template_id`, que se elimina.
- Los campos toman su valor por defecto del molde. Si no tiene, quedan vacíos.
- El GM puede crear la ficha de una participación que no tenga, eligiendo un molde o copiando otra ficha del mismo
  personaje (HIER-05). Copia módulos, campos, valores y bloques de notas; después cada ficha evoluciona por separado.

### Aplicar un molde a fichas existentes

Guardar un molde **no** cambia fichas. El GM abre **Aplicar a fichas existentes**, elige fichas y ve el resultado de
`preview_sheet_template_apply` antes de confirmar `apply_sheet_template`. Las dos usan la misma lógica SQL.

| Caso | Qué pasa |
|---|---|
| Campo o módulo nuevo | Se agrega con su valor por defecto |
| Cambió el nombre, la configuración o la fórmula | Se actualiza; el valor y `override` se conservan |
| Se quitó del molde | Se oculta con `archived_at`, sin borrar el valor |
| Se volvió a agregar con la misma clave | Reaparece con su valor anterior |
| Campo propio del jugador | No se toca |
| La clave nueva coincide con un campo propio | La vista previa lo avisa; el campo del jugador pasa a `<clave>_propio`, y una fórmula que lo use da un error claro hasta que se corrija |

Toda la aplicación ocurre en una transacción y queda en un mismo lote del historial. `applied_version` se actualiza por
ficha, y la lista del GM marca las fichas desactualizadas.

## Permisos

Se aplican en la base de datos, con RLS y funciones `security definer`.

| Acción | Jugador dueño | Otro jugador | GM |
|---|---|---|---|
| Ver campos no ocultos | Sí | Solo de módulos públicos | Sí |
| Ver campos ocultos | No | No | Sí |
| Cambiar un valor | Sí, si lo ve | No | Sí |
| Corregir o quitar `override` | Sí, si lo ve | No | Sí |
| Crear, renombrar o borrar campos propios | Sí | No | Sí |
| Cambiar definición de campos de molde, `is_hidden`, `is_public` | No | No | Sí |
| Editar y aplicar moldes | No | No | Sí |

- El jugador no escribe directo en las tablas: usa RPC como `change_sheet_field` y `add_player_sheet_field`, que validan el
  valor según su tipo.
- **Lo oculto no viaja:** `get_sheet_locked_variables` devuelve solo las variables ocultas que usan fórmulas visibles, y el
  jugador ve 🔒, igual que `get_page_locked_variables`. Un jugador ajeno recibe solo módulos públicos; si una fórmula pública
  depende de algo que no puede ver, también ve 🔒.
- **"Ver como…"** es solo lectura.
- **Historial:** `audit_row` en `sheet_modules`, `sheet_fields` y `sheet_templates`.
- **Tiempo real:** `sheet_events` sigue siendo un aviso sin datos. Se suma un trigger de `sheet_fields`, y quien mira vuelve
  a pedir lo que puede ver.
- **Notas:** se agrega una política para que el dueño escriba bloques de la página de su ficha, como `blocks_write_journal`.

## Pantallas

### Ruta y accesos

- Nueva ruta `/w/[worldSlug]/fichas/[sheetId]`.
- **Mi ficha** (`sheetHref` en la barra superior) abre la ficha de la participación activa.
- La página de la wiki vinculada muestra un enlace **Abrir ficha**.
- `/w/[worldSlug]/fichas` es la lista del GM: tabla por partida con personaje, jugador, nivel, recursos del HUD y aviso de
  ficha desactualizada. Cada fila abre la ficha.

### HUD

Siempre visible, arriba de las subpáginas:

- Retrato e identidad (nombre, jugador, clase, nivel y los demás campos de ese módulo).
- Recursos y estados, editables desde ahí.
- Stats principales: módulos con `hud: true`. Tocar un stat o dado tira, y el clic derecho o mantener presionado abre los
  modificadores existentes.
- La zona **Equipo activo** no se muestra hasta que exista la parte 2.

En el celular, el HUD completo queda arriba, y al hacer scroll se reduce a una barra fija con los recursos.

### Subpáginas y pestañas

- Debajo del HUD hay accesos a **Trasfondo**, **Stats** y **Notas**. El Diario enlaza a la pantalla que ya existe.
- Cada acceso abre una pestaña. Se pueden cerrar, y se reabren desde los accesos.
- En PC, una pestaña se puede ver al lado de otra (máximo dos paneles). En el celular se ve una por vez.
- Las pestañas se guardan en `localStorage` por ficha. Si el navegador no permite leerlo, se abre la de Stats.

### Edición

- Se edita en el lugar: se toca el valor y se cambia, sin modo edición.
- Cada campo se guarda solo. Si falla, vuelve al valor anterior y muestra el error.
- Los números y recursos tienen − y +. Los recursos en casillas se tocan.
- Un entrenamiento que alcanza su objetivo muestra un aviso visible hasta que el jugador cambie el valor o el objetivo.
- Una fórmula con error muestra su mensaje en el campo, sin romper la ficha.
- El jugador agrega campos propios desde un botón al final de cada módulo.

### Editor de moldes

En Ajustes, sección **Fichas**:

- Lista de moldes del mundo, cuál es el predeterminado, y crear, duplicar o borrar.
- Módulos con interruptor, nombre, subpágina, HUD y público inicial.
- Campos con nombre, clave, tipo, valor por defecto, fórmula y oculto inicial, y reordenar arrastrando.
- **Aplicar a fichas existentes**, con vista previa.
- El predeterminado no se puede borrar. Al borrar otro molde, sus fichas conservan lo que ya tienen.

Se usa cómodamente en PC. En el celular se puede leer, pero no está optimizado para editar.

## Qué se reemplaza o se borra

- Del seed: fichas demo con bloques, como "Ficha de Lyra".
- `campaigns.sheet_template_id` y su selector de Ajustes (`setCampaignSheetTemplate`).
- La parte de bloques de `build_participation_sheet`; el formulario de `create-sheet-form.tsx` pasa a ofrecer moldes o copia.
- Tests que dependen de lo anterior: `player_sheets`, `auto_sheet_on_join`, `auto_sessions`, `e2e/canary.spec.ts` y otros que
  usen esas fichas. Se adaptan al modelo nuevo sin bajar lo que comprueban.

**Se conserva:** los bloques contador, barra, casillas y fórmula, que siguen disponibles en cualquier página, y el motor de
fórmulas y dados.

## Datos de prueba

- Los tests y el seed versionado usan un personaje inventado, con forma de D&D y de Rolleandou.
- **Lunaria no entra en el repositorio**, porque el repo está en GitHub y subirla la publicaría. Se carga a mano en la base
  local, usando el molde de Rolleandou, como prueba real del sistema.

## Errores

| Situación | Comportamiento |
|---|---|
| Valor inválido para su tipo | La base lo rechaza; el campo vuelve al valor anterior y muestra el motivo |
| Dos personas cambian el mismo campo | Queda el último guardado, y los dos ven el valor final por el aviso en tiempo real |
| Dos personas cambian campos distintos | Se conservan ambos cambios |
| Referencia circular, división por cero o variable inexistente | Mensaje en el campo; los demás se calculan |
| El molde tiene una definición inválida | No se guarda, y el editor marca dónde está el problema |
| Se pierde la conexión | El cambio falla, se avisa y no se simula como guardado |

## Tests

- **pgTAP:** permisos de jugador dueño, otro jugador y GM; oculto, público y 🔒; validación por tipo; creación al unirse; presets
  en mundos nuevos y existentes; vista previa y aplicación de moldes, incluidos archivar, restaurar y colisiones.
- **Vitest:** `sheetVariables`, esquema de `definition`, presets, validación por tipo y lógica de pestañas.
- **Playwright:** recorrido de la lista de abajo, en PC y en móvil.

## Lista la Base cuando

1. Un jugador se une a una partida de un mundo D&D y recibe su ficha con los valores por defecto.
2. Cambia sus stats y el GM ve el cambio al instante, sin recargar.
3. Modificador y salvación se recalculan, y una corrección manual se puede poner y quitar.
4. El jugador tira usando un stat, y el resultado queda en el registro.
5. Un campo oculto no le llega al jugador, y lo ve como 🔒 si una fórmula lo usa.
6. Un módulo público llega a otro jugador de la partida, y el resto de la ficha no.
7. El GM agrega un campo al molde, revisa la vista previa, lo aplica y no se pisa ningún valor.
8. Las pestañas se abren, se recuerdan y se dividen en PC; en el celular se ve una por vez.
9. Lunaria se puede armar en local con el molde de Rolleandou. Lo que depende de las partes 2 a 5 queda fuera de esta
   comprobación.

## Documentos que hay que actualizar al implementar

- `SPECS.md`: SHEET-01 (ya no todo son páginas con bloques), HIER-05, ROLE-06 y ROLE-09.
- `QUESTIONS.md`: resolver R-05 (el jugador agrega campos propios) y E-02 para moldes (el master elige).
- `DATA_MODEL.md`, `PERMISSIONS.md` y `ROADMAP.md`: tablas, permisos y las cinco partes.
- Una guía nueva en `docs/guias/`, como en las fases anteriores.
