# El GM prepara personajes sin jugador y se los asigna después

Fecha: 2026-12-21. Migración: `20261221120000_personajes_sin_jugador.sql`.

## Para qué

Antes del 1/1 el GM carga 25 a 30 fichas (Lunaria y otras) de gente que todavía no tiene cuenta. Cada jugador
reclama la suya ese día. Hasta hoy importar ficha y Notion eran solo del dueño, y un personaje sin dueño no
tenía a nadie que lo importara.

## Cómo lo vive el GM (tres pasos)

1. **Nuevo personaje**: en la portada del mundo, dentro de la partida, escribe el nombre y entra directo a la
   pantalla «Importar ficha» (la misma de un solo botón: ficha, inventario y Notion).
2. **Importar ficha**: igual que un jugador. Lo de Notion cae en el diario del personaje, que solo ve el GM.
3. **Invitar jugador**: genera un enlace para ese personaje y lo copia. También puede **asignar o cambiar** el
   jugador a mano con un selector de los jugadores del mundo.

## Reglas

- Importar (ficha, inventario, Notion) lo hace el dueño; o el GM del mundo **solo mientras el personaje no tiene
  jugador**. Con jugador, el GM ya no importa (como hoy).
- Un personaje sin jugador necesita estar en una partida (tiene participación y ficha). «Nuevo personaje» lo
  crea en la partida donde se pulsa.
- **Enlace de personaje**: sirve una sola vez, vence a los 14 días y lo crea solo el GM. Crear uno nuevo anula
  el anterior; el GM puede anularlo en cualquier momento. Si el personaje ya tiene jugador (asignado a mano),
  los enlaces abiertos se anulan solos y ya no sirven.
- Al aceptar el enlace con la cuenta nueva: la persona entra al mundo como jugador, `player_user_id` pasa a ser
  suya y ve su participación. La ficha, el inventario y el diario con lo de Notion quedan suyos: la carpeta pasa
  a ser suya y el registro de la mudanza también (puede deshacer una tanda).
- Asignar a mano: solo a jugadores que ya son del mundo. Cambiar el jugador le quita el personaje al anterior al
  instante (deja de ser su personaje activo). «Sin jugador» también vale.
- El diario de un personaje sin jugador es privado del GM. Al asignarlo pasa a ser el diario público normal.

## Permisos (ver `docs/PERMISSIONS.md`)

- Un jugador no ve los personajes sin jugador ni sus participaciones (políticas de lectura de `characters` y
  `participations`), por lo tanto tampoco su ficha ni su diario. No hay contador ni mensaje distinto.
- `playthrough_invites` sigue siendo solo del GM: ningún jugador ve un enlace, ni el de otro ni el propio antes
  de que el personaje sea suyo. Quien tiene el código solo ve, con `get_invite_preview`, a qué personaje invita.
- Un enlace anulado, vencido, usado o de un personaje que ya tiene jugador responde igual: «Invitación no válida».
- pgTAP: `supabase/tests/personajes_sin_jugador.test.sql`. Canario: el seed trae `CANARIO-sin-jugador` (personaje
  sin jugador) y `CANARIO-enlace-personaje` (su enlace); el canario e2e navega como Ana y falla si algo llega.

## Funciones nuevas

`create_unassigned_character(partida, nombre)`, `assign_character_player(personaje, usuario|null)`,
`create_character_invite(personaje)`; ayudas internas `character_hand_over` y `character_has_player`.
Cambian: `join_playthrough` (enlace de personaje), `get_invite_preview` (devuelve `character_name`),
`sheet_import_require_owner`, `import_notion_batch`, `notion_imports_list`, `open_journal`.

## Límites conocidos

- Las fotos de Notion que sube el GM quedan en su carpeta de mudanza del almacenamiento; el registro pasa al
  jugador, pero si alguna foto no se viera al asignar, se vuelve a subir. (A confirmar en la prueba real.)
- Solo «Importar ficha» y Notion se abren al GM; el resto de la ficha ya era suya.
