# Guía F12a — Exportar el mundo (respaldo en un .zip)

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Primera parte de la F12 (exportación completa de mundo, NFR-07). La spec y el plan están en
> `docs/superpowers/specs/2026-12-16-f12a-exportar-mundo-design.md`.

## Qué hace

El GM baja con un botón un archivo `.zip` con **todo su mundo**: los datos, los archivos que subió y las páginas escritas en
Markdown (el formato que entiende Obsidian). Sirve como copia de seguridad y para llevarte tus páginas a otro lado.

El ZIP **se arma en tu navegador**, no en el servidor. Por eso, si el mundo es muy grande, el navegador puede quedarse sin
memoria: la pantalla te avisa antes de empezar.

## Cómo se usa

1. Entrá a **Ajustes del mundo** (`/w/<mundo>/ajustes`) como GM y buscá la sección **«Respaldo»**.
2. Tocá **«Exportar mundo»**. Te muestra cuánto pesa aproximadamente.
3. Tocá **«Empezar»**. Vas a ver una barra con las etapas: Tablas, Archivos, Páginas y Armando el ZIP.
4. Al terminar, el navegador baja `mundo-<slug>-<AAAA-MM-DD>.zip` y aparece un resumen.
5. Si querés frenar, tocá **«Cancelar»**: no se baja nada y el botón queda listo para reintentar.

Solo el GM puede hacerlo. Un jugador que escribe la dirección de los ajustes ve «Página no encontrada».

## Qué trae el ZIP

| Qué | Dónde |
|---|---|
| Resumen de la exportación (fecha, mundo, filas por tabla, archivos que no se pudieron bajar) | `manifest.json` |
| Explicación corta de las carpetas | `LEEME.txt` |
| Una tabla por archivo, con todas las filas | `datos/*.json` (por ejemplo `datos/pages.json`) |
| Los archivos originales (imágenes, audios), sin miniaturas | `archivos/<id>.<extensión>` |
| Las páginas en Markdown, en carpetas según el árbol | `paginas/…/*.md` |

Si un archivo no se puede bajar, la exportación **sigue** y lo anota en `manifest.json` y en el resumen.

## Qué NO trae

- Historial de cambios (`audit_log`, `change_batches`).
- La papelera (todo lo borrado).
- Emails y códigos de invitación.
- Miniaturas de las imágenes.

## Ojo: contiene secretos

El ZIP incluye **lo que todavía no revelaste a los jugadores** (páginas ocultas, bloques solo-GM, notas secretas). No lo
compartas con ellos ni lo subas a un lugar público.

## Qué probar

- [ ] **Exportar con archivos reales:** en un mundo con imágenes y audios subidos de verdad, comprobar que `archivos/` los trae y que `manifest.json` no lista faltantes. (El mundo de ejemplo «Eldoria» tiene archivos falsos, sin objeto en Storage: ahí `archivos/` queda vacío y el manifest los anota como no bajados. El test automático solo exige `manifest.json`, `datos/pages.json` y al menos un `.md` en `paginas/`.)
- [ ] **Abrir las páginas en Obsidian:** abrir la carpeta `paginas/` como bóveda y revisar títulos, menciones, imágenes y que ningún nombre se pise.
- [ ] **Cancelar a la mitad:** empezar, tocar «Cancelar» y comprobar que no se baja nada y que se puede volver a exportar.
- [ ] **Revisar `LEEME.txt`:** que se lea bien y que describa las carpetas reales.
- [ ] **Probar con un mundo grande:** mirar el aviso de memoria y que la exportación termine.

## Qué queda fuera (por ahora)

- **Restaurar** un mundo desde el ZIP: hecho en la T9 ([guía F12c](F12c-restaurar.md)).
- **Exportar a CSV** (DB-12).
- **La guía del respaldo automático de la base (BAK-03).**

No hay migración de base: no hace falta `db push`.

## Cómo lee la base

El rol normal (`authenticated`) no puede hacer `select *` en muchas tablas (columnas como `visibility` o `deleted_at` no tienen permiso). Por eso las filas se leen con dos funciones de la base, `export_world_count` y `export_world_rows` (migración `20261216130000_export_world.sql`): solo el GM del mundo puede llamarlas, solo aceptan tablas de la lista permitida y solo leen. Tests: `supabase/tests/export_world.test.sql`.
