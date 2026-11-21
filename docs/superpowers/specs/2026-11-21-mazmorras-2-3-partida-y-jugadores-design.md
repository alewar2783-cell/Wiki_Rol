# Mazmorras, etapas 2 y 3 — Estado por partida y vista para jugadores (niebla)

Fecha: 2026-11-21. Pedido de la persona usuaria: «mostrar a los jugadores el mapa en una pantalla y que solo se vea lo
que hicieron, y yo desde otra pantalla ir modificando y viendo todo lo que queda». Decisiones tomadas con ella
(2026-11-21):

- **Revelado:** por sala y por puerta **y** un pincel de niebla (las dos formas).
- **Pantalla:** una sesión de jugador en otra pantalla (TV o proyector) con un modo **pantalla completa**, y cada
  jugador también puede verla en su dispositivo. Todo exige iniciar sesión (nada de enlaces sin login).
- **Qué ven los jugadores de una sala revelada:** forma y nombre, el texto para leer en voz alta y los pines que el GM
  marque como visibles.
- **Qué se recuerda por partida:** salas reveladas y visitadas, puertas abiertas/reveladas, pines resueltos y la
  posición del grupo.
- **Importante:** los mapas ya hechos NO se tocan. Nada de lo nuevo modifica `maps`, `map_fog` ni sus datos; solo
  agrega tablas y funciones propias de mazmorras. Antes de aplicar la primera migración en producción se hace una
  copia de seguridad de los datos de mapas.

Se entrega en **tres PR**: **2a** estado por partida y pantalla «Dirigir» del GM (salas, puertas, pines, grupo);
**2b** pincel de niebla; **3** vista para jugadores con tiempo real y modo pantalla.

## Cómo se decide qué partida (igual que la niebla de mapas, F9b)

- GM: la **partida en curso** de la barra superior; sin partida en curso, la pantalla «Dirigir» avisa y no deja
  cambiar nada.
- GM con «Ver como…»: la vista de jugador de esa participación, solo lectura.
- Jugador: la partida de su **participación activa** («Jugando como»); sin participación activa, la única partida que
  tenga en ese mundo o la más reciente. Nunca recibe nada de otra partida.

## Modelo de datos (migración nueva; las tablas de la etapa 1 no cambian salvo una columna)

Todas con `world_id` y claves foráneas compuestas, `created_at`/`updated_at`, auditoría y RLS **solo GM** (los
jugadores no leen ninguna tabla directamente; leen una función, ver «Vista para jugadores»).

- `dungeon_room_states(playthrough_id, room_id, revealed bool, visited bool)`, clave (partida, sala).
- `dungeon_door_states(playthrough_id, door_id, state text)`: `revealed` | `open` (sin fila = oculta si es secreta,
  visible si no lo es).
- `dungeon_pin_states(playthrough_id, pin_id, resolved bool)`.
- `dungeon_parties(playthrough_id, dungeon_id, room_id null)`: dónde está el grupo (una fila por mazmorra y partida;
  `room_id` nulo = el grupo está en la mazmorra pero sin sala marcada); borra al borrar sala (`set null`).
- `dungeon_fog(playthrough_id, floor_id, cols, rows, mask)`: la **niebla pintada** de un piso (etapa 2b): una grilla
  de bits (1 = celda revelada) sobre las casillas del piso, como `map_fog` pero con la rejilla del propio piso
  (máx. 60×60 = 450 bytes). Se borra si el piso cambia de tamaño.
- `dungeon_pins.player_visible boolean not null default false`: el GM decide qué pines ven los jugadores.
- `dungeon_events(world_id, dungeon_id, playthrough_id)`: avisos sin datos para el tiempo real (como `map_fog_events`),
  los crea un disparador de las cinco tablas de estado y se barren a la hora; los jugadores de esa partida los leen.
- Reglas en la base: la fila de estado pertenece al mundo de su partida y de su sala/puerta/pin (claves compuestas);
  solo el GM escribe; borrar una partida, sala, puerta o pin borra su estado. «Visitada» no exige «revelada» (el GM puede
  haber pasado por una sala sin mostrarla).

## Pantalla «Dirigir» del GM (etapa 2)

Una pestaña/modo más del mismo `DungeonScreen`, junto a «Editar» (son excluyentes): **«Dirigir»**. Muestra TODO (como
hoy) y encima el estado de la partida en curso: salas reveladas (borde y relleno claro), salas visitadas (marca),
puertas abiertas/reveladas, pines resueltos (tachados) y la **ficha del grupo**. Herramientas:

- **Revelar sala:** tocar una sala alterna revelada/oculta. Con el interruptor «Revelar al entrar» (activo por
  defecto) mover el grupo a una sala también la revela y la marca visitada.
- **Puertas:** tocar una puerta cicla (secreta: oculta → revelada → abierta; las demás: cerrada ↔ abierta).
- **Pines:** tocar un pin alterna «resuelto». El formulario del pin (modo Editar) gana el interruptor «Visible para
  jugadores».
- **Grupo:** arrastrar la ficha del grupo a una sala (o «Quitar al grupo»).
- **Atajos:** «Revelar todo», «Ocultar todo», «Revelar piso».
- **Pincel (2b):** revelar/ocultar casillas pintando (pincel de 1/2/3 casillas, rectángulo, relleno; deshacer);
  se guarda al soltar el trazo.
- Un contador/lista lateral («Reveladas 3/9, pines resueltos 2/7»).
- Cambios con estado optimista y vuelta atrás con aviso si la base los rechaza; se refresca como el editor.
- **Vista previa de jugador:** botón «Ver como jugadores» que dibuja la misma pantalla de jugador (etapa 3) dentro de
  la del GM, para comprobar lo que ven.

Los cambios de estado no se mezclan con los del editor (las salas y pines siguen siendo del editor).

## Vista para jugadores (etapa 3)

- **Una sola función de lectura:** `get_player_dungeon(p_dungeon_id, p_playthrough_id, p_floor_id default null)`
  (`security definer`, `search_path` vacío): comprueba que quien llama pertenece a esa partida
  (`my_playthrough_ids()`; el GM también puede, para la vista previa) y devuelve un **jsonb ya recortado**; los
  jugadores nunca tocan las tablas. Devuelve solo:
  - mazmorra: id y nombre; pisos con algo visible o con el grupo (id, nombre, tamaño, orden);
  - del piso pedido (por defecto el del grupo, o el primero con algo visible): las **casillas visibles** (máscara de la
    unión de salas reveladas y niebla pintada), y por sala **revelada**: rectángulo, nombre, tipo, luz y texto para
    leer en voz alta; **nunca** descripción, notas del GM, peligro, medidas ni nada de salas ocultas;
  - puertas visibles: reveladas/abiertas, o no secretas con una casilla vecina visible;
  - pines con `player_visible` en casillas visibles (los «sin lugar fijo» solo si su sala está revelada): tipo,
    etiqueta, cantidad y si está resuelto; **nunca** notas ni destino;
  - la sala del grupo.
- **Lista y menú para jugadores:** «Mazmorras» aparece para un jugador si hay al menos una mazmorra con algo visible o
  con el grupo en su partida (función `list_player_dungeons(p_playthrough_id)`; solo id y nombre). La lista no
  muestra mazmorras sin nada revelado.
- **Pantallas:** `/w/<mundo>/mazmorras` y `/mazmorras/<id>` sirven la vista de jugador a jugadores (y 404 si no hay
  nada visible), y siguen siendo el editor para el GM. Dibujo: el mismo SVG de la etapa 1, sin herramientas, con
  oscuridad (`--wiki-bg`) sobre lo no visible, el grupo destacado y los pines resueltos atenuados. El texto para leer
  en voz alta de la sala revelada aparece en un panel lateral/inferior y destaca la sala del grupo.
- **Tiempo real:** como la niebla de mapas: el cliente se suscribe a `dungeon_events` (postgres_changes; la RLS ya
  filtra por partida) y vuelve a pedir la función; también al recuperar el foco y al reconectar; si falla la lectura
  se conserva lo que se veía.
- **Modo pantalla:** botón «Pantalla completa» (API Fullscreen del navegador) sobre el contenedor; la vista se
  adapta (la grilla ocupa todo el alto/ancho, zoom automático «ajustar») y no muestra menús del sitio.
- El bloque «Mazmorra» de una página sigue sin mostrar nada a jugadores (fuera de alcance).

## Permisos y privacidad

- Las seis tablas nuevas son solo GM (lectura y escritura). `dungeon_events` la leen el GM y los miembros de la
  partida (sin datos). La única puerta para jugadores son `get_player_dungeon` y `list_player_dungeons`.
- El canario crece: el seed revela algunas salas de la mazmorra de prueba para «Los Lobos» (la partida de Ana) y deja
  otras sin revelar con textos `CANARIO-mazmorra…` (nombre de sala, notas, etiqueta de pin, texto para leer en voz
  alta) que Ana y Bruno nunca deben recibir, ni por red ni en el HTML; tampoco las notas del GM ni la descripción de
  las salas reveladas, ni la niebla de otra partida.
- Documentar el riesgo aceptado: como en mapas, la niebla es de ambiente; lo no revelado nunca sale de la base
  (aquí sí es seguro, porque la función recorta en el servidor).

## Pruebas

- Vitest: funciones puras de visibilidad (qué casillas, puertas y pines se ven), de la máscara del piso, del estado
  optimista y de la herramienta de pincel; acciones con mocks; vistas puras (Dirigir, jugador).
- pgTAP: cada tabla solo GM; jugadores/afuera no leen ni escriben; la función recorta (nada de notas, descripción,
  peligro, salas ocultas, pines no visibles, otra partida, otra mundo); la lista de jugadores; avisos sin datos; reglas
  de integridad y de cascada.
- e2e: el GM revela una sala y Ana (otra sesión) la ve aparecer en vivo mientras lo oculto sigue oculto; el GM mueve el
  grupo; pincel; Ana en modo pantalla completa no ve menús; el canario.

## Fuera de alcance

Enlaces de proyector sin login; revelado de escaleras entre pisos para jugadores; que los jugadores hagan cambios;
reproducir sonidos al revelar; el bloque «Mazmorra» para jugadores; copiar el estado entre partidas.

## Riesgos

- **Seguridad de la función de lectura:** es lo más delicado; se prueba con pgTAP exhaustivo y el canario.
- **Tiempo real:** depende de Supabase Realtime (como mapas); la reconsulta al recuperar el foco es la red de seguridad.
- **Tamaño:** por eso va en tres PR con revisiones separadas.
