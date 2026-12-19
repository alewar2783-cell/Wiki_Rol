# Rediseño completo: todo es una tarjeta

**Estado:** estilo aprobado por el usuario (2026-12-19). La última versión del mockup (paneles, lienzos, árbol, tiempo) todavía no la revisó: confirmar cada pantalla con él antes de su PR. Este documento se entiende solo, sin el mockup. Todo ejemplo es inventado.

## Para qué
Que la wiki se comporte «como un todo con módulos», se vea sobria y propia, y ande liviana en el celular de los jugadores. **«En producción» quiere decir** la mudanza de fichas completa (base de datos, pantalla, objetos y habilidades) más este rediseño completo.

**Anti-metas:** copiar el código del mockup (se portan las reglas, no el JS); desenfoque o fondos animados; sumar pantallas que el GM tenga que mantener.

## Reglas
1. **Tarjeta.** Personaje, lugar, objeto, facción, historia, evento, misión, lienzo, árbol, mapa, mazmorra y línea de tiempo tienen lo mismo: título, tipo, carpeta, visibilidad y dueño.
2. **Los contenedores referencian, no copian.** Un lienzo guarda (tarjeta, x, y); una línea de tiempo, (tarjeta, fecha); una página o una sala, una lista de ancladas. Sacar algo de un contenedor nunca borra la tarjeta.
3. **Una sola entrada** para poner algo en algún lado: `place(destino, tarjeta)`. La usan arrastrar, el botón «+», el selector y «Anclar en otro lado».
4. **Un solo selector:** buscar, filtrar por tipo y crear una nueva ahí mismo.
5. **Vínculos derivados.** Menciones, anclas, fechas, posiciones y conexiones arman el bloque «Vínculos» y el grafo. No se cargan dos veces.
6. **Un solo motor de superficie** (mover, zoom, pellizco, elegir, conectar) para lienzo, árbol y mapa.
7. **Estilo:** todo sale de las variables del tema ([DESIGN.md §2](../../DESIGN.md)). El color cálido es solo para la acción principal, lo elegido y lo pendiente. Números siempre en Source Sans 3. Íconos Phosphor, sin emojis.

## Permisos (no negociable)
- El jugador nunca ve algo oculto **ni un contador que lo incluya**: listas, buscador, selector, grafo, vínculos, números del inicio, fechas, salas y nombres de conexiones. Una carpeta que solo tiene cosas ocultas no aparece. Se filtra en la base (RLS o funciones), nunca en la pantalla.
- El jugador no ve capas «Base» ni «Partida»: ve todo combinado y, aparte, «Mis notas».
- Lo que crea el GM nace oculto.
- Lo que crea un jugador lo ven él y el GM, y lo puede compartir con su grupo. Se dice «Solo tú y el GM», nunca «secreto».
- Una conexión entre dos tarjetas solo llega a quien ve las dos puntas y la conexión.
- Manda la lista de control para tipos nuevos de [información del jugador](2026-12-19-informacion-del-jugador-design.md). Cada tabla nueva lleva RLS, pgTAP con canario y su entrada en `src/lib/export/tables.ts`.

## Los 7 puntos, uno por PR
| # | Qué | Migración |
|---|---|---|
| 1 | **Base visual:** variables, tipografías, íconos. Dados del GM secretos por defecto | No |
| 2 | **Barra, paneles, lista y celular** | Solo si el orden a mano no entra en lo que ya hay |
| 3 | **Inicio del mundo y pestañas propias** | Sí (`pinned_tabs`) |
| 4 | **Anclas, selector único y bloque «Vínculos»** | Sí (`anchors`) |
| 5 | **Motor de superficie, lienzo y árbol de relaciones** | Sí (`boards`, `board_nodes`, `board_edges`) |
| 6 | **Tarjetas y lienzos de jugadores** | Sí (RLS) |
| 7 | **Grafo con fuerzas, tiempo en tres vistas, anclas en salas y pines** | Sí |

Si un punto pasa de unas 1 500 líneas se parte en dos PR, sin mezclarlo con el siguiente. Antes de cada migración: respaldo, `--dry-run` y OK del usuario.

**1. Base visual.** Hecho en la rama de este documento. Ver «Cómo quedó el punto 1».

**2. Barra, paneles, lista y celular.**
- Arriba: selector de mundo, campaña y partida, y apartados por rol. Jugador: Wiki, Personajes y Aventura. «Catálogo» deja de ser un apartado: es un filtro por tipo.
- Varios paneles abiertos en PC; panel derecho de dados y accesos que se achica. Con poco ancho los apartados quedan en íconos y los paneles arrancan cerrados.
- Lista: buscar, ordenar a mano, A a Z o recientes, filtrar por tipo, carpetas y subcarpetas. Con filtro o búsqueda pasa a lista plana con la ruta. Sacar una carpeta deja afuera lo de adentro.
- Celular: un panel por vez, apartados abajo, dado flotante.

**3. Inicio y pestañas propias.** El inicio aparece sin paneles abiertos: números, próxima sesión y recientes. «Lienzo del mundo» se suma en el punto 5. Cada pestaña guarda sus paneles; se reordenan y se cierran; son por usuario.

**4. Anclas, selector y vínculos.** Tabla `anchors` (contenedor, tarjeta, orden, dueño). La página suma «Ancladas acá» y «Vínculos»; `links` y `backlinks.tsx` ya dan menciones y conexiones manuales.

**5. Superficie, lienzo y árbol.** `boards` (tipo, plantilla, dueño, visibilidad), `board_nodes` (tarjeta o nota suelta, x, y), `board_edges` (texto, tipo, dirección, visibilidad). Primero el lienzo; el árbol lo reutiliza con plantillas (familia, organización, militar, corte, en blanco) y «Ordenar solo». En táctil, conectar es tocar una tarjeta y después la otra.

**6. Tarjetas y lienzos de jugadores.** La tarjeta de un jugador **es** la «fuente propia» de información del jugador (PR 1 a 3 de esa spec): no se arman dos sistemas. Cambia ROLE-09.

**7. Grafo, tiempo y anclas en el espacio.** Grafo con filtros por tipo, buscar y vista local a 1 o 2 saltos. Tiempo: los mismos datos en línea, calendario y lista; arrastrar cambia la fecha (revisar primero en qué quedó F11). Anclas por sala. **Que un pin de mapa acepte cualquier tarjeta necesita permiso expreso aparte:** `maps` y `map_fog` son intocables.

Los nombres de tablas son propuesta: cada PR los valida en su diseño.

## Decisiones tomadas
| Tema | Decisión | Por qué |
|---|---|---|
| Íconos | Phosphor entero, en el punto 1 | Dos familias a la vez se notan |
| Grafo | `d3-force` con canvas, en el punto 7 | El orden actual (fcose) acomoda una sola vez, no tiene fuerzas en vivo |
| Arrastrar | Eventos nativos con mouse. En táctil, menús «Anclar en otro lado» y «Mover a una carpeta» | El arrastre nativo no anda con el dedo, y el menú además sirve con teclado |
| ROLE-09 | Cambia en el punto 6: el jugador crea tarjetas propias | Hoy solo escribe en su diario y sus fichas |
| Mostrar después una tirada secreta ya hecha | Más adelante, junto con una migración | La base no tiene cómo cambiar quién ve una tirada |

## Cómo quedó el punto 1
- **Tema de fábrica nuevo, «Noche azul».** Un mundo sin tema propio lo toma solo. Un tema ya guardado se ve igual que antes: lo que no tenía escrito se completa con la fábrica de entonces, que sigue como estilo «Fantasía oscura» (`src/lib/theme/resolve.ts`). Para pasar un mundo con tema propio al nuevo: Ajustes → Temas → «Noche azul» → Guardar.
- **Límite conocido.** La base no acepta todavía `alegreya` ni `source-sans-3` por nombre (`theme_font_ids()`). Se guardan como «lo heredado»; si una campaña las quiere sobre un mundo con otras letras, la app avisa que no se puede. Se arregla con una migración de una línea, que va con el próximo PR que lleve migraciones.
- **Íconos** generados uno por archivo desde Phosphor 2.1.1 (`scripts/iconos/`). Los pines guardan claves propias (`castle`, `tavern`…), no nombres de librería: siguen valiendo.
- **Dados.** La tirada del GM sale secreta salvo que tilde «Mostrar a los jugadores». Al cerrar el panel la casilla vuelve a destildarse. Si la app no dice quién la ve, el servidor decide lo mismo.

## Qué probar siempre
Canario, e2e de la pantalla tocada, PC y 375 px, teclado, contraste AA y peso de la página contra el punto anterior. Falta probar en un celular real: pellizco, conectar con el dedo y rendimiento del grafo.
