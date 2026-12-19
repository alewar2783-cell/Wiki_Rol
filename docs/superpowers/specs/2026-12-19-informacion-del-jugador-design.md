# Información del jugador: anotar, vincular y ver en capas

**Estado:** aprobado por el usuario en lo de abajo; el orquestador lee la versión final (2026-12-19). Solo diseño. Todo ejemplo es inventado.

## Para qué
Un jugador oye un nombre en plena sesión («Vorn, el posadero, vende mapas»). Hoy lo anota en el Diario, pero esa nota no se une con la página del GM, y si el GM no la creó o no la reveló no hay a qué mencionar ni pedir. Esto reemplaza lo que hacían Notion y Obsidian: **cada cosa se ve en un solo lugar, en tres capas**:
1. **Base del mundo:** la hace el GM, común a todas las partidas.
2. **Cambios de esa partida:** los hace el GM sobre la base; no tocan las demás partidas.
3. **Notas del jugador:** por participación (su personaje en esa partida). Las leen él y el GM; puede compartirlas con compañeros de su partida.

Metas: anotar en segundos desde el celular, no perder nada al vincular, no sumar trabajo al GM. Anti-metas: sincronizar con Notion u Obsidian; que un jugador deduzca que existe algo oculto.

**Se reutiliza:** nota rápida y secciones del diario, menciones, solicitudes y su bandeja, visibilidad por audiencia, `can_see`/`viewer_scope`, alias, avisos. **Callejones de hoy:** el jugador no crea páginas (ROLE-09); lo no revelado no se puede mencionar ni pedir; base y notas no se juntan.

## Decisiones del usuario
- El GM siempre lee todo, también las notas privadas; donde escribe el jugador dice «Solo tú y el GM», nunca «secreto».
- La regla base → cambios de partida vale para páginas, mapas, reliquias y otros objetos.
- La ficha propia sigue la regla de las notas, y el jugador **puede cargar información antes que el GM**: la ven él y el GM, y la comparte con compañeros de su partida si quiere.
- Las cosas entregadas **quedan fijas, tal cual**: si la definición cambia, el ejemplar no cambia y la app no propone cambiarlo; el GM lo edita a mano en la ficha, con los permisos de hoy.
- Los cambios de una partida **nunca aparecen en otra, ni con el cartel** «¡El personaje no sabe esto!» (ROLE-07b), y nada indica que exista otra versión. El cartel sigue igual para la base y lo ya existente.

## Diseño
**1. Fuente propia.** Sección del diario con tipo opcional (personaje, lugar, objeto, criatura, otro); no es una página del mundo (no sale en árbol, búsqueda ni grafo de otros). La Nota rápida suma un campo opcional «sobre: Vorn» que sugiere **solo** fuentes propias y páginas que el jugador ya ve. Si el nombre coincide (sin tildes) con una fuente propia, suma ahí; si no, crea una. Sin «sobre», va al diario del día como hoy. Un índice «Cosas que conozco» las lista y filtra por tipo. Compartir usa lo que ya existe.

**2. Vincular.** Une una fuente con una página base, por participación. Lo hace el jugador (solo a páginas que ya ve, p. ej. creada con otro nombre) o el GM al responder una solicitud. Al revelarse una página, la app sugiere «¿es la misma que *Vorn*?» comparando solo las fuentes del propio jugador con páginas que ya ve. Desvincular no borra notas. **Un vínculo solo existe para quien ve la página base:** mientras siga oculta para esa participación, el vínculo no llega a nadie del lado jugador (ni a un compañero con la fuente compartida) ni deja pista. La página muestra **una sola información ya combinada** (base + cambios de su partida; sin pestañas «Base» ni «Partida») y, aparte, «Mis notas» (las compartidas, solo si el compañero también ve la página).

**3. Pedir algo que no existe en la wiki.** Una solicitud puede salir de una fuente sin página: lleva el nombre, un motivo y la fuente como prueba. En la bandeja del GM cada una se resuelve con un clic: **vincular** a una página existente, **crear la base** (borrador oculto) o **rechazar**. El vínculo queda guardado, pero **para el jugador sigue «pendiente», sin vínculo, hasta que la página se le revele**; recién entonces cambia el estado. Valen el tope de 5 y los estados de hoy (REQ-05/06).

**4. Capa 2 (opcional: sin cambios se ve la base).** Se puede **agregar** bloques para esa partida, **tapar** bloques o propiedades (visibilidad que ya existe) y **reemplazar** una propiedad o el texto de un bloque. Se guarda solo la diferencia, y cada cambio **nace oculto** con su propio estado revelado: el GM prepara «Vorn murió» antes, y mientras está oculto el jugador ve la base sin señal alguna. **Lo tapado o reemplazado no viaja:** su texto original no llega al navegador de esa partida por ninguna vía (página, `block_search`, fragmentos, backlinks, grafo, tiempo real, exportación). Si el GM edita la base después, el cambio de partida sigue mandando y el GM ve «la base cambió» con «quitar mi cambio» (volver a la base). **Vista de admin:** la capa que se edita («Base» o «Los Lobos») siempre está visible, con color; **nunca hay capa por defecto silenciosa**, y si el GM está dentro de una partida, editar la base pide confirmación. Un jugador en dos partidas ve solo la de su participación activa.

**5. Lista de control para todo tipo nuevo:** base intacta · solo diferencias · volver a la base · capa visible al editar · RLS por partida · pgTAP de que no se filtra a otra partida (con canario) · entrada en la exportación (`src/lib/export/tables.ts`). Una tabla por tipo, como mazmorras y misiones; la lectura rápida del árbol no cambia.

**6. Objetos y reliquias.** La **definición** (catálogo) tiene base y cambios de partida como una página. El **ejemplar** de la ficha (usos, nivel, equipado) es una copia entregada y **queda fija**: no hay aviso «la definición cambió» ni botón «actualizar». Puede guardar el vínculo con el origen solo como referencia para abrir su página. Ejemplo: la Daga pasa de daño 5 a 6; la de Ana sigue en 5 salvo que el GM la edite a mano. Se coordina con los PR 4 y 6 de «ficha con tu IA».

**7. Mudanza.** Lo que hoy entra como Notas (personajes conocidos, bestiario, diario) pasa a fuentes con su tipo, ocultas por defecto; las fechas viejas dependen de la spec de la IA.

## Casos de ataque (pgTAP + canario `CANARIO-…`)
1. Vincular a una página oculta, inexistente o de otro mundo: mismo error y misma demora.
2. Sugerencias, autocompletado y búsqueda: nunca incluyen páginas que no ve, su cantidad, ni un «sin resultados» distinto si hay una oculta con ese nombre.
3. Solicitud sobre algo oculto o inexistente: «pendiente» idéntico hasta que se revele; el rechazo no dice por qué. Vínculo a una página aún oculta: invisible para el jugador y su compañero.
4. Vincular una fuente ajena: 42501, igual que «no encontrada». Una fuente compartida no llega a otra partida; dejar de compartir la oculta al instante.
5. Cambios de partida: no se ven en otra partida (ni con cartel, backlinks, búsqueda, grafo, avisos, exportación o «Ver como…»); un cambio aún oculto no deja señal.
6. Buscar la palabra original de un bloque tapado o reemplazado: no encuentra la página ni un fragmento, por ninguna vía.
7. La sugerencia «¿es la misma?» no confirma nada más de la página. Menciones y backlinks desde notas privadas: solo autor y GM.

## PR (≤1 500 líneas c/u, por lo que más ayuda en la mesa)
| PR | Qué | Migración |
|---|---|---|
| 1 | Nota rápida con «sobre», fuentes con tipo, «Cosas que conozco», aviso «Solo tú y el GM» | Sí (chica) |
| 2 | Vínculo, sugerencias y «Mis notas» en la página base | Sí |
| 3 | Pedir algo que no existe + bandeja del GM | Sí |
| 4 | Mudanza de Notas a fuentes (tras la importación de la spec de IA) | No |
| 5 | Capa 2 de páginas, vista de admin y regla del cartel | Sí |
| 6 | Capa 2 de la definición de objetos y reliquias (chico) | Sí |
| 7 | Capa 2 de mapas: **necesita permiso expreso** (`maps` y `map_fog` intocables); al final | — |

Antes de cada migración: respaldo y OK del usuario.
