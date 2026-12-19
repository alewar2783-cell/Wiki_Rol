# Guía F7 — Theming Engine (temas de mundo y de campaña)

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo (ROADMAP F7): que cada mundo y cada campaña tenga **su propio aspecto** (colores, fuentes, forma de los
> paneles, imagen de fondo) y que cada página pueda llevar un **ícono** (emoji o imagen) que acompaña a todos sus
> enlaces. La spec y el plan están en `docs/superpowers/specs/2026-11-08-theming-engine-design.md` y
> `docs/superpowers/plans/2026-11-08-theming-engine.md`.

## Qué hay

| Qué | Dónde |
|---|---|
| **El tema** — 14 colores, 2 fuentes, forma de los paneles (redondeo, borde, sombra) y fondo (imagen, ajuste, capa, fijo) | `src/lib/theme/` (`schema`, `defaults`, `merge`, `css`, `contrast`, `fonts`) |
| **9 estilos listos** — Fantasía oscura, Pergamino, Sci-fi, Terror, Pixel, Steampunk, Bosque, Marítimo, Cyberpunk | `src/lib/theme/presets.ts` |
| **Exportar / importar** el tema como `.json` (sin la imagen de fondo: es un archivo de un mundo) | `src/lib/theme/transfer.ts` |
| **Base de datos** — tabla `themes`, `save_theme`, `reset_campaign_theme`, `profiles.use_world_themes` | `supabase/migrations/20261117120000_themes.sql`, `…130000_theme_assets.sql` |
| **Aplicación** — el layout del mundo escribe un `<style>` con las variables del tema | `src/app/w/[worldSlug]/layout.tsx`, `src/server/queries/theme.ts` |
| **Editor** (Ajustes → Temas) con vista previa en vivo y avisos de contraste | `src/components/theme/`, `src/app/w/[worldSlug]/ajustes/page.tsx` |
| **Íconos de página** (emoji o imagen) | `src/lib/theme/page-icon.ts`, `src/components/pages/page-icon-*.tsx`, `setPageIcon` |
| **Ruta estable de imágenes** `/w/<slug>/imagen/<assetId>` | `src/app/w/[worldSlug]/imagen/[assetId]/route.ts` |

## Decisiones

- **El tema reestiliza todo el mundo**, pero no el login ni el panel. Cada persona puede apagarlo (botón de la paleta en
  la barra superior: «usar siempre el aspecto estándar»); se guarda en su perfil.
- **Herencia:** fábrica ← mundo ← campaña. La campaña guarda **solo lo que cambia**; lo demás sigue al mundo. Si el
  GM cambia el mundo, las campañas conservan lo suyo.
- **Qué tema ve cada persona** depende del contexto: un jugador, la campaña de su participación activa; el GM, la de la
  partida en curso (o solo el tema del mundo si no hay ninguna); en «Ver como…», la de esa participación.
- **No hay CSS libre.** Todo valor se valida en la base (`save_theme` / `theme_problem`: colores `#rrggbb`, números en
  rango, fuentes de la lista, fondo = una imagen de ese mundo) y otra vez al dibujar (`buildThemeCss`): lo guardado que
  no valida se descarta y se ve el aspecto de fábrica.
- **Fuentes: lista curada de 19** de Google Fonts, cargadas con `next/font` (cada una es una constante de módulo en
  `src/app/fonts.ts`; no hay fuentes subidas por el GM).
- **Contraste (WCAG AA):** el editor **avisa**, nunca bloquea; el GM decide.
- **Guardar** se ve al cambiar de página o recargar (no en tiempo real). **Aplicar un estilo listo** reemplaza todo lo de
  esa pestaña (menos la imagen de fondo que ya tenía).
- **El editor es para escritorio**; en móvil solo avisa de que hay que usar una pantalla más grande.
- **Forma de los paneles:** el redondeo es global (`rounded-wiki`); el grosor del borde y la sombra llegan solo a las
  superficies de contenido (clase `wiki-surface`: Ajustes, infobox, tablas y galerías, bloques panel, mini-fichas; el
  callout, que solo tiene borde a la izquierda, toma solo la sombra con `wiki-shadow`). Los velos `bg-black/50` de los
  diálogos se quedan fijos a propósito.
- **Íconos de página:** el emoji (hasta 16 letras) o `asset:<uuid>` de una imagen **de ese mundo** en `pages.icon`. Se
  ven en menciones, selector `@`, búsqueda, enlaces de vuelta, colecciones, infobox y vista previa de menciones. Una
  mención oculta (`???`) nunca lleva ícono.
- **La imagen de un ícono o de un fondo se pide siempre por la ruta estable** `/w/<slug>/imagen/<id>` (redirige a una
  dirección firmada nueva; `?t=thumb` pide la miniatura). Quién la puede leer lo decide `can_read_asset`: el fondo de un
  tema, cualquier miembro del mundo; el ícono de una página, quien puede ver esa página.

## Qué probar a mano

1. **Ajustes → Temas** (como GM): aplicá «Pergamino» y guardá; recargá una página del mundo: cambia todo el aspecto.
2. En la pestaña de una campaña, cambiá solo el acento: el resto dice «heredado del mundo»; «Volver a heredar todo»
   la deja igual al mundo.
3. Poné un texto casi igual al fondo: aparece el aviso de contraste con la proporción (p. ej. `1.04:1`).
4. **Exportar** baja un `.json`; **Importar** un archivo roto muestra el error y no cambia nada.
5. En una página: «Herramientas del GM» → **Ícono de la página**: un emoji o «Subir imagen»; míralo en una mención, en
   `@`, en Ctrl+K y en los enlaces de vuelta.
6. Como jugador, el botón de la paleta (barra superior) vuelve al aspecto estándar y de nuevo al tema.

## Pruebas

- **Vitest** (`src/lib/theme`, `src/components/theme`, `src/components/pages`, `src/server/actions/page-icon.test.ts`):
  modelo, mezcla, CSS (incluye valores hostiles), contraste, estilos listos, exportar/importar, editor, íconos.
- **pgTAP** (`supabase/tests/themes.test.sql`, `theme_assets.test.sql`): quién lee y quién escribe, validaciones de
  `save_theme`, lectura de imágenes de fondo e íconos.
- **e2e** (`e2e/themes.spec.ts`): el GM cambia el mundo y Ana lo ve al recargar sin perder el acento de su campaña; el
  acento según el contexto; el interruptor personal; exportar e importar; emoji en una página; y el **canario**: el
  ícono de una página oculta (`e1d00000-0000-4000-8000-000000000f77`) nunca llega a Ana ni a Bruno, y pedir su imagen da
  404, mientras que el GM sí la recibe.

## Lo que queda para más adelante

Marco ornamental de imagen (9-slice) y fuentes subidas por el GM (THEME-06 completo), tiempo real al guardar un tema
(hoy se ve al cambiar de página o recargar), una vista de tema para móvil, y el interruptor de tema por mundo (hoy es
uno solo por persona).
