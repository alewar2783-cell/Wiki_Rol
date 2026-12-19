# F12e Rendimiento (medir primero) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Medir con números si Wiki_Rol cumple NFR-02 (búsqueda < 300 ms con 10 000 páginas; página de < 200 bloques interactiva < 2 s en 4G) a la escala de NFR-03 (5 000 páginas, 100 000 bloques), y dejar el método repetible y documentado. No se arregla nada en esta entrega.

**Architecture:** Un segundo Supabase local, aparte del del usuario (otro `project_id`, otros puertos, carpeta temporal fuera del repo), con las migraciones reales. Un generador SQL carga el mundo grande; un medidor Node usa `@supabase/supabase-js` logueado como jugador y como GM (camino real: PostgREST + RLS + `can_see`); Lighthouse (móvil, 4G simulada) mide el navegador sobre `next build` + `next start` apuntando a esa base. Todo se tira al terminar.

**Tech Stack:** Node (scripts `.mjs`), Docker + Supabase CLI (`pnpm.cmd exec supabase`), `@supabase/supabase-js`, Playwright (solo para sacar la sesión), `npx lighthouse` (sin agregarlo como dependencia), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-f12e-rendimiento-design.md`

## Global Constraints

- **Nunca** tocar la base local compartida (`supabase_db_wiki-rol`, puerto 54322, API 54321) ni su `.env.local`. El segundo stack usa `project_id = "wiki-rol-perf"` y puertos 55321 (API), 55322 (DB), 55320 (shadow), 55329 (pooler); Studio, analytics, edge runtime, realtime y storage se apagan si el CLI lo permite.
- No commitear `supabase/config.toml`, `.claude/launch.json`, `.env*` ni dumps. El config del stack aparte vive en una carpeta temporal fuera del repo.
- Los scripts de `scripts/rendimiento/` se corren a mano; no entran al CI ni a `package.json` scripts obligatorios.
- Al terminar: contenedores, volúmenes y carpeta temporal del stack aparte borrados; el contenedor del usuario intacto.
- Sin dependencias nuevas en `package.json`. Sin migración ni `db push`.
- Datos falsos: texto de relleno en español, nada de Lunaria ni datos reales.
- Español rioplatense en docs. Commits terminan con `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`; el PR termina con `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- Leer `node_modules/next/dist/docs/` antes de tocar cualquier cosa de Next (aquí solo se construye y se arranca).

## Review Focus

- **Medir como dueño en vez de jugador:** el GM ve todo y es el caso rápido; el medidor tiene que reportar jugador y GM por separado y fallar si el jugador ve el 100 % de las páginas (significa que el mundo falso no tiene páginas ocultas).
- **Tocar la base del usuario por error:** el entorno y el medidor se niegan a correr si la URL apunta a 54321/54322 o si el `project_id` no es `wiki-rol-perf`.
- **Consultas raras de búsqueda:** vacía, con tildes («dragon»/«Dragón»), de una letra, de 200 caracteres y sin resultados; ninguna debe romper ni medirse mal.
- **Una sola medición engaña:** el medidor descarta una corrida de calentamiento y reporta mediana y p95 de 20.
- **Basura al terminar:** `entorno down` deja cero contenedores `supabase_*_wiki-rol-perf`, y se verifica.

---

### Task 1: Entorno aparte y mundo grande

**Files:**
- Create: `scripts/rendimiento/entorno.mjs` (comandos `up`, `seed`, `down`, `estado`)
- Create: `scripts/rendimiento/seguridad.mjs` (guardas puras)
- Create: `scripts/rendimiento/mundo-grande.sql`
- Test: `src/lib/rendimiento/seguridad.test.ts`

**Interfaces:**
- Produces: `assertEsEntornoAparte({ apiUrl: string, projectId: string }): void` (lanza `Error` con mensaje en español si `apiUrl` usa el puerto 54321 o 54322, o `projectId !== "wiki-rol-perf"`); `entorno.mjs` guarda en `<carpeta temporal>/perf.json` `{ apiUrl, dbContainer, anonKey, serviceKey, workdir }` para que las otras tareas lo lean (ruta: `process.env.PERF_DIR` o `os.tmpdir()/wiki-rol-perf`).
- Consumes: nada.

- [ ] **Step 1: Test que falla** en `src/lib/rendimiento/seguridad.test.ts` (importa `scripts/rendimiento/seguridad.mjs` con `createRequire` o import dinámico): `assertEsEntornoAparte` lanza con `http://127.0.0.1:54321`, con `http://127.0.0.1:54322`, con `projectId: "wiki-rol"`; no lanza con `http://127.0.0.1:55321` y `"wiki-rol-perf"`.
- [ ] **Step 2:** Correr `pnpm.cmd exec vitest run src/lib/rendimiento` y ver que falla (módulo inexistente).
- [ ] **Step 3: Implementar `seguridad.mjs`** (export ESM, función pura) y ver el test en verde.
- [ ] **Step 4: Implementar `entorno.mjs up`:** crea la carpeta temporal con `supabase/config.toml` propio (project_id y puertos de Global Constraints; copiar del `supabase/config.toml` del repo solo lo necesario y cambiar puertos), enlaza o copia `supabase/migrations` del repo, corre `pnpm.cmd exec supabase start --workdir <tmp>` (verificar la bandera con `supabase start --help`; si no existe, usar `cd`), lee claves con `supabase status -o json` y escribe `perf.json`. Llama a `assertEsEntornoAparte` antes de hacer nada. `down` hace `supabase stop --no-backup --workdir <tmp>` y borra la carpeta; `estado` lista contenedores `*wiki-rol-perf*`.
- [ ] **Step 5: Escribir `mundo-grande.sql`** (se carga con `docker exec -i <dbContainer> psql -U postgres -v ON_ERROR_STOP=1` desde stdin; en Git Bash con `MSYS_NO_PATHCONV=1`): un mundo `rendimiento` con GM y un jugador (insertar antes en `auth.users` por la API admin con la clave de servicio: `gm@perf.local`, `jugador@perf.local`, contraseña de prueba generada en el script, fuera de los commits), `world_members` (uno `gm`, uno `player`), 10 000 páginas (el doble de NFR-03, para cubrir el límite más duro de la búsqueda) repartidas en árbol (carpetas con ~20 hijos), ~10 % con `visibility = 'gm'` y el resto `'all'`, 100 000 bloques `paragraph` con texto español realista (6 a 40 palabras de un vocabulario de ~300 palabras, incluyendo «dragón», «reino», «traidor»), 3 enlaces por página en promedio. Desactivar triggers de auditoría (`session_replication_role = replica` solo si no rompe `block_search`; si lo rompe, cargar `block_search` a mano con `to_tsvector('public.wiki_es', ...)` después). Una página «Página grande» con exactamente 200 bloques. Terminar con `analyze`.
- [ ] **Step 6: Implementar `entorno.mjs seed`:** crea los usuarios (admin API con `serviceKey`), corre el SQL y escribe en `perf.json` los ids/slug del mundo y de «Página grande». Imprime conteos reales (`select count(*)` de pages, blocks, block_search, páginas visibles al jugador).
- [ ] **Step 7: Verificar a mano:** `node scripts/rendimiento/entorno.mjs up`, `seed`; los conteos son 10 000 páginas / ≥ 100 000 bloques / `block_search` igual a bloques; `docker ps` muestra los contenedores `wiki-rol-perf` **y** el del usuario sigue intacto (mismo id y `Up`).
- [ ] **Step 8: Commit** `feat(f12e): entorno aparte y mundo grande para medir rendimiento` (solo `scripts/rendimiento/*`, el test y nada de `perf.json`).

### Task 2: Medidor de base de datos

**Files:**
- Create: `scripts/rendimiento/estadisticas.mjs`, `scripts/rendimiento/medir-db.mjs`
- Test: `src/lib/rendimiento/estadisticas.test.ts`

**Interfaces:**
- Produces: `resumir(ms: number[]): { n: number; p50: number; p95: number; max: number }` (percentil por rango más cercano, sin interpolar; lanza si el arreglo está vacío); `medir-db.mjs` escribe `resultados-db.json` en la carpeta temporal y una tabla Markdown por stdout.
- Consumes: `perf.json` de Task 1 y `assertEsEntornoAparte`.

- [ ] **Step 1: Test que falla** para `resumir`: `[1..20]` da `p50 = 10`, `p95 = 19`, `max = 20`, `n = 20`; un solo elemento da p50 = p95 = max; un arreglo vacío lanza.
- [ ] **Step 2:** Ver el test fallar, implementar `estadisticas.mjs`, ver verde.
- [ ] **Step 3: Implementar `medir-db.mjs`.** Para cada rol (`jugador`, `gm`) inicia sesión con `signInWithPassword` en un cliente de `@supabase/supabase-js` contra la API del stack aparte, y mide con `performance.now()` cada operación: 1 corrida de calentamiento descartada + 20 medidas, resumidas con `resumir`.
  - Búsqueda `rpc("search_world", { p_world_id, p_query, p_limit: 20 })` para: `"dragon"`, `"dragón"`, `"drag"`, `"reino traidor"`, una consulta de 200 caracteres, `"zzzzqq"` (sin resultados) y `"a"`.
  - Abrir página grande: replicar las consultas de `getWorldTree`, `getPageView` y `getPageBlocks` (leer `src/server/queries/pages.ts` y `blocks.ts` y copiar las mismas tablas/columnas/filtros; si cambian, el comentario del script lo avisa) y sumar los tiempos de la secuencia.
  - `rpc("get_graph", { p_world_id, p_hops: 1 })` y otra con `p_hops: 2`.
  - Guarda: falla con mensaje claro si el jugador ve ≥ 100 % de las páginas del mundo (ver Review Focus).
- [ ] **Step 4: Correr contra el stack aparte** y revisar que la tabla separa jugador y GM y marca cada fila contra su límite (búsqueda 300 ms; abrir página: se reporta, el límite de 2 s es del navegador).
- [ ] **Step 5: Si alguna fila supera su límite,** correr `EXPLAIN (ANALYZE, BUFFERS)` de esa consulta (por `docker exec psql` con `set role authenticated` y los claims del jugador) y guardar el plan en la carpeta temporal para el informe. No arreglar nada.
- [ ] **Step 6: Commit** `feat(f12e): medidor de rendimiento de la base de datos`.

### Task 3: Medición del navegador (Lighthouse y peso de JavaScript)

**Files:**
- Create: `scripts/rendimiento/medir-web.mjs`, `scripts/rendimiento/sesion.mjs`

**Interfaces:**
- Consumes: `perf.json` de Tasks 1 y 2 (URL de API, claves, slug y ids).
- Produces: `resultados-web.json` en la carpeta temporal con, por pantalla (`/w/<slug>/<página grande>`, el panel `/panel`, y la búsqueda ya abierta): `lighthouse` (`interactive`, `largest-contentful-paint`, `total-blocking-time` en ms, puntaje de rendimiento) y `bytesJs`.

- [ ] **Step 1: Compilar y arrancar la app apuntando al stack aparte,** sin escribir `.env.local`: `NEXT_PUBLIC_SUPABASE_URL`, la clave pública y las claves de servidor que pida la app (ver `src/server/supabase` y `.env.example`) por variables de entorno del proceso; `pnpm.cmd exec next build` y `next start -p 3999`. Guardar el tamaño de JS por ruta de la salida de `next build`.
- [ ] **Step 2: `sesion.mjs`:** con Playwright, iniciar sesión por la pantalla de login como el jugador y devolver las cookies (`context.cookies()`), para pasarlas a Lighthouse como `--extra-headers`.
- [ ] **Step 3: `medir-web.mjs`:** por cada pantalla, 3 corridas de `npx --yes lighthouse <url>` con el perfil móvil por defecto de Lighthouse (4G lenta simulada, CPU 4× más lenta), `--only-categories=performance`, `--output=json`, con `--extra-headers` de las cookies; tomar la mediana de las 3. Es la prueba más dura: si cumple así, cumple en un celular real.
- [ ] **Step 4: Correr y revisar** que cada corrida devolvió `interactive` (no `null`) y que la página grande de verdad mostró 200 bloques (comprobar en el HTML o con una captura de Playwright). Anotar la advertencia de que Lighthouse simula la red, no la mide real.
- [ ] **Step 5: Parar `next start`** (solo el proceso que arrancó el script, por su pid) y commit `feat(f12e): medidor de rendimiento del navegador (Lighthouse)`.

### Task 4: Informe, limpieza y cierre

**Files:**
- Create: `docs/guias/F12e-rendimiento.md`
- Modify: `docs/ROADMAP.md` (línea «Hecho 12e» tras 12d)

- [ ] **Step 1: Escribir `docs/guias/F12e-rendimiento.md`:** qué se midió y cómo (resumen del diseño), cómo repetirlo (`entorno up` → `seed` → `medir-db` → `medir-web` → `down`, con los comandos exactos), la tabla de resultados reales contra los límites de la spec (✔/✘ por fila, jugador y GM separados), el plan `EXPLAIN` de lo que no cumpla, qué **no** se midió (10 usuarios simultáneos, red real, Vercel), y la lista de lo que queda por arreglar con su prioridad. Si todo cumple, decirlo plano.
- [ ] **Step 2:** Línea «Hecho 12e» en `docs/ROADMAP.md` con el veredicto en una frase.
- [ ] **Step 3: Limpiar:** `node scripts/rendimiento/entorno.mjs down`; verificar con `docker ps -a` que no queda nada `wiki-rol-perf` y que `supabase_db_wiki-rol` sigue `Up` con el mismo id que en Task 1.
- [ ] **Step 4: Verificar el repo:** `pnpm.cmd exec vitest run src/lib/rendimiento`, `pnpm.cmd exec tsc --noEmit`, `pnpm.cmd exec eslint scripts src`, `pnpm.cmd exec prettier --check .` limpios; `git status` sin archivos sueltos.
- [ ] **Step 5: Commit** `docs(f12e): informe de rendimiento y roadmap`, push de la rama `claude/f12e-rendimiento` y PR contra `main` (no esperar CI en bucle; usar `get_status`). Vincular el PR a esta sesión.
