# Restaurar un mundo desde su ZIP (T9, H-02, BAK-03): plan

**Estado:** decidido por Tamara el 2026-12-23. Lleva migración. Va antes de sumar otros DM.

**Qué se logra:** el GM elige el ZIP que bajó de «Ajustes → Respaldo» y obtiene un mundo nuevo con todo lo que tenía.

## Qué decidió Tamara

- **Siempre se crea un mundo nuevo**, «Eldoria (restaurado)». Nunca toca el que ya existe: si algo sale mal no se pierde nada, y el GM borra el viejo cuando quiera.
- **Nace solo con el GM.** Los personajes, fichas y diarios vuelven completos pero sin jugador. Cada jugador entra con una invitación y el GM le asigna su personaje, como ya se hace con los personajes sin jugador.

## Cómo se ve

1. En el panel, al lado de «Crear mundo»: **«Restaurar desde un respaldo»**. Lo ve solo quien puede crear mundos (`can_create_worlds`).
2. Se elige el ZIP. Antes de crear nada muestra un resumen: nombre, fecha del respaldo, cuántas páginas, fichas y archivos trae, cuánto ocupan, qué faltaba en el ZIP y cuánto lugar queda.
3. Barra de progreso, con «Cancelar».
4. Al terminar abre el mundo nuevo, con la lista de lo que no se pudo traer y de los personajes que esperan jugador.

Si se cierra la pestaña a la mitad, el mundo a medio hacer **no aparece para nadie**. En el panel queda «Restauración sin terminar», para seguir con el mismo ZIP o descartarla.

## Qué vuelve y qué no

| Vuelve | No vuelve |
|---|---|
| Todo lo que está en `EXPORT_TABLES`: páginas, bloques, colecciones, fichas, mapas, mazmorras, líneas de tiempo, misiones, tableros, combates y registro de tiradas | La papelera, el historial de cambios, las invitaciones y los avisos: el ZIP no los trae |
| Los archivos que el ZIP incluye | Los que figuran como faltantes en `manifest.json` |
| Lo oculto sigue oculto y lo revelado sigue revelado a cada personaje | Quién era cada jugador: el ZIP tiene un número interno, no un nombre |

Los diarios quedan privados del personaje. Hasta que se les asigne jugador los ve solo el GM, que ya podía verlos.

## Cómo funciona por dentro

1. **El navegador abre el ZIP** y lo revisa: formato conocido, tablas de la lista, tamaños dentro del tope. El ZIP es un archivo que cualquiera pudo editar, así que no se confía en nada de lo que dice.
2. **Números nuevos para todo.** Cada identificador se cambia por uno nuevo, también adentro de los textos (menciones, imágenes, mapas insertados). Los que apuntan a algo que no vino en el ZIP quedan vacíos o como mención rota, y se cuentan en el informe final.
3. **Se manda de a tandas** a una función de la base, que solo escribe en un mundo «restaurándose» del que quien llama es dueño, y solo en tablas y columnas de una lista.
4. **Los archivos** se suben a la carpeta del mundo nuevo, 4 a la vez, con reintento.
5. **Una comprobación final** cuenta las filas de cada tabla y revisa que ninguna apunte a otro mundo. Recién entonces el mundo se vuelve visible.

## Lo primero que hay que probar

La base tiene unos 250 disparadores que validan, completan o avisan al escribir. Al restaurar, algunos rechazarían filas correctas (por el orden) y otros crearían cosas de más. Las tablas también se apuntan entre sí en círculo.

Antes de hacer la pantalla se prueba, con el mundo de ejemplo en local, cuál de estos caminos sirve:

- **A. Apagar los disparadores solo durante la carga** (`session_replication_role`), dentro de la función. Es el más fiel. Hay que confirmar que Supabase lo permita ahí. Como también apaga el control de relaciones entre tablas, la comprobación final pasa a ser obligatoria.
- **B. Una marca «restaurando»** que los disparadores consultan. Funciona seguro, pero obliga a tocar muchas funciones.

La recomendación es A, y B solo si A no se puede.

## Seguridad

- La función acepta únicamente filas del mundo que se está restaurando. Una fila con otro `world_id`, una columna desconocida o un dueño ajeno cancela esa tanda.
- Las columnas de usuario se completan en el servidor: el GM donde hace falta alguien, y vacío en el resto. **Nunca se usa el usuario que dice el ZIP.**
- El texto con formato, los temas y los enlaces pasan por las mismas validaciones que al escribirlos a mano.
- Los archivos pasan por los límites de tipo y tamaño de siempre.
- Topes: 200 MB por ZIP y 500 000 filas. Se avisa antes de empezar si no entra en el espacio gratis (1 GB para todos los mundos). El mundo viejo y el restaurado ocupan los dos.

## Compatibilidad

`manifest.json` ya dice `formatVersion: 1`, pero no con qué versión de la base se hizo. Se agrega la última migración al exportar. Al restaurar un ZIP viejo:

- las columnas que faltan toman su valor por defecto;
- las tablas o columnas que ya no existen se saltean y se informan;
- un ZIP más nuevo que la app se rechaza con un mensaje claro.

**Quien agregue una tabla nueva tiene que decidir también si se restaura.** El test guardián de `tables.test.ts` se amplía para exigirlo.

## Entregas

1. **T9a.** La prueba del camino A o B, la migración con sus funciones y pgTAP. Sin pantalla.
2. **T9b.** Lectura del ZIP, cambio de identificadores, subida, pantalla y e2e. Actualiza la [guía F12c](guias/F12c-restaurar.md).

## Terminado cuando

- El mundo de ejemplo se exporta, se restaura y se vuelve a exportar, y los dos ZIP coinciden en todo menos en identificadores, usuarios y fechas de creación.
- pgTAP muestra que nadie puede restaurar sobre un mundo existente ni ver uno a medio hacer, y que quien no puede crear mundos no puede restaurar.
- Un ZIP alterado (filas de otro mundo, columnas inventadas, archivos de otro tipo) no deja nada visible.
- Alejo restauró una vez el ZIP real y lo comparó a ojo.
