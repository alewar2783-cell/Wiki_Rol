# CODESTYLE — Convenciones de código

> Reglas que aplican a todo el repo. Lo automatizable lo verifican ESLint, Prettier, TypeScript y CI;
> lo demás se revisa en PR. Si una regla estorba, se discute y se cambia aquí, no se ignora en silencio.

---

## 1. Idioma

| Qué | Idioma |
|---|---|
| Identificadores (variables, funciones, tablas, columnas, archivos) | **Inglés** |
| Textos de interfaz | **Español**, centralizados en `src/i18n/es.ts` (preparado para i18n) ❓ |
| Comentarios y documentación | **Español** |
| Mensajes de commit y títulos de PR | **Inglés** (Conventional Commits) ❓ |

Vocabulario fijo (no usar sinónimos en el código): `world` (mundo), `campaign` (campaña), `playthrough` (partida),
`participation` (personaje en partida), `game_session` (sesión), `member`, `character`, `page`, `folder`, `block`,
`property`, `collection`, `view`, `template`, `theme`, `link`, `mention`, `backlink`, `visibility`, `roll`, `asset`,
`map`, `pin`, `layer`, `fog`, `calendar`, `timeline`, `journal`.

---

## 2. TypeScript

- `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`.
- Prohibido `any` (usar `unknown` + validación). `as` solo con comentario que justifique.
- Tipos de BD generados (`lib/database.types.ts`); nunca se escriben a mano. Tipos de dominio derivados de ellos o de esquemas Zod (`z.infer`).
- `type` para uniones y objetos; `interface` solo si se necesita extensión/merge.
- Uniones discriminadas para variantes (bloques, propiedades, modificadores) con `switch` exhaustivo (`assertNever`).
- Funciones puras siempre que se pueda; nada de clases salvo en `engines/` si aportan claridad.
- Errores esperados como valores (`Result<T, E>` en `engines/` y Server Actions); `throw` solo para lo inesperado.

## 3. Nombres y archivos

| Elemento | Convención | Ejemplo |
|---|---|---|
| Archivos y carpetas | `kebab-case` | `dice-button.tsx`, `apply-block-ops.ts` |
| Componentes React | `PascalCase` | `DiceButton` |
| Hooks | `useCamelCase` | `useVisibleBlocks` |
| Funciones / variables | `camelCase` | `resolveVariables` |
| Constantes globales | `SCREAMING_SNAKE_CASE` | `MAX_BLOCK_DEPTH` |
| Stores Zustand | `use<Name>Store` | `useAudioStore` |
| Server Actions | verbo + objeto | `createPage`, `applyBlockOps`, `rollDice` |
| Tests | junto al archivo: `*.test.ts`; e2e en `tests/e2e/*.spec.ts` | |

Un componente por archivo. Cada `features/<x>/` expone su API pública en `index.ts`.

## 4. React y Next.js

- **Server Components por defecto.** `"use client"` solo en hojas interactivas; no subir el límite cliente innecesariamente.
- Lecturas en Server Components vía `src/server/queries/*` (con `import "server-only"`).
- Escrituras vía **Server Actions** en `src/server/actions/*`, con esquema Zod de entrada y retorno `Result`.
- Route Handlers (`app/api/*`) solo para webhooks, subidas grandes o clientes no-React.
- **Caché:** las rutas de mundo son dinámicas por usuario. Prohibido `unstable_cache`/`"use cache"` con datos de mundo salvo que la clave incluya el usuario y se haya revisado contra PERMISSIONS F-18.
- Estado: servidor → TanStack Query; UI local → `useState`; UI global → Zustand. No duplicar datos del servidor en Zustand.
- Componentes accesibles: usar primitivos Radix/shadcn; todo elemento clicable es `button` o `a`; atajos de teclado documentados.
- Sin `useEffect` para derivar estado; calcularlo en render o con `useMemo`.
- Estilos con Tailwind usando **tokens** (`bg-surface`, `border-panel`), nunca colores literales (`bg-[#1a1a1a]`) en componentes de contenido: deben respetar el tema del mundo. Ver [DESIGN.md](DESIGN.md).

## 5. Supabase y seguridad

- Cliente de servidor creado **por petición** con las cookies del usuario. Nunca un cliente global compartido.
- `service_role` solo en `src/server/admin/` (regla ESLint `no-restricted-imports` fuera de ahí).
- Ninguna consulta "olvida" RLS confiando en filtros en JS: el filtro de permisos es la BD.
- RPCs: `SECURITY INVOKER` por defecto. `SECURITY DEFINER` requiere: `set search_path = ''`, validación explícita de permisos dentro, comentario `-- DEFINER: motivo`, y test pgTAP.
- Nunca construir SQL concatenando strings; usar parámetros.
- Validar con Zod todo JSON que entra a `blocks.content`, `props`, `config`, `value`.

## 6. SQL {#sql}

- Migraciones con `supabase migration new <descripcion_en_snake_case>`; nunca editar una migración ya aplicada en `main`.
- `snake_case`, tablas en plural (`pages`), PK `id`, FK `<entidad>_id`.
- Toda tabla nueva: `enable row level security` + políticas + **trigger de auditoría** + tests pgTAP **en la misma PR**.
- Índices para toda FK usada en filtros y para `world_id`.
- Funciones auxiliares de RLS marcadas `stable` y usadas como `(select fn())`. Si devuelven un array, compararlo con `= any ((select fn())::uuid[])`: sin el `::uuid[]`, Postgres lo trata como subconsulta y falla (`uuid = uuid[]`).
- Triggers nombrados `<tabla>_<momento>_<propósito>` (`blocks_before_write_eff_visibility`).
- Enums con `create type ... as enum`; añadir valores, nunca renombrar/borrar sin migración de datos.

## 7. Motores puros (`src/engines/`)

- Sin imports de React, Next, Supabase ni del DOM.
- Entrada/salida serializable. Aleatoriedad inyectada (`rng: () => number`) para tests deterministas.
- Cobertura objetivo ≥ 95 %; casos borde documentados como tests (división por cero, ciclos, `0d6`, `1d0`, números enormes, años negativos).

## 8. Tests

| Tipo | Herramienta | Qué cubre |
|---|---|---|
| Unit | Vitest | engines, utilidades, validadores Zod, reducers del editor |
| Componentes | Vitest + Testing Library | bloques, selector de visibilidad, panel de dados |
| BD | pgTAP | RLS (matriz de PERMISSIONS §9), triggers de visibilidad y enlaces, RPCs |
| E2E | Playwright | flujos críticos + **test canario** |

- Un bug corregido viene con un test que lo reproduce.
- Tests e2e usan el seed; nunca dependen de datos de producción.

## 9. Formato y lint

- Prettier (ancho 100, comillas dobles, punto y coma, trailing commas). ❓ alternativa: Biome.
- ESLint: `next/core-web-vitals`, `@typescript-eslint/strict`, `jsx-a11y`, `boundaries` (reglas de capas de STRUCTURE §3).
- Imports ordenados automáticamente; alias `@/` para `src/`.
- Husky + lint-staged: formato y lint en pre-commit; typecheck en CI.

## 10. Git

- Rama principal `main` protegida; ramas `feat/…`, `fix/…`, `chore/…`, `docs/…`.
- **Conventional Commits**: `feat(editor): add columns block`, `fix(rls): hide backlinks from private journal blocks`.
- PR pequeñas (< 400 líneas cambiadas idealmente), con descripción, captura si hay UI, y checklist:
  - [ ] ¿Toca datos ocultables? → revisé PERMISSIONS §7 y añadí tests.
  - [ ] ¿Textos nuevos? → en `es.ts`.
  - [ ] ¿Colores/fuentes? → tokens del tema.
  - [ ] ¿Migración? → tipos regenerados.

## 11. Comentarios

- Explican el **porqué**, no el qué. Referenciar IDs de spec/ADR cuando aplique: `// PERM-04: el contenedor oculta a sus hijos`.
- `TODO(nombre): …` con issue enlazado; no se acumulan TODOs sin dueño.

## Cómo probamos (regla del proyecto, 2026-12-18)

La suite e2e completa tarda ~40 minutos y los minutos gratis de GitHub Actions son pocos (~2 000 al mes). Por eso el CI de cada PR corre solo el canario y la suite completa corre una vez por semana. Para no esperar de más:

0. **`pnpm verificar` hace todo esto de una vez** (formato, lint, tipos, tests, build, pgTAP y e2e de lo tocado) contra un Supabase de pruebas aparte (`wiki-rol-test`, puertos 563xx; la primera vez lo levanta solo y después queda prendido; `pnpm verificar:bajar` lo apaga). Tarda ~5-6 min; sale con código ≠ 0 y una tabla ✓/✗ si algo falla (logs en `verificar-logs/`). Los e2e son el canario + los `e2e/*.spec.ts` que el diff modificó respecto de `origin/main` (todos si toca migraciones, login, permisos o layout); `--e2e minis,fog` los elige, `--sin-e2e` los saltea. Se niega a correr si apunta a tu base (54321/54322). Detalle: `scripts/verificar/`.
1. **Probar todo lo posible en local antes de subir** (si no usás `pnpm verificar`): `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, y los e2e **solo de lo que se tocó** (`pnpm exec playwright test e2e/<archivo>.spec.ts`). Nunca contra la base real del usuario si hay otra opción (ver `scripts/rendimiento/` para un Supabase aparte).
2. **No agregar pruebas innecesarias:** un test nuevo debe cubrir lógica o un riesgo real. La lógica pura va en tests unitarios (rápidos), no en e2e. Un e2e nuevo solo si hay un recorrido de usuario o una regla de permisos que nada más cubre.
3. **No correr la suite e2e completa en cada PR**: canario + lo tocado alcanza (en local); en el CI de un PR corre solo el canario. La completa corre sola los lunes en el CI, o a pedido con «Run workflow», o en local con `pnpm verificar --e2e todos` si se toca algo transversal (login, permisos, layout).
4. **Un PR de solo documentación, de `scripts/rendimiento/` o de `.github/workflows/respaldo.yml` no corre e2e ni pgTAP** (el CI lo detecta solo). Conviene separar la documentación del código cuando se pueda.
5. **Juntar** cambios chicos del mismo tema en un PR para pagar el CI una sola vez.
6. **Merge:** Claude mergea con `pnpm verificar` en verde y el CI rápido (App y Base, ~5 min) también en verde, sin esperar al canario del CI; con `db push` a la nube pide OK antes. Ver [ORQUESTADOR.md](ORQUESTADOR.md).
