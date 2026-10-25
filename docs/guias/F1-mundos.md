# Guía F1 — Mundos, campañas, partidas, personajes y árbol de páginas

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
| **F1.5** | Páginas: tabla `pages` (árbol, carpetas), **infraestructura de visibilidad** (audiencias, `eff_*`, `can_see`, `known_by_active`, `visible_parent_id`), crear/renombrar páginas, árbol lateral real y breadcrumbs con `???` | ⏳ siguiente |
| **F1.6** | Mover páginas arrastrando (drag & drop) y papelera | ⏳ |
| **F1.7** | Mundo demo en el seed (Eldoria, 2 campañas, 3 partidas), matriz completa de tests pgTAP (PERMISSIONS §9) y **test canario** e2e con Playwright | ⏳ |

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
