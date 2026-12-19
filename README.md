# Wiki Rol

Wiki colaborativa para campañas de rol: editor por bloques, páginas con Infobox, enlaces y grafo, secretos por personaje, fichas con fórmulas y dados en tiempo real, mapas con niebla de guerra, calendarios, línea de tiempo y música persistente. El sistema de juego es homebrew: nada asume reglas concretas.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 4 · Supabase (PostgreSQL con RLS, Auth, Realtime, Storage) · Vercel. Todo en planes gratuitos.

Los datos se organizan como **Mundo → Campañas → Partidas → Personajes**. Un mundo es un espacio cerrado: lo que un usuario no puede ver se filtra en la base de datos y nunca llega al navegador.

## Estado (2026-12-19)

- **Publicada y en uso:** web en Vercel, base en Supabase (São Paulo), login solo con Google. Los jugadores entran por invitación; hay un solo GM por mundo.
- **Hecho:** todo lo de [docs/ROADMAP.md](docs/ROADMAP.md) salvo lo marcado como pendiente: editor, enlaces y búsqueda, colecciones, fichas modulares, dados, diarios, temas, audio, mapas, niebla, grafo, calendarios, línea de tiempo, misiones, mazmorras, simulador de combate, exportar el mundo, CSV y app instalable.
- **Respaldo:** cada noche un robot de GitHub copia la base, la cifra con `age` y la guarda 30 días ([guía FP](docs/guias/FP-publicacion.md)). Los archivos de Storage no entran en esa copia.
- **Pendiente principal:** primera ficha real, errores visibles, importar fichas con la IA de cada jugador, leer sin internet y DM invitados. Está ordenado en el [ROADMAP](docs/ROADMAP.md).

## Arrancar en 15 minutos

Requisitos: Node 24, pnpm y Docker Desktop abierto.

```bash
pnpm install
pnpm db:start
```

`pnpm db:start` levanta Supabase local y aplica las migraciones y el mundo demo (`supabase/seed.sql`, que también lista las cuentas de prueba). Copiá `.env.example` a `.env.local` y pegá las claves que muestra `pnpm exec supabase status`.

```bash
pnpm dev
```

La wiki queda en `http://localhost:3000`. Para entrar con email y contraseña en local, `NEXT_PUBLIC_AUTH_PASSWORD_ENABLED=true` (ya viene así en `.env.example`).

Antes de subir un cambio, un solo comando corre formato, lint, tipos, tests, build, pgTAP y los e2e de lo tocado contra un Supabase de pruebas aparte:

```bash
pnpm verificar
```

Otros comandos: `pnpm check` (lint, tipos y tests), `pnpm db:test` (pgTAP), `pnpm db:reset` (reconstruye la base local), `pnpm db:types` (regenera tipos tras una migración).

## Orden de lectura para quien llega

1. Este README.
2. [docs/STRUCTURE.md](docs/STRUCTURE.md): cómo está armado el código y por qué.
3. [docs/CODESTYLE.md](docs/CODESTYLE.md): reglas de código, pruebas y el flujo de trabajo (chico, mediano, riesgoso).
4. [docs/PERMISSIONS.md](docs/PERMISSIONS.md): cómo se protegen los secretos. Leerlo antes de tocar datos.
5. [docs/ROADMAP.md](docs/ROADMAP.md): qué falta y en qué orden.
6. [docs/COLABORAR.md](docs/COLABORAR.md): si sos una segunda persona que programa: instalación, reparto y quién publica.

## Resto de la documentación

| Documento                                  | Contenido                                                                                                                  |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| [docs/SPECS.md](docs/SPECS.md)             | Qué hace el producto, con requisitos con ID                                                                                |
| [docs/DATA_MODEL.md](docs/DATA_MODEL.md)   | Conceptos de datos y catálogo de bloques                                                                                   |
| [docs/DESIGN.md](docs/DESIGN.md)           | Layout, tokens del tema y lenguaje visual de los secretos                                                                  |
| [docs/QUESTIONS.md](docs/QUESTIONS.md)     | Decisiones abiertas y ya resueltas                                                                                         |
| [docs/ORQUESTADOR.md](docs/ORQUESTADOR.md) | Rol de la sesión que coordina a Claude, cola y trampas                                                                     |
| [docs/LEARNING.md](docs/LEARNING.md)       | Cómo trabajamos con quien está aprendiendo                                                                                 |
| [docs/guias/](docs/guias/)                 | Guías por entrega. Vigentes: FP (publicar), F12c (restaurar), FM (fichas), F12e (medir rendimiento); el resto es histórico |
| [docs/auditorias/](docs/auditorias/)       | Auditorías puntuales; la de 2026-12-18 dio origen a esta limpieza                                                          |
| [docs/superpowers/](docs/superpowers/)     | Specs y planes de cada entrega: histórico, no se mantiene                                                                  |
