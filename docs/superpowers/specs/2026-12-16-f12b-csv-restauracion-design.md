# F12b / F12c — CSV de colecciones y guía de restauración (diseño)

Fecha: 2026-12-16 · Requisitos: DB-12 (CSV), BAK-03 (guía + prueba real) · Se parte en **dos entregas**: F12b (CSV, código) y F12c (guía y prueba, casi todo documentación).

## Para qué

- **CSV (DB-12):** poder cargar o corregir muchas entradas de una colección (un bestiario, una lista de objetos) en una planilla (Excel/Sheets) y volver a meterlas en la wiki. El usuario eligió **ida y vuelta**.
- **Restauración (BAK-03):** no depender solo de la nube. «Un respaldo que nunca se probó no es un respaldo»: se escribe la guía para el caso grave y se prueba de verdad una vez.

## Lo que decidió el usuario

- CSV de **ida y vuelta**: exportar, editar fuera, importar.
- Al importar, una fila se empareja con una entrada **por el nombre** (título): si coincide se actualiza; si no, se crea.
- Camino **C: por tandas con las piezas de hoy**, sin migración (sin `db push`). Hay una **vista previa** que no toca nada, y después se aplica de a ~50 filas por llamada.
- Restauración: **solo la guía + prueba real**. Restaurar un mundo desde el ZIP de F12a queda fuera (programa aparte).

## Lo que decidí yo (el usuario puede corregir)

- Solo el **GM** exporta e importa.
- Columnas que viajan: **Nombre**, texto, número, casilla, select, etiquetas, fecha, relación. Imagen y audio salen vacías y se ignoran al importar.
- **Fechas** como número de día del calendario del mundo (no hay forma de leer fechas escritas con formato); la ayuda lo dice.
- **Relaciones** por título de página. Si un título no existe o está repetido, esa celda se anota como problema y no se escribe.
- **Select/etiquetas** por el nombre de la opción (no por su id). Una opción que no existe es un problema de esa celda; no se crean opciones nuevas.
- **Casilla:** `sí/no`, `true/false`, `1/0` (sin importar mayúsculas).
- Formato de salida: UTF-8 con BOM, separador `;`, comillas dobles, saltos de línea `\r\n`. Al importar se detecta `,`, `;` o tabulador, y se acepta con o sin BOM.
- Se exportan **todas las entradas** de la colección que el GM ve (no solo las del filtro de la vista), sin las de la papelera.
- Una celda vacía en el CSV **no borra** el valor que ya tenía la entrada (más seguro); se dice en la pantalla de importar.
- Una entrada nueva nace **oculta** (igual que `createEntry` hoy, R-06).
- Tope: 2000 filas y 2 MB por archivo (más que eso se rechaza con un mensaje).

## No es esto

- Importar páginas sueltas fuera de colecciones, ni crear columnas desde el CSV (las columnas de la colección ya existen; una columna del CSV que no existe se ignora y se avisa).
- Restaurar desde el ZIP; restaurar un solo mundo; un botón de restauración.
- Renombrar entradas por CSV (el nombre es la llave).
- Atomicidad: entre tandas no hay «todo o nada». Como se empareja por nombre, repetir la importación es seguro y no duplica.

## Enfoques considerados

- **A. Fila por fila desde el navegador:** simple, pero cientos de llamadas.
- **B. Función atómica en la base:** todo o nada, pero migración, `db push` y reglas repetidas en SQL.
- **C. Por tandas en el servidor con las piezas existentes (elegido):** `createEntry`, `parsePropertyValue` y `set_cell_values` ya validan y respetan RLS; sin migración.

## Diseño de F12b

**Piezas (archivos nuevos en `src/lib/collections/csv/` salvo la acción y la pantalla):**

1. `csv.ts`: `parseCsv(text) → string[][]` (comillas, comillas escapadas, saltos dentro de comillas, BOM, separador detectado) y `toCsv(rows) → string` (con BOM, `;`, `\r\n`). Sin dependencias nuevas.
2. `export.ts`: `entriesToCsv(columns, entries) → string`. Cabecera: `Nombre` + la etiqueta de cada columna. Valores: texto tal cual; número; `sí`/`no`; select por etiqueta; etiquetas separadas por `, `; relación = títulos separados por ` | `; fecha = número de día.
3. `plan.ts` (puro): `planImport(columns, existingEntries, rows) → Plan`, con `Plan = { create: Row[]; update: Row[]; skipped: {line, reason}[]; warnings: ... }`. Empareja por nombre sin distinguir mayúsculas ni acentos (se usa `normalize` de `src/lib/links/mentions`); título repetido en el CSV o repetido entre entradas existentes → fila saltada con motivo.
4. Acción de servidor `src/server/actions/collection-csv.ts`:
   - `previewCsvImport(input)` → `Plan` resumido (cuenta + problemas), sin escribir nada.
   - `applyCsvImport(input)` → procesa **una tanda** (hasta 50 filas) y devuelve `{created, updated, failed:[{line, reason}]}`. El navegador la llama en bucle y muestra el progreso.
   - Solo GM; revisa que la colección sea del mundo; vuelve a calcular el emparejamiento en el servidor (nunca confía en lo que mandó el cliente).
5. Interfaz: en la barra de la colección, botones **Exportar CSV** (descarga `<colección>-<fecha>.csv`) e **Importar CSV** (elige archivo → vista previa «crea N, actualiza M, problemas K» con la lista de problemas → Aplicar → progreso → resumen). Textos en `src/i18n/es.ts`.
6. Guía `docs/guias/F12b-csv-colecciones.md` y e2e `e2e/collection-csv.spec.ts` (exportar y reimportar con el mundo del seed).

**Manejo de errores:** cualquier error de la base se muestra como mensaje genérico en español (con `console.error`), igual que en F12a. Un problema de fila nunca frena las demás.

**Seguridad:** el CSV viene del usuario: no se interpreta como fórmula (al exportar, una celda que empieza con `=`, `+`, `-` o `@` se prefija con `'` para que Excel no la ejecute; al importar se quita ese prefijo `'` si lo trae); los valores pasan por `parsePropertyValue`; todo con la sesión del GM, así que RLS sigue mandando.

## Diseño de F12c (guía y prueba real)

- `docs/guias/F12c-restaurar.md`: paso a paso del **caso grave** (la base de la nube se perdió): bajar el artifact `wiki-rol-<fecha>.tar.gz.age` de la acción «Respaldo diario», abrirlo con la llave privada (`age -d -i`), levantar un Postgres/Supabase vacío, cargar `roles.sql`, `esquema.sql`, `datos.sql` (con `--use-copy`), apuntar la app (`.env`) y volver a subir los archivos del Storage (no están en el respaldo; hacen falta los ZIP de F12a o la copia mensual BAK-02). Incluye qué NO cubre y qué hacer si el respaldo diario falló.
- **Prueba real:** con un volcado de la base en la nube (solo lectura) cerrado con una llave `age` de prueba, restaurado en un Postgres **descartable** en un puerto aparte (nunca en el Supabase local compartido), y comprobar conteos de tablas clave. Se anota el resultado y las correcciones a la guía. Lo que **no** puedo probar yo: abrir un artifact real con la llave privada del usuario; la guía deja ese paso como «Probalo una vez» para él.
- Cierra BAK-03 en el ROADMAP/QUESTIONS (lo del ZIP queda abierto).

## Pruebas

- Unitarias: `csv.ts` (comillas, saltos, BOM, `;`/`,`/tab, campos vacíos), `export.ts` (cada tipo), `plan.ts` (crear/actualizar/duplicados/acentos/opciones inexistentes/relaciones), acción (no-GM, mundo ajeno, tanda > 50, error de la base).
- e2e: el GM exporta una colección del seed, el test cambia una celda y agrega una fila, la importa y ve el cambio; un jugador no ve los botones.

## Qué queda al constructor

Nombres internos, estilos, y el orden exacto de los mensajes de problema, siguiendo el estilo de F12a.
