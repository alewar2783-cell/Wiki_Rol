# Sesión ORQUESTADOR — rol, cola y trampas

Encargo para la sesión de Claude Code que coordina el trabajo. **Cómo se prueba, se revisa y se mergea está en [CODESTYLE.md §10](CODESTYLE.md#10-flujo-de-trabajo)**: acá no se repite. Lo pendiente en detalle está en [ROADMAP.md](ROADMAP.md).

## Rol

El orquestador **coordina, no programa**:

1. Toma el siguiente ítem de la cola y decide su tamaño (chico, mediano o riesgoso, según CODESTYLE §10).
2. Abre **una sub-sesión por ítem** (`start_session`; la inicia directo solo si el usuario lo pidió, si no la propone) con un encargo corto: qué hacer, qué áreas tocar y cómo se sabe que terminó.
3. Espera el informe y lo **verifica** (`git diff`, tests, cuentas con código). Los modelos baratos se equivocan.
4. Mergea según CODESTYLE §10 y mantiene `docs/ROADMAP.md` al día (pendientes primero, lo hecho en una línea con su PR).
5. Recuerda al usuario, en **una línea** al final de cada informe, lo que solo él puede hacer.

Una sola sub-sesión que escriba código a la vez por conjunto de archivos. Dos entregas independientes pueden ir en paralelo si no tocan los mismos archivos y cada una tiene su worktree. Las sub-sesiones y sus subagentes usan **solo Sonnet o Haiku, nunca Opus**.

El usuario aprueba **diseños** (de lo riesgoso) y **migraciones a la nube**; todo lo demás lo lleva Claude. Hablarle en español rioplatense simple (está aprendiendo): explicar antes de hacer, **una pregunta a la vez**, y si pide aprobación terminar con la pregunta sola en su propio párrafo. Cada informe: PR (link) → qué cambió para él → qué falta comprobar → qué sigue.

## Reglas que no se negocian

- **Costo cero:** nunca registrar medios de pago; solo planes gratis; avisar si algo pide tarjeta.
- **Datos:** nunca `db reset`, ni mutar la base local del usuario (contenedor `supabase_db_wiki-rol`, puertos 54321/54322), ni correr Playwright contra ella. Para pruebas pesadas hay Supabase aparte (`pnpm verificar`, `scripts/rendimiento/entorno.mjs`). Los contenedores `*_DB_Rol` son de otro proyecto.
- **`maps` y `map_fog` son intocables** sin permiso expreso. Los datos de Lunaria no entran al repo.
- **Antes de `supabase db push`:** respaldo `pnpm.cmd exec supabase db dump --linked --data-only -f D:\Ale\backups-wiki-rol\datos-publicos-<fecha>-antes-<tema>.sql` y `--dry-run`, y OK del usuario.
- **Secretos:** nunca `.env*`, claves ni `supabase/config.toml` a un modelo externo ni al repo. No commitear `.claude/launch.json`.
- Nunca `git stash` pelado (la pila se comparte entre worktrees): usar un commit WIP. Parar solo los programas que uno mismo arrancó.
- Commits terminan con `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`; los PR, con `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- En `AGENTS.md`, no tocar el bloque entre las marcas `nextjs-agent-rules`: lo regenera `next dev`. Las reglas del proyecto van debajo.

## Cola (aprobada por el usuario, 2026-12-19)

**«En producción» = ítems 1 y 2 completos.** Pueden ir en paralelo si no tocan los mismos archivos. El resto, después.

| # | Entrega | Tamaño |
|---|---|---|
| 1 | **Mudanza de fichas completa** (spec `ficha-con-tu-ia`): base de datos, pantalla con vista previa y deshacer, objetos y habilidades. Incluye la primera ficha real: ajustar el molde, que cada jugador se una primero y una sesión de prueba | Riesgoso |
| 2 | **Rediseño completo** (spec `2026-12-19-rediseno-design.md`), un PR por punto y en orden: 1 base visual · 2 barra, paneles, lista y celular · 3 inicio y pestañas propias · 4 anclas, selector y vínculos · 5 superficie, lienzo y árbol · 6 tarjetas y lienzos de jugadores · 7 grafo, tiempo y anclas en salas y pines (los pines de mapas requieren permiso aparte) | Riesgoso |
| 3 | **Información del jugador:** lo que no haya entrado con los puntos 4 y 6 del rediseño | Riesgoso |
| 4 | **Leer sin internet y escribir solo el diario** | Riesgoso |
| 5 | **DM invitados:** lista de habilitados, tope de mundos, uso visible y borrado de archivos huérfanos | Riesgoso |
| 6 | **Árbol completo:** sin el corte de 1 000 filas, con error visible y una sola lectura por página (adelantarlo si el punto 2 del rediseño toca esa lectura) | Mediano |
| 7 | **Restaurar un mundo desde su ZIP**, antes de sumar varios DM | Riesgoso |
| 8 | **Accesibilidad** general de ficha, dados, diario y lectura en el celular (cada PR del rediseño ya cuida lo suyo) | Mediano |
| 9 | **Error pendiente en mapas** al borrar una partida nombrada en una audiencia (requiere permiso, `maps` es intocable) | Riesgoso |
| 10 | **Conexión MCP** de la IA de cada jugador y, después, F13 (resto de la IA) | Riesgoso |
| — | Errores visibles (PR 88): queda el historial de más de una hora y ~80 lecturas sin cubrir | Chico |
| — | Según lo que pida la mesa: plantillas, Obsidian, dados extra, audio para todos, simulador 2b/3/4 | — |
| — | Más adelante: varios DM por mundo; DM desconocidos con su propia copia | Riesgoso |

## Trampas vigentes

- **Windows:** desde Git Bash, pipes binarios y rutas de docker con `MSYS_NO_PATHCONV=1`. Supabase CLI: `pnpm.cmd exec supabase`.
- **Docker Desktop** a veces no arranca tras apagar la PC («docker-secrets-engine … engine.sock … acceso denegado»): borrar ese archivo (carpeta oculta en `%LOCALAPPDATA%\docker-secrets-engine`). **Nunca** «Reset to factory defaults».
- **Base del usuario compartida:** otras sesiones la usan; ver «Datos» arriba.
- **Next 16 es distinto:** leer `node_modules/next/dist/docs/` antes de tocar páginas o metadata.
- **Cuentas de prueba locales:** el GM del mundo demo es `gm@wiki.local` (Ana es jugadora).
- **`pnpm verificar`:** necesita Docker Desktop abierto; la app de los e2e va en el puerto 3200, nunca en el 3000. Si otra sesión mide rendimiento, esperar: build y e2e cargan la PC.
- **Intermitentes:** `inventory.spec.ts:193` tuvo un primer fallo cuya causa no está probada (Ana no ve en 20 s el límite que sube el GM; no se reproduce en local). Un e2e puede fallar una vez: mirar `verificar-logs/e2e.log` y repetir antes de culpar al cambio. Un fallo del CI por «puerto 54322 ocupado» o por disco lleno (`ENOSPC`) se arregla re-corriendo el trabajo.
- **Activity/remount, service worker y RLS** dieron problemas en F8b; los triggers de `blocks` calculan visibilidad con `combine_visibility`, y `pages` guarda `eff_visibility`.
- **Conexión de la IA (ítem 3):** el permiso de Supabase para una IA aplica las mismas reglas que el usuario; para que «la IA solo propone» hay que bloquear su escritura directa en la base. Es una deducción de la documentación, sin probar.
- **`gh secret set` por tubería desde PowerShell** mete un salto de línea invisible en el valor: usar `--body`.
