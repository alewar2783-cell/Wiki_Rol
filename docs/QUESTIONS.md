# QUESTIONS — Decisiones abiertas

> Cada pregunta tiene una **propuesta por defecto** (lo que se asume en el resto de la documentación, marcado con ❓).
> Al responder, se mueve la decisión a la sección "Resueltas" y se actualizan los documentos afectados.
> 🔴 = bloquea el inicio (F0–F2) · 🟡 = bloquea una fase posterior · 🟢 = detalle

---

## Abiertas

### X. Expansiones (seguimiento)

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| X-07 | Expansiones que **cambian** información (futuro): ¿qué tipo de cambios imaginas? (reemplazar un texto/panel de una página, cambiar una estadística de una criatura, ocultar algo del juego base…) | Reemplazar o añadir bloques y valores de propiedades de páginas existentes mientras la expansión está activa. | 🟢 |

### A. Alcance y contexto

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| A-04 | Escala: ¿cuántos jugadores por partida y cuántas páginas calculas por mundo? | 1–8 jugadores, < 5 000 páginas por mundo. | 🟢 |
| A-08 | Idioma de la interfaz: ¿solo español? | Solo español, con textos centralizados por si acaso. | 🟢 |
| A-12 | ¿Añadir **Discord** como segunda forma de entrar (además de Google)? Es gratis y muchos jugadores de rol lo usan. | Más adelante, si algún jugador no quiere usar Google. | 🟢 |

### R. Roles y permisos

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| R-08 | ¿Hace falta un rol **espectador** (solo lectura, sin personaje)? | No. | 🟢 |

### S. Modo Secreto

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| S-04 | Al **revelar** algo, ¿notificar a los jugadores ("Nueva información sobre @Aldric")? | Sí, notificación discreta; el GM puede revelar en silencio. | 🟡 |
| S-06 | Pin de mapa que enlaza a una página oculta: ¿se oculta el pin, o se ve el pin como `???`? | Pin visible como `???`; el GM puede ocultar el pin por separado. | 🟢 |
| S-07 | ¿Historial de revelaciones (qué se reveló, a quién y cuándo)? | Sí, registro simple solo para el GM. | 🟢 |

### E. Editor y contenido

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| E-03 | ¿**Historial de versiones** por página? | No en v1; papelera sí. | 🟡 |
| E-04 | Papelera: ¿cuánto tiempo se guardan los borrados? | 30 días. | 🟢 |
| E-05 | Tipografías del tema: ¿lista curada de Google Fonts, o también **subir fuentes propias**? | Lista curada. Subir fuentes gasta almacenamiento (A-11). | 🟢 |
| E-06 | Íconos de rol: ¿te sirve el set de game-icons.net (miles de íconos, licencia CC BY con atribución)? | Sí. | 🟢 |

### D. Fichas y dados

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| D-02b | ¿Otras notaciones: dados que explotan (`1d6!`), contar éxitos (`5d10>=7`), repetir unos (`1d20r1`)? | Solo si tu sistema las usa; en F12. | 🟢 |
| D-03 | Tiradas ocultas del GM: ¿los jugadores ven "El GM tiró en secreto" o **nada**? | "El GM tiró en secreto" (sin resultado). | 🟢 |
| D-04 | ¿Los jugadores pueden hacer tiradas **privadas** (solo ellos + GM)? | Sí. | 🟢 |
| D-05 | ¿Las fórmulas deben leer **valores de otras páginas** (p. ej. el daño del arma equipada)? | No en v1; sí en F12 (`@[Espada].daño`). | 🟡 |
| D-06 | ¿**Dados 3D** animados o basta un resultado animado simple? | Animación simple. | 🟢 |
| D-08 | ¿Necesitas **tracker de iniciativa/combate**? | Fuera de alcance; reconsiderar tras v1. | 🟢 |

### M. Multimedia y mapas

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| M-03 | ¿De qué **tamaño** son tus mapas (px / MB)? | < 8 000 px y < 10 MB (WebP), sin teselado en v1. | 🟢 |
| M-04 | ¿Los jugadores pueden **poner pines o dibujar** en los mapas? | Pines personales privados en F12. | 🟢 |
| M-15 | ¿Quieres **capas de anotaciones vivas** en los mapas (dibujos del GM que se prenden y apagan como una capa y se revelan por partida), o basta con editar y reemplazar la imagen como en la F9a? (El «Ver como…» en mapas, M-05, seguiría pendiente.) | Basta con la F9a; la niebla (9b) se hizo sin ellas, así que las capas vivas (`kind = 'annotations'`) se reconsideran más adelante. | 🟢 |
| M-16 | ¿Hace falta el editor también para **retratos, propiedades de imagen, galerías y la Infobox**, y **limpiar** los archivos que quedan al reemplazar o aplicar (con un panel de uso de almacenamiento)? | Más adelante (F12); por ahora cada «Aplicar» suma un archivo de ~0,3–1,5 MB. | 🟢 |
| M-25 | La **auditoría** de `map_fog` guarda la máscara completa en cada versión (≈ 44 KB × 2 = hasta ≈ 88 KB por guardado) y no tiene retención propia. ¿La excluimos de la auditoría o limitamos cuántas versiones se guardan? | Por ahora se acepta (≈ 90 MB cada 1 000 guardados en el peor caso; el plan gratuito de la base tiene 500 MB). Revisar si se pinta mucho. | 🟡 |
| M-26 | Si el GM **cierra la pestaña dentro de los 400 ms** posteriores a su último trazo, ese trazo no se guarda (no hay un guardado al cerrar). ¿Hace falta forzarlo (`pagehide`)? | No; es raro y se ve enseguida. | 🟢 |
| M-27 | ¿Quieres que la niebla se **revele sola** cuando mueves una ficha o un personaje por el mapa (campo de visión)? | No en la 9b: la revela el GM a mano. Reconsiderar con «fichas en el mapa». | 🟢 |
| M-28 | La niebla tiene **precisión de una celda** (≈ 16 px en un mapa de 8 000 px). ¿Basta, o la quieres más fina (grilla mayor, por zonas)? | Basta para ambientar; se revisa si algún mapa grande se ve «escalonado». | 🟢 |
| M-29 | ¿Quieres **editar la niebla desde el móvil**? (Hoy los jugadores la ven bien en el móvil, pero pintarla es solo de escritorio.) | No en la 9b; el GM pinta en escritorio. | 🟢 |

### G. Grafo

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| G-06 | ¿Las **entradas de diario** deben aparecer en el grafo? (Hoy no: son un espacio personal.) | No; se suman después si lo pedís. | 🟢 |
| G-07 | ¿Hace falta **Sigma.js** (WebGL) si un mundo pasa de ~1 500 páginas visibles? Hoy se pide filtrar por colección. | Solo si Cytoscape no alcanza. | 🟢 |

### B. Auditoría y respaldos

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| B-03 | Historial detallado (con el antes/después) durante **180 días**; después solo queda quién/cuándo/qué. ¿Suficiente? | Sí (la base de datos gratuita tiene 500 MB). | 🟢 |

### H. Técnico

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| H-01 | Código en inglés, interfaz/comentarios/docs en español: ¿de acuerdo? | Sí. | 🟢 |
| H-03 | ¿Dominio propio? | Subdominio gratuito de Vercel. | 🟢 |

### Z. Mazmorras (nuevas, a partir de la etapa 1; función pedida el 2026-11-17)

| ID | Pregunta | Propuesta por defecto | |
|---|---|---|---|
| Z-01 | **Etapa 2, estado por partida:** ¿qué se guarda por partida? (sala visitada, pin resuelto —enemigo derrotado, cofre abierto—, puerta abierta o forzada, ¿notas propias de la partida?) | Sala visitada, pin resuelto y estado de la puerta; todo nace «sin explorar» en cada partida. Notas por partida, solo si las pedís. Resuelta en la etapa 2a (Z-33 a Z-36); notas por partida: sin hacer. | 🟢 |
| Z-02 | **Etapa 2:** al **generar de nuevo un piso** (reemplaza salas, puertas y pines), ¿qué pasa con el estado de las partidas sobre ese piso? | Se borra con el piso (las salas son nuevas), y el diálogo ya avisa que reemplaza todo. Resuelta en la etapa 2a (Z-37): se borra por cascada y los avisos lo dicen. | 🟢 |
| Z-03 | **Etapa 3, qué ven los jugadores:** ¿solo lo que el GM va **revelando** (salas, puertas, pines) o el piso entero con niebla como en los mapas? ¿Qué parte de la ficha de la sala (el texto «para leer en voz alta», la descripción) se les muestra y cuál nunca (las notas del GM)? | Visibilidad en cadena como en mapas (mazmorra ← piso ← sala ← pin), todo nace oculto y se revela por partida; las notas del GM nunca viajan. La 2b dejó la niebla pintada de tres estados (Z-41) y las fichas de jugadores (Z-42); la etapa 3 las lee recortadas. Resuelta en la etapa 3 (Z-47 a Z-49): solo lo que se ve, texto para leer sí, descripción y notas no. | 🟢 |
| Z-04 | **Etapa 3:** un pin que enlaza a una página que el jugador no ve, ¿sale «???» como en los mapas (S-06)? ¿Y el «Ver como…» del GM debería mostrar la mazmorra tal como la ve el jugador (hoy da 404; en los mapas pasa algo parecido, M-05)? | Sí a los dos: «???» sin nombre ni enlace, y «Ver como…» con una función de la base que enmascara por participación. Resuelta en la etapa 3 (Z-49): el pin no manda el destino (ni siquiera «???») y «Ver como…» usa las mismas funciones. | 🟢 |
| Z-05 | ¿Querés salas con **forma libre** (en L o en T) además de rectángulos? | No; se arma uniendo rectángulos. Cambiaría qué significa un pin «dentro de la sala». | 🟢 |
| Z-06 | ¿Querés una **escala configurable** (por ejemplo 1 casilla = 2 m) que calcule el largo y el ancho de cada sala en lugar de escribirlos a mano? (Desde 1b el generador completa las medidas con 1 casilla = 1,5 m fija, Z-29.) | No; las medidas siguen siendo texto libre (el generador solo las rellena). | 🟢 |
| Z-07 | ¿Hace falta una **imagen de fondo** bajo la grilla, **exportar** la mazmorra como imagen y **copiar** o duplicar mazmorras y pisos? | Más adelante; hoy se rehace desde cero (el generador ayuda). | 🟢 |
| Z-08 | ¿Querés **editar mazmorras desde el móvil**? (Hoy en el móvil se ve el plano y se abren las fichas; dibujar es solo de escritorio.) | No; el GM prepara en escritorio, como con mapas y niebla. | 🟢 |
| Z-09 | **Teclado y lector de pantalla:** hoy en modo edición no se puede elegir una sala ni poner una puerta o un pin con el teclado, y cada pin y cada puerta es una parada de tabulación. ¿Lo mejoramos? | Sí, pero después de las etapas 2 y 3. | 🟢 |
| Z-10 | ¿Hace falta una **papelera de mazmorras** (hoy el borrado es definitivo y con confirmación)? | No por ahora; la auditoría guarda los cambios. | 🟢 |
| N-01 | **Lienzo del mundo:** el inicio muestra el lienzo que se llama igual que el mundo; si no existe, un lugar vacío con «Crear lienzo» para el GM, que lo crea con ese nombre (nace visible solo para el GM). Decisión del dueño (2026-12-21): es el global, no el de un personaje. Falta, si se quiere, una marca propia en la base en vez de la convención del nombre. | Columna `worlds.canvas_board_id`. | 🟡 |

---

## Resueltas

| ID | Decisión | Fecha | Documentos actualizados |
|---|---|---|---|
| Q-01 | Los jugadores ven las misiones como un **diario de misiones** con estado. Hecho (F11d, PR 71): cada misión nace **oculta** (sin fila de estado) y el GM la revela; el jugador lee solo lo revelado con `get_quest_diary`. Estados: oculta, disponible, en curso, completada, fallida y descartada. | 2026-12-16 | SPECS (QST-02, QST-04), guía F11d |
| Q-02 | Los requisitos entre misiones son **ayuda visual**: se anotan y se enlazan («requiere», «desbloquea», misma campaña, máx. 400 por campaña), pero el cambio de estado lo hace el GM **a mano**; no hay automatismos. | 2026-12-16 | SPECS (QST-05), DATA_MODEL |
| Q-03 | Una misión que no ocurre se marca **«descartada»** (o queda sin revelar). No hay un estado «no ocurrió». | 2026-12-16 | SPECS (QST-02) |
| A-14 | **DM invitados, ahora:** cada DM tiene sus propios mundos, y solo crea mundos quien el dueño habilite (lista que revisa la base, tope de mundos y uso visible). Los jugadores siguen entrando por invitación. La lista está hecha (2026-12-22); el tope y el uso, en la A8a (2026-12-24). | 2026-12-18 | SPECS (ROLE-02b), ROADMAP |
| A-15 | **Varios DM por mundo: a futuro.** No se escribe código que suponga «el GM» como una sola persona (avisos, autoría y preferencias van por usuario); los permisos nuevos preguntan por el rol, no por `owner_id`. | 2026-12-18 | SPECS §8 |
| A-16 | **DM desconocidos: cada uno con su propia copia** de la app (su Supabase y su Vercel), a futuro. Antes de abrir el repo: un repo nuevo con un solo commit, licencia y guía de instalación desde cero. | 2026-12-18 | SPECS §8, ROADMAP |
| A-17 | **La IA propia de cada jugador es parte del core.** Las fichas vienen sobre todo de Obsidian y Notion: primero un formato importable que llena cualquier IA (con vista previa y deshacer) y después la conexión MCP. La IA solo propone. | 2026-12-18 | SPECS §7.2 (IMP-02), ROADMAP |
| A-18 | **Leer sin internet y escribir solo el diario.** Fuera: editar el resto sin conexión. | 2026-12-18 | SPECS (NFR-04c, §8) |
| A-19 | **Gratis ahora, pagar más adelante** si hace falta (Supabase Pro primero). Ninguna sesión registra tarjetas: pagar es decisión del usuario. Completa A-13 (costo cero). | 2026-12-18 | SPECS §8, ROADMAP |
| A-20 | **Los jugadores dejan Obsidian y Notion: la app es la única fuente, también para las notas.** Sin sincronización en ningún sentido. La importación de fichas sirve sobre todo para la mudanza inicial (reimportar sigue permitido). La IA propia de cada jugador trabaja sobre lo que está en la app (A-17). | 2026-12-19 | [Spec ficha con tu IA](superpowers/specs/2026-12-19-ficha-con-tu-ia-design.md) |
| H-02 | **Exportar/respaldar todo el mundo (JSON + archivos + páginas en Markdown)**: hecho en la F12a como un `.zip` armado en el navegador del GM (Ajustes → Respaldo). Restaurar desde el ZIP: hecho en la T9, siempre como mundo nuevo ([guía F12c](guias/F12c-restaurar.md)). | 2026-12-16 | ROADMAP, guía F12a |
| R-05 | **El jugador cambia valores y agrega campos propios** en su ficha, y los puede renombrar o borrar. Los campos del molde, lo oculto y lo público solo los cambia el GM. | 2026-11-01 | SPECS, PERMISSIONS, DATA_MODEL |
| E-02 | **Las páginas creadas con una plantilla no cambian** (como Notion). En los **moldes de ficha, el master elige**: revisa una vista previa y aplica el cambio a las fichas, sin pisar valores. | 2026-11-01 | SPECS, DATA_MODEL |
| A-01 | ~~Uso personal, un solo GM, sin producto público.~~ **Reemplazada por A-14 a A-19 (2026-12-18).** Sigue vigente: **un solo GM por mundo** y sin registro abierto de DM. | 2026-10-19 | SPECS, PERMISSIONS, DATA_MODEL, STRUCTURE |
| A-02 | Desarrollo **entre el usuario y Claude**. El usuario **no tiene experiencia** y quiere aprender → [LEARNING.md](LEARNING.md) y estimaciones holgadas. | 2026-10-19 | ROADMAP, LEARNING |
| A-03 | Sistema **completamente homebrew** → todo agnóstico. | 2026-10-19 | SPECS |
| A-05 / A-11 | Coste cero **solo con Supabase** (sin Cloudflare): Supabase gratuito para BD, login, tiempo real **y archivos**, + Vercel Hobby. Compresión al subir, caché en el navegador, panel de uso. El acceso a archivos va aislado en un módulo para poder cambiar de proveedor más adelante. Ping anti-pausa. | 2026-10-19 | STRUCTURE (ADR-007), DATA_MODEL, PERMISSIONS, ROADMAP, LEARNING |
| A-06 | La bóveda de Obsidian es de otro juego y **no** es referencia esencial. Importador de Obsidian en F12. | 2026-10-19 | SPECS, ROADMAP |
| A-07 | **Presencial y online**, con **móvil** en sesión → ficha, dados, roll log y diario pensados primero para móvil. | 2026-10-19 | SPECS, DESIGN |
| A-09 | Tiene **cuenta de GitHub** → repo privado allí. | 2026-10-19 | ROADMAP |
| A-10 | **16 GB de RAM** → Supabase en local con Docker Desktop. | 2026-10-19 | STRUCTURE, LEARNING |
| R-01 | **Sin co-GMs** por ahora. Varios DM por mundo queda para más adelante (A-15). | 2026-10-19 | PERMISSIONS, DATA_MODEL |
| R-02 | El jugador elige con qué **personaje en qué partida** está jugando. Ve todo lo que conoce alguno de sus personajes/partidas; lo que el activo no conoce se marca con **"¡El personaje no sabe esto!"**. Confirmado. | 2026-10-19 | SPECS, PERMISSIONS, DATA_MODEL, DESIGN |
| R-04 | Los jugadores **solo** editan su diario y su ficha. | 2026-10-19 | SPECS, PERMISSIONS |
| R-06 | Todo contenido nuevo del GM **nace oculto**. | 2026-10-19 | SPECS, PERMISSIONS |
| R-07 | Producción: login **con Google**. Desarrollo local: **email y contraseña** con cuentas de prueba. Google se activa en la fase FP (Google Cloud pide un depósito de 50 USD reembolsable; se hará más adelante). | 2026-10-25 | SPECS, ROADMAP, F0-fundaciones |
| R-10 | El diario es de cada **personaje en cada partida** (lo que vive en una partida es distinto de lo de otra). | 2026-10-19 | SPECS, DATA_MODEL |
| S-01 | **Sin herencia entre páginas**; los bloques sí heredan de su contenedor. | 2026-10-19 | SPECS, PERMISSIONS |
| S-02 | Mención a página oculta → **`???`** sin enlace. Carpetas/páginas ocultas en la ruta (breadcrumbs) → **`???`**. Confirmado. | 2026-10-19 | SPECS, PERMISSIONS, DESIGN |
| S-03 | Fórmula con valores ocultos → **candado 🔒**. | 2026-10-19 | SPECS, PERMISSIONS |
| S-05 | Niebla de guerra **solo visual**. | 2026-10-19 | SPECS, PERMISSIONS, DATA_MODEL |
| E-01 | **Sin edición colaborativa en tiempo real** (máx. 2 editores). | 2026-10-19 | STRUCTURE |
| D-01 | **Cualquier dN** (2 a 1000); la lista del usuario son botones rápidos. | 2026-10-19 | SPECS |
| D-02 | **Ventaja/desventaja con cualquier cantidad de dados**: `NdXkhK` / `NdXklK` (p. ej. `3d20kh1`, `4d6kh3`). | 2026-10-19 | SPECS |
| D-07 | **Sesiones de juego**, ahora dentro de cada **partida**. | 2026-10-19 | SPECS, DATA_MODEL, ROADMAP |
| M-01 / M-02 | **Una sola pista**; música "para todos" queda como implementación futura (F12). | 2026-10-19 | SPECS |
| T-01 | Calendario: cantidad de meses, días por mes y **lunas**. Sin bisiestos. | 2026-10-19 | SPECS, DATA_MODEL |
| H-04 | Jerarquía **Mundo → Campañas → Partidas → Personajes**. Un mismo personaje puede estar en varias partidas; cada una tiene su propia **ficha de partida** (que puede crearse copiando otra), diario, sesiones, tiradas, niebla y conocimientos. | 2026-10-19 | todos |
| W-01 | Cada mundo es la **raíz** de su historia; la app permite **varios mundos** independientes. Confirmado. | 2026-10-19 | SPECS, DATA_MODEL |
| W-02 | El **lore del mundo es común**. Cada **campaña marca su inicio** en la línea de tiempo: lo anterior es historia común; **todo lo que el GM añade después del inicio pertenece a una partida**. Lo que cambia (p. ej. la muerte del rey) se registra como evento de esa partida, y la página del rey muestra "En tu partida…" con esos eventos. | 2026-10-19 | SPECS, DATA_MODEL, DESIGN |
| W-03 | Común a todas las partidas de una campaña: la historia del **mundo** y de la **campaña**. Del personaje: nombre, retrato y trasfondo. Propio de cada partida: ficha, diario, conocimientos y las **expansiones (DLC)** activadas al inicio o durante la partida. | 2026-10-19 | SPECS, DATA_MODEL, PERMISSIONS, ROADMAP |
| W-04 | Un personaje **puede** jugar en campañas distintas del mismo mundo. No hay problema de ficha duplicada: la identidad es una sola y cada partida tiene su ficha (copiable). | 2026-10-19 | SPECS |
| W-05 | Audiencias para revelar: Todos, Campaña, Partida, Personaje, Personaje en partida. Confirmado. | 2026-10-19 | SPECS, PERMISSIONS |
| W-06 | **No se ocultan** otras campañas ni partidas ni quién juega en ellas. | 2026-10-19 | SPECS, PERMISSIONS |
| W-07 | ~~Entrada de diario **pública = visible para todos** los jugadores del mundo.~~ **Cambiada (2026-10-31, feedback de un jugador):** el diario es **siempre privado** (jugador + GM); su autor puede **compartir secciones** con compañeros elegidos de su partida, y dentro de ellas dejar bloques privados. Ver FP.5. | 2026-10-19 | SPECS, PERMISSIONS |
| W-08 | El jugador **puede editar** la página de identidad, solo de **sus** personajes. | 2026-10-19 | SPECS, PERMISSIONS |
| W-09 | **Cada campaña tiene su propio tema** (parte del tema del mundo y lo modifica). | 2026-10-19 | SPECS, DATA_MODEL, DESIGN, ROADMAP |
| X-01 | Una expansión puede contener **cualquier cosa** (lore, colecciones, plantillas, propiedades de ficha, mapas, eventos). | 2026-10-19 | SPECS |
| X-02 | Al activarla, cada elemento sigue naciendo oculto; botón opcional "Revelar todo lo público de la expansión". | 2026-10-19 | SPECS, PERMISSIONS |
| X-03 | Se puede **desactivar** a mitad de partida; los valores de las fichas se conservan ocultos por si se reactiva. | 2026-10-19 | SPECS |
| X-04 | La expansión es **del mundo**, pero se **habilita por campaña, una por una** (nunca para todas a la vez). | 2026-10-19 | SPECS, DATA_MODEL, PERMISSIONS |
| X-05 | Por ahora las expansiones **solo añaden**. Que puedan **cambiar** información existente queda como mejora futura (EXP-09). | 2026-10-19 | SPECS, ROADMAP |
| T-02 | **Sin horas:** una fecha es año, mes y día (y se puede dejar solo el año o el mes). | 2026-12-09 | DATA_MODEL |
| T-03 | **Semanas opcionales** con días con nombre; cada calendario elige si la semana sigue de largo o cada mes arranca en el primer día. | 2026-12-09 | DATA_MODEL |
| T-04 | Eventos planeados se crean en **varias partidas** (una copia por partida). Además: **eventos predeterminados / misiones** que aparecen en las partidas y ocurren antes o después según lo que pase en cada una. | 2026-10-19 | SPECS, DATA_MODEL, ROADMAP |
| T-05 | "Convertir en historia del mundo" manual, decidido por el GM. | 2026-10-19 | SPECS |
| W-10 | Roll log y niebla de mapas: **solo de las partidas propias**. | 2026-10-19 | SPECS, PERMISSIONS |
| X-06 | Activación en **dos pasos**: habilitar la expansión en una campaña (una por una) y luego **activarla partida por partida**, al inicio o durante el juego. **Nunca** se activa en varias partidas o campañas de golpe. | 2026-10-19 | SPECS |
| H-05 | Todos los jugadores usan **Android** → móvil objetivo: Chrome en Android. | 2026-10-20 | SPECS |
| I-01 | La IA sirve para **todo**: crear contenido, revisar coherencia del lore, resumir sesiones, rellenar colecciones, proponer misiones, responder sobre el lore. | 2026-10-20 | SPECS |
| I-02 | La usan **el GM y los jugadores** (cada uno ve solo lo suyo). | 2026-10-20 | SPECS, PERMISSIONS |
| I-03 | La IA escribe solo **con permiso previo** del jugador/GM, como **propuesta** con el cartel "🤖 Pendiente de revisión"; nace oculta. | 2026-10-20 | SPECS, PERMISSIONS, DATA_MODEL |
| I-04 | **Universal** vía MCP estándar; objetivo: Claude, ChatGPT, Codex y Antigravity. | 2026-10-20 | SPECS, STRUCTURE |
| I-06 | Exportación Markdown **manual** (.zip). | 2026-10-20 | SPECS |
| I-07 | La exportación **excluye los secretos**. | 2026-10-20 | SPECS |
| I-08 | Primero **MCP**, después Markdown. | 2026-10-20 | SPECS, ROADMAP |
| B-01 | Respaldo completo **cada día**, **al terminar cada sesión** y con botón **"Respaldar ahora"**. Además, botón **"Guardar"** que crea **puntos de guardado** (versiones): no hace falta un respaldo completo por cada guardado porque el historial ya guarda cada versión. | 2026-10-22 | SPECS, STRUCTURE |
| B-04 | **Todos** pueden deshacer sus **últimos 5 guardados propios**; el **GM** puede restaurar **cualquier** cambio a cualquier versión anterior. No es pesado si se compactan los autoguardados (AUDIT-08). | 2026-10-23 | SPECS, PERMISSIONS, ROADMAP |
| K-01 | Pedir información desde una página, **seleccionando una parte**, o con **clic derecho / mantener pulsado** sobre un enlace `???`. El GM ve el **enlace real** en vez de `???`. | 2026-10-22 | SPECS, DATA_MODEL |
| P-01 | Cambios de IA en la ficha de un jugador: **los aprueba el jugador** y el GM recibe una **notificación** para verificarlos. | 2026-10-22 | SPECS, PERMISSIONS, DATA_MODEL |
| I-05 | Sin chat integrado: **cada uno usa su propia IA** vía MCP. Cambió con I-06. | 2026-10-22 | SPECS |
| I-06 | Hay chat integrado, «Mi IA», pero **con la clave de cada uno**: los jugadores no encontraban cómo conectar la suya. La web sigue sin pagar nada. | 2026-12-28 | SPECS |
| B-02 | Respaldos cifrados con **candado y llave** (`age`): GitHub solo tiene la llave pública; la privada, el GM (gestor de contraseñas + papel). | 2026-10-23 | SPECS, STRUCTURE |
| B-05 | También se hace respaldo cuando **se cierra sola una sesión automática**. | 2026-10-23 | SPECS, STRUCTURE |
| N-01 | Basta la **campana** dentro de la web; las notificaciones push en el móvil quedan abiertas para el futuro. | 2026-10-23 | SPECS |
| K-02 | Al aprobar una solicitud: solo al personaje que la pidió (por defecto), a toda su partida, o **a ciertos personajes de la partida**. | 2026-10-23 | SPECS |
| K-03 | Máximo **5** solicitudes pendientes por jugador. | 2026-10-23 | SPECS |
| K-04 | Los jugadores **no** ven las solicitudes de sus compañeros. | 2026-10-23 | SPECS |
| M-05 | **«Ver como…» en mapas (F8b):** el GM que mira «como» un jugador sigue viendo todos los mapas, capas, pines y destinos; las consultas de mapas todavía no reciben la partida simulada. Hace falta una función en la base con `p_as_participation` (como Infobox o páginas). La **niebla** (F9b) sí respeta «Ver como…» (el GM ve la de la partida de esa participación, opaca y sin herramientas). | 2026-11-10 | guía F8b, guía F9b |
| M-06 | **Pin del GM hacia una página en la papelera (F8b):** el GM ve el título (no sale «???») porque `deleted_at` no es legible para `authenticated`, igual que las menciones (`resolve_mentions`). A los jugadores la página borrada les sale «???». | 2026-11-10 | guía F8b |
| M-07 | **F9 se parte en dos (F9a):** **9a Editor de imágenes** y **9b Niebla de guerra**, cada una con su spec, plan y PR. | 2026-11-12 | ROADMAP, guía F9a |
| M-08 | **A qué imágenes se aplica el editor (F9a):** al bloque de imagen de las páginas y a las imágenes de los mapas (la base y cada capa). Retratos, propiedades de imagen, galerías y la Infobox quedan para más adelante. | 2026-11-12 | ROADMAP, guía F9a |
| M-09 | **«Aplicar» crea una imagen WebP nueva** y la usa en lugar de la anterior (las páginas cargan una sola imagen liviana). La original se conserva y las anotaciones y filtros se guardan en `image_edits` (solo GM) para seguir editando; «Volver a la original» reapunta a ella. | 2026-11-12 | DATA_MODEL, PERMISSIONS, guía F9a |
| M-10 | **El editor es una pantalla aparte, solo GM y solo escritorio** (debajo de `md` dice «El editor es para escritorio»); sin borradores: salir sin aplicar descarta, con aviso. | 2026-11-12 | DESIGN, STRUCTURE, guía F9a |
| M-11 | **Herramientas y filtros de la v1:** pincel, línea, flecha, rectángulo, elipse, texto y borrador (que borra formas, no píxeles), con colores, grosores y deshacer/rehacer, y los 9 filtros de IMG-05. Sin seleccionar, mover ni redimensionar formas, y sin recortar ni rotar. | 2026-11-12 | DESIGN, guía F9a |
| M-12 | **Mapas: solo se edita y reemplaza la imagen** (base y capas). La capa de anotaciones viva (`map_layers.kind = 'annotations'`) queda reservada para más adelante; el tamaño no cambia, así que los pines no se mueven. | 2026-11-12 | DATA_MODEL, guía F9a |
| M-13 | **Se cierra el hueco de la F8:** solo el GM inserta o cambia bloques de imagen (como el audio y el mapa); el disparador solo frena las escrituras del cliente y deja pasar las copias de catálogo y el deshacer. | 2026-11-12 | PERMISSIONS, guía F9a |
| M-14 | **Tope de edición de 4 096 px de lado** (una imagen mayor no se abre en el editor; achicarla movería los pines). Las anotaciones se redondean a 1 decimal y pesan como mucho 240 000 bytes. | 2026-11-12 | DATA_MODEL, guía F9a |
| M-17 | **Herramientas de la niebla (F9b):** pincel redondo de tamaño ajustable, rectángulo y elipse (cada uno para **revelar** o para **ocultar**), «Revelar todo», «Ocultar todo» y **deshacer** (hasta 20 pasos, solo hacia atrás). | 2026-11-12 | spec F9b, guía F9b |
| M-18 | **La niebla se activa por mapa y por partida:** sin activarla, la partida ve el mapa entero; al activarla todo empieza oculto; «Desactivar» borra la niebla de esa partida en ese mapa. Sin partida en curso solo hay un mensaje. El botón «Niebla» se muestra al GM (solo escritorio) salvo en «Ver como…». | 2026-11-12 | spec F9b, guía F9b |
| M-19 | **Aspecto de la niebla:** los jugadores ven **negro opaco** y los pines tapados no se dibujan; el GM la ve atenuada (alfa ≈ 0,55) y tiene el interruptor «Ver como jugador». La capa va en un plano de Leaflet con `z-index` **640** (no 650): los tooltips y popups quedan por encima. | 2026-11-12 | DESIGN, guía F9b |
| M-20 | **Una niebla por mapa y partida; qué partida ve cada quien:** el GM edita la partida en curso; un jugador con **participación activa ve solo la de esa partida** (si no tiene niebla, ve el mapa entero; nunca la de otra); sin activa, la única o la más reciente. | 2026-11-12 | PERMISSIONS, guía F9b |
| M-21 | **La máscara es una grilla de bits** de ≤ 512 celdas por lado, en base64, en una columna de `map_fog` (no una lista de formas ni una imagen en Storage): tamaño acotado sin importar los trazos y sin archivos huérfanos. A cambio, precisión de una celda (M-28). | 2026-11-12 | DATA_MODEL, guía F9b |
| M-22 | **El aviso en vivo es una tabla sin datos** (`map_fog_events` + `postgres_changes`, como `roll_events`), no un `broadcast` (STRUCTURE §5 corregido); además se vuelve a pedir la niebla al recuperar el foco y al reconectar. Los avisos exponen el `map_id` de mapas ocultos a los jugadores de esa partida (aceptado). | 2026-11-12 | STRUCTURE, PERMISSIONS, guía F9b |
| M-23 | **Si cambia el tamaño de la imagen del mapa, se borra su niebla** (la grilla ya no corresponde); el GM la activa de nuevo. Un «Aplicar» del editor de la 9a no cambia las medidas, así que no la borra. | 2026-11-13 | DATA_MODEL, guía F9b |
| G-01 | **F10 se parte en dos:** **10a** datos, seguridad y visor de solo lectura (GR-01, 04, 05, 06) y **10b** conexiones manuales, posiciones fijas y filtro «Manuales» (GR-02, 03, 07), cada una con su spec, plan y PR. | 2026-11-13 | ROADMAP, guía F10a |
| G-02 | **Dónde vive el grafo:** pantalla «Grafo» para todos los miembros **y** panel «Conexiones» (grafo local de 1 a 3 saltos) en cada página; «Ver como…» solo GM; tope de 1 500 nodos (500 en el local); páginas sin conexiones apagadas por defecto; sin canal en vivo (se vuelve a pedir al abrir y al volver el foco). | 2026-11-13 | DESIGN, PERMISSIONS, guía F10a |
| G-03 | **Qué es un nodo:** páginas `page` y `folder` visibles; **no** `item`, `ability` ni entradas de diario; sin «???». Nodo = ícono + color de colección + tamaño por conexiones; aristas: mención fina gris, relación sólida con flecha y etiqueta. | 2026-11-13 | DATA_MODEL, DESIGN |
| G-04 | **Posiciones (10b):** una disposición por mundo, **dejando abierta una por campaña** (`graph_positions.campaign_id`, hoy siempre nulo) porque una campaña puede suceder 30 años antes que otra. Las conexiones manuales nacen **ocultas**. | 2026-11-13 | DATA_MODEL, spec F10a |
| G-09 | **El panel «Conexiones» nace plegado en todos los tamaños** (el spec decía «plegado en móvil»): abrirlo por defecto cargaba Cytoscape en cada página. Costo: un clic más. | 2026-11-14 | DESIGN, guía F10a |
| G-10 | **El layout del grafo no se anima** (`animate: false`): con animación, alternar tipos de conexión muy rápido dejaba el grafo «sin terminar». | 2026-11-14 | DESIGN, guía F10a |
| G-05 | **Rendimiento de `get_graph` resuelto** (F10b): `can_see` solo en enlaces con ambos extremos visibles y una vez por bloque, definición y valor. Base local, antes → después: mundo demo GM ≈ 0,26 → 0,21 s y Ana 0,19 → 0,14 s; 3 000 relaciones GM ≈ 1,4 → 0,23 s y Ana 0,95 → 0,18 s. **La meta de bajar el mundo demo a menos de la mitad no se cumplió** (pesa la visibilidad de las 349 páginas). | 2026-12-09 | DATA_MODEL, guía F10b |
| G-08 | **Las posiciones ya no saltan sin querer** (F10b): el GM puede fijar nodos, y fijar un nodo, o conectar dos que ya están dibujados, no reacomoda el dibujo. Apagar o prender un tipo de conexión sigue reacomodando los nodos libres; los fijados se quedan. | 2026-12-09 | DESIGN, guía F10b |
| G-11 | **Las conexiones manuales son filas `kind = 'manual'` de `links`** (no una tabla aparte): reusan índices y borrado en cascada; se escriben solo con funciones de la base para el GM. | 2026-12-09 | DATA_MODEL, PERMISSIONS |
| G-12 | **Se conecta con un modo «Conectar»** (sin librería extra) y también desde el panel «Conexiones» de la página. Editar el lienzo es solo con ratón. | 2026-12-09 | DESIGN, guía F10b |
| G-13 | **Tope de 1 000 conexiones manuales por mundo.** | 2026-12-09 | DATA_MODEL |
| G-14 | **«Soltar» borra la fila** de `graph_positions`; la columna `pinned` queda para el futuro. Las posiciones no se auditan. | 2026-12-09 | DATA_MODEL |
| G-15 | **Las posiciones son del GM y las ven todos**, solo de las páginas que cada uno ve; el grafo local las ignora. | 2026-12-09 | DESIGN, PERMISSIONS |
| G-16 | **Los colores de las conexiones manuales reusan la paleta de los pines de mapa** (hex fijos, no tokens del tema): son colores que elige el GM. Riesgo: blanco o negro se ven poco en algunos temas. | 2026-12-09 | DESIGN |
| G-17 | **Se permiten varias conexiones entre las mismas dos páginas**, incluso iguales. | 2026-12-09 | DATA_MODEL |
| M-24 | **La niebla es solo visual** (S-05, F-12): la posición de un pin tapado viaja al navegador y solo deja de dibujarse; lo que sí se blinda es que la máscara de otra partida nunca llega a un jugador (canario `CANARIO-niebla-de-Arena`). | 2026-11-12 | PERMISSIONS, guía F9b |
| Z-11 | **Mazmorras se hacen en tres etapas**, cada una con su spec, plan y PR: **1) editor del GM**, **2) estado por partida** y **3) vista para jugadores** con revelado y visibilidad. No estaba en el ROADMAP original. | 2026-11-17 | ROADMAP, guía Mazmorras 1 |
| Z-12 | **Dónde viven:** sección «Mazmorras» en el menú del mundo (lista y una pantalla por mazmorra) y un bloque «Mazmorra» para incrustarla en una página. Pisos con su grilla; un pin de escalera lleva a otro piso. | 2026-11-17 | DESIGN, STRUCTURE, guía Mazmorras 1 |
| Z-13 | **Solo el GM, por RLS y sin columnas de visibilidad:** las cinco tablas se leen y escriben únicamente si el mundo está en `my_gm_world_ids()`. Costo: la etapa 3 necesita una migración sobre tablas con datos. | 2026-11-17 | DATA_MODEL, PERMISSIONS §3.10, guía Mazmorras 1 |
| Z-14 | **Salas rectangulares, dibujadas arrastrando y sin escala:** largo, ancho y alto se escriben a mano (texto libre, ≤ 20). Un pasillo es una sala de tipo «Pasillo»; entre dos pasillos que se tocan no se dibuja pared. | 2026-11-17 | DATA_MODEL, DESIGN, guía Mazmorras 1 |
| Z-15 | **Puerta = borde de una casilla** `(x, y, 'n' o 'w')`, de tipo normal, con llave o secreta, y solo entre dos salas distintas; al mover, achicar o borrar una sala se borran las puertas que dejaron de ser válidas. | 2026-11-17 | DATA_MODEL, guía Mazmorras 1 |
| Z-16 | **Pines:** ocho tipos (enemigo, loot, trampa, acertijo, NPC, objeto, nota, escalera), con cantidad de 1 a 999; posición **relativa a su sala** (`dx`, `dy`) o «sin lugar fijo». Una escalera lleva a una página **o** a un piso de la misma mazmorra, no a los dos; si una sala se achica, los pines que quedan afuera pasan a «sin lugar fijo». | 2026-11-17 | DATA_MODEL, DESIGN, guía Mazmorras 1 |
| Z-17 | **Ficha de sala de campos fijos** (nombre, tipo, peligro, luz, medidas, texto para leer en voz alta, descripción y notas del GM); los totales por tipo de pin se calculan, no se guardan. El nombre puede ir vacío y se muestra «Sala». | 2026-11-17 | DATA_MODEL, DESIGN, guía Mazmorras 1 |
| Z-18 | **Plano SVG propio, sin librerías nuevas:** casilla de 16 a 48 px con botones de zoom, hasta 60 × 60 casillas por piso, y colores de peligro sacados de los tokens del tema (`--wiki-success`, `--wiki-warning`, `--wiki-danger`, `--wiki-panel-bg`), nunca hex fijos. | 2026-11-17 | DESIGN, guía Mazmorras 1 |
| Z-19 | **La base hace cumplir la geometría:** sala dentro de la grilla, sin superposición (restricción de exclusión con `btree_gist`), puerta entre dos salas distintas, pin dentro de su sala, límites de 20 pisos, 200 salas, 400 puertas y 40 pines, y **columnas de padre inmutables** (para mover algo a otro piso se lo borra y se lo vuelve a crear). Costo: una extensión más y errores que la app tiene que traducir. | 2026-11-17 | DATA_MODEL, guía Mazmorras 1 |
| Z-20 | **El último piso de una mazmorra no se puede borrar** («No podés borrar el único piso…»): se agrega otro primero o se borra la mazmorra. | 2026-11-17 | DESIGN, guía Mazmorras 1 |
| Z-21 | **Un gesto inválido no se manda al servidor:** si al soltar una sala pisa a otra o se sale de la grilla, vuelve a su lugar con el aviso «Esa sala se superpone con otra.» y no se hace ninguna llamada. La regla vive también en la base, que es la que manda. | 2026-11-17 | DESIGN, guía Mazmorras 1 |
| Z-22 | **Generador puro con semilla** (misma semilla = mismo piso; 3 a 30 salas), que reemplaza el piso en **una sola operación** (`replace_floor_content`) y por eso descarta sus textos y pines (el diálogo lo avisa). «Se colocaron N salas» cuenta solo las cámaras; los pasillos que las unen son salas de más. | 2026-11-17 | DATA_MODEL, DESIGN, guía Mazmorras 1 |
| Z-23 | **Borrado definitivo con confirmación** (mazmorra: escribir el nombre; piso, y sala con pines: confirmar), sin papelera de mazmorras (Z-10). | 2026-11-17 | DESIGN, guía Mazmorras 1 |
| Z-24 | **Editar es solo de escritorio** (desde `md`, 768 px; en pantallas más chicas el botón «Editar» no existe y se apaga solo); la ficha va al lado del plano desde `lg` y debajo en pantallas más chicas. | 2026-11-17 | DESIGN, guía Mazmorras 1 |
| Z-25 | **El GM con «Ver como…» recibe 404** en la lista y en la mazmorra (más estricto que las fichas): no hay nada de mazmorras que un jugador pueda ver en esta etapa. Ver Z-04 para la etapa 3. | 2026-11-17 | PERMISSIONS §3.10 y §8, guía Mazmorras 1 |
| Z-26 | **Bloque «Mazmorra» (`dungeon_embed`, `{ dungeon_id }`):** solo el GM lo inserta o le cambia la mazmorra (el mismo disparador que `audio`, `map_embed` e `image`); el `dungeon_id` **viaja a los jugadores con la página** y solo nombre, pisos, salas, puertas y pines quedan privados; a un jugador le dice «Mazmorra no disponible». El selector usa la lista que ya trae la página (como mapas) y el mensaje del disparador no cambió («audios, mapas e imágenes»). | 2026-11-17 | DATA_MODEL, PERMISSIONS §3.10, guía Mazmorras 1 |
| Z-27 | **Pin hacia una página sin enmascarado en esta etapa:** el GM ve todas las páginas de su mundo. Hace falta enmascarar («???») en la etapa 3 (Z-04). | 2026-11-17 | PERMISSIONS §3.10, guía Mazmorras 1 |
| Z-28 | **Mazmorras 1b — contenido al azar con tablas de frases propias** (gratis, sin internet, sin IA de pago): el generador completa peligro, luz, medidas, descripción, texto para leer en voz alta y pines de cada sala. Las tablas viven en `content-tables.ts`, separadas de la lógica, para ampliarlas. Costo: pueden sonar repetitivas. | 2026-11-17 | guía Mazmorras 1, STRUCTURE |
| Z-29 | **1 casilla = 1,5 m** para las medidas generadas (largo = lado mayor, ancho = lado menor, alto de 2,5 a 4 m; el jefe de 5 a 8 m). Decisión mía, **a revisar**: si estaba mal se cambia una constante (`METERS_PER_CELL`). Ver Z-06. | 2026-11-17 | guía Mazmorras 1 |
| Z-30 | **«Generar piso» incluye el contenido por defecto** (casilla «Incluir contenido y descripciones de las salas»), y **«Generar contenido»** en la ficha de una sala reemplaza descripción, texto para leer, medidas, peligro, luz y pines (nunca nombre, tipo, notas del GM ni rectángulo). Pide confirmación si la sala ya tiene algo; no se puede deshacer. | 2026-11-17 | DESIGN, guía Mazmorras 1 |
| Z-31 | **Reglas de coherencia del contenido:** una sala segura no trae enemigos ni trampas; la entrada nunca trae enemigos y el jefe siempre trae uno (de cantidad 1); el texto para leer no menciona trampas ni secretos; ninguna frase dice si el techo es alto o bajo (el alto se sortea aparte; solo el jefe puede hablar de un techo alto); las frases de fuego y de cosas que se ven respetan la luz de la sala; cada jefe trae esbirros que le van; no se generan escaleras. En la base, `replace_room_content` deja como están los campos y los pines que no vienen. | 2026-11-17 | DATA_MODEL, guía Mazmorras 1 |
| Z-32 | **Reglas del simulador de combate que completó quien lo construyó** (la mesa no las cubre): una acción por turno (atacar, huir o rendirse; interponerse, improvisados, contraataques y ataques extra no la gastan); la iniciativa empatada se vuelve a tirar entre los empatados; «supera» la Reacción es estrictamente mayor y se recalcula con el máximo actual de V; «Lejos o preparado» es una casilla fija por combatiente (solo permite Bloquear); interponerse se decide antes de elegir defensa, como mucho uno por ataque; huir gasta el turno, lo persigue quien decida la inteligencia y no hay ataque gratis; rendirse gasta el turno y siempre se acepta; el fin de la pelea se comprueba después de cada acción; el ataque mágico usa V como velocidad (llamada mía); el doble empate de Desviar es un forcejeo de hasta 20 vueltas con daño completo. **Confirmadas por el usuario el 2026-12-05** (spec de la parte 2): quedan como están. Si alguna no coincidiera con la mesa se cambia en `src/engines/combat/rolleandou/`. | 2026-11-19 | spec y guía SC |
| Z-33 | **El estado de una mazmorra vive en tablas aparte, por partida:** `dungeon_room_states` (revelada, visitada), `dungeon_door_states` (`revealed` o `open`; sin fila = estado de fábrica), `dungeon_pin_states` (resuelto) y `dungeon_parties` (la sala del grupo, una fila por partida y mazmorra). Costo: cambiar de diseño obliga a migrar el estado guardado; a cambio, borrar una partida, sala, puerta o pin limpia su estado por cascada. | 2026-11-21 | DATA_MODEL §3.9d, guía Mazmorras 2a |
| Z-34 | **El estado es de la partida en curso del GM** (la misma regla que la niebla de mapas): sin partida en curso las acciones se rechazan («No hay una partida en curso.») y con «Ver como…» también (con el aviso de «Ver como»), y la partida la calcula el servidor, nunca viene en la entrada. Costo: un GM con dos pestañas en partidas distintas escribe en la que eligió en la barra. | 2026-11-21 | PERMISSIONS §3.10, guía Mazmorras 2a |
| Z-35 | **Modo «Dirigir», excluyente con «Editar»,** con cuatro herramientas que se eligen antes de tocar (Revelar salas, Puertas, Pines, Grupo): un toque nunca cambia dos cosas. Los cambios son optimistas con vuelta atrás y avisan si la base los rechaza; mientras algo está en vuelo, los toques nuevos sobre eso se ignoran (sin cola). En el móvil solo se ve el estado. Costo: con conexión lenta un toque puede parecer que no hizo nada. | 2026-11-21 | DESIGN §3.2h, guía Mazmorras 2a |
| Z-36 | **«Visitada» no exige «revelada»** (el GM puede haber pasado por una sala sin mostrarla), y «Revelar al entrar» (activo por defecto) revela y marca visitada la sala al mover al grupo, en una sola operación (`dungeon_move_party`, `security invoker`). Costo: si la etapa 3 quiere que visitada implique visible, hace falta una regla nueva. | 2026-11-21 | DATA_MODEL §3.9d, guía Mazmorras 2a |
| Z-37 | **Regla R1: generar un piso o el contenido de una sala borra el estado de todas las partidas** de lo reemplazado (cascada: revelado, visitado, puertas abiertas, pines resueltos y, en la sala, «Visible para jugadores»). El diálogo de «Generar piso» y la confirmación de «Generar contenido» lo dicen. Costo: el GM puede perder lo revelado de una partida en curso. Responde a Z-02. | 2026-11-21 | DESIGN §3.2h, guía Mazmorras 2a |
| Z-38 | **Regla R2: «Revelar piso» revela solo las salas;** las puertas conservan su estado (una secreta sigue oculta; una normal se vuelve visible para los jugadores porque una sala vecina quedó revelada). «Ocultar piso» además devuelve las puertas del piso a su estado de fábrica. La pantalla no promete «revela las puertas». Costo: el GM abre las puertas una por una; un botón «Revelar puertas» después es barato. | 2026-11-21 | DESIGN §3.2h, guía Mazmorras 2a |
| Z-39 | **Los avisos de tiempo real (`dungeon_events`) son uno por fila cambiada, sin datos y sin deduplicar,** y su `dungeon_id` puede ser nulo (si la sala ya se borró en cascada no se sabe la mazmorra). El cliente de la etapa 3 debe filtrar por partida, volver a pedir aunque venga nulo y hacer debounce. Se barren a la hora (al escribir). Costo: «Revelar piso» con N salas crea N avisos. | 2026-11-21 | DATA_MODEL §3.9d, guía Mazmorras 2a |
| Z-40 | **`dungeon_pins.player_visible`** (por defecto falso): el GM marca qué pines verán los jugadores; en la etapa 2a solo se guarda (interruptor «Visible para jugadores» en el formulario del pin). Se agregó `unique (id, world_id)` a puertas y pines para las claves compuestas del estado. Costo: renombrar la columna después es una migración sobre una tabla con datos. | 2026-11-21 | DATA_MODEL §3.9d, guía Mazmorras 2a |
| Z-41 | **La niebla pintada de un piso tiene tres estados por casilla** (`0` sin pincelar, que sigue a su sala; `1` mostrada a la fuerza; `2` tapada a la fuerza), no un bit como decía la spec: así «Tapar» funciona también sobre una sala revelada (lo pedido el 2026-11-22). **Casilla visible para jugadores** = `1`, o `0` dentro de una sala revelada (`visibleGrid`, la única definición; la etapa 3 la reproduce en SQL). Sin fila = todo `0`; un guardado todo `0` borra la fila. Costo: cambiar el formato después es migrar el texto de cada piso. | 2026-11-22 | DATA_MODEL §3.9e, guía Mazmorras 2b |
| Z-42 | **Fichas de jugadores: una por participación y partida, en toda la partida** (`unique (playthrough_id, participation_id)`), más fichas sueltas (sin participación) con tope de **40 por (partida, mazmorra)**. Costo: un jugador no puede tener ficha en dos mazmorras de la misma partida a la vez; poner a uno que ya la tiene en otra falla con «Ese jugador ya tiene una ficha en el plano.» sin decir dónde está (hay que quitarla antes). Mejora anotada: borrar y recrear al poner, o avisar en qué mazmorra está. | 2026-11-22 | DATA_MODEL §3.9e, guía Mazmorras 2b |
| Z-43 | *(Cambiada por Z-71.)* **Redimensionar un piso borra su niebla pintada de TODAS las partidas** y las fichas que quedan fuera de la grilla nueva (disparador en la base; las que siguen dentro se quedan). El editor pregunta antes (desde el 2026-12-22). Costo: el GM pierde lo pintado de partidas en curso. Misma regla que M-23 en los mapas. | 2026-11-22 | DATA_MODEL §3.9e, guía Mazmorras 2b |
| Z-44 | **«Ocultar piso» borra también el pincel del piso y no se deshace** (solo si las salas se ocultaron bien); «Revelar piso» no toca lo pintado. Así «todo oculto» oculta de verdad. Costo: un pincel trabajoso se pierde de un golpe. | 2026-11-22 | DESIGN §3.2i, guía Mazmorras 2b |
| Z-45 | **Herramientas de «Dirigir» 2b, pensadas para ser sencillas:** la barra es Revelar salas · Pincel · Puertas · Pines · Jugadores · Grupo; el pincel es **una** herramienta con modo Mostrar/Tapar, tamaño 1·2·3 y forma Pincel/Rectángulo, un guardado por trazo, deshacer de hasta 20 pasos (no sobrevive a recargar) y «Borrar pincel» con confirmación. El plano del GM rayado marca **todo** lo que los jugadores no ven (más cargado que en la 2a). Solo escritorio. Costo: sin relleno de zona; el rayado hace más ruido. | 2026-11-22 | DESIGN §3.2i, guía Mazmorras 2b |
| Z-46 | **«Revelar al entrar» en las fichas:** es el mismo estado que el de la ficha del grupo; **mover** una ficha ya puesta a una sala la revela y la marca visitada en una sola operación (`dungeon_move_token`); **poner** una ficha nueva no revela nada. Costo: quien pone un jugador en una sala oculta la tiene que revelar con su herramienta. | 2026-11-22 | DATA_MODEL §3.9e, guía Mazmorras 2b |
| Z-47 | **Los jugadores ven las mazmorras solo por dos funciones `security definer`** (`get_player_dungeon`, `list_player_dungeons`), nunca leyendo las tablas (siguen siendo solo del GM). Quien llama debe jugar en esa partida (participación activa) o ser el GM del mundo (vista previa); si no, `42501`. Una mazmorra inexistente, de otro mundo o sin nada visible da `null` igual en los tres casos y la página responde 404. Costo si estaba mal: la regla de «visible» queda escrita dos veces (TypeScript `visibleGrid` y SQL); los dos se prueban con los mismos casos. | 2026-11-22 | mazmorras-3-vista-jugadores |
| Z-48 | **Una niebla por partida, no por jugador:** todos los jugadores de una partida ven lo mismo (sala revelada, pincel, fichas). Para que uno vea distinto hace falta otra partida donde juegue solo. Costo si estaba mal: no se puede mostrar algo a un solo jugador sin crear otra partida. | 2026-11-22 | mazmorras-3-vista-jugadores |
| Z-49 | **Qué recibe el jugador:** el plano oscuro con las casillas visibles; de cada sala **revelada** (aunque esté tapada en parte con el pincel) el rectángulo completo, el nombre, el tipo, la luz y el texto para leer en voz alta; puertas visibles (una secreta revelada va como normal); pines **«Visible para jugadores»** sobre una casilla visible con su etiqueta, cantidad y si están resueltos (los «sin lugar fijo» solo si su sala está revelada); fichas sobre casillas visibles; el grupo si su sala está revelada. **Nunca:** descripción de la mazmorra o de la sala, notas del GM, peligro, medidas, notas y destino de los pines, salas ocultas. Costo si estaba mal: la etiqueta de un pin visible es texto que leen los jugadores. | 2026-11-22 | mazmorras-3-vista-jugadores |
| Z-50 | **Seed: la mazmorra del canario no tiene nada revelado** (antes tenía una sala revelada y el grupo) para seguir siendo invisible y dar 404 a los jugadores; la «Cripta de prueba» es la que ven y lleva `CANARIO-mazmorra…` en todo lo que no se les entrega (descripción, notas, salas ocultas, notas de pines). Costo si estaba mal: «sala revelada con una vecina oculta» ya no está en el seed; lo cubre el pgTAP con sus propios datos. | 2026-11-22 | mazmorras-3-vista-jugadores |
| Z-51 | **Pantalla completa con la API del navegador** sobre el contenedor del plano (sin cambiar la dirección): el plano se ajusta a toda la pantalla (casillas de hasta 96 px) y el panel pasa a un costado o abajo; si el navegador no la admite, el botón no aparece. El tiempo real vuelve a pedir la vista ante cada aviso, al recuperar el foco y al reconectar, y ante un fallo **conserva** lo que se veía. Costo si estaba mal: hay que tocar el botón una vez (el navegador no deja abrirla desde un enlace); en una TV o un iPhone no se probó. | 2026-11-22 | mazmorras-3-vista-jugadores |
| Z-52 | **Simulador, habilidades: un efecto con duración dura «dos turnos propios»** de quien lo recibe (se descuenta al empezar su turno: dos turnos propios completos, y el efecto termina al empezar el tercero; sin duración dura hasta el final de la pelea). Llamada mía, **a revisar**: se cambia en `effects.ts`. | 2026-12-08 | spec 2a, guía SC |
| Z-53 | **El sangrado tira sus dados una sola vez,** al aplicarse, y ese valor se cobra igual cada turno; se cobra al empezar el turno de quien sangra y, si lo deja fuera, no actúa y la pelea puede terminar ahí. Llamada mía, **a revisar**. | 2026-12-08 | spec 2a, guía SC |
| Z-54 | **La prueba de concentración se hace una vez por cada ataque que recibe** quien está concentrado (80 % de perderla si el golpe entra, 40 % si no), sea quien sea el que ataca, y el ataque libre cuenta como un ataque recibido. Llamada mía, **a revisar**: constantes en `concentration.ts`. | 2026-12-08 | spec 2a, guía SC |
| Z-55 | **Mientras alguien está concentrado, el daño que recibe sube ×1,2 en toda causa menos el sangrado** (ataque libre, ataques de los enemigos, interponerse, contraataques…). Llamada mía, **a revisar**. | 2026-12-08 | spec 2a, guía SC |
| Z-56 | **«Disparo certero» se crea sin costo de maná** (0) con su concentración al 55 %, y «Batido de velocidad» con 15 de maná (un costo de maná se guarda como costo del recurso «maná» del mapa de stats del mundo). Los números de los ejemplos son míos, **a revisar** en `src/lib/combat/examples.ts`. | 2026-12-08 | spec 2a, guía SC |
| Z-57 | **El ataque libre de la concentración lo da el enemigo que elige el bando contrario** (el que más le conviene pegarle según la inteligencia), no el que elija quien se concentra. Llamada mía, **a revisar**. | 2026-12-08 | spec 2a, guía SC |
| Z-58 | **La inteligencia pesa la concentración por su probabilidad:** gana (chance de lograrlo × chance de no perderla × lo que mejora el turno) contra el riesgo del ataque libre; por eso el Disparo certero casi no se elige contra enemigos que pegan fuerte (el 80 % de perder la concentración es regla). Llamada mía, **a revisar** en `ai-abilities.ts`. | 2026-12-08 | spec 2a, guía SC |
| Z-59 | **Dirigir sin accidentes:** se entra en «Mirar» (tocar una sala no la revela) y revelar es un botón de la ficha. «Revelar salas» no se sacó: quedó plegada al final del panel y pregunta al activarse. «Revelar piso» y «Ocultar piso» preguntan. «Deshacer» cubre los últimos 20 cambios y también devuelve lo pintado que borró «Ocultar piso». Cambia Z-35 y Z-44. Costo: revelar varias salas seguidas lleva dos toques por sala, salvo con el atajo. | 2026-12-22 | DESIGN §3.2h |
| Z-60 | **La pantalla de los jugadores sigue a la ficha del grupo** (no a las de cada jugador), solo cuando cambia a un piso que ya pueden ver; el piso elegido a mano se queda hasta el próximo cambio del grupo. «Traer al grupo» revela la sala según «Revelar al entrar», prendido por defecto. Costo: una mesa que solo usa las fichas de los jugadores cambia de piso a mano. | 2026-12-22 | DESIGN §3.2j |
| Z-61 | **Los jugadores no reciben que una sala es de jefe o de tesoro:** la base la manda como una sala común, también en la vista previa del GM. Cambia Z-49; los demás tipos viajan igual. Los **avisos en vivo** salen solo si cambió algo que ven, y los lee solo quien participa hoy de la partida. Costo: el GM que quiera decir «es el jefe» lo escribe en el nombre o en el texto para leer; y si edita el plano (renombrar, mover), la pantalla de los jugadores se entera en el próximo cambio que se vea, igual que antes. | 2026-12-23 | DATA_MODEL §3.9f, PERMISSIONS §3.10 |
| Z-62 | **Plantilla del resumen de sesión:** se elige por partida en Ajustes → Campañas, solo entre las de tipo «Sesión». Si es de una expansión que esa partida no tiene activa, el resumen nace en blanco: con la plantilla quedaría dentro de esa expansión y los jugadores no lo verían al revelarlo. Las sesiones automáticas siguen sin página. Llamada mía, **a revisar**. | 2026-12-23 | DATA_MODEL, PERMISSIONS |
| Z-70 | **Enlaces lindos (T11), aprobado por el dueño con las tres recomendaciones:** la campaña no va delante de la partida; los títulos repetidos se permiten, con aviso; y se hizo en diciembre a pedido de Tamara. Llamadas mías, **a revisar**: una página de una campaña sí lleva el nombre de esa campaña (`/p/norte/la-cueva`); los enlaces de la app siguen llevando el código y la linda aparece solo en la barra; quien acepta un enlace de personaje cuyo nombre ya usa otro jugador en esa partida recibe el aviso y lo tiene que resolver el GM. | 2026-12-23 | PLAN-ENLACES |
| Z-71 | **Mazmorras, etapa 2 (T5).** Llamadas mías, **a revisar**: mostrar u ocultar un pin vale solo para esa partida y manda sobre «Visible para jugadores», que queda como punto de partida; la trampa se tira desde la ficha de la sala contra una dificultad, siempre en secreto, y el daño se dice pero no se descuenta de ninguna ficha; los turnos los pasa el GM a mano, no hay «turno anterior» (se corrige en los ajustes) y los jugadores no ven ni la luz ni los turnos; hay encuentro cuando el dado saca 1. Cambia Z-43: al redimensionar un piso la niebla se recorta o se completa, no se borra. | 2026-12-23 | DATA_MODEL §3.9g, PERMISSIONS §3.10 |
| Z-72 | **T6, T8, T9 y T10, decididas por Tamara.** T6: ficha, diario y dados sin conexión, y cada uno elige qué secciones de la wiki bajar; **reemplaza a A-18** (OK de Tamara; Alejo lo revisa al publicar). T8: texto en 2 s y todo en 4 s. T9: restaurar crea siempre un mundo nuevo, sin jugadores. T10: primero Claude; el jugador aprueba lo que propone su IA y el GM recibe el aviso; la IA del GM lee los secretos (Alejo dijo que sí el 2026-12-24). | 2026-12-23 | PLAN-SIN-INTERNET-2, PLAN-RENDIMIENTO, PLAN-RESTAURAR, PLAN-IA |
| Z-73 | **Pendientes, historial y notas secretas (A10).** Llamadas mías, **a revisar**: los pendientes los ven y cambian el dueño y el GM, no un compañero, y están solo en la ficha; el historial sale de la auditoría que ya existe, así que muestra también lo anterior, pero un mundo restaurado empieza sin él; las notas secretas son por ficha, sin botón «Revelar» (para eso están los bloques ocultos), van en el ZIP del GM y la IA del GM no las lee. | 2026-12-23 | PERMISSIONS §5, F-42 |
| Z-74 | **Etapas, «Ancladas acá» y «Acomodar imágenes» (A10).** Llamadas mías, **a revisar**: «Etapas» es un bloque más de las pestañas propias, con texto libre (no toca vida ni maná de la ficha); las imágenes las acomoda solo el dueño de la ficha, y un compañero las ve en el orden de siempre; en las notas conviven lo que ancla el GM (nace «Solo GM») y lo que ancla el jugador, que solo él puede sacar. | 2026-12-23 | PERMISSIONS §5 |
| Z-75 | **Reacomodar campos (A6).** Llamadas mías, **a revisar**: se mueven y se pasan a Notas solo los campos agregados a esa ficha, porque aplicar el molde devolvería los suyos a su lugar (esos se siguen moviendo solo en la vista); los mueven el dueño y el GM; cambiar el tipo sigue valiendo para cualquier campo que veas; si el valor no entra se avisa, y al seguir el campo queda con lo que sí entra o vacío; pasar a Notas deja el campo archivado, no borrado; un estado, una moneda o un espacio no van a Notas; si una fórmula, un costo o un efecto usa el campo, no se convierte ni se pasa a Notas, pero sí se mueve; se deshace del último cambio al primero, sin fecha límite; si la nota se editó, al deshacer se queda; borrar un campo borra lo guardado para deshacer. | 2026-12-23 | PERMISSIONS §5 |
| Z-76 | **Ordenar la ficha a mano.** Llamadas mías, **a revisar**: las asas aparecen solo con «Editar», para no mover nada jugando; el orden vale también para el GM, que lo comparte con el dueño de la ficha; una habilidad o un campo que el GM oculta no se puede ordenar, porque el orden guardado llega al jugador y lo delataría; arrastrar no cambia de categoría ni de módulo. | 2026-12-25 | [PLAN-FICHA-MODULAR](PLAN-FICHA-MODULAR.md) |

---

## Explicaciones de decisiones

> **I-05 (resuelta) explicado.** Hay dos formas de "tener IA" en la wiki:
> - **A. Cada uno trae su IA (MCP).** Tú usas tu Claude o ChatGPT; un jugador, el suyo. Su IA se conecta a la wiki como si fuera él. **La wiki no paga nada**: cada uno usa la suscripción que ya tiene (o la versión gratuita, si la permite).
> - **B. Chat dentro de la web.** Una cajita de chat en la propia wiki. Para eso, la wiki tiene que pagarle a la empresa de IA **por cada mensaje** de cualquier usuario (pago por uso de su API). Cuantos más jugadores pregunten, más pagas tú.
> Propuesta: solo A.

> **B-02 (resuelta) explicado: candado y llave.** En vez de una contraseña que el robot de GitHub tenga que conocer, se usan dos piezas (herramienta `age`):
> - **Llave pública = candado abierto.** Se la damos al robot: con ella puede **cerrar** (cifrar) cada respaldo, pero **no puede abrirlo**.
> - **Llave privada = la única llave.** La guardas tú. Solo con ella se abren los respaldos.
> Así, aunque alguien entrara a tu GitHub, vería respaldos cerrados con candado y sin la llave. La llave privada es un archivo de texto corto: la guardas en un gestor de contraseñas (Bitwarden o KeePassXC) y una copia en papel. **Si la pierdes, los respaldos no se pueden abrir**, por eso las dos copias.
| A-13 | **Costo cero estricto**: ningún servicio con tarjeta registrada. Solo planes gratuitos (Google OAuth, Supabase Free, Vercel Hobby, GitHub Free); si uno pide tarjeta, se busca otra vía. | 2026-10-23 | F0-fundaciones |
| R-03 | Al usar el enlace de invitación, **el jugador elige** uno de sus personajes de ese mundo o **crea uno nuevo**; el GM puede cambiarlo después. (Aplicado en F1.4 por ser más simple que esperar a que el GM lo asigne; se puede cambiar si prefieres lo contrario.) | 2026-10-25 | F1-mundos |
| I-09 | Los enlaces de invitación **no caducan**; el GM puede **anularlos** cuando quiera. | 2026-10-25 | F1-mundos, DATA_MODEL |
