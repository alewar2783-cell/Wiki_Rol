<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Reglas de Wiki Rol

Wiki de rol en Next 16 + Supabase + Vercel. Trabajan varias personas, cada una con su propio Claude. Estas reglas valen para cualquier sesión.

**Leer antes de escribir código:** [docs/CODESTYLE.md](docs/CODESTYLE.md) (convenciones y flujo, §10) y, si se tocan datos, [docs/PERMISSIONS.md](docs/PERMISSIONS.md). Lo pendiente está en [docs/ROADMAP.md](docs/ROADMAP.md). Cómo se reparte el trabajo: [docs/COLABORAR.md](docs/COLABORAR.md).

- **Rama y PR siempre.** Nunca subir directo a `main`: lo que llega a `main` se publica en la web que usan los jugadores.
- **Probar en local antes de subir:** `pnpm verificar`. Un solo push por PR, porque los minutos de GitHub Actions son pocos y los comparte el respaldo diario.
- **La seguridad está en la base (RLS).** Un jugador no puede enterarse de que existe algo oculto: ni el texto, ni el título, ni un contador, ni un mensaje de error distinto.
- **Base real:** no aplicar migraciones (`supabase db push`) ni tocar datos de producción sin el OK del dueño, un respaldo del momento y `--dry-run`.
- **`maps` y `map_fog` no se tocan** sin permiso expreso del dueño.
- **Nada privado en el repo:** claves, `.env*`, ni fichas, nombres o textos reales de jugadores y campañas. Los ejemplos se inventan.
- **Costo cero:** solo planes gratis; no registrar medios de pago.
- Textos de interfaz en español y en `src/i18n/es.ts`; sin emojis; colores, fuentes e íconos según el tema y [docs/DESIGN.md](docs/DESIGN.md).
- No usar `git stash` a secas ni parar programas que uno no inició.
