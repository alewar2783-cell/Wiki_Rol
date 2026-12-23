# CODESTYLE — Convenciones, pruebas y flujo de trabajo

> Reglas que se cumplen hoy. Lo automatizable lo verifican ESLint, Prettier, TypeScript y el CI; lo demás se revisa en el PR.
> Lo que se quiso tener y no existe está al final, en «Pendiente», no mezclado con las reglas.
> El flujo de trabajo vive **solo acá** (§10). Otros documentos enlazan a esta sección.

---

## 1. Idioma

| Qué | Idioma |
|---|---|
| Identificadores (variables, funciones, tablas, columnas, archivos de código) | **Inglés** |
| Textos de interfaz | **Español**, centralizados en `src/i18n/`: `es.ts` viaja con todas las pantallas; una sección grande de una sola pantalla va en su propio archivo |
| Comentarios y documentación | **Español** |
| Rutas de la app | Español (`/w/<mundo>/mazmorras`) |
| Commits y títulos de PR | Conventional Commits (`feat(editor): …`); el idioma de la descripción es libre |

Vocabulario fijo (sin sinónimos en el código): `world`, `campaign`, `playthrough`, `participation`, `game_session`, `member`, `character`, `page`, `folder`, `block`, `property`, `collection`, `view`, `template`, `theme`, `link`, `mention`, `backlink`, `visibility`, `roll`, `asset`, `map`, `pin`, `layer`, `fog`, `calendar`, `timeline`, `journal`.

## 2. TypeScript

- `strict: true` y `noUncheckedIndexedAccess: true` (ver `tsconfig.json`).
- Sin `any`: usar `unknown` y validar. `as` solo con un comentario que lo justifique.
- Los tipos de la base se generan (`pnpm db:types` → `src/lib/database.types.ts`); nunca se escriben a mano.
- Funciones puras siempre que se pueda. Errores esperados como valores (`Result`, ver `src/engines/formula/parse.ts`); `throw` solo para lo inesperado.

## 3. Nombres y archivos

Archivos y carpetas en `kebab-case`; componentes en `PascalCase`; hooks `useCamelCase`; stores Zustand `use<Nombre>Store`; Server Actions con verbo + objeto (`createPage`, `rollDice`). Tests junto al archivo (`*.test.ts`); e2e en `e2e/*.spec.ts`; pgTAP en `supabase/tests/*.test.sql`. Alias `@/` para `src/`.

## 4. React y Next.js

- **Server Components por defecto.** `"use client"` solo en hojas interactivas.
- Lecturas en `src/server/queries/*`; escrituras en Server Actions (`src/server/actions/*`) con esquema Zod de entrada.
- **Next 16 con `cacheComponents`:** todo es dinámico salvo que se marque. Prohibido `"use cache"` con datos de un mundo (ver PERMISSIONS F-18). Hoy ningún archivo lo usa. Leer `node_modules/next/dist/docs/` antes de tocar páginas o metadata.
- Estado: del servidor, en Server Components; de UI local, `useState`; global, Zustand (`src/stores/`). No duplicar datos del servidor en Zustand.
- Cada pantalla con estado tiene una **vista pura** (`*View`) que se prueba con `renderToStaticMarkup`: el proyecto no usa Testing Library.
- Elementos clicables son `button` o `a`. Colores y fuentes con **tokens** del tema, no literales (ver [DESIGN.md](DESIGN.md)).

## 5. Supabase y seguridad

- Cliente de servidor **por petición**, con las cookies del usuario (`src/server/supabase.ts`).
- **No hay clave `service_role` en la app** ni carpeta `src/server/admin/`; ESLint prohíbe usar `SUPABASE_SERVICE_ROLE_KEY` en `src/`. Los dados se tiran dentro de la base (ADR-006 de [STRUCTURE.md](STRUCTURE.md)).
- El filtro de permisos es la base (RLS), nunca un filtro en JavaScript.
- **Una lectura no se traga el error:** `await readOrThrow(supabase…, "nombreDeLaLectura")` (`src/server/read.ts`) en vez de `const { data } = await …`. Si la base falla, registra código, ruta y causa (sin correos ni textos) y lanza un error con código que `error.tsx` muestra sin detalle técnico. «No existe o no lo ves» (RLS, `42501`, `PGRST116`) sigue siendo una lectura vacía: un error nunca revela que algo oculto existe. Las lecturas nuevas lo usan; las viejas se pasan de a poco (ROADMAP).
- `SECURITY DEFINER` solo con `search_path` fijo, permisos validados adentro, comentario `-- DEFINER: motivo` y test pgTAP.
- Nunca concatenar SQL. Validar con Zod todo JSON que entra a `blocks.content`, `props`, `config` y `value`.

## 6. SQL {#sql}

- Migraciones con `supabase migration new <descripcion_en_snake_case>`; nunca se edita una ya aplicada en la nube.
- `snake_case`, tablas en plural, PK `id`, FK `<entidad>_id`.
- Toda tabla nueva: RLS activada + políticas + trigger de auditoría + tests pgTAP **en el mismo PR**.
- Funciones auxiliares de RLS `stable`, usadas como `(select fn())`. Si devuelven un array, comparar con `= any ((select fn())::uuid[])`.
- Para filtrar muchas filas por visibilidad, calcular **una vez** qué ve la persona (`viewer_scope` + `scope_sees`, como en la búsqueda, el árbol y el grafo) en vez de llamar `can_see()` fila por fila.
- Enums: agregar valores, nunca renombrar o borrar sin migrar datos.

## 7. Motores puros (`src/engines/`)

Sin imports de React, Next, Supabase ni DOM. Entrada y salida serializables; el azar se inyecta (`rng`). Cobertura mínima 95 %, exigida en `vitest.config.ts`.

## 8. Tests

| Tipo | Herramienta | Qué cubre |
|---|---|---|
| Unitarios | Vitest | motores, utilidades, validadores, vistas puras |
| Base | pgTAP (`pnpm db:test`) | RLS, triggers, funciones; incluye casos con alguien ajeno al mundo |
| e2e | Playwright | recorridos críticos y el **canario** (`e2e/canary.spec.ts`: que nada secreto se filtre) |

Un bug corregido viene con un test que lo reproduce. Los e2e usan el seed, nunca datos de producción. **Un test nuevo cubre un riesgo real:** la lógica pura va en unitarios (rápidos), no en e2e.

## 9. Formato y lint

Prettier (ancho 100, comillas dobles, punto y coma, comas finales) y ESLint (`eslint-config-next` más la regla de `service_role`). Prettier **no** revisa `docs/`.

## 10. Flujo de trabajo

El esfuerzo se ajusta al **riesgo**, no al tamaño del texto. Antes de empezar se elige una columna.

| | **Chico** | **Mediano** | **Riesgoso** |
|---|---|---|---|
| **Qué es** | Texto, estilo, arreglo puntual, documentación | Pantalla o función nueva sin tocar permisos | Permisos, migraciones, borrado, importación, login |
| **Diseño** | Una frase en el chat | Hasta 5 preguntas y media página en el PR | Spec corta, aprobada por el usuario |
| **Plan** | No | Lista de 3 a 6 pasos, sin archivo | Archivo de hasta una página: riesgos, orden y cómo volver atrás |
| **Quién** | Una sesión | Una sesión | Implementador y revisor distintos |
| **Revisión** | Leer el diff | Una al final | Una de la base y otra final |
| **Pruebas** | `pnpm verificar` sin e2e | `pnpm verificar` (con el e2e de lo tocado) | Lo mismo, más prueba entre mundos |
| **Merge** | CI rápido en verde | CI rápido en verde | CI rápido **y canario** en verde; OK del usuario si hay `db push` |
| **Documentos** | Nada, salvo que algo quede falso | Una línea en ROADMAP y el documento afectado | Lo mismo, más PERMISSIONS o DATA_MODEL |

**Qué corre y cuándo** (`.github/workflows/ci.yml`):

- **En cada PR de código:** App (formato, lint, tipos, tests, build), Base (migraciones y pgTAP) y solo el canario. App y Base tardan ~5 min; el canario, unos minutos más.
- **Un PR que solo toca `docs/`** no corre App, Base ni canario: se mergea leyendo el diff. Uno de `scripts/rendimiento/` o de `respaldo.yml` corre solo App.
- **En `main`:** solo App y Base.
- **e2e completo:** una vez por semana (lunes) o a pedido (Actions → CI → Run workflow). Tarda ~40 min. Hasta el 1 de enero de 2027 el semanal no corre en GitHub, para reservar minutos: se corre en la PC con `pnpm verificar --e2e todos`.
- Los minutos gratis de Actions son ~2 000 al mes: si se agotan se bloquea todo, también el respaldo. No repartir los e2e en varias máquinas: se paga la suma y cada una repite ~3 min de preparación.

**Reglas que sostienen el flujo:**

1. **Un PR, una idea.** Meta: 1 500 líneas sin contar tipos generados. Si una migración se puede separar, va primero.
2. **Probar en local primero.** `pnpm verificar` hace todo de una vez contra un Supabase de pruebas aparte (`wiki-rol-test`, puertos 563xx; la primera vez lo levanta, después queda prendido; `pnpm verificar:bajar` lo apaga). Tarda ~5-6 min, falla con una tabla ✓/✗ y deja logs en `verificar-logs/`. Los e2e son el canario más los `e2e/*.spec.ts` que el diff modificó (todos si toca migraciones, login, permisos o layout; `--e2e a,b` los elige, `--sin-e2e` los saltea, `--e2e todos` corre todo). Se niega a correr contra la base del usuario (54321/54322).
3. **Esperar el CI rápido** antes de mergear. Mergear es publicar: Vercel despliega lo que llega a `main`.
4. **Migración antes que código.** La migración tiene que funcionar con la versión vieja de la app: se sube a la nube (con respaldo previo y `--dry-run`), se comprueba y recién después se mergea. Si la versión vieja de la app no funciona con la migración nueva, hay que partir el cambio en dos.
5. **`main` en rojo frena todo** hasta arreglarlo o marcar el test como intermitente, con su tarea en el ROADMAP.
6. **Juntar** cambios chicos del mismo tema en un PR para pagar el CI una sola vez; separar la documentación del código cuando se pueda.
7. Rama `claude/<tema>`, commit, push y PR contra `main`. Checklist del PR:
   - [ ] ¿Toca datos ocultables? → revisé PERMISSIONS y agregué tests.
   - [ ] ¿Textos nuevos? → en `es.ts`.
   - [ ] ¿Colores o fuentes? → tokens del tema.
   - [ ] ¿Migración? → tipos regenerados.

## 11. Comentarios

Explican el **porqué**, no el qué. Citar el ID de spec o ADR cuando aplique (`// PERM-04: el contenedor oculta a sus hijos`).

---

## Pendiente (reglas que se quisieron y hoy no existen)

Estas ideas figuraban como reglas pero nadie las cumple ni el CI las vigila. Se escriben acá para no engañar.

- **Reglas de capas en ESLint** (`boundaries` o `dependency-cruiser`). Hoy hay dos cruces: `src/lib/dungeons/player-view.ts` importa un componente y `src/lib/quests/proposal.ts`, un tipo del servidor.
- **Husky y lint-staged** en pre-commit: no están; el control es `pnpm verificar` y el CI.
- **Protección de `main`:** GitHub no la ofrece en repos privados gratuitos. Hoy es disciplina (regla 3 y 5).
- **Accesibilidad estricta** en ESLint (`jsx-a11y` completo): solo rigen las reglas que trae `eslint-config-next`. La revisión con axe sí corre, en `e2e/accesibilidad.spec.ts` (A7).
- **`error.tsx` y `global-error.tsx`:** no existen. Está en el ROADMAP («Errores visibles»).
- **`exactOptionalPropertyTypes`** en TypeScript y **`Result` en todas las Server Actions:** hoy no se aplican en todo el código.
- **Volcado del esquema** para leer cómo es hoy una función sin recorrer las 120 migraciones.
