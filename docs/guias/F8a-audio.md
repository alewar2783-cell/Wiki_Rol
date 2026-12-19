# Guía F8a — Audio persistente (bloque, propiedad y mini-reproductor)

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo (ROADMAP F8, primera mitad): que el GM suba música y sonidos al mundo, los ponga en una página o en la ficha
> de un NPC, y que **el audio siga sonando al navegar**. La spec y el plan están en
> `docs/superpowers/specs/2026-11-09-f8a-audio-design.md` y `docs/superpowers/plans/2026-11-09-f8a-audio.md`.

## Qué hay

| Qué | Dónde |
|---|---|
| **Formatos y límites** — mp3, ogg, wav, m4a; rechazo de más de 20 MB, aviso desde 10 MB | `src/lib/audio/files.ts` |
| **Subida directa a Storage** — permiso, confirmación y URL firmada | `src/server/storage/audio.ts`, `src/server/actions/audio.ts`, `src/components/audio/use-audio-upload.ts` |
| **Ruta estable** `/w/<slug>/audio/<assetId>` (302 a la URL firmada, 404 sin permiso) | `src/app/w/[worldSlug]/audio/[assetId]/route.ts` |
| **Estado del reproductor** (Zustand): una pista, origen, tiempo, volumen, bucle, vistas montadas | `src/stores/audio.ts` |
| **El único `<audio>`** y el mini-reproductor | `src/components/audio/audio-player-host.tsx`, `mini-player.tsx` (montado en `src/app/layout.tsx`) |
| **Controles de un bloque o propiedad** (conectados al reproductor global) | `src/components/audio/audio-controls.tsx`, `audio-block-player.tsx`, `property-audio.tsx` |
| **Bloque `audio`** del editor y de la vista | `src/components/editor/audio-block.tsx`, `block-view.tsx` |
| **Propiedad de tipo `audio`** (Infobox y colecciones) | `infobox-editor.tsx`, `infobox-view.tsx`, `table-cell.tsx` |
| **Service worker** de caché | `public/sw.js`, `public/audio-sw-range.js` |
| **Base de datos** | `supabase/migrations/20261118120000_audio_enum.sql`, `…120100_audio.sql`, `…120200_audio_blocks_gm_only.sql` |

## Decisiones

- **Una sola pista** (AUD-04): los bloques y propiedades **nunca** reproducen por su cuenta; le piden la pista al
  reproductor global (`play(track, origin)`). Si la vista de origen está en pantalla, sus controles se conectan al
  reproductor (progreso y bucle); si no, aparece el **mini-reproductor** abajo a la izquierda.
- **Subida directa**: un audio pesa hasta 20 MB y Vercel corta las peticiones de ~4,5 MB, así que el navegador sube
  directo a Storage con una URL firmada. El servidor **no se fía** del navegador: después lee el tamaño y el tipo reales
  del objeto antes de registrarlo. Como Storage solo deja leer un objeto cuando ya existe su fila en `assets`, la fila se
  crea primero (con tamaño 0) y se completa tras comprobar; si no cumple, se borra el archivo y la fila queda en la papelera.
- **Sin nombre de archivo**: el título empieza vacío (lo escribe el GM; sin título se ve «Audio») para no filtrar
  spoilers como `traidor_final.mp3`.
- **Cache sin abrir puertas**: el service worker guarda cada audio una vez por dispositivo, pero **antes de servirlo**
  le pregunta a la ruta estable si esta sesión tiene permiso (`redirect: "manual"`: casi no pesa). Sin permiso, 404 y se
  borra la entrada. Al cerrar sesión se vacía la caché y lo que el reproductor recordaba. No hay reproducción sin conexión
  (eso es la PWA de la F12).
- **Tras recargar**: el mini aparece en pausa con la última pista y su minuto (el navegador no deja sonar solo). Si esa
  pista ya no se puede leer, el error aparece al darle play.
- **Permisos**: un audio no tiene visibilidad propia; se lee si se ve el bloque (o su portada) o la propiedad que lo usa,
  del mismo mundo. Solo el GM sube audios y solo el GM puede crear bloques `audio` (disparador en la base: los jugadores
  escriben bloques en sus diarios y, sin esto, uno podría apuntar a un audio oculto cuyo id conoce).
- **Primera reproducción**: el worker baja el archivo entero y lo guarda mientras suena; hasta que termine no se puede
  adelantar más allá de lo ya cargado. Desde la segunda vez se sirve con soporte de adelantar y retroceder.

## Qué probar a mano (local y en Vercel)

1. Como GM, en una página: escribí `/audio`, elegí un mp3 o wav, ponele título y portada, dale play: aparecen la barra
   de progreso, el tiempo y «Repetir».
2. Sin recargar, navegá a otra página (por el árbol): sigue sonando y aparece el mini-reproductor abajo a la izquierda;
   «Volver al origen» te devuelve al bloque y el mini se esconde.
3. Reproducí otro audio: reemplaza al primero. Cerrá el mini con la X.
4. En la ficha de un NPC: Infobox → Añadir propiedad → tipo **Audio** (por ejemplo «Voz»): subilo y reproducilo.
5. Revelá la página a una partida y entrá como jugador: lo escucha; si el GM lo vuelve a ocultar, la siguiente
   reproducción da «No se pudo reproducir».
6. Recargá con un audio sonando (F5): el mini vuelve en pausa en el mismo minuto.
7. **Solo en Vercel/móvil**: probá en **Safari/iOS** y en Chrome de Android (el e2e solo corre Chromium): empezar con un
   toque, adelantar, y que el audio siga con la pantalla apagada.
8. En DevTools → Application → Cache Storage: `wiki-audio-v1` tiene cada audio una vez; la segunda reproducción no baja
   nada de Storage.

## Pruebas

- **Vitest** (`src/lib/audio`, `src/stores`, `src/server/storage`, la ruta, `src/components/audio`,
  `audio-block.test.tsx`, `infobox-view.test.tsx`): límites y formatos, persistencia local, store (una pista, vistas
  montadas, reintento), subida y confirmación (incluida la confirmación repetida), ruta estable, controles y mini,
  `Range` del worker y limpieza al cerrar sesión.
- **pgTAP** (`supabase/tests/audio_assets.test.sql`): quién lee un audio (bloque visible/oculto/en página oculta/borrado,
  portada, propiedad, otro mundo, GM, afuera), que un jugador no registre audios y que solo el GM cree bloques `audio`.
- **e2e** (`e2e/audio.spec.ts`): subir y reproducir, mini-reproductor, reemplazo de pista, Ana escucha lo revelado,
  propiedad de audio, service worker (una descarga, segunda desde la caché, sin permiso → 404 y se borra) y el
  **canario**: un audio oculto del seed (`e1d00000-0000-4000-8000-000000000f90`, título «CANARIO-audio-oculto») nunca
  llega a Ana ni a Bruno, y pedir su archivo da 404, mientras que el GM sí lo recibe.

## Lo que queda para más adelante

- Panel de **uso de almacenamiento** en Ajustes con aviso al 80 % y limpiar archivos huérfanos (subidas cortadas).
- Reemplazar un audio mientras suena deja el viejo sonando sin controles visibles; cambiar el título o «Repetir» con el
  bloque sonando no llega a la pista en curso; el recuerdo del reproductor no está ligado a un usuario (solo se borra al
  cerrar sesión); índice para la portada en `can_read_asset`; coste del service worker (una consulta de permiso por
  adelantar, el archivo entero en memoria para servir un rango); foco visible y tamaño táctil de los botones del mini.
- Los bloques de **imagen** tienen el mismo hueco que cerró el disparador de audio (un jugador puede insertar uno que
  apunte a una imagen oculta cuyo id conoce): conviene extender el disparador.
- AUD-05 (audio sincronizado del GM, F12) y la PWA con reproducción sin conexión (F12).
