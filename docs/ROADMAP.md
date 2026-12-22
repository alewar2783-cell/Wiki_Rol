# ROADMAP — Qué falta y qué se hizo

> Pendientes primero. Lo hecho está resumido con su PR; el detalle de cada entrega está en su [guía](guias/) (histórica) y en los specs de `docs/superpowers/` (históricos).
> Los IDs remiten a [SPECS.md](SPECS.md). El **orden** de la cola está en [ORQUESTADOR.md](ORQUESTADOR.md); cómo se trabaja cada entrega, en [CODESTYLE.md §10](CODESTYLE.md#10-flujo-de-trabajo).
> Al 2026-12-19: las 121 migraciones están en la nube y `main` está al día.

---

## Pendientes

### Cola aprobada (orden en ORQUESTADOR)

1. **Mudanza de fichas completa** (base de datos, pantalla, objetos y habilidades). Con el rediseño, es lo que falta para decir «en producción».
   - **Primera ficha real:** ajustar el molde con una ficha de Obsidian o Notion, que cada jugador se una primero (así la ficha nace con su dueño) y una sesión de prueba.
   - **Fichas con la IA de cada jugador** (parte del core): diseño aprobado por el usuario, en el PR 85. Orden: descargar el archivo (PR 1 de la spec, hecho en el PR 90) y la base para importar y deshacer (PR 2, hecha) y la pantalla de importación por tandas con deshacer (PR 3, hecha; ver `docs/superpowers/specs/2026-12-19-ficha-con-tu-ia-design.md`), probar con fichas reales, importar con vista previa y deshacer (PR 2 y 3), importar objetos y habilidades (PR 4 a 7) y, después, la **conexión MCP** (AI-01 a AI-06).
   - **Mudanza desde Notion** (spec `2026-12-19-importar-notion-design.md`, 5 PR): lector mecánico hecho (PR 1); faltan base y funciones, pantalla, mapa con la IA e inventario.
   - **Reacomodar campos (después de la pantalla de importación):** hoy un jugador no puede mover un campo propio entre módulos, cambiarle el tipo sin borrarlo y crearlo de nuevo, ni pasar su texto a Notas. El usuario pidió que reacomodar sea sencillo.
2. **Rediseño completo** (spec [2026-12-19-rediseno-design.md](superpowers/specs/2026-12-19-rediseno-design.md), 7 PR en orden):
   - Punto 1, base visual (colores, letras, íconos y dados del GM secretos): hecho en su rama, falta revisar y mergear.
   - Quedan: 2 barra, paneles, lista y celular; 3 inicio y pestañas propias; 4 anclas, selector único y vínculos; 5 superficie, lienzo y árbol; 6 tarjetas y lienzos de jugadores; 7 grafo con fuerzas, tiempo en tres vistas y anclas en salas y pines (los pines de mapas requieren permiso expreso aparte).
   - Con la próxima migración: sumar `alegreya` y `source-sans-3` a `theme_font_ids()` (hoy no se pueden elegir sobre un mundo con otras letras) y poder **mostrar después** una tirada secreta ya hecha.
3. **Información del jugador** (spec `2026-12-19-informacion-del-jugador-design.md`, 7 PR): nota rápida «sobre» y fuentes propias, vínculo con la página base, pedir algo que aún no existe, mudanza y capa «cambios de partida» (objetos y mapas al final; mapas necesita permiso expreso). Se coordina con los puntos 4 y 6 del rediseño.
4. **Leer sin internet y escribir solo el diario.** Hoy la PWA solo guarda la pantalla «Sin conexión»; ninguna página del mundo se guarda en el celular (decisión de privacidad a rediseñar).
5. **DM invitados** (ver SPECS §0 y QUESTIONS): la lista de habilitados ya está ([guía](guias/crear-mundos.md)); falta tope de mundos por DM, uso visible, borrado de los archivos de un mundo borrado y qué pasa al borrar la cuenta de un DM.
6. **Restaurar un mundo suelto desde el ZIP** de la F12a (hoy el ZIP es para llevarse los datos, no para volver a cargarlos). Antes de sumar varios DM.
7. **Accesibilidad:** revisión automática (axe), recorrido con teclado y contraste, empezando por ficha, dados, diario y lectura en el celular.
8. **Error en mapas** al borrar una partida nombrada en una audiencia (el PR 72 lo arregló en el resto). Autorizado por el dueño el 2026-12-22 (opción A de la [propuesta](superpowers/plans/2026-12-22-mapas-borrar-partida.md)). Programado en su rama, migración `20261231120000`; también arregla borrar un mundo con una página que nombra dos audiencias. Falta mergear y aplicarla a la base real, con otro OK.
9. **F13, resto:** instrucciones para IAs (AI-07), solicitudes de conocimiento redactadas por la IA (REQ-07), exportar a bóveda Obsidian (AI-08) y leer toda la wiki.
10. **Errores visibles:** hecho en el PR 88 (ver «Hecho»). Queda el historial de más de una hora (Vercel gratis guarda 1 hora; Sentry solo si no pide tarjeta) y las unas 80 lecturas sin cubrir (ver Rendimiento y deuda técnica). Pendiente chico: `readOrThrow` (`src/server/read.ts`) trata `42501` y `PGRST301` como lectura vacía sin dejar registro.
11. **Portada de una página común** (PG-01): hoy solo la tiene la ficha de un personaje (`characters.cover_asset_id`). Una página guarda ícono e imágenes de la Infobox. Falta una migración: columna `pages.cover_asset_id` (imagen del mismo mundo), sumarla a `can_read_asset` y a `get_page_view`, con pgTAP. El lugar ya está: el botón de imagen de la cabecera.

Según lo que pida la mesa: presets de tema, importador de Obsidian (IMP-01), otras notaciones de dados (DICE-02b), audio para todos (AUD-05), relaciones bidireccionales (DB-05), vista de sesión (SES-04), expansiones que cambian información (EXP-09, pregunta X-07), y el simulador de combate: la 2b (Lazo curativo y Maná del invocado) espera las pruebas del usuario; de las partes 3 y 4 están «Comparar» (dos variantes, muchas peleas) y «Guardadas» (solo en el navegador); falta la calculadora rápida y guardar en la base.
A futuro: **varios DM por mundo** (hoy el índice `world_members_one_gm` lo impide a propósito); **DM desconocidos con su propia copia** (repo nuevo con un solo commit, licencia, guía de instalación desde cero, revisión de seguridad completa).

### Rendimiento y deuda técnica

- **El árbol se corta en 1 000 filas sin aviso** (`max_rows = 1000` en `supabase/config.toml`): con más de mil páginas visibles faltan ramas. **`getWorldTree`** se lee **dos veces por página** (`w/[worldSlug]/layout.tsx` y `p/[pageId]/page.tsx`). Hay que devolver el árbol como un solo JSON o por partes, y compartir la lectura con `cache()`.
- **Una página de 200 bloques tarda ~6,5 s en 4G simulada** (meta NFR-02: 2 s). El cuello pasó al navegador: hidratar los bloques. Medición en la [guía F12e](guias/F12e-rendimiento.md).
- **`inventory.spec.ts:193` tuvo un primer fallo sin causa probada** (Ana no ve en 20 s el límite que sube el GM; no se reproduce en local). Su reintento ya no arrastra escudos del primer intento.
- Búsqueda abierta de ~405 ms a menos de 300 ms (opcional; la base responde en ~65 ms).
- Unas **80** lecturas de `src/server` con la forma `const { data } = await …` siguen sin mirar el error (87 en la auditoría; con el mismo criterio de conteo, 133 → 126 líneas). Ya pasan por `readOrThrow` (`src/server/read.ts`: registra código, ruta y causa y lanza un error con código para `error.tsx`) las de mundo, árbol, página con bloques, ficha y diario; el resto se pasa de a poco con esa misma función. Falta además guardar el registro más de una hora (Vercel gratis lo borra): ver las opciones en el informe del PR de errores.
- Dos cruces de capas (`src/lib/dungeons/player-view.ts`, `src/lib/quests/proposal.ts`) y ninguna regla de ESLint que los vigile.
- La lista de fichas del GM muestra valores sin efectos.
- Un e2e intermitente en la spec de mini-fichas (visto una vez en el CI del PR 75).
- **Menores aplazados.** F12a: el guardián no verifica que `order` sea la clave primaria real; el chequeo de correos cubre 2 tablas; el texto y los enlaces de Markdown no se escapan; los conteos del plan incluyen filas en papelera; barra de progreso y `aria-live`. F12b: el diálogo no atrapa el foco; ambigüedad con ` | ` o `, ` en títulos u opciones; el texto `'=` se pierde en ida y vuelta; el mismo `entryId` dos veces en un lote se aplica dos veces. F12e: la guarda «el jugador ve menos que el GM» corre después de medir; `next build` incrusta la URL de Supabase; la mediana descarta `null` sin avisar. F11d: no hay «Crear página» desde una misión.

### Solo el usuario puede hacerlo

- Probar la PWA en un Android (instalar, abrir desde el ícono, modo avión): [guía F12d](guias/F12d-pwa.md).
- Probar el ZIP del mundo con archivos reales. (El respaldo diario ya se abrió con la llave real el 2026-12-19: 70 tablas y 9 905 filas, igual que la copia manual; solo se abrió y se comparó, no se restauró en una base.)
- Bajar el ZIP de archivos cada tanto: el respaldo diario no incluye Storage.
- Confirmar que la app de Google no siga «En prueba» y a qué base apuntan las vistas previas de Vercel (no comprobado).
- Jugar una sesión real con los jugadores y anotar qué molesta: es la mejor fuente de tareas.
- Cualquier pago (Supabase Pro, Vercel Pro) es decisión suya: ninguna sesión registra tarjetas.

---

## Hecho

| Qué | PR | Fecha |
|---|---|---|
| F00 entorno y F0 fundaciones (login, base con RLS probada, CI), F1.1–F1.2 | antes del PR 1 | oct 2026 |
| **F1** mundos, campañas, partidas, invitaciones, árbol con visibilidad por audiencias, papelera, mundo demo y canario | 1–6 | 2026-10-25 |
| **F2** editor de bloques (TipTap), contenedores, imágenes, Infobox, «Ver como…», historial y restaurar | 7–17 | 2026-10-25 a 27 |
| **F3** enlaces, menciones, backlinks y búsqueda global (Ctrl+K) → MVP | 18–21 | 2026-10-27 a 28 |
| **F4** colecciones con vistas, plantillas, expansiones (DLC) y lore de campaña | 22–27 | 2026-10-28 |
| **F5** motores de fórmulas y dados, fichas, tiradas en el servidor con registro en vivo, sesiones | 28–33 | 2026-10-29 a 31 |
| **F6** diarios, solicitudes de conocimiento, menciones a bloques, avisos → **v1.0** | 34–40 | 2026-10-31 |
| **FP** publicación: solo Google, invitaciones, respaldo diario, móvil, papelera, ficha al unirse, diario continuo | 41–45 | 2026-10-31 a 11-01 |
| **Fichas modulares** (base, inventario, efectos, habilidades y magia, mini-fichas) | 46–50 | 2026-11-01 a 07 |
| **F7** temas por mundo y campaña, íconos de página | 51 | 2026-11-08 |
| **F8a** audio persistente · **F8b** mapas con capas y pines | 52 · 53 | 2026-11-09 · 10 |
| **Editor tipo Notion:** arrastre con puntero (ratón y dedo), barra de formato (color, resaltado, tamaño), «+» y asa, tablas simples y código | _(en su rama)_ | 2026-12-19 |
| **F9a** editor de imágenes · **F9b** niebla de guerra | 54 · 55–56 | 2026-11-13 · 14 |
| **F10a** grafo de conexiones · **F10b** conexiones manuales y posiciones | 57–58 · 66 | 2026-11-14 · 12-10 |
| **Mazmorras** (pedida 2026-11-17): editor del GM, contenido al azar, estado por partida y «Dirigir», pincel de niebla y fichas, vista para jugadores | 59, 60, 62, 63, 64 | 2026-11-17 a 12-06 |
| **Simulador de combate** (pedido 2026-11-18): parte 1 motor y pelea única; parte 2a habilidades en combate | 61 · 65 | 2026-11-19 · 12-09 |
| **F11a** calendarios · **11b** línea de tiempo · **11c** partidas en la línea · **11d** misiones | 67 · 69 · 70 · 71 | 2026-12-10 a 16 |
| Fix: borrar partidas nombradas en audiencias custom (queda mapas) | 72 | 2026-12-16 |
| **F12a** exportar el mundo (ZIP) · **12b** CSV de colecciones · **12c** guía de restauración probada · **12d** app instalable (PWA) · **12e** medición de rendimiento | 73 · 74 · 75 · 76 · 77 | 2026-12-16 a 19 |
| Reglas de merge y flujo, traspaso del orquestador, auditoría del flujo y la arquitectura | 78, 79, 80 | 2026-12-19 |
| Respaldo: `age` 1.4.0 para llaves post-cuánticas | 81 | 2026-12-19 |
| **`pnpm verificar`** y Supabase de pruebas aparte | 82 | 2026-12-19 |
| **Árbol y grafo rápidos** con `viewer_scope` (árbol del GM de 12 s a ~30 ms; migración en la nube) | 83 | 2026-12-19 |
| **CI liviano** (canario por PR, e2e completo semanal) y **respaldo que falla en rojo** sin secretos; funciona desde 2026-12-19 | 84 | 2026-12-19 |
| **Errores visibles:** `error.tsx`, registro y lecturas principales que ya no ignoran fallos | 88 | 2026-12-19 |
| **Ficha con IA, PR 1 de la spec:** formato, validador y descarga | 90 | 2026-12-19 |
| **Menos minutos de CI:** un PR que solo toca `docs/` ya no los gasta | 91 | 2026-12-19 |
| **Objetos: categorías del mundo** (pedido 2026-12-22): rarezas y tipos en el orden del GM, categoría de 1 a 10 para los tipos que él marque y usos a la vista; migración `20261226130000` | 130 | 2026-12-22 |
| **Bestiario por piezas** (pedido 2026-12-21): piezas propias, armador, combinaciones y grupos, «Probar en el Simulador» y «Poner en la partida» (migración `20261228120000`). Falta: abrir el armador desde la partida | 123, 135 | 2026-12-21 y 22 |
| **Combate en vivo** (pedido 2026-12-21): el GM lleva la pelea y cada jugador juega desde su celular; migración `20261226120000` | 125 | 2026-12-22 |
| **Música** (pedido 2026-12-22): escenas, mezcla y efectos para el GM, con su carpeta de la PC (nada se sube) y música libre de Incompetech | 127 | 2026-12-22 |
| **Ruleta de habilidades** (pedido 2026-12-22): catálogo del GM y tiradas por partida; migración `20261227120000` | 133 | 2026-12-22 |
| **De la mazmorra al combate** (pedido 2026-12-22): un pin de enemigo lleva su criatura del Bestiario, la sala arma la pelea o la simulación, y al terminar los vencidos quedan resueltos; migración `20261229120000` | [139](https://github.com/alewar2783-cell/Wiki_Rol/pull/139) | 2026-12-22 |
| **Ficha:** los cambios hechos mientras se abre se ven sin recargar | 134 | 2026-12-22 |
| **Plantillas de página** (pedido 2026-12-22): por tipo, con la habitual, duplicar y editar en un borrador; sumar los datos que faltan a las páginas que ya existen, con vista previa y deshacer; migraciones `20261230120000` y `20261230130000`. Falta: quitar a los jugadores la lectura de `collections.default_template_id` (un id sin nombre) cuando la versión nueva ya esté publicada | sin PR | 2026-12-22 |
| **Base de fábrica de plantillas de página** (TPL-05): 8 plantillas, una por tipo del menú «Tarjeta», con «Empezar con la base»; sin migración. Falta: que Alejo apruebe los [textos](plantillas-base-textos.md) | sin PR | 2026-12-22 |

---

## Riesgos principales

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Fugas de secretos | Crítico | RLS probada con pgTAP, canario en cada PR y [PERMISSIONS.md](PERMISSIONS.md) |
| Pérdida de datos (borrado, IA, error) | Alto | Auditoría con restauración, papelera de 30 días, respaldo diario cifrado (ADR-010); los archivos de Storage requieren el ZIP |
| Una IA que escribe de más | Alto | Solo propone; el jugador revisa y puede deshacer todo (ítem 3 de la cola) |
| Minutos de CI (~2 000 al mes) | Medio | Canario por PR, completo semanal ([CODESTYLE §10](CODESTYLE.md#10-flujo-de-trabajo)); si se agotan también se frena el respaldo |
| Límites de los planes gratuitos (1 GB de archivos, 500 MB de base, pausa a los 7 días sin uso) | Medio | Compresión y caché ([STRUCTURE §6.1](STRUCTURE.md)); robot anti-pausa; pagar Supabase Pro primero si hace falta (decisión del usuario) |
| Vercel Hobby es solo para uso no comercial | Medio | Cobrar a los DM obligaría a cambiar de plan; hoy no se cobra |
| Alcance grande para una sola persona | Alto | Entregas chicas, flujo por riesgo y documentación corta |
