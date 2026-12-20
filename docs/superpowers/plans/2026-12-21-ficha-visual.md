# Ficha visual (rediseño aprobado) — plan por tandas

Fuente: mockup v2 aprobado por el dueño (privado, fuera del repo) y su FEEDBACK-1. Del mockup se copia
solo la estructura y el estilo; los ejemplos del repo son inventados. Cada tanda se puede publicar sola.

## Reglas del dueño que valen para todas
- El jugador quita y reordena todo; el GM no fija bloques.
- Efectos de estado: lista oficial por mundo que define el GM. Hasta que exista, ejemplos fijos (Aturdido, Envenenado, Quemado, Congelado, Sangrado, Bendecido, Invisible, Cansancio).
- Lo oculto lleva candado solo si quien mira sabe que existe; nada se filtra (RLS, canario).
- Anda a 375 px y es liviano; sin emojis; íconos y colores del tema; textos en `src/i18n/es.ts`.

## Lo que ya existe (no se rehace)
`sheet-screen` (dos paneles en PC), `sheet-tabs` (pestañas fijas: trasfondo, stats, inventario, habilidades, minifichas, notas; abiertas/visibles en localStorage), `sheet-hud` (identidad, recursos, estados, equipo activo, stats), `portrait`, `inventory/*` (con filtros y `equipped-slots`), `abilities/*`, `effects/*` (estados, efectos temporales, receta), `minis/*`.

## Tanda a) Esqueleto visual (sin tablas nuevas)
Cabecera con portada y retrato (cambiables, reutiliza `portrait`); barra lateral «Ahora» que se contrae a una tira de iconos con números; pestañas con el estilo del mockup; componente `FoldCard` (título que pliega la tarjeta, teclado y `aria-expanded`) usado en las tarjetas existentes. En el celular la barra pasa a una tira fija arriba. Plegado y orden: por ahora en localStorage detrás de una interfaz `useSheetPrefs` que en la tanda b) se cambia a la base. Pasada estética con Opus al final.

## Tanda b) Vida/Maná, estados y recordatorios
Campo de número libre en Vida y Maná (restar 300) más botones ±N editables. Efectos de estado: agregar, quitar y cambiar duración desde una lista de ejemplo (`status-effects` ya existe: se amplía). Recordatorios del jugador en la barra. **Migración:** `sheet_prefs(sheet_id, user_id, data jsonb)` con lo plegado, el orden y los recordatorios; RLS: solo el dueño de la ficha y el GM leen/escriben lo suyo; pgTAP con un ajeno. Plegado/orden pasan de localStorage a la base.

## Tanda c) Inventario
Economía adentro de Inventario (sale de la barra). Filtros: tipo, rareza, equipado y búsqueda (parte ya está en `item-filters`). Modo de fila compacta. Muñeco de equipado que se reacomoda (piezas generales y accesorios «cantidad + 1 libre»). Tabla «Equipado y efectos» (objeto + efecto corto) en Resumen, en «Listo para pelear» y en la vista Equipamiento del inventario. Sin tablas nuevas si el efecto corto sale de `effects` existentes; si no, una columna en `sheet_items` con su pgTAP.

## Tanda d) Habilidades y pestañas propias
Habilidades comprimibles (fila compacta y plegado por grupo). Pestañas propias armadas con bloques (nombre editable, agregar/quitar/ordenar bloques de una lista corta: texto, imagen, tabla, lista de habilidades, lista de objetos, minifichas). **Migración:** `sheet_custom_tabs` con RLS y pgTAP; los bloques que apuntan a habilidades u objetos ocultos no aparecen (se resuelven con la visibilidad de la base).

## Tanda e) Diario modular
Entradas con fecha opcional, sesión opcional y etiquetas; vistas agrupadas por día, sesión, etiqueta o sin agrupar. Se apoya en el diario existente (`journal`); migración solo si faltan etiquetas/fecha, con RLS y pgTAP.

## Cómo se prueba cada tanda
Vitest (vistas puras y modelos), lint, tipos; navegador integrado sobre la base de pruebas en PC y 375 px; al final `pnpm verificar --e2e canary`. Un commit por tanda, sin push. Migraciones: nada de `db push` sin OK y respaldo.
