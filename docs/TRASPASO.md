# Traspaso: terminar de pasar el mockup a la página real (2026-12-21)

Para quien sigue este trabajo desde otra computadora. Primero leer [COLABORAR.md](COLABORAR.md) (instalación y reglas para publicar) y [AGENTS.md](../AGENTS.md).

## La tarea
La web funciona; falta que se vea y se use como el mockup aprobado.

## El mockup (no está en el repo)
Tiene datos reales, así que el dueño lo manda aparte: `mockup-para-companera.zip`.

1. Descomprimirlo **fuera del repositorio**.
2. Dentro de la carpeta `referencias`: `py -m http.server 5199 --bind 127.0.0.1`
3. Abrir `http://127.0.0.1:5199/sistema-diseno/index.html`.

Qué leer ahí:
- `sistema-diseno/SISTEMA.md`: reglas visuales (es la referencia, no código para copiar).
- `sistema-diseno/V3-NOTAS.md`: rutas del mockup y qué datos son de ejemplo.
- `feedback-2026-12-21-mockup-v3`, `-v3b`, `-v3c`, `-v3d`: lo que pidió el dueño, en ese orden; las capturas marcan el elemento. Lo más nuevo manda.

Nada de ese zip se sube al repositorio.

## Ramas y PR abiertos

| PR | Rama | Qué es | Estado al 2026-12-21 |
|---|---|---|---|
| [110](https://github.com/alewar2783-cell/Wiki_Rol/pull/110) | `claude/arreglos-carga` | Arreglos: `/panel` en bucle, línea de tiempo en blanco, importador | Listo para publicar (verificado por quien lo hizo) |
| [111](https://github.com/alewar2783-cell/Wiki_Rol/pull/111) | `claude/ficha-real-c78745` | La ficha como el mockup | Ver «Ficha», abajo |
| [112](https://github.com/alewar2783-cell/Wiki_Rol/pull/112) | `claude/mockup-v3-local` | Hub, ajustes, lista lateral, línea de tiempo, Mundo | A medias; solo se probaron los tipos |
| [113](https://github.com/alewar2783-cell/Wiki_Rol/pull/113) | `claude/npc-capas-dabc01` | NPC en tres capas y notas compartibles | Borrador; cambia datos y seguridad: lo decide el dueño |

`claude/mudanza-obsidian-c68c71` (guiones de importación) está subida y no es parte de esta tarea.

## Orden sugerido
1. **Publicar 110** y después **111** (el merge lo hace el dueño).
2. **Terminar 112**: traer `main` (y 111 ya publicado) y verificar. El último commit es un `wip`: `src/lib/panels/card-types.ts`, `src/i18n/es-crear.ts` y las props `initialTemplate*` del formulario de crear son para el menú «Tarjeta» y **todavía no están conectados** (los textos deben acabar en `es.ts`).
3. **Portar lo que falta**, comparando pantalla por pantalla contra el mockup.

### Lo que probablemente falta
No se comparó la web punto por punto; confirmar cada uno antes de hacerlo.

- Wiki: cada sección como hub propio y editable por el GM (v3: 6-10, 13; v3c: 2, 3).
- Árbol lateral: menú de tres puntos, ordenar y filtrar dentro del buscador, barra de crear con mini menús y plantillas de árbol de relaciones (v3b: 1-3; v3c: 1).
- Grafo al estilo Obsidian: filtros en menú, imágenes, físicas, pesos, sin números en las aristas (v3c: 5-7).
- Líneas de tiempo: menú con la Global primero y vista en paralelo (v3b: 14).
- Simulador de combate (v3b: 16; v3c: 8).
- Celular: unificar con `mockup-celular/` (táctil de 44 px).

### Ficha
En 111 están el equipamiento por zonas, habilidades Activa/Pasiva, el diario en tarjetas, las barras del mundo, las imágenes importadas y la tanda de «Básico» (v3d). Hoy se le trajo `main` y se resolvieron los conflictos: en Ajustes, «barras del mundo» quedó dentro del grupo Reglas. Revisarlo mirando la pantalla.

## Base de datos
- Producción tiene las migraciones de `main`, incluida `20261223120000_personal_theme`.
- **Sin aplicar:** `20261224120000_sheet_cover` y `20261224130000_ability_nature` (PR 111), y `20261224140000_page_layers` (PR 113).
- Las aplica **solo el dueño**, antes del merge, con respaldo y `--dry-run`.

## Para saber
- Las capturas y notas del mockup hablan de un mundo «Vitrina»: existe solo en la PC del dueño. En otra PC se usa el mundo demo del `seed.sql`.
- Los checks de GitHub Actions están corriendo: un check en rojo puede ser una falla real, mirarlo con `gh pr checks`. Antes de subir, verificar en local con `pnpm verificar --e2e canary` (con Docker abierto). No usar `[skip ci]`.
- El servidor de desarrollo tarda varios minutos en la primera carga de cada ruta.
- Fecha que importa: los jugadores entran el 2027-01-01.
