# Auditoría de fugas en `src/` (solo lectura)

## Sospechas encontradas

1. `src/server/actions/sheet-prefs.ts:24` (`loadReminders`) y `src/server/actions/sheet-prefs.ts:57` (`loadCustomTabs`)
   - Por qué filtra: llaman a `get_sheet_reminders` y `get_sheet_tabs` sin comprobar `getViewAs(world)` ni pasar `p_as_participation`. En modo «Ver como…» (incluso como compañero), el GM sigue recibiendo recordatorios y pestañas propias privadas del dueño de la ficha.
   - Severidad: Baja (solo afecta al GM en «Ver como…»; para jugadores reales la RPC filtra).

2. `src/app/w/[worldSlug]/catalogo/page.tsx:69-78` (`CatalogContent`)
   - Por qué filtra: `getCatalogItems(world.id)`, `getCatalogAbilities(world.id)` y `getWorldMinis(world.id)` no reciben `viewAs`. Para objetos se filtra en JS (`line 86`: `all.filter((item) => item.isPublic)`), pero `abilities` (l.76) y `models` (l.78) pasan sin filtrar al cliente en «Ver como…», exponiendo habilidades y modelos ocultos del catálogo en esa vista.
   - Severidad: Baja (solo afecta al GM en «Ver como…»; para jugadores reales RLS/RPC filtran).

3. `src/app/w/[worldSlug]/fichas/[sheetId]/page.tsx:37` (`generateMetadata`)
   - Por qué filtra: `getMiniTitle(sheetId)` consulta `character_sheets` sin `viewAs`, por lo que en «Ver como…» el `<title>` puede mostrar el nombre de una mini-ficha o modelo no visible para el personaje simulado.
   - Severidad: Baja (solo afecta al GM en «Ver como…»; para jugadores reales RLS filtra).

## Áreas auditadas sin fugas hacia jugadores

- **Service role / admin / `count` sin RLS:** no se encontraron en `src/` (`src/server/supabase.ts` usa `supabasePublishableKey` y cookies de sesión).
- **Home del mundo y recientes:** `src/app/w/[worldSlug]/page.tsx` usa `getWorldTree`, `getGraph`, `listWorldSessions` y `listBoards` con RLS/`viewAs`; `Recents` (`src/components/panels/home-parts.tsx`) resuelve cada enlace contra `cards` del servidor y descarta lo que dejó de verse.
- **Árbol lateral, búsqueda y filtro por partida:** `getWorldTree` (`src/server/queries/pages.ts`), `getWorkspaceCards` (`src/server/queries/workspace.ts`), `searchWorld` (`src/server/actions/search.ts`) y `getPlaythroughScope` (`src/server/queries/playthrough-scope.ts`) delegan el filtrado en RPCs/RLS y aplican `viewAs`.
- **Ficha visual, candados, objetos e importación:** `SheetScreen` (`src/components/character-sheet/sheet-screen.tsx`) y `SheetFieldView` (`sheet-field.tsx`) solo reciben variables ya filtradas y muestran candado en `locked`; `inventory.ts`, `sheet-import.ts` y `notion-import.ts` delegan permisos en RPCs/RLS y Storage con sesión de usuario.
- **Lienzo del mundo (tableros y anclas):** `boards.ts` (queries/actions) y `anchors.ts` leen vía RPCs `security definer` (`list_boards`, `get_board`, `get_page_anchors`, `get_page_links`) con `viewAs` y devuelven `null` indistinguible ante oculto o inexistente.
