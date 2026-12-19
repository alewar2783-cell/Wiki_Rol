# Guía F12b — CSV de colecciones (exportar e importar)

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Segunda parte de la F12 (DB-12). La spec y el plan están en `docs/superpowers/specs/2026-12-16-f12b-csv-restauracion-design.md`.

## Qué hace

El GM baja una colección (por ejemplo el **Bestiario**) como un archivo **CSV**, la edita en Excel o Google Sheets y la sube de
vuelta. Al importar, la app **crea las entradas nuevas y actualiza las que ya existen**, emparejándolas por nombre.

Antes de escribir nada te muestra una **vista previa** («Crea 3, actualiza 12, 1 saltadas») con los problemas que encontró.
El archivo se lee en tu navegador; lo que se aplica pasa por el servidor, que vuelve a revisar todo.

## Cómo se usa

1. Abrí la colección como GM. Arriba de la tabla están los botones **«Exportar CSV»** e **«Importar CSV»**
   (no aparecen para los jugadores, ni en «Ver como…», ni en colecciones incrustadas dentro de otra página).
2. **Exportar CSV** baja `<colección>-<AAAA-MM-DD>.csv` con todas las entradas.
3. Editalo en la planilla y guardalo como CSV.
4. **Importar CSV** → elegí el archivo → mirá la vista previa y los problemas → **«Aplicar»**.
5. Se aplica en tandas de 50 filas, con una barra de progreso. Podés **cancelar**: lo ya aplicado se mantiene.
6. Al final aparece el resumen («Listo: 2 creadas, 5 actualizadas, 0 con error») y, si alguna fila falló, cuál y por qué.

> **Ojo con los secretos:** el CSV incluye las columnas solo del GM y las celdas ocultas. No lo compartas con los
> jugadores.

## Formato del archivo

- Primera fila: los nombres de las columnas. **`Nombre`** es obligatoria y es la clave para emparejar.
- Se escribe en UTF-8 con BOM, separador `;`, comillas dobles y saltos `\r\n` (lo que Excel en español abre bien).
  Al leer se acepta `;`, `,` o tabulador, con o sin BOM, y saltos `\n` o `\r\n`.
- Se emparejan las columnas por su **nombre** (sin importar mayúsculas ni acentos). Una columna que no existe en la
  colección se ignora y la vista previa la lista.
- **Tope:** 2000 filas y 2 MB por archivo.

| Tipo de columna | Cómo se escribe |
|---|---|
| Texto | Lo que quieras (puede llevar `;`, comillas y saltos de línea si va entre comillas). |
| Número | `12` o `3.5` |
| Casilla | `sí`, `no`, `true`, `false`, `1` o `0` (sin importar mayúsculas ni acentos) |
| Opción (select) | El nombre de la opción, por ejemplo `Dragón` |
| Etiquetas (multi select) | Nombres separados por `, `, por ejemplo `Bosque, Pantano` |
| Fecha | El **número de día** (un entero), no «12 de Brumal». El mismo número que el calendario guarda |
| Relación | Los **títulos** de las páginas separados por ` \| `, por ejemplo `Puerto Niebla \| Cripta de prueba` |
| Imagen y audio | Salen vacías y **se ignoran** al importar |

## Reglas

- **Por nombre:** si el nombre coincide con una entrada de la colección, se **actualiza**; si no, se **crea**. Coincide sin
  mayúsculas ni acentos.
- **Nombre repetido:** si dos filas del CSV, o dos entradas ya existentes, tienen el mismo nombre, esa fila se **salta**
  con el motivo (nunca se actualiza una al azar).
- **Una celda vacía no borra** lo que ya hay. Para borrar un valor hay que hacerlo en la app.
- **Las entradas nuevas nacen ocultas** (solo el GM), igual que «Nueva entrada…». Después las revelás como siempre.
- **Celdas con problema:** una opción que no existe, un título de relación que no existe o está repetido, un número mal
  escrito o un día con decimales: esa celda se descarta y se avisa, pero **la fila sigue** con las demás celdas buenas.
- **Importar dos veces el mismo archivo** no crea nada nuevo la segunda vez (solo actualiza lo que ya existe).
- **Fórmulas:** una celda que empieza con `=`, `+`, `-` o `@` se exporta con un `'` delante para que la planilla no la
  ejecute como fórmula; al importar, ese `'` inicial se quita.

## Consejos para Excel y Google Sheets

- **Excel (español):** el archivo que baja la app se abre con doble clic y se ven bien los acentos. Al guardar, elegí
  **«CSV UTF-8 (delimitado por comas)»**: en Excel en español igual separa con `;`.
- **Google Sheets:** *Archivo → Importar → Subir*, y al terminar *Archivo → Descargar → Valores separados por comas (.csv)*.
  Ese archivo viene con `,` y sin BOM: la app lo lee igual.
- **Decimales:** en Excel en español un número como `3.5` puede leerse como fecha o como texto. La importación acepta
  tanto `3.5` como `3,5`, pero conviene revisar los decimales después de editar.
- Si ves «Ã³» en lugar de acentos, el archivo no está en UTF-8: guardalo de nuevo como **CSV UTF-8**.
- No cambies el nombre de la columna `Nombre` ni la borres.

## Qué probar

- [ ] **Ida y vuelta con Excel:** exportar el Bestiario, abrirlo en Excel, cambiar el Nivel de dos criaturas y agregar una fila
  nueva, guardar como «CSV UTF-8» e importar. Comprobar la vista previa y que la tabla muestra los cambios y la criatura
  nueva (oculta).
- [ ] **Lo mismo con Google Sheets** (separador `,`, sin BOM).
- [ ] **Celdas difíciles:** un nombre con comillas, con `;`, con un salto de línea y con un emoji: tienen que volver iguales.
- [ ] **Fechas:** en una colección con columna Fecha, escribir un día como `15` y comprobar que se muestra con el calendario;
  probar `15.5` y ver que la celda se descarta con aviso.
- [ ] **Relaciones:** escribir `Puerto Niebla | Cripta de prueba` y comprobar los dos enlaces; probar un título que no existe.
- [ ] **Celdas vacías:** dejar un Nivel vacío en una fila existente y comprobar que no se borra.
- [ ] **Repetidos:** dos filas con el mismo nombre quedan saltadas, con el motivo en la lista de problemas.
- [ ] **Importar dos veces** el mismo archivo: la segunda vez dice «Crea 0».
- [ ] **Archivo grande:** uno de más de 2000 filas se rechaza con el aviso; uno de unas 500 filas se aplica con la barra de progreso.
- [ ] **Cancelar** a mitad de una importación grande: lo ya aplicado queda y el resumen lo dice.
- [ ] **Como jugador:** los botones no aparecen.

## Qué queda fuera (por ahora)

- Importar imágenes y audios (salen vacíos y se ignoran).
- Borrar entradas desde el CSV (una fila que falta no borra nada).
- Importar columnas nuevas: el CSV solo llena columnas que ya existen en la colección.

No hay migración de base: no hace falta `db push`. El test automático (`e2e/collection-csv.spec.ts`) corre en el CI y deja el
Bestiario como estaba.
