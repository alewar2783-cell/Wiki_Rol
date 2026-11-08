# F7 — Theming Engine: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el GM dé a su mundo un aspecto propio (colores, fondo, fuentes, forma de paneles) y que cada campaña lo herede y cambie solo lo que quiera, con editor en vivo, aviso de contraste, nueve estilos listos, exportar/importar e íconos de imagen en los enlaces.

**Architecture:** Una tabla `themes` (una fila por mundo y una por campaña con solo el diferencial), escrita únicamente por funciones `security definer`. El servidor mezcla fábrica ← mundo ← campaña del contexto, valida con Zod y escribe un único bloque `:root{--wiki-…}` en el layout del mundo, sin CSS libre. El código ya usa casi solo tokens `--wiki-*`, así que cambiarlos recolorea todo. El editor vive en Ajustes con vista previa que aplica las mismas variables a un contenedor.

**Tech Stack:** Next.js 16.4 (Cache Components), React 19, TypeScript estricto, Tailwind 4, Supabase/PostgreSQL, pgTAP, Vitest, Playwright, Zod 4, `next/font/google`.

**Spec:** `docs/superpowers/specs/2026-11-08-theming-engine-design.md`

## Global Constraints

- Antes de tocar Next, leer la guía pertinente en `node_modules/next/dist/docs/` (AGENTS.md). Las lecturas de sesión van dentro de `Suspense`.
- Todo texto visible en `src/i18n/es.ts`, sección nueva `theme`, en español.
- Funciones SQL: `security definer` y `set search_path = ''`. Revocar de `public, anon`; `execute` a `authenticated` solo para lo que llama la app. Tabla nueva: RLS prendida y `revoke all` (se escribe solo por funciones).
- Migraciones nuevas, en este orden: `20261117120000_themes` y `20261117130000_theme_assets`.
- **Nunca `pnpm db:reset`.** Aplicar con `pnpm.cmd exec supabase migration up --local`, luego `pnpm.cmd db:types` y prettier sobre `src/lib/database.types.ts`. Lo nuevo del seed se carga a mano (`docker exec -i supabase_db_wiki-rol psql -U postgres`). `pnpm.cmd db:test` es seguro; un pgTAP suelto: `pnpm.cmd exec supabase test db supabase/tests/<archivo>.test.sql`. Docker Desktop encendido.
- Para cambiar una función existente, tomar su **última versión** recorriendo las migraciones y reemplazarla con `create or replace`; tocar solo lo que dice la tarea.
- Errores visibles: `errcode = 'P0001'` con el texto en `hint`; permisos `42501`; valor inválido `22023`.
- pgTAP: copiar el arranque de `supabase/tests/mini_catalog.test.sql` (usuarios, `act_as`, mundo, campaña, partida «Los Lobos»). Antes de cualquier prueba que cuente filas de `themes`, la semilla no debe molestar (los tests usan su propio mundo).
- **Nada de CSS libre:** los valores del tema solo entran al CSS tras pasar la verificación estricta de `src/lib/theme/css.ts` (colores `#rrggbb`, números acotados, fuentes por identificador).
- Colores y rangos textuales de la spec: 14 colores `#rrggbb`; `radius` 0–24; `borderWidth` 0–4; `shadow` `none|soft|strong`; `veil` 0–100; `fit` `cover|repeat|center`; contraste WCAG AA (4,5:1 texto, 3:1 elementos de interfaz y estados); el validador **avisa, no bloquea**.
- **Nunca** commitear `supabase/config.toml` ni datos de Lunaria. Datos de prueba inventados.
- Sin costos: nada que requiera tarjeta ni servicio pago.
- Al terminar cada tarea: `pnpm.cmd check`, `pnpm.cmd format:check` y, si tocó SQL, `pnpm.cmd db:test`. Un commit por tarea, terminado en `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Scripts largos: crearlos con la herramienta Write; los heredocs largos fallan en Bash.
- Avisar al usuario en español simple (es principiante) al terminar cada tramo: tareas 3, 5, 7 y 8.

## Review Focus

1. **Inyección de CSS:** un valor guardado (o importado) con `;}</style>`, `url(…)`, `expression`, claves desconocidas o fuentes fuera de la lista nunca llega al `<style>`; se descarta y queda el de fábrica. → Tareas 1, 3 y 4.
2. **Fugas por imagen:** el ícono de imagen de una página que la persona no ve, y un fondo de otro mundo, no se pueden firmar ni pedir; la mención sigue siendo «???» sin ícono. → Tareas 3, 6 y 7.
3. **Herencia y contexto:** la campaña solo pisa lo que cambió; el cambio posterior del mundo se hereda; jugador, GM con y sin partida en curso y «Ver como…» eligen la campaña correcta; el interruptor personal apaga todo. → Tareas 1, 4 y 7.
4. **Mundos existentes y temas claros:** un mundo sin fila se ve igual que hoy; un tema claro (Pergamino) no deja controles nativos oscuros ni texto ilegible en las pantallas principales. → Tareas 2, 4 y 5.
5. **Carreras y borrados:** dos guardados simultáneos del mismo tema no duplican filas; borrar una campaña borra su tema; una imagen de fondo borrada no rompe la página. → Tarea 3.

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `src/lib/theme/schema.ts` | Tipos y esquemas Zod: `Theme`, `ThemeDiff`, claves de color |
| `src/lib/theme/defaults.ts` | `FACTORY_THEME` (los valores de hoy, «Fantasía oscura») |
| `src/lib/theme/merge.ts` | `mergeTheme`, `diffAgainst`, `inheritField` |
| `src/lib/theme/css.ts` | `buildThemeCss`, `themeStyleVars`, `colorSchemeOf` (verificación estricta) |
| `src/lib/theme/contrast.ts` | `contrastRatio`, `checkContrast` |
| `src/lib/theme/fonts.ts` | Lista curada `THEME_FONTS` |
| `src/lib/theme/presets.ts` | Los nueve estilos listos |
| `src/lib/theme/transfer.ts` | `exportTheme` / `importTheme` |
| `src/lib/theme/page-icon.ts` | `parsePageIcon`, `assetIcon` (`asset:<uuid>`) |
| `src/app/fonts.ts` | Declaración de las fuentes con `next/font/google` |
| `supabase/migrations/20261117120000_themes.sql` | Tabla `themes`, `save_theme`, `reset_campaign_theme`, `set_use_world_themes`, `theme_font_ids` |
| `supabase/migrations/20261117130000_theme_assets.sql` | `can_read_asset`, límite de `pages.icon` |
| `src/server/queries/theme.ts` | `getThemeCampaignId`, `getResolvedTheme`, `getThemeAdmin`, `getUseWorldThemes` |
| `src/server/actions/theme.ts` | `saveTheme`, `resetCampaignTheme`, `setUseWorldThemes` |
| `src/app/w/[worldSlug]/imagen/[assetId]/route.ts` | Ruta estable que firma imágenes del mundo |
| `src/components/theme/*` | Editor, vista previa, controles, interruptor personal |
| `src/components/pages/page-icon-view.tsx`, `page-icon-form.tsx` | Mostrar y elegir el ícono de una página |

---

### Task 1: Núcleo del tema (TypeScript puro)

**Files:**
- Create: `src/lib/theme/schema.ts`, `defaults.ts`, `merge.ts`, `css.ts`, `contrast.ts`, `fonts.ts` y un `*.test.ts` por cada uno.

**Interfaces:**
- Produces (nombres exactos, los usan todas las tareas siguientes):
  - `COLOR_KEYS` (14: `bg, canvas, panel_bg, panel_border, panel_header_bg, panel_header_fg, text, text_muted, link, link_missing, accent, success, warning, danger`), `type ColorKey`, `type ThemeColors = Record<ColorKey, string>`.
  - `type ThemeFonts = { display: string; body: string }`, `type ThemeShape = { radius: number; borderWidth: number; shadow: "none" | "soft" | "strong" }`, `type ThemeBackground = { assetId: string | null; fit: "cover" | "repeat" | "center"; veil: number; fixed: boolean }`, `type Theme = { colors; fonts; shape; background }`, `type ThemeDiff` (cada grupo parcial).
  - `themeSchema`, `themeDiffSchema` (Zod, `strictObject`, colores `/^#[0-9a-f]{6}$/i`), `parseTheme(raw: unknown): Theme | null`, `parseThemeDiff(raw: unknown): ThemeDiff` (descarta lo inválido en vez de fallar).
  - `FACTORY_THEME: Theme` con los valores de `src/styles/theme-tokens.css` (`bg #14161c`, …, `link_missing #ff8a7a`), fuentes `cinzel`/`inter`, forma `{radius: 6, borderWidth: 1, shadow: "none"}`, fondo `{assetId: null, fit: "cover", veil: 70, fixed: true}`.
  - `mergeTheme(base: Theme, diff: ThemeDiff): Theme`, `diffAgainst(base: Theme, edited: Theme): ThemeDiff` (solo claves distintas), `fieldIsInherited(diff: ThemeDiff, group: keyof Theme, key: string): boolean`, `inheritField(diff: ThemeDiff, group: keyof Theme, key: string): ThemeDiff`.
  - `buildThemeCss(theme: Theme, worldSlug: string): string` y `themeStyleVars(theme: Theme, worldSlug: string): Record<string, string>` (mismas variables como objeto de estilo para la vista previa), `colorSchemeOf(colors: ThemeColors): "light" | "dark"` (por luminancia de `bg`).
  - `contrastRatio(a: string, b: string): number`, `type ContrastIssue = { id: string; foreground: ColorKey; background: ColorKey; ratio: number; required: number }`, `checkContrast(colors: ThemeColors): ContrastIssue[]` (parejas: `text`/`canvas`, `text`/`panel_bg`, `text_muted`/`canvas`, `text_muted`/`panel_bg`, `link`/`canvas`, `link`/`panel_bg`, `panel_header_fg`/`panel_header_bg`: 4,5; `accent`/`canvas`, `success`/`panel_bg`, `warning`/`panel_bg`, `danger`/`panel_bg`: 3).
  - `THEME_FONTS: { id: string; label: string; category: "lectura" | "fantasia" | "maquina" | "manuscrita" | "terror" | "pixel" | "sans" }[]` (las 19 de la lista: `inter, lora, eb-garamond, cormorant-garamond, merriweather, playfair-display, roboto-slab, cinzel, medievalsharp, uncial-antiqua, almendra, im-fell-english, special-elite, orbitron, rajdhani, caveat, creepster, press-start-2p, vt323`), `isFontId(id: unknown): id is string`, `fontVar(id: string): string` → `var(--font-<id>)`.

- [ ] **Step 1: Pruebas que fallan.** Un archivo de prueba por módulo. Casos obligatorios: (a) `mergeTheme` — una campaña con solo `{colors: {accent}}` deja el resto del mundo, y si el mundo cambia otro color la campaña lo hereda; `diffAgainst` devuelve solo lo distinto y `mergeTheme(base, diffAgainst(base, t))` es igual a `t`. (b) `buildThemeCss` — contiene `--wiki-accent:#d4a24c` con la fábrica; **inyección**: un tema con `bg: "#000;}</style><script>"`, `fonts.display: "x;}"`, `fit: "cover;}"`, clave de color desconocida y `assetId: "x\") ;}"` produce un CSS sin esos textos y con los valores de fábrica en su lugar; no aparece `<`, `url(` salvo la del fondo válido (`/w/<slug>/imagen/<uuid>`), ni `;}` dentro de un valor. (c) `colorSchemeOf`: fábrica → `dark`, `#f4ecd8` → `light`. (d) `contrastRatio("#000000","#ffffff")` ≈ 21 y `("#777777","#ffffff")` ≈ 4,48 (menor a 4,5 → aviso); `checkContrast(FACTORY_THEME.colors)` → `[]` (si la fábrica genera algún aviso, **ajustar el valor de fábrica mínimamente, no la regla**, y anotarlo en el ledger como ruling). (e) `parseTheme` rechaza un color de tres dígitos y un `radius` de 99; `parseThemeDiff` descarta lo inválido y conserva lo válido. (f) `THEME_FONTS` sin ids repetidos, todos en minúsculas y guiones.
- [ ] **Step 2:** `pnpm.cmd exec vitest run src/lib/theme` → FAIL (módulos inexistentes).
- [ ] **Step 3: Implementar** los módulos con las firmas de arriba. `buildThemeCss` arma las variables solo desde claves conocidas; cada valor pasa por un verificador (`/^#[0-9a-f]{6}$/i`, enteros acotados, `isFontId`, uuid para `assetId`); un valor inválido se reemplaza por el de `FACTORY_THEME`. Variables: `--wiki-bg`, `--wiki-canvas`, `--wiki-panel-bg`, `--wiki-panel-border`, `--wiki-panel-header-bg`, `--wiki-panel-header-fg`, `--wiki-text`, `--wiki-text-muted`, `--wiki-link`, `--wiki-link-missing`, `--wiki-accent`, `--wiki-success`, `--wiki-warning`, `--wiki-danger`, `--wiki-radius` (px), `--wiki-border-width` (px), `--wiki-shadow` (`none`, `0 1px 3px rgb(0 0 0 / 0.25)`, `0 4px 14px rgb(0 0 0 / 0.45)`), `--wiki-font-display`, `--wiki-font-body` (`fontVar`), `--wiki-bg-image` (`url("/w/<slug>/imagen/<uuid>")` o `none`), `--wiki-bg-veil` (`<veil>%`), `--wiki-bg-fit`, `--wiki-bg-attachment`, más `color-scheme` en `:root`. El `worldSlug` también se valida (`/^[a-z0-9-]{1,100}$/`).
- [ ] **Step 4:** `pnpm.cmd exec vitest run src/lib/theme` → PASS.
- [ ] **Step 5: Commit** `feat(theme): theme model, merge, css builder and contrast checks`.

---

### Task 2: Estilos listos, exportar/importar y tokens de forma

**Files:**
- Create: `src/lib/theme/presets.ts`, `transfer.ts`, `presets.test.ts`, `transfer.test.ts`
- Modify: `src/styles/theme-tokens.css`, `src/app/globals.css`

**Interfaces:**
- Consumes: Tarea 1.
- Produces: `type ThemePreset = { id: string; name: string; theme: Omit<Theme, "background"> & { background: Omit<ThemeBackground, "assetId"> } }`, `THEME_PRESETS: ThemePreset[]` (ids `fantasia-oscura, pergamino, sci-fi, terror, pixel, steampunk, bosque, maritimo, cyberpunk`), `presetToTheme(preset: ThemePreset): Theme` (sin imagen de fondo), `exportTheme(theme: Theme): string` (JSON con `{"wikiRolTheme": 1, colors, fonts, shape, background: {fit, veil, fixed}}`, sin `assetId`), `importTheme(text: string): { ok: true; theme: Theme } | { ok: false; error: string }` (error en español usando `es.theme.import.*`; `assetId: null`).

- [ ] **Step 1: Pruebas que fallan.** `presets.test.ts`: hay 9 ids únicos; el primero es igual a `FACTORY_THEME` (salvo el fondo); **cada estilo valida con `themeSchema` y `checkContrast(colors)` devuelve `[]`**; las fuentes de cada uno están en `THEME_FONTS`; `pixel` usa `press-start-2p` o `vt323` y `radius: 0`; `pergamino` tiene `colorSchemeOf === "light"`. `transfer.test.ts`: ida y vuelta (`importTheme(exportTheme(t))` ≡ `t` con `assetId: null`), archivo que no es JSON, versión `2`, color roto y campo extra → `ok: false` con texto en español.
- [ ] **Step 2:** correr → FAIL.
- [ ] **Step 3: Implementar.** Definir los nueve estilos con colores elegidos para cumplir AA (ajustar hasta que la prueba pase; no relajar la prueba). Descripciones de ánimo: Pergamino claro y cálido; Sci-fi frío y nítido; Terror rojo sombrío; Pixel con esquinas sin redondear y fuente de píxeles; Steampunk latón y cobre sobre marrón; Bosque verdes y tierra; Marítimo azules profundos y beige de mapa; Cyberpunk casi negro con magenta y cian. Textos de `importTheme` en `es.theme.import` (se agregan en la Tarea 5; aquí crear la sección `theme` mínima con `import: { notJson, wrongVersion, invalid }`).
- [ ] **Step 4: Tokens en CSS.** En `theme-tokens.css` agregar a `:root` los valores de fábrica de `--wiki-border-width: 1px`, `--wiki-shadow: none`, `--wiki-font-display: var(--font-cinzel)`, `--wiki-font-body: var(--font-inter)`, `--wiki-bg-image: none`, `--wiki-bg-veil: 70%`, `--wiki-bg-fit: cover`, `--wiki-bg-attachment: fixed`. En `globals.css`: `--font-display` y `--font-sans` del `@theme inline` pasan a leer `var(--wiki-font-display)` / `var(--wiki-font-body)`; `body` usa `font-family: var(--wiki-font-body), system-ui, sans-serif` y un fondo en dos capas (`linear-gradient(color-mix(in srgb, var(--wiki-bg) var(--wiki-bg-veil), transparent), color-mix(in srgb, var(--wiki-bg) var(--wiki-bg-veil), transparent)), var(--wiki-bg-image)` con `background-color: var(--wiki-bg)`, tamaño/repetición según `--wiki-bg-fit` y `background-attachment: var(--wiki-bg-attachment)`); quitar `html { color-scheme: dark }` (ahora lo pone `buildThemeCss`; la fábrica sigue siendo oscura: dejar `color-scheme: dark` en `:root` de `theme-tokens.css`). Agregar la clase `.wiki-surface { border-width: var(--wiki-border-width); box-shadow: var(--wiki-shadow); }`.
- [ ] **Step 5:** `pnpm.cmd exec vitest run src/lib/theme` y `pnpm.cmd check` → PASS. Comprobar en el navegador (`preview_start` «wiki») que la portada y un mundo se ven **igual que antes** (los valores de fábrica no cambiaron nada).
- [ ] **Step 6: Commit** `feat(theme): ready-made styles, export/import and theme css tokens`.

---

### Task 3: Base de datos — temas, permisos de imágenes y límite de íconos

**Files:**
- Create: `supabase/migrations/20261117120000_themes.sql`, `supabase/migrations/20261117130000_theme_assets.sql`, `supabase/tests/themes.test.sql`, `supabase/tests/theme_assets.test.sql`, `src/lib/theme/db-fonts.test.ts`
- Modify: `src/lib/database.types.ts` (regenerado)

**Interfaces:**
- Produces (SQL): tabla `public.themes (id, world_id, campaign_id, colors jsonb, fonts jsonb, shape jsonb, background jsonb, preset text, updated_by, updated_at)` con único `(world_id, coalesce(campaign_id, '00000000-…'))`, FK a mundo y campaña con `on delete cascade`, política `themes_select_member` (`world_id = any(my_world_ids())`), trigger de auditoría y `set_updated_at`; `theme_font_ids() returns text[]`; `save_theme(p_world_id uuid, p_campaign_id uuid, p_colors jsonb, p_fonts jsonb, p_shape jsonb, p_background jsonb, p_preset text) returns void` (upsert; solo GM; valida todo); `reset_campaign_theme(p_world_id uuid, p_campaign_id uuid) returns void` (borra la fila de esa campaña); `profiles.use_world_themes boolean not null default true`; `set_use_world_themes(p_enabled boolean) returns void`; `can_read_asset` ampliada; `pages.icon` acepta `asset:<uuid>`.

- [ ] **Step 1: pgTAP `themes.test.sql` (falla).** Mundo con GM, Ana (jugadora), Bruno, un segundo mundo ajeno y dos campañas. Casos: (1) un miembro lee las filas de su mundo y uno de afuera, ninguna; (2) Ana no puede `save_theme` (42501); (3) el GM guarda el tema base y queda 1 fila; guardar otra vez no duplica (sigue 1) y cambia el valor; (4) el GM guarda una campaña solo con `colors = {"accent": "#aa0000"}` y la fila guarda solo eso; (5) rechazos `22023`: color `#12345`, clave de color desconocida, fuente fuera de `theme_font_ids()`, `radius` 99, `shadow` «xl», `fit` «zoom», `veil` 101, campaña de **otro** mundo, `assetId` de una imagen de **otro** mundo, `assetId` que no es imagen; (6) `reset_campaign_theme` borra solo esa campaña; (7) al borrar la campaña (borrado real) su tema desaparece; (8) `set_use_world_themes(false)` cambia el perfil propio y no el de otro; (9) auditoría: `audit_log` registra el guardado. Para un par de caminos «carrera»: dos `save_theme` seguidos del mismo `(mundo, campaña)` conservan una sola fila (el índice único lo asegura).
- [ ] **Step 2: pgTAP `theme_assets.test.sql` (falla).** (1) Un miembro (Ana) puede `can_read_asset` de la imagen de **fondo** del tema de su mundo; alguien de otro mundo, no; (2) una imagen usada como ícono (`pages.icon = 'asset:<uuid>'`) de una página **visible** para Ana: puede leerla; si la página es solo del GM: no; si la página está en la papelera: no; (3) `pages.icon` acepta `asset:<uuid válido>` y un emoji, y rechaza `asset:no-es-uuid` y un texto de 17 letras; (4) el GM lee todo como siempre.
- [ ] **Step 3:** correr ambos → FAIL.
- [ ] **Step 4: `20261117120000_themes.sql`.** Tabla, índice único, RLS (`enable row level security`, `revoke all` y solo `grant select` a `authenticated`), política de lectura, triggers, columna de `profiles` (el perfil se lee por la política que ya existe; `revoke update` de esa columna al rol directo y solo por la función), `theme_font_ids()` con los 19 ids de `THEME_FONTS` (inmutable), una función interna `theme_is_valid(...)` (claves permitidas con `jsonb_object_keys`, regex `#rrggbb`, rangos, fuente en la lista, `assetId` uuid de una `assets` de ese mundo con `kind = 'image'` y `deleted_at is null`) usada por `save_theme`, y las tres funciones públicas. `save_theme`: `if not (p_world_id = any (public.my_gm_world_ids()))` → `42501`; campaña distinta de null debe ser del mundo; upsert con `on conflict ((world_id, coalesce(campaign_id, …))) do update`. Errores de validación con `errcode = '22023'`.
- [ ] **Step 5: `20261117130000_theme_assets.sql`.** (a) `create or replace function public.can_read_asset` partiendo de la **última versión** (la de `20261116130000_mini_viewer.sql`) con dos ramas `or exists` nuevas: `themes t where t.background ->> 'assetId' = p_asset_id::text and t.world_id = any (public.my_world_ids())` y `pages p where p.icon = 'asset:' || p_asset_id::text and p.deleted_at is null and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)`. (b) Reemplazar el check de `pages.icon` (`pages_icon_check`): `icon is null or char_length(icon) <= 16 or icon ~ '^asset:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'`.
- [ ] **Step 6:** `pnpm.cmd exec supabase migration up --local`, `pnpm.cmd db:types`, prettier de los tipos. Correr los dos pgTAP → PASS, y `pnpm.cmd db:test` completo → PASS.
- [ ] **Step 7: Guarda de sincronía.** `src/lib/theme/db-fonts.test.ts` lee `20261117120000_themes.sql` y comprueba que cada id de `THEME_FONTS` aparece en el arreglo de `theme_font_ids()` y viceversa. Correr → PASS.
- [ ] **Step 8: Commit** `feat(theme): themes table, save functions, asset and icon permissions`. **Aviso al usuario (tramo 1: base lista).**

---

### Task 4: Aplicar el tema en el mundo

**Files:**
- Create: `src/server/queries/theme.ts`, `src/server/actions/theme.ts`, `src/server/actions/theme.test.ts`, `src/app/fonts.ts`, `src/app/w/[worldSlug]/imagen/[assetId]/route.ts`, `src/components/theme/theme-toggle.tsx`, `src/components/theme/theme-toggle.test.tsx`
- Modify: `src/app/layout.tsx`, `src/app/w/[worldSlug]/layout.tsx`, `src/components/shell/topbar.tsx` (si hace falta para ubicar el botón), `src/i18n/es.ts`

**Interfaces:**
- Consumes: Tareas 1 y 3.
- Produces:
  - `getThemeCampaignId(world: WorldContext, viewAs: { id: string } | null): Promise<string | null>` — «Ver como» → la campaña de esa participación (vía `participations → playthroughs.campaign_id`); si no, jugador → su participación activa; GM → su partida en curso; sin ninguna → `null`.
  - `getResolvedTheme(worldId: string, campaignId: string | null): Promise<Theme>` — lee las dos filas, `parseTheme`/`parseThemeDiff`, `mergeTheme(FACTORY_THEME ← mundo ← campaña)`.
  - `getUseWorldThemes(): Promise<boolean>`.
  - `saveTheme(raw: { worldSlug: string; campaignId: string | null; theme: unknown; preset?: string | null }): Promise<ThemeOutcome>` donde `type ThemeOutcome = { ok: true } | { ok: false; error: string }`; en el mundo guarda el tema completo, en una campaña guarda `diffAgainst(mundo, tema)`; `resetCampaignTheme({ worldSlug, campaignId })`; `setUseWorldThemes({ enabled })`. Todas se niegan en «Ver como…» (`es.dice.errors.viewAs`) y traducen `42501`→`es.theme.errors.onlyGm`, `22023`→`es.theme.errors.invalid`.
  - `fontClassNames: string` (las clases `variable` de todas las fuentes) en `src/app/fonts.ts`.

- [ ] **Step 1: Pruebas que fallan.** `theme.test.ts` de acciones (mocks de `getWorldContext`, `getViewAs` y del cliente Supabase, como `minis.test.ts`): guardar en el mundo manda `p_campaign_id: null` y el tema completo; guardar en una campaña manda **solo el diferencial** respecto del mundo (con el mundo con `accent` distinto y el tema editado cambiando solo `text`, el diferencial lleva solo `text`); un tema inválido devuelve el error `invalid` **sin** llamar a la base; «Ver como…» no llama a la base. `theme-toggle.test.tsx`: con `enabled` muestra «Aspecto: tema del mundo» y `aria-pressed="true"`; al tocar llama `setUseWorldThemes({enabled: false})`.
- [ ] **Step 2:** `pnpm.cmd exec vitest run src/server/actions/theme.test.ts src/components/theme` → FAIL.
- [ ] **Step 3: Queries y acciones.** Según Interfaces. `getResolvedTheme` descarta (con `parse*`) lo que no valide. Ninguna acción acepta CSS: `theme` se vuelve a validar con `themeSchema`.
- [ ] **Step 4: Fuentes.** `src/app/fonts.ts`: una constante `next/font/google` por cada entrada de `THEME_FONTS` (excepto las que ya están: Cinzel, Inter, JetBrains Mono, que se conservan), `variable: "--font-<id>"`, `subsets: ["latin"]`, `display: "swap"`, **`preload: false`** y el `weight` que exija cada familia no variable (`MedievalSharp`, `Creepster`, `Press Start 2P`, `VT323`, `Uncial Antiqua`, `Almendra`, `Special Elite`, `IM Fell English`: `"400"`; el compilador avisa si falta alguno). Exportar `fontClassNames`. `src/app/layout.tsx` la agrega al `className` de `<html>` (una sola vez; Cinzel/Inter/JetBrains Mono siguen como están).
- [ ] **Step 5: Layout del mundo.** En `WorldFrame` (`w/[worldSlug]/layout.tsx`), tras `getViewAs`: `const [useThemes, campaignId] = …`, `theme = useThemes ? await getResolvedTheme(world.id, await getThemeCampaignId(world, viewAs)) : null` y, si hay tema, un `<style>` con `dangerouslySetInnerHTML={{ __html: buildThemeCss(theme, world.slug) }}` como primer hijo de `AppShell`. Comentario que explique por qué es seguro (solo sale de `buildThemeCss`, que reverifica todo). Poner `<ThemeToggle>` en `topbarExtra` (GM y jugador). Textos en `es.theme.toggle`.
- [ ] **Step 6: Ruta de imagen.** `route.ts` (`GET`): carga el mundo con `getWorldContext` (404 si no), pide `getImageUrls([assetId])` (la RLS de `assets` decide), y responde `302` a la URL firmada (`?t=thumb` → miniatura) con `Cache-Control: private, max-age=300`; si no hay URL, `404` sin cuerpo. `assetId` debe ser uuid (si no, 404). Prueba Vitest de la ruta con mocks: uuid inválido → 404; sin URL → 404; con URL → 302 a esa URL.
- [ ] **Step 7:** Vitest en verde. Aplicar a mano un tema de prueba en la base local (`insert into themes …` con acento distinto) y verificar en el navegador (`preview_start` «wiki»): el color cambia, **un mundo sin fila se ve igual**, el interruptor lo apaga y lo enciende, y un valor malo guardado a mano (`#zzzzzz`) no rompe la página. Borrar el tema de prueba.
- [ ] **Step 8: Commit** `feat(theme): apply world and campaign themes in the world layout`.

---

### Task 5: Editor de temas (Ajustes → Temas)

**Files:**
- Create: `src/components/theme/theme-editor.tsx`, `color-controls.tsx`, `font-controls.tsx`, `shape-controls.tsx`, `background-control.tsx`, `preset-picker.tsx`, `contrast-warnings.tsx`, `theme-preview.tsx`, `src/lib/theme/editor-model.ts` y pruebas (`editor-model.test.ts`, `theme-editor.test.tsx`)
- Modify: `src/app/w/[worldSlug]/ajustes/page.tsx`, `src/server/queries/theme.ts` (`getThemeAdmin`), `src/i18n/es.ts`

**Interfaces:**
- Consumes: Tareas 1–4 (`useImageUpload`, `uploadImage` existentes para el fondo).
- Produces: `getThemeAdmin(worldId: string): Promise<{ base: Theme; campaigns: { id: string; name: string; diff: ThemeDiff }[] }>` (campañas sin las de la papelera); en `editor-model.ts`: `type EditorTab = { campaignId: string | null; name: string }`, `effectiveTheme(base: Theme, diff: ThemeDiff | null, draft: Theme): Theme`, `applyPresetToTab(preset: ThemePreset, tab): { theme: Theme }` (reemplaza **todo**, conservando el fondo actual del mundo) y `isDirty(a: Theme, b: Theme): boolean`.

- [ ] **Step 1: Pruebas que fallan.** `editor-model.test.ts`: aplicar un estilo en una campaña reemplaza todos sus cambios; `isDirty` detecta un cambio de color y no uno de orden de claves. `theme-editor.test.tsx` (`renderToStaticMarkup` o React Testing con los mocks que usa el repo para `next/navigation` y las acciones): pestaña «Mundo» más una por campaña; en una campaña un color no tocado muestra «heredado del mundo» y uno cambiado «cambiado» con el botón «Volver a heredar»; con un color de texto ilegible aparece el aviso de contraste con la proporción y los dos colores; **Guardar** llama `saveTheme` con `campaignId` correcto; **Restablecer** vuelve al guardado; **Exportar** produce el JSON de `exportTheme`; **Importar** con un archivo roto muestra el error en español y no cambia el borrador.
- [ ] **Step 2:** correr → FAIL.
- [ ] **Step 3: Implementar.** Estado de borrador por pestaña en el cliente; `ThemePreview` es una página de ejemplo (panel con cabecera, infobox con tabla de propiedades, tabla, mención con ícono, callout y botón de dados) dentro de un `div` con `style={themeStyleVars(draft, worldSlug)}` y `data-theme-preview` — así no toca el resto de la pantalla. Controles agrupados como la spec («Fondo y lienzo», «Paneles», «Texto y enlaces», «Acento y estados»), `<input type="color">` + texto `#rrggbb`. Fondo: subir con `useImageUpload(worldId)`, `fit`, `veil`, `fixed`, quitar. Fuentes: `<select>` con `THEME_FONTS` agrupadas por categoría y muestra de texto. Forma: radio, borde, sombra. Contraste: `checkContrast` sobre el borrador, lista con `role="status"`. Guardar → `saveTheme` → `router.refresh()`. En el móvil (< 768 px) mostrar `es.theme.desktopOnly` en lugar del editor. Todos los textos en `es.theme`.
- [ ] **Step 4: Ajustes.** Nueva `Section` «Temas» en `ajustes/page.tsx` con `getThemeAdmin` dentro del `Promise.all` existente.
- [ ] **Step 5:** Vitest en verde. Verificar en el navegador como GM (`gm@wiki.local`): abrir Ajustes → Temas, cambiar un color y ver la vista previa en vivo, ver el aviso de contraste con un texto casi igual al fondo, guardar y comprobar que el mundo cambia; en la pestaña de una campaña cambiar solo el acento y ver «cambiado» y «heredado»; aplicar «Pergamino» y revisar las pantallas principales (página, ficha, Ajustes, dados) por controles nativos oscuros o texto ilegible; exportar e importar. Dejar el tema de la base local como estaba (borrar lo creado).
- [ ] **Step 6: Commit** `feat(theme): theme editor with live preview, contrast warnings and presets`. **Aviso al usuario (tramo 2: ya se puede cambiar el tema).**

---

### Task 6: Forma de los paneles y auditoría de colores fijos

**Files:**
- Modify: componentes con `bg-wiki-panel` (lista exacta con `grep -rln "bg-wiki-panel" src/components src/app`), los cinco `bg-black/50`, `src/components/theme/theme-preview.tsx`

- [ ] **Step 1: Prueba que falla.** `src/lib/theme/surfaces.test.ts`: lee con `fs` los archivos de componentes de contenido (paneles de Ajustes, infobox, tabla de colecciones, tarjeta de galería, bloque panel y callout, tarjeta de mini-ficha) y comprueba que su contenedor principal lleva la clase `wiki-surface`. Lista cerrada de archivos dentro de la prueba, con una frase de por qué cada uno.
- [ ] **Step 2:** correr → FAIL.
- [ ] **Step 3: Aplicar `wiki-surface`** a esas superficies (sin tocar el resto de los bordes de 1 px). Revisar los cinco `bg-black/50` (capas oscuras de diálogos): dejarlos, son overlays a propósito; anotarlo en un comentario junto al primero.
- [ ] **Step 4:** Vitest en verde. Probar en el navegador con `radius 0`, `borderWidth 3` y sombra «marcada» que paneles, infobox y tablas lo reflejan y que un botón o un campo (no superficies) no cambian.
- [ ] **Step 5: Commit** `feat(theme): shape tokens reach content surfaces`.

---

### Task 7: Íconos inline (emoji o imagen)

**Files:**
- Create: `src/lib/theme/page-icon.ts`, `page-icon.test.ts`, `src/components/pages/page-icon-view.tsx`, `page-icon-form.tsx`, `page-icon-view.test.tsx`
- Modify: `src/lib/blocks/rich-text.ts` (+ `rich-text.test.ts`), `src/components/editor/mention-menu.tsx`, `src/components/search/search-dialog.tsx`, `src/components/collections/collection-table.tsx`, `collection-gallery.tsx`, `src/components/infobox/value-editors.tsx`, `src/components/links/backlinks.tsx`, `src/components/links/mention-preview.tsx`, `src/app/w/[worldSlug]/p/[pageId]/page.tsx`, `src/server/actions/pages.ts`, `src/i18n/es.ts`

**Interfaces:**
- Produces: `parsePageIcon(icon: string | null): { kind: "none" } | { kind: "emoji"; text: string } | { kind: "image"; assetId: string }`, `assetIcon(assetId: string): string` (`asset:<uuid>`), `<PageIconView icon worldSlug size? />` (emoji como texto con `aria-hidden`, imagen como `<img src="/w/<slug>/imagen/<id>?t=thumb" alt="" width height loading="lazy">` de ≈ 1.2 em), `setPageIcon(raw: { worldSlug: string; pageId: string; icon: string | null }): Promise<{ ok: true } | { ok: false; error: string }>` (GM; emoji ≤ 16 letras, o `asset:<uuid>` de una imagen **de ese mundo**; `null` quita).

- [ ] **Step 1: Pruebas que fallan.** `page-icon.test.ts`: un emoji, `asset:<uuid>` válido, `asset:xyz`, `null` y texto largo. `page-icon-view.test.tsx`: el emoji sale como texto; la imagen como `<img>` con `alt=""` y la ruta estable; `none` no dibuja nada. `rich-text.test.ts`: una mención con `icon: "asset:<uuid>"` renderiza un `<img>` dentro del enlace antes del título, y una mención `hidden` **no** lleva ícono ni imagen; una con emoji sigue renderizando `🏰 Título` como hoy. Acción `setPageIcon` (Vitest con mocks): rechaza `asset:` de un asset de otro mundo y un emoji de 17 letras.
- [ ] **Step 2:** correr → FAIL.
- [ ] **Step 3: Implementar** `page-icon.ts` y `PageIconView`; en `rich-text.ts` el renderizador de la mención devuelve `["a", attrs, ["img", {…}], " ", label]` cuando el ícono es una imagen (con `worldSlug` de las opciones) y mantiene el texto con emoji; reemplazar los usos de `.icon` listados en **Files** por `PageIconView` (ver cada sitio con `grep -n "icon" <archivo>`; `ExpansionBadge` y plantillas **no** son páginas y quedan como están).
- [ ] **Step 4: Selector del ícono.** `PageIconForm` en la página (junto a `RenamePageForm`, solo GM y no en «Ver como…»): un campo para escribir un emoji, «Subir imagen» (`useImageUpload`, ícono comprimido a la miniatura) y «Quitar»; guarda con `setPageIcon` y `router.refresh()`. Textos en `es.theme.pageIcon`.
- [ ] **Step 5:** Vitest en verde. En el navegador: como GM poner un emoji y luego una imagen a una página y ver el ícono en una mención del texto, en el selector de menciones (`@`), en la búsqueda (Ctrl+K), en backlinks y en una tabla de colección; como Ana, ver el ícono en lo visible y comprobar que en un `???` no aparece nada. Quitar los íconos de prueba.
- [ ] **Step 6: Commit** `feat(theme): page icons as emoji or image in every link and mention`. **Aviso al usuario (tramo 3: íconos listos).**

---

### Task 8: Semilla, e2e y canario

**Files:**
- Modify: `supabase/seed.sql`, `supabase/tests/*` que cuenten temas o íconos (solo si la semilla los rompe)
- Create: `e2e/themes.spec.ts`

- [ ] **Step 1: Semilla (todo inventado).** Un tema del mundo Eldoria con el acento `#c9a24a` y el texto de fábrica; un tema de la campaña «La guerra del norte» que solo cambia `accent` a `#b04a4a` y `shape.radius` a 2; una imagen `assets` falsa (`e1d00000-0000-4000-8000-000000000f77`, sin archivo en Storage) usada como `pages.icon = 'asset:e1d00000-0000-4000-8000-000000000f77'` de la página oculta «El traidor» (`e1d00000-0000-4000-8000-000000000112`), que ya tiene una mención en una página visible. Cargar lo mismo a mano en la base local. Correr `pnpm.cmd db:test` y, si algún pgTAP cuenta filas de `themes` o `assets`, hacer que parta limpio (como se hizo con las mini-fichas).
- [ ] **Step 2: Flujos (`e2e/themes.spec.ts`, modo serial, nombres con `run`, limpieza al final; copiar arranque de `e2e/minis.spec.ts`).** (1) El GM cambia el color de acento del mundo en Ajustes → Temas, guarda, y Ana, **al recargar**, tiene `getComputedStyle(documentElement).getPropertyValue("--wiki-accent")` igual al nuevo (y antes no); el GM lo restablece. (2) En Los Lobos Ana ve el acento de la campaña (`#b04a4a`) y el GM sin partida en curso ve el del mundo; al cambiar el mundo, la campaña conserva su acento. (3) Interruptor personal: Ana lo apaga y vuelve el acento de fábrica; al encenderlo vuelve el del tema. (4) Exportar descarga un `.json` válido y una importación rota muestra el error. (5) El GM pone un emoji a una página y Ana lo ve en la mención. (6) **Canario:** Ana y Bruno recorren páginas, búsqueda, backlinks, el selector de menciones y el catálogo; nunca reciben `e1d00000-0000-4000-8000-000000000f77` ni piden `/w/eldoria/imagen/e1d00000-0000-4000-8000-000000000f77` con éxito (404), mientras el GM sí lo recibe (control con `watchLeaks`); la mención a «El traidor» sigue siendo «???» sin imagen.
- [ ] **Step 3:** `pnpm.cmd e2e -g "Temas"`, iterar, y después `pnpm.cmd e2e` completo (aislar y repetir si un test de dados flaquea por carga; el registro local de tiradas por encima de 50 puede hacer fallar dos canarios viejos: no es de esta fase).
- [ ] **Step 4: Commit** `test(theme): end-to-end flows and icon canary`. **Aviso al usuario (tramo 4: pruebas completas).**

---

### Task 9: Documentación, publicación y cierre

**Files:**
- Create: `docs/guias/F7-temas.md`
- Modify: `docs/ROADMAP.md`, `docs/DESIGN.md` (§2 y §5), `docs/DATA_MODEL.md` (`themes`, íconos, `use_world_themes`), `docs/PERMISSIONS.md` (fila de temas e imágenes), `docs/superpowers/specs/2026-11-08-theming-engine-design.md` (estado: aprobada e implementada)

- [ ] **Step 1:** Documentos y memoria del proyecto (`project-wiki-rol-docs.md`, `MEMORY.md`): guía F7 con «Qué probar» paso a paso (cambiar el acento; una campaña que cambia solo el acento; Pergamino; el interruptor personal; exportar/importar; ícono con imagen), y las decisiones (nada de CSS libre, íconos en `pages.icon` como `asset:<uuid>`, las 19 fuentes).
- [ ] **Step 2:** `pnpm.cmd check`, `pnpm.cmd format:check`, `pnpm.cmd db:test`, `pnpm.cmd e2e` → todo PASS.
- [ ] **Step 3:** Revisión final de toda la rama por un revisor nuevo (Sonnet), con este plan, la spec y el Review Focus; arreglar lo Crítico e Importante en una pasada, cada arreglo con su prueba.
- [ ] **Step 4:** Abrir el PR (`feat/f7-temas`), `get_status` y vincularlo, esperar el CI en verde.
- [ ] **Step 5:** `pnpm.cmd exec supabase migration list` (deben faltar solo las dos migraciones nuevas), `db push --dry-run` y, con el CI verde, `pnpm.cmd exec supabase db push --yes`; luego `git stash push -m cfg supabase/config.toml`, `gh pr merge --rebase --delete-branch`, `git checkout main`, `git pull`, `git stash pop`.
- [ ] **Step 6: Aviso al usuario:** F7 publicada; qué probar en Vercel; y qué sigue (F8).
