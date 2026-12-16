# F11d — Misiones y diario de misiones (diseño)

Cuarta y última entrega de la F11. Requisitos: QST-01 a QST-06 (y T-04, Q-01, Q-02, Q-03). Usa las partidas y los eventos de partida de la F11c.

## Para qué

El GM prepara por campaña una lista de misiones (eventos predeterminados) que no tienen fecha fija: ocurren antes o después según lo que pase en cada grupo. Cada partida lleva su propio estado de cada misión, los jugadores ven en un diario las que ya se les revelaron, y cuando una misión avanza el GM la coloca en la línea de tiempo de esa partida.

## Objetivos

- Biblioteca de misiones por campaña: título, página con la descripción, requisitos y recompensas en texto, fecha sugerida o ventana opcional, expansión opcional.
- Estado propio por partida: oculta · disponible · en curso · completada · fallida · descartada.
- Diario de misiones para los jugadores, con lo revelado de sus partidas.
- Al marcar «en curso» o «completada», proponer el evento en la línea de tiempo de esa partida.
- Enlaces «desbloquea» / «requiere» entre misiones, solo como ayuda visual.
- «Eventos predeterminados» en la línea de tiempo y en el panel de cada partida, para ver las pendientes y lanzarlas.

## Fuera de alcance

Automatismos (que una misión cambie sola de estado al completarse otra; el estado lo cambia el GM a mano, Q-02). Que los jugadores marquen misiones. Mostrar a los jugadores las fechas sugeridas. Arrastrar misiones. Misiones en el buscador o en el grafo.

## Enfoques

1. **Biblioteca + estado por partida en tablas propias** (elegido, ya previsto en `DATA_MODEL` 3.9b): `quests` (la misión, por campaña), `quest_links` y `playthrough_quests` (el estado en cada partida). Los jugadores no leen las tablas: leen con una función que ya filtra lo revelado.
2. Guardar las misiones como eventos de la línea de tiempo con estado. No sirve: una misión no tiene fecha hasta que ocurre, y las misiones se comparten entre todas las partidas con estado propio.

## Datos

Migración nueva `20261204*`.

- `quests`: `id`, `world_id`, `campaign_id`, `title` (1–120), `page_id` (opcional; la descripción larga vive en una página de la wiki), `requirements` (≤ 1000), `rewards` (≤ 1000), `suggested_start_day`, `suggested_end_day` (ventana opcional, fin ≥ inicio), `expansion_id`, `position` (texto fraccionario como en los demás). Solo el GM lee y escribe. Máximo **200 por campaña**.
- `quest_links`: `from_quest_id`, `to_quest_id` (misma campaña), `kind` (`unlocks` | `requires`); sin repetir ni enlazar una misión consigo misma. Máximo 400 por campaña.
- `playthrough_quests`: `playthrough_id`, `quest_id` (de la campaña de esa partida), `status` (`hidden` | `available` | `active` | `completed` | `failed` | `discarded`), `timeline_event_id` (opcional; si se borra el evento queda vacío), `updated_at`. **No hay fila hasta que el GM cambia el estado por primera vez: sin fila equivale a «oculta»** (así no hay que crear filas al crear misiones ni partidas).
- **Quién ve qué:** el GM, todo. Un jugador solo recibe, de **sus partidas**, las misiones cuyo estado no es «oculta» ni «descartada» (decisión: se revela al sacarla de «oculta»; no hay un segundo interruptor). Misiones de una campaña o partida en la papelera no se entregan. «Ver como…» sigue al jugador entero, como el resto de la app.
- **Lo que recibe el jugador de cada misión:** título, estado, requisitos, recompensas y su página. Si la página no se ve para él, llega `{hidden: true}` sin id ni título (como en la línea de tiempo) y puede pedir información desde ese «???». **No recibe** las fechas sugeridas, ni misiones ocultas, ni su existencia. Los enlaces solo llegan si **ambas** puntas están reveladas en esa partida.
- La página de la misión **no se revela sola** al revelar la misión (decisión de la usuaria): la visibilidad de las páginas sigue siendo del GM.
- Los jugadores **no leen** `quests`, `quest_links` ni `playthrough_quests` directo: leen con `get_quest_diary(world, p_as_participation)`. El GM lee y escribe con funciones o tablas bajo la regla de «solo el GM» (auditoría en las tres).
- `set_quest_status(partida, misión, estado)`: solo el GM; crea o actualiza la fila.
- Un evento propuesto por una misión se guarda con la acción de eventos de la F11c (evento de esa partida) y su id queda en `timeline_event_id`.

## Pantallas

**Misiones** (`/w/[slug]/misiones`, entrada nueva de la barra lateral):

- **GM:** elige una campaña; ve la biblioteca (lista de misiones con sus enlaces), puede crear, editar, ordenar y borrar misiones y enlaces, y elegir o crear la página de cada una. Elige una partida para ver el **tablero de esa partida**: cada misión con su estado y un selector para cambiarlo.
- **Jugador:** el **diario de misiones**: las misiones reveladas de sus partidas con su estado (si juega en dos partidas, agrupadas por partida), requisitos, recompensas y la descripción (o «???» con «Solicitar información»). Los enlaces «requiere» / «desbloquea» se ven solo entre misiones reveladas.
- Sin misiones: el GM ve «Crear la primera misión»; el jugador, «Todavía no tenés misiones».

**Cambiar el estado (GM).** Al pasar una misión a «en curso» o «completada» se abre el formulario de evento de la F11c **ya lleno**: título de la misión, página enlazada, fecha de «hoy» de esa partida y esa partida elegida; se puede cambiar la fecha y confirmar, o saltear. Si el evento ya existía, se ofrece actualizarlo en lugar de crear otro.

**«Eventos predeterminados».** Botón del GM en la línea de tiempo (con el filtro actual de partida) y en el tablero de cada partida: lista las misiones pendientes (oculta, disponible, en curso) con un botón «Lanzar» (la pasa a «disponible» o «en curso» con el mismo formulario de evento).

## Pruebas

- pgTAP: un jugador no recibe misiones ocultas ni descartadas, ni de otra partida, ni de campañas en la papelera; ni fechas sugeridas; la página oculta llega como `{hidden: true}` sin id ni título; enlaces solo con ambas puntas reveladas; solo el GM escribe; el límite de 200 y 400; una misión de otra campaña no se puede asignar a una partida; borrar una misión borra sus estados y enlaces.
- Vitest: reglas puras (estados que ve el jugador, agrupar por partida, pendientes, evento propuesto a partir de una misión).
- e2e y canario: el GM crea una misión, la revela a una partida y la completa proponiendo el evento; el jugador de esa partida la ve en su diario y en la línea; el jugador de la otra no ve nada, ni el título canario de una misión oculta en ninguna respuesta.

## Entrega

Guía `docs/guias/F11d-misiones.md`, docs actualizados, PR, CI verde, respaldo, `db push`, merge y Vercel.

## Decisiones

Elegidas por la usuaria: la descripción de cada misión es una página de la wiki; al pasar a «en curso» o «completada» la app **propone** el evento ya lleno; la misión se revela al salir de «oculta»; la página de la misión no se toca al revelarla.

Decisiones mías (revisalas): sin fila de estado equivale a «oculta» (no se crean filas solas); los jugadores no ven las fechas sugeridas; «el panel de la partida» del requisito QST-06 es el tablero de esa partida dentro de «Misiones»; el estado «descartada» deja de verse para los jugadores; los límites.
