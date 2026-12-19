# Guía F1 — Mundos, campañas, partidas, personajes y árbol de páginas

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo (ROADMAP F1): crear un mundo, invitar jugadores con sus personajes, organizar páginas en un árbol
> y revelar una página solo a quien corresponda, con la seguridad probada por tests.
> **DoD:** creas un mundo con 2 campañas y 3 partidas; un jugador juega el mismo personaje en 2 partidas;
> revelas una página solo a una partida y el test canario confirma que nada más viaja, y que en la otra
> partida aparece "¡El personaje no sabe esto!".

Todo se hace **en local** (decisión 2026-10-25). Cada parte se prueba (tests + navegador) antes de pasar a la siguiente.

## Partes

| Parte | Qué | Estado |
|---|---|---|
| **F1.1** | Tablas: `worlds`, `world_members`, `campaigns`, `playthroughs`, `characters`, `participations` + reglas RLS básicas + 18 tests pgTAP | ✅ |
| **F1.2** | Auditoría desde el día uno: `change_batches`, `audit_log` y trigger en cada tabla (AUDIT-01/02/08) + 12 tests | ✅ |
| **F1.3** | Pantallas: crear mundo, "Tus mundos" en el panel, portada del mundo `/w/[slug]`, crear campañas y partidas (GM) | ✅ |
| **F1.4** | Personajes, participaciones, invitaciones por código (`join_playthrough`) y selector de participación activa + 19 tests | ✅ |
| **F1.5** | Páginas: tabla `pages` (árbol, carpetas), **infraestructura de visibilidad** (audiencias, `eff_*`, `can_see`, `known_by_active`, `visible_parent_id`), crear/renombrar páginas, árbol lateral real, breadcrumbs con `???`, editor "¿Quién puede ver esta página?" y mandar a la papelera + 29 tests | ✅ |
| **F1.6** | Mover páginas arrastrando (drag & drop) o con "Mover a…", carpeta ↔ página y pantalla de papelera (restaurar, borrar, vaciar) + 18 tests | ✅ |
| **F1.7** | Mundo demo en el seed (Eldoria, 2 campañas, 3 partidas, Lyra en 2 partidas), matriz pgTAP de `pages` (PERMISSIONS §9.1) y **test canario** e2e con Playwright, también en CI | ✅ |
| **F1.8** | Selector de **partida en curso** para el GM (HIER-09), atajo "Revelar a la partida en curso" (PERM-01b) y página de **Ajustes** del mundo (nombre, estados, personajes, miembros) + 9 tests | ✅ |

**F1 terminada** (2026-10-25). Siguiente fase: **F2 — Editor de bloques e Infobox**.

**Movido a otras fases** (dependen de cosas que aún no existen):
- "Ficha copiada" al jugar el mismo personaje en otra partida (HIER-05) → **F5**, cuando existan las fichas.
- Prueba de restaurar un respaldo (BAK-03) → **FP**, junto con los respaldos cifrados.

## Mundo demo y test canario (F1.7)

- `pnpm db:reset` carga el mundo **Eldoria** de PERMISSIONS §9.1: GM, Ana (Lyra en *Los Lobos* y en *Solo de Ana*), Bruno (Tork en *Los Lobos*, Kael en *Arena*) e Intruso (sin mundo). Contraseña de todos: `wiki-local-1234` (solo en tu PC).
- Las páginas que Ana **nunca** debe recibir llevan `CANARIO-…` en el título (oculta, de *Arena*, de Tork, carpeta oculta, papelera).
- `pnpm e2e` abre un navegador real, entra como Ana, recorre el árbol, cambia de personaje y prueba URLs ocultas. Lee **cada respuesta** del servidor: si aparece un `CANARIO-`, falla y dice dónde. Un segundo test entra como GM y comprueba que sí los ve (así sabemos que el detector funciona).
- Los tests pgTAP crean su propio mundo (`eldoria-test`) y cuentan solo sus filas, así no les afectan los datos del seed.

## Decisiones aplicadas

- Un solo GM por mundo: el creador (R-01). Se garantiza con un índice único.
- Campañas, partidas, personajes y quién juega dónde **no son secretos** para los miembros del mundo (W-06).
- Al unirse con un enlace, el jugador elige uno de sus personajes de ese mundo o crea uno nuevo (R-03). Los enlaces no caducan; el GM los anula cuando quiera.
- Las tablas hijas guardan `world_id` y claves compuestas `(id, world_id)`: la base de datos impide mezclar datos de mundos distintos.

## Cómo funciona la auditoría (F1.2)

- Cada tabla de contenido tiene un trigger `audit_row()` que anota en `audit_log` quién cambió qué, cuándo, y el valor **antes** y **después**.
- Un **lote** (`change_batches`) agrupa cambios para deshacerlos juntos. La app abre uno con `start_change_batch()` y manda su id en la cabecera `x-batch-id`. Si alguien falsifica esa cabecera con un lote ajeno, se ignora.
- Dentro de un lote, varios cambios seguidos a la misma fila quedan en **una** entrada (primer "antes", último "después"): así el historial no crece con cada autoguardado.
- Solo el GM lee el historial de su mundo; nadie puede escribirlo ni borrarlo a mano.

## Cómo funciona la visibilidad (F1.5)

- Toda página **nace oculta** (`gm`, R-06) y **no hereda** de su carpeta (S-01): revelar una carpeta no revela lo de adentro.
- El GM elige en la página: **Oculta**, **Todos los jugadores** o **Revelar a…** campañas, partidas, personajes o "personaje en una partida concreta".
- Lo que el GM elige se guarda en `visibility` + `visible_to`. Un trigger lo traduce a una lista de **participaciones** (`eff_visible_to`); si alguien se une después a esa partida, la lista se recalcula sola.
- **El secreto nunca viaja**: PostgreSQL (RLS + `get_world_tree` / `get_page_view`) filtra antes de mandar nada. Un jugador no recibe ni el título de lo que no puede ver, ni las columnas de visibilidad.
- Si una página visible está dentro de una carpeta oculta, el jugador la ve colgada del primer antepasado visible, y en la ruta aparece `???`.
- **"¡El personaje no sabe esto!"**: si ves una página gracias a otro de tus personajes, pero no al que tienes activo arriba, aparece el aviso (R-02) y un triángulo en el árbol.
- Probado en el navegador con GM, Ana (dos personajes en dos partidas) y Bruno: cada uno ve justo su parte y una URL ajena da 404.

## Cómo funcionan mover y la papelera (F1.6)

- **Orden con "índices fraccionarios"**: cada página guarda una clave de texto (`a0`, `a1`…). Para meter una entre dos, se inventa una clave que cae en medio (`a0V`), así que mover una página no obliga a renumerar a sus hermanas. La columna usa `collate "C"` para ordenar letra por letra.
- **Arrastrar** (solo el GM, en el ordenador): el cuarto de arriba de una fila = poner encima; el centro = meter dentro; el cuarto de abajo = poner debajo. En el móvil se usa **"Mover a…"** en la página.
- La base de datos impide meter una página **dentro de sí misma** o dentro de algo que está en la papelera (trigger `pages_check_parent`).
- **Papelera**: mandar una carpeta se lleva todo lo que tiene dentro con la misma hora; restaurar devuelve ese grupo junto. Si su carpeta sigue en la papelera, vuelve a la raíz.
- Lo borrado se guarda **30 días** (`purge_expired_trash()`, que el servidor lanzará con un cron en la fase FP). "Borrar para siempre" y "Vaciar papelera" piden confirmación.

## Partida en curso y Ajustes (F1.8)

- El GM elige arriba la **partida en curso** (`⚔ La guerra del norte · Los Lobos`). Se guarda en `world_members.current_playthrough_id`; si la partida se borra, queda vacía sola.
- En cada página oculta o revelada a algunos aparece **⚡ Revelar a la partida en curso**: suma esa partida a quien ya la veía (no quita a nadie).
- **Ajustes** (`/w/[slug]/ajustes`, solo el GM): nombre y descripción del mundo, estado de campañas y partidas, nombre y estado de los personajes, y **quitar a un jugador** del mundo (sus personajes se quedan). El GM no se puede quitar a sí mismo: lo impide la base de datos.
- Las invitaciones siguen en cada partida de la portada, donde se ve quién juega.
