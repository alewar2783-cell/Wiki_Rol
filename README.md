# Wiki Rol

Wiki colaborativa para campañas de rol: editor por bloques estilo Notion, paneles e Infobox estilo Terraria Wiki/Fandom,
enlaces y grafo estilo Obsidian, secretos granulares por personaje estilo Kanka, fichas con fórmulas y dados con registro
en tiempo real, mapas con niebla de guerra y música persistente.

**Stack:** Next.js (App Router) · TypeScript · Tailwind · Supabase (PostgreSQL + RLS, Auth con Google, Realtime, Storage) · Vercel.

Uso personal: un GM, varios mundos homebrew organizados en **Mundo → Campañas → Partidas → Personajes**, jugadores en persona y online (con el móvil).

> Estado: **F00 completa** (entorno listo y 4 ejercicios de práctica en `practica/`). Siguiente: **F0 — Fundaciones**. Aún no hay código de la app.

## Documentación

| Documento | Contenido |
|---|---|
| [docs/SPECS.md](docs/SPECS.md) | Qué hace el producto: requisitos con ID y prioridad |
| [docs/STRUCTURE.md](docs/STRUCTURE.md) | Arquitectura, stack, estructura de carpetas, ADRs |
| [docs/DATA_MODEL.md](docs/DATA_MODEL.md) | Tablas, columnas, catálogo de bloques |
| [docs/PERMISSIONS.md](docs/PERMISSIONS.md) | Modo Secreto, RLS, catálogo de fugas, tests de seguridad |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Fases, entregables y riesgos |
| [docs/CODESTYLE.md](docs/CODESTYLE.md) | Convenciones de código, SQL, tests y git |
| [docs/DESIGN.md](docs/DESIGN.md) | Layout, tokens del tema, componentes, lenguaje visual de secretos |
| [docs/QUESTIONS.md](docs/QUESTIONS.md) | Decisiones abiertas con propuesta por defecto, y las ya resueltas |
| [docs/LEARNING.md](docs/LEARNING.md) | Cómo trabajamos juntos y qué aprender en cada fase |
| [docs/guias/F00-entorno.md](docs/guias/F00-entorno.md) | Guía paso a paso de la fase actual: preparar tu PC |

Orden de lectura sugerido: LEARNING → SPECS → PERMISSIONS → ROADMAP. STRUCTURE, DATA_MODEL y CODESTYLE son más técnicos: se entienden mejor a medida que avanzamos.

## Desarrollo local (cuando exista código)

```bash
pnpm install
supabase start
pnpm db:reset      # migraciones + seed
pnpm dev
```
