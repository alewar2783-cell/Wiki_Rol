# F11b — Línea de tiempo del mundo (diseño)

Segunda de las cuatro entregas de la F11. Requisitos: TL-03, TL-04, TL-05, TL-06, TL-07, DB-09. Usa los calendarios y el número de día de la F11a.

## Para qué

Ordenar la historia común del mundo (eras, guerras, reyes), verla en orden en PC y celular, y que los jugadores consulten solo lo que ya saben. Es la base de la entrega 3 (lo que hace cada partida) y de la 4 (misiones).

## Objetivos

- Varias líneas de tiempo por mundo, cada una con su calendario y sus carriles.
- Eventos de un día o con duración, con precisión de año, mes o día.
- Zoom de milenios a días, arrastrar y «ir a fecha»; en celular, lista por fecha.
- Cada evento puede enlazar a una página; los jugadores ven solo lo revelado.
- Vista «Línea de tiempo» en las colecciones.

## Fuera de alcance

Eventos de partida, inicio de campaña, «hoy», «En tu partida…», copiar a varias partidas y convertir en historia (F11c). Misiones (F11d). Mover eventos arrastrándolos. Eventos en el buscador o en el grafo. Exportar la línea como imagen.

## Enfoques

Hay uno solo razonable: **componente propio** (ya decidido en STRUCTURE, ADR-005), porque las librerías de líneas de tiempo trabajan con el calendario real y no con calendarios inventados. Las cuentas (escala, marcas del eje, apilado, agrupado) van en un motor puro `src/engines/timeline`, probado sin navegador.

## Datos

Migración nueva `20261202*`.

- `timelines`: `id`, `world_id`, `calendar_id` (obligatorio), `name` (1–80), `description` (≤ 500), `position`, visibilidad (nace `all`: **un jugador solo recibe una línea si ve algún evento en ella**, y los eventos nacen ocultos; el GM igual puede ocultar la línea entera).
- `timeline_lanes`: `id`, `world_id`, `timeline_id`, `name` (1–60), `color` (lista fija), `position`. Tabla aparte, no JSON, para poder filtrar filas. Sin visibilidad propia: **un jugador solo recibe un carril si ve algún evento en él**, así el nombre de un carril secreto no se filtra.
- `timeline_events`: `id`, `world_id`, `timeline_id`, `lane_id` (opcional; al borrar el carril el evento queda sin carril), `title` (1–120), `summary` (≤ 500), `page_id` (opcional), `start_day`, `end_day` (opcional, ≥ inicio), `precision` (`year`|`month`|`day`), `expansion_id`, visibilidad (nace `gm`).
- Visibilidad efectiva como los pines de un mapa: `combinar(línea, evento)` recortada por la expansión.
- **Los jugadores no leen estas tablas directamente** (así no reciben el id de una página oculta): leen solo con `list_timelines(world, p_as_participation)` y `get_timeline(id, p_as_participation)`. `get_timeline` respeta «Ver como…», no manda eventos ocultos, y si la página enlazada no se ve manda «???» sin id ni título.
- Escribir, solo el GM. Auditoría en las tres tablas.
- Un calendario usado por una línea de tiempo no se puede borrar (se suma a la regla de la F11a).
- Límites: 20 líneas por mundo, 30 carriles y 2000 eventos por línea.

F11c agregará `playthrough_id` y la copia entre partidas; no se adelantan columnas ahora.

## Pantallas

**Línea de tiempo** (`/w/[slug]/linea`; la entrada «Cronología» de la barra lateral, hoy apagada, pasa a «Línea de tiempo»):

```
Línea de tiempo: [Historia general ▾]   [Lista | Línea]  [Ir a fecha]  [− +]
              1100 E.H.          1150              1200
Reino Norte   ●Fundación      ▬▬▬▬Guerra del Paso▬▬     ●Caída de Varn
Imperio               ●Coronación                 ●Edicto (3)
General       ●Cataclismo
```

- Las eras se pintan como franjas de fondo con su nombre.
- Zoom con botones, rueda o pellizco; se arrastra para desplazarse.
- Eventos que se pisan se apilan; muy alejado, se agrupan («3 eventos») y al tocar el grupo se acerca.
- Tocar un evento abre su detalle: fecha, texto corto, enlace a la página (con vista previa al pasar el cursor) y, para el GM, editar.
- En celular arranca en **Lista**: eventos ordenados por fecha, con separadores por era y filtro por carril.
- Sin ninguna línea: el GM ve «Crear línea de tiempo»; si no hay calendario, «Primero creá un calendario». El jugador, «Todavía no hay nada».

**Carga (GM):**
- Desde la línea: «Nuevo evento» (título, fecha, fin opcional, carril, texto corto, página opcional, quién lo ve).
- Desde una página: «Agregar a la línea de tiempo», con el título y el enlace ya puestos.
- En la vista Lista se pueden marcar varios y cambiar «quién lo ve» de una vez.
- Líneas y carriles se crean, renombran, ordenan y borran desde la misma pantalla; la línea tiene además «quién la ve» (si está oculta, al revelar un evento se avisa).
- El formulario del evento permite elegir una expansión, como en los mapas; activar o desactivar la expansión actualiza sus eventos.

**Colecciones:** vista nueva «Línea de tiempo»: se elige una columna «Fecha»; cada entrada es un punto con su título. Las entradas sin fecha se listan aparte. Usa los datos que la colección ya filtra por permisos. La columna elegida se guarda en la vista, y se les envía a los jugadores solo si ven esa columna.

## Enlace oculto

Si el jugador ve el evento pero no la página, ve título, fecha, texto y «???». Desde ese «???» puede pedir información como en el resto de la wiki (mismo botón y mismo límite). El pedido actual solo sabe salir de una página o un bloque, así que se amplía: puede salir de un evento, y la bandeja del GM y «Mis solicitudes» lo muestran como «Desde la línea de tiempo: título del evento».

## Pruebas

- Motor: escala ida y vuelta, marcas del eje en cada nivel de zoom, apilado, agrupado, fechas negativas.
- pgTAP: un jugador no recibe eventos ocultos, carriles vacíos para él, ni el id o título de una página oculta; otro mundo no ve nada; límites; borrar calendario en uso.
- e2e y canario: el GM crea línea, carriles y eventos y revela uno; el jugador lo ve y el título secreto no aparece en ninguna respuesta; en celular sale la lista.

## Entrega

Guía `docs/guias/F11b-linea-de-tiempo.md`, docs actualizados, PR, CI verde, respaldo, `db push`, merge y Vercel.

## Decisiones

Elegidas por la usuaria: carriles que crea el GM; cargar desde la línea y desde la página; eventos sin página con texto corto; vista en colecciones; nacen ocultos; varias líneas por mundo; enlace oculto como «???».

Decisiones mías (revisalas): un carril sin eventos visibles no se le muestra al jugador; se mueve un evento editándolo, no arrastrando; los eventos no aparecen en el buscador ni en el grafo; borrar es definitivo con confirmación (queda en la auditoría); los límites.
