# Fichas modulares — Parte 2: Inventario

Fecha: 2026-11-01. Estado: en revisión.

Sigue a la [Parte 1: Base](2026-11-01-fichas-modulares-base-design.md).

## Objetivo

Llevar el control de lo que tiene un personaje: monedas, objetos y lo que lleva equipado, con una vista parecida al
Inventario de una ficha en Notion. Cada mundo define sus monedas, sus espacios de equipo y sus listas de tipo y rareza.

**Se usa así:** sobre todo durante la sesión y desde el celular. Sumar una poción, equipar un anillo o dar un objeto debe
llevar pocos toques.

**Referencia analizada:** el Inventario de Lunaria (mundo Rolleandou). Sus objetos no entran en el repositorio.

## Decisiones tomadas

- Las monedas son una lista del molde, con valor relativo y botón para convertir.
- Un objeto abierto en el panel lateral muestra sus datos y debajo una página de bloques.
- Los espacios son una lista del molde con cantidades. Cada objeto dice a qué espacio va y cuántos ocupa.
- Un objeto sin espacio asignado se equipa sin límite. Hace falta porque armas y grimorios no tienen espacio en Rolleandou.
- Las columnas son fijas. El GM edita las opciones de tipo y rareza.
- El catálogo es del mundo. El GM lo administra y marca qué objetos ven los jugadores.
- Dar un objeto requiere que quien lo recibe acepte.
- La pestaña Inventario muestra monedas, lo equipado por espacio y una tabla con filtros.

Vienen de la Base: los objetos salen del catálogo o se crean a mano, cada copia es independiente, los espacios **bloquean**
al llegar al límite y el GM puede cambiar ese límite por jugador.

**Fuera de esta parte:** efectos numéricos (parte 3), botón Usar (parte 4), objetos con stats propias (parte 5), peso,
contenedores, precios y compras.

## Modelo de datos

Monedas y espacios **son campos de ficha**. Así reutilizan el editor de moldes, el historial, el tiempo real, lo público por
módulo y "Aplicar a fichas existentes". Solo los objetos y el catálogo tienen tablas propias.

```text
Molde ──módulos de inventario──► sheet_modules ("group" = inventario)
                                     └── sheet_fields: monedas (number) y espacios (slot)
Ficha ──1:N──► sheet_items ──página opcional──► pages (kind = item)
                   ▲ se copia al tomar
Mundo ──1:N──► world_items ──página opcional──► pages (kind = item)
```

### Cambios en el molde

- `group` suma el valor `inventario`, en la base y en el esquema Zod.
- `sheet_field_kind` suma `slot`, con `value` `{ capacity }`. Es un entero de 0 a 999.
- Una moneda es un campo `number` con `config.coin_value`, un entero mayor que 0. Su valor es un entero mayor o igual que 0
  y la base rechaza otro.
- `definition` suma una clave opcional con las listas del molde:

```json
{
  "modules": [
    { "key": "economia", "label": "Economía", "group": "inventario", "enabled": true, "fields": [
      { "key": "cobre", "label": "Cobre", "kind": "number", "config": { "coin_value": 1 }, "default": { "number": 0 } }
    ] },
    { "key": "accesorios", "label": "Accesorios", "group": "inventario", "enabled": true, "fields": [
      { "key": "anillos", "label": "Anillos", "kind": "slot", "default": { "capacity": 20 } }
    ] },
    { "key": "objetos", "label": "Objetos", "group": "inventario", "enabled": true, "fields": [] }
  ],
  "itemOptions": { "types": ["Arma", "Consumible"], "rarities": ["Común", "Raro"] }
}
```

- El módulo con clave `objetos` representa la tabla de objetos: su `is_public` decide si un compañero ve la lista, y sin él
  la ficha no tiene tabla. No admite campos.
- Un campo `slot` no entra en fórmulas ni en tiradas. El jugador no puede cambiarlo, ni agregar uno propio.
- Una moneda sí entra en fórmulas, como cualquier número.
- `coin_value` solo se define en el molde. Un número propio que agregue el jugador no es moneda y no se puede convertir.
- `change_sheet_field` deja a un `slot` cambiar solo por el GM. Cambiarlo en una ficha es el "límite por jugador". Aplicar
  un molde conserva ese valor, como cualquier otro.

### Presets

| Preset | Monedas | Espacios | Tipos | Rarezas |
|---|---|---|---|---|
| **Rolleandou** | Cobre 1, Plata 100, Oro 10.000, Platino 1.000.000 | Ver abajo | Poli, Arma, Armadura, Reliquia, Accesorio, Consumible, Otros | Común, Raro, Heroico, Épico, Mítico |
| **D&D Simplificado** | Cobre 1, Plata 10, Oro 100, Platino 1.000 | Armadura 1, Escudo 1, Sintonizados 3 | Arma, Armadura, Consumible, Herramienta, Otros | Común, Poco común, Raro, Muy raro, Legendario |
| **En blanco** | Ninguna | Ninguno | Listas vacías | Listas vacías |

Espacios de Rolleandou, en tres módulos:

- **Reliquias:** Normales 4, Personales 2.
- **Armaduras:** Casco, Cuello, Pechera, Espaldar y Abdomen 1 cada uno. Hombreras, Grebas, Rodilleras, Pantorrillas, Botas,
  Brazos, Coderas, Antebrazos y Guantes 2 cada uno.
- **Accesorios:** Anillos 20, Colgantes 3, Lentes 1, Gorros 1, Brazaletes/Tobilleras 4.

Son valores de arranque, y el GM los cambia en el molde. Una migración suma estos módulos y listas a los moldes existentes
según su `preset`, salteando las claves que ya tengan, y sube su `version`. Las fichas no cambian hasta que el GM aplique el
molde con la vista previa de siempre.

### `sheet_items`

| Columna | Qué guarda |
|---|---|
| `id`, `world_id`, `sheet_id` | Identidad y ficha actual |
| `name` | 1 a 120 caracteres |
| `equipped` | Si está equipado |
| `quantity` | Entero de 0 a 1.000.000; por defecto 1 |
| `uses` | Entero mayor o igual que 0, o nulo si no usa |
| `types` | Lista de textos |
| `rarity` | Texto o nulo |
| `slot_key` | Clave del espacio, o nulo si no ocupa ninguno |
| `slot_cost` | Cuántos ocupa, de 1 a 99; por defecto 1 |
| `description` | Descripción corta, hasta 2.000 caracteres |
| `page_id` | Página de bloques, nula hasta que se escribe algo |
| `catalog_item_id` | De qué objeto del catálogo salió, solo como referencia; nulo si se borró |
| `pending_to_sheet_id` | Ficha a la que va en camino, o nulo |
| `split_from_item_id` | Objeto del que se separó una parte enviada, o nulo |
| `position`, `deleted_at`, `updated_by`, marcas de tiempo | Orden, borrado recuperable y autoría |

`types`, `rarity` y `slot_key` guardan texto y no una referencia a la lista. Cambiar las listas del molde no rompe objetos,
y un valor que ya no está en la lista se conserva y se muestra.

### `world_items`

Tiene `name`, `quantity`, `uses`, `types`, `rarity`, `slot_key`, `slot_cost`, `description`, `page_id` y `position` como un
objeto de ficha. Suma `is_public`, falso por defecto. Sus listas de opciones salen del molde predeterminado del mundo.

### Página de un objeto

- `page_kind` suma `item`. Estas páginas **no aparecen** en el árbol, la búsqueda, el grafo, el selector de enlaces ni la
  papelera.
- Se crea al escribir por primera vez, con el mismo editor de bloques. Su título sigue al nombre del objeto.
- **En una ficha:** visibilidad `custom` con la participación, igual que la página de la ficha. El dueño escribe bloques con
  una política como `blocks_write_sheet_notes`.
- **En el catálogo:** privada del GM. Pasa a `all` mientras el objeto sea público.

## Reglas

### Equipar

Toda escritura va por RPC, y estas bloquean la fila de la ficha para que dos toques simultáneos no pasen el límite.

- Ocupado en un espacio: suma de `slot_cost` de los objetos equipados, no borrados y no en camino, con ese `slot_key`.
- Si ocupado + `slot_cost` supera el límite, la base responde `slot_full` con el espacio, y el objeto no se equipa. El GM
  también queda bloqueado, pero puede subir el límite.
- Un objeto se cuenta una vez, sea cual sea su cantidad.
- Cambiar `slot_key` o `slot_cost` de un objeto equipado sigue la misma regla.
- Si `slot_key` no existe en esa ficha o está archivado, se equipa sin límite y el panel avisa.
- Si el GM baja un límite por debajo de lo usado, nada se desequipa. Se ve `5/4` en rojo y no entra nada más.

### Convertir monedas

`convert_sheet_currency(sheet, from, to, amount)` hace todo en una transacción, bloqueando la ficha:

```text
recibe = piso(amount × valor_origen / valor_destino)
usa    = techo(recibe × valor_destino / valor_origen)
```

- 15 de cobre a plata, con plata a 10: recibe 1, usa 10 y sobran 5.
- Si `recibe` da 0 o no alcanza el saldo, responde con un error claro y no cambia nada.
- El formulario muestra antes "Usás X y recibís Y".
- Los valores y saldos se limitan a `1.000.000.000.000` para evitar errores de redondeo.
- Los dos cambios entran en el historial en un mismo lote.

### Tomar del catálogo

`take_catalog_item(sheet, item, quantity)` crea una copia independiente, desequipada, con bloques y página copiados si los
tiene. Tomar dos veces crea dos filas. Cambiar o borrar el objeto del catálogo no toca las copias.

`save_item_to_catalog(item)`, solo para el GM, hace el camino inverso y queda oculto.

### Dar

Solo a otro personaje de la **misma partida**.

| Paso | Qué pasa |
|---|---|
| **Enviar todo** | La misma fila se desequipa y guarda `pending_to_sheet_id` |
| **Enviar una parte** | Se resta de la original, y una fila nueva con `split_from_item_id` lleva esa cantidad y una copia de los bloques. La original sigue equipada si lo estaba |
| **Mientras tanto** | Deja de contar y de verse en la tabla de quien envía, que la ve en "Enviados" y puede cancelar. Quien recibe ve nombre, cantidad, tipo y rareza, sin la página |
| **Aceptar** | Pasa a la ficha nueva, desequipada, y su página cambia a la participación de quien recibe |
| **Rechazar o cancelar** | Vuelve a quien envió. Si era una parte y la original sigue viva, se suma a ella y se borra la fila separada |
| **La ficha destino desaparece** | `pending_to_sheet_id` queda nulo y el objeto vuelve a quien envió |

Las RPC avisan a las dos fichas por `sheet_events`.

### Borrar

Pide confirmación y guarda `deleted_at`. La página queda intacta. Dueño y GM ven **Objetos borrados** al final de la pestaña y
pueden restaurar. Un objeto restaurado vuelve desequipado, para no pasar un límite. Borrar del catálogo es definitivo, ya
que las copias no dependen de él.

### Copiar una ficha a otra partida

`build_participation_sheet` con `p_copy_from` copia también los objetos no borrados y no en camino, con sus páginas y su
estado de equipado.

## Permisos

Se aplican en la base. `sheet_items` y `world_items` no se escriben directo: se usan RPC `security definer`.

| Acción | Dueño | Compañero | GM |
|---|---|---|---|
| Ver objetos de la ficha | Sí | Solo datos, si `objetos` es público | Sí |
| Ver y escribir la página del objeto | Sí; los bloques que el GM ocultó no le llegan | No | Sí |
| Crear, editar, equipar, borrar y restaurar | Sí | No | Sí |
| Cambiar un límite de espacio | No | No | Sí |
| Convertir monedas | Sí | No | Sí |
| Dar | Sí | No | Sí |
| Aceptar o rechazar una entrega | Sí, si va a su ficha | No | Sí |
| Ver el catálogo | Solo objetos públicos | Solo objetos públicos | Todo |
| Tomar del catálogo | Solo objetos públicos | — | Cualquiera, a cualquier ficha |
| Administrar el catálogo | No | No | Sí |

- **"Ver como…"** es solo lectura.
- **Historial:** `audit_row` en `sheet_items` y `world_items`.
- **Tiempo real:** un trigger de `sheet_items` avisa por `sheet_events`, sin datos, igual que `sheet_fields`. El catálogo no
  es en tiempo real: se actualiza al abrirlo o recargarlo.

## Pantallas

### Pestaña Inventario

Se suma `inventario` a las pestañas de la ficha. Las pestañas guardadas en un dispositivo siguen siendo válidas.

```text
Entregas pendientes (si hay): aceptar, rechazar o cancelar
Economía   Platino 1 · Oro 11 · Plata 30 · Cobre 0      [Convertir]
Equipado   Accesorios  Anillos 3/20 · Colgantes 1/3 ...
           Armaduras   Casco 1/1 · Hombreras 2/2 ...
Objetos    [buscar] [tipo] [rareza]    [+ Nuevo] [Del catálogo]
           Equipado | Objeto | Cant. | Usos | Tipo | Rareza
Objetos borrados (plegado)
```

- **Economía:** cada moneda con − y +, como cualquier número.
- **Equipado:** cada espacio muestra ocupado/límite y lo que tiene adentro. Lo equipado sin espacio va en un grupo **Sin
  espacio**.
- **Tabla:** búsqueda por nombre, filtros por tipo y rareza, y orden tocando la columna. Filtros y orden no se recuerdan.
- **Celular:** cada objeto es una fila con nombre, cantidad con − y +, y casilla de equipado. Lo demás está en el panel.
- Cantidad 0 se muestra atenuada.
- Cada cambio se guarda solo, como en la Base. Si falla, vuelve al valor anterior y dice por qué.

### Panel lateral

- Se abre tocando un objeto, sin salir de la ficha. La dirección suma `?objeto=<id>`, para recargar o compartir el enlace.
- En PC ocupa un costado; en el celular, toda la pantalla.
- Arriba, los datos editables en el lugar; debajo, la página de bloques, con botones **Dar** y **Borrar**. El GM ve además
  **Guardar en el catálogo**.
- Un compañero ve solo los datos, sin botones.

### HUD

La zona **Equipo activo** aparece cuando hay objetos equipados: nombres en fichas pequeñas, hasta 8 y un "+N" que lleva a la
pestaña. Tocar uno abre su panel.

### Catálogo

- Nueva ruta `/w/[worldSlug]/catalogo`, con entrada **Catálogo** en el menú lateral, para todos los miembros.
- **GM:** tabla con el mismo formato, interruptor **Visible para jugadores**, crear, editar, borrar, y entregar a una ficha.
- **Jugador:** solo lo visible, con botón **Tomar**. Si no tiene una participación activa en el mundo, el botón no aparece.
- **Del catálogo**, en la pestaña Inventario, abre la misma lista en un diálogo, con la cantidad a tomar.
- Si la ficha no tiene el módulo `objetos`, no se ofrece.

### Editor de moldes

- Los módulos de inventario se editan como los demás, con su grupo.
- Un campo moneda pide su valor. Un campo espacio pide su cantidad. Moneda es una opción del selector de tipo de campo que
  guarda un `number` con `config.coin_value`.
- Una sección **Listas de objetos** edita tipos y rarezas.
- Un botón **Agregar tabla de objetos** crea el módulo `objetos` si falta.

## Errores

| Situación | Comportamiento |
|---|---|
| Espacio lleno | No se equipa, y se dice qué espacio está lleno y cuánto ocupa |
| No alcanza para convertir o dar | Mensaje claro; nada cambia |
| Dar a alguien de otra partida | La base lo rechaza |
| Dos personas equipan a la vez en el último lugar | Entra la primera; la otra recibe `slot_full` |
| Aceptar una entrega ya cancelada | Mensaje "Esa entrega ya no está disponible"; se refresca la pantalla |
| Un objeto abierto se borró o se entregó | El panel se cierra y lo avisa |
| Un jugador pide un objeto oculto del catálogo | Misma respuesta que si no existiera |
| Se pierde la conexión | El cambio falla, se avisa y no se simula como guardado |

## Tests

- **pgTAP:** permisos de dueño, compañero y GM; catálogo público y oculto; bloqueo de espacios, incluidos `slot_cost`, sin
  espacio, espacio archivado y límite bajado; conversión con sobrante y sin saldo; moneda inválida; `slot` que el jugador no
  puede cambiar; tomar con copia de bloques; dar entero y en parte, con aceptar, rechazar y cancelar; aceptar lo ya
  cancelado; copia de ficha; aplicar el molde con conservación del límite; migración de moldes existentes; páginas `item`
  ausentes del árbol y la búsqueda.
- **Vitest:** esquema de `definition` con `itemOptions`, presets, `coin_value`, cálculo de conversión, ocupación por espacio,
  filtros y orden, y pestañas con `inventario`.
- **Playwright:** recorrido de la lista de abajo, en PC y en móvil.

## Lista el Inventario cuando

1. Un jugador de un mundo D&D crea un objeto, le suma cantidad y el GM lo ve al instante sin recargar.
2. Convierte 15 de cobre a plata y ve lo que sobra.
3. Equipa hasta el límite de un espacio y el siguiente queda bloqueado con un mensaje claro.
4. El GM sube el límite solo en esa ficha, el jugador equipa, y aplicar el molde no pisa ese límite.
5. Un objeto sin espacio se equipa sin límite y aparece en **Sin espacio**.
6. El panel lateral abre un objeto, escribe en su página, y esa página no aparece en el árbol ni en la búsqueda.
7. El GM crea un objeto oculto y uno visible. El jugador ve y toma solo el visible, y cambiar el catálogo no toca su copia.
8. Un jugador da 3 de 7 pociones. El otro acepta, y también se prueba rechazar y cancelar.
9. Un compañero ve la lista solo si el módulo `objetos` es público, y nunca ve la página.
10. **Equipo activo** muestra lo equipado en el HUD, y se puede borrar y restaurar un objeto.
11. El Inventario de Lunaria se puede armar en la nube con el molde de Rolleandou, cargado fuera del repositorio.

## Documentos que hay que actualizar al implementar

- `SPECS.md`, `DATA_MODEL.md`, `PERMISSIONS.md`, `ROADMAP.md` y `STRUCTURE.md`: inventario, catálogo y nuevos permisos.
- `docs/guias/FM-fichas-modulares.md`: la parte 2.
- La nota de la Base sobre `group` e **Equipo activo** queda cumplida.
