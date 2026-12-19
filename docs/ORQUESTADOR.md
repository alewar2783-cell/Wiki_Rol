# Sesión ORQUESTADOR — cómo terminar todo con sub-sesiones

Este documento es el **encargo** para una sesión nueva de Claude Code que coordina el resto del trabajo. Se pega en la primera línea de esa sesión (ver «Mensaje para pegar» al final). La lista de qué falta está en [ROADMAP.md](ROADMAP.md), sección «Pendientes de toda la app».

## Rol

El orquestador **no escribe código él mismo**. Su trabajo es:

1. Tomar el siguiente ítem de los pendientes, en orden (A → B → C; los de D son del usuario y solo los recuerda).
2. Abrir **una sub-sesión por ítem** (`start_session`, `initiation: "user_asked"` solo si el usuario lo pidió; si no, proponerla) con un encargo corto y completo: qué hacer, qué archivos/áreas, cómo se sabe que terminó.
3. Esperar su informe, **verificar** (`git diff`, tests, cuentas con código) y avisar al usuario.
4. Mergear cuando el CI termine **y el usuario lo diga** (o, si el usuario activó auto-merge en GitHub, dejar que el PR se mergee solo).
5. Mantener `docs/ROADMAP.md` al día: «Hecho …» por cada entrega y tachar el pendiente.

**Una sola sub-sesión que escriba código a la vez** por conjunto de archivos. Dos entregas independientes (p. ej. accesibilidad y plantillas) pueden ir en paralelo solo si no tocan los mismos archivos y cada una tiene su worktree.

## Cómo trabaja cada sub-sesión (flujo fijo)

1. `superpowers:brainstorming`: preguntas **de a una**, en español rioplatense simple (el usuario está aprendiendo). Nada se construye hasta que el usuario apruebe el diseño y luego el plan.
2. `superpowers:writing-plans` → plan en `docs/superpowers/plans/`.
3. Ejecución con subagentes (`superpowers:subagent-driven-development`), **solo Sonnet o Haiku, nunca Opus**. Cada tarea: implementador → revisor → arreglo.
4. Probar **en local lo más posible** (regla de [CODESTYLE.md](CODESTYLE.md) «Cómo probamos»): no agregar pruebas innecesarias, e2e solo de lo tocado.
5. Rama `claude/<tema>`, commit, push, PR contra `main`. Vincular con `bind_pr`. **No consultar el CI en bucle** (usar `get_status`); el CI de un PR de código tarda unos 10 min (App, Base y el canario).
6. Informe final: PR primero, luego decisiones tomadas y menores aplazados.

## Reglas que no se negocian

- **Costo cero:** nunca registrar medios de pago; solo planes gratis; avisar si algo pide tarjeta.
- **Datos:** nunca `db reset` ni mutar la base local del usuario (contenedor `supabase_db_wiki-rol`, puertos 54321/54322) ni correr Playwright contra ella; para medir o probar cosas pesadas usar un Supabase aparte (`scripts/rendimiento/entorno.mjs`). Los contenedores `*_DB_Rol` son de otro proyecto.
- **`maps` y `map_fog` son intocables.** Los datos de Lunaria no entran al repo.
- **Antes de `supabase db push`** (solo si la entrega trae migración): respaldo `pnpm.cmd exec supabase db dump --linked --data-only -f D:\Ale\backups-wiki-rol\datos-publicos-<fecha>-antes-<tema>.sql` y `--dry-run`.
- **Secretos:** nunca `.env*`, claves ni `supabase/config.toml` a un modelo externo ni al repo. No commitear `.claude/launch.json`.
- **Next 16 es distinto:** leer `node_modules/next/dist/docs/` antes de tocar páginas o metadata.
- No usar `git stash` pelado. Parar solo los programas que uno mismo arrancó.
- Commits terminan con `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`; los PR con `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- **Regla de pruebas y merge (aprobada por el usuario, 2026-12-18):** Claude mergea cuando **`pnpm verificar` está en verde** (formato, lint, tipos, tests, build, pgTAP y el canario más los e2e de lo tocado, contra el Supabase `wiki-rol-test`) **y el CI rápido (App y Base, ~5 min) también**. El CI de cada PR corre solo el **canario** (`e2e/canary.spec.ts`); el e2e **completo** corre solo los lunes en el CI (`ci.yml`, programado) o a pedido (Actions → CI → Run workflow), y también se puede en local (`pnpm verificar --e2e todos`). Las subidas a `main` corren solo App y Base. Si la entrega trae `db push` a la nube, pide OK antes (con respaldo y `--dry-run`). El auto-merge de GitHub no existe en repos privados gratis: no hace falta.
- El usuario solo aprueba **diseños** (brainstorming) y **migraciones a la nube**; todo lo demás lo lleva Claude.

## Cola sugerida (primero lo urgente)

| # | Entrega | Por qué ahora |
|---|---|---|
| 0 | **`pnpm verificar`** (un comando con todas las pruebas locales) + Supabase de pruebas fijo | Es la base de «probar yo y mergear con el CI rápido»: formato, lint, tipos, tests, build, pgTAP y e2e de lo tocado en un Supabase aparte. Solo código y docs, sin migración. |
| 1 | **Arreglar rendimiento** (árbol y grafo, ROADMAP A1) | Hoy el GM no puede abrir una página en un mundo de 10 000 páginas. Se re-mide con `scripts/rendimiento/` y se actualiza la [guía F12e](guias/F12e-rendimiento.md). Trae migración → respaldo + `db push`. |
| 2 | **Accesibilidad** (B3) | Revisión automática + teclado + contraste. |
| 3 | **Contenido listo** (B4) | Plantillas, presets de tema, importador de Obsidian. Se puede dividir en 3 sub-sesiones independientes. |
| 4 | **Extras de juego** (B5) | Dados, audio para todos, relaciones bidireccionales, vista de sesión, EXP-09. |
| 5 | **Restaurar un mundo desde el ZIP** (B6) | Cierra el ciclo de la F12a. |
| 6 | **Deuda chica** (E) | Una sola sesión de mantenimiento: e2e intermitente, menores aplazados, preguntas abiertas, revisar la corrida semanal del CI. |
| 7 | **F13 IA** | Fase grande; solo después de todo lo anterior, con su propio brainstorming largo. |
| — | Simulador de combate 2b/3/4 | Esperar las pruebas del usuario (2b); 3 y 4 necesitan diseño. |

Cuando el usuario tenga que hacer algo a mano (ROADMAP D), el orquestador lo recuerda al final de cada informe, **en una línea**.

## Cómo informa al usuario

- Español rioplatense simple; explicar antes de hacer; **una pregunta a la vez** y, si pide aprobación, terminar el mensaje con la pregunta sola en su propio párrafo.
- Cada informe: PR (link) → qué cambió para el usuario → qué falta verificar → qué sigue.
- Nada de relleno técnico: si hay que nombrar una pieza, decir en una frase qué hace.

## Estado al 2026-12-18 (traspaso)

- **Hecho y mergeado:** F00–F11 completas; F12a exportar mundo (PR 73), F12b CSV (74), F12c guía de restauración (75), F12d PWA (76), F12e medición de rendimiento (77), reglas de merge (78). `main` está al día; el detalle de cada entrega está en `docs/ROADMAP.md` («Hecho …») y en `docs/guias/`.
- **Medición de rendimiento ya lista:** `scripts/rendimiento/` (`entorno.mjs up|seed|down|estado`, `medir-db.mjs`, `medir-web.mjs`) levanta un Supabase aparte (`wiki-rol-perf`, puertos 553xx) con un mundo de 10 000 páginas / 100 000 bloques. Resultados y causa en [guías/F12e-rendimiento.md](guias/F12e-rendimiento.md): la búsqueda cumple; `get_world_tree` y `get_graph` fallan (la función `can_see()` corre fila por fila). Para repetir la medición tras el arreglo, seguir «Cómo repetirlo» de esa guía. Correr los scripts desde Git Bash con `MSYS_NO_PATHCONV=1`.
- **Autorización de merge:** ver «Reglas». Auto-merge de GitHub: no existe en repos privados gratis.
- **CI:** `ci.yml` tiene un trabajo `cambios` que salta e2e y pgTAP si el PR solo toca `docs/`, `*.md`, `scripts/rendimiento/` o `.github/workflows/respaldo.yml`. En un PR de código corre App, Base y solo el canario (~10 min, ~17 min de cómputo); en `main`, App y Base; la suite completa (~40 min, 1 worker) los lunes y a pedido. **No repartir los e2e en varias máquinas**: cada una repite ~3 min de preparación y se paga la suma (los minutos gratis son ~2 000 al mes; si se agotan, también se frena el respaldo). El trabajo e2e libera disco al empezar y muestra `df -h` (antes fallaba por disco lleno, `ENOSPC`). Una vez falló por «puerto 54322 ocupado» en el runner: se re-corre el trabajo.
- **Cuentas de prueba:** el GM del mundo demo local es `gm@wiki.local` (Ana es jugadora).

## Trampas conocidas (ahorran horas)

- **Windows:** pipes binarios y rutas de docker desde Git Bash con `MSYS_NO_PATHCONV=1`. Supabase CLI: `pnpm.cmd exec supabase`. No hay React Testing Library en el proyecto.
- **Docker Desktop** a veces no arranca tras apagar la PC: error «docker-secrets-engine … engine.sock … acceso denegado». Se arregla borrando ese archivo (carpeta oculta en `%LOCALAPPDATA%\docker-secrets-engine`); **nunca** «Reset to factory defaults».
- **Base del usuario compartida** (`supabase_db_wiki-rol`, 54321/54322): otras sesiones la usan. Nada de `db reset`, ni mutarla, ni Playwright contra ella.
- **Next 16:** páginas con Cache Components; leer los docs en `node_modules/next/dist/docs/` antes de tocar páginas o metadata. `AGENTS.md` lo regenera `next dev`: no editarlo a mano.
- **Activity/remount, service worker y RLS** dieron problemas en F8b; los triggers de `blocks` calculan visibilidad con `combine_visibility`; `eff_visibility` en `pages`.
- Un `db push` pide antes: respaldo (`pnpm.cmd exec supabase db dump --linked --data-only -f D:\Ale\backups-wiki-rol\datos-publicos-<fecha>-antes-<tema>.sql`) y `--dry-run`. Nunca tocar `maps` ni `map_fog`.
- Nunca `git stash` pelado (la pila se comparte entre worktrees); usar commit WIP.

- **`pnpm verificar`:** corre en ~5-6 min y usa su propio Supabase (`wiki-rol-test`, 563xx; queda prendido, `pnpm verificar:bajar` lo apaga). Docker Desktop tiene que estar abierto. La app de los e2e va en el puerto 3200, nunca en el 3000. Si otra sesión está midiendo rendimiento, esperar: build + e2e cargan la PC. Intermitentes (2026-12-19): `sheets.spec.ts:53`, `sheets.spec.ts:410` y `themes.spec.ts:97` eran disco lleno del runner (`ENOSPC`), ya tratado en el CI; `inventory.spec.ts:193` tenía un reintento que no podía pasar (dejaba escudos equipados del primer intento), ya arreglado, pero **el primer fallo sigue sin causa probada** (Ana no ve en 20 s el límite que sube el GM; no se reproduce en local). Un e2e puede fallar una vez por intermitencia: mirar `verificar-logs/e2e.log` y repetir antes de culpar al cambio.

## Menores aplazados (detalle, para la sesión de deuda chica)

- **F12a (exportar):** el guardián no verifica que `order` sea la PK real; el chequeo de correos cubre solo 2 tablas; el texto y los href de Markdown no se escapan; los conteos del plan incluyen filas en papelera; la barra de progreso se reinicia por etapa; `aria-live` ruidoso; caso borde de `formatBytes`; el presupuesto de bytes cuenta caracteres; conteos del plan en secuencia; no se probó a mano con archivos reales en producción.
- **F12b (CSV):** el diálogo no atrapa el foco; ambigüedad si un título u opción contiene ` | ` o `, `; el texto `'=` se pierde en ida y vuelta; el mensaje de fallo de una fila nueva parcial no dice que la entrada se creó; el mismo `entryId` dos veces en un lote se aplica dos veces; la limpieza del e2e usa `waitForTimeout(500)`; un `toContainText("77")` laxo; un `.map` muerto en `plan.test.ts`.
- **F12d (PWA):** falta la prueba manual en un Android (la hace el usuario).
- **F12e (medición):** la guarda «el jugador ve menos que el GM» corre después de medir; `next build` incrusta la URL de Supabase (hay que construir con las variables del stack aparte); el selector de bloques cuenta 204 en vez de 200; `--solo-tabla` sin JSON tira error crudo; el segundo `rpc` de búsqueda ignora su `error`; la mediana descarta `null` sin avisar; solo se midió el jugador en el navegador.
- **Tests:** un e2e intermitente en la spec de mini-fichas (visto una vez en el CI del PR 75).
- **Fichas:** la lista de fichas del GM muestra valores sin efectos (Fichas modulares, parte 3).

## Mensaje para pegar al abrir la sesión

> Sos el ORQUESTADOR de Wiki_Rol (modelo Opus). Leé completo `docs/ORQUESTADOR.md` (rol, reglas, estado al 2026-12-18, trampas, cola y menores aplazados), la sección «Pendientes de toda la app» de `docs/ROADMAP.md` y `docs/CODESTYLE.md` («Cómo probamos»). Tu trabajo es **coordinar, no programar**: partí la cola en sub-sesiones (una por entrega, con `start_session`; las sub-sesiones y sus subagentes usan **solo Sonnet o Haiku**, nunca Opus), verificá cada informe con `git diff` y tests, mergeá según la autorización fija y mantené el ROADMAP al día. Llevá un registro (`progress.md` en una carpeta git-ignorada) para no perder el hilo si se te llena el contexto. Empezá por el ítem 0 de la cola y proponeme las primeras sub-sesiones; el brainstorming de cada diseño lo hacen ellas conmigo, de a una pregunta, en español rioplatense simple. Avisame solo cuando haya un diseño para aprobar, una migración para aprobar, o algo para probar a mano.
