# ROADMAP — Plan de desarrollo por fases

> Cada fase entrega algo **usable** y termina con su "Definición de terminado" (DoD).
> Los IDs remiten a [SPECS.md](SPECS.md). El orden prioriza: seguridad primero → contenido → interacción de mesa → multimedia.
>
> **Cómo trabajamos (A-02):** lo construimos entre los dos y tú estás aprendiendo desde cero. Por eso las estimaciones son
> holgadas e incluyen tiempo para entender cada pieza. Cada fase indica **qué aprenderás**; el detalle está en [LEARNING.md](LEARNING.md).

```
F00 Entorno y bases ─► F0 Fundaciones ─► F1 Mundos+Árbol ─► F2 Editor ─► F3 Enlaces+Búsqueda ─► [MVP: wiki con secretos]
     ─► F4 Colecciones+Plantillas ─► F5 Fichas+Dados+Sesiones ─► F6 Diarios ─► [v1.0: herramienta de mesa]
     ─► F7 Tema ─► F8 Audio+Mapas ─► F9 Editor de imagen y niebla ─► F10 Grafo ─► F11 Calendario+Línea de tiempo ─► F12 Pulido
```

---

## F00 — Entorno y bases (≈ 2–3 semanas)
- Instalar herramientas: Git, Node.js LTS, pnpm, VS Code, Docker Desktop. Crear cuentas: Supabase, Google Cloud (para el login con Google), Vercel. GitHub ya está.
- Mini-proyectos de práctica fuera del repo (ver LEARNING §3): una página HTML, un componente React, una tabla en Supabase.
- **Aprendes:** terminal, Git, qué es frontend/backend/base de datos, primeros pasos con JavaScript/TypeScript y React.

**DoD:** puedes clonar un repo, ejecutar `pnpm dev`, hacer un commit y un push.

## F0 — Fundaciones (≈ 2–3 semanas)
- Repo, Next.js + TypeScript strict, Tailwind, shadcn/ui, ESLint/Prettier.
- Supabase local, primera migración, generación de tipos, `seed.sql` con usuarios de prueba.
- CI (GitHub Actions): lint, typecheck, Vitest, pgTAP, build. Workflow anti-pausa de Supabase.
- Login **con Google** (ROLE-01), tabla `profiles`.
- Bucket de Supabase Storage y Server Action de URL firmada (prueba con una imagen), con compresión WebP.
- Tokens de diseño base y shell vacío (sidebar, topbar, lienzo, columna de Infobox, navegación inferior móvil).
- Despliegue en Vercel.
- **Respaldo diario cifrado con `age`** + anti-pausa con GitHub Actions. Generar el par de llaves y guardar la privada. (BAK-01, BAK-04)

**Aprendes:** estructura de un proyecto Next.js, componentes, rutas, variables de entorno, migraciones SQL, CI.
**DoD (en local, 2026-10-25):** entras con email y contraseña en tu PC y ves tu panel; CI verde. Lo de producción (Google, Supabase en la nube, Vercel, respaldos) pasa a **FP**.

## F1 — Mundos, roles y árbol de páginas (≈ 3–5 semanas)
- Jerarquía: `worlds`, `campaigns`, `playthroughs`, `characters`, `participations`, `world_members` (un solo GM), `playthrough_invites` + RPC `join_playthrough`. (HIER-01..08, ROLE-02..05)
- Crear ficha de partida desde plantilla o **copiando** la de otra partida (HIER-05).
- Participación activa ("Lyra · Los Lobos"): selector y `active_participation_id`. Selector de **partida en curso** para el GM. (ROLE-07, HIER-09)
- Ajustes: miembros, invitaciones, personajes.
- `pages` con árbol, carpetas, DnD en sidebar, breadcrumbs con `???`, papelera. (TREE-01..07)
- **Infraestructura de visibilidad**: enum, audiencias (campaña/partida/personaje/participación) y su expansión, columnas `eff_*`, triggers, `can_see`, `known_by_active`, selector "Revelar a…", todo nace oculto. (PERM-01..03, ROLE-07b)
- **Auditoría desde el día uno**: `audit_log`, lotes y trigger genérico en cada tabla nueva; papelera. (AUDIT-01, AUDIT-02, ROLL-02)
- Tests pgTAP de la matriz para `pages`. Test canario e2e (versión inicial).
- **Prueba de restauración**: restaurar un respaldo en el Supabase local. (BAK-03; hecha en la F12c, ver guía)

**Aprendes:** relaciones entre tablas, RLS, triggers, Server Actions, tests.
**DoD:** creas un mundo con 2 campañas y 3 partidas; un jugador juega el mismo personaje en 2 partidas (con ficha copiada); revelas una página solo a una partida y el test canario confirma que nada más viaja, y que en la otra partida aparece "¡El personaje no sabe esto!".

## F2 — Editor de bloques e Infobox (≈ 6–10 semanas) — *la fase más grande*
- Spike inicial (1–2 semanas): árbol de bloques + DnD + TipTap por bloque.
- Tabla `blocks`, registro de tipos, render y edición, `applyBlockOps`, autoguardado, deshacer. (ED-01..06, ED-11, ED-13, ED-14)
- Slash menu, transformaciones, DnD de bloques.
- Contenedores: columnas, paneles, desplegable. (LAY-01, LAY-02, LAY-05..08)
- Imágenes en Supabase Storage (compresión WebP y miniaturas al subir).
- Infobox: pestañas de imagen + propiedades ad-hoc (texto, número, select, checkbox, imagen). (PG-01..05, DB-04)
- Visibilidad por bloque y por propiedad, indicadores del GM y advertencia "¡El personaje no sabe esto!". (PERM-04, PERM-05, PERM-07)
- "Ver como…" (ROLE-08).
- Botón **Guardar** y puntos de guardado, compactación de autoguardados. (ED-13b, AUDIT-08)
- Historial de página/ficha, **restaurar** (GM) y **deshacer mis últimos 5 guardados** (todos), borrado protegido. (AUDIT-04, ROLL-01, ROLL-03, ROLL-04)

**Aprendes:** estado en React, componentes complejos, drag & drop, JSON, editores de texto.
**DoD (en local, 2026-10-27) ✅:** una página de NPC con 2 columnas, un panel "Trasfondo oscuro" oculto y una propiedad "Verdadera lealtad" visible solo para un personaje; los jugadores ven lo que les toca (con advertencia cuando corresponde) y no reciben lo oculto. Es la "Capitana Vesna" del mundo demo y la vigila el test canario ([guía F2](guias/F2-editor.md)). "Deshacer mis últimos 5 guardados" (ROLL-04) pasa a F5/F6, donde editan los jugadores.

## F3 — Enlaces, backlinks y búsqueda (≈ 3–4 semanas) → **MVP**
- Menciones `@` / `[[`, selector rápido, crear página al vuelo, alias, `???` para páginas ocultas. (NAV-01, NAV-02, NAV-04, NAV-08)
- Trigger de extracción a `links`, sección de backlinks. (NAV-03)
- Tarjetas de vista previa al hover (en móvil: pulsación larga).
- Búsqueda global Ctrl+K con fragmentos y ruta completa, filtrada por RLS. (NAV-05, NAV-06)

**DoD (MVP):** el mundo real que estás preparando puede vivir en la app y usarse como wiki con secretos durante una sesión.

## FP — Publicación (cuando quieras jugar con tus jugadores)
Se hace cuando la wiki sea útil para una sesión real (lo natural: después del MVP de F3). Hasta entonces, todo vive en tu PC.
- **Login con Google** (ya configurado en local, sin depósito ni tarjeta: solo la *Google Auth Platform*). En la web publicada **solo Google**: crear cuenta con email queda apagado (2026-10-31). Alternativa gratis si algún jugador no quiere Google: Discord (A-12).
- **Supabase en la nube** (proyecto gratuito), migraciones aplicadas, sin cuentas de prueba.
- **Vercel Hobby** conectado a GitHub, variables de entorno de producción.
- **Respaldo diario cifrado con `age`** + robot anti-pausa (BAK-01..04).
- Revisar que el registro libre (crear cuenta) quede cerrado o limitado a invitaciones.

**DoD:** tus jugadores entran desde su móvil a la web publicada y ven lo que les corresponde.

**En curso (2026-10-31):** código listo (solo Google en la web publicada, invitaciones que sobreviven al login, robot de respaldo diario con anti-pausa). Faltan los pasos con tus cuentas: [guía FP](guias/FP-publicacion.md).

**Primer feedback de un jugador (2026-10-31):**
- FP.2 ✅ móvil: menú lateral, menú inferior que marca dónde estás, Dados y Registro separados, texto de ayuda que ya no se superpone, servidor en São Paulo.
- FP.3 ✅ papelera de mundos, campañas y partidas (30 días; hay que escribir el nombre para confirmar).
- FP.4 ✅ ficha automática al unirse a una partida (con la plantilla de ficha de la campaña, en Ajustes; solo la ven el jugador y el GM). Además: la sesión se recuerda al volver a abrir la web (la portada te lleva a tu panel) y las páginas tienen direcciones legibles (`/p/la-cueva-de-lyra-f5270756`).
- FP.5 ✅ el diario es un cuaderno continuo y privado: todas las secciones en una página, plegables, abre en lo último escrito, búsqueda, expandir/contraer todo, nota rápida (va a la sección de hoy), compartir secciones con compañeros elegidos de la partida (con bloques que siguen privados), títulos sin mayúsculas forzadas y las secciones ya no llenan el árbol.

**Fichas modulares ([guía FM](guias/FM-fichas-modulares.md)):**
- Parte 1, Base ✅ (2026-11-01): moldes por mundo (D&D Simplificado, Rolleandou, En blanco), ficha por partida, campos, HUD, pestañas, identidad, trasfondo, stats, recursos, estados y notas.
- Parte 2, Inventario ✅ (2026-11-01): objetos, catálogo del mundo, panel lateral con página propia, monedas con conversión, espacios de equipo con límite, **Equipo activo** en el HUD y **Dar** con aceptación.
- Parte 3, Efectos ✅ (2026-11-05): efectos de objetos equipados, estados y temporales (rondas o hasta descansar), receta de cálculo editable por mundo y por ficha, desglose de cada número, tiradas con bono y origen oculto solo para el GM. La lista de fichas del GM aún muestra valores sin efectos.
- Parte 4, Habilidades y magia ✅ (2026-11-05): hechizos, habilidades, pasivas y competencias por categoría; costos de recursos u objetos y usos propios; **Usar** con aviso en el registro y **Deshacer**; barras que pueden quedar en negativo (con confirmación o bloqueo por mundo); efectos pasivos y al usar (renovar, apilar, acumular); favoritas en el HUD; recuperación con **Descansé** y **Pasó una ronda**; catálogo del mundo; habilidades ocultas.
- Parte 5, Mini-fichas ✅ (2026-11-07): invocaciones, compañeros, objetos vivos y aliados como fichas compactas que se arman con un molde, se asignan a un personaje y se abren en su propia pantalla; estrella para fijarlas arriba, duración en rondas o hasta descansar (se despiden solas), despedir y traer de vuelta, catálogo de modelos del mundo y mini-fichas sueltas del GM.

## F4 — Colecciones, plantillas y expansiones (≈ 5–7 semanas)
- `collections`, `property_definitions`, `page_property_values`, tipos de propiedad (incluida Relación). (DB-01..03, DB-06)
- Vista Tabla editable y virtualizada; Vista Galería; vistas guardadas; columnas ocultas. (DB-07, DB-08, DB-10, DB-11, PERM-06)
- Bloque de vista de colección incrustada (ED-09).
- Motor de plantillas: crear, guardar página como plantilla, instanciar, plantilla por defecto de colección. (TPL-01..04)
- **Expansiones (DLC)**: crear, asignar contenido, habilitar por campaña, activar/desactivar por partida, propiedades de ficha de expansión. (EXP-01..08)
- Lore de campaña (páginas con ámbito de campaña). (HIER-10)

**DoD:** un bestiario de 300 criaturas editable en tabla y visible como galería; nuevas criaturas salen de una plantilla; una expansión con 20 criaturas nuevas solo aparece en la partida donde la activaste.
**Hecho (en local, 2026-10-28) ✅:** es el Bestiario del mundo demo, con la expansión "Magia oscura" activa solo en Los Lobos ([guía F4](guias/F4-colecciones.md)). Quedan para más adelante: propiedades de ficha de expansión (EXP-05) y registrar la sesión de activación (con F5), relaciones bidireccionales (DB-05), CSV (DB-12), plantillas de ejemplo (TPL-05) y la vista de línea de tiempo (DB-09, F11).

## F5 — Fichas, fórmulas, dados y sesiones (≈ 4–6 semanas)
- `engines/formula` (parser, dependencias, ciclos) y `engines/dice` (cualquier dN, `kh`/`kl`, desglose) con cobertura de tests ≥ 95 %.
- Bloques contador, barra, estados, fórmula; variables de página; candado 🔒 para fórmulas con datos ocultos. (ED-07, SHEET-01..05, SHEET-07)
- Botón de tirada inline + micro-panel de modificadores + bandeja libre con botones rápidos. (DICE-01..06)
- `roll_log` + Server Action `rollDice` + panel en tiempo real + tiradas ocultas del GM. (LOG-01, LOG-02, LOG-05)
- **Sesiones de juego** por partida: iniciar/terminar, página de resumen, tiradas agrupadas. (SES-01..03)
- Sincronización en tiempo real de fichas (SHEET-08).
- **Sesiones automáticas** e **informe de sesión**; panel de auditoría; **respaldo al terminar cada sesión**. (AUDIT-03, AUDIT-05, AUDIT-06, BAK-01) Ficha usable cómodamente en el móvil.

**DoD:** en una sesión (presencial u online), los jugadores tiran desde sus fichas en el móvil y todos ven el registro al instante, agrupado bajo "Sesión N"; el GM tira en secreto.
**Hecho (en local, 2026-10-31) ✅:** lo comprueba el test e2e "DoD F5" ([guía F5](guias/F5-fichas-dados.md)). Quedan para más adelante: el respaldo al terminar cada sesión (BAK-01, con FP), la lista "Revisar al copiar" (F-25), propiedades de la Infobox editables por el jugador, deshacer los propios guardados (ROLL-04, F6), resaltar críticos (LOG-04) y la vista de sesión para jugadores (SES-04).

## F6 — Diarios de jugador (≈ 2–3 semanas) → **v1.0**
- Diario por participación (personaje en partida), entradas públicas (grupo de la partida)/privadas asociadas a la sesión, backlinks con privacidad dual. (DIA-01..04)

**DoD v1.0:** cubre la wiki + la mesa de juego para una partida real durante un mes sin incidencias de secretos.

- **Solicitudes de conocimiento** (botón, selección de una parte, clic derecho/mantener pulsado sobre `???`) con aprobación total o parcial; menciones a bloques. (REQ-01..06, REQ-08, NAV-09)
- **Campana de notificaciones**. (NOTIF-01..04)

**Hecho (en local, 2026-10-31) ✅ → v1.0:** lo comprueba el test e2e "DoD v1.0" (una noche de partida: el GM prepara
una página con un secreto y abre la sesión; Ana escribe su diario con un párrafo privado y pide información; el GM se
entera por la campana y le revela el secreto solo a ella; Bruno, de la misma partida, nunca recibe ni el secreto, ni lo
privado del diario, ni la solicitud), junto con el canario ampliado a diarios, solicitudes y avisos
([guía F6](guias/F6-diarios.md)). El "mes de partida real sin incidencias" se comprueba jugando. Quedan para más
adelante: fecha de calendario en las entradas (DIA-05), la skill de IA que redacta solicitudes (REQ-07), avisos push
(NOTIF-05) y los avisos de IA, deshacer propio y respaldos (NOTIF-02/03, con sus fases).

## F7 — Theming Engine (≈ 2–3 semanas)
- Editor de tema con vista previa, paleta, fondo, tipografías, validador de contraste, íconos inline. (THEME-02..05, THEME-07)
- **Tema por campaña** encima del tema del mundo, aplicado según el contexto. (THEME-01, THEME-01b)

**Hecho (en local, 2026-11-08) ✅:** el editor está en Ajustes → Temas (una pestaña por campaña, vista previa en vivo, avisos de contraste), con 9 estilos listos, forma de los paneles (redondeo, borde, sombra), imagen de fondo, exportar/importar JSON (THEME-06 parcial, 08, 09), un interruptor personal para volver al aspecto estándar, y los íconos de página como emoji o imagen. Queda para más adelante el marco ornamental 9-slice y las fuentes subidas ([guía F7](guias/F7-temas.md)).

## F8 — Audio persistente y mapas (≈ 4–6 semanas)
Se hace en dos partes, cada una con su spec, plan y PR: **8a Audio** y **8b Mapas**.
- Bloque/propiedad de audio (caché en el navegador para no gastar transferencia), reproductor global de una pista en el layout raíz, mini-reproductor flotante. (AUD-01..04)

**Hecho 8a Audio (PR 52, 2026-11-09) ✅:** el GM sube audios (mp3, ogg, wav, m4a; hasta 20 MB, directo a Storage) y los pone en un **bloque** o en una **propiedad** de la Infobox/colecciones. Un solo reproductor para toda la app sigue sonando al navegar, con un **mini-reproductor** abajo a la izquierda (play/pausa, volumen, bucle, progreso, «volver al origen», cerrar) y un **service worker** que guarda cada audio una vez por dispositivo, comprobando siempre el permiso. Queda para después el panel de uso de almacenamiento, limpiar archivos huérfanos y el audio para todos (AUD-05, F12). ([guía F8a](guias/F8a-audio.md))
- Mapas Leaflet: subida, capas, pines con preview, visibilidad, mapas anidados, bloque de mapa. (MAP-01..06)

**Hecho 8b Mapas (PR 53, 2026-11-10) ✅:** sección **Mapas** con lista y pantalla de mapa (Leaflet, zoom, panel para prender y apagar capas). El GM sube la imagen (hasta 8 000 px y 30 MB, directo a Storage), pone **pines** con ícono y color (enlazan a una página o a otro mapa; los de página muestran la vista previa al pasar el ratón), suma **capas** de imagen con opacidad y orden, y decide la **visibilidad** del mapa, de cada capa y de cada pin (un mapa puede ser de una expansión). Un pin hacia algo que no ves se ve como «???». Hay un **bloque «Mapa»** para páginas (solo lo inserta el GM) y el service worker guarda cada imagen una vez por dispositivo. Queda para después: niebla de guerra y capas de anotaciones (F9), pines personales de los jugadores (F12), «Ver como…» en mapas, limpiar archivos huérfanos. ([guía F8b](guias/F8b-mapas.md))

## F9 — Editor de imágenes y niebla de guerra (≈ 4–5 semanas)
- Konva: anotación y formas, filtros no destructivos, exportar. (IMG-01, IMG-02, IMG-05, IMG-06)
- Niebla de guerra visual **por partida** con revelado en tiempo real. (IMG-03, IMG-04)

Se hace en dos partes, cada una con su spec, plan y PR: **9a Editor de imágenes** y **9b Niebla de guerra**.

**Hecho 9a Editor de imágenes (PR 54, 2026-11-12) ✅:** el GM abre la imagen de un bloque de imagen, de la base de un mapa o de una capa en una pantalla aparte (solo escritorio, con **Konva**), dibuja con pincel, línea, flecha, rectángulo, elipse, texto y borrador (colores, grosores, deshacer y rehacer) y aplica 9 filtros (brillo, contraste, saturación, tono, sepia, blanco y negro, pixelado, posterizado y tinte). **«Aplicar» crea una imagen WebP nueva** con las mismas medidas y el bloque, el mapa o la capa pasan a usarla (los pines no se mueven); la original se conserva, las ediciones se guardan en `image_edits` (solo GM) para seguir editando, «Volver a la original» deshace el cambio y «Descargar» baja el WebP. Tope de edición de 4 096 px de lado. Además se cerró el hueco de la F8: solo el GM puede insertar o cambiar bloques de imagen, y de paso el disparador de audio, mapa e imagen ya no rompe las copias de catálogo ni el deshacer de los jugadores. Queda para después: capas de anotaciones vivas en mapas, retratos, propiedades y galerías, limpiar archivos huérfanos y el panel de almacenamiento (la niebla de guerra se hizo en la 9b, abajo). ([guía F9a](guias/F9a-editor-imagenes.md))

**Hecho 9b Niebla de guerra (PR 55, 2026-11-13) ✅:** el GM tapa un mapa con una **niebla por mapa y partida** y la va revelando con pincel, rectángulo y elipse (para revelar o para ocultar), «Revelar todo», «Ocultar todo» y deshacer (hasta 20 pasos) desde el modo **«Niebla»** del mapa (solo escritorio; se guarda 400 ms después del último trazo). Los jugadores de **esa** partida la ven en negro opaco, con los pines tapados sin dibujar, y **cómo se abre en tiempo real, sin recargar**; nunca reciben la niebla de otra partida (con una participación activa, solo la suya). La máscara es una grilla de bits de hasta 512 celdas por lado guardada en base64 (`map_fog`); el aviso en vivo es una tabla sin datos (`map_fog_events`) más una reconsulta al volver el foco o reconectar. El bloque «Mapa» de las páginas también la dibuja, y si cambia el tamaño de la imagen del mapa la niebla se borra. Es solo visual (S-05). Queda para después: limpiar los archivos huérfanos, que la auditoría guarde la máscara completa en cada versión (sin retención), que la niebla se revele sola por el movimiento de fichas, más precisión que una celda y editar desde el móvil. ([guía F9b](guias/F9b-niebla.md))

## F10 — Grafo de conexiones (≈ 2–3 semanas)
Se hace en dos partes, cada una con su spec, plan y PR: **10a Datos, seguridad y visor de solo lectura** y **10b Conexiones manuales, posiciones fijas y filtros por tipo manual**.
- RPC `get_graph()` con RLS, Cytoscape, filtros, grafo local. (GR-01, GR-04, GR-05, GR-06) — **hecho en la 10a**
- Conexiones manuales con etiqueta, posiciones fijas, arrastrar para conectar. (GR-02, GR-03, GR-07) — **hecho en la 10b**

**Hecho 10a Grafo de conexiones, solo lectura (PR 57, 2026-11-14) ✅:** una pantalla **«Grafo»** en la barra lateral (para todos los miembros) dibuja con **Cytoscape + fcose** las páginas que quien mira puede ver y cómo se conectan: **menciones** (línea fina gris) y **relaciones** (línea sólida con flecha y el nombre de la propiedad). Cada nodo lleva el ícono de la página, el color de su colección y un tamaño según su cantidad de conexiones. Hay filtros por colección, por tipo de conexión y «Mostrar páginas sin conexiones», y un **grafo local** de 1 a 3 saltos alrededor de una página (`foco` y `saltos` en la dirección, así se comparte). Con el ratón, pasar por un nodo muestra su vista previa y el clic abre la página; en el celular, un toque abre una tarjeta con «Abrir página». «Ver como lista» muestra lo mismo como tabla accesible. Cada página tiene un panel **«Conexiones»** (plegado de entrada) con su grafo local y un enlace «Ver en el grafo». Todo lo arma la función `get_graph`, en el servidor, con las mismas reglas que los backlinks: lo que alguien no ve **no existe** para su navegador (ni nodo, ni arista, ni «???»), y «Ver como…» (solo GM) la usa igual. Tope de 1 500 nodos en el mundo (500 en el grafo local): al pasarlo, la pantalla pide filtrar. Queda para después: conexiones manuales y posiciones fijas (10b), optimizar `get_graph` en mundos con miles de relaciones, mostrar entradas de diario y Sigma.js si Cytoscape no alcanza. ([guía F10a](guias/F10a-grafo.md))

**Hecho 10b Grafo editable (en local, 2026-12-09) ✅:** el GM dibuja **conexiones manuales** entre páginas (etiqueta, color, flecha), arrastrando en el modo **«Conectar»** o desde el panel «Conexiones» de cada página (que anda también en el celular). Nacen **ocultas** y se revelan con el selector de visibilidad de siempre; un jugador las ve solo si ve la conexión y las dos páginas. En escritorio, arrastrar un nodo lo **fija** para todos; clic derecho → «Soltar», o «Soltar todos». Se suma el filtro **«Manuales»**. `get_graph` quedó más rápida con miles de relaciones (≈ 1,4 s → 0,23 s con 3 000, como GM); en el mundo demo mejoró poco (≈ 0,26 s → 0,21 s) y no llegó a la meta de la mitad. Sin probar en un navegador real: lo táctil, la línea punteada al arrastrar y el caso de guardado fallido. Falta antes de usarlo en la nube: merge y `db push`. Queda para después: editar el grafo desde el celular, deshacer, disposición por campaña y revisar `CanonicalPagePath` (depende de un detalle interno de Next) al actualizar Next. ([guía F10b](guias/F10b-grafo.md))

## Mazmorras (fuera del plan original; pedida el 2026-11-17)
Función nueva que el usuario pidió después de la F10a: que el GM dibuje **mazmorras vistas desde arriba** sobre una grilla de casillas (salas y pasillos rectangulares, puertas, varios pisos unidos por escaleras y pines que dicen qué hay en cada sala), con un **generador** de pisos al azar. No tiene IDs en [SPECS.md](SPECS.md). Se hace en **tres etapas**, cada una con su spec, plan y PR:
- **Etapa 1, editor del GM — hecha ✅ (2026-11-17).**
- **Mejora 1b, contenido y descripciones al azar — hecha ✅ (2026-11-17).**
- **Etapa 2a, estado por partida y pantalla «Dirigir» del GM — hecha ✅ (2026-11-21).**
- **Etapa 2b, pincel de niebla y fichas de jugadores — hecha ✅ (2026-11-22).**
- **Etapa 3, vista para jugadores** (revelado por sala y por niebla, tiempo real y modo pantalla) — hecha ✅ (2026-11-22, en la rama `mazmorras-3`).

**Hecho etapa 1 Editor del GM ✅:** sección **Mazmorras** en el menú (solo para el GM) con lista y pantalla de mazmorra. Cada mazmorra tiene hasta 20 **pisos** con su grilla (de 1 a 60 casillas por lado); el GM dibuja **salas** y **pasillos** arrastrando sobre el plano (SVG propio, con zoom de 16 a 48 px por casilla), las mueve y les cambia el tamaño, y la base rechaza que se superpongan o se salgan de la grilla. Pone **puertas** en el borde entre dos salas (normal, con llave o secreta) y **pines** (enemigo, loot, trampa, acertijo, NPC, objeto, nota y escalera; en una casilla o «sin lugar fijo», con cantidad, notas y enlace a una página, o a otro piso si es una escalera). Al tocar una sala se abre su **ficha** con tipo, peligro, luz, medidas, texto para leer en voz alta, descripción, notas del GM y los totales de sus pines; el color de la sala sale del nivel de peligro y del tema. Un **generador con semilla** arma un piso (la misma semilla da el mismo plano) y lo reemplaza en una sola operación. Hay un **bloque «Mazmorra»** para páginas (solo lo inserta el GM). Editar es solo de escritorio; en el móvil se ve el plano y se abren las fichas. **Ningún dato de mazmorras llega a un jugador**: 404 en las pantallas y «Mazmorra no disponible» en el bloque; lo vigilan pgTAP, un e2e y un canario. Queda para más adelante: estado por partida (etapa 2), vista de jugadores con revelado y visibilidad (etapa 3), salas con forma libre, escala, imagen de fondo, exportar y copiar mazmorras, y editar desde el móvil. ([guía Mazmorras 1](guias/mazmorras-1-editor.md))

**Hecho etapa 2a Estado por partida y «Dirigir» ✅:** pedida el 2026-11-21 («mostrar a los jugadores el mapa en una pantalla y que solo se vea lo que hicieron, y yo desde otra ir modificando»). Se hace en **tres PR** (2a, 2b pincel y 3 vista para jugadores; spec `docs/superpowers/specs/2026-11-21-mazmorras-2-3-partida-y-jugadores-design.md`). Esta primera entrega agrega cuatro tablas de **estado por partida** (salas reveladas y visitadas, puertas abiertas o reveladas, pines resueltos y la sala del grupo), la columna `dungeon_pins.player_visible`, los avisos `dungeon_events` para el tiempo real y la función `dungeon_move_party`, todo **solo del GM** (RLS). La pantalla de la mazmorra gana el modo **«Dirigir»** (excluyente con «Editar»): el GM toca una sala para revelarla u ocultarla, una puerta para cambiarla, un pin para resolverlo y arrastra la **ficha del grupo** (con «Revelar al entrar»); hay «Revelar piso» y «Ocultar piso», contadores («Reveladas 3/9 · Pines resueltos 2/7») y un aviso si no hay partida en curso. Los cambios son optimistas con vuelta atrás. «Generar piso» y «Generar contenido» ahora avisan que se pierde el estado de las partidas. Los jugadores **todavía no ven nada** (eso es la etapa 3); los **mapas no se tocaron**. Lo vigilan pgTAP, un e2e y el canario (el seed trae estado de ejemplo para «Los Lobos»). ([guía Mazmorras 2a](guias/mazmorras-2a-estado-y-dirigir.md))

**Hecho etapa 2b Pincel de niebla y fichas de jugadores ✅:** pedida el 2026-11-22 («debe ser sencillo para el master ocultar salas, pintar niebla o mostrar partes, y acomodar a los jugadores en el mapa»). Segundo de los tres PR. «Dirigir» gana dos herramientas, **Pincel** y **Jugadores** (la barra pasa a Revelar salas · Pincel · Puertas · Pines · Jugadores · Grupo). Con el **pincel** el GM arrastra sobre el plano para **mostrar** o **tapar** casillas (tamaño 1, 2 o 3, o rectángulo), con **Deshacer** (hasta 20 pasos) y **Borrar pincel**; **tapar funciona también sobre una sala revelada**, porque la niebla pintada es de **tres estados por casilla** (sin pincelar, mostrada, tapada) y no un bit. El plano del GM rayado marca lo que los jugadores no ven. Con **Jugadores** el GM pone **una ficha por jugador** de la partida (círculo con iniciales y color), la arrastra o la lleva tocando una casilla, la quita o usa «Poner a todos»; con «Revelar al entrar» mover una ficha revela y marca visitada la sala de llegada. La base suma `dungeon_fog`, `dungeon_tokens` y `dungeon_move_token`, solo del GM; «Ocultar piso» ahora también borra el pincel; **redimensionar un piso borra su niebla de todas las partidas**. Los jugadores **todavía no ven nada** (etapa 3, que verá las fichas solo sobre casillas visibles); los **mapas no se tocaron**. Lo vigilan pgTAP, Vitest, un e2e y el canario (el seed trae niebla y fichas de ejemplo para «Los Lobos»). ([guía Mazmorras 2b](guias/mazmorras-2b-pincel-y-fichas.md))

**Hecho etapa 3 Vista para jugadores ✅:** tercer y último PR. Los jugadores abren **Mazmorras** (el menú solo lo muestra si ya hay algo para ver) con su cuenta, en la TV o en el celular, y ven el plano **oscuro con solo lo que el GM mostró a su partida**: las casillas visibles (la misma regla de la 2b), las salas reveladas con su nombre y su **texto para leer en voz alta** (la del grupo, destacada), las puertas, los pines marcados «Visible para jugadores» y las fichas de los jugadores, con pestañas por piso. **En vivo**: lo que el GM revela, pinta o mueve aparece sin recargar (si se cae la conexión se conserva lo último que se vio). **«Pantalla completa»** ajusta el plano a la TV. Los jugadores **nunca leen las tablas**: solo dos funciones de la base (`get_player_dungeon` y `list_player_dungeons`) que devuelven lo ya recortado, sin descripciones, notas del GM, salas ocultas ni pines no visibles; la niebla es **por partida** (todos los de la partida ven lo mismo). El GM con «Ver como…» ve la vista del jugador. Guía: [mazmorras-3-vista-jugadores.md](guias/mazmorras-3-vista-jugadores.md). Se probó con pgTAP, Vitest y e2e (`e2e/dungeons-player.spec.ts` más el canario); **no** se probó en una TV real ni en iOS. Queda: niebla por jugador, tocar una sala para ver más, teclado y lector de pantalla en el plano.

**Hecho mejora 1b Contenido y descripciones al azar ✅:** pedida tras probar la etapa 1. **Generar piso** puede rellenar cada sala (casilla «Incluir contenido y descripciones de las salas», marcada por defecto) y, en la ficha de una sala en modo edición, el botón **Generar contenido** rellena solo esa. Por sala sale el peligro y la luz (según su tipo), las medidas (1 casilla = 1,5 m), una descripción de 3 frases, un texto corto para leer en voz alta y los pines (enemigos que escalan con el peligro, botín, trampas, acertijos, PNJ, objetos y notas; el jefe siempre trae un enemigo, la entrada nunca). Los textos salen de **tablas de frases propias** (`content-tables.ts`), gratis y sin internet, separadas de la lógica para ampliarlas. La base suma `replace_room_content` y extiende `replace_floor_content`, siempre en una sola transacción y solo para el GM. Reemplazar pide confirmación y no se puede deshacer. Queda fuera: IA de pago, contenido por «nivel» o con monstruos de un bestiario, escala configurable, regenerar solo los pines y deshacer. ([guía Mazmorras 1, sección 1b](guias/mazmorras-1-editor.md))

## Simulador de combate (fuera del plan original; pedido el 2026-11-18/19)
Función nueva que el usuario pidió después de las mazmorras: una herramienta **solo del GM**, solo de texto, que hace pelear a fichas de la Wiki con las reglas de **Rolleandou**, con una inteligencia que elige ataques y defensas, y cuenta **todo** lo que pasa en un registro. No tiene IDs en [SPECS.md](SPECS.md). Es un proyecto grande y se hace en **cuatro partes**, cada una con su plan y su PR (spec: `docs/superpowers/specs/2026-11-19-simulador-combate-design.md`):
- **Parte 1, motor y pelea única — hecha ✅ (2026-11-19).**
- **Parte 2, habilidades en combate** — entrega 1 hecha en local ✅ (2026-12-08: columna `combat`, sección «En combate», ejemplos, Batido de velocidad, Disparo certero, concentración, sangrado); **entrega 2 pendiente** (Lazo curativo y Maná del invocado). Spec: `docs/superpowers/specs/2026-12-05-simulador-combate-2-habilidades-design.md`.
- **Parte 3, análisis** (muchas peleas en un Web Worker, Comparar A contra B, Calculadora rápida, órdenes fijas) — pendiente.
- **Parte 4, guardar simulaciones** (tabla `combat_simulations`, historial) — pendiente.

**Hecho parte 1 Motor y pelea única ✅:** **Ajustes → Combate** elige el sistema del mundo (Ninguno / Rolleandou) y qué campo de la ficha es cada stat (V, Precisión, F, DMG, DMG.D, DMG.M, HP y Maná; viene relleno con las claves del molde Rolleandou). Con un sistema elegido, el GM tiene la pantalla **Simulador** (`/w/<mundo>/simulador`, entrada del menú). Se arman hasta 6 bandos y 24 combatientes con fichas de cualquier partida del mundo, modelos del Catálogo (con «Cantidad») y **enemigos rápidos**; «Editar» cambia dados, HP, maná, ataques, personalidad, «Lejos o preparado» y «Puede rendirse» **solo en la copia**. **Pelea única** y **Paso a paso** corren en el navegador (motor puro en `src/engines/combat/`, con azar con semilla) y dejan un **registro en español** agrupado por ronda, con las tiradas, la defensa elegida, el daño y lo que «piensa» cada uno, con filtros por ronda y combatiente. Reglas completas de Rolleandou sin habilidades: ataques básicos, las cuatro defensas con todos sus casos, Reacción, crítico, interponerse, huir y rendirse, con tope de 200 rondas. **Nada se guarda: las fichas, sus recursos y el Registro de tiradas no cambian** (lo vigila un e2e). Solo el GM lo ve (404 para un jugador). La base suma `worlds.combat_system`, `worlds.combat_stat_map` y `set_world_combat_settings`. Queda para las partes 2 a 4. ([guía SC](guias/SC-simulador-combate.md))

**Hecho parte 2a Habilidades en combate (entrega 1) ✅ (en local, 2026-12-08):** las habilidades (de ficha, mini-ficha y Catálogo) ganan la sección **«En combate»** (columna `combat`): tipo ataque o mejora, objetivo, modificadores con duración, efectos con probabilidad y partes del cuerpo, sangrado y concentración. El botón **«Agregar habilidades de ejemplo»** (Catálogo → Habilidades, solo GM con Rolleandou) crea **Batido de velocidad** y **Disparo certero**. En el simulador, «Editar» suma habilidades **del catálogo** a la copia (con su maná y usos), el motor las aplica (efectos con turnos, sangrado, concentración con ataque libre y pérdida de concentración) y la inteligencia las puntúa y explica en el registro. Una pelea sin habilidades da los mismos eventos que antes. **Sigue sin escribir nada.** Falta la entrega 2 (Lazo curativo y Maná del invocado). ([guía SC](guias/SC-simulador-combate.md))

## F11 — Calendarios y línea de tiempo (≈ 3–4 semanas)
- `engines/calendar` (meses y días configurables, lunas con fases, eras, años negativos), editor de calendarios, vista de línea de tiempo con carriles, zoom y enlaces. (TL-01..09, DB-09)
- **Inicio de campaña**, eventos de partida después del inicio, vista por partida, sección "En tu partida…" en las páginas. (TL-10..14, PG-08)
- **Misiones / eventos predeterminados** con estado por partida y diario de misiones. (QST-01..06)

La F11 se entrega en cuatro partes: **a** calendarios, **b** línea de tiempo del mundo, **c** partidas y «En tu partida…», **d** misiones.

**Hecho 11a Calendarios (2026-12-10; en la nube desde el mismo día) ✅:** el GM crea calendarios por mundo en **Ajustes → Calendarios** (meses, semana, eras y hasta 6 lunas, alguna **secreta**); todos tienen la pantalla **«Calendario»** con las fases de las lunas, y las fichas y tablas ganan la propiedad **«Fecha»** (se ordena y se filtra con «antes de» / «desde»). Motor puro en `src/engines/calendar/`. Publicado en la nube el 2026-12-10. ([guía F11a](guias/F11a-calendarios.md))

**Hecho 11b Línea de tiempo (2026-12-11; en la nube desde 2026-12-14) ✅:** pantalla **«Línea de tiempo»** con varias líneas por mundo, carriles, eventos con duración y precisión, zoom, «Ir a fecha» y Lista en el celular; se cargan desde la línea o desde una página; los jugadores ven solo lo revelado y piden información desde un «???»; las colecciones ganan la vista «Línea de tiempo» (DB-09). Motor puro en `src/engines/timeline/`. Publicado en la nube el 2026-12-14. ([guía F11b](guias/F11b-linea-de-tiempo.md))

**Hecho 11c Partidas en la línea de tiempo (2026-12-15; en la nube desde el mismo día) ✅:** el GM marca el **inicio de cada campaña** (⚑) y mueve el **«hoy» de cada partida**; un evento nuevo después del inicio pregunta **«¿De qué partida es?»** (una, varias —una copia por partida— o historia común); se puede **copiar a otras partidas** y **convertir en historia del mundo**; la pantalla filtra por campaña o partida. Un jugador recibe la historia común (como siempre, según lo que le mostraste) más los eventos de **sus** partidas, el inicio de **su** campaña y el «hoy» de **sus** partidas; nada de las demás. Las páginas ganan **«En tu partida…»**. Publicado en la nube el 2026-12-15. ([guía F11c](guias/F11c-partidas.md))

**Hecho 11d Misiones y diario de misiones (en local, 2026-12-15) ✅ — con esto la F11 queda completa:** pantalla **«Misiones»**: el GM arma la **biblioteca** de cada campaña (título, página existente, requisitos, recompensas, fechas sugeridas, expansión, enlaces «requiere»/«desbloquea») y lleva en el **tablero** el estado de cada misión **por partida** (sin estado = oculta). Al pasar a «En curso» o «Completada» propone un **evento en la línea de tiempo** de esa partida (sin duplicarlo), y el botón **«Eventos predeterminados»** lista y lanza las pendientes. Los jugadores leen su **diario de misiones** (las reveladas de todas sus partidas, solo con `get_quest_diary`) y piden información desde el «???» de la página de una misión. Nunca reciben misiones ocultas o descartadas, fechas sugeridas ni enlaces con una punta oculta. Todavía no hay «Crear página» desde una misión (solo elegir una existente). Falta antes de usarlo en la nube: merge y `db push` (con respaldo y `--dry-run`). ([guía F11d](guias/F11d-misiones.md))

**Hecho 12a Exportar mundo (en local, 2026-12-16) ✅:** en **Ajustes → Respaldo** el GM baja `mundo-<slug>-<fecha>.zip`, armado en su navegador: `datos/*.json` (una tabla por archivo), `archivos/` con los originales, `paginas/` en Markdown (listo para Obsidian), `manifest.json` y `LEEME.txt`. Muestra progreso por etapas, se puede cancelar, y un archivo que no se baja queda anotado en el manifest sin frenar la exportación. Nunca salen el historial, la papelera, emails ni códigos de invitación; el ZIP sí contiene secretos aún no revelados. Sin migración: no hace falta `db push`. Falta: restaurar desde el ZIP, CSV (DB-12) y la guía del respaldo BAK-03. No se probó todavía en un navegador real con archivos reales. ([guía F12a](guias/F12a-exportar-mundo.md))

**Hecho 12b CSV de colecciones (en local, 2026-12-16) ✅:** en cada colección el GM tiene **«Exportar CSV»** e **«Importar CSV»**. El CSV (UTF-8 con BOM, `;`, comillas dobles; al leer acepta `,`, `;` o tabulador) lleva `Nombre` más las columnas de texto, número, casilla, opción, etiquetas, fecha (número de día) y relación (títulos separados por ` | `); imagen y audio no viajan. Al importar se empareja por nombre (sin mayúsculas ni acentos), muestra una **vista previa** («Crea N, actualiza N, N saltadas») con los problemas, y aplica en tandas de 50 filas con progreso y cancelación. Las celdas vacías no borran, las entradas nuevas nacen ocultas, los nombres repetidos se saltan y el tope es 2000 filas y 2 MB. Sin migración: no hace falta `db push`. Falta probarlo a mano con Excel y Google Sheets, y la F12c (guía de restauración del respaldo). ([guía F12b](guias/F12b-csv-colecciones.md))

**Hecho 12c Guía de restauración (2026-12-17) ✅:** se probó de verdad: volcado real de la nube → cierre con `age` y apertura (idéntico) → carga en un Postgres descartable. Las 70 tablas de `public` quedaron con las mismas filas; solo fallan `auth.*`/`storage.*`, esperable fuera de Supabase. La guía explica el caso grave paso a paso, que los **archivos del Storage no están en el respaldo diario** y qué hacer si el respaldo diario falló. **Pendiente tuyo:** abrir un respaldo real con tu llave privada. Sin código ni migración. Falta: restaurar un mundo suelto desde el ZIP. ([guía F12c](guias/F12c-restaurar.md))

**Hecho 12d App instalable (PWA) (en local, 2026-12-17) ✅:** la wiki se puede **instalar en el celular** (Chrome para Android): manifest «Wiki Rol» que abre en tu panel, ícono «WR» dibujado con código y el service worker registrado en todas las pantallas. Sin internet sale una pantalla de **«Sin conexión»** con «Reintentar»; es lo **único** que se guarda en el celular (ninguna página del mundo, ningún secreto). Sin migración: no hace falta `db push`. Falta: probarlo a mano en tu Android (instalar, abrir desde el ícono, modo avión); leer páginas sin internet queda fuera. ([guía F12d](guias/F12d-pwa.md))

**Hecho 12e Rendimiento: medir primero (en local, 2026-12-18) ✅:** se midió con un mundo de 10 000 páginas y 100 000 bloques en un Supabase aparte (tu base no se toca). **La búsqueda cumple** (≤130 ms, límite 300). **Abrir una página no:** el árbol del mundo tarda ~6 s para el jugador y **falla por tiempo para el GM**; el grafo del mundo entero también falla; la página grande llega a interactiva en 5,6 s en 4G simulada (límite 2 s). Esta entrega no arregla nada: el arreglo (calcular la visibilidad una vez, no fila por fila) es una entrega aparte. ([guía F12e](guias/F12e-rendimiento.md))

## F12 — Pulido y extras (continuo)
- Rendimiento (NFR-02/03), accesibilidad, PWA instalable (NFR-04b), exportación completa de mundo (NFR-07), CSV (DB-12), presets de tema, plantillas de ejemplo (TPL-05), otras notaciones de dados (DICE-02b), audio para todos (AUD-05), relaciones bidireccionales (DB-05), vista de sesión (SES-04).
- **Importador de Obsidian** (IMP-01).
- Expansiones que cambian información existente (EXP-09).

## F13 — Integración con IA (≈ 4–6 semanas)
- Conectar una IA (conexiones, tokens, permisos) y **MCP de lectura**. (AI-01, AI-02)
- **Propuestas** con "🤖 Pendiente de revisión", pantalla de revisión antes/después, frenos de seguridad. (AI-03..06)
- Instrucciones/skill para IAs y redacción de solicitudes de conocimiento. (AI-07, REQ-07)
- Exportación a bóveda Markdown/Obsidian. (AI-08)

---

## Pendientes de toda la app (actualizado 2026-12-18)

Lo que falta, ordenado por lo que conviene hacer primero. Cada ítem es una entrega con su propio brainstorming, plan y PR.

**A. Rendimiento (lo más urgente: hoy el GM no puede abrir una página en un mundo de 10 000 páginas)**
1. ✅ **Hecho en local (2026-12-18, falta merge y `db push`):** árbol del mundo y grafo con la visibilidad calculada una vez (`viewer_scope`, reutilizado de la búsqueda): árbol 6,2 s → 44 ms (el GM ya no falla), grafo entero de «falla» a ~0,2 s. **Queda:** la página grande en el navegador sigue en ~6,5 s (el cuello pasó al cliente: hidratar 200 bloques; meta < 2 s sin cumplir) y el árbol llega recortado a 1 000 filas por `max_rows`. Detalle en la [guía F12e](guias/F12e-rendimiento.md).
2. Búsqueda abierta de ~405 ms a < 300 ms (opcional; la base responde en ~65 ms).

**B. Cierre de F12 «Pulido y extras»**
3. **Accesibilidad (NFR):** revisión automática (axe) + recorrido con teclado + contraste.
4. **Contenido listo:** plantillas de ejemplo (TPL-05), presets de tema, **importador de Obsidian** (IMP-01).
5. **Extras de juego:** otras notaciones de dados (DICE-02b), audio para todos (AUD-05), relaciones bidireccionales (DB-05), vista de sesión (SES-04), expansiones que cambian información (EXP-09, pregunta X-07).
6. **Restaurar un solo mundo desde el ZIP** de la F12a (hoy el ZIP es para llevarte los datos, no para volver a cargarlos).

**C. Fases grandes que faltan**
7. **F13 Integración con IA** (≈ 4–6 semanas): conexiones y MCP de lectura, propuestas con revisión antes/después, instrucciones para IAs, exportación a bóveda Obsidian (AI-01..08, REQ-07). Va **después** de A y B.
8. **Simulador de combate, partes 2b, 3 y 4:** la 2b (Lazo curativo, Maná del invocado) espera que la pruebes; las partes 3 y 4 no están diseñadas.

**D. Cosas que solo podés hacer vos (no las puede hacer Claude)**
9. **Probar la PWA en tu Android** (instalar, abrir desde el ícono, modo avión): [guía F12d](guias/F12d-pwa.md).
10. **Pruebas con datos reales:** llave privada `age` real para el respaldo y un ZIP de exportación con archivos reales.
11. **Activar auto-merge en GitHub** (Settings → General → «Allow auto-merge») para que los PR se mergeen solos al pasar el CI.
12. Confirmar que las migraciones de F11d y de las entregas «en local» ya están en la nube (`db push`, con respaldo antes) y que la web publicada muestra todo.
13. Probar con tus jugadores en una sesión real y anotar qué molesta (es la mejor fuente de tareas).

**E. Deuda chica (la limpia una sesión de mantenimiento)**
14. Test e2e intermitente en la spec de mini-fichas (falló una vez en CI del PR 75).
15. La lista de fichas del GM muestra valores sin efectos (Fichas, parte 3).
16. Menores aplazados de F12a (guardián del orden, escape de Markdown, conteos con papelera…), F12b (foco del diálogo, textos con ` | `, `'=`…) y F12e (guarda del jugador después de medir, selector laxo); el detalle está en las notas de cada PR.
17. Preguntas abiertas de [QUESTIONS.md](QUESTIONS.md) (X-07, Q-01..03, A-04, A-08, A-12, R-08…): cerrar o descartar las que ya no importan.
18. **CI más barato (hecho 2026-12-19):** el PR corre App, Base y solo el canario; la suite completa, los lunes y a pedido. Repartir los e2e en varias máquinas se descartó: gasta más minutos.

---

## Riesgos principales

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Curva de aprendizaje (empiezas desde cero) | Alto | F00 dedicada a bases; cada fase en pasos pequeños que entiendes antes de seguir; Claude explica cada archivo nuevo. Ver LEARNING. |
| Complejidad del editor de bloques con contenedores | Alto (retrasa todo) | Spike al inicio de F2; decidir antes de construir encima. |
| Pérdida de datos (borrado accidental, IA, error) | Alto | Auditoría con restauración desde F1, papelera, respaldo diario cifrado y probado (ADR-009, ADR-010). |
| Fugas de secretos | Crítico | PERMISSIONS §9 desde F1; test canario en CI. |
| Rendimiento de RLS con muchas filas | Medio | Visibilidad materializada (ADR-002), funciones en initPlan, índices GIN; benchmark con seed de 5 000 páginas en F3. |
| Alcance enorme | Alto | MVP en F3; a partir de F7 cada fase es independiente y se puede reordenar o saltar. |
| Límites de los planes gratuitos | Medio | Compresión, caché y miniaturas (STRUCTURE §6.1), módulo de archivos aislado para poder migrar (ADR-007), ping anti-pausa de Supabase; panel de uso de almacenamiento. |
