# Fichas modulares — Parte 3: Efectos

Fecha: 2026-11-04. Estado: aprobada e implementada (2026-11-05).

Sigue a la [Parte 1: Base](2026-11-01-fichas-modulares-base-design.md) y a la [Parte 2: Inventario](2026-11-01-fichas-modulares-inventario-design.md).

## Objetivo

Que lo que un personaje lleva equipado, o lo que le pasa, cambie los números de su ficha **sin que nadie los toque**, y que
se vea de dónde sale cada número. Un anillo de +2 FUE sube la FUE; el modificador y la salvación, que dependen de ella, se
recalculan solos. Lo que no es numérico (probabilidades, reglas especiales) sigue siendo texto en la descripción del objeto.

Cada mundo calcula distinto (D&D suma, otros multiplican o usan porcentajes), así que **el orden y las operaciones no están
fijos**: los define una *receta* que edita el GM, y que un jugador puede ajustar solo en su propia ficha.

**Se usa así:** durante la sesión y desde el celular. Equipar un objeto o prender un estado debe bastar para que el número
cambie, y tocar ese número debe explicar por qué.

## Decisiones tomadas

- **Qué da efectos:** objetos **equipados**, **estados** prendidos y **efectos temporales** (con rondas o «hasta descansar»).
  Un objeto que solo se lleva encima, sin equipar, no da efectos.
- **Qué cambian:** cualquier campo `number` de la ficha, el **máximo** de un recurso (`vida_max`) y **una tirada concreta**
  (un campo `dice`). Un renglón de efecto apunta a **un** objetivo; afectar varios lleva varios renglones.
- **Operaciones:** las define la receta. De fábrica: fijar, multiplicar, sumar/restar, piso y techo.
- **Receta editable:** una por mundo (la edita el GM) y, opcionalmente, una por ficha (la edita su jugador o el GM).
- **Efectos ocultos:** el GM puede esconder el **origen** de un renglón. El número cambia y el dueño lo nota, pero el
  desglose dice «Efecto oculto».
- **Quién edita:** el GM y el jugador (en sus propios objetos, estados y temporales). Solo el GM esconde renglones.
- **Duración:** en rondas, con un botón **Pasó una ronda** que descuenta 1 a todos los de la ficha, o «hasta descansar», que
  se apaga con **Descansé**.
- **Cálculo en la app, no en la base:** el resultado no se guarda. Se calcula al mostrar, como las fórmulas.

**Fuera de esta parte:** el botón **Usar** que crea efectos temporales (parte 4), las mini-fichas (parte 5), efectos con
condiciones («solo contra no-muertos», «mientras llueve»), efectos que dependen de otros campos (`+@nivel`), efectos sobre la
capacidad de los espacios de equipo, avanzar las rondas de toda la partida desde el GM, y objetos sin equipar que den efectos.

## La receta

Una lista ordenada de **pasos**. Cada paso dice cómo se combinan los renglones de su tipo y cómo cambian el valor.

```json
{ "steps": [
  { "key": "fijar",       "label": "Fijar",       "join": "max",     "formula": "@x" },
  { "key": "multiplicar", "label": "Multiplicar", "join": "product", "formula": "@v * @x" },
  { "key": "sumar",       "label": "Sumar",       "join": "sum",     "formula": "@v + @x" },
  { "key": "piso",        "label": "Piso",        "join": "max",     "formula": "max(@v, @x)" },
  { "key": "techo",       "label": "Techo",       "join": "min",     "formula": "min(@v, @x)" }
] }
```

| Campo | Qué es |
|---|---|
| `key` | Identifica el paso y es el **tipo** que elige cada renglón. Minúsculas, números y `_`; de 1 a 30; única |
| `label` | Nombre visible, de 1 a 40 caracteres |
| `join` | Cómo se juntan los renglones activos de ese tipo en un solo número `@x`: `sum`, `product`, `max` o `min` |
| `formula` | Hasta 200 caracteres. Usa las fórmulas de siempre (`floor`, `ceil`, `round`, `abs`, `min`, `max`, `+ - * /`) |

- La fórmula ve tres valores: `@v` (lo calculado hasta ese paso), `@base` (el valor original del número) y `@x` (el total
  de los renglones de ese tipo). Nada más: no puede usar otros campos de la ficha.
- Un paso **se salta** si ningún renglón activo es de su tipo. Por eso «Fijar» no hace nada sin un efecto que fije.
- Si una fórmula da error (por ejemplo, dividir por 0) o no se puede leer, ese paso **no se aplica**, se marca en el
  desglose y los demás siguen. La ficha nunca se rompe.
- De uno a 12 pasos. Dos pasos pueden usar la misma fórmula con distinto tipo (así se logran, por ejemplo, bonos de armadura
  y de hechizo que no se acumulan entre sí).
- Ejemplos que entran sin tocar el programa: porcentaje del valor actual `@v * (1 + @x / 100)`, porcentaje del valor
  original `@v + @base * @x / 100`, división `@v / @x`, bonos que no se acumulan (`join: max`).

**Dónde vive.** `worlds.effect_recipe` (la del mundo, con la de fábrica por defecto) y `character_sheets.effect_recipe`
(nula: la ficha sigue la del mundo). Un mundo nuevo y los existentes reciben la de fábrica, que sale de **una** función SQL
(`default_effect_recipe()`). La forma se comprueba en la app con Zod y en la base con una función
`effect_recipe_is_valid` (forma, largo y claves); **la fórmula se lee en la app**, porque el motor es de TypeScript.

**Quién la cambia.** `set_world_effect_recipe(world, receta)` solo el GM. `set_sheet_effect_recipe(ficha, receta)` el dueño
de la ficha o el GM; con `null` vuelve a la del mundo. Una ficha con receta propia lo muestra. Cambiar la del mundo no toca
las fichas que tienen la suya. En «Ver como…» es solo lectura.

## Modelo de datos

```text
Mundo ──effect_recipe──► receta del mundo
Ficha ──effect_recipe?──► receta propia
sheet_items (objeto)        ──┐
world_items (catálogo)      ──┼─1:N─► effect_lines (renglones)
sheet_fields (estado)       ──┤
sheet_temp_effects (temporal)─┘
```

### `effect_lines`

Un renglón es un efecto: «FUE, sumar, 2».

| Columna | Qué guarda |
|---|---|
| `id`, `world_id` | Identidad y mundo, con las claves compuestas del resto |
| `item_id` / `catalog_item_id` / `field_id` / `temp_id` | **Exactamente una** está puesta: objeto de ficha, objeto del catálogo, campo `status` o efecto temporal |
| `target` | Clave del objetivo: `fuerza`, `vida_max`, o la clave de un campo `dice`. 1 a 60 caracteres |
| `step` | Clave del paso de la receta (el tipo). 1 a 30 caracteres |
| `value` | Número finito, entre −1.000.000 y 1.000.000 |
| `is_hidden` | Oculto para el dueño. Solo lo cambia el GM |
| `position`, `updated_by`, marcas de tiempo | Orden y autoría |

- **No lleva `sheet_id`.** La ficha sale del objeto, el estado o el temporal. Así **Dar** un objeto no tiene que mover sus
  renglones.
- `target` y `step` son **texto**, como el tipo y la rareza de un objeto. Si se borra el campo o el paso, el renglón no se
  pierde: no se aplica y el desglose avisa «sin destino» o «paso inexistente».
- **Copias.** Tomar un objeto del catálogo copia sus renglones (también los ocultos). Separar una parte al dar copia los
  del objeto original. Copiar una ficha a otra partida copia los renglones de sus objetos y estados, los temporales y la
  receta propia.
- Historial con `audit_row`, y aviso en tiempo real con un trigger (`sheet_events`, sin datos).

### `sheet_temp_effects`

| Columna | Qué guarda |
|---|---|
| `id`, `world_id`, `sheet_id` | Identidad y ficha |
| `name` | 1 a 80 caracteres |
| `duration_kind` | `rounds` o `rest` |
| `rounds_left` | Entero de 0 a 9.999 para `rounds`; nulo para `rest` |
| `is_active` | Si está aplicándose. Al llegar a 0 rondas pasa a falso; el jugador puede volver a prenderlo |
| `position`, `updated_by`, marcas de tiempo | Orden y autoría |

### Estados

Un campo `status` tiene dos fuentes de renglones:

- **Los del molde:** `config.effects`, una lista de `{ target, step, value }` dentro de la configuración del campo (máximo
  20). Viajan con el campo, así que **Aplicar a fichas** y copiar una ficha ya los llevan, y no hace falta otra tabla. Son
  de solo lectura en la ficha, y **no se pueden ocultar**: un estado como «Envenenada: −2 a ataques» es una regla visible.
  La forma se comprueba con Zod y en `sheet_definition_is_valid`.
- **Los de la ficha:** filas de `effect_lines` con `field_id`. Los suma el jugador o el GM solo en esa ficha, y el GM puede
  ocultarlos.

### Cuándo un renglón está activo

| Origen | Activo cuando |
|---|---|
| Objeto de ficha | `equipped`, sin borrar y sin estar en camino a otra ficha (Dar) |
| Estado (del molde o de la ficha) | el campo `status` está en `on` |
| Temporal | `is_active` |
| Objeto del catálogo | nunca: solo se copia |

## Cálculo

Lógica pura en `src/lib/sheets/effects.ts`, sin React ni Supabase, en el estilo de `variables.ts`.

1. Cada objetivo con renglones activos parte de su valor de siempre: la corrección a mano, la fórmula o el número. Para el
   máximo de un recurso, su máximo. Para un dado, **0** (el resultado es un bono plano que se suma a la tirada).
2. Los renglones se agrupan por `step`. Por cada paso de la receta, **en orden**, con renglones activos: se juntan sus valores
   con el `join` en `@x`, y el paso da el nuevo `@v`.
3. El resultado es el **valor real** del campo. Para dárselo a las fórmulas, el cálculo no toca el motor: cada objetivo
   se convierte en una cadena de variables internas, una por paso (la primera es el valor original; la última toma el nombre
   del campo), y `evaluateVariables` las resuelve. Así `@mod_fuerza` ve la FUE ya cambiada. Los nombres internos
   (`<clave>__e<n>`) se alargan si chocan con la clave de un campo, y no salen en el resultado.
4. Un paso cuya fórmula falla se reemplaza por «pasar `@v`» y se marca.
5. El desglose de cada objetivo: `{ base, pasos: [{ clave, nombre, x, antes, despues, orígenes, estado }], resultado, ignorados }`.
   Un renglón oculto no lleva origen.
6. Para un dado, la notación pasa de `D34` a `D34 + 2` (o `D34 - 1`). El registro de tiradas lo muestra con su desglose.

## Quién ve qué

Lo decide la base de datos. `get_sheet_effects(ficha, ver_como)` devuelve la receta que rige la ficha, sus efectos
temporales y los renglones de lo que quien mira puede ver, ya filtrados. Cada renglón lleva `active`; así la pantalla puede
recalcular al instante cuando el jugador equipa un objeto o prende un estado, sin esperar al servidor.

| Quién mira | Recibe |
|---|---|
| GM | Todos, con origen (tipo y nombre del objeto, estado o temporal) y `is_hidden` |
| Dueño de la ficha | Los suyos con origen; los **ocultos sin origen** (solo `target`, `step`, `value`) |
| Compañero de la partida | Solo renglones **activos** cuyo `target` está en un **módulo público** y no oculto, **sin origen**; sin temporales |
| Otro | Nada |

- Un renglón cuyo objetivo es un campo **oculto** no le llega al jugador: el número sigue mostrando el 🔒 de siempre.
- **El jugador no toca lo oculto.** Al guardar los renglones de un objeto, la función reemplaza solo los visibles para quien
  guarda y conserva los ocultos tal cual. Para el GM todos son visibles.
- **Catálogo.** Los jugadores que ven un objeto público del catálogo ven sus renglones **no ocultos**; los ocultos solo los ve
  el GM. Al tomar el objeto, la copia conserva todos.
- «Ver como…» es de solo lectura y calcula con lo que vería ese personaje.

## Funciones de la base de datos

Todas `security definer`, con el dueño o el GM comprobados dentro, y sin permiso para `anon`. Los nombres definitivos se
fijan en el plan.

| Función | Qué hace | Quién |
|---|---|---|
| `get_sheet_effects` | Receta efectiva, temporales y renglones, filtrados por quien mira (tabla de arriba). Un renglón oculto llega al dueño sin `id` ni origen | Quien ve la ficha |
| `set_effect_lines` (objeto, estado, temporal o catálogo) | Reemplaza los renglones visibles; valida objetivo, paso y valor; conserva los ocultos. En el catálogo, solo el GM | Dueño, GM |
| `get_catalog_effect_lines` | Renglones de los objetos del catálogo: el GM todos; un jugador solo los no ocultos de objetos públicos | Miembros |
| `set_effect_line_hidden` | Oculta o muestra un renglón | GM |
| `add_temp_effect`, `update_temp_effect`, `remove_temp_effect` | Crea, cambia (nombre, duración, rondas, activo) y quita un temporal | Dueño, GM |
| `advance_sheet_round` | Descuenta 1 a los temporales de rondas activos; los que llegan a 0 se apagan. Devuelve los nombres de los que terminaron | Dueño, GM |
| `rest_sheet` | Apaga los temporales «hasta descansar» | Dueño, GM |
| `set_world_effect_recipe`, `set_sheet_effect_recipe` | Cambia la receta | GM; dueño y GM |

**Validaciones al escribir un renglón de una ficha:** el `target` debe ser un campo `number`, el máximo de un `resource`, o un
campo `dice` de esa ficha; el `step` debe existir en la receta que rige esa ficha; el valor es finito y está en rango. En el
**catálogo** solo se comprueba la forma del `target`, porque lo usarán fichas con distintos moldes: si no existe en una
ficha, no se aplica.

## Pantallas

1. **Desglose.** Un número con efectos activos muestra ▲ o ▼. Al tocarlo se abre una hoja (desde abajo en el celular) con la
   base, cada paso y su resultado, y los orígenes. Un paso sin renglones no aparece. Un paso con error o un renglón «sin
   destino» se marcan.
2. **Objeto.** En el panel del objeto, la sección **Efectos**: renglones con objetivo (lista de campos), tipo (pasos de la
   receta) y valor. El GM, en el catálogo y en cualquier ficha, además marca **Oculto**. En la tabla, un objeto con efectos
   lleva una marca, apagada si no está equipado.
3. **Estado.** Desde el campo del estado, el mismo editor de renglones. El GM los define también en el editor de moldes de
   Ajustes.
4. **Efectos activos** (HUD, junto a **Equipo activo**). Cada temporal con su nombre y sus rondas o «hasta descansar», y los
   botones **Pasó una ronda** y **Descansé**. El jugador puede cambiar las rondas de uno a mano, apagarlo o quitarlo. Los que
   terminaron quedan en una lista «Terminados» hasta que se quiten. **Agregar efecto** abre un formulario con nombre, duración
   y renglones. Un compañero no ve estos controles.
5. **Receta.** En Ajustes del mundo, **Efectos**: la lista de pasos (reordenar arrastrando, agregar, quitar, nombre, `join`,
   fórmula), un **probador** («con base 12 y x = 3 da 15») y **Restaurar la de fábrica**. En la ficha, **Receta de esta
   ficha** para su jugador y el GM, con **Volver a la del mundo**. Antes de guardar, se avisa de una fórmula que no se
   puede leer.
6. **Tiradas.** Tirar un dado afectado usa la notación con su bono y lo registra.

El cambio de la receta del **mundo** llega a las fichas abiertas al recargar; los demás avisos van en tiempo real.

## Pruebas

- **Cálculo (vitest):** el orden, los cuatro `join`, saltarse un paso, fijar/multiplicar/sumar/piso/techo, porcentajes y
  división, división por 0 y fórmula rota (el paso se marca y se salta), que `@mod_fuerza` siga a la FUE, `vida_max`, la
  notación de un dado, un objetivo sin campo, un paso inexistente, orígenes anónimos y receta propia de una ficha.
- **Base de datos (pgTAP):** quién edita qué; el dueño no cambia ni borra lo oculto y se conserva al guardar; qué recibe
  cada quien (GM, dueño, compañero, ajeno y «Ver como…»); objetivos ocultos; renglones de un módulo no público; la receta
  (forma, límites, solo el GM la del mundo, nula vuelve a la del mundo); rondas y descanso; Dar, dividir, tomar del
  catálogo y copiar una ficha conservan los renglones; **Aplicar a fichas** con efectos de estados; el historial.
- **Canario (e2e):** el nombre del objeto de un efecto oculto, y los renglones de un objetivo oculto, nunca llegan al jugador
  ni a un compañero.
- **Flujo (e2e):** equipar un anillo, ver subir la FUE con su desglose y su modificador, desequiparlo; un temporal con
  rondas que se apaga.
- **Navegador:** a mano, en PC y en celular.

## Entrega

Un solo PR, con avisos al terminar cada tramo: **1)** receta, base de datos y cálculo; **2)** desglose y efectos de objetos
y del catálogo; **3)** estados y efectos temporales con el HUD; **4)** el editor de la receta. Antes de mezclarlo se aplican
las migraciones a la nube con `supabase db push`.
