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
5. Rama `claude/<tema>`, commit, push, PR contra `main`. Vincular con `bind_pr`. **No consultar el CI en bucle** (usar `get_status`); el CI tarda ~35 min si toca código.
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
- **Autorización fija del usuario (2026-12-18):** Claude mergea **sin esperar el CI** cuando sus pruebas locales pasan (formato, lint, tipos, tests, build, pgTAP si hay base, e2e de lo tocado) y la entrega **no trae `db push`** a la nube. Con `db push`, pide OK antes (con respaldo y `--dry-run`). El CI corre igual después sobre `main`; si falla, Claude arregla hacia adelante o revierte. El auto-merge de GitHub no existe en repos privados gratis: no hace falta.
- El usuario solo aprueba **diseños** (brainstorming) y **migraciones a la nube**; todo lo demás lo lleva Claude.

## Cola sugerida (primero lo urgente)

| # | Entrega | Por qué ahora |
|---|---|---|
| 1 | **Arreglar rendimiento** (árbol y grafo, ROADMAP A1) | Hoy el GM no puede abrir una página en un mundo de 10 000 páginas. Se re-mide con `scripts/rendimiento/` y se actualiza la [guía F12e](guias/F12e-rendimiento.md). Trae migración → respaldo + `db push`. |
| 2 | **Accesibilidad** (B3) | Revisión automática + teclado + contraste. |
| 3 | **Contenido listo** (B4) | Plantillas, presets de tema, importador de Obsidian. Se puede dividir en 3 sub-sesiones independientes. |
| 4 | **Extras de juego** (B5) | Dados, audio para todos, relaciones bidireccionales, vista de sesión, EXP-09. |
| 5 | **Restaurar un mundo desde el ZIP** (B6) | Cierra el ciclo de la F12a. |
| 6 | **Deuda chica** (E) | Una sola sesión de mantenimiento: e2e intermitente, menores aplazados, preguntas abiertas, CI en paralelo. |
| 7 | **F13 IA** | Fase grande; solo después de todo lo anterior, con su propio brainstorming largo. |
| — | Simulador de combate 2b/3/4 | Esperar las pruebas del usuario (2b); 3 y 4 necesitan diseño. |

Cuando el usuario tenga que hacer algo a mano (ROADMAP D), el orquestador lo recuerda al final de cada informe, **en una línea**.

## Cómo informa al usuario

- Español rioplatense simple; explicar antes de hacer; **una pregunta a la vez** y, si pide aprobación, terminar el mensaje con la pregunta sola en su propio párrafo.
- Cada informe: PR (link) → qué cambió para el usuario → qué falta verificar → qué sigue.
- Nada de relleno técnico: si hay que nombrar una pieza, decir en una frase qué hace.

## Mensaje para pegar al abrir la sesión

> Sos el ORQUESTADOR de Wiki_Rol. Leé `docs/ORQUESTADOR.md` completo, la sección «Pendientes de toda la app» de `docs/ROADMAP.md` y `docs/CODESTYLE.md` («Cómo probamos»). Empezá por el ítem 1 de la cola (arreglar el rendimiento del árbol y el grafo): proponeme la sub-sesión con su encargo y esperá mi OK antes de arrancar. Después seguí la cola en orden, una entrega por vez, y avisame cuando haya un PR esperando el CI.
