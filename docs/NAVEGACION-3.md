# Rediseño 3: navegación (selector, perfil, ventanas)

Primera prueba del dueño sobre el rediseño publicado (PR 97). El punto 1 (filtrar por partida) lo hace otra sesión; acá van los puntos 2 a 7. Todo vive en el navegador (`localStorage`, por usuario y mundo, como la mesa de trabajo de hoy): **no hay migración**.

## Qué cambia, en orden (cada paso se puede ver solo)

1. **Selector arriba a la izquierda.** El nombre del mundo/partida lleva al inicio (recientes a la izquierda, resto a la derecha: el inicio ya es así). La flechita abre un menú: cambiar de mundo, cambiar de partida (GM) o de personaje (jugador), aspecto del mundo, y «Ajustes del mundo» (Ajustes, Papelera y Auditoría para el GM). Desaparece el engranaje de la derecha.
2. **«Ver como» es un ojito** (solo GM) después del buscador.
3. **Perfil** (arriba a la derecha): un panel con foto, nombre, mis mundos, mis personajes, tamaño de letra y de interfaz (preferencias guardadas en el navegador), cerrar sesión.
4. **Ventanas cerrables y centro vacío.** Todas las ventanas del centro se cierran. Sin ninguna, el centro muestra acciones (GM: página, mapa, mazmorra, línea de tiempo, calendario, fichas) o accesos directos (jugador: mis accesos, mi ficha, mapas, diario). Salen de las tarjetas que ya manda el servidor, así que nunca ofrecen algo oculto.
5. **Cada apartado (Wiki, Personajes, Mundo, Mazmorras, Solicitudes) recuerda sus ventanas.** Al cambiar de apartado se guardan las abiertas y se restauran las suyas. Al restaurar, se descarta lo que la lista del servidor ya no trae (si el GM ocultó algo, el jugador no lo recupera). Arrastrar un apartado al centro abre su última ventana al lado: dos apartados a la vez.
6. **Ancho ajustable.** Un asa entre ventanas (ratón y teclado) cambia el ancho relativo; se recuerda.
7. **Reubicar lo del engranaje.** Papelera y Auditoría al menú de ajustes del mundo; Fichas ya está en Personajes; Calendarios pasa al grupo «Tiempo» de Mundo.

## Seguridad

- Nada oculto se guarda: el almacenamiento solo tiene direcciones. Los títulos y qué se ve los pone `cards` (RLS).
- Los paneles laterales se piden con `loadPanel`, que pasa por RLS. El proxy lleva ese pedido a la dirección del panel, solo dentro del mismo mundo; no decide permisos.
- El centro vacío y el perfil usan solo `cards` y datos del propio usuario.

## Pruebas

Vitest de la lógica pura (`src/lib/panels/workspace.ts`), lint, y al final `pnpm verificar --e2e canary` más los e2e de navegación que se toquen.

## Fuera de alcance / supuestos

- «Lienzo del mundo» a la derecha del inicio: se usa el inicio actual (campañas y miembros). No existe un lienzo todavía.
- «Wiki, Mundo y Aventura en una sola sección»: se deja como está (la pregunta queda abierta).

## Cambio posterior (mockup v3, 2026-12-21)

Tocar un apartado abre su pantalla (`/wiki`, `/personajes`, `/mundo`, `/mazmorras`, `/solicitudes`) si no tenía ventanas guardadas, y tocarlo de nuevo siempre lleva a ella; el centro vacío queda para cuando se cierra la última ventana. En el celular, Wiki y Solicitudes siguen abriendo su lista; los otros abren su pantalla y, con un segundo toque, la lista. «Aventura» pasa a llamarse «Mundo» también para los jugadores, que ven «Mazmorras» solo si la base les muestra alguna. La lógica está en `src/lib/panels/sections.ts`.
