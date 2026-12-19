# `pnpm verificar` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (se ejecuta inline: herramienta interna chica).

**Goal:** `pnpm verificar` corre formato, lint, tipos, tests, build, pgTAP y e2e de lo tocado contra un Supabase de pruebas fijo (`wiki-rol-test`).
**Architecture:** scripts `.mjs` en `scripts/verificar/`; la lógica pura (guardas, elección de e2e, resumen) vive en `logica.mjs` y se prueba con vitest desde `src/lib/verificar/` (igual que `rendimiento`). `entorno.mjs` maneja el stack; `verificar.mjs` orquesta.
**Spec:** `docs/superpowers/specs/2026-12-18-pnpm-verificar-design.md`

## Global Constraints
- project_id `wiki-rol-test`, puertos 56321 (api) / 56322 (db) / 56320 (shadow) / 56329; app e2e en 3200.
- Prohibido tocar 54321/54322, `supabase_db_wiki-rol` y `wiki-rol-perf`. Nada de `.env*`, `.claude/launch.json`, `supabase/config.toml`.
- Sin dependencias nuevas; funciona en Windows (`pnpm.cmd`, `MSYS_NO_PATHCONV=1`).

## Review Focus
- `--e2e` con un nombre que no existe → error claro, exit ≠ 0.
- Diff vacío / sin `origin/main` → corre solo canary, avisa.
- Un paso falla → los paralelos terminan, se muestra el resumen igual, exit 1.
- Docker apagado → mensaje claro, no cuelgue.
- `NEXT_PUBLIC_SUPABASE_URL` del entorno apuntando a 54321 → se niega.

### Task 1: lógica pura
**Files:** Create `scripts/verificar/logica.mjs`, `src/lib/verificar/logica.test.ts`
**Interfaces (Produces):**
- `assertEsStackPrueba({apiUrl, projectId})` (lanza si puerto ∈ {54321,54322,55321,55322} o projectId ≠ `wiki-rol-test`).
- `elegirE2e({cambiados: string[], specs: string[], forzados?: string[]}) → {specs: string[]|"todos", motivo}`: siempre `canary`; más los `e2e/*.spec.ts` cambiados; `"todos"` si cambia `supabase/migrations/`, `src/proxy.ts`, `src/app/layout.tsx`, `src/lib/auth/`, `src/lib/permissions/` o `playwright.config.ts`; `forzados` (nombres sin `.spec.ts`) reemplazan; nombre inexistente lanza.
- `resumen(pasos: {nombre, ok, ms, omitido?}[]) → {texto, ok}`.
- [ ] Tests primero (guarda niega 54321/perf/otro id; elección: solo canary, spec cambiado, transversal, forzado, inexistente; resumen ok/fallo). Ver fallar → implementar → pasar (`pnpm exec vitest run src/lib/verificar`) → commit.

### Task 2: entorno de pruebas
**Files:** Create `scripts/verificar/entorno.mjs`
- Comandos `up|reset|env|down|estado`. Carpeta `os.tmpdir()/wiki-rol-test`, config.toml propio (realtime, auth, storage, storage sin s3; resto apagado; puertos 563xx; `[db.seed] enabled=true sql_paths=["./seed.sql"]`), copia `supabase/migrations` y `seed.sql`. Guardas de carpeta/project_id como `rendimiento/entorno.mjs`.
- `up` es idempotente (si ya corre, no hace nada; re-copia migraciones y aplica nuevas con `db reset` solo si cambiaron); `reset` = `supabase db reset --workdir <dir>` solo ahí; `env` imprime URL/clave publicable (de `supabase status -o json`) para el build.
- [ ] Probar a mano: `up`, `estado`, `reset`, que contenedor `supabase_db_wiki-rol` siga intacto (mismo ID/uptime antes y después). Commit.

### Task 3: orquestador
**Files:** Create `scripts/verificar/verificar.mjs`; Modify `package.json` (`"verificar"`, `"verificar:bajar"`), `playwright.config.ts` (`E2E_APP_COMPILADA`, `E2E_PUERTO`: baseURL/webServer en ese puerto con `pnpm start -p`, `reuseExistingServer:false`)
- Orden: guardas → (en paralelo) `format:check`, `lint`, `test`, `entorno up` → `typecheck` → (en paralelo) `build` con env del stack y `pgTAP` (`supabase test db --workdir` del stack) → `entorno reset` → `playwright test <specs>` con `E2E_*`. Cada paso captura salida a `test-results/verificar/<paso>.log`; en consola solo la tabla final con el log de los fallidos. Si un paso falla, los pasos que dependen se marcan «omitido»; exit 1. Flags: `--e2e a,b`, `--sin-e2e`, `--bajar`.
- [ ] Probar: corrida verde de punta a punta (medir tiempo); romper a propósito un test unitario y un spec → falla y exit ≠ 0, revertir; `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 pnpm verificar` se niega. Commit.

### Task 4: docs y PR
**Files:** Modify `docs/CODESTYLE.md` («Cómo probamos»), `docs/ORQUESTADOR.md` (reglas de merge + trampas). Pocas líneas. `pnpm format:check`, push, PR contra `main` sin mergear.
