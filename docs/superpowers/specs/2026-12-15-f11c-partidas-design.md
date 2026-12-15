# F11c — Partidas en la línea de tiempo (diseño)

Tercera de las cuatro entregas de la F11. Requisitos: TL-08, TL-10, TL-11, TL-12, TL-13, TL-14, PG-08 (y W-02). Usa los calendarios (F11a) y las líneas de tiempo (F11b).

## Para qué

El lore del mundo es común, pero cada grupo juega su propia historia: en una partida los Lobos matan al rey y en otra no. Esta entrega deja marcar cuándo empieza cada campaña, registrar lo que pasa en cada partida sin cambiar la historia común, y que la página del rey le diga a cada grupo «En tu partida…» lo que le pasó.

## Objetivos

- El GM marca en la línea de tiempo cuándo empieza cada campaña (banderita).
- Cada partida tiene su «hoy»: la fecha en que va ese grupo.
- Los eventos pueden ser **historia común** o de **una partida**; se pueden crear en varias partidas a la vez y se pueden pasar a historia común.
- Cada jugador ve historia común + los eventos de sus partidas; el GM ve todo y filtra por campaña o partida.
- Las páginas muestran «En tu partida…» con los eventos de la partida que enlazan a esa página.

## Fuera de alcance

Misiones (F11d). Mover eventos arrastrándolos. Menciones con @ dentro del resumen de un evento (hoy es texto simple): «En tu partida…» usa solo la página enlazada. Que los jugadores vean el «hoy» o los eventos de otros grupos. Que el «hoy» oculte o muestre eventos solos (el «hoy» es solo un marcador).

## Enfoques

1. **Una columna `playthrough_id` en los eventos** (elegido). Un evento es común (vacío) o de una partida. La base filtra con ese dato además de la visibilidad que ya existe. Simple de consultar («eventos de esta partida», «En tu partida…») y de convertir (vaciar la columna).
2. Usar una audiencia personalizada («solo esta partida») sin columna. No sirve: no se puede preguntar «a qué partida pertenece» ni filtrar para el GM, y ya falla el borrado de partidas con audiencias.

## Datos

Migración nueva `20261203*`.

- `campaigns.start_day` y `playthroughs.current_day` **ya existen** vacías (F1). Se usan tal cual: el número de día es absoluto y cada línea de tiempo lo muestra con su calendario. Vacío = sin inicio / sin «hoy».
- `timeline_events.playthrough_id` (opcional, a `playthroughs`; si se borra la partida se borran sus eventos) y `timeline_events.copy_group` (opcional, un uuid que comparten las copias creadas juntas; sirve para avisar «hay N copias más»).
- **Quién ve qué**: el GM, todo. Un jugador recibe un evento común si lo ve por su visibilidad de siempre, y un evento de partida si además participa en esa partida (alguna de sus participaciones es de esa partida). «Ver como…» sigue a todo el jugador (todas sus participaciones y partidas), como el resto de la app. Los eventos de una partida o campaña en la papelera no se entregan.
- **Un evento común con fecha posterior al inicio de una campaña** (por ejemplo uno cargado antes de marcar el inicio) se sigue viendo por su visibilidad de siempre: la regla de «va a una partida» solo obliga a lo que se carga desde ahora.
- Funciones nuevas, todas para el GM salvo las de lectura:
  - `set_campaign_start(campaña, día | null)` y `set_playthrough_today(partida, día | null)`.
  - `save_timeline_event` (la de F11b) acepta `playthrough_id` y, para varias partidas, una función que crea **una copia por partida** de una vez, todo o nada, con el mismo `copy_group`. Cada copia después se edita sola.
  - `make_event_common(evento)`: pone `playthrough_id` y `copy_group` vacíos **solo en ese evento** (las otras copias quedan como estaban) y devuelve cuántas copias más existen para avisar.
  - `get_timeline` suma a lo que manda: de cada evento su partida; las **banderitas de inicio** (el GM, todas; un jugador, solo las de campañas en las que participa) y los **«hoy»** (el GM, todos; un jugador, solo los de sus partidas). Los otros grupos no se filtran.
  - `get_page_playthrough_events(página, p_as_participation)`: los eventos con esa página enlazada, de las partidas del jugador (o, para el GM sin «ver como», de todas las partidas, agrupados por partida), con las mismas reglas de visibilidad. Si la página enlazada no se ve, no devuelve nada.
- Auditoría en todo lo que cambia.

## Pantallas

**Línea de tiempo.** Arriba, un filtro «Ver: Todo · Historia común · Campaña X · Partida Y» (solo el GM; el jugador ve común + sus partidas, sin elegir). Sobre el eje:

```
                 ⚑ Los Lobos empiezan           │ hoy · Lobos
Reino Norte  ●Fundación     ▬▬Guerra▬▬   ●Coronación │   ●Los Lobos mataron al rey (partida)
```

- Banderita por campaña con inicio marcado; línea vertical «hoy» con el nombre de la partida (el GM, una por partida; si filtra una partida, solo esa).
- Los eventos de partida se distinguen de los comunes con una etiqueta con el nombre de la partida.
- GM: botones «Marcar inicio de campaña» (elige campaña y fecha) y «Mover el hoy» (elige partida y fecha). No hay otro lugar para marcar el inicio.
- Detalle de un evento (GM): «Copiar a otras partidas» y, si es de partida, «Convertir en historia del mundo» con confirmación y aviso de las copias que quedan.

**Formulario de evento (GM).** Si la fecha cae en o después del inicio de alguna campaña, aparece «¿De qué partida es?» con *Historia común*, cada partida de esas campañas, o *Varias partidas* (una copia por partida elegida). **Hay que elegir** para poder guardar. Si la fecha es anterior a todo inicio (o ninguna campaña tiene inicio), no pregunta: es historia común.

**Páginas.** Una sección «En tu partida…» (para el GM, «En la partida X…») debajo del contenido, solo si hay eventos: fecha y título de cada uno, con enlace a la línea. Para el jugador usa todas sus partidas.

## Pruebas

- pgTAP: un jugador de la partida A no recibe eventos de la B, ni su «hoy», ni la banderita de una campaña ajena; con «ver como…» igual; un evento común posterior al inicio sigue visible según su visibilidad; copias por partida todo o nada; convertir toca solo ese evento; eventos de partida en la papelera no se entregan; solo el GM escribe; límites de siempre.
- Vitest: la regla «¿hay que preguntar la partida?» según la fecha y los inicios; filtros del GM; sección «En tu partida…» sin eventos no se dibuja.
- e2e y canario: el GM marca el inicio, crea un evento de partida y copias; el jugador de esa partida lo ve en la línea y en la página «En tu partida…»; el de otra partida no ve nada de eso ni en las respuestas; un título secreto de partida no aparece en las respuestas del otro grupo.

## Entrega

Guía `docs/guias/F11c-partidas.md`, docs actualizados (también se corrige en el ROADMAP que F11a y F11b ya están en la nube), PR, CI verde, respaldo, `db push`, merge y Vercel.

## Decisiones

Elegidas por la usuaria: el inicio se marca solo desde la línea de tiempo; el formulario **pregunta** la partida y no deja guardar sin elegir; cada grupo ve su propio «hoy» y lo mueve el GM; los eventos comunes cargados antes del inicio se siguen viendo; «En tu partida…» usa solo la página enlazada; convertir en historia cambia solo esa copia.

Decisiones mías (revisalas): un jugador solo ve la banderita de inicio de las campañas en las que juega (así una campaña planeada no se adelanta); al borrar una partida se borran sus eventos; el GM, sin filtro, ve el «hoy» de todas las partidas con su nombre; «En la partida X…» para el GM agrupa por partida; no se pide que la fecha de un evento de partida sea posterior al inicio (se permiten recuerdos del pasado).
