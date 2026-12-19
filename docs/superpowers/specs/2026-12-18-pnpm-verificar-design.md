# `pnpm verificar` — diseño (aprobado 2026-12-18)

**Para qué:** un comando que corre todas las pruebas locales (lo que hace el CI, ~35 min) y dice qué pasó, para mergear sin esperar el CI. Costo cero, solo código y docs, sin migraciones.

**No-objetivos:** no reemplaza al CI; no toca la base del usuario (`supabase_db_wiki-rol`, 54321/54322); no usa ni para `wiki-rol-perf`.

## Enfoque elegido
Script Node en `scripts/verificar/` (reusa `scripts/rendimiento/seguridad.mjs`). Descartados: PowerShell (no corre en CI/Git Bash), `npm-run-all` (dependencia nueva, no resuelve stack ni guardas).

## Diseño
- **Stack de pruebas fijo `wiki-rol-test`**: carpeta temporal propia, puertos 56xxx, con auth, storage y realtime, más `seed.sql` (mundo demo). Queda levantado entre corridas; `pnpm verificar --bajar` lo apaga. Guardas: se niega si el project_id no es `wiki-rol-test` o si la URL usa 54321/54322.
- **Pasos:** formato, lint y tests en paralelo (mientras sube el stack) → typecheck → build (con las variables del stack, porque `next build` incrusta la URL) en paralelo con pgTAP → reset de la base de pruebas → e2e con la app compilada en el puerto 3200 (nunca 3000).
- **e2e de lo tocado:** `canary.spec.ts` + los `e2e/*.spec.ts` modificados respecto de `origin/main`; todos si el diff toca algo transversal (login, permisos, layout, migraciones); forzable con `--e2e a,b`.
- **Salida:** tabla ✓/✗ con tiempos; código distinto de cero si algo falla.
- `playwright.config.ts`: variable propia (`E2E_APP_COMPILADA`, `E2E_PUERTO`) en vez de simular CI; sin reutilizar servidor existente.
- Docs: una sección corta en `CODESTYLE.md` («Cómo probamos») y en `ORQUESTADOR.md`.
