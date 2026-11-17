# Mazmorras 1b — Contenido y descripciones al azar

Fecha: 2026-11-17. Pedido por la persona usuaria tras probar la etapa 1 (editor del GM): «faltaría poder generar
aleatoriamente contenido y descripciones de salas». Decisiones tomadas con ella: las descripciones salen de **tablas de
frases propias** (gratis, sin internet; nada de IA de pago) y el generador completa **pines, peligro e iluminación,
medidas y texto para leer en voz alta**. Sigue siendo solo del GM. No empieza las etapas 2 y 3.

## Objetivo

1. «Generar piso» (ya existe) puede, además de salas, pasillos y puertas, **rellenar cada sala** con contenido.
2. En la ficha de una sala, en modo edición, un botón **«Generar contenido»** rellena esa sola sala.

## Qué se genera por sala

`generateRoomContent({ roomType, w, h, seed })` (función pura, mismo resultado con la misma entrada) devuelve:

- `danger` y `light`, coherentes con el tipo de sala (la entrada y el descanso son seguros; el jefe es mortal; los
  pasillos, los tesoros y las cámaras varían con peso).
- `lengthText`, `widthText`, `heightText`: **1 casilla = 1,5 m** (decisión mía, a revisar). Largo = lado mayor, ancho =
  lado menor, alto según el tipo (2,5 a 4 m; el jefe 5 a 8 m). Formato español con coma y unidad: «4,5 m».
- `description` (≤ 4000) y `readAloud` (≤ 4000): frases armadas combinando tablas por tipo de sala, luz y un detalle
  (olor, sonido, mobiliario…). La descripción es para el GM (2–3 frases); el texto para leer en voz alta es corto (1–2
  frases) y solo dice lo que los personajes perciben, sin revelar trampas ni secretos.
- `pins`: lista de `{ kind, label, quantity, notes, dx, dy }` según el tipo de sala (ejemplos: jefe → 1 enemigo fuerte
  «cantidad 1» + 2–4 esbirros + loot; tesoro → 1–3 loot + a veces trampa; cámara → 0–3 grupos de enemigos, a veces
  loot, acertijo, objeto o PNJ; descanso → objeto/PNJ; pasillo → a veces trampa; entrada → a veces nota). Etiquetas de
  tablas por tipo de pin (los enemigos escalan con el peligro de la sala). Posición: casillas distintas dentro de la
  sala (`0 ≤ dx < w`, `0 ≤ dy < h`); si no alcanzan las casillas, los que sobran van «sin lugar fijo» (`dx`, `dy` nulos).
  Nunca más de **40 pines** por sala ni cantidades fuera de 1–999.
- No genera escaleras (`stairs`): enlazan pisos y las coloca la persona.

Todos los textos de las tablas van en `src/lib/dungeons/content-tables.ts` (español rioplatense, sin voseo forzado:
son frases descriptivas), separados de la lógica para poder ampliarlos. El generador de números aleatorios
(mulberry32) pasa a `src/lib/dungeons/prng.ts` y lo usan `generator.ts` y el nuevo módulo; **el resultado de
`generateFloor` no puede cambiar** (sus pruebas con semillas lo vigilan).

## Base de datos (una migración nueva, `20261124120000_dungeon_generated_content.sql`)

- `replace_floor_content(p_floor_id, p_rooms, p_doors)`: misma firma, **acepta claves opcionales** en cada sala:
  `danger`, `light`, `length_text`, `width_text`, `height_text`, `read_aloud`, `description` y `pins` (arreglo de
  `{dx, dy, kind, label, quantity, notes}`). Sigue siendo atómica, `security invoker`, solo GM. Los valores fuera de
  rango los rechazan las restricciones de las tablas (nada se guarda).
- `replace_room_content(p_room_id uuid, p_content jsonb) returns void`: `security invoker`, solo GM; actualiza los
  campos de contenido de esa sala (los mismos de arriba, salvo nombre, tipo y rectángulo) y **reemplaza sus pines**,
  en una transacción; una sala inexistente o ajena responde `42501`.
- pgTAP: el GM puede ambas; Ana y Bruno no (`42501`); un valor inválido (peligro `x`, 41 pines, cantidad 0) no cambia
  nada; `replace_floor_content` sin las claves nuevas se comporta como antes.

## Servidor (`src/server/actions/dungeons.ts`)

- `generateFloorContent({ worldSlug, floorId, roomCount, seed, withContent? })`: `withContent` por defecto `true`; si
  es `true`, cada sala (incluidos pasillos) lleva su contenido (semilla de la sala derivada de la semilla del piso y
  del índice de la sala). Devuelve lo mismo que hoy (`placed`).
- `generateRoomContent({ worldSlug, roomId, seed? })` (acción nueva): solo GM y fuera de «Ver como…»; lee `room_type`,
  `w`, `h` de la sala; sin semilla elige una al azar (`Math.random` está bien en la acción); llama a
  `replace_room_content`; traduce errores como el resto; `refresh()`.
- Esquemas zod en `src/lib/dungeons/schema.ts` (`generateInput` gana `withContent` opcional; el nuevo input de sala).

## Pantalla

- Diálogo «Generar piso»: casilla **«Incluir contenido y descripciones de las salas»** (marcada por defecto). El aviso
  de que reemplaza el piso sigue igual (ya dice que se pierden salas, puertas y pines).
- Ficha de sala en modo edición (`room-form.tsx` o el panel de pines): botón **«Generar contenido»** (`data-room-generate`)
  que pide confirmación si la sala ya tiene pines o textos («Esto reemplaza la descripción, el texto para leer, las
  medidas, el peligro, la luz y los pines de esta sala. ¿Seguir?») y, al terminar, refresca la ficha sin perder la
  selección. Mientras trabaja, el botón queda desactivado. Los errores salen en el aviso de siempre
  (`data-dungeon-error`).
- Textos nuevos en `src/i18n/es.ts` (sección `dungeons`).

## Pruebas

Vitest: determinismo (misma entrada → igual), 300 semillas × todos los tipos de sala × tamaños (1×1, 2×2, 6×5, 1×12):
valores dentro de los cerrados de la base, ≤ 40 pines, cantidades 1–999, posiciones dentro de la sala y sin repetir
casilla, textos no vacíos y ≤ 4000, medidas con formato «N m» o «N,5 m», y que el jefe siempre trae un enemigo y la
entrada nunca trae enemigos; `generateFloor` sin cambios; acciones con mocks (jugador, «Ver como…», sala ajena,
semilla opcional, `withContent` por defecto, error de la base); vistas puras del diálogo y de la ficha. pgTAP como
arriba. e2e: «Generar piso» con contenido deja alguna sala con descripción en su ficha y pines en el resumen; «Generar
contenido» en una sala con pines la reemplaza (con confirmación); Ana sigue sin ver nada (el canario cubre esto ya).

## Documentación

Actualizar `docs/guias/mazmorras-1-editor.md` (sección nueva y «qué probar a mano»), DATA_MODEL (las dos funciones),
PERMISSIONS, DESIGN, STRUCTURE, QUESTIONS (decisiones de esta mejora) y ROADMAP.

## Fuera de esta mejora

IA de pago, que el contenido dependa de un «nivel» o de monstruos reales de un bestiario de la wiki, escala configurable
de metros por casilla, volver a generar solo los pines, deshacer la generación, generar nombres de sala.

## Riesgos

- **Calidad de los textos:** las tablas pueden sonar repetitivas; por eso se separan de la lógica y se pueden ampliar.
- **Reemplazar sin deshacer:** el botón y el diálogo piden confirmación; no hay papelera de pines.
