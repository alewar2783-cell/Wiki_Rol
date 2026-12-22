# Plan: moldes y plantillas

Pedido de Tamara (21/12): «Planificar sistema de moldes y plantillas para que sea mejor y adaptable a todo». Es solo el plan: no cambia código ni base. Los ejemplos son inventados.

## 1. En una página

**El problema.** Hoy hay cuatro lugares distintos para «no empezar de cero», cada uno con su nombre y sus reglas. En Ajustes > Moldes y plantillas lo primero que se ve son las Expansiones, que no son moldes. Un molde de página solo se puede renombrar o borrar, y no se puede llevar nada a otro mundo.

**La idea.** Una sola palabra, **molde**, y una sola pantalla con dos clases grandes:

- **Molde de ficha:** los números y casillas de un personaje, un NPC o una invocación.
- **Molde de página:** los datos y textos de un lugar, una facción, un objeto, una sesión.

Usar un molde siempre hace una **copia**. Cambiar el molde no cambia lo que ya existe, salvo que el GM lo pida y vea antes qué pasaría.

**Tres ejemplos**

1. **Pueblos iguales.** Sol dirige «Costa Gris». Crea «Puerto Mirlo» desde el molde Lugar: ya trae clima, quién manda, rumores y un bloque oculto de secretos. Solo completa.
2. **Un dato nuevo en todas las fichas.** Sol agrega «Cordura» al molde de personaje. Toca «Aplicar», ve que tres fichas ganan el campo y ninguna pierde nada, y confirma.
3. **Un segundo mundo.** Sol abre «Islas de Vidrio» y trae sus moldes de «Costa Gris» en un archivo. Llegan sin nombres ni secretos del otro mundo.

**Hasta dónde llega «adaptable a todo».** El GM podrá moldear cualquier página y cualquier ficha. No podrá inventar mecánicas nuevas, como otro sistema de combate: eso es programa, no molde.

## 2. Cómo es hoy

| Qué                                        | Dónde vive                                                     | Se crea o edita                                                        | Si cambia el original                                |
| ------------------------------------------ | -------------------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------- |
| Molde de ficha (personaje y mini-ficha)    | `sheet_templates`: 3 de fábrica de personaje y 4 de mini-ficha | Ajustes, con editor completo                                           | Se aplica con vista previa, solo en las de personaje |
| Plantilla de página                        | `templates`                                                    | «Guardar como plantilla» en una página; en Ajustes, renombrar y borrar | Nada: las páginas son independientes (decisión E-02) |
| Tipos del menú «Tarjeta» (Lugar, Facción…) | En el código; busca una plantilla **con el mismo nombre**      | No                                                                     | —                                                    |
| Objetos, habilidades y mini-fichas modelo  | Catálogo                                                       | Catálogo                                                               | Lo tomado es una copia                               |
| Bestiario por piezas                       | `bestiary_pieces` y `bestiary_recipes`                         | Bestiario                                                              | Cambia todo lo que usa la pieza                      |
| Árbol de relaciones (Familia, Militar…)    | En el código                                                   | No                                                                     | —                                                    |

Quedan fuera, aunque el nombre confunda: las **expansiones** (deciden en qué partidas existe algo), los **eventos predeterminados** (son misiones pendientes) y el **sistema de combate** (es código).

## 3. Qué falla

1. **Orden.** Las expansiones tapan los moldes, y los nombres (molde, plantilla, modelo) se mezclan.
2. **Un molde de página no se edita.** Hay que armar otra página y guardarla con el mismo nombre, que **reemplaza** al anterior. El aviso es solo un texto de ayuda.
3. **Atado al nombre.** Si alguien renombra «Lugar» como «Ciudad», el menú Tarjeta deja de encontrarlo. Avisa que la página nace en blanco, pero no que el molde sigue ahí con otro nombre.
4. **No vienen ejemplos.** Un mundo nuevo no trae ningún molde de página (TPL-05 está pendiente).
5. **No viajan.** No hay forma de llevar moldes entre mundos (TPL-06 está pendiente). El ZIP del mundo es un respaldo y no se puede volver a cargar.
6. **«Las fichas no cambian» no es del todo cierto.** Las listas de tipos y rarezas de objetos, y las categorías de habilidades, se leen del molde en vivo: editarlas cambia las fichas al instante, y al borrar el molde la ficha se queda sin ellas.
7. **La documentación promete de más.** DATA_MODEL §3.6 describe `description` y `role` en `templates`; esas columnas no existen.

## 4. Propuesta

### Un concepto, dos tablas

La pantalla y las palabras se unifican; las tablas no. `sheet_templates` y `templates` guardan cosas muy distintas (campos con fórmula y versión contra bloques y textos). Juntarlas pide migrar datos reales y reescribir la ficha, sin que el GM gane nada visible.

### Qué se puede moldear

| Cosa                                                            | Molde                                                        | ¿Entra?                                    |
| --------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------ |
| Personaje, NPC con números, invocación                          | De ficha                                                     | Sí, ya existe                              |
| NPC de historia, lugar, facción, evento, conocimiento, mecánica | De página                                                    | Sí                                         |
| Objeto o habilidad con reglas                                   | El Catálogo ya cumple ese papel                              | Sumar «Duplicar» ahí; no crear otro editor |
| Objeto o habilidad como página de lore                          | De página                                                    | Sí                                         |
| Criatura                                                        | Bestiario para los números, molde de página para el lore     | Sí, sin duplicar números                   |
| Resumen de sesión                                               | De página, elegido por partida                               | Sí, en una etapa posterior                 |
| Mundo entero                                                    | Un **paquete de moldes**, no una copia del mundo             | Sí, con ese límite                         |
| Mazmorra                                                        | Ya se generan; copiar pisos, salas y niebla es otro proyecto | No por ahora                               |
| Árbol con vínculos propios                                      | Hoy fijos en código y base                                   | No por ahora                               |
| Sistema de combate                                              | —                                                            | No                                         |

### Campos y secciones

- **Ficha:** como hoy, módulos con campos. Se suma **«Copiar módulo de otro molde»**: Sol lleva «Recursos» de su molde de personaje al de compañero sin rehacerlo.
- **Página:** la Infobox son los campos; los títulos y paneles, las secciones. Se edita con el editor de páginas de siempre, no con uno nuevo.

### Variantes, no herencia

Una variante es una **copia con nombre propio**: «NPC simple» y «NPC con tienda». No hay moldes que hereden de otros. Con herencia, un cambio en el de arriba llega a lugares que el GM no ve, y cada campo necesita reglas de «mío o heredado». Copiar módulos cubre casi todos los casos con mucho menos.

### Qué pasa con lo ya creado

|         | Al guardar el molde                       | Si el GM lo pide                                                                              |
| ------- | ----------------------------------------- | --------------------------------------------------------------------------------------------- |
| Fichas  | Nada, salvo las listas en vivo (se avisa) | «Aplicar»: vista previa, nunca pisa un valor, lo quitado se archiva                           |
| Páginas | Nada                                      | «Agregar los datos que faltan»: solo suma datos de la Infobox, **ocultos** y con vista previa |

En páginas no se tocan ni textos ni bloques. No hay forma segura de saber si un párrafo es del molde o lo escribió el GM.

### Compartir, exportar e importar

- Un archivo `.json` con uno o varios moldes y un número de formato. «Traer de otro mundo mío» usa el mismo camino, sin bajar nada.
- **Al exportar se limpia:** audiencias con jugadores, imágenes, audios, mapas, menciones, relaciones y fechas atadas a un calendario. Lo que estaba restringido llega como «solo GM».
- Por defecto va **solo la estructura** (títulos, nombres de campos, casillas vacías). Incluir los textos es una casilla aparte, con aviso de que pueden tener secretos.
- **Al importar** se revisa todo, se muestra qué entra y qué se quitó, y un nombre repetido se agrega como «Lugar (2)». Nunca reemplaza.
- No hay tienda pública de moldes (SPECS ya la deja fuera).

## 5. Qué tomar del Bestiario de Alejo

| Idea                                                                                                 | ¿Sirve acá?                                                                                   |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Base de fábrica en un archivo del repo, con botón «Empezar con la base» y `base_key` para no repetir | **Sí, igual.** Cargarla otra vez solo suma lo que falta                                       |
| Lo de fábrica se edita, duplica u oculta como lo propio                                              | **Sí**                                                                                        |
| Una tabla con `kind`, forma validada en la app (Zod) y tamaño y topes en la base                     | **Sí**, como patrón sobre `templates`                                                         |
| Referencias blandas: si falta algo se saltea, y se avisa dónde se usa antes de borrar                | **Sí**, para avisar en qué colecciones y fichas se usa un molde                               |
| Acciones que rechazan todo en «Ver como…»                                                            | **Sí**; las de plantillas hoy no lo revisan                                                   |
| Galería con buscador, menú por pieza y editor al costado                                             | **Sí** el diseño; sus componentes están atados al Bestiario y se copian ideas, no se importan |
| La receta se calcula al mostrar: cambiar una pieza cambia todo                                       | **No.** En páginas y fichas movería cosas en plena partida                                    |
| Multiplicar, sumar y fijar; dificultad; nombres automáticos                                          | **No.** Son de criaturas de combate                                                           |
| Guardar los moldes en `bestiary_pieces`                                                              | **No.** Otro tamaño, otras reglas y otro dueño del código                                     |

**Punto de contacto:** «Poner en la partida» (segunda parte del Bestiario) necesita un molde de mini-ficha «Criatura». Conviene que salga con el formato de archivo de la etapa 3. Lo define Alejo; este plan no toca el Bestiario.

## 6. Pantallas

```
Ajustes > Moldes                                   [Traer]  [+ Molde nuevo]
 [Buscar...]   Todos | De ficha | De página
 ┌─────────────────────┐ ┌─────────────────────┐ ┌─────────────────────┐
 │ Aventurero          │ │ Compañero           │ │ Lugar               │
 │ Ficha · personaje   │ │ Ficha · mini-ficha  │ │ Página · Lugar      │
 │ 6 módulos, 31 campos│ │ 4 módulos, 12 campos│ │ 5 datos, 4 secciones│
 │ Predeterminado      │ │                     │ │ El habitual         │
 │ 2 desactualizadas   │ │                     │ │                     │
 │ [Editar]  [...]     │ │ [Editar]  [...]     │ │ [Editar]  [...]     │
 └─────────────────────┘ └─────────────────────┘ └─────────────────────┘
 [...] = Usar · Duplicar · Aplicar · Exportar · Borrar
Ajustes > Expansiones   (sección propia)
```

```
Agregar los datos que faltan · molde Lugar
 [x] Puerto Mirlo      + Clima, + Quién manda
 [x] Fuerte Tejo       + Clima
 [ ] Aldea Brasa       ya está al día
 Los datos nuevos nacen ocultos. No se cambia ningún texto.
                                   [Cancelar]  [Agregar a 2 páginas]
```

- **Crear:** «+» > Tarjeta > Lugar. Si hay varios moldes de Lugar, usa el habitual y deja elegir otro.
- **Editar un molde de página:** abre un borrador oculto en el editor normal, con una barra «Estás editando el molde Lugar · Guardar molde · Descartar».
- **Celular:** una columna; usar, duplicar y borrar. Editar moldes sigue siendo de escritorio.

## 7. Datos y permisos

### Migraciones (las hace o las revisa Alejo)

**M1, moldes de página.** Solo suma, sobre `templates`:

- `kind`: lugar, facción, personaje, objeto, criatura, evento, conocimiento, mecánica, sesión u otro. Reemplaza la unión por nombre; los actuales se completan una vez comparando el nombre.
- `is_default` (uno por tipo y mundo), `description` y `base_key` (único por mundo).
- Función para crear un molde desde contenido ya validado. Hoy la app solo puede crearlos a partir de una página, y sin esto no hay fábrica ni importación.
- Función para guardar una página **sobre un molde por su id**, conservando colección, expansión y valores de columnas. Reemplaza a pisar por nombre.
- Tope de moldes por mundo y de tamaño para lo importado, como en el Bestiario.
- Quitar a los jugadores la lectura de `pages.template_id` (ver riesgo 2).

**M2, agregar lo que falta en páginas.** Dos funciones, vista previa y aplicar, en un solo lote del historial para poder deshacer.

**M3, sesión.** Molde de resumen por partida, y que `start_game_session` lo use al crear la página.

Cada una lleva pruebas pgTAP, respaldo y `--dry-run`. No se toca `maps` ni `map_fog`.

### Riesgos de permisos

| #   | Riesgo                                                                                                                                                                                 | Cómo se evita                                                                       |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 1   | Un dato nuevo aparece en una página **ya revelada** y los jugadores lo ven al instante                                                                                                 | Lo agregado nace siempre «solo GM», diga lo que diga el molde                       |
| 2   | Un jugador puede leer el id del molde de cada página que ve. No da el nombre, pero dos páginas con el mismo id delatan que «el panadero» salió del mismo molde que un villano conocido | M1 quita esa lectura; el GM la recibe por función                                   |
| 3   | El **nombre** de un molde de mini-ficha sí les llega a los jugadores, en la tarjeta de la mini-ficha                                                                                   | Avisarlo en el editor: «Los jugadores pueden ver este nombre» (etapa 1)             |
| 4   | Un archivo exportado lleva secretos                                                                                                                                                    | Solo estructura por defecto, y aviso al incluir textos                              |
| 5   | Un archivo importado trae contenido abierto o ids de otro mundo                                                                                                                        | Se valida, se quitan los ids y lo restringido pasa a «solo GM»                      |
| 6   | Un error o contador delata un molde                                                                                                                                                    | Solo el GM los lee (RLS, como hoy); a otros, la misma respuesta que si no existiera |
| 7   | Un molde de una expansión inactiva se cuela                                                                                                                                            | Se conserva la regla actual: la página hereda la expansión del molde                |

Pruebas: sumar un molde `CANARIO-…` al seed y recorrer el mundo como jugadora, igual que el Bestiario.

## 8. Etapas

Cada una es un PR que sirve por sí solo.

| #   | Qué sale                                                                                                                                                                                                             | Migración                                         | Depende de |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ---------- |
| 1   | **Ordenar la pantalla:** Expansiones aparte, tarjetas con resumen, buscador, una sola palabra, avisos claros (reemplazo por nombre, listas en vivo, nombre visible) y cuántas fichas usan un molde antes de borrarlo | No                                                | —          |
| 2   | **Moldes de ficha más cómodos:** duplicar y «Copiar módulo de otro molde»                                                                                                                                            | No                                                | 1          |
| 3   | **Exportar, importar y traer** moldes de ficha entre mundos propios                                                                                                                                                  | No: usa las funciones actuales de crear y guardar | 1          |
| 4   | **Moldes de página de verdad:** tipo, habitual, descripción, editar y duplicar                                                                                                                                       | M1                                                | 1          |
| 5   | **Base de fábrica:** 8 moldes de página, uno por tipo del menú, con textos cortos aprobados por Tamara y Alejo                                                                                                       | No                                                | 4          |
| 6   | **Exportar e importar** moldes de página y paquetes; ofrecer un paquete al crear un mundo                                                                                                                            | No                                                | 3 y 4      |
| 7   | **Agregar los datos que faltan** en páginas                                                                                                                                                                          | M2                                                | 4          |
| 8   | **Molde de sesión**                                                                                                                                                                                                  | M3                                                | 4          |

**Recomendación:** hacer 1 y 2 ahora, 4 y 5 juntas en el calendario de Alejo, y esperar a que la mesa las use antes de decidir 7 y 8.

**Otros riesgos**

- En la etapa 3, crear y guardar son dos pasos. Si falla el segundo hay que borrar el molde vacío.
- Los efectos de un estado usan la receta del mundo. Al importar en otro con receta distinta, se avisa cuáles no van a funcionar.
- Tamara está rehaciendo la ficha: las etapas 2 y 3 van después de ese PR para no chocar.
- Los textos de fábrica no pueden salir de mundos reales: el repo es público.

**Afuera:** herencia, campos con condiciones, moldes públicos, clonar un mundo con su contenido, moldes hechos por jugadores, moldes de mazmorra, de combate y de árbol de relaciones.

## 9. Decisiones

| #   | Pregunta                                                                              | Quién   | Recomendación                                                                              |
| --- | ------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------ |
| 1   | ¿«Molde» para todo, o «molde» y «plantilla»?                                          | Tamara  | «Molde» para todo, con «de ficha» o «de página»                                            |
| 2   | ¿Las Expansiones salen a su propia sección? El mockup las tiene en la misma, al final | Tamara  | Sí. Si no, al menos últimas                                                                |
| 3   | ¿Las páginas pueden recibir datos nuevos del molde? Ajusta E-02                       | Los dos | Sí, solo sumar, solo a pedido y siempre oculto                                             |
| 4   | ¿Variantes como copias, sin herencia?                                                 | Los dos | Sí                                                                                         |
| 5   | ¿Dos tablas o una sola?                                                               | Alejo   | Dos                                                                                        |
| 6   | ¿Listas de tipos, rarezas y categorías en vivo, o copiadas a cada ficha?              | Alejo   | En vivo, con aviso, y no dejar borrar un molde en uso                                      |
| 7   | ¿El número del 1 al 10 para reliquias va en el molde?                                 | Alejo   | Resolverlo en el PR de la ficha como dato fijo del objeto, no con campos libres por objeto |
| 8   | ¿Qué trae un mundo nuevo?                                                             | Los dos | Los moldes de ficha de hoy y un botón «Empezar con la base» para los de página             |
| 9   | ¿Cuándo entra M1?                                                                     | Alejo   | Después del 1/1, cuando ya jugaron los primeros: no es urgente                             |
